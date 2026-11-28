"use client";

import { memo, useMemo } from "react";
import { AlertTriangle, CheckCircle2, Target, Zap } from "lucide-react";
import { Segmented } from "@/components/ui/Segmented";
import { Select } from "@/components/ui/Select";
import type { SemesterEntry } from "@/lib/gpa/calculations";

const ACTIVE_OPTIONS = [
  { value: "inactive", label: "Inactive" },
  { value: "active", label: "Active" },
] as const;

const COMPLETION_OPTIONS = [
  { value: "completed", label: "Completed" },
  { value: "planned", label: "Planned" },
] as const;

interface CgpaRoadmapTabProps {
  semestersData: Record<number, SemesterEntry>;
  targetCGPA: number;
  targetSemester: number;
  currentCGPA: number;
  totalCompletedCredits: number;
  activeCompletedSemestersCount: number;
  requiredSGPA: number;
  remainingCredits: number;
  remainingSemestersCount: number;
  isPossible: boolean;
  calcSemester: number;
  isCalculated: boolean;
  onTargetCGPAChange: (value: number) => void;
  onTargetSemesterChange: (sem: number) => void;
  onToggleActive: (semNum: number) => void;
  onToggleCompleted: (semNum: number, completed: boolean) => void;
  onCreditsChange: (semNum: number, value: string) => void;
  onSgpaChange: (semNum: number, value: string) => void;
}

export const CgpaRoadmapTab = memo(function CgpaRoadmapTab({
  semestersData,
  targetCGPA,
  targetSemester,
  currentCGPA,
  totalCompletedCredits,
  activeCompletedSemestersCount,
  requiredSGPA,
  remainingCredits,
  remainingSemestersCount,
  isPossible,
  calcSemester,
  isCalculated,
  onTargetCGPAChange,
  onTargetSemesterChange,
  onToggleActive,
  onToggleCompleted,
  onCreditsChange,
  onSgpaChange,
}: CgpaRoadmapTabProps) {
  const targetSemesterOptions = useMemo(
    () =>
      [1, 2, 3, 4, 5, 6, 7, 8].map((num) => ({
        value: num,
        label: `Semester ${num}`,
      })),
    [],
  );

  const progressRatio =
    currentCGPA > 0 && targetCGPA > 0 ? Math.min(1, currentCGPA / targetCGPA) : 0;

  return (
    <div className="space-y-8 pb-20">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-px bg-border/60 rounded-xl overflow-hidden border border-border/70 shadow-sm">
        <div className="bg-card p-6 flex flex-col justify-between relative overflow-hidden">
          <div>
            <span className="text-[10px] font-black uppercase tracking-widest text-muted block mb-1">
              Current CGPA
            </span>
            <div className="text-5xl font-black text-foreground tracking-tighter tabular-nums">
              {currentCGPA.toFixed(2)}
            </div>
          </div>
          <p className="text-muted text-[11px] mt-4 font-semibold tabular-nums">
            Calculated from {activeCompletedSemestersCount} completed semester(s) (
            {totalCompletedCredits} Cr)
          </p>
        </div>

        <div className="bg-card p-6 flex flex-col justify-between">
          <div>
            <span className="text-[10px] font-black uppercase tracking-widest text-muted block mb-1">
              Target CGPA Goal
            </span>
            <div className="text-2xl font-black text-foreground tracking-tight flex items-baseline gap-2 tabular-nums">
              {targetCGPA.toFixed(2)}
              <span className="text-xs font-bold text-muted">
                by Semester {targetSemester}
              </span>
            </div>
            <input
              type="range"
              min={5}
              max={10}
              step={0.1}
              value={targetCGPA}
              aria-label="Target CGPA"
              onChange={(event) => onTargetCGPAChange(Number(event.target.value))}
              className="mt-3 w-full"
            />
          </div>

          <div className="mt-4 space-y-1">
            <div className="flex justify-between text-[10px] font-black uppercase tracking-widest text-muted">
              <span>Progress</span>
              <span className="tabular-nums">{Math.round(progressRatio * 100)}%</span>
            </div>
            <div className="w-full bg-surface border border-border h-4 overflow-hidden rounded-full p-0.5">
              <div
                className="bg-foreground h-full w-full origin-left transition-transform duration-500 rounded-full"
                style={{ transform: `scaleX(${progressRatio})` }}
              />
            </div>
          </div>
        </div>

        <div
          className={`bg-card p-6 flex flex-col justify-between relative overflow-hidden transition-colors ${
            !isPossible
              ? "bg-foreground/5"
              : remainingCredits > 0 && requiredSGPA > 9.0
                ? "bg-surface"
                : ""
          }`}
        >
          <div>
            <span className="text-[10px] font-black uppercase tracking-widest text-muted block mb-1">
              Required Avg SGPA
            </span>
            <div className="text-4xl font-black text-foreground tracking-tighter flex items-center gap-2 tabular-nums">
              {!isPossible ? (
                <span className="text-foreground flex items-center gap-2 text-3xl font-black uppercase">
                  <AlertTriangle className="w-7 h-7 text-foreground" />
                  Impossible
                </span>
              ) : remainingCredits > 0 ? (
                <span>{requiredSGPA <= 0 ? "0.00" : requiredSGPA.toFixed(2)}</span>
              ) : (
                <span className="text-foreground flex items-center gap-2 text-3xl font-black uppercase">
                  <CheckCircle2 className="w-7 h-7 text-foreground" />
                  Achieved
                </span>
              )}
            </div>
          </div>
          <p className="text-muted text-[11px] mt-4 font-semibold">
            {!isPossible
              ? "Required SGPA exceeds maximum limit of 10.0"
              : remainingCredits > 0
                ? `Needed across next ${remainingSemestersCount} semester(s) (${remainingCredits} Cr remaining)`
                : "Target CGPA achieved or exceeded based on current configuration!"}
          </p>
        </div>
      </div>

      <div className="bg-card border border-border rounded-2xl shadow-sm overflow-hidden">
        <div className="p-6 border-b border-border flex items-center gap-3">
          <Target className="w-5 h-5 text-foreground" />
          <h2 className="text-sm font-black uppercase tracking-widest text-foreground">
            CGPA Goal Tracker settings
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-px bg-border/60">
          <div className="p-6 space-y-2 bg-card">
            <label className="text-[10px] font-black uppercase tracking-widest text-muted block pl-1">
              Target CGPA Goal
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              max="10"
              value={targetCGPA}
              onChange={(e) => {
                const val = parseFloat(e.target.value) || 0;
                onTargetCGPAChange(val > 10 ? 10 : val < 0 ? 0 : val);
              }}
              className="w-full bg-surface border border-border rounded-xl px-4 py-3 text-sm font-bold text-foreground outline-none focus:border-foreground/50 transition-colors"
            />
          </div>

          <div className="p-6 space-y-2 bg-card">
            <label className="text-[10px] font-black uppercase tracking-widest text-muted block pl-1">
              Target Semester Horizon
            </label>
            <Select<number>
              value={targetSemester}
              options={targetSemesterOptions}
              onChange={onTargetSemesterChange}
              size="lg"
            />
          </div>
        </div>
      </div>

      <div className="space-y-4">
        <h2 className="text-sm font-black uppercase tracking-widest text-foreground pl-1">
          Semester Scoreboards (1 - 8)
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-px bg-border/60 rounded-xl overflow-hidden border border-border/70 shadow-sm">
          {[1, 2, 3, 4, 5, 6, 7, 8].map((semNum) => {
            const sem = semestersData[semNum] || {
              sgpa: 0,
              credits: 20,
              active: false,
              completed: false,
            };
            const isSyncedSem = semNum === calcSemester && isCalculated;

            return (
              <div
                key={semNum}
                className={`bg-card p-5 transition-opacity duration-200 relative overflow-hidden flex flex-col justify-between content-visibility-auto ${
                  sem.active ? "relative z-10 shadow-sm" : "opacity-65 hover:opacity-100"
                }`}
              >
                <div>
                  <div className="flex justify-between items-center mb-4">
                    <h3 className="font-black text-sm uppercase text-foreground">
                      Semester {semNum}
                    </h3>
                    <Segmented
                      size="sm"
                      value={sem.active ? "active" : "inactive"}
                      onChange={(v) => {
                        if (v === "active" && !sem.active) onToggleActive(semNum);
                        if (v === "inactive" && sem.active) onToggleActive(semNum);
                      }}
                      options={[...ACTIVE_OPTIONS]}
                      aria-label={`Semester ${semNum} active state`}
                    />
                  </div>

                  {sem.active ? (
                    <div className="space-y-4">
                      <Segmented
                        size="sm"
                        value={sem.completed ? "completed" : "planned"}
                        disabled={isSyncedSem}
                        onChange={(v) => onToggleCompleted(semNum, v === "completed")}
                        options={[...COMPLETION_OPTIONS]}
                        aria-label={`Semester ${semNum} completion status`}
                        className="w-full"
                      />

                      <div className="space-y-1">
                        <label className="text-xs font-black uppercase tracking-widest text-muted block pl-0.5">
                          Credits
                        </label>
                        <input
                          type="number"
                          value={sem.credits || ""}
                          disabled={isSyncedSem}
                          onChange={(e) => onCreditsChange(semNum, e.target.value)}
                          className={`w-full bg-surface border border-border rounded-xl px-3 py-2 text-xs font-bold text-foreground outline-none focus:border-foreground/50 transition-colors ${
                            isSyncedSem ? "opacity-70 cursor-not-allowed" : ""
                          }`}
                        />
                      </div>

                      {sem.completed ? (
                        <div className="space-y-1">
                          <label className="text-xs font-black uppercase tracking-widest text-muted block pl-0.5">
                            SGPA
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            max="10"
                            value={sem.sgpa || ""}
                            disabled={isSyncedSem}
                            onChange={(e) => onSgpaChange(semNum, e.target.value)}
                            className={`w-full bg-surface border border-border rounded-xl px-3 py-2 text-xs font-bold text-foreground outline-none focus:border-foreground/50 transition-colors ${
                              isSyncedSem ? "opacity-70 cursor-not-allowed font-black" : ""
                            }`}
                          />
                        </div>
                      ) : (
                        <div className="bg-surface/30 border border-border/50 rounded-xl px-3 py-2 text-center mt-2">
                          <span className="text-[8px] font-black uppercase tracking-widest text-muted block mb-0.5">
                            Required SGPA
                          </span>
                          <span className="text-sm font-black text-foreground tabular-nums">
                            {semNum <= targetSemester
                              ? !isPossible
                                ? "Impossible"
                                : requiredSGPA <= 0
                                  ? "0.00"
                                  : requiredSGPA.toFixed(2)
                              : "N/A"}
                          </span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="flex-1 flex items-center justify-center py-8 text-center text-[10px] font-bold text-muted uppercase tracking-wider">
                      Not tracked
                    </div>
                  )}
                </div>

                {isSyncedSem && (
                  <div className="mt-4 pt-2 border-t border-border/50 text-xs font-black text-foreground flex items-center gap-1 uppercase tracking-wider justify-center">
                    <Zap className="w-2.5 h-2.5 fill-current text-foreground" />
                    Synced from semester strategy
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
});
