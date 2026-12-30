import { describe, expect, it, vi } from "vitest";
import {
  DeadlineError,
  deadlineResponse,
  withDeadline,
} from "./deadline";

describe("withDeadline", () => {
  it("returns the value when the call finishes in time", async () => {
    await expect(withDeadline(Promise.resolve("ok"), 50, "read")).resolves.toBe("ok");
  });

  it("rejects a slow read without starting it again", async () => {
    const work = vi.fn(() => new Promise<string>(() => {}));
    vi.useFakeTimers();
    const pending = withDeadline(work(), 8_000, "read");
    const assertion = expect(pending).rejects.toBeInstanceOf(DeadlineError);
    await vi.advanceTimersByTimeAsync(8_000);
    await assertion;
    expect(work).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it("rejects a slow write once and does not call it again", async () => {
    const work = vi.fn(() => new Promise<void>(() => {}));
    vi.useFakeTimers();
    const pending = withDeadline(work(), 8_000, "write");
    const assertion = expect(pending).rejects.toMatchObject({ operation: "write" });
    await vi.advanceTimersByTimeAsync(8_000);
    await assertion;
    expect(work).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });
});

describe("deadlineResponse", () => {
  it("returns a retryable 503 for a read timeout", async () => {
    const res = deadlineResponse(new DeadlineError("read", 8_000));
    expect(res?.status).toBe(503);
    await expect(res?.json()).resolves.toMatchObject({ retryable: true });
  });

  it("returns 503 for a write timeout and does not mark it retryable", async () => {
    const res = deadlineResponse(new DeadlineError("write", 8_000));
    expect(res?.status).toBe(503);
    await expect(res?.json()).resolves.toMatchObject({ retryable: false });
  });

  it("leaves other errors alone", () => {
    expect(deadlineResponse(new Error("nope"))).toBeNull();
  });
});
