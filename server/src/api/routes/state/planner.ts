import { Hono } from "hono";
import { and, eq, gt, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { getDb } from "../../../db/client.js";
import { plannerCollaborators, plannerPlans, plannerPresence } from "../../../db/schema.js";
import type { AppVars } from "../../middleware/auth.js";
import { rateOr429 } from "../../middleware/rateLimit.js";
import { plannerDraftRoutes } from "./plannerDrafts.js";

const PLAN_MAX = 400_000;

async function canAccessPlan(planId: string, uid: string, email: string): Promise<boolean> {
  const planRows = await getDb()
    .select({ ownerId: plannerPlans.ownerId })
    .from(plannerPlans)
    .where(eq(plannerPlans.id, planId))
    .limit(1);
  const plan = planRows[0];
  if (!plan) return false;
  if (plan.ownerId === uid) return true;
  if (!email) return false;
  const col = await getDb()
    .select({ id: plannerCollaborators.id })
    .from(plannerCollaborators)
    .where(and(eq(plannerCollaborators.planId, planId), eq(plannerCollaborators.userEmail, email)))
    .limit(1);
  return col.length > 0;
}

export const plannerRoutes = new Hono<AppVars>();
plannerRoutes.route("/", plannerDraftRoutes);

plannerRoutes.get("/planner", async (c) => {
  const user = c.get("user");
  const uid = user.uid;
  const email = user.emailVerified ? user.email?.toLowerCase() || "" : "";
  const month = Number(c.req.query("month"));
  const year = Number(c.req.query("year"));
  if (!month || !year) return c.json({ error: "Month and Year are required" }, 400);

  const db = getDb();
  let plan = (
    await db
      .select()
      .from(plannerPlans)
      .where(and(eq(plannerPlans.ownerId, uid), eq(plannerPlans.month, month), eq(plannerPlans.year, year)))
      .limit(1)
  )[0];
  let isCollaborator = false;
  let collaboratorRole: string | null = null;

  if (!plan && email) {
    const shared = await db
      .select({ plan: plannerPlans, role: plannerCollaborators.role })
      .from(plannerCollaborators)
      .innerJoin(plannerPlans, eq(plannerCollaborators.planId, plannerPlans.id))
      .where(
        and(
          eq(plannerCollaborators.userEmail, email),
          eq(plannerPlans.month, month),
          eq(plannerPlans.year, year),
        ),
      )
      .limit(1);
    if (shared[0]) {
      plan = shared[0].plan;
      isCollaborator = true;
      collaboratorRole = shared[0].role;
    }
  }

  if (!plan) return c.json({ plan: null, collaborators: [] });
  const collaborators = await db
    .select()
    .from(plannerCollaborators)
    .where(eq(plannerCollaborators.planId, plan.id));
  return c.json({
    plan: {
      id: plan.id,
      owner_id: plan.ownerId,
      month: plan.month,
      year: plan.year,
      title: plan.title,
      is_public: plan.isPublic,
      data: plan.data,
      updated_at: plan.updatedAt.toISOString(),
    },
    collaborators: collaborators.map((col) => ({
      id: col.id,
      plan_id: col.planId,
      user_email: col.userEmail,
      role: col.role,
      owner_id: col.ownerId,
    })),
    isCollaborator,
    collaboratorRole,
  });
});

plannerRoutes.post("/planner", async (c) => {
  const hit = rateOr429(c, "planner", 30);
  if (hit) return hit;
  const user = c.get("user");
  const uid = user.uid;
  const verifiedEmail = user.emailVerified ? user.email?.toLowerCase() || "" : "";
  const rawEmail = user.email?.toLowerCase() || "";
  const body = (await c.req.json().catch(() => null)) as {
    month?: number;
    year?: number;
    title?: string;
    is_public?: boolean;
    data?: unknown;
    planId?: string;
    baseUpdatedAt?: string;
  } | null;
  if (!body?.month || !body.year || !body.title) return c.json({ error: "Invalid plan payload" }, 400);
  const baseUpdatedAt = body.baseUpdatedAt;
  if (baseUpdatedAt !== undefined && (!body.planId || typeof baseUpdatedAt !== "string" ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(baseUpdatedAt) ||
      !Number.isFinite(Date.parse(baseUpdatedAt)))) {
    return c.json({ error: "Invalid plan revision" }, 400);
  }
  const raw = JSON.stringify(body.data ?? {});
  if (raw.length > PLAN_MAX) return c.json({ error: "Plan data exceeds size limit" }, 413);
  const now = new Date();
  const db = getDb();
  let id = body.planId;

  if (id) {
    const existing = await db.select().from(plannerPlans).where(eq(plannerPlans.id, id)).limit(1);
    const row = existing[0];
    if (!row) return c.json({ error: "Plan not found" }, 404);
    const owner = row.ownerId === uid;
    let editor = owner;
    if (!owner && verifiedEmail) {
      const col = await db
        .select()
        .from(plannerCollaborators)
        .where(and(eq(plannerCollaborators.planId, id), eq(plannerCollaborators.userEmail, verifiedEmail)))
        .limit(1);
      editor = col[0]?.role === "editor";
    }
    if (!editor) return c.json({ error: "Forbidden" }, 403);
    const [saved] = await db
      .update(plannerPlans)
      .set({
        title: body.title.slice(0, 200),
        isPublic: owner ? Boolean(body.is_public) : row.isPublic,
        data: body.data ?? {},
        updatedAt: sql`greatest(${now.toISOString()}::timestamptz, date_trunc('milliseconds', ${plannerPlans.updatedAt}) + interval '1 millisecond')`,
      })
      .where(and(
        eq(plannerPlans.id, id),
        baseUpdatedAt === undefined ? undefined
          : sql`date_trunc('milliseconds', ${plannerPlans.updatedAt}) = ${baseUpdatedAt}::timestamptz`,
        owner ? eq(plannerPlans.ownerId, uid) : sql`exists (
          select 1 from planner_collaborators pc where pc.plan_id = ${plannerPlans.id}
             and pc.user_email = ${verifiedEmail} and pc.role = 'editor'
        )`,
      ))
      .returning({ id: plannerPlans.id, updatedAt: plannerPlans.updatedAt });
    if (!saved) return c.json({ error: "Plan changed or access was removed", code: "plan-conflict" }, 409);
    return c.json({ id: saved.id, updated_at: saved.updatedAt.toISOString() });
  } else {
    const owned = await db
      .select({ id: plannerPlans.id })
      .from(plannerPlans)
      .where(and(eq(plannerPlans.ownerId, uid), eq(plannerPlans.month, body.month), eq(plannerPlans.year, body.year)))
      .limit(1);

    if (owned[0]) {
      id = owned[0].id;
      await db
        .update(plannerPlans)
        .set({
          title: body.title.slice(0, 200),
          isPublic: Boolean(body.is_public),
          data: body.data ?? {},
          updatedAt: now,
        })
        .where(eq(plannerPlans.id, id));
    } else {
      let updatedShared = false;
      if (verifiedEmail) {
        const shared = await db
          .select({ id: plannerPlans.id })
          .from(plannerCollaborators)
          .innerJoin(plannerPlans, eq(plannerCollaborators.planId, plannerPlans.id))
          .where(
            and(
              eq(plannerCollaborators.userEmail, verifiedEmail),
              eq(plannerCollaborators.role, "editor"),
              eq(plannerPlans.month, body.month),
              eq(plannerPlans.year, body.year),
            ),
          )
          .limit(1);
        if (shared[0]) {
          id = shared[0].id;
          await db
            .update(plannerPlans)
            .set({
              title: body.title.slice(0, 200),
              data: body.data ?? {},
              updatedAt: now,
            })
            .where(eq(plannerPlans.id, id));
          updatedShared = true;
        }
      }
      if (!updatedShared) {
        const candidateId = randomUUID();
        const [saved] = await db
          .insert(plannerPlans)
          .values({
            id: candidateId,
            ownerId: uid,
            ownerEmail: rawEmail || null,
            month: body.month,
            year: body.year,
            title: body.title.slice(0, 200),
            isPublic: Boolean(body.is_public),
            data: body.data ?? {},
            updatedAt: now,
          })
          .onConflictDoUpdate({
            target: [plannerPlans.ownerId, plannerPlans.year, plannerPlans.month],
            set: {
              title: body.title.slice(0, 200),
              isPublic: Boolean(body.is_public),
              data: body.data ?? {},
              updatedAt: now,
            },
          })
          .returning({ id: plannerPlans.id });
        id = saved?.id ?? candidateId;
      }
    }
  }
  return c.json({ id, updated_at: now.toISOString() });
});

plannerRoutes.post("/planner/collaborators", async (c) => {
  const uid = c.get("user").uid;
  const body = (await c.req.json().catch(() => null)) as {
    planId?: string;
    email?: string;
    role?: string;
  } | null;
  const planId = body?.planId?.trim() || "";
  const email = body?.email?.trim().toLowerCase() || "";
  const role = body?.role === "editor" ? "editor" : body?.role === "viewer" ? "viewer" : "";
  if (!planId || !email.includes("@") || !role) {
    return c.json({ error: "Valid email and role (viewer|editor) required" }, 400);
  }
  const db = getDb();
  const plan = await db.select().from(plannerPlans).where(eq(plannerPlans.id, planId)).limit(1);
  if (!plan[0]) return c.json({ error: "Plan not found" }, 404);
  if (plan[0].ownerId !== uid) return c.json({ error: "Forbidden" }, 403);
  const id = randomUUID();
  try {
    await db.insert(plannerCollaborators).values({
      id,
      planId,
      userEmail: email,
      role,
      ownerId: uid,
    });
  } catch {
    return c.json({ error: "Collaborator already invited" }, 400);
  }
  return c.json({
    success: true,
    collaborator: { id, plan_id: planId, user_email: email, role, owner_id: uid },
  });
});

plannerRoutes.delete("/planner/collaborators", async (c) => {
  const uid = c.get("user").uid;
  const id = c.req.query("id") || "";
  if (!id) return c.json({ error: "Valid collaborator ID is required" }, 400);
  const db = getDb();
  const rows = await db.select().from(plannerCollaborators).where(eq(plannerCollaborators.id, id)).limit(1);
  if (!rows[0] || rows[0].ownerId !== uid) return c.json({ error: "Forbidden" }, 403);
  await db.delete(plannerCollaborators).where(eq(plannerCollaborators.id, id));
  return c.json({ ok: true });
});

plannerRoutes.post("/planner/presence", async (c) => {
  const user = c.get("user");
  const uid = user.uid;
  const email = user.emailVerified ? user.email?.toLowerCase() || "" : "";
  const body = (await c.req.json().catch(() => null)) as { planId?: string; displayName?: string } | null;
  if (!body?.planId) return c.json({ error: "planId required" }, 400);
  if (!(await canAccessPlan(body.planId, uid, email))) {
    return c.json({ error: "Forbidden" }, 403);
  }
  const now = new Date();
  await getDb()
    .insert(plannerPresence)
    .values({
      planId: body.planId,
      userId: uid,
      displayName: body.displayName?.slice(0, 80) ?? null,
      seenAt: now,
    })
    .onConflictDoUpdate({
      target: [plannerPresence.planId, plannerPresence.userId],
      set: { seenAt: now, displayName: body.displayName?.slice(0, 80) ?? null },
    });
  return c.json({ ok: true });
});

plannerRoutes.get("/planner/presence", async (c) => {
  const user = c.get("user");
  const uid = user.uid;
  const email = user.emailVerified ? user.email?.toLowerCase() || "" : "";
  const planId = c.req.query("planId") || "";
  if (!planId) return c.json({ people: [] });
  if (!(await canAccessPlan(planId, uid, email))) {
    return c.json({ error: "Forbidden" }, 403);
  }
  const since = new Date(Date.now() - 45_000);
  const rows = await getDb()
    .select()
    .from(plannerPresence)
    .where(and(eq(plannerPresence.planId, planId), gt(plannerPresence.seenAt, since)));
  return c.json({
    people: rows.map((r) => ({
      userId: r.userId,
      displayName: r.displayName,
      seenAt: r.seenAt.toISOString(),
    })),
  });
});
