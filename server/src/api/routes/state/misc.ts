import { Hono } from "hono";
import { desc, eq } from "drizzle-orm";
import { getDb } from "../../../db/client.js";
import { healthMeta, studyPacks } from "../../../db/schema.js";
import { env, isAdminAccount } from "../../../lib/env.js";
import type { AppVars } from "../../middleware/auth.js";

export const miscStateRoutes = new Hono<AppVars>();

miscStateRoutes.get("/study-pack", async (c) => {
  const uid = c.get("user").uid;
  const semester = c.req.query("semester") || "";
  const db = getDb();

  const [personal, semPack] = await Promise.all([
    db
      .select()
      .from(studyPacks)
      .where(eq(studyPacks.scopeKey, `user:${uid}`))
      .orderBy(desc(studyPacks.createdAt))
      .limit(1),
    semester
      ? db
          .select()
          .from(studyPacks)
          .where(eq(studyPacks.scopeKey, `semester:${semester}`))
          .orderBy(desc(studyPacks.createdAt))
          .limit(1)
      : Promise.resolve([]),
  ]);

  const row = personal[0] || semPack[0];
  if (!row) return c.json({ pack: null });
  return c.json({ pack: row.payload, created_at: row.createdAt.toISOString() });
});

miscStateRoutes.get("/admin/status", async (c) => {
  if (!isAdminAccount(c.get("user"))) return c.json({ error: "Forbidden" }, 403);
  const meta = await getDb().select().from(healthMeta);
  const map = Object.fromEntries(meta.map((m) => [m.key, m.value]));
  let diskFreeRatio: number | null = null;
  try {
    const { statfs } = await import("node:fs/promises");
    const fs = await statfs(env().FILES_ROOT);
    diskFreeRatio = Math.round((Number(fs.bfree) / Number(fs.blocks)) * 1000) / 1000;
  } catch {
    diskFreeRatio = null;
  }
  return c.json({
    lastSyncAt: map.last_sync_at ?? null,
    ragChunkCount: map.rag_chunk_count ?? null,
    lastBackupAt: map.last_backup_at ?? null,
    lastRestoreAt: map.last_restore_at ?? null,
    lastStudyPackAt: map.last_study_pack_at ?? null,
    diskFreeRatio,
  });
});
