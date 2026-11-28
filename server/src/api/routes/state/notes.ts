import { Hono } from "hono";
import { and, desc, eq, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { getDb } from "../../../db/client.js";
import { userNotes } from "../../../db/schema.js";
import { env } from "../../../lib/env.js";
import type { AppVars } from "../../middleware/auth.js";
import { rateOr429 } from "../../middleware/rateLimit.js";

const NOTE_MAX = 100_000;
const NOTE_QUOTA = 20;

function noteFile(uid: string, id: string): string | null {
  if (!id || id.includes("/") || id.includes("\\") || id.includes("..")) return null;
  return join(env().FILES_ROOT, "notes", uid, `${id}.md`);
}

function noteBody(raw: string, title: string): string {
  const prefix = `# ${title}\n\n`;
  if (raw.startsWith(prefix)) return raw.slice(prefix.length);
  return raw.replace(/^# .*\r?\n\r?\n/, "");
}

export const noteRoutes = new Hono<AppVars>();

noteRoutes.get("/notes", async (c) => {
  const uid = c.get("user").uid;
  const rows = await getDb()
    .select()
    .from(userNotes)
    .where(eq(userNotes.userId, uid))
    .orderBy(desc(userNotes.createdAt))
    .limit(NOTE_QUOTA);
  return c.json({
    notes: rows.map((n) => ({
      id: n.id,
      title: n.title,
      bytes: n.bytes,
      created_at: n.createdAt.toISOString(),
      path: `/notes/${uid}/${n.id}.md`,
    })),
  });
});

noteRoutes.post("/notes", async (c) => {
  const hit = rateOr429(c, "notes", 20);
  if (hit) return hit;
  const uid = c.get("user").uid;
  const body = (await c.req.json().catch(() => null)) as { title?: string; body?: string } | null;
  const text = body?.body?.trim() || "";
  const title = (body?.title || "Note").trim().slice(0, 120);
  if (!text || Buffer.byteLength(text) > NOTE_MAX) {
    return c.json({ error: "Note is empty or too large" }, 400);
  }
  const db = getDb();
  const count = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(userNotes)
    .where(eq(userNotes.userId, uid));
  if ((count[0]?.n ?? 0) >= NOTE_QUOTA) return c.json({ error: "Note quota reached" }, 413);
  const id = randomUUID();
  const dir = join(env().FILES_ROOT, "notes", uid);
  await mkdir(dir, { recursive: true });
  const bytes = Buffer.byteLength(text);
  await Promise.all([
    writeFile(join(dir, `${id}.md`), `# ${title}\n\n${text}`, "utf8"),
    db.insert(userNotes).values({ id, userId: uid, title, bytes }),
  ]);
  return c.json({ id, path: `/notes/${uid}/${id}.md` }, 201);
});

noteRoutes.get("/notes/:id", async (c) => {
  const uid = c.get("user").uid;
  const id = c.req.param("id");
  const file = noteFile(uid, id);
  if (!file) return c.json({ error: "Not found" }, 404);
  const rows = await getDb()
    .select()
    .from(userNotes)
    .where(and(eq(userNotes.id, id), eq(userNotes.userId, uid)))
    .limit(1);
  const row = rows[0];
  if (!row) return c.json({ error: "Not found" }, 404);
  let body = "";
  try {
    body = noteBody(await readFile(file, "utf8"), row.title);
  } catch {
    body = "";
  }
  return c.json({
    id: row.id,
    title: row.title,
    body,
    created_at: row.createdAt.toISOString(),
  });
});

noteRoutes.patch("/notes/:id", async (c) => {
  const hit = rateOr429(c, "notes", 20);
  if (hit) return hit;
  const uid = c.get("user").uid;
  const id = c.req.param("id");
  const file = noteFile(uid, id);
  if (!file) return c.json({ error: "Not found" }, 404);
  const db = getDb();
  const rows = await db
    .select()
    .from(userNotes)
    .where(and(eq(userNotes.id, id), eq(userNotes.userId, uid)))
    .limit(1);
  if (!rows[0]) return c.json({ error: "Not found" }, 404);
  const body = (await c.req.json().catch(() => null)) as { title?: string; body?: string } | null;
  const text = body?.body?.trim() || "";
  const title = (body?.title || rows[0].title || "Note").trim().slice(0, 120);
  if (!text || Buffer.byteLength(text) > NOTE_MAX) {
    return c.json({ error: "Note is empty or too large" }, 400);
  }
  await Promise.all([
    writeFile(file, `# ${title}\n\n${text}`, "utf8"),
    db
      .update(userNotes)
      .set({ title, bytes: Buffer.byteLength(text) })
      .where(and(eq(userNotes.id, id), eq(userNotes.userId, uid))),
  ]);
  return c.json({ id, title, path: `/notes/${uid}/${id}.md` });
});

noteRoutes.delete("/notes/:id", async (c) => {
  const uid = c.get("user").uid;
  const id = c.req.param("id");
  const file = noteFile(uid, id);
  if (!file) return c.json({ error: "Not found" }, 404);
  const db = getDb();
  const rows = await db
    .select()
    .from(userNotes)
    .where(and(eq(userNotes.id, id), eq(userNotes.userId, uid)))
    .limit(1);
  if (!rows[0]) return c.json({ error: "Not found" }, 404);
  await Promise.all([
    unlink(file).catch(() => undefined),
    db.delete(userNotes).where(and(eq(userNotes.id, id), eq(userNotes.userId, uid))),
  ]);
  return c.json({ ok: true });
});
