import { describe, expect, it } from "vitest";
import { catalogCoverageCounts } from "./catalogSync.js";
import type { SubjectRow } from "./catalogBuild.js";

describe("catalogCoverageCounts", () => {
  it("counts distinct branches and semesters", () => {
    const rows: SubjectRow[] = [
      {
        id: "a",
        name: "GML",
        academicYear: "2026-2027",
        branch: "AIDS",
        semester: 5,
      },
      {
        id: "b",
        name: "ML",
        academicYear: "2026-2027",
        branch: "AIDS",
        semester: 5,
      },
      {
        id: "c",
        name: "DSA",
        academicYear: "2026-2027",
        branch: "CSE",
        semester: 3,
      },
    ];
    expect(catalogCoverageCounts(rows)).toEqual({
      branchCount: 2,
      semesterCount: 2,
    });
  });

  it("returns zeros for an empty catalog", () => {
    expect(catalogCoverageCounts([])).toEqual({
      branchCount: 0,
      semesterCount: 0,
    });
  });
});
