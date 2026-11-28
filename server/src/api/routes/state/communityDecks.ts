import { Hono } from "hono";
import { desc, eq, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { getDb } from "../../../db/client.js";
import { communityDeckUpvotes, communityDecks } from "../../../db/schema.js";
import type { AppVars } from "../../middleware/auth.js";
import { rateOr429 } from "../../middleware/rateLimit.js";

function deckDto(row: typeof communityDecks.$inferSelect, withCards: boolean) {
  const cards = Array.isArray(row.flashcards) ? row.flashcards : [];
  return {
    id: row.id,
    title: row.title,
    branch: row.branch,
    semester: row.semester,
    author_name: row.authorName || "",
    author_uid: row.authorUid,
    upvotes: row.upvotes,
    cardCount: cards.length,
    flashcards: withCards ? cards : [],
    created_at: row.createdAt.toISOString(),
  };
}

export const communityDeckRoutes = new Hono<AppVars>();

communityDeckRoutes.get("/community-decks", async (c) => {
  const rows = await getDb()
    .select()
    .from(communityDecks)
    .orderBy(desc(communityDecks.upvotes))
    .limit(50);
  return c.json({ decks: rows.map((r) => deckDto(r, false)) });
});

communityDeckRoutes.post("/community-decks", async (c) => {
  const hit = rateOr429(c, "decks", 10);
  if (hit) return hit;
  const uid = c.get("user").uid;
  const body = (await c.req.json().catch(() => null)) as {
    title?: string;
    branch?: string;
    semester?: number;
    author_name?: string;
    flashcards?: Array<{
      front?: string;
      back?: string;
      question?: string;
      answer?: string;
    }>;
  } | null;
  if (!body?.semester || !Array.isArray(body.flashcards) || body.flashcards.length === 0) {
    return c.json({ error: "Invalid deck payload" }, 400);
  }
  const normalizedCards = body.flashcards
    .slice(0, 200)
    .map((card) => ({
      front: String(card?.front ?? card?.question ?? "").trim(),
      back: String(card?.back ?? card?.answer ?? "").trim(),
    }))
    .filter((card) => card.front && card.back);

  if (normalizedCards.length === 0) {
    return c.json({ error: "Invalid deck payload" }, 400);
  }

  const id = randomUUID();
  await getDb().insert(communityDecks).values({
    id,
    title: (body.title || "Academic Flashcards").slice(0, 200),
    branch: (body.branch || "AIDS").slice(0, 32),
    semester: body.semester,
    authorName: (body.author_name || c.get("user").email?.split("@")[0] || "Student").slice(0, 80),
    authorUid: uid,
    flashcards: normalizedCards,
  });
  return c.json({ success: true, id });
});

communityDeckRoutes.get("/community-decks/:id", async (c) => {
  const id = c.req.param("id");
  const rows = await getDb().select().from(communityDecks).where(eq(communityDecks.id, id)).limit(1);
  if (!rows[0]) return c.json({ error: "Deck not found" }, 404);
  return c.json(deckDto(rows[0], true));
});

communityDeckRoutes.post("/community-decks/:id", async (c) => {
  const hit = rateOr429(c, "deck-upvote", 30);
  if (hit) return hit;
  const uid = c.get("user").uid;
  const id = c.req.param("id");
  const body = (await c.req.json().catch(() => null)) as { action?: string } | null;
  if (body?.action !== "upvote") return c.json({ error: "Unknown action" }, 400);

  const outcome = await getDb().transaction(async (tx) => {
    const existing = await tx
      .select({ upvotes: communityDecks.upvotes })
      .from(communityDecks)
      .where(eq(communityDecks.id, id))
      .limit(1);
    if (!existing[0]) return { missing: true as const };

    const inserted = await tx
      .insert(communityDeckUpvotes)
      .values({ id: `${uid}_${id}`, deckId: id, userId: uid })
      .onConflictDoNothing({
        target: [communityDeckUpvotes.userId, communityDeckUpvotes.deckId],
      })
      .returning({ id: communityDeckUpvotes.id });

    if (inserted.length === 0) {
      return {
        missing: false as const,
        alreadyUpvoted: true,
        upvotes: existing[0].upvotes,
      };
    }

    const updated = await tx
      .update(communityDecks)
      .set({ upvotes: sql`${communityDecks.upvotes} + 1` })
      .where(eq(communityDecks.id, id))
      .returning({ upvotes: communityDecks.upvotes });
    return {
      missing: false as const,
      alreadyUpvoted: false,
      upvotes: updated[0]?.upvotes ?? existing[0].upvotes + 1,
    };
  });

  if (outcome.missing) return c.json({ error: "Deck not found" }, 404);
  return c.json({
    success: true,
    upvotes: outcome.upvotes,
    ...(outcome.alreadyUpvoted ? { alreadyUpvoted: true } : {}),
  });
});

communityDeckRoutes.delete("/community-decks/:id", async (c) => {
  const uid = c.get("user").uid;
  const id = c.req.param("id");
  const db = getDb();
  const rows = await db.select().from(communityDecks).where(eq(communityDecks.id, id)).limit(1);
  if (!rows[0]) return c.json({ error: "Deck not found" }, 404);
  if (rows[0].authorUid !== uid) return c.json({ error: "Forbidden" }, 403);
  await db.delete(communityDecks).where(eq(communityDecks.id, id));
  return c.json({ ok: true });
});
