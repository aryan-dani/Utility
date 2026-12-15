"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, ChevronLeft, Info, Printer, RotateCcw } from "lucide-react";
import { FadeIn } from "@/components/Animations";
import { CgpaRoadmapTab } from "@/components/gpa/CgpaRoadmapTab";
import { CoursePickerView } from "@/components/gpa/CoursePickerView";
import { GpaPrintReport } from "@/components/gpa/GpaPrintReport";
import { SemesterStrategyTab } from "@/components/gpa/SemesterStrategyTab";
import { Button } from "@/components/ui/Button";
import { PageShell } from "@/components/ui/LayoutPrimitives";
import { PageHeader } from "@/components/ui/PageHeader";
import { Segmented } from "@/components/ui/Segmented";
import {
  DEFAULT_SEMESTERS_DATA,
  getGradePoint,
  loadGpaRoadmapStorage,
  loadGpaStrategyStorage,
  resolveWorkspaceCourse,
  type SemesterEntry,
} from "@/lib/gpa/calculations";
import { useAcademicStore } from "@/store/academicStore";

const TAB_OPTIONS = [
  { value: "semester" as const, label: "Semester strategy" },
  { value: "roadmap" as const, label: "CGPA roadmap" },
];

export default function GPAClient() {
  const workspaceBranch = useAcademicStore((s) => s.branch);
  const workspaceSemester = useAcademicStore((s) => s.semester);

  const [courseKeyOverride, setCourseKeyOverride] = useState<string | null>(null);
  const [marks, setMarks] = useState<Record<string, number>>({});
  const [simSelections, setSimSelections] = useState<Record<string, number>>({});
  const [isCalculated, setIsCalculated] = useState(false);
  const [activeTab, setActiveTab] = useState<"semester" | "roadmap">("semester");
  const [showCoursePicker, setShowCoursePicker] = useState(false);
  const [storageCorrupt, setStorageCorrupt] = useState(false);

  const [semestersData, setSemestersData] = useState<Record<number, SemesterEntry>>(() => ({
    ...DEFAULT_SEMESTERS_DATA,
  }));
  const [targetCGPA, setTargetCGPA] = useState<number>(8.5);
  const [targetSemester, setTargetSemester] = useState<number>(8);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const strategy = loadGpaStrategyStorage();
      const roadmap = loadGpaRoadmapStorage();
      setCourseKeyOverride(strategy.courseKeyOverride);
      setMarks(strategy.marks);
      setSemestersData(roadmap.semestersData);
      setTargetCGPA(roadmap.targetCGPA);
      setTargetSemester(roadmap.targetSemester);
      setStorageCorrupt(strategy.corrupt || roadmap.corrupt);
      setHydrated(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const currentBranch = useMemo(
    () => resolveWorkspaceCourse(workspaceBranch, workspaceSemester, courseKeyOverride),
    [workspaceBranch, workspaceSemester, courseKeyOverride],
  );
  const calcSemester = currentBranch.semester;

  // Reset calculated simulation cleanly inside effect microtask when workspace scope changes
  const workspaceKey = `${workspaceBranch}:${workspaceSemester}:${courseKeyOverride ?? ""}`;
  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setIsCalculated(false);
      setSimSelections({});
    });
    return () => {
      cancelled = true;
    };
  }, [hydrated, workspaceKey]);

  const bestCaseGPA = useMemo(() => {
    let totalPoints = 0;
    for (const sub of currentBranch.completed) {
      totalPoints += getGradePoint(marks[sub.id] || 0) * sub.credits;
    }
    for (const sub of currentBranch.finals) {
      const maxPossible = (marks[sub.id] || 0) + 40;
      const bestGP = maxPossible < 40 ? 0 : getGradePoint(maxPossible);
      totalPoints += bestGP * sub.credits;
    }
    return currentBranch.totalCredits > 0
      ? parseFloat((totalPoints / currentBranch.totalCredits).toFixed(2))
      : 0;
  }, [currentBranch, marks]);

  const simulatedGPA = useMemo(() => {
    let totalPoints = 0;
    for (const sub of currentBranch.completed) {
      totalPoints += getGradePoint(marks[sub.id] || 0) * sub.credits;
    }
    for (const sub of currentBranch.finals) {
      totalPoints += (simSelections[sub.id] || 0) * sub.credits;
    }
    return currentBranch.totalCredits > 0
      ? parseFloat((totalPoints / currentBranch.totalCredits).toFixed(2))
      : 0;
  }, [currentBranch, marks, simSelections]);

  // Live merged view for calcSemester when simulation is calculated (eliminates render-time setState cascade)
  const effectiveSemestersData = useMemo(() => {
    if (!isCalculated) return semestersData;
    const cur = semestersData[calcSemester];
    if (
      cur &&
      cur.sgpa === simulatedGPA &&
      cur.credits === currentBranch.totalCredits &&
      cur.active &&
      cur.completed
    ) {
      return semestersData;
    }
    return {
      ...semestersData,
      [calcSemester]: {
        sgpa: simulatedGPA,
        credits: currentBranch.totalCredits,
        active: true,
        completed: true,
      },
    };
  }, [
    calcSemester,
    currentBranch.totalCredits,
    isCalculated,
    semestersData,
    simulatedGPA,
  ]);

  // Debounced LocalStorage persistence after hydration
  useEffect(() => {
    if (!hydrated || storageCorrupt) return;
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(
          "gpa_strategy_v1",
          JSON.stringify({ courseKeyOverride, marks }),
        );
      } catch {
        /* ignore */
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [hydrated, storageCorrupt, courseKeyOverride, marks]);

  useEffect(() => {
    if (!hydrated || storageCorrupt) return;
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(
          "gpa_roadmap_v1",
          JSON.stringify({
            semestersData: effectiveSemestersData,
            targetCGPA,
            targetSemester,
          }),
        );
      } catch {
        /* ignore */
      }
    }, 200);
    return () => clearTimeout(timer);
  }, [
    hydrated,
    storageCorrupt,
    effectiveSemestersData,
    targetCGPA,
    targetSemester,
  ]);

  const { currentCGPA, totalCompletedCredits, activeCompletedSemestersCount } = useMemo(() => {
    let totalPoints = 0;
    let totalCredits = 0;
    let completedCount = 0;

    for (const data of Object.values(effectiveSemestersData)) {
      if (data.active && data.completed) {
        totalPoints += data.sgpa * data.credits;
        totalCredits += data.credits;
        completedCount += 1;
      }
    }

    return {
      currentCGPA:
        totalCredits > 0 ? parseFloat((totalPoints / totalCredits).toFixed(2)) : 0,
      totalCompletedCredits: totalCredits,
      activeCompletedSemestersCount: completedCount,
    };
  }, [effectiveSemestersData]);

  const { requiredSGPA, remainingCredits, remainingSemestersCount, isPossible } =
    useMemo(() => {
      let completedPoints = 0;
      let completedCredits = 0;
      let plannedCredits = 0;
      let plannedCount = 0;

      for (const [semNumStr, data] of Object.entries(effectiveSemestersData)) {
        const semNum = parseInt(semNumStr, 10);
        if (semNum <= targetSemester && data.active) {
          if (data.completed) {
            completedPoints += data.sgpa * data.credits;
            completedCredits += data.credits;
          } else {
            plannedCredits += data.credits;
            plannedCount += 1;
          }
        }
      }

      const totalCreditsNeeded = completedCredits + plannedCredits;
      const pointsNeededFromPlanned = targetCGPA * totalCreditsNeeded - completedPoints;
      const reqSGPA =
        plannedCredits > 0
          ? parseFloat((pointsNeededFromPlanned / plannedCredits).toFixed(2))
          : 0;

      return {
        requiredSGPA: reqSGPA,
        remainingCredits: plannedCredits,
        remainingSemestersCount: plannedCount,
        isPossible: reqSGPA <= 10.0,
      };
    }, [effectiveSemestersData, targetCGPA, targetSemester]);

  const resetCorruptStorage = () => {
    try {
      localStorage.removeItem("gpa_strategy_v1");
      localStorage.removeItem("gpa_roadmap_v1");
    } catch {
      /* ignore */
    }
    setCourseKeyOverride(null);
    setMarks({});
    setSemestersData({ ...DEFAULT_SEMESTERS_DATA });
    setTargetCGPA(8.5);
    setTargetSemester(8);
    setIsCalculated(false);
    setSimSelections({});
    setStorageCorrupt(false);
  };

  const handleMarkChange = useCallback((id: string, value: string) => {
    const num = Math.min(100, Math.max(0, parseFloat(value) || 0));
    setMarks((prev) => ({ ...prev, [id]: num }));
  }, []);

  const calculateStrategy = useCallback(() => {
    const initialSim: Record<string, number> = {};
    for (const sub of currentBranch.finals) {
      const current = marks[sub.id] || 0;
      const maxPossible = current + 40;
      initialSim[sub.id] = maxPossible < 40 ? 0 : getGradePoint(maxPossible);
    }
    setSimSelections(initialSim);
    setIsCalculated(true);
    setTimeout(() => {
      document.getElementById("strategy-results")?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    }, 100);
  }, [currentBranch.finals, marks]);

  const handleSelectSimGp = useCallback((subjectId: string, gp: number) => {
    setSimSelections((prev) => ({ ...prev, [subjectId]: gp }));
  }, []);

  const handleSemesterActiveToggle = useCallback((semNum: number) => {
    setSemestersData((prev) => ({
      ...prev,
      [semNum]: { ...prev[semNum], active: !prev[semNum].active },
    }));
  }, []);

  const handleSemesterCompletedToggle = useCallback(
    (semNum: number, completed: boolean) => {
      setSemestersData((prev) => ({
        ...prev,
        [semNum]: { ...prev[semNum], completed },
      }));
    },
    [],
  );

  const handleSemesterCreditsChange = useCallback((semNum: number, value: string) => {
    const credits = parseInt(value, 10) || 0;
    setSemestersData((prev) => ({
      ...prev,
      [semNum]: { ...prev[semNum], credits },
    }));
  }, []);

  const handleSemesterSgpaChange = useCallback((semNum: number, value: string) => {
    const val = parseFloat(value) || 0;
    const sgpa = Math.min(10, Math.max(0, val));
    setSemestersData((prev) => ({
      ...prev,
      [semNum]: { ...prev[semNum], sgpa },
    }));
  }, []);

  if (showCoursePicker) {
    return (
      <CoursePickerView
        workspaceBranch={workspaceBranch}
        workspaceSemester={workspaceSemester}
        onSelectDefault={() => {
          setCourseKeyOverride(null);
          setShowCoursePicker(false);
        }}
        onSelectCourse={(key) => {
          setCourseKeyOverride(key);
          setShowCoursePicker(false);
          setIsCalculated(false);
        }}
      />
    );
  }

  return (
    <PageShell>
      <style
        dangerouslySetInnerHTML={{
          __html: `
        @media print {
          body { background: white !important; color: black !important; }
          .page-break-before { page-break-before: always; }
        }
      `,
        }}
      />

      <div className="print:hidden">
        {storageCorrupt && (
          <div
            role="alert"
            className="mb-5 rounded-xl border border-border bg-surface p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-4 h-4 text-muted shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-foreground">
                  Saved GPA data could not be read
                </p>
                <p className="text-xs text-muted mt-0.5">
                  Local storage may be corrupt. Reset to start fresh. Unsaved values on
                  this page will be cleared.
                </p>
              </div>
            </div>
            <Button
              type="button"
              size="sm"
              onClick={resetCorruptStorage}
              className="shrink-0"
            >
              Reset saved data
            </Button>
          </div>
        )}

        <FadeIn>
          <div className="mb-6 space-y-3">
            <button
              type="button"
              onClick={() => {
                setShowCoursePicker(true);
                setIsCalculated(false);
              }}
              className="group inline-flex min-h-11 sm:min-h-0 items-center gap-1.5 text-xs text-muted hover:text-foreground transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5 group-hover:-translate-x-0.5 transition-transform" />
              Change course table
            </button>
            <PageHeader
              title={currentBranch.name}
              description={
                <span className="inline-flex items-start gap-2">
                  <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>
                    Sem {calcSemester} from workspace ({workspaceBranch}). Credits follow
                    the official syllabus where available.
                  </span>
                </span>
              }
              actions={
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="min-h-11 sm:min-h-8"
                    onClick={() => {
                      setMarks({});
                      setIsCalculated(false);
                    }}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset marks
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="min-h-11 sm:min-h-8"
                    onClick={() => window.print()}
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Print report
                  </Button>
                </div>
              }
            />
          </div>

          <div className="mb-6">
            <Segmented
              value={activeTab}
              onChange={setActiveTab}
              size="sm"
              className="w-full sm:w-auto"
              aria-label="GPA calculator mode"
              options={TAB_OPTIONS}
            />
          </div>

          {activeTab === "semester" && (
            <SemesterStrategyTab
              currentBranch={currentBranch}
              calcSemester={calcSemester}
              marks={marks}
              simSelections={simSelections}
              isCalculated={isCalculated}
              bestCaseGPA={bestCaseGPA}
              simulatedGPA={simulatedGPA}
              onMarkChange={handleMarkChange}
              onCalculateStrategy={calculateStrategy}
              onSelectSimGp={handleSelectSimGp}
            />
          )}

          {activeTab === "roadmap" && (
            <CgpaRoadmapTab
              semestersData={effectiveSemestersData}
              targetCGPA={targetCGPA}
              targetSemester={targetSemester}
              currentCGPA={currentCGPA}
              totalCompletedCredits={totalCompletedCredits}
              activeCompletedSemestersCount={activeCompletedSemestersCount}
              requiredSGPA={requiredSGPA}
              remainingCredits={remainingCredits}
              remainingSemestersCount={remainingSemestersCount}
              isPossible={isPossible}
              calcSemester={calcSemester}
              isCalculated={isCalculated}
              onTargetCGPAChange={setTargetCGPA}
              onTargetSemesterChange={setTargetSemester}
              onToggleActive={handleSemesterActiveToggle}
              onToggleCompleted={handleSemesterCompletedToggle}
              onCreditsChange={handleSemesterCreditsChange}
              onSgpaChange={handleSemesterSgpaChange}
            />
          )}
        </FadeIn>
      </div>

      <GpaPrintReport
        currentBranch={currentBranch}
        calcSemester={calcSemester}
        marks={marks}
        simSelections={simSelections}
        bestCaseGPA={bestCaseGPA}
        simulatedGPA={simulatedGPA}
        semestersData={effectiveSemestersData}
        currentCGPA={currentCGPA}
        targetCGPA={targetCGPA}
        targetSemester={targetSemester}
        requiredSGPA={requiredSGPA}
        remainingCredits={remainingCredits}
        isPossible={isPossible}
      />
    </PageShell>
  );
}
