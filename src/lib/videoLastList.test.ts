import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readLastList, saveLastList } from "./videoLastList";

describe("videoLastList", () => {
  const store = new Map<string, string>();

  beforeEach(() => {
    store.clear();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("keeps no votes, saves, or hidden rows", () => {
    saveLastList(
      "s",
      [
        { id: "1", status: "visible", user_vote: 1 as const, is_saved: true },
        { id: "2", status: "hidden" },
      ],
      ["3"],
    );
    expect(readLastList("s")).toEqual({ scope: "s", rows: [{ id: "1", status: "visible" }], units: ["3"] });
  });

  it("does not serve another semester's list", () => {
    saveLastList("sem5", [{ id: "1", status: "visible" }], []);
    expect(readLastList("sem6")).toBeNull();
  });

  it("returns nothing when storage is unreadable", () => {
    store.set("utility-videos-last", "{");
    expect(readLastList("s")).toBeNull();
  });
});
