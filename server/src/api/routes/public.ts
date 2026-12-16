import { createHash } from "node:crypto";
import { Hono } from "hono";
import { eq } from "drizzle-orm";
import { getDb } from "../../db/client.js";
import { clipboardShares, clipboards, resourceContent, resources, workspaceCatalogs } from "../../db/schema.js";
import { retrieve } from "../../lib/retrieve.js";
import { rateIpOr429 } from "../middleware/rateLimit.js";
import { z } from "zod";

const RESOURCE_ID_RE = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-a[a-f0-9]{3}-[a-f0-9]{12}$/i;
const PREVIEW_MAX_CHARS = 900 * 1024;
const CATALOG_CACHE_HEADER = "public, max-age=30, s-maxage=60, stale-while-revalidate=300";

/** Unauthenticated reads. Share ids are unguessable; rows expire in 24h. */
export const publicRoutes = new Hono();
const searchParams = z.object({
  q: z.string().trim().min(3).max(120),
  year: z.string().regex(/^\d{4}-\d{4}$/),
  branch: z.string().regex(/^[A-Z]{2,12}$/),
  semester: z.coerce.number().int().min(1).max(8),
});

publicRoutes.get("/search", async (c) => {
  c.header("Cache-Control", "no-store");
  const parsed = searchParams.safeParse(c.req.query());
  if (!parsed.success) return c.json({ error: "Invalid search or academic scope" }, 400);
  const limited = rateIpOr429(c, "vault-search", 60);
  if (limited) return limited;
  const { q, year, branch, semester } = parsed.data;
  const [catalog] = await getDb()
    .select({ payload: workspaceCatalogs.payload })
    .from(workspaceCatalogs)
    .where(eq(workspaceCatalogs.id, `${year}__${branch}__${semester}`))
    .limit(1);
  const published = new Map(catalog?.payload.resources.map((item) => [item.id, item]));
  if (!published.size) return c.json({ results: [] });
  const { sources } = await retrieve({
    query: q, academicYear: year, branch, semester, resourceIds: [...published.keys()], lexicalOnly: true,
  });
  const seen = new Set<string>();
  const results = sources.flatMap((source) => {
    const item = published.get(source.resourceId);
    if (!item || seen.has(item.id)) return [];
    seen.add(item.id);
    return [{
      resource_id: item.id,
      title: item.title,
      subject_name: item.subject_name,
      section_label: source.sectionLabel ?? undefined,
      snippet: source.text.slice(0, 400),
    }];
  });
  return c.json({ results: results.slice(0, 8) });
});

/** Vault list for one academic scope (public, same data for every visitor). */
publicRoutes.get("/catalog", async (c) => {
  const year = c.req.query("year") ?? "";
  const branch = (c.req.query("branch") ?? "").toUpperCase();
  const semester = Number(c.req.query("semester"));
  if (!/^\d{4}-\d{4}$/.test(year) || !/^[A-Z]{2,12}$/.test(branch) || !Number.isInteger(semester)) {
    return c.json({ error: "Invalid scope" }, 400);
  }
  const rows = await getDb()
    .select()
    .from(workspaceCatalogs)
    .where(eq(workspaceCatalogs.id, `${year}__${branch}__${semester}`))
    .limit(1);
  const row = rows[0];
  const updatedAt = row ? row.updatedAt.toISOString() : null;
  const payload = row
    ? { ...row.payload, updatedAt }
    : { resources: [], subjects: [], syllabusUrl: null, updatedAt: null };
  const body = JSON.stringify(payload);
  const etag = `W/"${createHash("sha256").update(body).digest("base64url")}"`;
  c.header("Cache-Control", CATALOG_CACHE_HEADER);
  c.header("ETag", etag);
  if (updatedAt) c.header("X-Catalog-Updated-At", updatedAt);
  if (c.req.header("if-none-match") === etag) {
    return c.body(null, 304);
  }
  return c.text(body, 200, { "Content-Type": "application/json" });
});

/** Public source/notebook text preview for a synced vault resource. */
publicRoutes.get("/resources/:id/text", async (c) => {
  const id = (c.req.param("id") ?? "").trim();
  if (!RESOURCE_ID_RE.test(id)) {
    return c.json({ error: "Invalid id" }, 400);
  }
  const db = getDb();
  const rows = await db
    .select({ content: resourceContent.content })
    .from(resourceContent)
    .innerJoin(resources, eq(resources.id, resourceContent.resourceId))
    .where(eq(resourceContent.resourceId, id))
    .limit(1);
  const raw = rows[0]?.content;
  if (typeof raw !== "string" || raw.length === 0) {
    return c.json({ error: "No preview" }, 404);
  }
  const text = raw.length > PREVIEW_MAX_CHARS ? raw.slice(0, PREVIEW_MAX_CHARS) : raw;
  return c.json(
    { text },
    200,
    { "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800" },
  );
});

publicRoutes.get("/clipboard/:id", async (c) => {
  const id = c.req.param("id");
  if (!/^[abcdefghjkmnpqrstuvwxyz23456789]{6,16}$/.test(id)) {
    return c.json({ error: "Not found" }, 404);
  }
  const shares = await getDb().select().from(clipboardShares).where(eq(clipboardShares.id, id)).limit(1);
  const share = shares[0];
  if (!share) return c.json({ error: "Not found" }, 404);
  if (share.expiresAt.getTime() < Date.now()) {
    await getDb().delete(clipboardShares).where(eq(clipboardShares.id, id));
    return c.json({ error: "Link expired" }, 410);
  }
  const clips = await getDb().select().from(clipboards).where(eq(clipboards.userId, share.ownerId)).limit(1);
  const clip = clips[0];
  return c.json(
    {
      text: clip?.text ?? "",
      share_expires_at: share.expiresAt.toISOString(),
      drive_file_id: clip?.driveFileId ?? null,
      drive_file_name: clip?.driveFileName ?? null,
    },
    200,
    { "Cache-Control": "no-store" },
  );
});
