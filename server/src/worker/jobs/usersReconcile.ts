import { eq, inArray } from "drizzle-orm";
import { getDb } from "../../db/client.js";
import {
  activityLogs,
  qaAnswers,
  qaQuestions,
  qaSaved,
  qaVotes,
  resourceUsage,
  visualizeTelemetry,
} from "../../db/schema.js";
import { adminAuth } from "../../lib/firebase.js";
import { listVideoActorIds, purgeUserVideoRows } from "../../lib/videos.js";

/**
 * Nightly: remove Postgres rows whose Firebase Auth user no longer exists.
 * Samples activity logs plus video votes, saves, reports, and requests.
 */
export async function runUsersReconcile(): Promise<void> {
  const db = getDb();
  const activityRows = await db
    .selectDistinct({ userId: activityLogs.userId })
    .from(activityLogs)
    .limit(2000);
  const videoActors = await listVideoActorIds(db, 2000);
  const candidates: string[] = [];
  const seen = new Set<string>();
  for (const userId of [...activityRows.map((row) => row.userId), ...videoActors]) {
    if (!userId || seen.has(userId) || candidates.length >= 2000) continue;
    seen.add(userId);
    candidates.push(userId);
  }
  const auth = adminAuth();
  const gone: string[] = [];
  for (let i = 0; i < candidates.length; i += 100) {
    const chunk = candidates.slice(i, i + 100);
    const res = await auth.getUsers(chunk.map((uid) => ({ uid })));
    for (const missing of res.notFound) {
      if ("uid" in missing && missing.uid) {
        gone.push(missing.uid);
      }
    }
  }
  for (const uid of gone) {
    await db.delete(activityLogs).where(eq(activityLogs.userId, uid));
    await db.delete(resourceUsage).where(eq(resourceUsage.userId, uid));
    await db.delete(visualizeTelemetry).where(eq(visualizeTelemetry.userId, uid));
    await db.delete(qaVotes).where(eq(qaVotes.userId, uid));
    await db.delete(qaSaved).where(eq(qaSaved.userId, uid));
    const owned = await db
      .select({ id: qaQuestions.id })
      .from(qaQuestions)
      .where(eq(qaQuestions.userId, uid));
    const qids = owned.map((q) => q.id);
    if (qids.length) {
      await db.delete(qaAnswers).where(inArray(qaAnswers.questionId, qids));
      await db.delete(qaQuestions).where(inArray(qaQuestions.id, qids));
    }
    await db.delete(qaAnswers).where(eq(qaAnswers.userId, uid));
    await purgeUserVideoRows(db, uid);
  }
  console.log(`users.reconcile removed=${gone.length}`);
}
