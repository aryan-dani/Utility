import { beforeEach, describe, expect, it, vi } from "vitest";

const { utilityFetch } = vi.hoisted(() => ({ utilityFetch: vi.fn() }));

vi.mock("@/lib/utilityServer", () => ({ utilityFetch }));

import { fetchAdminStatus } from "./adminStatus";

const token = async () => "token";

describe("fetchAdminStatus", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    utilityFetch.mockReset();
    vi.unstubAllGlobals();
    vi.stubGlobal("sessionStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    });
  });

  it("shares one request between concurrent callers", async () => {
    utilityFetch.mockResolvedValue(Response.json({ isAdmin: true, email: "a@b.c" }));

    const [first, second] = await Promise.all([
      fetchAdminStatus(token, "shared"),
      fetchAdminStatus(token, "shared"),
    ]);

    expect(first.isAdmin).toBe(true);
    expect(second).toEqual(first);
    expect(utilityFetch).toHaveBeenCalledTimes(1);
  });

  it("asks again after a failed lookup", async () => {
    utilityFetch.mockResolvedValue(null);
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(new Response(null, { status: 500 }))
        .mockResolvedValueOnce(Response.json({ isAdmin: true, email: null })),
    );

    expect((await fetchAdminStatus(token, "flaky")).isAdmin).toBe(false);
    expect((await fetchAdminStatus(token, "flaky")).isAdmin).toBe(true);
  });
});
