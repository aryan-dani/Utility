import { beforeEach, describe, expect, it, vi } from "vitest";

const { internalFetch, readLegacy } = vi.hoisted(() => ({ internalFetch: vi.fn(), readLegacy: vi.fn() }));
vi.mock("@/lib/utilityServer.server", () => ({ utilityInternalFetch: internalFetch }));
vi.mock("@/lib/firebaseAdmin", () => ({
  adminDb: () => ({ collection: () => ({ doc: () => ({ get: readLegacy }) }) }),
}));

import { readPublicSharedPlan } from "./sharedPlan.server";

const plan = {
  id: "legacy",
  title: "Revision",
  month: 12,
  year: 2026,
  data: { "2026-12-14": [{ id: "task", text: "Review graphs" }] },
  owner_email: "student@example.org",
};

beforeEach(() => {
  internalFetch.mockReset();
  readLegacy.mockReset();
  readLegacy.mockResolvedValue({ data: () => ({ ...plan, owner_id: "student", is_public: true }) });
});

describe("public planner links", () => {
  it("serves the canonical plan without transmitting the owner's email", async () => {
    internalFetch.mockResolvedValueOnce(Response.json({ state: "public", plan }));
    expect(await readPublicSharedPlan("legacy")).toEqual({
      state: "public",
      plan: {
        id: "legacy", title: "Revision", month: 12, year: 2026,
        data: { "2026-12-14": [{ id: "task", text: "Review graphs", done: false, subtasks: [] }] },
      },
    });
    expect(readLegacy).not.toHaveBeenCalled();
  });

  it("hides an old public share when the canonical plan with the same ID is private", async () => {
    internalFetch.mockResolvedValueOnce(Response.json({ state: "private" }));
    expect(await readPublicSharedPlan("legacy")).toEqual({ state: "missing" });
    expect(readLegacy).not.toHaveBeenCalled();
  });

  it("hides a stale public link when the user's month has a private plan with a different ID", async () => {
    internalFetch.mockResolvedValueOnce(Response.json({ state: "missing" }))
      .mockResolvedValueOnce(Response.json({ state: "private" }));
    expect(await readPublicSharedPlan("legacy")).toEqual({ state: "missing" });
    expect(internalFetch).toHaveBeenLastCalledWith("/internal/planner-share", {
      body: { planId: "legacy", legacy: { ownerUid: "student", month: 12, year: 2026 } },
    });
  });

  it("preserves an existing Firestore link if PostgreSQL confirms there is no current plan", async () => {
    internalFetch.mockImplementation(async () => Response.json({ state: "missing" }));
    const result = await readPublicSharedPlan("legacy");
    expect(result.state).toBe("public");
    expect(result).not.toHaveProperty("plan.owner_email");
  });

  it("fails closed when the canonical backend is unreachable or has no sharing endpoint", async () => {
    internalFetch.mockResolvedValueOnce(null).mockResolvedValueOnce(new Response(null, { status: 404 }));
    expect(await readPublicSharedPlan("legacy")).toEqual({ state: "unavailable" });
    expect(await readPublicSharedPlan("legacy")).toEqual({ state: "unavailable" });
    expect(readLegacy).not.toHaveBeenCalled();
  });
});
