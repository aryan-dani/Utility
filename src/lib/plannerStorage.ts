const LEGACY_PLANNER_PREFIX = "utility_planner_v2_";

export type PlannerTask = {
  id: string;
  text: string;
  done: boolean;
  subtasks?: { id: string; text: string; done: boolean }[];
  focusSessions?: number;
  focusMinutes?: number;
  [key: string]: unknown;
};

export type PlannerMonthMeta = {
  title: string;
  month: number;
  year: number;
  is_public?: boolean;
  id?: string;
  server_updated_at?: string;
  local_dirty?: boolean;
  private_owner?: boolean;
};

export type PlannerMonthStored = {
  data: Record<string, PlannerTask[]>;
  meta: PlannerMonthMeta;
};

export function plannerStoragePrefix(uid?: string | null): string {
  return `utility_planner_v3:${uid ? `user:${encodeURIComponent(uid)}` : "guest"}:`;
}

export function plannerStorageKey(year: number, month: number, uid?: string | null): string {
  return `${plannerStoragePrefix(uid)}${year}_${month}`;
}

export function parsePlannerDate(
  day: string | null | undefined,
): { year: number; month: number; date: string } | null {
  if (!day) return null;
  // Prefer ISO date keys used by planner v2 (YYYY-MM-DD)
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day.trim());
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    return { year, month, date: day.trim() };
  }
  return null;
}

export function readPlannerMonth(
  year: number,
  month: number,
  uid?: string | null,
): PlannerMonthStored | null {
  return readStoredMonth(plannerStorageKey(year, month, uid), year, month);
}

function readStoredMonth(key: string, year: number, month: number): PlannerMonthStored | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return {
      data: parsed.data || {},
      meta: parsed.meta || { title: "Study Plan", month, year, is_public: false },
    };
  } catch {
    return null;
  }
}

export function hasLegacyPlannerMonth(year: number, month: number): boolean {
  return readStoredMonth(`${LEGACY_PLANNER_PREFIX}${year}_${month}`, year, month) !== null;
}

/** Claim the previous version's unscoped tasks without copying share state or plan IDs. */
export function importLegacyPlannerMonth(year: number, month: number, uid: string): PlannerMonthStored | null {
  const legacyKey = `${LEGACY_PLANNER_PREFIX}${year}_${month}`;
  const previous = readStoredMonth(legacyKey, year, month);
  if (!previous) return null;
  const current = readPlannerMonth(year, month, uid);
  const data = { ...current?.data };
  for (const [day, tasks] of Object.entries(previous.data)) {
    if (!Array.isArray(tasks)) continue;
    const existing = Array.isArray(data[day]) ? data[day] : [];
    const ids = new Set(existing.map((task) => task.id));
    data[day] = [...existing, ...tasks.filter((task) => task?.id && !ids.has(task.id))];
  }
  const merged = {
    data,
    meta: { ...(current?.meta ?? { title: "Study Plan", month, year, is_public: false }), local_dirty: true },
  };
  try {
    localStorage.setItem(plannerStorageKey(year, month, uid), JSON.stringify(merged));
    localStorage.removeItem(legacyKey);
    return merged;
  } catch {
    return null;
  }
}

export function writePlannerMonth(
  year: number,
  month: number,
  stored: PlannerMonthStored,
  uid?: string | null,
): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(
      plannerStorageKey(year, month, uid),
      JSON.stringify(stored),
    );
  } catch {
    // quota / private mode
  }
}

export function appendLocalPlannerTask(dateISO: string, text: string, id: string, uid?: string | null): void {
  const parsed = parsePlannerDate(dateISO);
  if (!parsed || !text.trim()) return;
  const existing = readPlannerMonth(parsed.year, parsed.month, uid);
  const data = existing?.data ? { ...existing.data } : {};
  const day = Array.isArray(data[parsed.date]) ? data[parsed.date] : [];
  data[parsed.date] = [
    ...day,
    { id, text: text.trim(), done: false, subtasks: [] },
  ];
  writePlannerMonth(parsed.year, parsed.month, {
    data,
    meta: { ...(existing?.meta || {
      title: "Study Plan",
      month: parsed.month,
      year: parsed.year,
      is_public: false,
    }), local_dirty: true },
  }, uid);
}

/** Increment focus stats on a planner task for the given ISO date. Returns true if updated. */
export function incrementTaskFocus(
  dateISO: string,
  taskId: string,
  minutes: number,
  uid?: string | null,
): boolean {
  const parsed = parsePlannerDate(dateISO);
  if (!parsed) return false;

  const existing = readPlannerMonth(parsed.year, parsed.month, uid);
  const data = existing?.data ? { ...existing.data } : {};
  const dayTasks = data[parsed.date];
  if (!Array.isArray(dayTasks)) return false;

  let found = false;
  data[parsed.date] = dayTasks.map((task) => {
    if (task.id !== taskId) return task;
    found = true;
    return {
      ...task,
      focusSessions: (task.focusSessions || 0) + 1,
      focusMinutes: (task.focusMinutes || 0) + minutes,
    };
  }, uid);

  if (!found) return false;

  writePlannerMonth(parsed.year, parsed.month, {
    data,
    meta: { ...(existing?.meta || {
      title: "Study Plan",
      month: parsed.month,
      year: parsed.year,
      is_public: false,
    }), local_dirty: true },
  });
  return true;
}
