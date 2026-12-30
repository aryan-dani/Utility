import { describe, expect, it } from "vitest";
import { thumbSources } from "./videoThumbs";

describe("thumbSources", () => {
  it("never asks a 1x screen for more than hqdefault", () => {
    const [first] = thumbSources("abc", "");
    expect(first.src).toContain("/abc/hqdefault.jpg");
    expect(first.srcSet).toContain("hqdefault.jpg 1x");
    expect(first.srcSet).toContain("sddefault.jpg 2x");
    expect(first.srcSet).toContain("maxresdefault.jpg 3x");
  });

  it("drops the sizes that can be missing, then uses the stored thumbnail", () => {
    const sources = thumbSources("abc", "https://example.test/stored.jpg");
    expect(sources[1].srcSet).not.toContain("maxresdefault");
    expect(sources[2].srcSet).toBeUndefined();
    expect(sources[3].src).toBe("https://example.test/stored.jpg");
  });
});
