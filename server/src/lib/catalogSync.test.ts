import { describe, expect, it } from "vitest";
import { catalogCoverageCounts, catalogRevision } from "./catalogSync.js";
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

describe("catalogRevision", () => {
  it("is independent of scope order and detects changed or removed scopes", () => {
    const first = { id: "AIDS", contentHash: "first" };
    const second = { id: "ECE", contentHash: "second" };
    const initial = catalogRevision([first, second]);
    expect(catalogRevision([second, first])).toBe(initial);
    expect(catalogRevision([first, { ...second, contentHash: "new" }])).not.toBe(initial);
    expect(catalogRevision([first])).not.toBe(initial);
  });
});
