"use client";

import { memo } from "react";
import {
  getGradePoint,
  getThreshold,
  type BranchData,
  type SemesterEntry,
} from "@/lib/gpa/calculations";

interface GpaPrintReportProps {
  currentBranch: BranchData;
  calcSemester: number;
  marks: Record<string, number>;
  simSelections: Record<string, number>;
  bestCaseGPA: number;
  simulatedGPA: number;
  semestersData: Record<number, SemesterEntry>;
  currentCGPA: number;
  targetCGPA: number;
  targetSemester: number;
  requiredSGPA: number;
  remainingCredits: number;
  isPossible: boolean;
}

export const GpaPrintReport = memo(function GpaPrintReport({
  currentBranch,
  calcSemester,
  marks,
  simSelections,
  bestCaseGPA,
  simulatedGPA,
  semestersData,
  currentCGPA,
  targetCGPA,
  targetSemester,
  requiredSGPA,
  remainingCredits,
  isPossible,
}: GpaPrintReportProps) {
  return (
    <div className="hidden print:block gpa-print-island p-8 min-h-screen">
      <div className="text-center border-b-2 border-black pb-4 mb-6">
        <h1 className="text-3xl font-extrabold tracking-tight">
          Academic Performance & Strategy Report
        </h1>
        <p className="text-sm text-gray-600 mt-1" suppressHydrationWarning>
          Generated on {new Date().toLocaleDateString("en-GB")} - Study Hub Workspace
        </p>
      </div>

      <div className="mb-6">
        <h2 className="text-lg font-bold border-b border-gray-300 pb-1 mb-2">
          Branch Configuration
        </h2>
        <p className="text-sm">
          <strong>Course:</strong> {currentBranch.name || "None"}
        </p>
        <p className="text-sm">
          <strong>Total Semester {calcSemester} Credits:</strong>{" "}
          {currentBranch.totalCredits || 0} Credits
        </p>
      </div>

      <div className="mb-6">
        <h2 className="text-lg font-bold border-b border-gray-300 pb-1 mb-3">
          Semester Strategy & Projections
        </h2>

        <div
          className="grid grid-cols-2 gap-4 mb-4"
          style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem" }}
        >
          <div className="p-3 border border-gray-300 rounded">
            <p className="text-xs text-gray-500 uppercase font-semibold">
              Absolute Best-Case GPA
            </p>
            <p className="text-2xl font-black">{bestCaseGPA.toFixed(2)}</p>
          </div>
          <div className="p-3 border border-gray-300 rounded">
            <p className="text-xs text-gray-500 uppercase font-semibold">
              Projected / Simulated GPA
            </p>
            <p className="text-2xl font-black">{simulatedGPA.toFixed(2)}</p>
          </div>
        </div>

        <table className="w-full text-left border-collapse border border-gray-300 text-sm mb-4">
          <thead>
            <tr className="bg-gray-100">
              <th className="border border-gray-300 p-2">Subject</th>
              <th className="border border-gray-300 p-2">Type</th>
              <th className="border border-gray-300 p-2">Credits</th>
              <th className="border border-gray-300 p-2">Score / Internal Marks</th>
              <th className="border border-gray-300 p-2">
                Target Grade Point / Required Exam Marks
              </th>
            </tr>
          </thead>
          <tbody>
            {currentBranch.completed.map((sub) => (
              <tr key={sub.id}>
                <td className="border border-gray-300 p-2 font-semibold">{sub.name}</td>
                <td className="border border-gray-300 p-2 text-gray-600">Completed</td>
                <td className="border border-gray-300 p-2">{sub.credits}</td>
                <td className="border border-gray-300 p-2">{marks[sub.id] || 0} / 100</td>
                <td className="border border-gray-300 p-2">
                  GP: {getGradePoint(marks[sub.id] || 0)}
                </td>
              </tr>
            ))}
            {currentBranch.finals.map((sub) => {
              const current = marks[sub.id] || 0;
              const simGP = simSelections[sub.id] || 0;
              const threshold = getThreshold(simGP);
              const reqFinals = Math.max(16, threshold - current);
              return (
                <tr key={sub.id}>
                  <td className="border border-gray-300 p-2 font-semibold">{sub.name}</td>
                  <td className="border border-gray-300 p-2 text-gray-600">
                    Final (Preparation)
                  </td>
                  <td className="border border-gray-300 p-2">{sub.credits}</td>
                  <td className="border border-gray-300 p-2">Internals: {current} / 60</td>
                  <td className="border border-gray-300 p-2">
                    Simulated GP: {simGP} (Requires {reqFinals} in finals)
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="page-break-before mt-8">
        <h2 className="text-lg font-bold border-b border-gray-300 pb-1 mb-3">
          Cumulative CGPA Projection
        </h2>

        <div
          className="grid grid-cols-3 gap-4 mb-4"
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr 1fr",
            gap: "1rem",
          }}
        >
          <div className="p-3 border border-gray-300 rounded">
            <p className="text-xs text-gray-500 uppercase font-semibold">Current CGPA</p>
            <p className="text-2xl font-black">{currentCGPA.toFixed(2)}</p>
          </div>
          <div className="p-3 border border-gray-300 rounded">
            <p className="text-xs text-gray-500 uppercase font-semibold">
              Target Goal CGPA
            </p>
            <p className="text-2xl font-black">
              {targetCGPA.toFixed(2)} by Sem {targetSemester}
            </p>
          </div>
          <div className="p-3 border border-gray-300 rounded">
            <p className="text-xs text-gray-500 uppercase font-semibold">
              Required Average SGPA
            </p>
            <p className="text-2xl font-black">
              {!isPossible
                ? "Impossible"
                : remainingCredits > 0
                  ? requiredSGPA.toFixed(2)
                  : "Achieved"}
            </p>
          </div>
        </div>

        <table className="w-full text-left border-collapse border border-gray-300 text-sm">
          <thead>
            <tr className="bg-gray-100">
              <th className="border border-gray-300 p-2">Semester</th>
              <th className="border border-gray-300 p-2">Status</th>
              <th className="border border-gray-300 p-2">Credits</th>
              <th className="border border-gray-300 p-2">SGPA / Performance</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(semestersData).map(([semNumStr, data]) => {
              const semNum = parseInt(semNumStr, 10);
              if (!data.active) return null;
              return (
                <tr key={semNum}>
                  <td className="border border-gray-300 p-2 font-semibold">
                    Semester {semNum}
                  </td>
                  <td className="border border-gray-300 p-2">
                    {data.completed ? "Completed" : "Planned"}
                  </td>
                  <td className="border border-gray-300 p-2">{data.credits}</td>
                  <td className="border border-gray-300 p-2">
                    {data.completed
                      ? `${data.sgpa.toFixed(2)}`
                      : `Target: ${requiredSGPA.toFixed(2)}`}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
});
