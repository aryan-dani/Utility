"use client";

import { memo } from "react";
import { Folder } from "lucide-react";
import { m as motion } from "framer-motion";
import type { ResourceItem } from "@/lib/dataFetcher";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { useMotionSafe } from "@/lib/motion";

export const SubjectSidebar = memo(function SubjectSidebar({
  filteredSubjectNames,
  subjectsMap,
  selectedSubject,
  onSelectSubject,
}: {
  filteredSubjectNames: string[];
  subjectsMap: Record<string, ResourceItem[]>;
  selectedSubject: string | null;
  onSelectSubject: (subjectName: string) => void;
}) {
  const { reduce, spring } = useMotionSafe();

  return (
    <>
    <label className="flex w-full items-center gap-3 text-sm font-medium lg:hidden">
      Subject
      <select
        className="min-h-11 min-w-0 flex-1 rounded-lg border border-border bg-card px-3 text-foreground"
        value={selectedSubject ?? ""}
        onChange={(event) => onSelectSubject(event.target.value)}
        disabled={filteredSubjectNames.length === 0}
      >
        {!selectedSubject && <option value="" disabled>Choose a subject</option>}
        {filteredSubjectNames.map((name) => (
          <option key={name} value={name}>{name} ({subjectsMap[name]?.length ?? 0})</option>
        ))}
      </select>
    </label>
    <Card
      padding="none"
      className="hidden lg:block lg:w-44 shrink-0 shadow-sm overflow-hidden lg:sticky lg:top-4 z-10"
    >
      <div className="px-4 py-3 border-b border-border bg-surface/50 flex items-center justify-between">
        <h3 className="font-semibold text-xs uppercase tracking-wider text-muted">
          Subjects
        </h3>
        <Badge>{filteredSubjectNames.length}</Badge>
      </div>
      <div className="flex flex-col max-h-[65vh] overflow-y-auto scrollbar-none p-2 gap-0.5 relative">
        {filteredSubjectNames.map((subjectName) => {
          const isActive = selectedSubject === subjectName;
          const subjectResources = subjectsMap[subjectName] ?? [];
          return (
            <button
              key={subjectName}
              type="button"
              aria-pressed={isActive}
              onClick={() => onSelectSubject(subjectName)}
              className={`group isolate flex items-center gap-2.5 px-3 py-2.5 text-left transition-colors text-sm rounded-lg relative ${
                isActive
                  ? "text-primary-foreground font-medium shadow-sm"
                  : "text-muted hover:text-foreground hover:bg-surface/60"
              }`}
            >
              {isActive && (
                <motion.div
                  layoutId={reduce ? undefined : "activeSubject"}
                  className="absolute inset-0 bg-primary rounded-lg -z-10"
                  transition={reduce ? { duration: 0 } : spring}
                />
              )}
              <Folder
                className={`w-4 h-4 flex-shrink-0 z-10 ${
                  isActive
                    ? "text-primary-foreground"
                    : "text-muted group-hover:text-foreground"
                }`}
              />
              <span className="flex-1 truncate text-[13px] z-10">
                {subjectName}
              </span>
              <Badge
                variant={isActive ? "active" : "default"}
                className={`z-10 text-[10px] ${
                  isActive
                    ? "bg-background/20 text-background border-transparent"
                    : ""
                }`}
              >
                {subjectResources.length}
              </Badge>
            </button>
          );
        })}
        {filteredSubjectNames.length === 0 && (
          <p className="px-4 py-8 text-sm text-muted text-center font-medium">
            No subjects match.
          </p>
        )}
      </div>
    </Card>
    </>
  );
});
