import { Hono, type Context } from "hono";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { getDb } from "../../db/client.js";
import {
  videoReports,
  videoRequests,
  videoResources,
  videoSaves,
  videoVotes,
} from "../../db/schema.js";
import { isAdminAccount } from "../../lib/env.js";
import type { AuthedUser } from "../../lib/firebase.js";
import {
  REPORT_HIDE_AT,
  VIDEO_KINDS,
  buildVideoRequestInsert,
  bulkOutcome,
  decodeVideoCursor,
  escapeLike,
  encodeVideoCursor,
  fetchYouTubeOEmbed,
  insertVideoRequest,
  isUniqueViolation,
  isVideoPublisherAccount,
  upvoteToggle,
  videoQueryTokens,
  type BulkItem,
} from "../../lib/videos.js";
import { parseYouTubeId, sameVideoUrlChange } from "../../lib/youtubeUrl.js";
import { optionalUser, requireUser, type AppVars } from "../middleware/auth.js";
import { rateIpOr429, rateOr429 } from "../middleware/rateLimit.js";

/**
 * YouTube catalog on the home server. Mounted at /v1/videos.
 * List and search are public. Posting a link is admin-only.
 * Students request videos; they do not insert catalog rows.
 */
export const videoRoutes = new Hono<AppVars>();
videoRoutes.use("*", optionalUser);

const kindSchema = z.enum(VIDEO_KINDS);

const scopeShape = {
  academic_year: z.string().trim().min(1).max(16),
  branch: z.string().trim().min(1).max(32),
  semester: z.coerce.number().int().min(1).max(8),
};

const listSchema = z.object({
  ...scopeShape,
  subject: z.string().trim().max(120).optional(),
  unit: z.string().trim().max(80).optional(),
  kind: kindSchema.optional(),
  language: z.string().trim().max(16).optional(),
  q: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
  cursor: z.string().trim().min(1).max(500).optional(),
});

const postSchema = z.object({
  ...scopeShape,
  url: z.string().trim().min(1).max(2000),
  subject: z.string().trim().min(1).max(120),
  topic_unit: z.string().trim().max(80).optional(),
  unit: z.string().trim().max(80).optional(),
  topic: z.string().trim().min(1).max(200),
  kind: kindSchema,
  language: z.string().trim().min(1).max(16).optional(),
});

const bulkSchema = postSchema.omit({ url: true, topic_unit: true }).extend({
  urls: z.string().trim().min(1).max(20_000),
});

const patchSchema = z.object({
  subject: z.string().trim().min(1).max(120).optional(),
  topic_unit: z.string().trim().max(80).nullable().optional(),
  unit: z.string().trim().max(80).nullable().optional(),
  topic: z.string().trim().max(200).nullable().optional(),
  title: z.string().trim().min(1).max(300).optional(),
  channel: z.string().trim().max(200).optional(),
  kind: kindSchema.optional(),
  language: z.string().trim().min(1).max(16).optional(),
  status: z.enum(["visible", "hidden"]).optional(),
  url: z.string().trim().max(2000).optional(),
});

const requestSchema = z.object({
  ...scopeShape,
  note: z.string().trim().max(1000).optional(),
  youtube_url: z.string().trim().min(1).max(2000),
});

const requestPatchSchema = z.object({
  status: z.enum(["declined", "posted"]),
  video_id: z.string().trim().min(1).max(128).optional(),
});

type VideoRow = typeof videoResources.$inferSelect;

function canPublish(user: AuthedUser): boolean {
  return isVideoPublisherAccount(user, isAdminAccount(user));
}

function signedIn(c: Context<AppVars>): AuthedUser | undefined {
  const user = c.get("user") as AuthedUser | undefined;
  if (!user?.uid) return undefined;
  return user;
}

function blankToNull(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

async function readJson(c: Context): Promise<unknown> {
  return c.req.json().catch(() => null);
}

function videoDto(
  row: VideoRow,
  viewer?: { userVote: 1 | null; isSaved: boolean },
) {
  return {
    id: row.id,
    youtube_id: row.youtubeId.trim(),
    title: row.title,
    channel: row.channel,
    thumbnail_url: row.thumbnailUrl,
    academic_year: row.academicYear,
    branch: row.branch,
    semester: row.semester,
    subject: row.subject,
    topic_unit: row.topicUnit,
    unit: row.unit,
    topic: row.topic,
    kind: row.kind,
    language: row.language,
    upvotes: row.upvotes,
    status: row.status,
    ...(viewer ? { user_vote: viewer.userVote, is_saved: viewer.isSaved } : {}),
  };
}

async function viewerFlags(db: ReturnType<typeof getDb>, uid: string, ids: string[]) {
  const votes = new Map<string, 1>();
  const saved = new Set<string>();
  if (ids.length === 0) return { votes, saved };
  const [voteRows, saveRows] = await Promise.all([
    db
      .select({ videoId: videoVotes.videoId })
      .from(videoVotes)
      .where(and(eq(videoVotes.userId, uid), inArray(videoVotes.videoId, ids))),
    db
      .select({ videoId: videoSaves.videoId })
      .from(videoSaves)
      .where(and(eq(videoSaves.userId, uid), inArray(videoSaves.videoId, ids))),
  ]);
  for (const row of voteRows) votes.set(row.videoId, 1);
  for (const row of saveRows) saved.add(row.videoId);
  return { votes, saved };
}

function likePattern(token: string): string {
  return `%${escapeLike(token)}%`;
}

videoRoutes.get("/", async (c) => {
  const limited = rateIpOr429(c, "videos-search", 60);
  if (limited) return limited;
  const parsed = listSchema.safeParse(Object.fromEntries(new URL(c.req.url).searchParams));
  if (!parsed.success) return c.json({ error: "Invalid query params" }, 400);
  const q = parsed.data;
  const user = signedIn(c);
  const admin = user ? canPublish(user) : false;
  const db = getDb();
  const tokens = videoQueryTokens(q.q ?? "");
  const fullQuery = (q.q ?? "").trim().normalize("NFC").toLowerCase();
  const searching = tokens.length > 0 && fullQuery.length >= 2;
  const cursor = !searching && q.cursor ? decodeVideoCursor(q.cursor) : null;
  if (q.cursor && !searching && !cursor) return c.json({ error: "Invalid cursor" }, 400);

  const conditions = [
    eq(videoResources.academicYear, q.academic_year),
    eq(videoResources.branch, q.branch),
    eq(videoResources.semester, q.semester),
  ];
  if (!admin) conditions.push(eq(videoResources.status, "visible"));
  if (q.subject) conditions.push(eq(videoResources.subject, q.subject));
  if (q.unit) conditions.push(eq(videoResources.unit, q.unit));
  if (q.kind) conditions.push(eq(videoResources.kind, q.kind));
  if (q.language) conditions.push(eq(videoResources.language, q.language.toLowerCase()));
  if (cursor) {
    conditions.push(sql`(
      ${videoResources.upvotes} < ${cursor.upvotes}
      OR (
        ${videoResources.upvotes} = ${cursor.upvotes}
        AND ${videoResources.createdAt} < ${cursor.createdAt}
      )
      OR (
        ${videoResources.upvotes} = ${cursor.upvotes}
        AND ${videoResources.createdAt} = ${cursor.createdAt}
        AND ${videoResources.id} < ${cursor.id}
      )
    )`);
  }

  if (searching) {
    const tokenMatch = tokens.map((token) => {
      const pattern = likePattern(token);
      return sql`(
        word_similarity(${token}, ${videoResources.searchText}) > 0.2
        OR strict_word_similarity(${token}, ${videoResources.searchText}) > 0.25
        OR ${videoResources.searchText} ILIKE ${pattern} ESCAPE '\\'
      )`;
    });
    conditions.push(sql`(
      ${sql.join(tokenMatch, sql` AND `)}
      OR word_similarity(${fullQuery}, coalesce(${videoResources.topic}, '')) > 0.28
      OR word_similarity(${fullQuery}, ${videoResources.title}) > 0.28
      OR word_similarity(${fullQuery}, coalesce(${videoResources.unit}, '')) > 0.34
      OR word_similarity(${fullQuery}, ${videoResources.subject}) > 0.34
    )`);
  }

  const order =
    tokens.length > 0
      ? [
          sql`(
            word_similarity(${fullQuery}, coalesce(${videoResources.topic}, '')) * 3
            + word_similarity(${fullQuery}, ${videoResources.title}) * 2
            + word_similarity(${fullQuery}, coalesce(${videoResources.unit}, '')) * 1.5
            + word_similarity(${fullQuery}, ${videoResources.subject})
            + word_similarity(${fullQuery}, coalesce(${videoResources.channel}, '')) * 0.4
            + similarity(${fullQuery}, ${videoResources.searchText})
          ) DESC`,
          desc(videoResources.upvotes),
          desc(videoResources.createdAt),
          desc(videoResources.id),
        ]
      : [desc(videoResources.upvotes), desc(videoResources.createdAt), desc(videoResources.id)];

  const unitScope = [
    eq(videoResources.academicYear, q.academic_year),
    eq(videoResources.branch, q.branch),
    eq(videoResources.semester, q.semester),
  ];
  if (!admin) unitScope.push(eq(videoResources.status, "visible"));

  const pageSize = q.limit ?? 50;
  const [rows, unitRows] = await Promise.all([
    db
      .select()
      .from(videoResources)
      .where(and(...conditions))
      .orderBy(...order)
      .limit(pageSize),
    db
      .selectDistinct({ unit: videoResources.unit })
      .from(videoResources)
      .where(and(...unitScope)),
  ]);

  const viewer = user ? await viewerFlags(db, user.uid, rows.map((row) => row.id)) : null;
  const units = unitRows
    .map((row) => row.unit?.trim())
    .filter((unit): unit is string => Boolean(unit))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  return c.json(
    {
      videos: rows.map((row) =>
        videoDto(
          row,
          viewer
            ? { userVote: viewer.votes.get(row.id) ?? null, isSaved: viewer.saved.has(row.id) }
            : undefined,
        ),
      ),
      units,
      next_cursor:
        !searching && rows.length === pageSize
          ? encodeVideoCursor(rows[rows.length - 1])
          : null,
    },
    200,
    { "Cache-Control": "private, no-store" },
  );
});

videoRoutes.get("/saved", requireUser, async (c) => {
  const limited = rateOr429(c, "videos-saved", 30);
  if (limited) return limited;
  const parsed = listSchema.pick({ academic_year: true, branch: true, semester: true }).safeParse(
    Object.fromEntries(new URL(c.req.url).searchParams),
  );
  if (!parsed.success) return c.json({ error: "Invalid query params" }, 400);
  const user = c.get("user");
  const db = getDb();
  const rows = await db
    .select({ video: videoResources })
    .from(videoSaves)
    .innerJoin(videoResources, eq(videoSaves.videoId, videoResources.id))
    .where(
      and(
        eq(videoSaves.userId, user.uid),
        eq(videoResources.academicYear, parsed.data.academic_year),
        eq(videoResources.branch, parsed.data.branch),
        eq(videoResources.semester, parsed.data.semester),
        eq(videoResources.status, "visible"),
      ),
    )
    .orderBy(desc(videoSaves.createdAt))
    .limit(50);
  return c.json({
    videos: rows.map((row) => videoDto(row.video, { userVote: null, isSaved: true })),
  });
});

videoRoutes.get("/requests", requireUser, async (c) => {
  const user = c.get("user");
  if (!canPublish(user)) return c.json({ error: "Forbidden" }, 403);
  const db = getDb();
  const rows = await db
    .select()
    .from(videoRequests)
    .where(eq(videoRequests.status, "open"))
    .orderBy(desc(videoRequests.createdAt))
    .limit(50);
  return c.json({
    requests: rows.map((row) => ({
      id: row.id,
      topic: row.topic,
      subject: row.subject,
      note: row.note,
      youtube_url: row.youtubeUrl,
      status: row.status,
      academic_year: row.academicYear,
      branch: row.branch,
      semester: row.semester,
      fulfilled_video_id: row.fulfilledVideoId,
      created_at: row.createdAt.toISOString(),
    })),
  });
});

videoRoutes.post("/requests", requireUser, async (c) => {
  const limited = rateOr429(c, "videos-request", 10);
  if (limited) return limited;
  const parsed = requestSchema.safeParse(await readJson(c));
  if (!parsed.success) return c.json({ error: "Invalid request payload" }, 400);
  const data = parsed.data;
  if (!parseYouTubeId(data.youtube_url)) return c.json({ error: "bad_url" }, 400);
  const user = c.get("user");
  const row = buildVideoRequestInsert({
    id: randomUUID(),
    userId: user.uid,
    academicYear: data.academic_year,
    branch: data.branch,
    semester: data.semester,
    topic: "Submission",
    note: data.note,
    youtubeUrl: data.youtube_url,
  });
  await insertVideoRequest(getDb(), row);
  return c.json({ success: true, id: row.id });
});

videoRoutes.patch("/requests/:id", requireUser, async (c) => {
  if (!canPublish(c.get("user"))) return c.json({ error: "Forbidden" }, 403);
  const parsed = requestPatchSchema.safeParse(await readJson(c));
  if (!parsed.success) return c.json({ error: "Invalid request update" }, 400);
  const db = getDb();
  const id = c.req.param("id");
  const [row] = await db.select().from(videoRequests).where(eq(videoRequests.id, id)).limit(1);
  if (!row) return c.json({ error: "Request not found" }, 404);

  if (parsed.data.status === "declined") {
    await db.update(videoRequests).set({ status: "declined" }).where(eq(videoRequests.id, id));
    return c.json({ ok: true, status: "declined" });
  }

  const videoId = parsed.data.video_id;
  if (!videoId) return c.json({ error: "video_id required" }, 400);
  const [video] = await db.select({ id: videoResources.id }).from(videoResources).where(eq(videoResources.id, videoId)).limit(1);
  if (!video) return c.json({ error: "Video not found" }, 400);
  await db
    .update(videoRequests)
    .set({ status: "posted", fulfilledVideoId: videoId })
    .where(eq(videoRequests.id, id));
  return c.json({ ok: true, status: "posted" });
});

async function insertCatalogVideo(
  input: {
    url: string;
    academicYear: string;
    branch: string;
    semester: number;
    subject: string;
    topicUnit: string | null;
    unit: string | null;
    topic: string;
    kind: (typeof VIDEO_KINDS)[number];
    language: string;
    addedBy: string;
  },
): Promise<{ id: string } | { error: "bad_url" | "oembed" | "duplicate" }> {
  const youtubeId = parseYouTubeId(input.url);
  if (!youtubeId) return { error: "bad_url" };
  const meta = await fetchYouTubeOEmbed(youtubeId);
  if (!meta) return { error: "oembed" };
  const id = randomUUID();
  try {
    await getDb().insert(videoResources).values({
      id,
      youtubeId,
      title: meta.title,
      channel: meta.channel,
      thumbnailUrl: meta.thumbnailUrl,
      academicYear: input.academicYear,
      branch: input.branch,
      semester: input.semester,
      subject: input.subject,
      topicUnit: input.topicUnit,
      unit: input.unit,
      topic: input.topic,
      kind: input.kind,
      language: input.language,
      addedBy: input.addedBy,
    });
  } catch (err) {
    if (isUniqueViolation(err)) return { error: "duplicate" };
    throw err;
  }
  return { id };
}

videoRoutes.post("/bulk", requireUser, async (c) => {
  if (!canPublish(c.get("user"))) return c.json({ error: "Forbidden" }, 403);
  const limited = rateOr429(c, "videos-bulk", 5);
  if (limited) return limited;
  const parsed = bulkSchema.safeParse(await readJson(c));
  if (!parsed.success) return c.json({ error: "Invalid bulk payload" }, 400);
  const lines = parsed.data.urls
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length === 0 || lines.length > 50) {
    return c.json({ error: "Provide 1 to 50 URLs" }, 400);
  }
  const user = c.get("user");
  const language = (parsed.data.language ?? "en").toLowerCase();
  const results: BulkItem[] = [];
  for (const url of lines) {
    const outcome = await insertCatalogVideo({
      url,
      academicYear: parsed.data.academic_year,
      branch: parsed.data.branch,
      semester: parsed.data.semester,
      subject: parsed.data.subject,
      topicUnit: null,
      unit: blankToNull(parsed.data.unit),
      topic: parsed.data.topic,
      kind: parsed.data.kind,
      language,
      addedBy: user.uid,
    });
    if ("id" in outcome) results.push(bulkOutcome(url, "ok", outcome.id));
    else results.push(bulkOutcome(url, outcome.error));
  }
  return c.json({ results });
});

videoRoutes.post("/", requireUser, async (c) => {
  if (!canPublish(c.get("user"))) return c.json({ error: "Forbidden" }, 403);
  const limited = rateOr429(c, "videos-post", 20);
  if (limited) return limited;
  const parsed = postSchema.safeParse(await readJson(c));
  if (!parsed.success) return c.json({ error: "Invalid video payload" }, 400);
  const data = parsed.data;
  const outcome = await insertCatalogVideo({
    url: data.url,
    academicYear: data.academic_year,
    branch: data.branch,
    semester: data.semester,
    subject: data.subject,
    topicUnit: blankToNull(data.topic_unit),
    unit: blankToNull(data.unit),
    topic: data.topic,
    kind: data.kind,
    language: (data.language ?? "en").toLowerCase(),
    addedBy: c.get("user").uid,
  });
  if ("error" in outcome) {
    const status = outcome.error === "duplicate" ? 409 : outcome.error === "oembed" ? 422 : 400;
    return c.json({ error: outcome.error }, status);
  }
  return c.json({ success: true, id: outcome.id });
});

videoRoutes.get("/:id", async (c) => {
  const db = getDb();
  const [row] = await db.select().from(videoResources).where(eq(videoResources.id, c.req.param("id"))).limit(1);
  if (!row) return c.json({ error: "Video not found" }, 404);
  const user = signedIn(c);
  const admin = user ? canPublish(user) : false;
  if (row.status === "hidden" && !admin) return c.json({ error: "Video not found" }, 404);
  const viewer = user ? await viewerFlags(db, user.uid, [row.id]) : null;
  return c.json({
    video: videoDto(
      row,
      viewer ? { userVote: viewer.votes.get(row.id) ?? null, isSaved: viewer.saved.has(row.id) } : undefined,
    ),
  });
});

videoRoutes.patch("/:id", requireUser, async (c) => {
  if (!canPublish(c.get("user"))) return c.json({ error: "Forbidden" }, 403);
  const parsed = patchSchema.safeParse(await readJson(c));
  if (!parsed.success) return c.json({ error: "No valid updates" }, 400);
  const data = parsed.data;
  const hasEdit =
    Boolean(data.subject) ||
    data.topic_unit !== undefined ||
    data.unit !== undefined ||
    data.topic !== undefined ||
    Boolean(data.title) ||
    data.channel !== undefined ||
    Boolean(data.kind) ||
    Boolean(data.language) ||
    Boolean(data.status) ||
    Boolean(data.url);
  if (!hasEdit) return c.json({ error: "No valid updates" }, 400);
  const db = getDb();
  const id = c.req.param("id");
  const [row] = await db.select().from(videoResources).where(eq(videoResources.id, id)).limit(1);
  if (!row) return c.json({ error: "Video not found" }, 404);

  if (data.url) {
    const urlChange = sameVideoUrlChange(row.youtubeId, data.url);
    if (urlChange === "bad") return c.json({ error: "bad_url" }, 400);
    if (urlChange === "different") {
      return c.json(
        { error: "different_video", message: "That link is a different video. Post it as a new one." },
        400,
      );
    }
  }

  const updates: Partial<typeof videoResources.$inferInsert> = { updatedAt: new Date() };
  if (data.subject) updates.subject = data.subject;
  if (data.topic_unit !== undefined) updates.topicUnit = data.topic_unit;
  if (data.unit !== undefined) updates.unit = blankToNull(data.unit ?? undefined);
  if (data.topic !== undefined) updates.topic = blankToNull(data.topic ?? undefined);
  if (data.title) updates.title = data.title;
  if (data.channel !== undefined) updates.channel = data.channel.trim();
  if (data.kind) updates.kind = data.kind;
  if (data.language) updates.language = data.language.toLowerCase();
  if (data.status === "hidden") updates.status = "hidden";
  if (data.status === "visible") {
    updates.status = "visible";
    updates.reportCount = 0;
  }

  try {
    await db.update(videoResources).set(updates).where(eq(videoResources.id, id));
  } catch (err) {
    if (isUniqueViolation(err)) return c.json({ error: "duplicate" }, 409);
    throw err;
  }
  if (data.status === "visible") {
    await db.delete(videoReports).where(eq(videoReports.videoId, id));
  }
  return c.json({ ok: true });
});

videoRoutes.post("/:id/vote", requireUser, async (c) => {
  const limited = rateOr429(c, "videos-vote", 30);
  if (limited) return limited;
  const db = getDb();
  const id = c.req.param("id");
  const user = c.get("user");
  const [video] = await db.select({ id: videoResources.id }).from(videoResources).where(eq(videoResources.id, id)).limit(1);
  if (!video) return c.json({ error: "Video not found" }, 404);

  const [existing] = await db
    .select({ id: videoVotes.id })
    .from(videoVotes)
    .where(and(eq(videoVotes.userId, user.uid), eq(videoVotes.videoId, id)))
    .limit(1);
  const toggle = upvoteToggle(Boolean(existing));
  if (toggle.remove && existing) {
    await db.delete(videoVotes).where(eq(videoVotes.id, existing.id));
  } else {
    await db.insert(videoVotes).values({ id: randomUUID(), videoId: id, userId: user.uid });
  }
  const [updated] = await db
    .update(videoResources)
    .set({
      upvotes: sql`greatest(${videoResources.upvotes} + ${toggle.delta}, 0)`,
      updatedAt: new Date(),
    })
    .where(eq(videoResources.id, id))
    .returning({ upvotes: videoResources.upvotes });
  return c.json({ ok: true, upvotes: updated?.upvotes ?? 0, user_vote: toggle.remove ? null : 1 });
});

videoRoutes.post("/:id/save", requireUser, async (c) => {
  const limited = rateOr429(c, "videos-save", 30);
  if (limited) return limited;
  const db = getDb();
  const id = c.req.param("id");
  const user = c.get("user");
  const [video] = await db.select({ id: videoResources.id }).from(videoResources).where(eq(videoResources.id, id)).limit(1);
  if (!video) return c.json({ error: "Video not found" }, 404);
  const [existing] = await db
    .select({ id: videoSaves.id })
    .from(videoSaves)
    .where(and(eq(videoSaves.userId, user.uid), eq(videoSaves.videoId, id)))
    .limit(1);
  if (existing) {
    await db.delete(videoSaves).where(eq(videoSaves.id, existing.id));
    return c.json({ ok: true, saved: false });
  }
  await db.insert(videoSaves).values({ id: randomUUID(), videoId: id, userId: user.uid });
  return c.json({ ok: true, saved: true });
});

videoRoutes.post("/:id/report", requireUser, async (c) => {
  const limited = rateOr429(c, "videos-report", 30);
  if (limited) return limited;
  const db = getDb();
  const id = c.req.param("id");
  const user = c.get("user");
  const [video] = await db.select().from(videoResources).where(eq(videoResources.id, id)).limit(1);
  if (!video) return c.json({ error: "Video not found" }, 404);

  const inserted = await db
    .insert(videoReports)
    .values({ id: randomUUID(), videoId: id, userId: user.uid })
    .onConflictDoNothing({ target: [videoReports.userId, videoReports.videoId] })
    .returning({ id: videoReports.id });
  if (inserted.length === 0) {
    return c.json({ ok: true, changed: false, hidden: video.status === "hidden" });
  }

  const nextCount = video.reportCount + 1;
  const hidden = nextCount >= REPORT_HIDE_AT || video.status === "hidden";
  await db
    .update(videoResources)
    .set({
      reportCount: nextCount,
      status: hidden ? "hidden" : video.status,
      updatedAt: new Date(),
    })
    .where(eq(videoResources.id, id));
  return c.json({ ok: true, changed: true, hidden });
});
