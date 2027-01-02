"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, m } from "framer-motion";
import type { AcademicYear, Branch, Semester } from "@/store/academicStore";
import { useMotionSafe } from "@/lib/motion";
import { preloadWhenIdle } from "@/lib/preloadable";
import { ScopeSelector } from "@/components/shell/lazyOverlays";

export type ScopeCoords = { top: number; left: number; width: number };

export function WorkspaceScopePopover({
  open,
  coords,
  panelRef,
  isCollapsed,
  academicYear,
  branch,
  semester,
  onUpdateUrl,
  onClose,
}: {
  open: boolean;
  coords: ScopeCoords | null;
  panelRef: React.RefObject<HTMLDivElement | null>;
  isCollapsed: boolean;
  academicYear: AcademicYear;
  branch: Branch;
  semester: Semester;
  onUpdateUrl: (year: AcademicYear, branch: string, sem: number) => void;
  onClose: () => void;
}) {
  const motionSafe = useMotionSafe();

  useEffect(() => preloadWhenIdle(ScopeSelector), []);

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement;
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      onClose();
      if (opener instanceof HTMLElement) opener.focus({ preventScroll: true });
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return createPortal(
    <AnimatePresence>
      {open && coords && (
        <m.div
          ref={panelRef}
          {...(isCollapsed ? motionSafe.tooltip : motionSafe.menu)}
          style={{
            position: "fixed",
            top: coords.top,
            left: coords.left,
            width: coords.width,
            originX: isCollapsed ? 0 : 0.5,
            originY: 0,
            zIndex: 120,
          }}
          className="glass-panel glass-popover border rounded-2xl p-3"
        >
          <div className="flex items-center justify-between mb-2.5">
            <p className="text-[10px] font-bold tracking-[0.16em] uppercase text-muted/70">
              Workspace Scope
            </p>
            <span className="text-2xs font-semibold text-muted tabular-nums px-1.5 py-0.5 rounded-md bg-surface border border-border/60">
              {branch} · Sem {semester}
            </span>
          </div>
          <ScopeSelector
            academicYear={academicYear}
            branch={branch}
            semester={semester}
            variant="sidebar"
            onAcademicYearChange={(val) => onUpdateUrl(val, branch, semester)}
            onBranchChange={(val) => onUpdateUrl(academicYear, val, semester)}
            onSemesterChange={(val) => onUpdateUrl(academicYear, branch, val)}
          />
        </m.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
