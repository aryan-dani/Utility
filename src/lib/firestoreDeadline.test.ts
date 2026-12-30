import { describe, expect, it, vi } from "vitest";
import { DeadlineError } from "./deadline";
import { withFirestoreDeadlines } from "./firestoreDeadline";

describe("withFirestoreDeadlines", () => {
  it("returns a read that finishes in time", async () => {
    const db = {
      collection: () => ({
        doc: () => ({
          get: async () => ({ exists: true }),
        }),
      }),
    };
    const snap = await withFirestoreDeadlines(db).collection().doc().get();
    expect(snap).toEqual({ exists: true });
  });

  it("times out a hung read and does not call get again", async () => {
    const get = vi.fn(() => new Promise(() => {}));
    const db = { collection: () => ({ doc: () => ({ get }) }) };
    vi.useFakeTimers();
    const pending = withFirestoreDeadlines(db).collection().doc().get();
    const assertion = expect(pending).rejects.toBeInstanceOf(DeadlineError);
    await vi.advanceTimersByTimeAsync(8_000);
    await assertion;
    expect(get).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it("times out a hung write and does not call set again", async () => {
    const set = vi.fn(() => new Promise(() => {}));
    const db = { collection: () => ({ doc: () => ({ set }) }) };
    vi.useFakeTimers();
    const pending = withFirestoreDeadlines(db).collection().doc().set();
    const assertion = expect(pending).rejects.toMatchObject({ operation: "write" });
    await vi.advanceTimersByTimeAsync(8_000);
    await assertion;
    expect(set).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });
});
