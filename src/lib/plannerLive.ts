import { auth } from "@/lib/firebase/auth";
import { homeOrVercelJson } from "@/lib/homeApi";
import { utilityFetch } from "@/lib/utilityServer";
import { clearPrivatePlanOperation, planSnapshot, queuePrivatePlanOperation, readPrivatePlanOperation } from "@/lib/planner/privateDraft";
import {
  readPlannerMonth,
  writePlannerMonth,
  type PlannerTask,
} from "@/lib/plannerStorage";

export type LivePlan = {
  id?: string;
  title: string;
  isPublic: boolean;
  data: Record<string, PlannerTask[]>;
  source: "home" | "local";
  updatedAt?: string;
  privateOwner?: boolean;
};

function fromLocal(year: number, month: number, uid?: string | null): LivePlan {
  const local = readPlannerMonth(year, month, uid);
  return {
    id: local?.meta.id,
    title: local?.meta.title || "Study Plan",
    isPublic: Boolean(local?.meta.is_public),
    data: local?.data || {},
    source: "local",
    updatedAt: local?.meta.server_updated_at,
    privateOwner: local?.meta.private_owner,
  };
}

const inflightLoads = new Map<string, Promise<LivePlan>>();

/** Home planner for this month, or the local month when that request misses. */
export function loadPlannerMonth(
  year: number,
  month: number,
): Promise<LivePlan> {
  const uid = auth.currentUser?.uid;
  if (!uid) return Promise.resolve(fromLocal(year, month));
  const key = JSON.stringify([uid, year, month]);
  const existing = inflightLoads.get(key);
  if (existing) return existing;

  const task = (async (): Promise<LivePlan> => {
    try {
      if (navigator.onLine === false || readPrivatePlanOperation(uid, year, month)) return fromLocal(year, month, uid);
      const res = await homeOrVercelJson(
        `/api/planner?month=${month}&year=${year}`,
        { expectedUid: uid },
      );
      if (!res.ok) return fromLocal(year, month, uid);
      const body = (await res.json()) as {
        isCollaborator?: boolean;
        collaborators?: unknown[];
        plan?: {
          id?: string;
          title?: string;
          is_public?: boolean;
          data?: Record<string, PlannerTask[]>;
          updated_at?: string;
        } | null;
      };
      if (auth.currentUser?.uid !== uid || !body.plan?.data) return fromLocal(year, month, uid);
      if (readPlannerMonth(year, month, uid)?.meta.local_dirty) return fromLocal(year, month, uid);
      const live: LivePlan = {
        id: body.plan.id,
        title: body.plan.title || "Study Plan",
        isPublic: Boolean(body.plan.is_public),
        data: body.plan.data,
        source: "home",
        updatedAt: body.plan.updated_at,
        privateOwner: !body.plan.is_public && !body.isCollaborator && !body.collaborators?.length,
      };
      writePlannerMonth(year, month, {
        data: live.data,
        meta: {
          title: live.title,
          month,
          year,
          is_public: live.isPublic,
          id: live.id,
          server_updated_at: live.updatedAt,
          private_owner: live.privateOwner,
        },
      }, uid);
      return live;
    } catch {
      return fromLocal(year, month, uid);
    }
  })().finally(() => {
    inflightLoads.delete(key);
  });

  inflightLoads.set(key, task);
  return task;
}

/** Same payload the planner page saves. Also keeps the local month in step. */
export async function savePlannerMonth(
  year: number,
  month: number,
  plan: LivePlan,
  uid: string | null = auth.currentUser?.uid ?? null,
): Promise<LivePlan> {
  const meta = {
    title: plan.title, month, year, is_public: plan.isPublic, id: plan.id,
    server_updated_at: plan.updatedAt, local_dirty: true, private_owner: plan.privateOwner,
  };
  writePlannerMonth(year, month, { data: plan.data, meta }, uid);
  if (!uid || auth.currentUser?.uid !== uid || readPrivatePlanOperation(uid, year, month)) return plan;
  if (plan.id && !plan.updatedAt) return plan;
  const operation = !plan.isPublic && (plan.privateOwner || !plan.id)
    ? queuePrivatePlanOperation(uid, plan.data, meta) : null;
  if (navigator.onLine === false) return plan;
  const res = operation ? await utilityFetch("/v1/planner/private-draft", {
    method: "PUT", expectedUid: uid, body: operation,
  }) : await utilityFetch("/v1/planner", {
    method: "POST",
    expectedUid: uid,
    body: {
      month,
      year,
      title: plan.title,
      is_public: plan.isPublic,
      data: plan.data,
      ...(plan.id ? { planId: plan.id } : {}),
      ...(plan.id && plan.updatedAt ? { baseUpdatedAt: plan.updatedAt } : {}),
    },
  });
  if (!res?.ok || auth.currentUser?.uid !== uid) return plan;
  const saved = (await res.json().catch(() => null)) as { id?: string; updated_at?: string; operationId?: string } | null;
  if (!saved?.id || !saved.updated_at || (operation && saved.operationId !== operation.operationId)) return plan;
  const current = readPlannerMonth(year, month, uid);
  if (current) {
    const isCurrent = current.meta.server_updated_at === plan.updatedAt && (!current.meta.id || current.meta.id === saved.id);
    if (isCurrent) {
      const currentSnapshot = planSnapshot(current.data, { title: current.meta.title, is_public: Boolean(current.meta.is_public) });
      const savedSnapshot = operation ? planSnapshot(operation.data, { title: operation.title, is_public: false }) : planSnapshot(plan.data, meta);
      writePlannerMonth(year, month, { data: current.data, meta: { ...current.meta, id: saved.id,
        private_owner: operation ? true : plan.privateOwner,
        server_updated_at: saved.updated_at, local_dirty: currentSnapshot !== savedSnapshot } }, uid);
    }
  }
  if (operation) clearPrivatePlanOperation(uid, operation);
  return { ...fromLocal(year, month, uid), source: "home" };
}
