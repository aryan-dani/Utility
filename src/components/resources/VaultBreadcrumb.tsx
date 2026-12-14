"use client";

import AppLink from "@/components/ui/AppLink";
import { ChevronRight } from "lucide-react";

export function VaultBreadcrumb({
  academicYear,
  branch,
  semester,
  selectedSubject,
  breadcrumbFilterLabel,
  breadcrumbFolderLabel,
  onClearSubjectScope,
  onClearFolder,
}: {
  academicYear: string;
  branch: string;
  semester: number;
  selectedSubject: string | null;
  breadcrumbFilterLabel: string | null;
  breadcrumbFolderLabel: string | null;
  onClearSubjectScope: () => void;
  onClearFolder: () => void;
}) {
  return (
    <nav
      aria-label="Resource location"
      className={`${breadcrumbFilterLabel || breadcrumbFolderLabel ? "flex" : "hidden lg:flex"} flex-wrap items-center gap-1 text-xs text-muted mb-4`}
    >
      <span className="font-medium text-foreground/80">
        {branch} · Sem {semester}
      </span>
      {selectedSubject && (
        <>
          <ChevronRight className="w-3 h-3 flex-shrink-0" />
          <button
            type="button"
            onClick={onClearSubjectScope}
            className="font-medium hover:text-foreground transition-colors truncate max-w-[10rem]"
          >
            {selectedSubject}
          </button>
        </>
      )}
      {breadcrumbFilterLabel && (
        <>
          <ChevronRight className="w-3 h-3 flex-shrink-0" />
          <button
            type="button"
            onClick={onClearFolder}
            className="font-medium hover:text-foreground transition-colors"
          >
            {breadcrumbFilterLabel}
          </button>
        </>
      )}
      {breadcrumbFolderLabel && (
        <>
          <ChevronRight className="w-3 h-3 flex-shrink-0" />
          <span className="font-semibold text-foreground truncate max-w-[12rem]">
            {breadcrumbFolderLabel}
          </span>
        </>
      )}
      <span className="hidden sm:inline mx-2 text-border">|</span>
      <AppLink
        href={`/syllabus?year=${encodeURIComponent(academicYear)}&branch=${branch}&semester=${semester}`}
        className="hidden sm:inline hover:text-foreground transition-colors"
      >
        Syllabus
      </AppLink>
      <span className="hidden sm:inline text-border">·</span>
      <AppLink
        href={`/ask?year=${encodeURIComponent(academicYear)}&branch=${branch}&semester=${semester}`}
        className="hidden sm:inline hover:text-foreground transition-colors"
      >
        Ask AI
      </AppLink>
    </nav>
  );
}
