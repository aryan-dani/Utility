import { describe, expect, it } from "vitest";
import { AI_TIMEOUT_MS, aiTimeoutSignal } from "./aiTimeout";

describe("aiTimeoutSignal", () => {
  it("ends before the 30s route limit", () => {
    expect(AI_TIMEOUT_MS).toBeLessThan(30_000);
    expect(aiTimeoutSignal().aborted).toBe(false);
  });

  it("also stops when the caller disconnects", () => {
    const caller = new AbortController();
    const signal = aiTimeoutSignal(caller.signal);
    caller.abort();
    expect(signal.aborted).toBe(true);
  });
});
