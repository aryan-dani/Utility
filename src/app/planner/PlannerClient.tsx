"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence } from "framer-motion";
import {
  Calendar,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Cloud,
  CloudOff,
  Columns,
  Download,
  List,
  LogIn,
  MoreHorizontal,
  Plus,
  Share2,
  Trash2,
  Undo2,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { PageShell } from "@/components/ui/LayoutPrimitives";
import { Modal } from "@/components/ui/Modal";
import { PageHeader } from "@/components/ui/PageHeader";
import { Segmented } from "@/components/ui/Segmented";
import AppLink from "@/components/ui/AppLink";
import { DayPanel } from "@/components/planner/DayPanel";
import { PlannerCalendarView } from "@/components/planner/PlannerCalendarView";
import { PlannerKanbanView } from "@/components/planner/PlannerKanbanView";
import { PlannerListView } from "@/components/planner/PlannerListView";
import type { TaskActionHandlers } from "@/components/planner/TaskItem";
import { logActivity } from "@/lib/activity";
import { useIsClient } from "@/lib/clientHooks";
import { getSoonestUpcomingExam, type UpcomingExam } from "@/lib/examCountdown";
import { auth } from "@/lib/firebase/auth";
import { useNavUserSession } from "@/lib/firebase/useNavUserSession";
import { homeOrVercelJson } from "@/lib/homeApi";
import { generateId } from "@/lib/id";
import { getCalendarDays, MONTH_NAMES, todayISO } from "@/lib/planner/calendar";
import { normalizeImportedPlan } from "@/lib/planner/importPlan";
import { toggleTaskRecurring as applyRecurringToggle } from "@/lib/planner/recurrence";
import type {
  Collaborator,
  PlanData,
  PlanMeta,
  PlannerViewMode,
  TaskCategory,
  TaskStatus,
} from "@/lib/planner/types";
import { plannerStorageKey } from "@/lib/plannerStorage";
import { mergeEntries, type parsePrompt } from "@/lib/promptParser";
import { notify } from "@/lib/toast";
import { utilityFetch } from "@/lib/utilityServer";

const PromptModal = dynamic(
  () => import("@/components/planner/PromptModal").then((m) => m.PromptModal),
  { ssr: false },
);

const ShareModal = dynamic(
  () => import("@/components/planner/ShareModal").then((m) => m.ShareModal),
  { ssr: false },
);

function escapeIcs(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\n/g, "\\n");
}

function defaultMeta(month: number, year: number): PlanMeta {
  return { title: "Study Plan", month, year, is_public: false };
}

function readLocalMonth(
  month: number,
  year: number,
): { data: PlanData; meta: PlanMeta } | null {
  try {
    const saved = localStorage.getItem(plannerStorageKey(year, month));
    if (!saved) return null;
    const parsed = JSON.parse(saved) as { data?: PlanData; meta?: PlanMeta };
    return {
      data: parsed.data || {},
      meta: parsed.meta || defaultMeta(month, year),
    };
  } catch {
    return null;
  }
}

export default function PlannerClient() {
  const initialDate = useMemo(() => new Date(), []);
  const [month, setMonth] = useState(initialDate.getMonth() + 1);
  const [year, setYear] = useState(initialDate.getFullYear());
  const [planData, setPlanData] = useState<PlanData>({});
  const [planMeta, setPlanMeta] = useState<PlanMeta>(() =>
    defaultMeta(initialDate.getMonth() + 1, initialDate.getFullYear()),
  );
  const [collaborators, setCollaborators] = useState<Collaborator[]>([]);
  const [present, setPresent] = useState<string[]>([]);

  const mounted = useIsClient();
  const { user: sessionUser } = useNavUserSession();
  const [syncing, setSyncing] = useState(false);
  const [lastSynced, setLastSynced] = useState<Date | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [promptOpen, setPromptOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [editingTitle, setEditingTitle] = useState(false);
  const [plannerView, setPlannerView] = useState<PlannerViewMode>("calendar");
  const [moreOpen, setMoreOpen] = useState(false);
  const [upcomingExam, setUpcomingExam] = useState<UpcomingExam | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cloudHydratingRef = useRef(false);
  const skipLocalStampRef = useRef(false);
  const lastWrittenDataRef = useRef<string>("");
  const lastPushedSnapshotRef = useRef<string | null>(null);
  const undoStackRef = useRef<PlanData[]>([]);
  const planDataRef = useRef(planData);

  useEffect(() => {
    planDataRef.current = planData;
  }, [planData]);

  const today = todayISO();
  const calendarDays = useMemo(() => getCalendarDays(month, year), [month, year]);

  // Single memoized snapshot string shared across localStorage save + cloud sync comparison
  const currentSnapshot = useMemo(
    () =>
      JSON.stringify({
        data: planData,
        title: planMeta.title,
        is_public: planMeta.is_public,
      }),
    [planData, planMeta.title, planMeta.is_public],
  );

  // Presence heartbeat
  useEffect(() => {
    const planId = planMeta.id;
    if (!planId || collaborators.length === 0) return;
    let stop = false;
    const beat = async () => {
      if (stop || (typeof document !== "undefined" && document.hidden)) return;
      const currentName = auth.currentUser?.email?.split("@")[0];
      await utilityFetch("/v1/planner/presence", {
        method: "POST",
        body: { planId, displayName: currentName },
      });
      const res = await utilityFetch(
        `/v1/planner/presence?planId=${encodeURIComponent(planId)}`,
      );
      if (!res?.ok || stop) return;
      const data = (await res.json()) as {
        people?: Array<{ displayName?: string | null; userId: string }>;
      };
      setPresent(
        (data.people || [])
          .map((p) => p.displayName || p.userId.slice(0, 6))
          .filter((name) => name !== currentName),
      );
    };
    const onVisibility = () => {
      if (typeof document !== "undefined" && !document.hidden) {
        void beat();
      }
    };
    void beat();
    const timer = setInterval(() => void beat(), 20_000);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [planMeta.id, collaborators.length]);

  // Hydrate initial or changed period from localStorage cleanly in effect
  useEffect(() => {
    if (!mounted) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      lastWrittenDataRef.current = "";
      skipLocalStampRef.current = true;
      const local = readLocalMonth(month, year);
      if (local) {
        setPlanData(local.data);
        setPlanMeta(local.meta);
      } else {
        setPlanData({});
        setPlanMeta(defaultMeta(month, year));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [mounted, month, year]);

  // Debounced localStorage write (avoids rewriting JSON synchronously on every keystroke)
  useEffect(() => {
    if (!mounted) return;
    const key = plannerStorageKey(year, month);
    const metaSnap = `${currentSnapshot}|${planMeta.id ?? ""}`;

    if (skipLocalStampRef.current) {
      try {
        localStorage.setItem(key, JSON.stringify({ data: planData, meta: planMeta }));
      } catch {
        /* ignore quota */
      }
      lastWrittenDataRef.current = metaSnap;
      skipLocalStampRef.current = false;
      return;
    }

    const writeTimer = setTimeout(() => {
      let updated_at = planMeta.updated_at;
      if (lastWrittenDataRef.current && metaSnap !== lastWrittenDataRef.current) {
        updated_at = new Date().toISOString();
      }
      lastWrittenDataRef.current = metaSnap;
      try {
        localStorage.setItem(
          key,
          JSON.stringify({
            data: planData,
            meta: { ...planMeta, updated_at },
          }),
        );
      } catch {
        /* ignore quota */
      }
    }, 250);

    return () => clearTimeout(writeTimer);
  }, [currentSnapshot, mounted, month, planData, planMeta, year]);

  // Debounced upcoming exam recalculation (avoids rescanning all localStorage keys per keystroke)
  useEffect(() => {
    if (!mounted) return;
    const timer = setTimeout(() => {
      setUpcomingExam(getSoonestUpcomingExam());
    }, 300);
    return () => clearTimeout(timer);
  }, [mounted, planData]);

  // Cloud pull
  const pullFromCloud = useCallback(
    async (signal?: { cancelled: boolean }) => {
      if (!sessionUser) return;
      cloudHydratingRef.current = true;
      setSyncing(true);
      try {
        if (!auth.currentUser) return;

        const res = await homeOrVercelJson(`/api/planner?month=${month}&year=${year}`);
        if (signal?.cancelled) return;
        if (!res.ok) throw new Error(await res.text());
        const resData = await res.json();
        if (signal?.cancelled) return;

        if (resData.plan) {
          const p = resData.plan;
          const cloudUpdatedMs = p.updated_at ? new Date(p.updated_at).getTime() : 0;

          let localUpdatedMs = 0;
          try {
            const raw = localStorage.getItem(plannerStorageKey(year, month));
            if (raw) {
              const parsed = JSON.parse(raw);
              const ts = parsed?.meta?.updated_at || parsed?.updated_at;
              if (ts) localUpdatedMs = new Date(ts).getTime();
            }
          } catch {
            /* ignore */
          }

          if (localUpdatedMs > cloudUpdatedMs) {
            if (p.id) {
              skipLocalStampRef.current = true;
              setPlanMeta((prev) => ({ ...prev, id: prev.id || p.id }));
            }
            setCollaborators(resData.collaborators || []);
            if (cloudUpdatedMs) setLastSynced(new Date(cloudUpdatedMs));
            return;
          }

          if (signal?.cancelled) return;

          const nextData = p.data || {};
          const nextMeta: PlanMeta = {
            id: p.id,
            title: p.title || "Study Plan",
            month,
            year,
            is_public: !!p.is_public,
            updated_at: p.updated_at || undefined,
          };
          skipLocalStampRef.current = true;
          setPlanData(nextData);
          setPlanMeta(nextMeta);
          setLastSynced(p.updated_at ? new Date(p.updated_at) : new Date());
          try {
            localStorage.setItem(
              plannerStorageKey(year, month),
              JSON.stringify({ data: nextData, meta: nextMeta }),
            );
          } catch {
            /* ignore */
          }

          lastPushedSnapshotRef.current = JSON.stringify({
            data: nextData,
            title: nextMeta.title,
            is_public: nextMeta.is_public,
          });
          setCollaborators(resData.collaborators || []);
        }
      } catch (e) {
        if (!signal?.cancelled) {
          console.error(e);
          notify.error("Could not load plan from cloud.");
        }
      } finally {
        if (!signal?.cancelled) {
          cloudHydratingRef.current = false;
          setSyncing(false);
        }
      }
    },
    [sessionUser, month, year],
  );

  const cloudPullKey = sessionUser && mounted ? `${sessionUser.uid}:${month}:${year}` : "";
  useEffect(() => {
    if (!cloudPullKey) return;
    const signal = { cancelled: false };
    queueMicrotask(() => {
      if (!signal.cancelled) void pullFromCloud(signal);
    });
    return () => {
      signal.cancelled = true;
    };
  }, [cloudPullKey, pullFromCloud]);

  // Debounced cloud push
  const pushToCloud = useCallback(async () => {
    if (!sessionUser || !auth.currentUser) return;
    setSyncing(true);
    try {
      const res = await homeOrVercelJson("/api/planner", {
        method: "POST",
        body: {
          month,
          year,
          data: planData,
          title: planMeta.title,
          is_public: planMeta.is_public,
          ...(planMeta.id ? { planId: planMeta.id } : {}),
        },
      });
      if (!res.ok) throw new Error(await res.text());
      const resData = await res.json();
      skipLocalStampRef.current = true;
      setPlanMeta((prev) => ({
        ...prev,
        id: resData.id,
        updated_at: new Date().toISOString(),
      }));
      lastPushedSnapshotRef.current = currentSnapshot;
      setLastSynced(new Date());
    } catch (e) {
      console.error("Sync error:", e);
      notify.error("Cloud sync failed. Changes are still saved locally.");
    } finally {
      setSyncing(false);
    }
  }, [sessionUser, month, year, planData, planMeta.title, planMeta.is_public, planMeta.id, currentSnapshot]);

  useEffect(() => {
    if (!sessionUser || !mounted || cloudHydratingRef.current) return;
    if (currentSnapshot === lastPushedSnapshotRef.current) return;
    const timer = setTimeout(() => void pushToCloud(), 2000);
    return () => clearTimeout(timer);
  }, [currentSnapshot, mounted, pushToCloud, sessionUser]);

  // Undo helpers
  const pushUndoSnapshot = useCallback(() => {
    undoStackRef.current = [
      ...undoStackRef.current.slice(-19),
      structuredClone(planDataRef.current),
    ];
  }, []);

  const undoLastChange = useCallback(() => {
    const prev = undoStackRef.current.pop();
    if (!prev) {
      notify.message("Nothing to undo");
      return;
    }
    setPlanData(prev);
    notify.success("Restored");
  }, []);

  // Stable task callbacks (never recreated when unrelated state changes)
  const addTask = useCallback((date: string, text = "", category: TaskCategory = "General") => {
    setPlanData((prev) => ({
      ...prev,
      [date]: [
        ...(prev[date] || []),
        { id: generateId(), text, done: false, subtasks: [], category, status: "todo" },
      ],
    }));
  }, []);

  const toggleTask = useCallback((date: string, taskId: string) => {
    setPlanData((prev) => ({
      ...prev,
      [date]: (prev[date] || []).map((t) => {
        if (t.id !== taskId) return t;
        const next = !t.done;
        if (next) logActivity("planner_task_completed", 1);
        return { ...t, done: next, status: next ? "done" : "todo" };
      }),
    }));
  }, []);

  const deleteTask = useCallback(
    (date: string, taskId: string) => {
      pushUndoSnapshot();
      setPlanData((prev) => ({
        ...prev,
        [date]: (prev[date] || []).filter((t) => t.id !== taskId),
      }));
      notify.message("Task deleted", {
        action: {
          label: "Undo",
          onClick: () => undoLastChange(),
        },
      });
    },
    [pushUndoSnapshot, undoLastChange],
  );

  const updateTask = useCallback((date: string, taskId: string, text: string) => {
    setPlanData((prev) => ({
      ...prev,
      [date]: (prev[date] || []).map((t) => (t.id === taskId ? { ...t, text } : t)),
    }));
  }, []);

  const updateTaskCategory = useCallback(
    (date: string, taskId: string, category: TaskCategory) => {
      setPlanData((prev) => ({
        ...prev,
        [date]: (prev[date] || []).map((t) =>
          t.id === taskId ? { ...t, category } : t,
        ),
      }));
    },
    [],
  );

  const updateTaskStatus = useCallback(
    (date: string, taskId: string, status: TaskStatus) => {
      setPlanData((prev) => ({
        ...prev,
        [date]: (prev[date] || []).map((t) =>
          t.id === taskId ? { ...t, status, done: status === "done" } : t,
        ),
      }));
    },
    [],
  );

  const toggleTaskRecurring = useCallback((date: string, taskId: string) => {
    setPlanData((prev) => {
      const { plan, propagated } = applyRecurringToggle(prev, date, taskId, generateId);
      if (propagated) {
        notify.success("Task recurring rule propagated through this month");
      }
      return plan;
    });
  }, []);

  const toggleSubtask = useCallback((date: string, taskId: string, subtaskId: string) => {
    setPlanData((prev) => ({
      ...prev,
      [date]: (prev[date] || []).map((t) =>
        t.id === taskId
          ? {
              ...t,
              subtasks: t.subtasks.map((s) =>
                s.id === subtaskId ? { ...s, done: !s.done } : s,
              ),
            }
          : t,
      ),
    }));
  }, []);

  const addSubtask = useCallback((date: string, taskId: string, text: string) => {
    if (!text.trim()) return;
    setPlanData((prev) => ({
      ...prev,
      [date]: (prev[date] || []).map((t) =>
        t.id === taskId
          ? {
              ...t,
              subtasks: [
                ...t.subtasks,
                { id: generateId(), text: text.trim(), done: false },
              ],
            }
          : t,
      ),
    }));
  }, []);

  const deleteSubtask = useCallback((date: string, taskId: string, subtaskId: string) => {
    setPlanData((prev) => ({
      ...prev,
      [date]: (prev[date] || []).map((t) =>
        t.id === taskId
          ? { ...t, subtasks: t.subtasks.filter((s) => s.id !== subtaskId) }
          : t,
      ),
    }));
  }, []);

  const taskActions = useMemo<TaskActionHandlers>(
    () => ({
      onToggle: toggleTask,
      onDelete: deleteTask,
      onUpdate: updateTask,
      onToggleSubtask: toggleSubtask,
      onAddSubtask: addSubtask,
      onDeleteSubtask: deleteSubtask,
      onUpdateCategory: updateTaskCategory,
      onToggleRecurring: toggleTaskRecurring,
      onUpdateStatus: updateTaskStatus,
    }),
    [
      toggleTask,
      deleteTask,
      updateTask,
      toggleSubtask,
      addSubtask,
      deleteSubtask,
      updateTaskCategory,
      toggleTaskRecurring,
      updateTaskStatus,
    ],
  );

  const handleQuickAddTask = useCallback(
    (date: string, text: string) => addTask(date, text),
    [addTask],
  );

  const handleAddBlankTaskAndOpen = useCallback(
    (date: string) => {
      setSelectedDate(date);
      addTask(date);
    },
    [addTask],
  );

  const handlePromptApply = useCallback((entries: ReturnType<typeof parsePrompt>) => {
    setPlanData((prev) => mergeEntries(prev, entries));
    notify.success(
      `Added ${entries.reduce((s, e) => s + e.tasks.length, 0)} tasks across ${entries.length} days`,
    );
  }, []);

  // Navigation
  const goNextMonth = () => {
    if (month === 12) {
      setMonth(1);
      setYear((y) => y + 1);
    } else {
      setMonth((m) => m + 1);
    }
  };

  const goPrevMonth = () => {
    if (month === 1) {
      setMonth(12);
      setYear((y) => y - 1);
    } else {
      setMonth((m) => m - 1);
    }
  };

  const goToday = () => {
    const n = new Date();
    setMonth(n.getMonth() + 1);
    setYear(n.getFullYear());
  };

  // Share / Collaboration
  const togglePublic = useCallback(() => {
    const nextVal = !planMeta.is_public;
    setPlanMeta((prev) => ({ ...prev, is_public: nextVal }));
    notify.success(nextVal ? "Plan is now public" : "Plan is now private");
  }, [planMeta.is_public]);

  const addCollaborator = useCallback(
    async (email: string, role: "editor" | "viewer") => {
      if (!planMeta.id) {
        notify.error("Save your plan to the cloud first");
        return;
      }
      if (!auth.currentUser) return;
      try {
        await notify.promise(
          (async () => {
            const res = await homeOrVercelJson("/api/planner/collaborators", {
              method: "POST",
              body: { planId: planMeta.id, email, role },
            });
            if (!res.ok) {
              const errText = await res.text();
              let parsedErr: { error?: string } | undefined;
              try {
                parsedErr = JSON.parse(errText) as { error?: string };
              } catch {
                /* ignore */
              }
              throw new Error(parsedErr?.error || errText);
            }
            const resData = await res.json();
            setCollaborators((prev) => [...prev, resData.collaborator]);
          })(),
          {
            loading: "Inviting collaborator…",
            success: `Invited ${email} as ${role}`,
            error: "Could not invite collaborator",
            id: "planner-invite",
          },
        );
      } catch {
        /* surfaced by notify.promise */
      }
    },
    [planMeta.id],
  );

  const removeCollaborator = useCallback(async (id: string) => {
    if (!auth.currentUser) return;
    try {
      await notify.promise(
        (async () => {
          const res = await homeOrVercelJson(`/api/planner/collaborators?id=${id}`, {
            method: "DELETE",
          });
          if (!res.ok) throw new Error(await res.text());
          setCollaborators((prev) => prev.filter((c) => c.id !== id));
        })(),
        {
          loading: "Removing collaborator…",
          success: "Collaborator removed",
          error: "Could not remove collaborator",
          id: "planner-remove-collaborator",
        },
      );
    } catch {
      /* surfaced by notify.promise */
    }
  }, []);

  // Export / Import
  const exportData = () => {
    const blob = new Blob([JSON.stringify({ meta: planMeta, data: planData }, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `study-plan-${MONTH_NAMES[month - 1].toLowerCase()}-${year}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportIcs = () => {
    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//UtilityOS//Planner//EN",
      "CALSCALE:GREGORIAN",
    ];
    for (const [date, tasks] of Object.entries(planData)) {
      for (const task of tasks || []) {
        const dt = date.replace(/-/g, "");
        lines.push(
          "BEGIN:VEVENT",
          `UID:${task.id}@utilityos.tech`,
          `DTSTAMP:${dt}T000000Z`,
          `DTSTART;VALUE=DATE:${dt}`,
          `SUMMARY:${escapeIcs(task.text)}`,
          task.done || task.status === "done" ? "STATUS:COMPLETED" : "STATUS:CONFIRMED",
          "END:VEVENT",
        );
      }
    }
    lines.push("END:VCALENDAR");
    const blob = new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `study-plan-${MONTH_NAMES[month - 1].toLowerCase()}-${year}.ics`;
    a.click();
    URL.revokeObjectURL(url);
    notify.success("Calendar exported");
  };

  const importData = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(ev.target?.result as string);
        const { data, meta, legacy } = normalizeImportedPlan(parsed);
        pushUndoSnapshot();
        setPlanData(data);
        if (meta) setPlanMeta(meta);
        notify.success(legacy ? "Plan imported (legacy format)" : "Plan imported");
      } catch {
        notify.error("Invalid file format");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const confirmClearAll = () => {
    pushUndoSnapshot();
    setPlanData({});
    setClearConfirmOpen(false);
    notify.message("Month cleared", {
      action: {
        label: "Undo",
        onClick: () => undoLastChange(),
      },
    });
  };

  // Single-pass stats
  const { totalTasks, doneTasks, progressRatio } = useMemo(() => {
    let total = 0;
    let done = 0;
    for (const tasks of Object.values(planData)) {
      if (!tasks) continue;
      total += tasks.length;
      for (const t of tasks) {
        if (t.done) done += 1;
      }
    }
    return {
      totalTasks: total,
      doneTasks: done,
      progressRatio: total > 0 ? done / total : 0,
    };
  }, [planData]);

  if (!mounted) return null;

  return (
    <PageShell width="narrow" className="min-w-0 flex flex-col gap-3 sm:gap-4">
      {/* Header toolkit */}
      <Card className="rounded-2xl" padding="md">
        <PageHeader
          className="min-w-0"
          eyebrow="Productivity"
          title={
            editingTitle ? (
              <input
                autoFocus
                value={planMeta.title}
                onChange={(e) => setPlanMeta((prev) => ({ ...prev, title: e.target.value }))}
                onBlur={() => setEditingTitle(false)}
                onKeyDown={(e) => e.key === "Enter" && setEditingTitle(false)}
                className="font-display text-2xl sm:text-3xl tracking-tight text-foreground bg-transparent border-b-2 border-foreground outline-none w-full min-w-0 max-w-full"
              />
            ) : (
              <span
                className="cursor-pointer hover:opacity-70 transition-opacity break-words min-w-0"
                onClick={() => setEditingTitle(true)}
                title="Click to rename"
              >
                {planMeta.title}
              </span>
            )
          }
          description="Plan the month, then switch to list or board when you need focus."
          actions={
            <div className="flex flex-wrap items-center gap-2 min-w-0 w-full sm:w-auto sm:justify-end">
              {upcomingExam && (
                <span
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground border border-border rounded-full px-2.5 py-1 bg-surface"
                  title={upcomingExam.text}
                >
                  <CalendarDays className="w-3.5 h-3.5 text-muted" />
                  {upcomingExam.daysUntil === 0
                    ? "Exam today"
                    : upcomingExam.daysUntil === 1
                      ? "Exam tomorrow"
                      : `Exam in ${upcomingExam.daysUntil}d`}
                </span>
              )}

              {sessionUser ? (
                <div className="flex items-center gap-1.5 text-xs text-muted px-2 py-1.5 rounded-lg bg-surface border border-border/70">
                  {syncing ? (
                    <>
                      <div className="w-3 h-3 border border-muted border-t-foreground rounded-full animate-spin" />
                      <span>Syncing…</span>
                    </>
                  ) : lastSynced ? (
                    <>
                      <Cloud className="w-3.5 h-3.5 text-foreground" />
                      <span>
                        Synced{" "}
                        {lastSynced.toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                        {present.length > 0 ? ` · here: ${present.join(", ")}` : ""}
                      </span>
                    </>
                  ) : (
                    <>
                      <Cloud className="w-3.5 h-3.5" />
                      <span>Cloud enabled</span>
                    </>
                  )}
                </div>
              ) : (
                <AppLink
                  href="/login"
                  className="inline-flex items-center gap-1.5 h-8 text-xs text-muted hover:text-foreground border border-border rounded-lg px-2.5 hover:bg-surface transition-colors"
                >
                  <CloudOff className="w-3.5 h-3.5" />
                  Sign in to sync
                  <LogIn className="w-3 h-3" />
                </AppLink>
              )}

              <button
                type="button"
                onClick={() => setPromptOpen(true)}
                className="inline-flex items-center gap-1.5 h-8 text-xs font-semibold text-background bg-foreground border border-foreground rounded-lg px-2.5 hover:opacity-90 transition-opacity"
              >
                <Plus className="w-3.5 h-3.5" />
                Add from Prompt
              </button>

              <div className="hidden sm:flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShareOpen(true)}
                  className="inline-flex items-center gap-1.5 h-8 text-xs font-medium text-muted hover:text-foreground border border-border rounded-lg px-2.5 hover:bg-surface transition-colors"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  Share
                </button>
                <button
                  type="button"
                  onClick={exportData}
                  className="inline-flex items-center gap-1.5 h-8 text-xs font-medium text-muted hover:text-foreground border border-border rounded-lg px-2.5 hover:bg-surface transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export
                </button>
                <button
                  type="button"
                  onClick={exportIcs}
                  className="inline-flex items-center gap-1.5 h-8 text-xs font-medium text-muted hover:text-foreground border border-border rounded-lg px-2.5 hover:bg-surface transition-colors"
                >
                  <CalendarDays className="w-3.5 h-3.5" />
                  ICS
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 h-8 text-xs font-medium text-muted hover:text-foreground border border-border rounded-lg px-2.5 hover:bg-surface transition-colors"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Import
                </button>
                <button
                  type="button"
                  onClick={undoLastChange}
                  className="inline-flex items-center justify-center h-8 w-8 text-muted hover:text-foreground border border-border rounded-lg hover:bg-surface transition-colors"
                  title="Undo"
                  aria-label="Undo"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                </button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setClearConfirmOpen(true)}
                  className="h-8 w-8 min-h-8 px-0 hover:text-destructive hover:border-destructive/30"
                  aria-label="Clear month"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>

              <div className="relative sm:hidden">
                <button
                  type="button"
                  onClick={() => setMoreOpen((o) => !o)}
                  className="tap-target rounded-lg border border-border text-muted hover:text-foreground hover:bg-surface"
                  aria-label="More planner actions"
                  aria-expanded={moreOpen}
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>
                {moreOpen && (
                  <div className="absolute right-0 top-full mt-1.5 z-30 w-44 bg-card border border-border rounded-xl shadow-popover p-1 flex flex-col">
                    <button
                      type="button"
                      onClick={() => {
                        setShareOpen(true);
                        setMoreOpen(false);
                      }}
                      className="flex items-center gap-2 px-3 py-2.5 min-h-11 text-xs font-medium text-foreground hover:bg-surface rounded-lg text-left"
                    >
                      <Share2 className="w-3.5 h-3.5" /> Share
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        exportData();
                        setMoreOpen(false);
                      }}
                      className="flex items-center gap-2 px-3 py-2.5 min-h-11 text-xs font-medium text-foreground hover:bg-surface rounded-lg text-left"
                    >
                      <Download className="w-3.5 h-3.5" /> Export JSON
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        exportIcs();
                        setMoreOpen(false);
                      }}
                      className="flex items-center gap-2 px-3 py-2.5 min-h-11 text-xs font-medium text-foreground hover:bg-surface rounded-lg text-left"
                    >
                      <CalendarDays className="w-3.5 h-3.5" /> Export ICS
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        fileInputRef.current?.click();
                        setMoreOpen(false);
                      }}
                      className="flex items-center gap-2 px-3 py-2.5 min-h-11 text-xs font-medium text-foreground hover:bg-surface rounded-lg text-left"
                    >
                      <Upload className="w-3.5 h-3.5" /> Import
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        undoLastChange();
                        setMoreOpen(false);
                      }}
                      className="flex items-center gap-2 px-3 py-2.5 min-h-11 text-xs font-medium text-foreground hover:bg-surface rounded-lg text-left"
                    >
                      <Undo2 className="w-3.5 h-3.5" /> Undo
                    </button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setClearConfirmOpen(true);
                        setMoreOpen(false);
                      }}
                      className="min-h-11 text-destructive hover:bg-surface justify-start w-full"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Clear month
                    </Button>
                  </div>
                )}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json"
                className="hidden"
                onChange={importData}
              />
            </div>
          }
        />
      </Card>

      {/* Controls toolkit */}
      <Card className="rounded-2xl" padding="sm">
        <div className="flex flex-col gap-2 sm:gap-3 min-w-0">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 min-w-0">
            <Segmented
              value={plannerView}
              onChange={setPlannerView}
              size="sm"
              className="w-full sm:w-auto"
              aria-label="Planner view"
              options={[
                {
                  value: "calendar",
                  label: (
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Calendar</span>
                    </span>
                  ),
                },
                {
                  value: "list",
                  label: (
                    <span className="inline-flex items-center gap-1.5">
                      <List className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">List</span>
                    </span>
                  ),
                },
                {
                  value: "kanban",
                  label: (
                    <span className="inline-flex items-center gap-1.5">
                      <Columns className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Kanban</span>
                    </span>
                  ),
                },
              ]}
            />

            <div className="flex items-center gap-1.5 min-w-0 sm:flex-1 sm:justify-center">
              <button
                type="button"
                onClick={goPrevMonth}
                className="inline-flex items-center justify-center h-8 w-8 shrink-0 rounded-lg bg-surface border border-border text-muted hover:text-foreground hover:bg-surface-hover transition-colors"
                aria-label="Previous month"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div className="min-w-0 px-2 text-center">
                <span className="text-sm sm:text-base font-bold text-foreground">
                  {MONTH_NAMES[month - 1]}
                </span>
                <span className="text-sm sm:text-base font-light text-muted ml-1.5">
                  {year}
                </span>
              </div>
              <button
                type="button"
                onClick={goNextMonth}
                className="inline-flex items-center justify-center h-8 w-8 shrink-0 rounded-lg bg-surface border border-border text-muted hover:text-foreground hover:bg-surface-hover transition-colors"
                aria-label="Next month"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={goToday}
                className="shrink-0 h-8 px-2.5 rounded-lg text-[11px] font-semibold text-muted hover:text-foreground bg-surface border border-border hover:bg-surface-hover transition-colors"
              >
                Today
              </button>
            </div>

            <div className="flex items-center gap-3 min-w-0 sm:w-48 sm:shrink-0">
              <div className="flex-1 h-2 bg-surface rounded-full overflow-hidden border border-border">
                <div
                  className="h-full w-full bg-foreground rounded-full origin-left transition-transform duration-500"
                  style={{ transform: `scaleX(${progressRatio})` }}
                />
              </div>
              <span className="text-xs font-semibold text-muted whitespace-nowrap tabular-nums">
                {doneTasks}/{totalTasks}
              </span>
            </div>
          </div>
        </div>
      </Card>

      {plannerView === "calendar" && (
        <PlannerCalendarView
          calendarDays={calendarDays}
          planData={planData}
          today={today}
          actions={taskActions}
          onSelectDate={setSelectedDate}
          onQuickAddTask={handleQuickAddTask}
          onAddBlankTaskAndOpen={handleAddBlankTaskAndOpen}
        />
      )}

      {plannerView === "list" && (
        <PlannerListView
          calendarDays={calendarDays}
          planData={planData}
          month={month}
          year={year}
          today={today}
          actions={taskActions}
          onAddBlankTaskAndOpen={handleAddBlankTaskAndOpen}
        />
      )}

      {plannerView === "kanban" && (
        <PlannerKanbanView
          calendarDays={calendarDays}
          planData={planData}
          actions={taskActions}
        />
      )}

      <AnimatePresence>
        {selectedDate && (
          <DayPanel
            date={selectedDate}
            tasks={planData[selectedDate] || []}
            actions={taskActions}
            onAddTask={addTask}
            onClose={() => setSelectedDate(null)}
          />
        )}
      </AnimatePresence>

      {promptOpen && (
        <PromptModal
          isOpen={promptOpen}
          onClose={() => setPromptOpen(false)}
          onApply={handlePromptApply}
          month={month}
          year={year}
        />
      )}

      {shareOpen && (
        <ShareModal
          isOpen={shareOpen}
          onClose={() => setShareOpen(false)}
          planId={planMeta.id}
          isPublic={planMeta.is_public}
          onTogglePublic={togglePublic}
          collaborators={collaborators}
          onAddCollaborator={addCollaborator}
          onRemoveCollaborator={removeCollaborator}
        />
      )}

      {clearConfirmOpen && (
        <Modal
          open={clearConfirmOpen}
          onClose={() => setClearConfirmOpen(false)}
          title="Clear month?"
          size="sm"
        >
          <div className="space-y-4">
            <p className="text-sm text-muted leading-relaxed">
              Clear all tasks for{" "}
              <span className="font-semibold text-foreground">
                {MONTH_NAMES[month - 1]} {year}
              </span>
              ? You can still undo right after clearing.
            </p>
            <div className="flex justify-end gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setClearConfirmOpen(false)}
              >
                Cancel
              </Button>
              <Button variant="destructive" size="sm" onClick={confirmClearAll}>
                Clear month
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </PageShell>
  );
}
