import { Hono } from "hono";
import { eq } from "drizzle-orm";
import { randomBytes } from "node:crypto";
import { getDb } from "../../../db/client.js";
import { clipboardShares, clipboards } from "../../../db/schema.js";
import type { AppVars } from "../../middleware/auth.js";
import { rateOr429 } from "../../middleware/rateLimit.js";

const CLIP_MAX = 32_000;
const SHARE_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";

function shareId(): string {
  const bytes = randomBytes(10);
  let out = "";
  for (let i = 0; i < 10; i += 1) {
    out += SHARE_ALPHABET[bytes[i]! % SHARE_ALPHABET.length];
  }
  return out;
}

export const clipboardRoutes = new Hono<AppVars>();

clipboardRoutes.get("/clipboard", async (c) => {
  const hit = rateOr429(c, "clip-get", 60);
  if (hit) return hit;
  const uid = c.get("user").uid;
  const rows = await getDb().select().from(clipboards).where(eq(clipboards.userId, uid)).limit(1);
  const row = rows[0];
  if (!row) {
    return c.json({
      text: "",
      updated_at: null,
      share_id: null,
      share_expires_at: null,
      drive_file_id: null,
      drive_file_name: null,
    });
  }
  const expired = row.shareExpiresAt ? row.shareExpiresAt.getTime() < Date.now() : false;
  return c.json({
    text: row.text,
    updated_at: row.updatedAt?.toISOString() ?? null,
    share_id: expired ? null : row.shareId,
    share_expires_at: expired ? null : row.shareExpiresAt?.toISOString() ?? null,
    drive_file_id: row.driveFileId,
    drive_file_name: row.driveFileName,
  });
});

clipboardRoutes.put("/clipboard", async (c) => {
  const hit = rateOr429(c, "clip-put", 20);
  if (hit) return hit;
  const uid = c.get("user").uid;
  const body = (await c.req.json().catch(() => null)) as {
    text?: string;
    drive_file_id?: string | null;
    drive_file_name?: string | null;
  } | null;
  if (!body || typeof body.text !== "string" || body.text.length > CLIP_MAX) {
    return c.json({ error: "Invalid payload" }, 400);
  }
  const now = new Date();
  const [saved] = await getDb()
    .insert(clipboards)
    .values({
      userId: uid,
      text: body.text,
      updatedAt: now,
      driveFileId: body.drive_file_id ?? null,
      driveFileName: body.drive_file_name ?? null,
    })
    .onConflictDoUpdate({
      target: clipboards.userId,
      set: {
        text: body.text,
        updatedAt: now,
        driveFileId: body.drive_file_id ?? null,
        driveFileName: body.drive_file_name ?? null,
      },
    })
    .returning({
      shareId: clipboards.shareId,
      shareExpiresAt: clipboards.shareExpiresAt,
    });
  const expired = saved?.shareExpiresAt ? saved.shareExpiresAt.getTime() < Date.now() : false;
  return c.json({
    ok: true,
    updated_at: now.toISOString(),
    share_id: expired ? null : (saved?.shareId ?? null),
    share_expires_at: expired || !saved?.shareExpiresAt ? null : saved.shareExpiresAt.toISOString(),
  });
});

clipboardRoutes.post("/clipboard/share", async (c) => {
  const hit = rateOr429(c, "clip-share", 8);
  if (hit) return hit;
  const uid = c.get("user").uid;
  const id = shareId();
  const expires = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const db = getDb();
  const existing = await db.select().from(clipboards).where(eq(clipboards.userId, uid)).limit(1);

  await Promise.all([
    existing[0]?.shareId
      ? db.delete(clipboardShares).where(eq(clipboardShares.id, existing[0].shareId))
      : null,
    db.insert(clipboardShares).values({ id, ownerId: uid, expiresAt: expires }),
    db
      .insert(clipboards)
      .values({ userId: uid, text: existing[0]?.text ?? "", shareId: id, shareExpiresAt: expires, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: clipboards.userId,
        set: { shareId: id, shareExpiresAt: expires },
      }),
  ].filter(Boolean));
  return c.json({ share_id: id, share_expires_at: expires.toISOString() });
});

clipboardRoutes.delete("/clipboard/share", async (c) => {
  const uid = c.get("user").uid;
  const db = getDb();
  const existing = await db.select().from(clipboards).where(eq(clipboards.userId, uid)).limit(1);
  await Promise.all([
    existing[0]?.shareId
      ? db.delete(clipboardShares).where(eq(clipboardShares.id, existing[0].shareId))
      : null,
    db.update(clipboards).set({ shareId: null, shareExpiresAt: null }).where(eq(clipboards.userId, uid)),
  ].filter(Boolean));
  return c.json({ ok: true, share_id: null });
});
