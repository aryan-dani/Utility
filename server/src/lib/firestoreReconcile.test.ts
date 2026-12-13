import { expect, test } from "vitest";
import { reconcilePlans, reconcileSrs, type LegacyDocument, type Plan } from "./firestoreReconcile.js";

const updatedAt = new Date("2026-12-01T12:00:00Z");

function legacyPlan(id: string, owner: string, extra: Record<string, unknown> = {}): LegacyDocument {
  return { id, data: { owner_id: owner, year: 2026, month: 12, title: "Plan", data: {}, updated_at: updatedAt.toISOString(), ...extra } };
}

test("finds missing private plans without replacing data or reviving legacy access", () => {
  const current: Plan = { id: "current", ownerId: "student", ownerEmail: null, month: 12,
    year: 2026, title: "Existing", isPublic: false, data: {}, updatedAt };
  const { report, candidates } = reconcilePlans([
    legacyPlan("legacy-id", "student"),
    legacyPlan("current", "another-student"),
    legacyPlan("private", "private-student"),
    legacyPlan("public", "public-student", { is_public: true }),
    legacyPlan("with-grants", "other-student"),
    legacyPlan("duplicate-a", "same-scope"),
    legacyPlan("duplicate-b", "same-scope"),
    legacyPlan("malformed", "", { year: -1 }),
  ], [current], new Set(["with-grants"]));
  expect(candidates.map(({ id }) => id)).toEqual(["private"]);
  expect(report).toEqual({ scanned: 8, invalid: 1, duplicateMonth: 2, matching: 0,
    divergent: 1, differingId: 1, differingVisibility: 0, newerInFirestore: 0, idCollision: 1, missingShared: 2, missingPrivate: 1 });
});

test("copies missing non-empty SRS state and reports conflicting card progress", () => {
  const payload = { decks: [{ id: "deck" }], cards: [{ id: "card", due: "2027-01-01" }], updated_at: updatedAt.toISOString() };
  const { report, candidates } = reconcileSrs([
    { id: "missing", data: { data: payload } },
    { id: "existing", data: { data: payload } },
    { id: "empty", data: { data: { ...payload, decks: [], cards: [] } } },
    { id: "invalid", data: { data: { ...payload, cards: ["invalid"] } } },
  ], [{ userId: "existing", decks: payload.decks, cards: [{ id: "card", due: "2027-01-02" }], updatedAt }]);
  expect(candidates).toEqual([{ userId: "missing", decks: payload.decks, cards: payload.cards, updatedAt }]);
  expect(report).toEqual({ scanned: 4, invalid: 1, empty: 1, matching: 0, divergent: 1, missing: 1 });
});
