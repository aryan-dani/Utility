import { afterEach, describe, expect, it, vi } from "vitest";
import { createPdfRangeLoader, fetchPdfRange, PDF_RANGE_CHUNK_SIZE, readPdfPrefix } from "./pdfRange";

function partial(begin: number, end: number, length: number, bodyLength = end - begin) {
  return new Response(new Uint8Array(bodyLength), {
    status: 206,
    headers: { "Content-Range": `bytes ${begin}-${end - 1}/${length}` },
  });
}

afterEach(() => vi.unstubAllGlobals());

describe("PDF range loading", () => {
  it("gets a small PDF and discovers its length in one GET", async () => {
    const fetch = vi.fn().mockResolvedValueOnce(partial(0, 20, 20));
    vi.stubGlobal("fetch", fetch);
    const prefix = await readPdfPrefix(["https://files.example/file"], null, new AbortController().signal);
    expect(prefix.length).toBe(20);
    expect(prefix.data).toHaveLength(20);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][1].headers.Range).toBe("bytes=0-262143");
  });

  it("uses a responsive mirror and aborts a stalled prefix request", async () => {
    let primarySignal: AbortSignal | undefined;
    vi.stubGlobal("fetch", vi.fn((url, { signal }) => {
      if (url === "primary") {
        primarySignal = signal;
        return new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason)));
      }
      return Promise.resolve(partial(0, 20, 20));
    }));
    const prefix = await readPdfPrefix(["primary", "mirror"], 20, new AbortController().signal);
    expect(prefix.urls).toEqual(["mirror", "primary"]);
    expect(primarySignal?.aborted).toBe(true);
  });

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

  it("does not start a second download while the first mirror's body is still arriving", async () => {
    vi.useFakeTimers();
    try {
      let feed!: ReadableStreamDefaultController<Uint8Array>;
      const fetch = vi.fn().mockResolvedValue(new Response(
        new ReadableStream<Uint8Array>({ start: (controller) => { feed = controller; } }),
        { status: 206, headers: { "Content-Range": "bytes 0-3/100" } },
      ));
      vi.stubGlobal("fetch", fetch);
      const onData = vi.fn();
      const loader = createPdfRangeLoader({
        urls: ["https://primary.example/file", "https://alternate.example/file"],
        length: 100, onData, onFailure: vi.fn(),
      });
      loader.request(0, 4);
      for (let chunk = 0; chunk < 4; chunk++) {
        await vi.advanceTimersByTimeAsync(5_000);
        feed.enqueue(new Uint8Array(1));
      }
      feed.close();
      await vi.advanceTimersByTimeAsync(0);
      expect(onData).toHaveBeenCalledWith(0, new Uint8Array(4));
      expect(fetch).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps a failed range for retry", async () => {
    const fetch = vi.fn().mockImplementation(async () => new Response(null, { status: 503 }));
    vi.stubGlobal("fetch", fetch);
    const onData = vi.fn();
    const onFailure = vi.fn();
    const loader = createPdfRangeLoader({ urls: ["https://files.example/file"], length: 100, onData, onFailure });
    loader.request(0, 4);
    loader.request(4, 8);
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(4), { timeout: 3_000 });
    await vi.waitFor(() => expect(onFailure).toHaveBeenCalledTimes(1));
    fetch.mockImplementation(async (_url, init) => partial(...(init.headers.Range === "bytes=0-3" ? [0, 4] : [4, 8]) as [number, number], 100));
    loader.retry();
    await vi.waitFor(() => expect(onData).toHaveBeenCalledTimes(2));
  });

  it("serves the prefetched final range without another network request", async () => {
    const begin = PDF_RANGE_CHUNK_SIZE * 2;
    const length = begin + 37;
    const fetch = vi.fn().mockResolvedValue(partial(begin, length, length));
    vi.stubGlobal("fetch", fetch);
    const onData = vi.fn();
    const loader = createPdfRangeLoader({ urls: ["mirror"], length, onData, onFailure: vi.fn() });
    loader.prefetchTail(new TextEncoder().encode("%PDF-1.7"));
    loader.request(begin, length);
    await vi.waitFor(() => expect(onData).toHaveBeenCalledWith(begin, new Uint8Array(37)));
    expect(fetch).toHaveBeenCalledTimes(1);
    loader.abort();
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
