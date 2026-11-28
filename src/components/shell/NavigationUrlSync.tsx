"use client";

import { useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { useAcademicStore } from "@/store/academicStore";
import { readStoredWorkspace, resolveWorkspace, writeStoredWorkspace } from "@/lib/workspace";
import { readStudyScope } from "@/lib/studyScope";

/** Syncs URL workspace params into the store. Isolated so Navigation chrome never suspends. */
export function NavigationUrlSync() {
  const searchParams = useSearchParams();
  const setWorkspace = useAcademicStore((s) => s.setWorkspace);
  const setStudyFocus = useAcademicStore((s) => s.setStudyFocus);
  const didHydrateWorkspace = useRef(false);
  const didHydrateScope = useRef(false);

  const urlYear = searchParams.get("year");
  const urlBranch = searchParams.get("branch");
  const urlSemester = searchParams.get("semester");

  useEffect(() => {
    const live = new URLSearchParams(window.location.search);
    const year = live.get("year") ?? urlYear;
    const branch = live.get("branch") ?? urlBranch;
    const semester = live.get("semester") ?? urlSemester;
    const hasUrl = !!(year || branch || semester);
    const stored = !didHydrateWorkspace.current ? readStoredWorkspace() : null;
    didHydrateWorkspace.current = true;
    if (!didHydrateScope.current) {
      didHydrateScope.current = true;
      const urlSubject = live.get("subject");
      const urlUnit = live.get("unit");
      if (urlSubject) setStudyFocus(urlSubject, urlUnit || "");
      else {
        const scope = readStudyScope();
        if (scope.subject) setStudyFocus(scope.subject, scope.unit);
      }
    }

    if (!hasUrl && !stored) return;

    const resolved = resolveWorkspace(
      { year, branch, semester },
      hasUrl
        ? null
        : {
            academicYear: stored?.academicYear,
            branch: stored?.branch,
            semester: stored?.semester,
            scopeVersion: stored?.scopeVersion,
          },
    );
    setWorkspace(resolved.academicYear, resolved.branch, resolved.semester);
    if (!hasUrl) {
      writeStoredWorkspace(
        resolved.academicYear,
        resolved.branch,
        resolved.semester,
      );
    }
  }, [urlYear, urlBranch, urlSemester, setWorkspace, setStudyFocus]);

  return null;
}
