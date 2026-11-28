"use client";

import dynamic from "next/dynamic";
import { createPortal } from "react-dom";
import { AnimatePresence, m } from "framer-motion";
import type { AcademicYear, Branch, Semester } from "@/store/academicStore";
import { useMotionSafe } from "@/lib/motion";

const ScopeSelector = dynamic(
  () => import("@/components/academic/ScopeSelector").then((mod) => ({ default: mod.ScopeSelector })),
  {
    ssr: false,
    loading: () => <div className="h-24 w-full skeleton rounded-xl" aria-hidden />,
  },
);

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
}: {
  open: boolean;
  coords: ScopeCoords | null;
  panelRef: React.RefObject<HTMLDivElement | null>;
  isCollapsed: boolean;
  academicYear: AcademicYear;
  branch: Branch;
  semester: Semester;
  onUpdateUrl: (year: AcademicYear, branch: string, sem: number) => void;
}) {
  const motionSafe = useMotionSafe();

  return createPortal(
    <AnimatePresence>
      {open && coords && (
        <m.div
          ref={panelRef}
          initial={
            motionSafe.reduce
              ? false
              : {
                  opacity: 0,
                  scale: 0.96,
                  y: isCollapsed ? 0 : 4,
                  x: isCollapsed ? -6 : 0,
                }
          }
          animate={{ opacity: 1, scale: 1, y: 0, x: 0 }}
          exit={
            motionSafe.reduce
              ? undefined
              : {
                  opacity: 0,
                  scale: 0.96,
                  y: isCollapsed ? 0 : 4,
                  x: isCollapsed ? -6 : 0,
                }
          }
          transition={{
            duration: motionSafe.durations.fast,
            ease: motionSafe.ease,
          }}
          style={{
            position: "fixed",
            top: coords.top,
            left: coords.left,
            width: coords.width,
            zIndex: 120,
          }}
          className="bg-card/98 border border-border/85 rounded-2xl shadow-2xl p-3"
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
