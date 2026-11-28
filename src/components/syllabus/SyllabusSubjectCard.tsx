"use client";

import { memo, useMemo } from "react";
import {
  Activity,
  BookOpen,
  Brain,
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Compass,
  Cpu,
  Database,
  FileText,
  HelpCircle,
  Layers,
} from "lucide-react";
import AppLink from "@/components/ui/AppLink";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Segmented } from "@/components/ui/Segmented";
import { SyllabusUnitActions } from "@/components/syllabus/SyllabusUnitActions";
import { parseUnitKey, unitFolderId } from "@/lib/resourceGroups";
import { buildResourcesHref } from "@/lib/resourceUrl";
import { computeMatchingResources } from "@/lib/syllabus/matchResources";
import type {
  ResourceItemExt,
  SyllabusDisplaySubject,
  SyllabusModuleStatus,
} from "@/lib/syllabus/types";
import { cleanResourceTitle } from "@/lib/titleUtils";

function getSubjectIcon(name: string) {
  const n = name.toLowerCase();
  if (
    n.includes("artificial intelligence") ||
    n.includes("expert systems") ||
    n.includes("ai")
  ) {
    return Brain;
  }
  if (n.includes("data engineering") || n.includes("database") || n.includes("dbms")) {
    return Database;
  }
  if (
    n.includes("algorithm") ||
    n.includes("daa") ||
    n.includes("data structure") ||
    n.includes("dsa")
  ) {
    return Cpu;
  }
  if (n.includes("project") || n.includes("pbl") || n.includes("lab")) {
    return Activity;
  }
  if (n.includes("german")) return Compass;
  return BookOpen;
}

const PROGRESS_OPTIONS: Array<{ value: SyllabusModuleStatus; label: string }> = [
  { value: "not-started", label: "To Do" },
  { value: "in-progress", label: "In Progress" },
  { value: "mastered", label: "Mastered" },
];

interface SyllabusSubjectCardProps {
  subject: SyllabusDisplaySubject;
  isExpanded: boolean;
  progressMap: Record<string, boolean | string>;
  resources: ResourceItemExt[];
  academicYear: string;
  branch: string;
  semester: number;
  onToggleExpand: (subjectId: string) => void;
  onUpdateStatus: (
    subjectId: string,
    moduleIdx: number,
    status: SyllabusModuleStatus,
  ) => void;
  onOpenSchedule: (subjectName: string, moduleTitle: string) => void;
  onNavigateAsk: (href: string) => void;
}

export const SyllabusSubjectCard = memo(function SyllabusSubjectCard({
  subject,
  isExpanded,
  progressMap,
  resources,
  academicYear,
  branch,
  semester,
  onToggleExpand,
  onUpdateStatus,
  onOpenSchedule,
  onNavigateAsk,
}: SyllabusSubjectCardProps) {
  const { subPercentage, masteredCount, inProgressCount } = useMemo(() => {
    let subCompleted = 0;
    let mastered = 0;
    let inProg = 0;

    subject.modules.forEach((_, idx) => {
      const val = progressMap[`${subject.id}_${idx}`];
      if (val === "mastered" || val === true) {
        subCompleted += 1;
        mastered += 1;
      } else if (val === "in-progress") {
        subCompleted += 0.5;
        inProg += 1;
      }
    });

    const pct =
      subject.modules.length > 0
        ? Math.round((subCompleted / subject.modules.length) * 100)
        : 0;
    return {
      subPercentage: pct,
      masteredCount: mastered,
      inProgressCount: inProg,
    };
  }, [progressMap, subject.id, subject.modules]);

  const matchingResourcesByModule = useMemo(() => {
    if (!isExpanded) return null;
    return subject.modules.map((mod) =>
      computeMatchingResources(mod.title, mod.desc, subject.name, resources),
    );
  }, [isExpanded, resources, subject.modules, subject.name]);

  const SubjectIcon = getSubjectIcon(subject.name);

  return (
    <div
      className={`bg-card transition-colors overflow-hidden content-visibility-auto ${
        isExpanded
          ? "shadow-md relative z-20 border-y border-border-strong"
          : "hover:bg-surface/30"
      }`}
    >
      <div
        onClick={() => onToggleExpand(subject.id)}
        className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5 cursor-pointer transition-colors"
      >
        <div className="flex items-center gap-4 min-w-0">
          <div
            className={`w-12 h-12 flex items-center justify-center shrink-0 border rounded-xl transition-[background-color,color,border-color,transform] duration-300 ${
              isExpanded
                ? "bg-foreground border-foreground text-background shadow-md scale-105"
                : "bg-surface/80 border-border text-foreground"
            }`}
          >
            <SubjectIcon className="w-6 h-6" />
          </div>

          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-foreground tracking-tight truncate max-w-[280px] sm:max-w-md">
                {subject.name}
              </h2>
              <Badge uppercase className="font-mono font-bold shrink-0">
                {subject.code}
              </Badge>
              <Badge variant="outline" className="font-bold shrink-0">
                {subject.type} · {subject.credits} CR
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground font-semibold">
              Syllabus Tracker Core Modules
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-6 border-t sm:border-t-0 pt-4 sm:pt-0 border-border/40 shrink-0">
          <div className="flex items-center gap-3">
            <div className="text-right">
              <span className="text-sm font-extrabold text-foreground block leading-tight tabular-nums">
                {subPercentage}%
              </span>
              <span className="text-[10px] text-muted-foreground font-bold tabular-nums">
                {masteredCount} Mastered {inProgressCount > 0 && `· ${inProgressCount} IP`}
              </span>
            </div>

            <div className="relative w-10 h-10 flex items-center justify-center">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 36 36">
                <circle
                  cx="18"
                  cy="18"
                  r="15.915"
                  className="stroke-surface"
                  strokeWidth="4"
                  fill="none"
                />
                <circle
                  cx="18"
                  cy="18"
                  r="15.915"
                  className="stroke-foreground transition-[stroke-dashoffset] duration-500"
                  strokeWidth="4"
                  strokeDasharray="100"
                  strokeDashoffset={100 - subPercentage}
                  strokeLinecap="round"
                  fill="none"
                />
              </svg>
              {subPercentage === 100 && (
                <Check className="w-4 h-4 text-foreground absolute stroke-[3]" />
              )}
            </div>
          </div>

          <div className="w-9 h-9 rounded-xl bg-surface border border-border flex items-center justify-center text-muted-foreground shrink-0">
            {isExpanded ? (
              <ChevronUp className="w-4.5 h-4.5" />
            ) : (
              <ChevronDown className="w-4.5 h-4.5" />
            )}
          </div>
        </div>
      </div>

      {isExpanded && matchingResourcesByModule && (
        <div className="border-t border-border/50 bg-surface/10">
          <div className="p-6 space-y-4">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1">
              <BookOpen className="w-3.5 h-3.5 text-foreground" />
              Curriculum Units
            </div>

            <div className="space-y-3.5">
              {subject.modules.map((mod, modIdx) => {
                const currentVal = progressMap[`${subject.id}_${modIdx}`];
                const isDone = currentVal === "mastered" || currentVal === true;
                const isInProgress = currentVal === "in-progress";
                const matches = matchingResourcesByModule[modIdx] ?? [];

                return (
                  <Card
                    key={modIdx}
                    padding="md"
                    className={`flex flex-col rounded-2xl transition-colors duration-200 relative overflow-hidden ${
                      isDone
                        ? "bg-foreground/[0.02] dark:bg-foreground/[0.03] border-foreground/35 text-foreground shadow-xs"
                        : isInProgress
                          ? "bg-foreground/[0.01] dark:bg-foreground/[0.015] border-foreground/60 text-foreground shadow-3xs"
                          : "bg-card border-border/85 hover:border-foreground/35 hover:shadow-sm text-foreground"
                    }`}
                  >
                    <div className="flex items-start gap-4 z-10">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          const next: SyllabusModuleStatus = isDone
                            ? "not-started"
                            : isInProgress
                              ? "mastered"
                              : "in-progress";
                          onUpdateStatus(subject.id, modIdx, next);
                        }}
                        aria-label={`Toggle completion for ${mod.title}`}
                        className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 active:scale-95 transition-colors duration-200 ${
                          isDone
                            ? "bg-foreground border-foreground text-background shadow-sm"
                            : isInProgress
                              ? "bg-foreground/75 border-foreground/75 text-background shadow-xs"
                              : "bg-surface border-border hover:border-foreground/40 text-transparent"
                        }`}
                      >
                        {isDone ? (
                          <Check className="w-3.5 h-3.5 stroke-[3.5]" />
                        ) : isInProgress ? (
                          <span className="text-[11px] font-black leading-none">-</span>
                        ) : null}
                      </button>

                      <div className="min-w-0 flex-1 space-y-1">
                        <h5
                          className={`text-base font-bold leading-snug tracking-tight ${
                            isDone ? "line-through opacity-75" : ""
                          }`}
                        >
                          {mod.title}
                        </h5>
                        <p
                          className={`text-xs leading-relaxed font-medium ${
                            isDone
                              ? "text-muted-foreground opacity-70"
                              : "text-muted-foreground"
                          }`}
                        >
                          {mod.desc}
                        </p>
                      </div>
                    </div>

                    {matches.length > 0 && (
                      <div
                        className="mt-4 flex flex-wrap gap-2.5 items-center pl-10 z-10"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span className="text-[9px] text-muted-foreground font-extrabold uppercase tracking-widest">
                          Vault Files:
                        </span>
                        {matches.map((file) => {
                          const unit = parseUnitKey(file.title) || parseUnitKey(mod.title);
                          const folder = unit ? unitFolderId(unit.num, subject.name) : null;
                          const href = buildResourcesHref({
                            academicYear,
                            branch,
                            semester,
                            subject: subject.name,
                            folder,
                            view: file.id,
                          });
                          return (
                            <AppLink
                              key={file.id}
                              href={href}
                              className="inline-flex items-center gap-1.5 text-xs font-bold bg-surface/50 hover:bg-surface hover:border-foreground/30 border border-border/80 px-3 py-1.5 rounded-xl text-foreground transition-colors shadow-3xs"
                            >
                              <FileText className="w-3.5 h-3.5 text-foreground/70" />
                              <span className="truncate max-w-[150px]" title={file.title}>
                                {cleanResourceTitle(file.title)}
                              </span>
                            </AppLink>
                          );
                        })}
                      </div>
                    )}

                    <div
                      className="mt-4 pt-3.5 border-t border-border/40 flex flex-wrap items-center justify-between gap-3 pl-10 z-10"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center gap-1.5">
                        <Segmented<SyllabusModuleStatus>
                          size="sm"
                          value={
                            isDone
                              ? "mastered"
                              : isInProgress
                                ? "in-progress"
                                : "not-started"
                          }
                          onChange={(s) => onUpdateStatus(subject.id, modIdx, s)}
                          options={PROGRESS_OPTIONS}
                          aria-label="Module progress"
                        />
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => onOpenSchedule(subject.name, mod.title)}
                          className="rounded-xl shadow-3xs"
                          title="Schedule in Planner"
                        >
                          <Calendar className="w-3.5 h-3.5 text-foreground/80 shrink-0" />
                          Schedule
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          className="rounded-xl shadow-3xs"
                          onClick={() =>
                            onNavigateAsk(
                              `/ask?tab=chat&prompt=${encodeURIComponent(
                                `Create a detailed study guide explaining this syllabus topic: "${subject.name} - ${mod.title}". Focus on: ${mod.desc}`,
                              )}`,
                            )
                          }
                        >
                          <Brain className="w-3.5 h-3.5 text-foreground/80 shrink-0" />
                          Guide
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          className="rounded-xl shadow-3xs"
                          onClick={() =>
                            onNavigateAsk(
                              `/ask?tab=flashcards&topic=${encodeURIComponent(
                                `${subject.name} - ${mod.title}`,
                              )}&auto=true`,
                            )
                          }
                        >
                          <Layers className="w-3.5 h-3.5 text-foreground/80 shrink-0" />
                          Cards
                        </Button>
                        <SyllabusUnitActions
                          subject={subject.name}
                          unit={mod.title}
                          description={mod.desc}
                          academicYear={academicYear}
                          branch={branch}
                          semester={semester}
                        />
                        <Button
                          variant="secondary"
                          size="sm"
                          className="rounded-xl shadow-3xs"
                          onClick={() =>
                            onNavigateAsk(
                              `/ask?tab=quiz&topic=${encodeURIComponent(
                                `${subject.name} - ${mod.title}`,
                              )}&auto=true`,
                            )
                          }
                        >
                          <HelpCircle className="w-3.5 h-3.5 text-foreground/80 shrink-0" />
                          Quiz
                        </Button>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>

            <div className="pt-4 flex items-center justify-between border-t border-border/40 mt-6 pl-1 gap-3 flex-wrap">
              <span className="text-xs text-muted-foreground italic font-medium">
                Click any unit block to log completion progress.
              </span>
              <div className="flex items-center gap-3">
                <AppLink
                  href={buildResourcesHref({
                    academicYear,
                    branch,
                    semester,
                    subject: subject.name,
                  })}
                  className="inline-flex items-center gap-1 text-xs font-bold text-muted-foreground hover:text-foreground hover:underline transition-colors"
                >
                  Open vault
                  <ChevronRight className="w-4 h-4" />
                </AppLink>
                <AppLink
                  href={`/ask?topic=${encodeURIComponent(subject.name)}`}
                  className="inline-flex items-center gap-1 text-xs font-bold text-foreground hover:underline transition-colors"
                >
                  Query AI on Subject
                  <ChevronRight className="w-4.5 h-4.5 text-foreground" />
                </AppLink>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});
