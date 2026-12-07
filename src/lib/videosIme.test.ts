import { describe, expect, it } from "vitest";
import { shouldScheduleVideoSearch } from "./videosIme";

describe("video search IME", () => {
  it("does not schedule a fetch while composing or on keyCode 229", () => {
    expect(shouldScheduleVideoSearch({ isComposing: true, keyCode: 13 })).toBe(false);
    expect(shouldScheduleVideoSearch({ isComposing: false, keyCode: 229 })).toBe(false);
    expect(shouldScheduleVideoSearch({ isComposing: false, keyCode: 13 })).toBe(true);
  });
});
