import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { utilityFetch } = vi.hoisted(() => ({ utilityFetch: vi.fn() }));

vi.mock("@/lib/utilityServer", () => ({ utilityFetch }));
vi.mock("@/lib/firebase/auth", () => ({
  auth: { currentUser: { getIdToken: async () => "token" } },
}));

import { logActivity } from "./activity";

const fetchMock = vi.fn();

async function flush() {
  await vi.advanceTimersByTimeAsync(60_000);
  await vi.dynamicImportSettled();
}

describe("activity flush", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    utilityFetch.mockReset();
    fetchMock.mockReset().mockResolvedValue(new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("window", { addEventListener: () => {}, dispatchEvent: () => true });
    vi.stubGlobal("document", { addEventListener: () => {} });
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {} });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("does not resend a batch the home server may have committed", async () => {
    utilityFetch.mockResolvedValue(new Response(null, { status: 503 }));
    vi.spyOn(console, "error").mockImplementation(() => {});

    logActivity("study");
    await flush();
    await flush();

    expect(utilityFetch).toHaveBeenCalledTimes(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("uses Vercel when nothing reached the home server", async () => {
    utilityFetch.mockResolvedValue(null);

    logActivity("study");
    await flush();

    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(fetchMock.mock.calls[0][0]).toBe("/api/activity");
  });
});
