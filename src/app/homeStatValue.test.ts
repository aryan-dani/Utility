import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { homeStatValue } from "./homeStatValue";

describe("homeStatValue", () => {
  it("keeps positive counts and drops zero, negative, and non-finite values", () => {
    expect(homeStatValue(1005)).toBe(1005);
    expect(homeStatValue(88)).toBe(88);
    expect(homeStatValue(0)).toBeNull();
    expect(homeStatValue(-2)).toBeNull();
    expect(homeStatValue(Number.NaN)).toBeNull();
  });

  it("does not count home stats up on the client", () => {
    const source = readFileSync(join(__dirname, "HomeStats.tsx"), "utf8");
    expect(source).not.toContain("requestAnimationFrame");
    expect(source).not.toContain("setCount");
    expect(source).not.toContain("IntersectionObserver");
  });
});
