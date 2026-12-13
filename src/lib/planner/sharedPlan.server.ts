import { z } from "zod";
import { adminDb } from "@/lib/firebaseAdmin";
import { utilityInternalFetch } from "@/lib/utilityServer.server";
import { legacyPlannerEnabled } from "@/lib/legacyWorkspace";
import type { PlanData } from "@/lib/planner/types";

const subtaskSchema = z.object({ id: z.string(), text: z.string(), done: z.boolean().default(false) });
const taskSchema = subtaskSchema.extend({
  subtasks: z.array(subtaskSchema).default([]),
});
const periodSchema = z.object({
  month: z.number().int().min(1).max(12),
  year: z.number().int().min(2000).max(2100),
});

const planSchema = periodSchema.extend({
  id: z.string(),
  title: z.string().trim().min(1).max(200).catch("Study Plan"),
  data: z.unknown(),
});
const canonicalSchema = z.discriminatedUnion("state", [
  z.object({ state: z.literal("missing") }),
  z.object({ state: z.literal("private") }),
  z.object({ state: z.literal("public"), plan: planSchema }),
]);

export type SharedPlan = Pick<z.infer<typeof planSchema>, "id" | "title" | "month" | "year"> & {
  data: PlanData;
};
type SharedPlanResult =
  | { state: "public"; plan: SharedPlan }
  | { state: "missing" | "unavailable" };

function publicPlan(plan: z.infer<typeof planSchema>): SharedPlan {
  const data: PlanData = {};
  if (plan.data && typeof plan.data === "object" && !Array.isArray(plan.data)) {
    for (const [day, tasks] of Object.entries(plan.data)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Array.isArray(tasks)) continue;
      data[day] = tasks.flatMap((task) => {
        const result = taskSchema.safeParse(task);
        return result.success ? [result.data] : [];
      });
    }
  }
  return { ...plan, data };
}

async function canonicalPlan(planId: string, legacy?: z.infer<typeof periodSchema> & { ownerUid: string }) {
  const response = await utilityInternalFetch("/internal/planner-share", { body: { planId, legacy } });
  if (!response?.ok) return null;
  const parsed = canonicalSchema.safeParse(await response.json().catch(() => null));
  return parsed.success ? parsed.data : null;
}

export async function readPublicSharedPlan(planId: string): Promise<SharedPlanResult> {
  if (!/^[\w-]{1,128}$/.test(planId)) return { state: "missing" };
  try {
    const canonical = await canonicalPlan(planId);
    if (!canonical) return { state: "unavailable" };
    if (canonical.state === "public") return { state: "public", plan: publicPlan(canonical.plan) };
    if (canonical.state === "private") return { state: "missing" };
    if (!legacyPlannerEnabled) return { state: "missing" };

    const legacy = (await adminDb().collection("planner_plans").doc(planId).get()).data();
    if (!legacy || legacy.is_public !== true || typeof legacy.owner_id !== "string" || !legacy.owner_id) {
      return { state: "missing" };
    }
    const parsed = planSchema.safeParse({ ...legacy, id: planId });
    if (!parsed.success) return { state: "missing" };
    const { month, year } = parsed.data;
    const related = await canonicalPlan(planId, { ownerUid: legacy.owner_id, month, year });
    if (!related) return { state: "unavailable" };
    if (related.state === "private") return { state: "missing" };
    if (related.state === "public") return { state: "public", plan: publicPlan(related.plan) };
    return { state: "public", plan: publicPlan(parsed.data) };
  } catch {
    return { state: "unavailable" };
  }
}
