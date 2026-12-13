import { Hono, type Context } from "hono";
import { getDb } from "../../db/client.js";
import { resourceUsage } from "../../db/schema.js";
import { requireInternalKey } from "../middleware/auth.js";
import { getBoss } from "../../worker/boss.js";
import { ingestDriveFile } from "../../lib/catalogIngest.js";
import {
  backfillProfilesFromFirestore,
  importFirestoreUsageHistory,
  removeProfileAndUsage,
} from "../../lib/profiles.js";
import { importProductState } from "../../lib/productImport.js";
import { importQa } from "../../lib/qaImport.js";
import { isPurgeableUserId, purgeUserData } from "../../lib/purgeUser.js";
import { plannerShareRoutes } from "./plannerShare.js";
import { env } from "../../lib/env.js";
import { z } from "zod";

export const internalRoutes = new Hono();

internalRoutes.use("*", requireInternalKey);
internalRoutes.route("/", plannerShareRoutes);

internalRoutes.post("/sync", async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as { mode?: string };
  const mode = body.mode === "full" ? "full" : "incremental";
  const boss = await getBoss();
  const id = await boss.send(
    "drive.sync",
    { mode },
    {
      // Full vault mirrors exceed the 15m default; keep incremental shorter.
      expireInSeconds: mode === "full" ? 6 * 60 * 60 : 2 * 60 * 60,
    },
  );
  return c.json({ ok: true, jobId: id, mode });
});

/** Indexes mirrored PDFs that have no search text yet (see worker pdf.backfill). */
internalRoutes.post("/pdf-backfill", async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const limit = body?.limit;
  if (limit !== undefined && (!Number.isInteger(limit) || limit < 1 || limit > 500)) {
    return c.json({ error: "Limit must be between 1 and 500" }, 400);
  }
  const boss = await getBoss();
  const id = await boss.send(
    "pdf.backfill",
    { limit, addPageLabels: body?.addPageLabels === true },
    { expireInSeconds: 2 * 60 * 60 },
  );
  return c.json({ ok: true, jobId: id });
});

/** Vercel calls this after an admin Drive upload so the vault updates without waiting for the sync. */
internalRoutes.post("/catalog/ingest", async (c) => {
  const body = (await c.req.json().catch(() => null)) as
    | { driveFileId?: unknown; path?: unknown }
    | null;
  const driveFileId = typeof body?.driveFileId === "string" ? body.driveFileId.trim() : "";
  const path = typeof body?.path === "string" ? body.path.trim() : "";
  if (!driveFileId || !path) {
    return c.json({ error: "driveFileId and path are required" }, 400);
  }
  const result = await ingestDriveFile(getDb(), { driveFileId, path });
  if (!result.ok) return c.json({ error: result.reason }, 422);
  return c.json({ ok: true, resourceId: result.resourceId, catalogChanged: result.catalog.changed });
});

const purgeInput = z.object({
  uid: z.string().refine(isPurgeableUserId),
  verifiedEmail: z.string().email().max(254).optional(),
});
async function purgeAccount(c: Context) {
  const input = purgeInput.safeParse(await c.req.json().catch(() => null));
  if (!input.success) return c.json({ error: "Invalid account identifier" }, 400);
  await purgeUserData(getDb(), env().FILES_ROOT, input.data.uid, input.data.verifiedEmail);
  return c.json({ ok: true });
}

internalRoutes.post("/account-purge", purgeAccount);
internalRoutes.post("/purge-user", purgeAccount);

/** One-time: planner, clipboard, and community data from Firestore. Refuses to run twice. */
internalRoutes.post("/product-state/import", async (c) => {
  const result = await importProductState(getDb());
  return c.json({ ok: true, ...result });
});

/** One-time: the Firestore Q&A board (questions, answers, votes, bookmarks). Refuses to run twice. */
internalRoutes.post("/qa/import", async (c) => {
  const result = await importQa(getDb());
  return c.json({ ok: true, ...result });
});

/** One-time: adds Firestore per-user open history onto Postgres usage. Refuses to run twice. */
internalRoutes.post("/usage-history/import", async (c) => {
  const result = await importFirestoreUsageHistory(getDb());
  return c.json({ ok: true, ...result });
});

/** One-time copy of Firestore users into the profile mirror. Re-runnable. */
internalRoutes.post("/profiles/backfill", async (c) => {
  const result = await backfillProfilesFromFirestore(getDb());
  return c.json({ ok: true, ...result });
});

/** Admin "remove user": drops the mirrored profile and its usage rows. */
internalRoutes.post("/profile-remove", async (c) => {
  const body = (await c.req.json().catch(() => null)) as { uid?: string } | null;
  if (!body?.uid) return c.json({ error: "uid required" }, 400);
  await removeProfileAndUsage(getDb(), body.uid);
  return c.json({ ok: true });
});

internalRoutes.get("/admin/usage", async (c) => {
  const db = getDb();
  const totals = await db.select().from(resourceUsage).limit(500);
  return c.json({ usage: totals });
});
