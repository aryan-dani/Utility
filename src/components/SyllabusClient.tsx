"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BookMarked,
  CheckCircle2,
  Clock,
  FileText,
  Layers,
} from "lucide-react";
import AcademicBreadcrumb from "@/components/AcademicBreadcrumb";
import { NotesDisclaimer } from "@/components/NotesDisclaimer";
import PageSkeleton from "@/components/PageSkeleton";
import { SyllabusSubjectCard } from "@/components/syllabus/SyllabusSubjectCard";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { PageShell } from "@/components/ui/LayoutPrimitives";
import { PageHeader } from "@/components/ui/PageHeader";
import { ErrorState } from "@/components/ui/States";
import { logActivity } from "@/lib/activity";
import type { SubjectItem } from "@/lib/dataFetcher";
import { buildResourcesHref } from "@/lib/resourceUrl";
import { isSubjectMatch } from "@/lib/subjectMatcher";
import {
  AIDS_SEM_3_SUBJECTS_2026,
  AIDS_SEM_4_SUBJECTS,
  AIDS_SEM_5_SUBJECTS,
} from "@/lib/syllabusData";
import { getModulesForSubject } from "@/lib/syllabus/fallbackModules";
import type {
  ResourceItemExt,
  SyllabusDisplaySubject,
  SyllabusModuleStatus,
} from "@/lib/syllabus/types";
import { useWorkspaceResources } from "@/lib/useWorkspaceResources";
import { useAcademicStore } from "@/store/academicStore";

const ScheduleModuleModal = dynamic(
  () =>
    import("@/components/syllabus/ScheduleModuleModal").then(
      (m) => m.ScheduleModuleModal,
    ),
  { ssr: false },
);
const ExamRevision = dynamic(() => import("@/components/syllabus/ExamRevision"), { ssr: false });

const STORAGE_KEY = "utility_syllabus_progress";

export default function SyllabusClient() {
  const router = useRouter();
  const searchQuery = useAcademicStore((s) => s.searchQuery);
  const {
    resources: catalogResources,
    subjects: subjectNames,
    syllabusUrl,
    loading: catalogLoading,
    error: catalogError,
    retry: retryCatalog,
    academicYear,
    branch,
    semester,
  } = useWorkspaceResources();

  const subjects: SubjectItem[] = useMemo(
    () =>
      subjectNames.map((name) => ({
        id: name,
        name,
        branch,
        semester,
      })),
    [subjectNames, branch, semester],
  );

  const [expandedSubject, setExpandedSubject] = useState<string | null>(null);
  const [examRevisionOpen, setExamRevisionOpen] = useState(false);
  const [progressMap, setProgressMap] = useState<Record<string, boolean | string>>({});
  const [schedulingModule, setSchedulingModule] = useState<{
    subjectName: string;
    moduleTitle: string;
  } | null>(null);

  const resources = catalogResources as ResourceItemExt[];

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
          setProgressMap(JSON.parse(saved) as Record<string, boolean | string>);
        }
      } catch {
        /* ignore */
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const updateModuleStatus = useCallback(
    (subjectId: string, moduleIdx: number, status: SyllabusModuleStatus) => {
      const key = `${subjectId}_${moduleIdx}`;
      setProgressMap((prev) => {
        const updated = { ...prev, [key]: status };
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
        } catch {
          /* ignore */
        }
        return updated;
      });
      if (status === "mastered") {
        logActivity("syllabus_module_completed", 1);
      }
    },
    [],
  );

  const displaySubjects = useMemo<SyllabusDisplaySubject[]>(() => {
    const officialList =
      branch === "AIDS" && academicYear === "2026-2027" && semester === 3
        ? AIDS_SEM_3_SUBJECTS_2026
        : branch === "AIDS" && semester === 4
          ? AIDS_SEM_4_SUBJECTS
          : branch === "AIDS" && semester === 5
            ? AIDS_SEM_5_SUBJECTS
            : null;

    if (officialList) {
      return officialList.map((officialSub) => {
        const dbSub =
          subjects.find(
            (s) => s.name.trim().toLowerCase() === officialSub.name.trim().toLowerCase(),
          ) || subjects.find((s) => isSubjectMatch(s.name, officialSub.name));
        return {
          id: dbSub ? dbSub.id : officialSub.id,
          name: officialSub.name,
          branch: "AIDS",
          semester,
          code: officialSub.code,
          type: officialSub.type,
          credits: officialSub.credits,
          modules: officialSub.modules,
        };
      });
    }

    return subjects.map((sub) => ({
      ...sub,
      code: `SUB-${sub.id.substring(0, 4).toUpperCase()}`,
      type: "PM",
      credits: 3,
      modules: getModulesForSubject(sub.name),
    }));
  }, [subjects, academicYear, branch, semester]);

  const filtered = useMemo(() => {
    if (!searchQuery.trim()) return displaySubjects;
    const q = searchQuery.toLowerCase();
    return displaySubjects.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q) ||
        isSubjectMatch(s.name, searchQuery),
    );
  }, [displaySubjects, searchQuery]);

  const activeExpandedSubject = useMemo(() => {
    if (!expandedSubject) return null;
    return filtered.some((s) => s.id === expandedSubject) ? expandedSubject : null;
  }, [expandedSubject, filtered]);

  const { totalModules, completedModules, overallPercentage, estimatedHoursLeft } =
    useMemo(() => {
      const total = filtered.reduce((acc, sub) => acc + sub.modules.length, 0);
      const completed = filtered.reduce((acc, sub) => {
        const subDone = sub.modules.reduce((sum, _, idx) => {
          const val = progressMap[`${sub.id}_${idx}`];
          if (val === "mastered" || val === true) return sum + 1;
          if (val === "in-progress") return sum + 0.5;
          return sum;
        }, 0);
        return acc + subDone;
      }, 0);
      return {
        totalModules: total,
        completedModules: completed,
        overallPercentage: total > 0 ? Math.round((completed / total) * 100) : 0,
        estimatedHoursLeft: Math.max(0, Math.round((total - completed) * 3)),
      };
    }, [filtered, progressMap]);

  const handleToggleExpand = useCallback((subjectId: string) => {
    setExpandedSubject((prev) => (prev === subjectId ? null : subjectId));
  }, []);

  const handleOpenSchedule = useCallback((subjectName: string, moduleTitle: string) => {
    setSchedulingModule({ subjectName, moduleTitle });
  }, []);

  const handleNavigateAsk = useCallback(
    (href: string) => {
      router.push(href);
    },
    [router],
  );

  if (catalogLoading) {
    return <PageSkeleton variant="list" />;
  }

  return (
    <PageShell className="relative">
      <div className="mb-8 border-b border-border pb-6 relative z-10 space-y-3">
        <PageHeader
          title="Syllabus"
          description={`${filtered.length} course${filtered.length !== 1 ? "s" : ""} · units link into the Resource Vault`}
          actions={(
            <div className="flex flex-wrap gap-2">
              {displaySubjects.some((subject) => subject.modules.length > 0) && (
                <Button variant="secondary" onClick={() => setExamRevisionOpen(true)}>Exam revision</Button>
              )}
              {syllabusUrl && (
              <Button
                variant="primary"
                size="md"
                className="shrink-0 rounded-lg"
                onClick={() => window.open(syllabusUrl, "_blank", "noopener,noreferrer")}
              >
                <FileText className="w-4 h-4" />
                Open PDF
              </Button>
              )}
            </div>
          )}
        />
        <AcademicBreadcrumb
          branch={branch}
          semester={semester}
          crumbs={[{ label: "Syllabus" }]}
        />
        <NotesDisclaimer compact className="max-w-xl" />
      </div>

      {catalogError && (
        <ErrorState
          className="mb-8"
          title="Couldn’t load course materials"
          description={`${catalogError}. Vault links may be missing until this succeeds.`}
          onRetry={retryCatalog}
        />
      )}

      {filtered.length > 0 && (
        <Card
          padding="md"
          className="mb-10 relative z-10 flex flex-col md:flex-row items-center justify-between gap-6"
        >
          <div className="flex flex-wrap items-center gap-4 w-full md:w-auto">
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-foreground">Semester progress</h3>
              <div className="flex flex-wrap gap-4 text-xs text-muted font-medium">
                <span className="flex items-center gap-1.5 tabular-nums">
                  <CheckCircle2 className="w-4 h-4 text-foreground" />
                  {completedModules} / {totalModules} units done
                </span>
                <span className="flex items-center gap-1.5 tabular-nums">
                  <Clock className="w-4 h-4 text-muted-hover" />
                  ~{estimatedHoursLeft} Hours Study Left
                </span>
              </div>
            </div>
          </div>

          <div className="w-full md:w-80 flex flex-col gap-2 shrink-0">
            <div className="flex justify-between items-end text-xs font-bold">
              <span className="text-muted-foreground">Overall Completion</span>
              <span className="text-primary text-sm font-extrabold tabular-nums">
                {overallPercentage}%
              </span>
            </div>
            <div className="h-4 w-full bg-surface border border-border p-0.5 rounded-full overflow-hidden">
              <div
                className="h-full w-full bg-foreground rounded-full origin-left transition-transform duration-500 ease-out"
                style={{ transform: `scaleX(${overallPercentage / 100})` }}
              />
            </div>
          </div>
        </Card>
      )}

      <div className="flex flex-col gap-px bg-border/60 rounded-xl overflow-hidden border border-border/70 shadow-sm relative z-10">
        {filtered.map((subject) => (
          <SyllabusSubjectCard
            key={subject.code || subject.id}
            subject={subject}
            isExpanded={activeExpandedSubject === subject.id}
            progressMap={progressMap}
            resources={resources}
            academicYear={academicYear}
            branch={branch}
            semester={semester}
            onToggleExpand={handleToggleExpand}
            onUpdateStatus={updateModuleStatus}
            onOpenSchedule={handleOpenSchedule}
            onNavigateAsk={handleNavigateAsk}
          />
        ))}
      </div>

      {filtered.length === 0 && (
        <Card
          padding="lg"
          className="flex flex-col items-center justify-center p-20 text-center border-2 border-dashed my-12 relative z-10"
        >
          <BookMarked className="w-12 h-12 text-muted-foreground/30 mb-4" />
          <p className="text-lg font-bold text-foreground mb-1">
            No matching courses found
          </p>
          <p className="text-sm text-muted-foreground max-w-sm">
            {searchQuery
              ? `We couldn't find any subjects matching "${searchQuery}". Please check your search query.`
              : `No curriculum subjects are populated for ${branch} Semester ${semester} in the database.`}
          </p>
        </Card>
      )}

      {filtered.length > 0 && (
        <div className="mt-14 flex justify-center relative z-10">
          <Button
            variant="secondary"
            size="md"
            className="rounded-2xl shadow-sm group"
            onClick={() => {
              router.push(buildResourcesHref({ academicYear, branch, semester }));
            }}
          >
            <Layers className="w-4 h-4 text-primary" />
            Open Study Resource Vault
            <ArrowRight className="w-4 h-4 text-muted group-hover:text-foreground group-hover:translate-x-1 transition-transform" />
          </Button>
        </div>
      )}

      {examRevisionOpen && (
        <ExamRevision
          subjects={displaySubjects.filter((subject) => subject.modules.length > 0)}
          resources={resources}
          progress={progressMap}
          scope={{ academicYear, branch, semester }}
          onStatus={updateModuleStatus}
          onClose={() => setExamRevisionOpen(false)}
        />
      )}

      {schedulingModule && (
        <ScheduleModuleModal
          key={`${schedulingModule.subjectName}:${schedulingModule.moduleTitle}`}
          schedulingModule={schedulingModule}
          onClose={() => setSchedulingModule(null)}
        />
      )}
    </PageShell>
  );
}
