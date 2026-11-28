"use client";

import { memo } from "react";
import {
  ChevronLeft,
  History,
  Info,
  Search,
  Target,
  TrendingUp,
  Zap,
} from "lucide-react";
import AppLink from "@/components/ui/AppLink";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Field, SectionHeader } from "@/components/ui/LayoutPrimitives";
import { getGradePoint, getThreshold, type BranchData } from "@/lib/gpa/calculations";

const GP_SCALE = [10, 9, 8, 7, 6, 5, 0] as const;
const BRACKET_GPS = [10, 9, 8, 7, 6] as const;

interface SemesterStrategyTabProps {
  currentBranch: BranchData;
  calcSemester: number;
  marks: Record<string, number>;
  simSelections: Record<string, number>;
  isCalculated: boolean;
  bestCaseGPA: number;
  simulatedGPA: number;
  onMarkChange: (subjectId: string, value: string) => void;
  onCalculateStrategy: () => void;
  onSelectSimGp: (subjectId: string, gp: number) => void;
}

export const SemesterStrategyTab = memo(function SemesterStrategyTab({
  currentBranch,
  calcSemester,
  marks,
  simSelections,
  isCalculated,
  bestCaseGPA,
  simulatedGPA,
  onMarkChange,
  onCalculateStrategy,
  onSelectSimGp,
}: SemesterStrategyTabProps) {
  return (
    <div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 lg:gap-5 mb-8 items-start">
        <Card padding="none" className="overflow-hidden">
          <div className="px-4 py-3 border-b border-border bg-surface/40 flex items-center gap-2">
            <History className="w-4 h-4 text-muted" />
            <SectionHeader title="Completed subjects" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-px bg-border/60">
            {currentBranch.completed.map((sub) => (
              <div key={sub.id} className="bg-card p-3 sm:p-3.5">
                <Field
                  label={
                    <>
                      {sub.name}{" "}
                      <span className="text-muted font-normal">({sub.credits} cr)</span>
                    </>
                  }
                  htmlFor={sub.id}
                >
                  <Input
                    id={sub.id}
                    type="number"
                    max={100}
                    inputSize="sm"
                    placeholder="Marks / 100"
                    value={marks[sub.id] || ""}
                    onChange={(e) => onMarkChange(sub.id, e.target.value)}
                  />
                </Field>
              </div>
            ))}
          </div>
        </Card>

        <Card padding="none" className="overflow-hidden">
          <div className="px-4 py-3 border-b border-border bg-surface/40 flex items-center gap-2">
            <Target className="w-4 h-4 text-muted" />
            <SectionHeader title="Finals preparation" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-px bg-border/60">
            {currentBranch.finals.map((sub) => (
              <div key={sub.id} className="bg-card p-3 sm:p-3.5">
                <Field
                  label={
                    <>
                      {sub.name}{" "}
                      <span className="text-muted font-normal">({sub.credits} cr)</span>
                    </>
                  }
                  htmlFor={sub.id}
                >
                  <Input
                    id={sub.id}
                    type="number"
                    max={60}
                    inputSize="sm"
                    placeholder="Internals / 60"
                    value={marks[sub.id] || ""}
                    onChange={(e) => onMarkChange(sub.id, e.target.value)}
                  />
                </Field>
              </div>
            ))}
          </div>
          <div className="p-3 border-t border-border bg-surface/30">
            <Button type="button" className="w-full" onClick={onCalculateStrategy}>
              <TrendingUp className="w-4 h-4" />
              Calculate strategy
            </Button>
          </div>
        </Card>
      </div>

      {isCalculated && (
        <div id="strategy-results" className="space-y-12 pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-1 bg-foreground text-background p-4 sm:p-8 rounded-2xl flex flex-col items-center justify-center text-center shadow-card relative overflow-hidden">
              <p className="text-background/60 text-[10px] font-black uppercase tracking-widest mb-2">
                Absolute Best-Case GPA
              </p>
              <div className="text-8xl font-black tracking-tighter mb-4 tabular-nums">
                {bestCaseGPA.toFixed(2)}
              </div>
              <p className="text-background/40 text-[10px] uppercase font-bold tracking-wider leading-relaxed px-4">
                Assuming 40/40 in all final exams
              </p>
            </div>

            <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-px bg-border/60 rounded-xl overflow-hidden border border-border/70 shadow-sm">
              {currentBranch.finals.map((sub) => {
                const current = marks[sub.id] || 0;
                const maxPossible = current + 40;
                const bestGP = maxPossible < 40 ? 0 : getGradePoint(maxPossible);
                const requiredForBest = Math.max(16, getThreshold(bestGP) - current);

                return (
                  <div key={sub.id} className="bg-card p-5 flex flex-col justify-between">
                    <div className="flex justify-between items-start mb-4">
                      <h3 className="font-black text-sm uppercase text-foreground">
                        {sub.name}
                      </h3>
                      <div className="bg-surface px-2 py-1 rounded-md text-[10px] font-black text-muted border border-border">
                        {sub.credits} Cr
                      </div>
                    </div>
                    <div className="space-y-1">
                      <p className="text-[10px] font-bold text-muted uppercase tracking-wider">
                        Target Pointer
                      </p>
                      <div className="text-2xl font-black text-foreground flex items-baseline gap-2 tabular-nums">
                        {bestGP}{" "}
                        <span className="text-xs font-bold text-muted tracking-normal">
                          Need min {requiredForBest} marks
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-card border border-border p-4 sm:p-8 rounded-2xl shadow-sm border-dashed">
            <div className="flex flex-col md:flex-row items-center justify-between mb-10 gap-6">
              <div>
                <h2 className="text-2xl font-black text-foreground flex items-center gap-3">
                  <Zap className="w-6 h-6 text-foreground" />
                  Projected Simulator
                </h2>
                <p className="text-muted text-sm mt-1 uppercase tracking-widest font-bold">
                  Select realistic targets to see your projected GPA
                </p>
              </div>
              <div className="bg-surface border border-border px-4 sm:px-10 py-6 text-center min-w-0 sm:min-w-[200px] rounded-xl shadow-xs">
                <p className="text-[10px] font-black uppercase tracking-widest text-muted mb-1">
                  Projected GPA
                </p>
                <div className="text-5xl font-black text-foreground tracking-tighter tabular-nums">
                  {simulatedGPA.toFixed(2)}
                </div>
              </div>
            </div>

            <div className="space-y-8">
              {currentBranch.finals.map((sub) => {
                const current = marks[sub.id] || 0;
                const maxPossible = current + 40;
                const bestGP = maxPossible < 40 ? 0 : getGradePoint(maxPossible);

                return (
                  <div key={sub.id} className="space-y-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="text-sm font-black uppercase text-foreground min-w-0 truncate sm:min-w-[120px] sm:overflow-visible sm:whitespace-normal">
                        {sub.name}
                      </span>
                      <div className="h-px flex-1 bg-border/50 hidden sm:block" />
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-7 gap-px bg-border/60 rounded-xl overflow-hidden border border-border/70 max-w-xl">
                      {GP_SCALE.map((gp) => {
                        const isDisabled = gp > bestGP;
                        const isActive = simSelections[sub.id] === gp;

                        return (
                          <button
                            key={gp}
                            type="button"
                            disabled={isDisabled}
                            onClick={() => onSelectSimGp(sub.id, gp)}
                            className={`py-3 min-h-11 text-center text-xs font-bold transition-colors ${
                              isDisabled ? "bg-card opacity-20 cursor-not-allowed" : ""
                            } ${
                              isActive
                                ? "bg-foreground text-background font-black"
                                : "bg-surface text-muted hover:text-foreground hover:bg-surface-hover"
                            }`}
                          >
                            {gp} GP
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <details className="group bg-surface/30 border border-border rounded-2xl overflow-hidden">
            <summary className="px-4 sm:px-8 py-6 cursor-pointer flex items-center justify-between hover:bg-surface/50 active:bg-surface/60 transition-colors">
              <div className="flex items-center gap-3">
                <Search className="w-5 h-5 text-muted" />
                <span className="font-black text-sm uppercase tracking-widest text-foreground">
                  Advanced Bracket Breakdown
                </span>
              </div>
              <ChevronLeft className="w-5 h-5 text-muted group-open:-rotate-90 transition-transform" />
            </summary>
            <div className="p-4 sm:p-8 pt-0 grid grid-cols-1 md:grid-cols-2 gap-px bg-border/60 rounded-xl overflow-hidden border border-border/70 shadow-sm bg-card">
              {currentBranch.finals.map((sub) => {
                const currentMarks = marks[sub.id] || 0;
                const rawPassReq = 40 - currentMarks;
                const actualPassReq = Math.max(16, rawPassReq);

                return (
                  <div key={sub.id} className="bg-card p-6 space-y-4">
                    <h3 className="font-black text-sm uppercase text-foreground border-b border-border pb-3">
                      {sub.name}
                    </h3>

                    <div className="space-y-3">
                      {actualPassReq > 40 ? (
                        <div className="text-foreground font-bold text-xs uppercase italic flex items-center gap-2">
                          <Info className="w-3 h-3" />
                          Passing mathematically impossible
                        </div>
                      ) : (
                        <div className="text-xs font-bold text-foreground bg-foreground/5 border border-foreground/15 px-3 py-2 rounded-lg inline-block">
                          TO PASS (5 GP): Need{" "}
                          <span className="underline decoration-2 underline-offset-4">
                            {actualPassReq} marks
                          </span>
                          {rawPassReq < 16 && (
                            <span className="text-[10px] ml-2 opacity-60">(Min Rule)</span>
                          )}
                        </div>
                      )}

                      <div className="space-y-2.5">
                        {BRACKET_GPS.map((gp) => {
                          const threshold = getThreshold(gp);
                          const required = threshold - currentMarks;
                          const isPossible = currentMarks + 40 >= threshold;

                          return (
                            <div
                              key={gp}
                              className={`flex items-center justify-between text-[11px] ${
                                !isPossible ? "opacity-20 line-through" : ""
                              }`}
                            >
                              <span className="font-bold text-muted uppercase tracking-wider">
                                {gp} Pointer ({threshold}+ total)
                              </span>
                              <span className="font-black text-foreground tabular-nums">
                                {isPossible
                                  ? required < 16
                                    ? "16 min"
                                    : `${required} marks`
                                  : "N/A"}
                              </span>
                            </div>
                          );
                        })}
                      </div>

                      <AppLink
                        href={`/ask?tab=chat&prompt=${encodeURIComponent(
                          `I want to achieve a high grade in my Semester ${calcSemester} course: "${sub.name}". Based on my current class resources, can you explain the most critical units, concepts, and formulas I should focus on to score 90+? Please break down a study schedule and list some potential exam questions.`,
                        )}`}
                        className="w-full mt-4 flex items-center justify-center gap-1.5 py-2 bg-foreground text-background hover:opacity-90 rounded-xl text-[10px] font-bold uppercase tracking-wider transition-opacity text-center"
                      >
                        <Target className="w-3.5 h-3.5" />
                        Generate AI Study Guide
                      </AppLink>
                    </div>
                  </div>
                );
              })}
            </div>
          </details>
        </div>
      )}
    </div>
  );
});
