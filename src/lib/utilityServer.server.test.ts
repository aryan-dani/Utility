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

  it("stays off the production API on a Vercel preview when the URL is unset", async () => {
    vi.stubEnv("UTILITY_API_SECRET", "local-test-secret-value");
    vi.stubEnv("UTILITY_API_URL", "");
    vi.stubEnv("VERCEL_ENV", "preview");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(utilityInternalFetch("/internal/sync")).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("uses the live API on Vercel production when the URL is unset", async () => {
    vi.stubEnv("UTILITY_API_SECRET", "local-test-secret-value");
    vi.stubEnv("UTILITY_API_URL", "");
    vi.stubEnv("VERCEL_ENV", "production");
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const res = await utilityInternalFetch("/internal/sync");
    expect(res?.ok).toBe(true);
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
      "https://api.utilityos.tech/internal/sync",
    );
  });
});

