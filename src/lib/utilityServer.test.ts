import { afterEach, describe, expect, it, vi } from "vitest";
import { apiOrigins, filesOrigins } from "./utilityServer";

describe("utility server origins", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("does not call production hosts when no origins are configured", () => {
    vi.stubEnv("NEXT_PUBLIC_UTILITY_API_ORIGINS", "");
    vi.stubEnv("NEXT_PUBLIC_UTILITY_FILES_ORIGINS", "");
    expect(apiOrigins()).toEqual([]);
    expect(filesOrigins()).toEqual([]);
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
    vi.stubGlobal("window", { location: { hostname: "utilityos.tech" } });
    expect(apiOrigins()).toEqual([
      "https://api.utilityos.tech",
      "https://utility-api.aryandani.com",
    ]);
    expect(filesOrigins()).toEqual([
      "https://files.utilityos.tech",
      "https://utility-files.aryandani.com",
    ]);
  });
});
