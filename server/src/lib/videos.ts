import { eq, sql } from "drizzle-orm";
import type { getDb } from "../db/client.js";
import {
  videoReports,
  videoRequests,
  videoResources,
  videoSaves,
  videoVotes,
} from "../db/schema.js";
import { thumbnailFallback } from "./youtubeUrl.js";

type Db = ReturnType<typeof getDb>;

/** Only this admin account may publish, edit, or approve videos. */
export const VIDEO_PUBLISHER_EMAIL = "daniaryan212@gmail.com";

export function isVideoPublisherAccount(
  user: { email?: string | null },
  isAdmin: boolean,
): boolean {
  if (!isAdmin) return false;
  return user.email?.trim().toLowerCase() === VIDEO_PUBLISHER_EMAIL;
}

export const VIDEO_KINDS = [
  "concept",
  "numericals",
  "revision",
  "full-lecture",
  "crash-course",
] as const;

export type VideoKind = (typeof VIDEO_KINDS)[number];
export const REPORT_HIDE_AT = 3;

export function normalizeVideoQuery(raw: string): string {
  return raw.trim().normalize("NFC").toLowerCase();
}

/** Tokens for an AND match. Queries shorter than 2 characters search nothing. */
const SEARCH_STOPWORDS = new Set(["of", "the", "a", "an", "to", "for", "and", "in", "on"]);

/** Case-folded tokens. Tiny stopwords are dropped so "unit 3 of ML" still matches. */
export function videoQueryTokens(raw: string): string[] {
  const q = normalizeVideoQuery(raw);
  if (q.length < 2) return [];
  return q
    .split(/\s+/)
    .filter((token) => token && !SEARCH_STOPWORDS.has(token))
    .slice(0, 8);
}

export function escapeLike(token: string): string {
  return token.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
}

/** Every token must appear in the stored search text (NFC, case-folded). */
export function matchesAllTokens(searchText: string, tokens: string[]): boolean {
  const hay = searchText.normalize("NFC").toLowerCase();
  return tokens.every((token) => hay.includes(token.normalize("NFC").toLowerCase()));
}

export function isUniqueViolation(err: unknown): boolean {
  let current: unknown = err;
  for (let depth = 0; depth < 6 && current && typeof current === "object"; depth += 1) {
    if ("code" in current && (current as { code?: unknown }).code === "23505") return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}

export function upvoteToggle(hasVote: boolean): { remove: boolean; delta: number } {
  if (hasVote) return { remove: true, delta: -1 };
  return { remove: false, delta: 1 };
}

export function applyReport(input: {
  alreadyReported: boolean;
  reportCount: number;
  status: "visible" | "hidden";
}): { reportCount: number; status: "visible" | "hidden"; changed: boolean } {
  if (input.alreadyReported) {
    return { reportCount: input.reportCount, status: input.status, changed: false };
  }
  const reportCount = input.reportCount + 1;
  const status = reportCount >= REPORT_HIDE_AT ? "hidden" : input.status;
  return { reportCount, status, changed: true };
}

export type BulkItem =
  | { url: string; id: string }
  | { url: string; error: "duplicate" | "bad_url" | "oembed" };

export function bulkOutcome(
  url: string,
  outcome: "ok" | "duplicate" | "bad_url" | "oembed",
  id?: string,
): BulkItem {
  if (outcome === "ok" && id) return { url, id };
  if (outcome === "duplicate" || outcome === "bad_url" || outcome === "oembed") {
    return { url, error: outcome };
  }
  return { url, error: "oembed" };
}

export type OEmbedMeta = {
  title: string;
  channel: string;
  thumbnailUrl: string;
};

type FetchLike = (
  input: string,
  init?: { signal?: AbortSignal },
) => Promise<{ ok: boolean; json: () => Promise<unknown> }>;

/** Home-server oEmbed. Ignores the embed HTML. Null when the title is missing. */
export async function fetchYouTubeOEmbed(
  youtubeId: string,
  fetchImpl: FetchLike = fetch,
): Promise<OEmbedMeta | null> {
  const endpoint = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(
    `https://www.youtube.com/watch?v=${youtubeId}`,
  )}`;
  try {
    const res = await fetchImpl(endpoint, { signal: AbortSignal.timeout(4_000) });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      title?: unknown;
      author_name?: unknown;
      thumbnail_url?: unknown;
    };
    const title = typeof data.title === "string" ? data.title.trim() : "";
    if (!title) return null;
    const channel = typeof data.author_name === "string" ? data.author_name.trim().slice(0, 200) : "";
    const thumb =
      typeof data.thumbnail_url === "string" && data.thumbnail_url.startsWith("https://")
        ? data.thumbnail_url.slice(0, 500)
        : thumbnailFallback(youtubeId);
    return { title: title.slice(0, 300), channel, thumbnailUrl: thumb };
  } catch {
    return null;
  }
}

export type VideoRequestInsert = {
  id: string;
  userId: string;
  academicYear: string;
  branch: string;
  semester: number;
  subject: string | null;
  topic: string;
  note: string | null;
  youtubeUrl: string | null;
  status: "open";
};

/** A request row. It never carries catalog fields, so posting a request cannot publish a video. */
export function buildVideoRequestInsert(input: {
  id: string;
  userId: string;
  academicYear: string;
  branch: string;
  semester: number;
  subject?: string | null;
  topic: string;
  note?: string | null;
  youtubeUrl?: string | null;
}): VideoRequestInsert {
  return {
    id: input.id,
    userId: input.userId,
    academicYear: input.academicYear,
    branch: input.branch,
    semester: input.semester,
    subject: input.subject?.trim() || null,
    topic: input.topic.trim(),
    note: input.note?.trim() || null,
    youtubeUrl: input.youtubeUrl?.trim() || null,
    status: "open",
  };
}

export async function insertVideoRequest(db: Db, row: VideoRequestInsert): Promise<void> {
  await db.insert(videoRequests).values({
    id: row.id,
    userId: row.userId,
    academicYear: row.academicYear,
    branch: row.branch,
    semester: row.semester,
    subject: row.subject,
    topic: row.topic,
    note: row.note,
    youtubeUrl: row.youtubeUrl,
    status: row.status,
  });
}

/** Distinct uids that only show up on video votes, saves, reports, or requests. */
export async function listVideoActorIds(db: Db, limit: number): Promise<string[]> {
  const [votes, saves, reports, requests] = await Promise.all([
    db.selectDistinct({ userId: videoVotes.userId }).from(videoVotes).limit(limit),
    db.selectDistinct({ userId: videoSaves.userId }).from(videoSaves).limit(limit),
    db.selectDistinct({ userId: videoReports.userId }).from(videoReports).limit(limit),
    db.selectDistinct({ userId: videoRequests.userId }).from(videoRequests).limit(limit),
  ]);
  return [...votes, ...saves, ...reports, ...requests].map((row) => row.userId);
}

/**
 * Delete a person's votes, saves, reports, and requests.
 * Recompute counters. Anonymise added_by. Keep the video row and its status.
 */
export async function purgeUserVideoRows(db: Pick<Db, "select" | "delete" | "execute" | "update">, uid: string): Promise<void> {
  const [voteRows, reportRows] = await Promise.all([
    db.select({ videoId: videoVotes.videoId }).from(videoVotes).where(eq(videoVotes.userId, uid)),
    db
      .select({ videoId: videoReports.videoId })
      .from(videoReports)
      .where(eq(videoReports.userId, uid)),
  ]);
  const ids = [...new Set([...voteRows, ...reportRows].map((row) => row.videoId))];

  await db.delete(videoVotes).where(eq(videoVotes.userId, uid));
  await db.delete(videoSaves).where(eq(videoSaves.userId, uid));
  await db.delete(videoReports).where(eq(videoReports.userId, uid));
  await db.delete(videoRequests).where(eq(videoRequests.userId, uid));

  if (ids.length > 0) {
    const idList = sql.join(ids.map((id) => sql`${id}`), sql`, `);
    await db.execute(sql`
      UPDATE video_resources AS v
      SET upvotes = (SELECT count(*)::int FROM video_votes WHERE video_id = v.id),
          report_count = (SELECT count(*)::int FROM video_reports WHERE video_id = v.id),
          updated_at = now()
      WHERE v.id IN (${idList})
    `);
  }

  await db
    .update(videoResources)
    .set({ addedBy: null, updatedAt: new Date() })
    .where(eq(videoResources.addedBy, uid));
}

export type VideoListCursor = {
  upvotes: number;
  createdAt: Date;
  id: string;
};

/** Opaque keyset for the browse order: upvotes, then newest, then id. */
export function encodeVideoCursor(row: VideoListCursor): string {
  return Buffer.from(
    JSON.stringify({ u: row.upvotes, t: row.createdAt.toISOString(), id: row.id }),
    "utf8",
  ).toString("base64url");
}

export function decodeVideoCursor(raw: string): VideoListCursor | null {
  try {
    const parsed = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as {
      u?: unknown;
      t?: unknown;
      id?: unknown;
    };
    if (typeof parsed.u !== "number" || !Number.isInteger(parsed.u) || parsed.u < 0) return null;
    if (typeof parsed.t !== "string" || typeof parsed.id !== "string" || parsed.id.length < 8) return null;
    const createdAt = new Date(parsed.t);
    if (Number.isNaN(createdAt.getTime())) return null;
    return { upvotes: parsed.u, createdAt, id: parsed.id };
  } catch {
    return null;
  }
}
