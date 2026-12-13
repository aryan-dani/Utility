import { describe, expect, it } from "vitest";
import { queueNote, settleNote, type LocalNote } from "./offline";

const fresh: LocalNote = { owner: "student", id: "note", revision: null, title: "", body: "", pending: null };

describe("offline note operations", () => {
  it("keeps the same operation for retry and uses the acknowledged revision for edits made while syncing", () => {
    const queued = queueNote(fresh, { title: " Quiz ", body: " Draft A " }, "first");
    const edited = queueNote(queued, { title: "Quiz", body: "Draft B" }, "ignored");
    expect(edited.pending).toEqual({ title: "Quiz", body: "Draft A", operationId: "first", baseRevision: null });
    const next = settleNote(edited, "first", 1, "second");
    expect(next.pending).toEqual({ title: "Quiz", body: "Draft B", operationId: "second", baseRevision: 1 });
    expect(settleNote(next, "first", 1, "obsolete")).toBe(next);
    expect(settleNote(next, "second", 2, "unused")).toMatchObject({ revision: 2, pending: null, body: "Draft B" });
  });
});
