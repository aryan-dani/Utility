"use client";

import { FormEvent, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  Brain,
  ClipboardCopy,
  GraduationCap,
  Layers,
  Timer,
  Waypoints,
  Building2,
  HelpCircle,
  ArrowRight,
  Video,
  StickyNote,
} from "lucide-react";
import AppLink from "@/components/ui/AppLink";
import { useAcademicStore } from "@/store/academicStore";
import { workspaceQuery } from "@/lib/workspace";
import { getRecentResources } from "@/lib/recentResources";
import { getReadingProgress } from "@/lib/readingProgress";
import { loadPlannerMonth, savePlannerMonth, type LivePlan } from "@/lib/plannerLive";
import { readPlannerMonth, type PlannerTask } from "@/lib/plannerStorage";
import { getSoonestUpcomingExam, type UpcomingExam } from "@/lib/examCountdown";
import { localDateKey } from "@/lib/dateLocal";
import { startFocusMinutes } from "@/lib/focusTimer";
import { readStudyScope } from "@/lib/studyScope";
import { utilityFetch } from "@/lib/utilityServer";
import { useNavUserSession } from "@/lib/firebase/useNavUserSession";
import { Button, ButtonLink, EmptyState, Input } from "@/components/ui";

const EMPTY_SNAP = JSON.stringify({
  recentTitle: "",
  recentId: "",
  recentPage: 0,
  scope: "",
  todayKey: "",
});

function cockpitSnapshot(): string {
  const recent = getRecentResources()[0];
  const scope = readStudyScope();
  const page =
    (recent?.page && recent.page > 0 ? recent.page : null) ??
    (recent ? getReadingProgress(recent.id) : null) ??
    0;
  return JSON.stringify({
    recentTitle: recent?.title || "",
    recentId: recent?.id || "",
    recentPage: page,
    scope: scope.subject
      ? scope.unit
        ? `${scope.subject} · ${scope.unit}`
        : scope.subject
      : "",
    todayKey: localDateKey(),
  });
}

function subscribeCockpit(onStoreChange: () => void) {
  window.addEventListener("focus", onStoreChange);
  return () => window.removeEventListener("focus", onStoreChange);
}

const TILE =
  "bg-card px-4 sm:px-5 flex items-center gap-3 text-sm font-medium h-14 hover:bg-surface/60 transition-colors focus-visible:outline-offset-[-2px]";

export function HomeCockpit() {
  const session = useNavUserSession();
  return <HomeWorkspace key={session.user?.uid ?? "guest"} session={session} />;
}

function HomeWorkspace({ session }: { session: ReturnType<typeof useNavUserSession> }) {
  const router = useRouter();
  const academicYear = useAcademicStore((s) => s.academicYear);
  const branch = useAcademicStore((s) => s.branch);
  const semester = useAcademicStore((s) => s.semester);
  const qs = workspaceQuery(academicYear, branch, semester);
  const [prompt, setPrompt] = useState("");
  const [code, setCode] = useState("");
  const { user, authResolved } = session;
  const snapRaw = useSyncExternalStore(subscribeCockpit, cockpitSnapshot, () => EMPTY_SNAP);
  const snap = useMemo(
    () =>
      JSON.parse(snapRaw) as {
        recentTitle: string;
        recentId: string;
        recentPage: number;
        scope: string;
        todayKey: string;
      },
    [snapRaw],
  );
  const scopeLabel = snap.scope;
  const todayKey = snap.todayKey;
  const [year, month] = (todayKey || "2026-01-01").split("-").map(Number);
  const [plan, setPlan] = useState<LivePlan | null>(null);
  const [exam, setExam] = useState<UpcomingExam | null>(null);
  const [syncStale, setSyncStale] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void utilityFetch("/health/ready", { public: true, timeoutMs: 4_000 }).then(
      async (res) => {
        if (cancelled || !res) return;
        const body = (await res.json().catch(() => null)) as {
          checks?: { sync?: string };
        } | null;
        if (!cancelled && body?.checks?.sync === "stale") setSyncStale(true);
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!todayKey || !authResolved) return;
    let cancelled = false;

    if (!user) {
      queueMicrotask(() => {
        if (cancelled) return;
        const local = readPlannerMonth(year, month);
        setPlan(
          local
            ? {
                id: local.meta.id,
                title: local.meta.title,
                isPublic: Boolean(local.meta.is_public),
                data: local.data,
                source: "local",
              }
            : {
                title: "Study Plan",
                isPublic: false,
                data: {},
                source: "local",
              },
        );
        setExam(getSoonestUpcomingExam());
      });
      return () => {
        cancelled = true;
      };
    }

    void (async () => {
      const now = new Date();
      const next = new Date(now.getFullYear(), now.getMonth() + 1, 1);
      const [current] = await Promise.all([
        loadPlannerMonth(year, month),
        loadPlannerMonth(next.getFullYear(), next.getMonth() + 1),
      ]);
      if (cancelled) return;
      setPlan(current);
      setExam(getSoonestUpcomingExam(new Date(), user.uid));
    })();

    return () => {
      cancelled = true;
    };
  }, [authResolved, month, todayKey, user, year]);

  const openTasks = useMemo(
    () => (plan?.data[todayKey] || []).filter((task) => !task.done).slice(0, 5),
    [plan, todayKey],
  );

  const completeTask = async (task: PlannerTask) => {
    if (!plan || savingId) return;
    const day = plan.data[todayKey] || [];
    const data = {
      ...plan.data,
      [todayKey]: day.map((row) =>
        row.id === task.id ? { ...row, done: true } : row,
      ),
    };
    const next = { ...plan, data };
    setPlan(next);
    setSavingId(task.id);
    try {
      const saved = await savePlannerMonth(year, month, next, user?.uid ?? null);
      setPlan(saved);
      setExam(getSoonestUpcomingExam(new Date(), user?.uid));
    } finally {
      setSavingId(null);
    }
  };

  const recentHref = snap.recentId
    ? `/resources?${qs}&view=${encodeURIComponent(snap.recentId)}${
        snap.recentPage > 0 ? `&page=${snap.recentPage}` : ""
      }`
    : "";
  const examLabel =
    exam == null
      ? ""
      : exam.daysUntil === 0
        ? "Exam today"
        : exam.daysUntil === 1
          ? "Exam tomorrow"
          : `Exam in ${exam.daysUntil} days`;

  const ask = (event: FormEvent) => {
    event.preventDefault();
    const text = prompt.trim();
    if (!text) {
      router.push(`/ask?tab=chat&${qs}`);
      return;
    }
    router.push(`/ask?tab=chat&prompt=${encodeURIComponent(text)}&${qs}`);
  };

  const openCode = (event: FormEvent) => {
    event.preventDefault();
    const id = code.trim().toLowerCase();
    if (id.length < 4) return;
    router.push(`/clipboard/s/${encodeURIComponent(id)}`);
  };

  return (
    <div className="w-full max-w-7xl mx-auto page-gutter pb-10 sm:pb-14">
      <div className="rounded-2xl border border-border overflow-hidden bg-border shadow-card grid grid-cols-1 lg:grid-cols-12 gap-px">
        {/* Primary row */}
        <section className="lg:col-span-4 bg-card p-5 sm:p-6 flex flex-col gap-3.5 min-h-[10.5rem]">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
              Today
            </p>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="h-7 min-h-7 px-2.5 text-xs tabular-nums"
                onClick={() => startFocusMinutes(25, scopeLabel || "Focus")}
              >
                <Timer className="w-3.5 h-3.5" />
                25m
              </Button>
              <ButtonLink
                href="/notes"
                variant="secondary"
                size="sm"
                className="h-7 min-h-7 px-2.5 text-xs"
              >
                <StickyNote className="w-3.5 h-3.5" />
                Notes
              </ButtonLink>
            </div>
          </div>
          {syncStale ? (
            <p className="text-xs text-muted leading-relaxed">
              Drive sync is behind. Search may miss new files.
            </p>
          ) : null}
          {openTasks.length === 0 ? (
            <EmptyState
              className="py-4 px-3"
              title="Nothing scheduled"
              description="Add a task for today, or start a 25 minute block."
              action={
                <AppLink
                  href={`/planner?${qs}`}
                  className="text-xs font-medium hover:underline underline-offset-4"
                >
                  Add today’s task
                </AppLink>
              }
            />
          ) : (
            <ul className="space-y-2 text-sm">
              {openTasks.map((task) => (
                <li key={task.id} className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    className="h-4 w-4 rounded border-border accent-foreground shrink-0 cursor-pointer"
                    aria-label={`Mark done: ${task.text}`}
                    disabled={savingId === task.id}
                    onChange={() => void completeTask(task)}
                  />
                  <span className="truncate text-foreground">{task.text}</span>
                </li>
              ))}
            </ul>
          )}
          <AppLink
            href={`/planner?${qs}`}
            className="mt-auto inline-flex items-center gap-1 text-xs font-medium text-foreground hover:underline underline-offset-4"
          >
            Open planner
            <ArrowRight className="w-3 h-3" />
          </AppLink>
        </section>

        <section className="lg:col-span-4 bg-card p-5 sm:p-6 flex flex-col gap-3.5 min-h-[10.5rem]">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
            Continue
          </p>
          <p className="text-sm font-medium leading-snug line-clamp-3 text-foreground">
            {snap.recentTitle ||
              scopeLabel ||
              "Pick up a vault file or a syllabus unit."}
          </p>
          {snap.recentPage > 0 ? (
            <p className="text-xs text-muted tabular-nums">Page {snap.recentPage}</p>
          ) : null}
          {exam ? (
            <AppLink
              href={`/planner?${qs}`}
              className="text-xs font-medium hover:underline underline-offset-4"
              title={exam.text}
            >
              {examLabel}
              <span className="text-muted"> · {exam.text}</span>
            </AppLink>
          ) : null}
          <div className="mt-auto flex flex-wrap gap-x-3 gap-y-1">
            {recentHref ? (
              <AppLink
                href={recentHref}
                className="text-xs font-medium hover:underline underline-offset-4"
              >
                Last file
              </AppLink>
            ) : null}
            <AppLink
              href={`/syllabus?${qs}`}
              className="text-xs font-medium text-muted hover:text-foreground hover:underline underline-offset-4"
            >
              Syllabus
            </AppLink>
          </div>
        </section>

        <form
          onSubmit={ask}
          className="lg:col-span-4 bg-card p-5 sm:p-6 flex flex-col gap-3.5 min-h-[10.5rem]"
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
            Ask AI
          </p>
          <Input
            inputSize="md"
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            placeholder={`Ask about ${branch} sem ${semester}`}
            aria-label="Ask AI prompt"
          />
          <Button type="submit" size="sm" className="mt-auto w-full">
            Ask
            <ArrowRight className="w-3.5 h-3.5" />
          </Button>
        </form>

        {/* Academic graph */}
        {(
          [
            { href: `/syllabus?${qs}`, label: "Syllabus", Icon: BookOpen },
            { href: `/resources?${qs}`, label: "Vault", Icon: Layers },
            { href: `/srs?${qs}`, label: "SRS", Icon: Brain },
            { href: `/gpa?${qs}`, label: "GPA", Icon: GraduationCap },
          ] as const
        ).map(({ href, label, Icon }) => (
          <AppLink
            key={label}
            href={href}
            className={`${TILE} lg:col-span-3`}
          >
            <Icon className="w-4 h-4 shrink-0 text-muted" />
            <span>{label}</span>
          </AppLink>
        ))}

        {/* Utilities dock — one height */}
        <form
          onSubmit={openCode}
          className={`${TILE} lg:col-span-3 gap-2`}
        >
          <ClipboardCopy className="w-4 h-4 shrink-0 text-muted" />
          <span className="sr-only">Lab clipboard</span>
          <Input
            inputSize="sm"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            placeholder="Share code"
            className="min-w-0 flex-1 h-8 px-2.5 text-xs font-mono"
            aria-label="Clipboard share code"
          />
        </form>
        {(
          [
            { href: "/visualize", label: "Visualize", Icon: Waypoints },
            { href: `/videos?${qs}`, label: "Videos", Icon: Video },
            { href: `/qa?${qs}`, label: "Doubt Board", Icon: HelpCircle },
            { href: "/campus", label: "Campus", Icon: Building2 },
          ] as const
        ).map(({ href, label, Icon }) => (
          <AppLink
            key={label}
            href={href}
            className={`${TILE} lg:col-span-3`}
          >
            <Icon className="w-4 h-4 shrink-0 text-muted" />
            <span>{label}</span>
          </AppLink>
        ))}
      </div>
    </div>
  );
}
