import { beforeEach, describe, expect, it } from "vitest";
import { arrivedByHistory, forgetLists, recallList, rememberList, rememberView } from "./videoListCache";

const list = (uid: string, id: string) => ({ uid, rows: [{ id }], cursor: null, units: ["3"] });

describe("videoListCache", () => {
  beforeEach(forgetLists);

  it("returns a list only to the account it was loaded for", () => {
    rememberList("a", list("u1", "1"));
    expect(recallList("a", "u1")?.rows).toEqual([{ id: "1" }]);
    expect(recallList("a", "u2")).toBeUndefined();
    expect(recallList("a", "")).toBeUndefined();
  });

  it("keeps the reading position when the same list is refreshed", () => {
    rememberList("a", list("", "1"));
    rememberView("a", { scrollY: 900, listTop: 200, columns: 3, heights: [300] });
    rememberList("a", list("", "2"));
    expect(recallList("a", "")?.view?.scrollY).toBe(900);
  });

  it("drops the oldest list past the limit", () => {
    for (let n = 0; n < 8; n += 1) rememberList(String(n), list("", String(n)));
    expect(recallList("0", "")).toBeUndefined();
    expect(recallList("7", "")).toBeDefined();
  });

  it("does not treat a fresh visit as Back", () => {
    expect(arrivedByHistory()).toBe(false);
  });
});
