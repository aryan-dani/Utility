import { and, eq } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { getDb } from "../../db/client.js";
import { plannerPlans } from "../../db/schema.js";

const inputSchema = z.object({
  planId: z.string().regex(/^[\w-]{1,128}$/),
  legacy: z.object({
    ownerUid: z.string().min(1).max(128),
    month: z.number().int().min(1).max(12),
    year: z.number().int().min(2000).max(2100),
  }).optional(),
});

export const plannerShareRoutes = new Hono();

// Mounted under /internal. A private plan returns no metadata or task data.
plannerShareRoutes.post("/planner-share", async (c) => {
  c.header("Cache-Control", "private, no-store");
  const input = inputSchema.safeParse(await c.req.json().catch(() => null));
  if (!input.success) return c.json({ error: "Invalid plan reference" }, 400);

  const { planId, legacy } = input.data;
  const db = getDb();
  const lookup = () => db.select({
    id: plannerPlans.id,
    title: plannerPlans.title,
    month: plannerPlans.month,
    year: plannerPlans.year,
    data: plannerPlans.data,
    isPublic: plannerPlans.isPublic,
  }).from(plannerPlans);

  let [plan] = await lookup().where(eq(plannerPlans.id, planId)).limit(1);
  if (!plan && legacy) {
    // Legacy IDs can differ for the same owner and month after an import.
    [plan] = await lookup().where(and(
      eq(plannerPlans.ownerId, legacy.ownerUid),
      eq(plannerPlans.month, legacy.month),
      eq(plannerPlans.year, legacy.year),
    )).limit(1);
  }
  if (!plan) return c.json({ state: "missing" });
  if (!plan.isPublic) return c.json({ state: "private" });
  const { isPublic: _, ...publicPlan } = plan;
  return c.json({ state: "public", plan: publicPlan });
});
