import { describe, expect, it } from "vitest";
import { catalogNextCursor, chunkRows, visibleRowRange } from "./videoWindow";

describe("catalog cursor", () => {
  it("pages when the server sends a cursor and keeps a legacy full page otherwise", () => {
    expect(catalogNextCursor({ next_cursor: "abc" }, false)).toEqual({ paged: true, cursor: "abc" });
    expect(catalogNextCursor({ next_cursor: null }, false)).toEqual({ paged: true, cursor: null });
    expect(catalogNextCursor({}, false)).toEqual({ paged: false, cursor: null });
    expect(catalogNextCursor({ next_cursor: "abc" }, true)).toEqual({ paged: true, cursor: null });
  });
});

describe("video window", () => {
  it("keeps Part 1 immediately before Part 2 in the same server order", () => {
    const lectures = [
      "intro",
      "use case",
      "sequence",
      "activity",
      "class",
      "class",
      "object",
      "component",
      "deployment-1",
      "deployment-2",
      "state-1",
      "state-2",
      "timing",
      "communication-1",
      "communication-2",
    ];
    const flat = chunkRows(lectures, 3).flat();
    expect(flat).toEqual(lectures);
    expect(flat.indexOf("deployment-2")).toBe(flat.indexOf("deployment-1") + 1);
    expect(flat.indexOf("communication-2")).toBe(flat.indexOf("communication-1") + 1);
  });

  it("mounts only the rows near the viewport", () => {
    const range = visibleRowRange({
      scrollY: 200,
      viewportHeight: 900,
      listTop: 200,
      rowCount: 7,
      heights: [],
      estimate: 400,
      overscan: 1,
    });
    expect(range.start).toBe(0);
    expect(range.end).toBe(4);
    expect(range.end).toBeLessThan(7);

    const later = visibleRowRange({
      scrollY: 1800,
      viewportHeight: 900,
      listTop: 200,
      rowCount: 7,
      heights: [],
      estimate: 400,
      overscan: 1,
    });
    expect(later.start).toBeGreaterThan(0);
    expect(later.end - later.start).toBeLessThan(7);
    expect(later.end).toBe(7);
  });
});
