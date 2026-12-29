import { afterEach, describe, expect, it, vi } from "vitest";
import { videosFetch } from "./videosApi";

vi.mock("@/lib/firebase/auth", () => ({
  auth: { currentUser: null },
}));

const LIST = "/v1/videos?academic_year=2026-2027&branch=AIDS&semester=5";

describe("videosFetch", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("does not request the production API when no origins are configured", async () => {
    vi.stubEnv("NEXT_PUBLIC_UTILITY_API_ORIGINS", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(videosFetch(LIST)).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("requests the catalog while the shared health breaker is open", async () => {
    vi.stubEnv(
      "NEXT_PUBLIC_UTILITY_API_ORIGINS",
      "https://api.utilityos.tech,https://utility-api.aryandani.com",
    );
    const setItem = vi.fn();
    vi.stubGlobal("sessionStorage", {
      getItem: (key: string) =>
        key === "utility_server_breaker" ? String(Date.now() + 5 * 60 * 1000) : null,
      setItem,
      removeItem: vi.fn(),
    });
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ videos: [{ id: "1" }], units: ["3"] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const res = await videosFetch(LIST);

    expect(res?.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(`https://api.utilityos.tech${LIST}`);
    expect(setItem).not.toHaveBeenCalled();
  });

  it("tries the next origin when the first read fails", async () => {
    vi.stubEnv(
      "NEXT_PUBLIC_UTILITY_API_ORIGINS",
      "https://api.utilityos.tech,https://utility-api.aryandani.com",
    );
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error("slow"))
      .mockResolvedValueOnce(new Response(JSON.stringify({ videos: [], units: [] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const res = await videosFetch(LIST);
    const body = (await res?.json()) as { videos: unknown[] };

    expect(body.videos).toEqual([]);
    expect(String(fetchMock.mock.calls[1]?.[0])).toBe(`https://utility-api.aryandani.com${LIST}`);
  });

  it("does not send a mutation without a signed-in token", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(videosFetch("/v1/videos", { method: "POST", body: { url: "https://youtu.be/dQw4w9WgxcQ" } })).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
