"use client";

import { FormEvent, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import {
  Search,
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
import type { PlannerTask } from "@/lib/plannerStorage";
import { getSoonestUpcomingExam, type UpcomingExam } from "@/lib/examCountdown";
import { localDateKey } from "@/lib/dateLocal";
import { startFocusMinutes } from "@/lib/focusTimer";
import { readStudyScope } from "@/lib/studyScope";
import { countDueCards } from "@/lib/srsDue";
import { buildResourcesHref } from "@/lib/resourceUrl";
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
    recentSubject: recent?.subject_name,
    recentYear: recent?.academic_year,
    recentBranch: recent?.branch,
    recentSemester: recent?.semester,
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
  "glass-panel rounded-xl bg-card/45 hover:bg-surface/65 border border-foreground/[0.08] px-4 sm:px-5 flex items-center gap-3 text-sm font-medium h-14 transition-[background-color,border-color] focus-visible:outline-offset-[-2px]";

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
        recentSubject?: string;
        recentYear?: string;
        recentBranch?: string;
        recentSemester?: number;
        recentPage: number;
        scope: string;
        todayKey: string;
      },
    [snapRaw],
  );
  const scopeLabel = snap.scope;
  const todayKey = snap.todayKey;
  const dueCards = user && todayKey ? countDueCards(todayKey, user.uid) : 0;
  const [year, month] = (todayKey || "2026-01-01").split("-").map(Number);
  const [plan, setPlan] = useState<LivePlan | null>(null);
  const [exam, setExam] = useState<UpcomingExam | null>(null);
  const openSearch = useAcademicStore((state) => state.setCommandPaletteOpen);
  const [savingId, setSavingId] = useState<string | null>(null);

  useEffect(() => {
    if (!todayKey || !authResolved || !user) return;
    let cancelled = false;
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
    ? buildResourcesHref({
        academicYear: snap.recentYear ?? academicYear,
        branch: snap.recentBranch ?? branch,
        semester: snap.recentSemester ?? semester,
        subject: snap.recentSubject,
        view: snap.recentId,
        page: snap.recentPage,
      })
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
      <header className="desk-heading">
        <div>
          <p className="semester-label">{branch} <span> / </span> Semester {semester} <span> / </span> {academicYear}</p>
          <h1 className="font-display">Your study desk<span>.</span></h1>
        </div>
        <button type="button" className="desk-search" data-glass-cursor="" onClick={() => openSearch(true)}>
          <Search size={19} /> Search files, subjects and tools
        </button>
      </header>
      <div className="desk-grid">
        <AppLink href={recentHref || `/resources?${qs}`} className="reading-cover" data-glass-cursor="">
          <span className="reading-label"><BookOpen size={17} /> {recentHref ? "Continue reading" : "Resource Vault"}</span>
          <strong className="font-display">{snap.recentTitle || "Your course library"}</strong>
          <span className="reading-action">{recentHref ? `${snap.recentSubject || "Resume file"} · Page ${snap.recentPage || 1}` : "Browse course material"} <ArrowRight size={18} /></span>
        </AppLink>
        {user && <section className="bg-card border border-border p-5 sm:p-6 flex flex-col gap-3.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
              Today
            </p>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="min-h-11 sm:min-h-7 px-2.5 text-xs tabular-nums"
                onClick={() => startFocusMinutes(25, scopeLabel || "Focus")}
              >
                <Timer className="w-3.5 h-3.5" />
                25m
              </Button>
              <ButtonLink
                href="/notes"
                variant="secondary"
                size="sm"
                className="min-h-11 sm:min-h-7 px-2.5 text-xs"
              >
                <StickyNote className="w-3.5 h-3.5" />
                Notes
              </ButtonLink>
            </div>
          </div>
          {dueCards > 0 && <AppLink className="text-sm text-primary" href={`/srs?${qs}`}>Review {dueCards} due flashcards</AppLink>}
          {exam && <AppLink className="text-sm text-primary" href={`/planner?${qs}`}>{examLabel} · {exam.text}</AppLink>}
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
            className="mt-auto inline-flex w-fit items-center gap-1.5 rounded-lg px-2 py-1 -mx-2 text-xs font-medium text-foreground hover:bg-surface/60 transition-colors"
          >
            Open planner
            <ArrowRight className="w-3 h-3" />
          </AppLink>
        </section>}
        {!user && <section className="desk-revision">
          <BookOpen size={22} className="text-primary" />
          <h2 className="font-display text-3xl">Exam preparation</h2>
          <AppLink href={`/syllabus?${qs}`} className="text-primary inline-flex min-h-11 items-center gap-2">Explore your syllabus <ArrowRight size={16} /></AppLink>
        </section>}
      </div>
      <h2 className="font-display mt-6 mb-3 text-2xl sm:mt-8 sm:mb-4 sm:text-3xl">Study tools</h2>
      <div className="desk-tools">
        <form
          onSubmit={ask}
          className="desk-ask glass-panel bg-card/55 border border-foreground/[0.08]"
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
            className="bg-background/55 border-foreground/15"
          />
          <Button type="submit" size="sm" className="mt-auto min-h-11 sm:min-h-8 w-full">
            Ask
            <ArrowRight className="w-3.5 h-3.5" />
          </Button>
        </form>

        {/* Academic graph */}
        {(
          [
            { href: `/syllabus?${qs}`, label: "Syllabus", Icon: BookOpen },
            { href: `/resources?${qs}`, label: "Vault", Icon: Layers },
            { href: `/srs?${qs}`, label: "Flashcards", Icon: Brain },
            { href: `/gpa?${qs}`, label: "GPA", Icon: GraduationCap },
          ] as const
        ).map(({ href, label, Icon }) => (
          <AppLink
            key={label}
            href={href}
            className={`${TILE}`}
          >
            <Icon className="w-4 h-4 shrink-0 text-muted" />
            <span>{label}</span>
          </AppLink>
        ))}

        {/* Utilities dock — one height */}
        <form
          onSubmit={openCode}
          className={`${TILE} col-span-2 sm:col-span-1 gap-2`}
        >
          <ClipboardCopy className="w-4 h-4 shrink-0 text-muted" />
          <span className="sr-only">Lab clipboard</span>
          <Input
            inputSize="sm"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            placeholder="Share code"
            className="min-w-0 flex-1 min-h-11 sm:min-h-9 px-2.5 text-xs font-mono bg-background/55 border-foreground/15"
            enterKeyHint="go"
            autoCapitalize="none"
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
            className={`${TILE}`}
          >
            <Icon className="w-4 h-4 shrink-0 text-muted" />
            <span>{label}</span>
          </AppLink>
        ))}
      </div>
    </div>
  );
}
