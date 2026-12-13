import { createHash, randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { getDb } from "../../../db/client.js";
import { plannerCollaborators, plannerPlans, userSyncReceipts } from "../../../db/schema.js";
import type { AppVars } from "../../middleware/auth.js";
import { rateOr429 } from "../../middleware/rateLimit.js";

const draftSchema = z.object({
  operationId: z.uuid(),
  month: z.number().int().min(1).max(12),
  year: z.number().int().min(2000).max(2200),
  title: z.string().trim().min(1).max(200),
  data: z.record(z.string(), z.unknown()),
  base: z.object({ id: z.string().min(1).max(128), updatedAt: z.iso.datetime({ precision: 3 }) }).nullable(),
});

export const plannerDraftRoutes = new Hono<AppVars>();

plannerDraftRoutes.put("/planner/private-draft", async (c) => {
  c.header("Cache-Control", "private, no-store");
  const hit = rateOr429(c, "planner-private-draft", 60);
  if (hit) return hit;
  const parsed = draftSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: "Invalid private draft" }, 400);
  const { operationId, month, year, title, data, base } = parsed.data;
  if (Buffer.byteLength(JSON.stringify(data)) > 400_000) return c.json({ error: "Plan data exceeds size limit" }, 413);
  const hash = createHash("sha256").update(JSON.stringify([month, year, title, data, base])).digest("hex");
  const { uid, email } = c.get("user");
  const result = await getDb().transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('utility-drafts'), hashtext(${uid}))`);
    const [receipt] = await tx.select().from(userSyncReceipts).where(and(
      eq(userSyncReceipts.userId, uid), eq(userSyncReceipts.operationId, operationId),
    ));
    if (receipt) {
      if (receipt.kind !== "planner" || receipt.requestHash !== hash || !receipt.resultUpdatedAt) return null;
      return { id: receipt.targetId, updatedAt: receipt.resultUpdatedAt };
    }
    const scope = and(eq(plannerPlans.ownerId, uid), eq(plannerPlans.year, year), eq(plannerPlans.month, month));
    let saved: { id: string; updatedAt: Date } | undefined;
    const affected = { id: plannerPlans.id, updatedAt: plannerPlans.updatedAt };
    if (base) {
      const [current] = await tx.select().from(plannerPlans)
        .where(and(scope, eq(plannerPlans.id, base.id))).for("update");
      if (!current || current.isPublic || current.updatedAt.toISOString() !== base.updatedAt) return null;
      const [collaborator] = await tx.select({ id: plannerCollaborators.id }).from(plannerCollaborators)
        .where(eq(plannerCollaborators.planId, current.id)).limit(1);
      if (collaborator) return null;
      [saved] = await tx.update(plannerPlans).set({
        title, data,
        updatedAt: sql`greatest(clock_timestamp(), date_trunc('milliseconds', ${plannerPlans.updatedAt}) + interval '1 millisecond')`,
      }).where(eq(plannerPlans.id, current.id)).returning(affected);
    } else {
      [saved] = await tx.insert(plannerPlans).values({
        id: randomUUID(), ownerId: uid, ownerEmail: email, month, year, title, data, isPublic: false,
      }).onConflictDoNothing().returning(affected);
    }
    if (!saved) return null;
    await tx.insert(userSyncReceipts).values({
      userId: uid, operationId, kind: "planner", targetId: saved.id, requestHash: hash, resultUpdatedAt: saved.updatedAt,
    });
    return saved;
  });
  if (!result) return c.json({ code: "plan-conflict" }, 409);
  return c.json({ id: result.id, operationId, updated_at: result.updatedAt.toISOString() });
});
