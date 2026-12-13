import { plannerStorageKey, type PlannerTask } from "@/lib/plannerStorage";
import type { PlanData, PlanMeta } from "./types";

export type PrivatePlanOperation = {
  operationId: string;
  month: number;
  year: number;
  title: string;
  data: Record<string, PlannerTask[]>;
  base: { id: string; updatedAt: string } | null;
};

export function planSnapshot(data: PlanData | Record<string, PlannerTask[]>, meta: Pick<PlanMeta, "title" | "is_public">) {
  return JSON.stringify({ data, title: meta.title, is_public: meta.is_public });
}

function key(uid: string, year: number, month: number) {
  return `${plannerStorageKey(year, month, uid)}:pending`;
}

export function readPrivatePlanOperation(uid: string, year: number, month: number): PrivatePlanOperation | null {
  const raw = localStorage.getItem(key(uid, year, month));
  return raw ? JSON.parse(raw) as PrivatePlanOperation : null;
}

export function queuePrivatePlanOperation(uid: string, data: Record<string, PlannerTask[]>, meta: PlanMeta): PrivatePlanOperation {
  const existing = readPrivatePlanOperation(uid, meta.year, meta.month);
  if (existing) return existing;
  if (meta.id && !meta.server_updated_at) throw new Error("A current plan revision is required");
  const operation = {
    operationId: crypto.randomUUID(),
    month: meta.month,
    year: meta.year,
    title: meta.title,
    data,
    base: meta.id && meta.server_updated_at ? { id: meta.id, updatedAt: meta.server_updated_at } : null,
  };
  localStorage.setItem(key(uid, meta.year, meta.month), JSON.stringify(operation));
  return operation;
}

export function clearPrivatePlanOperation(uid: string, operation: PrivatePlanOperation) {
  const pending = readPrivatePlanOperation(uid, operation.year, operation.month);
  if (pending?.operationId === operation.operationId) localStorage.removeItem(key(uid, operation.year, operation.month));
}
