import { Hono } from "hono";
import { and, eq, sql } from "drizzle-orm";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { getDb } from "../../../db/client.js";
import { srsState } from "../../../db/schema.js";
import type { AppVars } from "../../middleware/auth.js";
import { rateOr429 } from "../../middleware/rateLimit.js";

export const srsRoutes = new Hono<AppVars>();
const srsPayload = z.object({
  decks: z.array(z.unknown()),
  cards: z.array(z.unknown()),
  baseUpdatedAt: z.iso.datetime({ precision: 3 }).nullable().optional(),
});

const nextTime = sql`greatest(clock_timestamp(), date_trunc('milliseconds', ${srsState.updatedAt}) + interval '1 millisecond')`;

srsRoutes.use("/srs", async (c, next) => {
  c.header("Cache-Control", "private, no-store");
  await next();
});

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
  const limited = rateOr429(c, "srs-save", 60);
  if (limited) return limited;
  const uid = c.get("user").uid;
  const parsed = srsPayload.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid SRS payload" }, 400);
  const { decks, cards, baseUpdatedAt } = parsed.data;
  const db = getDb();
  const address = eq(srsState.userId, uid);
  const columns = { updatedAt: srsState.updatedAt };
  const write = db.insert(srsState).values({ userId: uid, decks, cards });
  // Earlier clients send an unversioned PUT. The newest client supplies its
  // last confirmed revision, or null when it has confirmed an empty account.
  const [saved] = await (baseUpdatedAt === undefined
    ? write.onConflictDoUpdate({ target: srsState.userId, set: { decks, cards, updatedAt: nextTime } }).returning(columns)
    : baseUpdatedAt === null
      ? write.onConflictDoNothing().returning(columns)
      : db.update(srsState).set({ decks, cards, updatedAt: nextTime }).where(and(
        address, sql`date_trunc('milliseconds', ${srsState.updatedAt}) = ${baseUpdatedAt}::timestamptz`,
      )).returning(columns));
  if (saved) return c.json({ ok: true, updated_at: saved.updatedAt.toISOString() });
  const [current] = await db.select().from(srsState).where(address);
  // A lost acknowledgement can be retried while the same snapshot is current.
  if (current && isDeepStrictEqual(current.decks, decks) && isDeepStrictEqual(current.cards, cards)) {
    return c.json({ ok: true, updated_at: current.updatedAt.toISOString() });
  }
  return c.json({ code: "srs-conflict" }, 409);
});
