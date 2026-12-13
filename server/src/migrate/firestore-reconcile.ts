import { FieldPath, type Firestore, type QueryDocumentSnapshot } from "firebase-admin/firestore";
import { sql } from "drizzle-orm";
import { closeDb, getDb } from "../db/client.js";
import { healthMeta, plannerPlans, srsState } from "../db/schema.js";
import { adminAuth, adminFirestore } from "../lib/firebase.js";
import { reconcilePlans, reconcileSrs, type LegacyDocument } from "../lib/firestoreReconcile.js";

const PAGE_SIZE = 250;
const MAX_SOURCE_READS = 10_000;
let adminFirestoreIfOpened: Firestore | undefined;

async function collect(source: Firestore) {
  let reads = 0;
  async function read(collection: string, fields: string[]): Promise<LegacyDocument[]> {
    const rows: LegacyDocument[] = [];
    const query = source.collection(collection).orderBy(FieldPath.documentId()).select(...fields);
    let last: QueryDocumentSnapshot | undefined;
    while (true) {
      const size = Math.min(PAGE_SIZE, MAX_SOURCE_READS - reads);
      if (size < 1) throw new Error("Firestore dry-run read budget reached. No records applied.");
      const page = await (last ? query.startAfter(last) : query).limit(size).get();
      reads += Math.max(1, page.size);
      for (const doc of page.docs) rows.push({ id: doc.id, data: doc.data() });
      if (page.size < size) return rows;
      last = page.docs.at(-1);
    }
  }
  const plans = await read("planner_plans", ["owner_id", "owner_email", "month", "year", "title", "is_public", "updated_at", "data"]);
  const collaborators = await read("planner_collaborators", ["plan_id"]);
  const srs = await read("srs_data", ["data"]);
  return { plans, collaborators, srs, reads };
}

async function assertRecoveryProof() {
  const markers = await getDb().select().from(healthMeta);
  const values = new Map(markers.map((marker) => [marker.key, marker.value]));
  const now = Date.now();
  const fresh = (key: string, hours: number) => {
    const time = Date.parse(values.get(key) ?? "");
    return time <= now && now - time <= hours * 3_600_000;
  };
  if (values.get("last_restore_backend") !== "r2" || values.get("last_backup_backend") !== "r2" ||
      !fresh("last_restore_at", 8 * 24) || !fresh("last_backup_at", 26)) {
    throw new Error("Apply requires a successful R2 restore in the past eight days and a backup in the past 26 hours.");
  }
}

async function activeOwners(ids: string[]) {
  const unique = [...new Set(ids)];
  const active = new Set<string>();
  for (let offset = 0; offset < unique.length; offset += 100) {
    const batch = unique.slice(offset, offset + 100);
    const result = await adminAuth().getUsers(batch.map((uid) => ({ uid })));
    for (const user of result.users) if (!user.disabled) active.add(user.uid);
  }
  return active;
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 1 || args[0] !== "--apply")) throw new Error("Usage: firestore-reconcile [--apply]");
  const apply = args[0] === "--apply";
  if (apply) await assertRecoveryProof();
  adminFirestoreIfOpened = adminFirestore();
  const legacy = await collect(adminFirestoreIfOpened);
  const db = getDb();
  const sharedIds = new Set(legacy.collaborators.flatMap(({ data }) => typeof data.plan_id === "string" ? [data.plan_id] : []));
  const result = await db.transaction(async (tx) => {
    if (apply) await tx.execute(sql`select pg_advisory_xact_lock(hashtext('utility-firestore-reconcile'))`);
    const plans = reconcilePlans(legacy.plans, await tx.select().from(plannerPlans), sharedIds);
    const srs = reconcileSrs(legacy.srs, await tx.select().from(srsState));
    const imported = { plans: 0, srs: 0, unavailableOwners: 0 };
    if (apply) {
      const owners = await activeOwners([...plans.candidates.map((row) => row.ownerId), ...srs.candidates.map((row) => row.userId)]);
      for (const row of plans.candidates) {
        if (!owners.has(row.ownerId)) { imported.unavailableOwners++; continue; }
        imported.plans += (await tx.insert(plannerPlans).values(row).onConflictDoNothing().returning({ id: plannerPlans.id })).length;
      }
      for (const row of srs.candidates) {
        if (!owners.has(row.userId)) { imported.unavailableOwners++; continue; }
        imported.srs += (await tx.insert(srsState).values(row).onConflictDoNothing().returning({ id: srsState.userId })).length;
      }
    }
    return { plans: plans.report, srs: srs.report, imported };
  }, { accessMode: apply ? "read write" : "read only", isolationLevel: "repeatable read" });
  console.log(JSON.stringify({ mode: apply ? "apply" : "dry-run", reads: legacy.reads, collaboratorDocuments: legacy.collaborators.length, ...result }, null, 2));
}

try {
  await main();
} catch (error) {
  // Provider errors can contain project IDs or paths. Only print errors created by this CLI.
  const message = error instanceof Error ? error.message : "";
  console.error(/^(Usage:|Firestore dry-run read budget|Apply requires)/.test(message)
    ? message : "Reconciliation failed. Check PostgreSQL and Firebase connectivity and permissions.");
  process.exitCode = 1;
} finally {
  await closeDb();
  // gRPC can keep the process alive after the single report has completed.
  await adminFirestoreIfOpened?.terminate().catch(() => {});
}
