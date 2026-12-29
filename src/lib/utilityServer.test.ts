import { afterEach, describe, expect, it, vi } from "vitest";
import { apiOrigins, filesOrigins } from "./utilityServer";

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

  it("keeps the live hosts when the page is served from production", () => {
    vi.stubEnv("NEXT_PUBLIC_UTILITY_API_ORIGINS", "");
    vi.stubEnv("NEXT_PUBLIC_UTILITY_FILES_ORIGINS", "");
    vi.stubEnv("VERCEL_ENV", "");
    vi.stubGlobal("window", { location: { hostname: "utilityos.tech" } });
    expect(apiOrigins()).toEqual(PRODUCTION_API);
    expect(filesOrigins()).toEqual(PRODUCTION_FILES);
  });
});
