import { describe, expect, it } from "vitest";
import { buildRevisionSchedule } from "./revisionSchedule";

const units = [{ id: "1", title: "Graphs" }, { id: "2", title: "Trees" }];

describe("revision schedule", () => {
  it("splits units within the daily limit and stops before exam day", () => {
    const result = buildRevisionSchedule(units, "2026-12-30", "2027-01-01", 35);
    expect(result?.days.map(({ date, sessions }) => [date, sessions.map(({ minutes }) => minutes)])).toEqual([
      ["2026-12-30", [35]], ["2026-12-31", [10, 25]],
    ]);
    expect(result?.unscheduledMinutes).toBe(20);
  });

  it("finishes when all units are covered", () => {
    const result = buildRevisionSchedule(units, "2026-12-13", "2027-01-01", 120);
    expect(result?.days).toHaveLength(1);
    expect(result?.unscheduledMinutes).toBe(0);
    expect(buildRevisionSchedule([], "2026-12-13", "2027-01-01", 120)?.days).toEqual([]);
  });

  it("rejects invalid dates or study budgets", () => {
    expect(buildRevisionSchedule(units, "2026-02-30", "2026-04-01", 60)).toBeNull();
    expect(buildRevisionSchedule(units, "2026-12-13", "2026-12-13", 60)).toBeNull();
    expect(buildRevisionSchedule(units, "2026-12-13", "2026-12-14", Infinity)).toBeNull();
  });
});
