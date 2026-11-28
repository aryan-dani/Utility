import { Hono } from "hono";
import { eq } from "drizzle-orm";
import { getDb } from "../../../db/client.js";
import { srsState } from "../../../db/schema.js";
import type { AppVars } from "../../middleware/auth.js";

export const srsRoutes = new Hono<AppVars>();

srsRoutes.get("/srs", async (c) => {
  const uid = c.get("user").uid;
  const rows = await getDb().select().from(srsState).where(eq(srsState.userId, uid)).limit(1);
  const row = rows[0];
  if (!row) return c.json({ decks: [], cards: [], updated_at: null });
  return c.json({
    decks: row.decks,
    cards: row.cards,
    updated_at: row.updatedAt.toISOString(),
  });
});

srsRoutes.put("/srs", async (c) => {
  const uid = c.get("user").uid;
  const body = (await c.req.json().catch(() => null)) as {
    decks?: unknown;
    cards?: unknown;
    updated_at?: string;
  } | null;
  if (!body || !Array.isArray(body.decks) || !Array.isArray(body.cards)) {
    return c.json({ error: "Invalid SRS payload" }, 400);
  }
  const updatedAt = body.updated_at ? new Date(body.updated_at) : new Date();
  await getDb()
    .insert(srsState)
    .values({ userId: uid, decks: body.decks, cards: body.cards, updatedAt })
    .onConflictDoUpdate({
      target: srsState.userId,
      set: { decks: body.decks, cards: body.cards, updatedAt },
    });
  return c.json({ ok: true, updated_at: updatedAt.toISOString() });
});
