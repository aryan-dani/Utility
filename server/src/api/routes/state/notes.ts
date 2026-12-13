import { Hono } from "hono";
import { and, desc, eq, sql } from "drizzle-orm";
import { createHash, randomUUID } from "node:crypto";
import { readFile, unlink } from "node:fs/promises";
import { join } from "node:path";
import { z } from "zod";
import { getDb } from "../../../db/client.js";
import { deletedNotes, userNotes, userSyncReceipts } from "../../../db/schema.js";
import { env } from "../../../lib/env.js";
import { isPurgeableUserId } from "../../../lib/purgeUser.js";
import type { AppVars } from "../../middleware/auth.js";
import { rateOr429 } from "../../middleware/rateLimit.js";

const NOTE_QUOTA = 20;
const noteTextSchema = z.object({
  title: z.string().trim().max(120).optional().transform((value) => value || "Note"),
  body: z.string().trim().min(1).refine((value) => Buffer.byteLength(value) <= 100_000),
});
const syncSchema = noteTextSchema.extend({
  operationId: z.uuid(),
  baseRevision: z.number().int().positive().max(2_147_483_646).nullable(),
});

type Db = ReturnType<typeof getDb>;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export async function lockNotes(tx: Tx, uid: string) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('utility-drafts'), hashtext(${uid}))`);
}

function noteAddress(uid: string, id: string) {
  return and(eq(userNotes.id, id), eq(userNotes.userId, uid));
}

function noteFile(uid: string, id: string): string | null {
  if (!isPurgeableUserId(uid) || !/^[\w-]{1,128}$/.test(id)) return null;
  return join(env().FILES_ROOT, "notes", uid, `${id}.md`);
}

function noteBody(raw: string, title: string): string {
  const prefix = `# ${title}\n\n`;
  if (raw.startsWith(prefix)) return raw.slice(prefix.length);
  return raw.replace(/^# .*\r?\n\r?\n/, "");
}

async function hasRoom(tx: Tx, uid: string) {
  const [row] = await tx.select({ n: sql<number>`count(*)::int` }).from(userNotes).where(eq(userNotes.userId, uid));
  return (row?.n ?? 0) < NOTE_QUOTA;
}

export const noteRoutes = new Hono<AppVars>();
noteRoutes.use("/notes", async (c, next) => {
  c.header("Cache-Control", "private, no-store");
  await next();
});
noteRoutes.use("/notes/*", async (c, next) => {
  c.header("Cache-Control", "private, no-store");
  await next();
});

noteRoutes.get("/notes", async (c) => {
  const uid = c.get("user").uid;
  const rows = await getDb().select({
    id: userNotes.id, title: userNotes.title, bytes: userNotes.bytes,
    createdAt: userNotes.createdAt, revision: userNotes.revision,
  }).from(userNotes).where(eq(userNotes.userId, uid)).orderBy(desc(userNotes.createdAt)).limit(NOTE_QUOTA);
  return c.json({
    notes: rows.map((row) => ({
      id: row.id, title: row.title, bytes: row.bytes, revision: row.revision,
      created_at: row.createdAt.toISOString(), path: `/notes/${uid}/${row.id}.md`,
    })),
  });
});

noteRoutes.get("/notes/:id", async (c) => {
  const uid = c.get("user").uid;
  const id = c.req.param("id");
  const file = noteFile(uid, id);
  if (!file) return c.json({ error: "Note not found" }, 404);
  const [row] = await getDb().select().from(userNotes).where(noteAddress(uid, id)).limit(1);
  if (!row) return c.json({ error: "Note not found" }, 404);
  let body = row.body;
  if (body === null) {
    try {
      body = noteBody(await readFile(file, "utf8"), row.title);
    } catch {
      return c.json({ error: "Legacy note text temporarily unavailable" }, 503);
    }
  }
  return c.json({ id, title: row.title, body, revision: row.revision, created_at: row.createdAt.toISOString() });
});

noteRoutes.put("/notes/:id/sync", async (c) => {
  const limited = rateOr429(c, "note-sync", 60);
  if (limited) return limited;
  const uid = c.get("user").uid;
  const id = c.req.param("id");
  const input = syncSchema.safeParse(await c.req.json().catch(() => null));
  if (!noteFile(uid, id) || !input.success) return c.json({ error: "Invalid note operation" }, 400);
  const { operationId, title, body, baseRevision } = input.data;
  const requestHash = createHash("sha256").update(JSON.stringify([id, baseRevision, title, body])).digest("hex");
  const result = await getDb().transaction(async (tx) => {
    await lockNotes(tx, uid);
    const [receipt] = await tx.select().from(userSyncReceipts).where(and(
      eq(userSyncReceipts.userId, uid), eq(userSyncReceipts.operationId, operationId),
    )).limit(1);
    const [row] = await tx.select({ revision: userNotes.revision }).from(userNotes).where(noteAddress(uid, id)).limit(1);
    if (receipt) {
      if (receipt.kind !== "note" || receipt.revision === null || receipt.requestHash !== requestHash) {
        return { status: 409, code: "operation-reused" } as const;
      }
      return row
        ? { status: 200, revision: receipt.revision } as const
        : { status: 409, code: "note-deleted" } as const;
    }

    const changes = { title, body, bytes: Buffer.byteLength(body) };
    let revision: number;
    if (baseRevision === null) {
      const [deleted] = await tx.select({ noteId: deletedNotes.noteId }).from(deletedNotes)
        .where(and(eq(deletedNotes.userId, uid), eq(deletedNotes.noteId, id))).limit(1);
      if (deleted) return { status: 409, code: "note-deleted" } as const;
      if (row) return { status: 409, code: "note-conflict" } as const;
      if (!(await hasRoom(tx, uid))) return { status: 413, code: "note-quota" } as const;
      const [created] = await tx.insert(userNotes).values({ id, userId: uid, ...changes })
        .onConflictDoNothing().returning({ revision: userNotes.revision });
      if (!created) return { status: 409, code: "note-conflict" } as const;
      revision = created.revision;
    } else {
      if (!row) return { status: 409, code: "note-deleted" } as const;
      if (row.revision !== baseRevision) return { status: 409, code: "note-conflict" } as const;
      revision = row.revision + 1;
      await tx.update(userNotes).set({ ...changes, revision }).where(noteAddress(uid, id));
    }
    await tx.insert(userSyncReceipts).values({ userId: uid, operationId, kind: "note", targetId: id, requestHash, revision });
    return { status: 200, revision } as const;
  });
  if (result.status !== 200) return c.json({ code: result.code }, result.status);
  return c.json({ id, operationId, revision: result.revision });
});

// Keep the existing app clients compatible while storing all new revisions in PostgreSQL.
noteRoutes.post("/notes", async (c) => {
  const limited = rateOr429(c, "notes", 20);
  if (limited) return limited;
  const uid = c.get("user").uid;
  const parsed = noteTextSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid note" }, 400);
  const id = randomUUID();
  const created = await getDb().transaction(async (tx) => {
    await lockNotes(tx, uid);
    if (!(await hasRoom(tx, uid))) return false;
    await tx.insert(userNotes).values({ id, userId: uid, ...parsed.data, bytes: Buffer.byteLength(parsed.data.body) });
    return true;
  });
  return created ? c.json({ id, path: `/notes/${uid}/${id}.md`, revision: 1 }, 201)
    : c.json({ error: "Note quota reached" }, 413);
});

noteRoutes.patch("/notes/:id", async (c) => {
  const limited = rateOr429(c, "notes", 20);
  if (limited) return limited;
  const uid = c.get("user").uid;
  const id = c.req.param("id");
  const parsed = noteTextSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid note" }, 400);
  const [updated] = await getDb().transaction(async (tx) => {
    await lockNotes(tx, uid);
    return tx.update(userNotes)
      .set({ ...parsed.data, bytes: Buffer.byteLength(parsed.data.body), revision: sql`${userNotes.revision} + 1` })
      .where(noteAddress(uid, id)).returning({ revision: userNotes.revision });
  });
  return updated ? c.json({ id, title: parsed.data.title, path: `/notes/${uid}/${id}.md`, revision: updated.revision })
    : c.json({ error: "Note not found" }, 404);
});

noteRoutes.delete("/notes/:id", async (c) => {
  const uid = c.get("user").uid;
  const id = c.req.param("id");
  const file = noteFile(uid, id);
  if (!file) return c.json({ error: "Note not found" }, 404);
  const removed = await getDb().transaction(async (tx) => {
    await lockNotes(tx, uid);
    const [owned] = await tx.delete(userNotes).where(noteAddress(uid, id)).returning({ id: userNotes.id });
    if (owned) {
      await tx.insert(deletedNotes).values({ userId: uid, noteId: id }).onConflictDoNothing();
      await tx.delete(userSyncReceipts).where(and(
        eq(userSyncReceipts.userId, uid), eq(userSyncReceipts.kind, "note"), eq(userSyncReceipts.targetId, id),
      ));
      return true;
    }
    const [removed] = await tx.select({ noteId: deletedNotes.noteId }).from(deletedNotes)
      .where(and(eq(deletedNotes.noteId, id), eq(deletedNotes.userId, uid))).limit(1);
    return Boolean(removed);
  });
  if (!removed) return c.json({ error: "Note not found" }, 404);
  try {
    await unlink(file);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  return c.json({ ok: true });
});
