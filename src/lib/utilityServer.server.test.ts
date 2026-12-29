import { afterEach, describe, expect, it, vi } from "vitest";
import { utilityInternalFetch } from "./utilityServer.server";

describe("utilityInternalFetch", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("does not call the production API when the URL is unset outside Vercel production", async () => {
    vi.stubEnv("UTILITY_API_SECRET", "local-test-secret-value");
    vi.stubEnv("UTILITY_API_URL", "");
    vi.stubEnv("VERCEL_ENV", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(utilityInternalFetch("/internal/sync")).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
