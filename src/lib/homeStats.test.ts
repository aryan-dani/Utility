import { describe, expect, it } from "vitest";
import { normalizeHomeStats } from "./dataFetcher";

describe("normalizeHomeStats", () => {
  it("clamps negative catalog counters to zero", () => {
    expect(
      normalizeHomeStats({
        subjects: -1,
        resources: -11,
        branches: 0,
        semesters: 3,
      }),
    ).toEqual({
      subjects: 0,
      resources: 0,
      branches: 0,
      semesters: 3,
    });
  });

  it("truncates fractional values", () => {
    expect(
      normalizeHomeStats({
        subjects: 81.9,
        resources: 949.2,
        branches: 3.1,
        semesters: 3.8,
      }),
    ).toEqual({
      subjects: 81,
      resources: 949,
      branches: 3,
      semesters: 3,
    });
  });

  it("rejects non-finite values", () => {
    expect(
      normalizeHomeStats({
        subjects: Number.NaN,
        resources: 10,
        branches: 3,
        semesters: 3,
      }),
    ).toBeNull();
  });
});
