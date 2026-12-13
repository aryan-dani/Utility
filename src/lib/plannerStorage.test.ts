import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { appendLocalPlannerTask, importLegacyPlannerMonth, readPlannerMonth } from "./plannerStorage";
import { clearPrivatePlanOperation, queuePrivatePlanOperation, readPrivatePlanOperation } from "./planner/privateDraft";

const stored = new Map<string, string>();
beforeEach(() => {
  stored.clear();
  vi.stubGlobal("window", {});
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
    removeItem: (key: string) => stored.delete(key),
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("planner device storage", () => {
  it("isolates guest and account task lists", () => {
    appendLocalPlannerTask("2026-12-01", "My task", "a", "first-user");
    expect(readPlannerMonth(2026, 12, "first-user")?.data["2026-12-01"][0]?.text).toBe("My task");
    expect(readPlannerMonth(2026, 12, "second-user")).toBeNull();
    expect(readPlannerMonth(2026, 12)).toBeNull();
  });

  it("imports legacy tasks explicitly without importing shared plan identity", () => {
    stored.set("utility_planner_v2_2026_12", JSON.stringify({
      data: { "2026-12-01": [{ id: "a", text: "Legacy task", done: false }] },
      meta: { id: "old-shared-plan", is_public: true },
    }));
    expect(readPlannerMonth(2026, 12, "first-user")).toBeNull();
    expect(importLegacyPlannerMonth(2026, 12, "first-user")).toMatchObject({
      data: { "2026-12-01": [{ text: "Legacy task" }] },
      meta: { is_public: false },
    });
    expect(readPlannerMonth(2026, 12, "first-user")?.meta.id).toBeUndefined();
    expect(importLegacyPlannerMonth(2026, 12, "second-user")).toBeNull();
  });

  it("keeps the same operation across retries without exposing it to another account or month", () => {
    const meta = { title: "December", month: 12, year: 2026, is_public: false, id: "plan", server_updated_at: "2026-12-01T12:00:00.000Z" };
    const first = queuePrivatePlanOperation("first-user", {}, meta);
    expect(queuePrivatePlanOperation("first-user", {}, { ...meta, title: "Newer local edit" })).toEqual(first);
    expect(readPrivatePlanOperation("second-user", 2026, 12)).toBeNull();
    expect(readPrivatePlanOperation("first-user", 2027, 12)).toBeNull();
    clearPrivatePlanOperation("first-user", { ...first, operationId: "older-operation" });
    expect(readPrivatePlanOperation("first-user", 2026, 12)).toEqual(first);
    clearPrivatePlanOperation("first-user", first);
    expect(readPrivatePlanOperation("first-user", 2026, 12)).toBeNull();
  });
});
