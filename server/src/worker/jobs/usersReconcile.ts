import { eq } from "drizzle-orm";
import { getDb } from "../../db/client.js";
import { healthMeta } from "../../db/schema.js";
import { env } from "../../lib/env.js";
import { adminAuth } from "../../lib/firebase.js";
import { listStoredUserIds, purgeUserData, resumeFilePurges } from "../../lib/purgeUser.js";

const CURSOR = "users_reconcile_cursor";
const PAGE_SIZE = 2_000;

export async function runUsersReconcile(): Promise<void> {
  const db = getDb();
  const filesRoot = env().FILES_ROOT;
  await resumeFilePurges(db, filesRoot);
  const [previous] = await db.select({ value: healthMeta.value }).from(healthMeta)
    .where(eq(healthMeta.key, CURSOR)).limit(1);
  const candidates = await listStoredUserIds(db, previous?.value ?? "", PAGE_SIZE);
  const auth = adminAuth();
  const missingIds: string[] = [];
  for (let index = 0; index < candidates.length; index += 100) {
    const batch = candidates.slice(index, index + 100);
    const result = await auth.getUsers(batch.map((uid) => ({ uid })));
    for (const user of result.notFound) {
      if ("uid" in user && user.uid) missingIds.push(user.uid);
    }
  }
  // A Firebase project or credentials change should never look like a bulk deletion.
  if (missingIds.length >= 10 && missingIds.length / candidates.length > 0.2) {
    throw new Error("User cleanup paused after an unusual number of missing accounts");
  }
  for (const uid of missingIds) await purgeUserData(db, filesRoot, uid);
  const value = candidates.length === PAGE_SIZE ? candidates.at(-1) ?? "" : "";
  await db.insert(healthMeta).values({ key: CURSOR, value })
    .onConflictDoUpdate({ target: healthMeta.key, set: { value, updatedAt: new Date() } });
  console.log("users.reconcile", { checked: candidates.length, removed: missingIds.length });
}
