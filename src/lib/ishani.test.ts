import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getFacultySeating, getHomeCampusData } from "./ishani";

describe("campus data when Ishani is down", () => {
  beforeEach(() => {
    vi.stubEnv("ISHANI_API_URL", "https://ishani.example.test");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 502 })));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("throws at runtime so the cached copy survives", async () => {
    vi.stubEnv("NEXT_PHASE", "");
    await expect(getFacultySeating()).rejects.toThrow("502");
    await expect(getHomeCampusData()).rejects.toThrow("502");
  });

  it("returns empty data during a build", async () => {
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    await expect(getFacultySeating()).resolves.toEqual([]);
    await expect(getHomeCampusData()).resolves.toEqual({ staff: [], infrastructure: [] });
  });
});
