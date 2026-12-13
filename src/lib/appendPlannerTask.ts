import { localDateKey } from "@/lib/dateLocal";
import { generateId } from "@/lib/id";
import { parsePlannerDate } from "@/lib/plannerStorage";

/** Append one task. Signed-out stays local. Signed-in merges into the cloud plan. */
export async function appendTodayTask(text: string, date = localDateKey()): Promise<void> {
  const trimmed = text.trim();
  const period = parsePlannerDate(date);
  if (!trimmed || !period) return;
  const id = generateId();
  const { auth } = await import("@/lib/firebase/auth");
  const uid = auth.currentUser?.uid ?? null;
  const { year, month } = period;
  const { loadPlannerMonth, savePlannerMonth } = await import("@/lib/plannerLive");
  if ((auth.currentUser?.uid ?? null) !== uid) return;
  const existing = await loadPlannerMonth(year, month);
  if ((auth.currentUser?.uid ?? null) !== uid) return;
  const day = existing.data[date] ?? [];
  await savePlannerMonth(year, month, {
    ...existing,
    data: { ...existing.data, [date]: [...day, { id, text: trimmed, done: false, subtasks: [] }] },
  }, uid);
}
