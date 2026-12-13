import { afterEach, describe, expect, it, vi } from "vitest";
import { createPdfRangeLoader, fetchPdfRange } from "./pdfRange";

function partial(begin: number, end: number, length: number, bodyLength = end - begin) {
  return new Response(new Uint8Array(bodyLength), {
    status: 206,
    headers: { "Content-Range": `bytes ${begin}-${end - 1}/${length}` },
  });
}

afterEach(() => vi.unstubAllGlobals());

describe("PDF range loading", () => {
  it("rejects a successful response for a different document or range", async () => {
    const fetch = vi.fn().mockResolvedValueOnce(partial(1, 5, 100))
      .mockResolvedValueOnce(partial(0, 4, 50))
      .mockResolvedValueOnce(partial(0, 4, 100, 3))
      .mockResolvedValueOnce(new Response(new Uint8Array(4)));
    vi.stubGlobal("fetch", fetch);
    const signal = new AbortController().signal;
    for (let i = 0; i < 4; i++) {
      await expect(fetchPdfRange("https://files.example/file", { begin: 0, end: 4 }, 100, signal)).rejects.toThrow();
    }
  });

  it("deduplicates pending ranges and prefers the origin that last served valid bytes", async () => {
    const fetch = vi.fn().mockRejectedValueOnce(new Error("unavailable"))
      .mockResolvedValueOnce(partial(0, 4, 100))
      .mockResolvedValueOnce(partial(4, 8, 100));
    vi.stubGlobal("fetch", fetch);
    const onData = vi.fn();
    const loader = createPdfRangeLoader({
      urls: ["https://primary.example/file", "https://alternate.example/file"],
      length: 100, onData, onFailure: vi.fn(),
    });
    loader.request(0, 4);
    loader.request(0, 4);
    await vi.waitFor(() => expect(onData).toHaveBeenCalledTimes(1));
    loader.request(4, 8);
    await vi.waitFor(() => expect(onData).toHaveBeenCalledTimes(2));
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      "https://primary.example/file", "https://alternate.example/file", "https://alternate.example/file",
    ]);
  });

  it("reports a terminal error even after the first range succeeded", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(partial(0, 4, 100))
      .mockImplementation(async () => new Response(null, { status: 503 })));
    const onData = vi.fn();
    const onFailure = vi.fn();
    const loader = createPdfRangeLoader({
      urls: ["https://files.example/file"], length: 100, onData, onFailure,
    });
    loader.request(0, 4);
    await vi.waitFor(() => expect(onData).toHaveBeenCalledTimes(1));
    loader.request(4, 8);
    await vi.waitFor(() => expect(onFailure).toHaveBeenCalledTimes(1));
  });

  it("cancels active and queued transfers without reporting a failure", async () => {
    const signals: AbortSignal[] = [];
    vi.stubGlobal("fetch", vi.fn((_, init: RequestInit) => {
      const signal = init.signal!;
      signals.push(signal);
      return new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason)));
    }));
    const onFailure = vi.fn();
    const loader = createPdfRangeLoader({
      urls: ["https://files.example/file"], length: 100, onData: vi.fn(), onFailure,
    });
    for (let n = 0; n < 5; n++) loader.request(n * 4, n * 4 + 4);
    expect(signals).toHaveLength(3);
    loader.abort();
    expect(signals.every((signal) => signal.aborted)).toBe(true);
    await Promise.resolve();
    expect(signals).toHaveLength(3);
    expect(onFailure).not.toHaveBeenCalled();
  });
});
