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
import { ButtonLink } from "@/components/ui/ButtonLink";
import { Card } from "@/components/ui/Card";
import { IconButton } from "@/components/ui/IconButton";
import { PageShell } from "@/components/ui/LayoutPrimitives";
import { Modal } from "@/components/ui/Modal";
import { PageHeader } from "@/components/ui/PageHeader";
import { Segmented } from "@/components/ui/Segmented";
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
import { clearPrivatePlanOperation, planSnapshot, queuePrivatePlanOperation, readPrivatePlanOperation } from "@/lib/planner/privateDraft";
import { toggleTaskRecurring as applyRecurringToggle } from "@/lib/planner/recurrence";
import type {
  Collaborator,
  PlanData,
  PlanMeta,
  PlannerViewMode,
  TaskCategory,
  TaskStatus,
} from "@/lib/planner/types";
import { hasLegacyPlannerMonth, importLegacyPlannerMonth, plannerStorageKey } from "@/lib/plannerStorage";
import { mergeEntries, type parsePrompt } from "@/lib/promptParser";
import { notify } from "@/lib/toast";
import { utilityFetch } from "@/lib/utilityServer";
import { preloadable, preloadWhenIdle } from "@/lib/preloadable";

const PromptModal = dynamic(
  () => import("@/components/planner/PromptModal").then((m) => m.PromptModal),
  { ssr: false },
);

const ShareModal = preloadable(() =>
  import("@/components/planner/ShareModal").then((m) => m.ShareModal),
);

const PRIVATE_SYNC_INTERVAL_MS = 30_000;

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
  ownerUid: string | null,
): { data: PlanData; meta: PlanMeta } | null {
  try {
    const saved = localStorage.getItem(plannerStorageKey(year, month, ownerUid));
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
  const ownerUid = auth.currentUser?.uid ?? null;
  const [legacyAvailable, setLegacyAvailable] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [lastSynced, setLastSynced] = useState<Date | null>(null);
  const [planConflict, setPlanConflict] = useState(false);
  const [syncFailed, setSyncFailed] = useState(false);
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
  const attemptedSnapshot = useRef<string | null>(null);
  const activeSave = useRef<string | null>(null);
  const latestSnapshot = useRef("");
  const undoStackRef = useRef<PlanData[]>([]);
  const planDataRef = useRef(planData);

  useEffect(() => {
    planDataRef.current = planData;
  }, [planData]);

  useEffect(() => preloadWhenIdle(ShareModal), []);

  const today = todayISO();
  const calendarDays = useMemo(() => getCalendarDays(month, year), [month, year]);

  // Single memoized snapshot string shared across localStorage save + cloud sync comparison
  const currentSnapshot = useMemo(
    () => planSnapshot(planData, { title: planMeta.title, is_public: planMeta.is_public }),
    [planData, planMeta.title, planMeta.is_public],
  );
  useEffect(() => {
    latestSnapshot.current = currentSnapshot;
  }, [currentSnapshot]);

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
      setPlanConflict(false);
      setSyncFailed(false);
      attemptedSnapshot.current = null;
      let local = readLocalMonth(month, year, ownerUid);
      if (ownerUid) {
        try {
          const pending = readPrivatePlanOperation(ownerUid, year, month);
          if (!local && pending) {
            local = { data: pending.data as PlanData, meta: { ...defaultMeta(month, year), title: pending.title,
              id: pending.base?.id, server_updated_at: pending.base?.updatedAt, private_owner: true, local_dirty: true } };
          } else if (local && pending) {
            local.meta.local_dirty = true;
          }
        } catch {
          setSyncFailed(true);
        }
      }
      lastPushedSnapshotRef.current = local && !local.meta.local_dirty
        ? planSnapshot(local.data, local.meta) : null;
      setCollaborators([]);
      setLegacyAvailable(hasLegacyPlannerMonth(year, month));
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
  }, [mounted, month, year, ownerUid]);

  // Debounced localStorage write (avoids rewriting JSON synchronously on every keystroke)
  useEffect(() => {
    if (!mounted || planMeta.month !== month || planMeta.year !== year) return;
    const key = plannerStorageKey(year, month, ownerUid);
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
      const changed = Boolean(lastWrittenDataRef.current && metaSnap !== lastWrittenDataRef.current);
      if (changed) {
        updated_at = new Date().toISOString();
      }
      lastWrittenDataRef.current = metaSnap;
      try {
        localStorage.setItem(
          key,
          JSON.stringify({
            data: planData,
            meta: { ...planMeta, updated_at, local_dirty: changed || planMeta.local_dirty },
          }),
        );
      } catch {
        /* ignore quota */
      }
    }, 250);

    return () => clearTimeout(writeTimer);
  }, [currentSnapshot, mounted, month, ownerUid, planData, planMeta, year]);

  // Debounced upcoming exam recalculation (avoids rescanning all localStorage keys per keystroke)
  useEffect(() => {
    if (!mounted) return;
    const timer = setTimeout(() => {
      setUpcomingExam(getSoonestUpcomingExam(new Date(), ownerUid));
    }, 300);
    return () => clearTimeout(timer);
  }, [mounted, ownerUid, planData]);

  // Cloud pull
  const pullFromCloud = useCallback(
    async (signal?: { cancelled: boolean }, replaceLocal = false) => {
      if (!sessionUser) return;
      cloudHydratingRef.current = true;
      setSyncing(true);
      try {
        if (!ownerUid || auth.currentUser?.uid !== ownerUid) return;
        const pending = readPrivatePlanOperation(ownerUid, year, month);
        if (!replaceLocal && (pending || navigator.onLine === false)) return;

        const query = `?month=${month}&year=${year}`;
        const res = replaceLocal
          ? await utilityFetch(`/v1/planner${query}`, { expectedUid: ownerUid })
          : await homeOrVercelJson(`/api/planner${query}`, { expectedUid: ownerUid });
        if (signal?.cancelled) return;
        if (!res?.ok) throw new Error("The server plan could not be loaded");
        const resData = await res.json();
        if (signal?.cancelled) return;

        if (resData.plan) {
          const p = resData.plan;
          const cloudUpdatedMs = p.updated_at ? new Date(p.updated_at).getTime() : 0;

          let localUpdatedMs = 0;
          try {
            const raw = localStorage.getItem(plannerStorageKey(year, month, ownerUid));
            if (raw) {
              const parsed = JSON.parse(raw);
              const ts = parsed?.meta?.updated_at || parsed?.updated_at;
              if (ts) localUpdatedMs = new Date(ts).getTime();
            }
          } catch {
            /* ignore */
          }

          const previous = readLocalMonth(month, year, ownerUid);
          const privateOwner = !p.is_public && !resData.isCollaborator && (resData.collaborators || []).length === 0;
          if (!replaceLocal && (previous?.meta.local_dirty || localUpdatedMs > cloudUpdatedMs)) {
            if (previous?.meta.server_updated_at !== p.updated_at) {
              setPlanConflict(true);
            }
            if (p.id) {
              skipLocalStampRef.current = true;
              setPlanMeta((prev) => ({ ...prev, id: prev.id || p.id, private_owner: privateOwner }));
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
            server_updated_at: p.updated_at || undefined,
            private_owner: privateOwner,
          };
          if (replaceLocal && pending) clearPrivatePlanOperation(ownerUid, pending);
          skipLocalStampRef.current = true;
          setPlanData(nextData);
          setPlanMeta(nextMeta);
          setLastSynced(p.updated_at ? new Date(p.updated_at) : new Date());
          try {
            localStorage.setItem(
              plannerStorageKey(year, month, ownerUid),
              JSON.stringify({ data: nextData, meta: nextMeta }),
            );
          } catch {
            /* ignore */
          }

          lastPushedSnapshotRef.current = planSnapshot(nextData, nextMeta);
          setCollaborators(resData.collaborators || []);
          setPlanConflict(false);
          setSyncFailed(false);
          attemptedSnapshot.current = null;
        } else if (replaceLocal) {
          if (pending) clearPrivatePlanOperation(ownerUid, pending);
          const clean = defaultMeta(month, year);
          skipLocalStampRef.current = true;
          setPlanData({});
          setPlanMeta(clean);
          lastPushedSnapshotRef.current = planSnapshot({}, clean);
          attemptedSnapshot.current = null;
          setSyncFailed(false);
          setPlanConflict(false);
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
    [sessionUser, month, year, ownerUid],
  );

  const cloudPullKey = sessionUser && mounted ? `${sessionUser.uid}:${month}:${year}` : "";
  const activePeriod = useRef(cloudPullKey);
  useEffect(() => {
    activePeriod.current = cloudPullKey;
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
  const pushToCloud = useCallback(async (manual = false) => {
    if (!sessionUser || !ownerUid || auth.currentUser?.uid !== ownerUid || cloudHydratingRef.current) return;
    if (planMeta.month !== month || planMeta.year !== year) return;
    if (activeSave.current === cloudPullKey || attemptedSnapshot.current === currentSnapshot) return;
    activeSave.current = cloudPullKey;
    attemptedSnapshot.current = currentSnapshot;
    setSyncing(true);
    try {
      let operation = readPrivatePlanOperation(ownerUid, year, month);
      if (!operation && !planMeta.is_public && (planMeta.private_owner || !planMeta.id)) {
        operation = queuePrivatePlanOperation(ownerUid, planData, planMeta);
      }
      if (navigator.onLine === false || (!operation && syncFailed && !manual)) {
        setSyncFailed(true);
        return;
      }
      setSyncFailed(false);
      const res = operation ? await utilityFetch("/v1/planner/private-draft", {
        method: "PUT", expectedUid: ownerUid, body: operation,
      }) : await utilityFetch("/v1/planner", {
        method: "POST",
        expectedUid: ownerUid,
        body: {
          month,
          year,
          data: planData,
          title: planMeta.title,
          is_public: planMeta.is_public,
          ...(planMeta.id ? { planId: planMeta.id } : {}),
          ...(planMeta.id && planMeta.server_updated_at ? { baseUpdatedAt: planMeta.server_updated_at } : {}),
        },
      });
      if (activePeriod.current !== cloudPullKey) return;
      if (res?.status === 409) {
        setPlanConflict(true);
        return;
      }
      if (operation && (res?.status === 400 || res?.status === 413)) {
        clearPrivatePlanOperation(ownerUid, operation);
        notify.error("The server could not accept this draft. Shorten the title or split the plan before retrying.");
      }
      if (!res?.ok) throw new Error("The cloud save was not confirmed");
      const resData = await res.json();
      if (activePeriod.current !== cloudPullKey) return;
      if (operation && (resData.operationId !== operation.operationId || typeof resData.id !== "string" ||
          !Number.isFinite(Date.parse(resData.updated_at)))) throw new Error("Invalid plan sync receipt");
      const savedSnapshot = operation ? planSnapshot(operation.data, { title: operation.title, is_public: false }) : currentSnapshot;
      const editedDuringSave = latestSnapshot.current !== savedSnapshot;
      if (operation) {
        const local = readLocalMonth(month, year, ownerUid);
        if (local) {
          localStorage.setItem(plannerStorageKey(year, month, ownerUid), JSON.stringify({
            data: local.data,
            meta: { ...local.meta, id: resData.id, server_updated_at: resData.updated_at,
              local_dirty: planSnapshot(local.data, local.meta) !== savedSnapshot, private_owner: true },
          }));
        }
        clearPrivatePlanOperation(ownerUid, operation);
      }
      skipLocalStampRef.current = !editedDuringSave;
      setPlanMeta((prev) => ({
        ...prev,
        id: resData.id,
        updated_at: new Date().toISOString(),
        server_updated_at: resData.updated_at ?? prev.server_updated_at,
        local_dirty: editedDuringSave,
        private_owner: operation ? true : prev.private_owner,
      }));
      lastPushedSnapshotRef.current = savedSnapshot;
      setLastSynced(new Date());
    } catch (e) {
      if (activePeriod.current !== cloudPullKey) return;
      console.error("Sync error:", e);
      setSyncFailed(true);
    } finally {
      if (activeSave.current === cloudPullKey) activeSave.current = null;
      if (activePeriod.current === cloudPullKey) setSyncing(false);
    }
  }, [sessionUser, ownerUid, month, year, planData, planMeta, currentSnapshot, cloudPullKey, syncFailed]);

  useEffect(() => {
    if (!ownerUid || !syncFailed || planConflict) return;
    const retry = () => {
      if (document.hidden || navigator.onLine === false) return;
      try {
        if (!readPrivatePlanOperation(ownerUid, year, month)) return;
      } catch {
        return;
      }
      attemptedSnapshot.current = null;
      void pushToCloud();
    };
    window.addEventListener("online", retry);
    const interval = window.setInterval(retry, PRIVATE_SYNC_INTERVAL_MS);
    return () => {
      window.removeEventListener("online", retry);
      window.clearInterval(interval);
    };
  }, [ownerUid, month, year, planConflict, pushToCloud, syncFailed]);

  useEffect(() => {
    if (!sessionUser || !mounted || syncing || planConflict || cloudHydratingRef.current) return;
    if (currentSnapshot === lastPushedSnapshotRef.current) return;
    if (!planMeta.id && Object.keys(planData).length === 0 && !planMeta.local_dirty) return;
    const timer = setTimeout(() => void pushToCloud(), 2000);
    return () => clearTimeout(timer);
  }, [currentSnapshot, mounted, planConflict, planData, planMeta.id, planMeta.local_dirty, pushToCloud, sessionUser, syncing]);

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
    if (navigator.onLine === false || syncing || syncFailed || planConflict || !planMeta.id) {
      notify.error("Connect and finish syncing before changing visibility.");
      return;
    }
    setPlanMeta((prev) => ({ ...prev, is_public: !prev.is_public, private_owner: false }));
  }, [planConflict, planMeta.id, syncFailed, syncing]);

  const addCollaborator = useCallback(
    async (email: string, role: "editor" | "viewer") => {
      if (!planMeta.id) {
        notify.error("Save your plan to the cloud first");
        return;
      }
      if (!ownerUid || navigator.onLine === false || syncing || syncFailed || planConflict) {
        notify.error("Connect and finish syncing before inviting a collaborator.");
        return;
      }
      try {
        await notify.promise(
          (async () => {
            const res = await utilityFetch("/v1/planner/collaborators", {
              method: "POST",
              expectedUid: ownerUid,
              body: { planId: planMeta.id, email, role },
            });
            if (!res?.ok) {
              const errText = await res?.text() ?? "Planner is unavailable";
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
            setPlanMeta((prev) => ({ ...prev, private_owner: false }));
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
    [ownerUid, planConflict, planMeta.id, syncFailed, syncing],
  );

  const removeCollaborator = useCallback(async (id: string) => {
    if (!ownerUid || navigator.onLine === false || syncing || syncFailed || planConflict) {
      notify.error("Connect and finish syncing before removing a collaborator.");
      return;
    }
    try {
      await notify.promise(
        (async () => {
          const res = await utilityFetch(`/v1/planner/collaborators?id=${encodeURIComponent(id)}`, {
            method: "DELETE", expectedUid: ownerUid,
          });
          if (!res?.ok) throw new Error("The server did not confirm this change.");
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
  }, [ownerUid, planConflict, syncFailed, syncing]);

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
      {syncFailed && !planConflict && (
        <div role="status" className="flex flex-wrap items-center gap-3 rounded-lg border border-border p-3 text-sm">
          <p>Cloud sync is paused. Private drafts retry when the connection returns.</p>
          <Button type="button" variant="secondary" onClick={() => {
            attemptedSnapshot.current = null;
            void pushToCloud(true);
          }}>Retry sync</Button>
        </div>
      )}
      {planConflict && (
        <div role="alert" className="space-y-3 rounded-lg border border-border bg-card p-4 text-sm">
          <p className="font-medium">The plan changed on another device or your access changed.</p>
          <p className="text-muted">Your edits are still on this device. Download a copy before loading the current server version.</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="secondary" onClick={exportData}>Download my draft</Button>
            <Button type="button" variant="secondary" onClick={() => {
              if (window.confirm("Replace the local draft with the current server version?")) {
                void pullFromCloud(undefined, true);
              }
            }}>Load server version</Button>
          </div>
        </div>
      )}
      {legacyAvailable && ownerUid && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-border p-3 text-sm">
          <p>This month has local tasks from an earlier version.</p>
          <Button
            variant="secondary"
            disabled={syncing}
            onClick={() => {
              const imported = importLegacyPlannerMonth(year, month, ownerUid);
              if (!imported) {
                notify.error("Could not import the stored tasks.");
                return;
              }
              setPlanData(imported.data as PlanData);
              setLegacyAvailable(false);
              notify.success("Tasks imported on this device.");
            }}
          >
            Import my tasks
          </Button>
        </div>
      )}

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
                <ButtonLink
                  href="/login"
                  variant="secondary"
                  size="sm"
                  className="h-8 min-h-8 px-2.5 text-xs"
                >
                  <CloudOff className="w-3.5 h-3.5" />
                  Sign in to sync
                  <LogIn className="w-3 h-3" />
                </ButtonLink>
              )}

              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => setPromptOpen(true)}
                className="min-h-11 md:min-h-8 px-3 text-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                Add tasks
              </Button>

              <div className="hidden xl:flex flex-wrap items-center gap-1.5">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setShareOpen(true)}
                  className="h-8 min-h-8 px-2.5 text-xs"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  Share
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={exportData}
                  className="h-8 min-h-8 px-2.5 text-xs"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={exportIcs}
                  className="h-8 min-h-8 px-2.5 text-xs"
                >
                  <CalendarDays className="w-3.5 h-3.5" />
                  ICS
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  className="h-8 min-h-8 px-2.5 text-xs"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Import
                </Button>
                <IconButton
                  variant="secondary"
                  size="sm"
                  onClick={undoLastChange}
                  className="h-8 w-8 min-h-8 min-w-8"
                  label="Undo"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                </IconButton>
                <IconButton
                  variant="ghost"
                  size="sm"
                  onClick={() => setClearConfirmOpen(true)}
                  className="h-8 w-8 min-h-8 min-w-8 hover:text-destructive hover:bg-destructive/10"
                  label="Clear month"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </IconButton>
              </div>

              <div className="relative ml-auto sm:ml-0 xl:hidden">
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
                  <div className="glass-panel glass-popover absolute right-0 top-full mt-1.5 z-30 w-44 border border-border rounded-2xl shadow-popover p-1 flex flex-col">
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
                      <span>Calendar</span>
                    </span>
                  ),
                },
                {
                  value: "list",
                  label: (
                    <span className="inline-flex items-center gap-1.5">
                      <List className="w-3.5 h-3.5" />
                      <span>List</span>
                    </span>
                  ),
                },
                {
                  value: "kanban",
                  label: (
                    <span className="inline-flex items-center gap-1.5">
                      <Columns className="w-3.5 h-3.5" />
                      <span>Kanban</span>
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
