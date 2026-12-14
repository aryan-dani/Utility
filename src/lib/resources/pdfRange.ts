import { readMaterial, storeMaterial } from "./deviceCache";
import { raceMirrors } from "@/lib/raceMirrors";

const RANGE_TIMEOUT_MS = 7_000;
const RANGE_HEDGE_MS = 700;
const MAX_CONCURRENT_RANGES = 3;
export const PDF_RANGE_CHUNK_SIZE = 256 * 1024;

function rangeKey(url: string, begin: number, end: number, length: number | null) {
  const path = url.match(/\/r\/[\w-]+\/[a-f0-9]{32}\.pdf$/)?.[0];
  return path && length ? `range:${path}:${length}:${begin}:${end}` : null;
}

type Range = { begin: number; end: number };

export function pdfTailRange(prefix: Uint8Array, length: number): Range | null {
  if (length <= PDF_RANGE_CHUNK_SIZE || new TextDecoder().decode(prefix.subarray(0, 1024)).includes("/Linearized")) return null;
  return { begin: Math.floor((length - 1) / PDF_RANGE_CHUNK_SIZE) * PDF_RANGE_CHUNK_SIZE, end: length };
}

/** The first request supplies both the PDF header and its length. */
export async function readPdfPrefix(urls: string[], knownLength: number | null, signal: AbortSignal) {
  const size = Math.min(knownLength || PDF_RANGE_CHUNK_SIZE, PDF_RANGE_CHUNK_SIZE);
  const key = rangeKey(urls[0] || "", 0, size, knownLength);
  if (key && knownLength) {
    const cached = await readMaterial<Uint8Array>(key);
    signal.throwIfAborted();
    if (cached instanceof Uint8Array && cached.byteLength === size) return { data: cached, length: knownLength, urls };
  }
  const { value, index } = await raceMirrors(urls, async (url, requestSignal) => {
    const response = await fetch(url, {
      headers: { Range: `bytes=0-${size - 1}` },
      credentials: "omit",
      signal: requestSignal,
    });
    const range = /^bytes 0-(\d+)\/(\d+)$/.exec(response.headers.get("Content-Range") ?? "");
    const length = Number(range?.[2]);
    if (response.status !== 206 || !Number.isSafeInteger(length) || length < 1 ||
        (knownLength && length !== knownLength) || Number(range?.[1]) + 1 !== Math.min(size, length)) {
      void response.body?.cancel().catch(() => {});
      throw new Error("Unexpected PDF prefix");
    }
    const data = new Uint8Array(await response.arrayBuffer());
    if (data.byteLength !== Math.min(size, length)) throw new Error("Incomplete PDF prefix");
    return { length, data };
  }, AbortSignal.any([signal, AbortSignal.timeout(RANGE_TIMEOUT_MS)]), RANGE_HEDGE_MS);
  if (key) void storeMaterial("ranges", key, value.data);
  return { ...value, urls: [urls[index], ...urls.filter((_, candidate) => candidate !== index)] };
}

export async function fetchPdfRange(
  url: string,
  { begin, end }: Range,
  length: number,
  signal: AbortSignal,
): Promise<Uint8Array> {
  const key = rangeKey(url, begin, end, length);
  if (key) {
    const cached = await readMaterial<Uint8Array>(key);
    signal.throwIfAborted();
    if (cached instanceof Uint8Array && cached.byteLength === end - begin) return cached;
  }
  const response = await fetch(url, {
    headers: { Range: `bytes=${begin}-${end - 1}` },
    mode: "cors",
    credentials: "omit",
    signal,
  });
  const expectedRange = `bytes ${begin}-${end - 1}/${length}`;
  if (response.status !== 206 || response.headers.get("Content-Range") !== expectedRange) {
    await response.body?.cancel();
    throw new Error("Unexpected PDF range");
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.byteLength !== end - begin) throw new Error("Incomplete PDF range");
  if (key) void storeMaterial("ranges", key, bytes);
  return bytes;
}

export function createPdfRangeLoader({
  urls,
  length,
  onData,
  onFailure,
}: {
  urls: readonly string[];
  length: number;
  onData: (begin: number, data: Uint8Array) => void;
  onFailure: () => void;
}) {
  const controller = new AbortController();
  const queued: Range[] = [];
  const pending = new Set<string>();
  let active = 0;
  let preferred = 0;
  let warm: { key: string; data: Promise<Uint8Array | null> } | undefined;
  const keyFor = ({ begin, end }: Range) => `${begin}:${end}`;

  function abort() {
    controller.abort();
    queued.length = 0;
    pending.clear();
    warm = undefined;
  }

  async function deliver(range: Range) {
    if (warm?.key === keyFor(range)) {
      const data = await warm.data;
      warm = undefined;
      if (controller.signal.aborted) return;
      if (data) {
        onData(range.begin, data);
        return;
      }
    }
    const start = preferred;
    const ordered = [...urls.slice(start), ...urls.slice(0, start)];
    // Retry the preferred origin once if all mirrors fail.
    for (const mirrors of [ordered, ordered.slice(0, 1)]) {
      if (controller.signal.aborted || !mirrors.length) break;
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(RANGE_TIMEOUT_MS)]);
      let result;
      try {
        result = await raceMirrors(mirrors, (url, attempt) => fetchPdfRange(url, range, length, attempt), signal, RANGE_HEDGE_MS);
      } catch {
        continue;
      }
      if (controller.signal.aborted) return;
      preferred = (start + result.index) % urls.length;
      onData(range.begin, result.value);
      return;
    }
    if (!controller.signal.aborted) {
      abort();
      onFailure();
    }
  }

  function pump() {
    while (!controller.signal.aborted && active < MAX_CONCURRENT_RANGES && queued.length > 0) {
      const range = queued.shift()!;
      active++;
      void deliver(range).finally(() => {
        pending.delete(keyFor(range));
        active--;
        pump();
      });
    }
  }

  return {
    prefetchTail(prefix: Uint8Array) {
      const range = pdfTailRange(prefix, length);
      if (!range || !urls[0] || controller.signal.aborted) return;
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(RANGE_HEDGE_MS)]);
      warm = { key: keyFor(range), data: fetchPdfRange(urls[0], range, length, signal).catch(() => null) };
    },
    request(begin: number, end: number) {
      if (controller.signal.aborted) return;
      const range = { begin, end };
      const key = keyFor(range);
      if (pending.has(key)) return;
      pending.add(key);
      queued.push(range);
      pump();
    },
    abort,
  };
}
