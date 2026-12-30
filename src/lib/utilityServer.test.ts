import { afterEach, describe, expect, it, vi } from "vitest";
import { apiOrigins, filesOrigins, utilityFetch } from "./utilityServer";

const PRODUCTION_API = [
  "https://api.utilityos.tech",
  "https://utility-api.aryandani.com",
];
const PRODUCTION_FILES = [
  "https://files.utilityos.tech",
  "https://utility-files.aryandani.com",
];

describe("utility server origins", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("stays empty on a local server with no window and no origins", () => {
    vi.stubEnv("NEXT_PUBLIC_UTILITY_API_ORIGINS", "");
    vi.stubEnv("NEXT_PUBLIC_UTILITY_FILES_ORIGINS", "");
    vi.stubEnv("VERCEL_ENV", "");
    expect(apiOrigins()).toEqual([]);
    expect(filesOrigins()).toEqual([]);
  });

  it("stays empty on a Vercel preview server with no origins", () => {
    vi.stubEnv("NEXT_PUBLIC_UTILITY_API_ORIGINS", "");
    vi.stubEnv("NEXT_PUBLIC_UTILITY_FILES_ORIGINS", "");
    vi.stubEnv("VERCEL_ENV", "preview");
    expect(apiOrigins()).toEqual([]);
    expect(filesOrigins()).toEqual([]);
  });

  it("uses the live hosts on a Vercel production server with no window", () => {
    vi.stubEnv("NEXT_PUBLIC_UTILITY_API_ORIGINS", "");
    vi.stubEnv("NEXT_PUBLIC_UTILITY_FILES_ORIGINS", "");
    vi.stubEnv("VERCEL_ENV", "production");
    expect(apiOrigins()).toEqual(PRODUCTION_API);
    expect(filesOrigins()).toEqual(PRODUCTION_FILES);
  });

  it("uses configured origins", () => {
    vi.stubEnv(
      "NEXT_PUBLIC_UTILITY_API_ORIGINS",
      "https://api.example.test, https://api-alt.example.test",
    );
    vi.stubEnv("NEXT_PUBLIC_UTILITY_FILES_ORIGINS", "https://files.example.test");
    expect(apiOrigins()).toEqual([
      "https://api.example.test",
      "https://api-alt.example.test",
    ]);
    expect(filesOrigins()).toEqual(["https://files.example.test"]);
  });

  it("health-checks again before the write after a failed one", async () => {
    vi.stubEnv("NEXT_PUBLIC_UTILITY_API_ORIGINS", "https://api.example.test");
    const fetchMock = vi.fn(async (url: string) =>
      new Response(null, { status: url.endsWith("/health") ? 200 : 502 }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await utilityFetch("/public/write", { method: "POST", public: true });
    await utilityFetch("/public/write", { method: "POST", public: true });

    expect(fetchMock.mock.calls.map(([url]) => new URL(url).pathname)).toEqual([
      "/health",
      "/public/write",
      "/health",
      "/public/write",
    ]);
  });

  it("keeps the live hosts when the page is served from production", () => {
    vi.stubEnv("NEXT_PUBLIC_UTILITY_API_ORIGINS", "");
    vi.stubEnv("NEXT_PUBLIC_UTILITY_FILES_ORIGINS", "");
    vi.stubEnv("VERCEL_ENV", "");
    vi.stubGlobal("window", { location: { hostname: "utilityos.tech" } });
    expect(apiOrigins()).toEqual(PRODUCTION_API);
    expect(filesOrigins()).toEqual(PRODUCTION_FILES);
  });
});
