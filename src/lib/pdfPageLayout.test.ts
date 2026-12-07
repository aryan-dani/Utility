import { describe, expect, it } from "vitest";
import { pageAtScrollTop, pageOffset } from "@/lib/pdfPageLayout";

describe("pdfPageLayout", () => {
  const heights = { 1: 100, 2: 200, 3: 100, 4: 100 };
  const estimated = 150;

  it("sums measured heights for page offsets", () => {
    expect(pageOffset(1, 4, heights, estimated)).toBe(0);
    expect(pageOffset(2, 4, heights, estimated)).toBe(100);
    expect(pageOffset(3, 4, heights, estimated)).toBe(300);
    expect(pageOffset(4, 4, heights, estimated)).toBe(400);
  });

  it("falls back to estimated height for unmeasured pages", () => {
    expect(pageOffset(3, 5, { 1: 100 }, 200)).toBe(300);
  });

  it("maps scrollTop back to the owning page", () => {
    expect(pageAtScrollTop(0, 4, heights, estimated, 0, 0)).toBe(1);
    expect(pageAtScrollTop(99, 4, heights, estimated, 0, 0)).toBe(1);
    expect(pageAtScrollTop(100, 4, heights, estimated, 0, 0)).toBe(2);
    expect(pageAtScrollTop(350, 4, heights, estimated, 0, 0)).toBe(3);
    expect(pageAtScrollTop(9999, 4, heights, estimated, 0, 0)).toBe(4);
  });

  it("uses lead-in so the page flips slightly before the top edge", () => {
    expect(pageAtScrollTop(60, 4, heights, estimated, 0, 48)).toBe(2);
  });
});
