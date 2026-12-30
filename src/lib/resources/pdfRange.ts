import { readMaterial, storeMaterial } from "./deviceCache";
import { readBytes, stallTimer } from "./stallTimeout";
import { raceMirrors } from "@/lib/raceMirrors";

const RANGE_STALL_MS = 8_000;
const RANGE_HEDGE_MS = 700;
const RETRY_DELAY_MS = 600;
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

/**
 * Mirrors race only until response headers arrive. Hedging on the whole body
 * would download every range twice on a slow connection.
 */
async function fetchFromMirrors(
  urls: readonly string[],
  header: string,
  expectedBytes: (response: Response) => number,
  signal: AbortSignal,
) {
  let claimed = false;
  const { value, index } = await raceMirrors(urls, async (url, race) => {
    const lose = new AbortController();
    const onLose = () => lose.abort(race.reason);
    race.addEventListener("abort", onLose, { once: true });
    const stall = stallTimer(AbortSignal.any([signal, lose.signal]), RANGE_STALL_MS);
    let response: Response | undefined;
    try {
      response = await fetch(url, { headers: { Range: header }, mode: "cors", credentials: "omit", signal: stall.signal });
      const expected = expectedBytes(response);
      if (claimed) throw new Error("A faster mirror answered first");
      claimed = true;
      stall.touch();
      return { response, expected, stall };
    } catch (error) {
      stall.clear();
      void response?.body?.cancel().catch(() => {});
      throw error;
    } finally {
      race.removeEventListener("abort", onLose);
    }
  }, signal, RANGE_HEDGE_MS);
  try {
    const data = await readBytes(value.response, value.expected, value.stall.touch);
    if (data.byteLength !== value.expected) throw new Error("Incomplete PDF range");
    return { data, index, response: value.response };
  } finally {
    value.stall.clear();
  }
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
  const totalLength = (response: Response) => Number(/\/(\d+)$/.exec(response.headers.get("Content-Range") ?? "")?.[1]);
  let result;
  try {
    result = await fetchFromMirrors(urls, `bytes=0-${size - 1}`, (response) => {
      const range = /^bytes 0-(\d+)\/(\d+)$/.exec(response.headers.get("Content-Range") ?? "");
      const length = Number(range?.[2]);
      if (response.status !== 206 || !Number.isSafeInteger(length) || length < 1 ||
          (knownLength && length !== knownLength) || Number(range?.[1]) + 1 !== Math.min(size, length)) {
        throw new Error("Unexpected PDF prefix");
      }
      return Math.min(size, length);
    }, signal);
  } catch (error) {
    signal.throwIfAborted();
    const causes = error instanceof AggregateError ? error.errors : [error];
    throw causes.every((cause) => (cause as Error)?.name === "TimeoutError") ? causes[0] : error;
  }
  const { data, index, response } = result;
  if (key) void storeMaterial("ranges", key, data);
  return { data, length: totalLength(response), urls: [urls[index], ...urls.filter((_, candidate) => candidate !== index)] };
}

async function fetchRangeFromMirrors(
  urls: readonly string[],
  { begin, end }: Range,
  length: number,
  signal: AbortSignal,
): Promise<{ data: Uint8Array; index: number }> {
  const key = rangeKey(urls[0], begin, end, length);
  if (key) {
    const cached = await readMaterial<Uint8Array>(key);
    signal.throwIfAborted();
    if (cached instanceof Uint8Array && cached.byteLength === end - begin) return { data: cached, index: 0 };
  }
  const expectedRange = `bytes ${begin}-${end - 1}/${length}`;
  const { data, index } = await fetchFromMirrors(urls, `bytes=${begin}-${end - 1}`, (response) => {
    if (response.status !== 206 || response.headers.get("Content-Range") !== expectedRange) {
      throw new Error("Unexpected PDF range");
    }
    return end - begin;
  }, signal);
  if (key) void storeMaterial("ranges", key, data);
  return { data, index };
}

export async function fetchPdfRange(url: string, range: Range, length: number, signal: AbortSignal) {
  return (await fetchRangeFromMirrors([url], range, length, signal)).data;
}

function pause(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve) => {
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal.addEventListener("abort", done, { once: true });
  });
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
  /** Called once per interruption. The failed ranges wait for `retry()`. */
  onFailure: () => void;
}) {
  const controller = new AbortController();
  const queued: Range[] = [];
  const failed: Range[] = [];
  const pending = new Set<string>();
  let active = 0;
  let preferred = 0;
  let warm: { key: string; data: Promise<Uint8Array | null> } | undefined;
  const keyFor = ({ begin, end }: Range) => `${begin}:${end}`;

  function abort() {
    controller.abort();
    queued.length = 0;
    failed.length = 0;
    pending.clear();
    warm = undefined;
  }

  function accept(range: Range, data: Uint8Array) {
    pending.delete(keyFor(range));
    onData(range.begin, data);
  }

  async function deliver(range: Range) {
    if (warm?.key === keyFor(range)) {
      const data = await warm.data;
      warm = undefined;
      if (controller.signal.aborted) return;
      if (data) return accept(range, data);
    }
    const start = preferred;
    const ordered = [...urls.slice(start), ...urls.slice(0, start)];
    // The second pass leads with another mirror in case the first one stalls mid-transfer.
    for (const [pass, mirrors] of [ordered, [...ordered.slice(1), ordered[0]]].entries()) {
      if (pass) await pause(RETRY_DELAY_MS, controller.signal);
      if (controller.signal.aborted) return;
      let result;
      try {
        result = await fetchRangeFromMirrors(mirrors, range, length, controller.signal);
      } catch {
        continue;
      }
      if (controller.signal.aborted) return;
      preferred = (start + pass + result.index) % urls.length;
      return accept(range, result.data);
    }
    if (controller.signal.aborted) return;
    failed.push(range);
    if (failed.length === 1) onFailure();
  }

  function pump() {
    while (!controller.signal.aborted && active < MAX_CONCURRENT_RANGES && queued.length > 0) {
      const range = queued.shift()!;
      active++;
      void deliver(range).finally(() => {
        active--;
        pump();
      });
    }
  }

  return {
    prefetchTail(prefix: Uint8Array) {
      const range = pdfTailRange(prefix, length);
      if (!range || !urls[0] || controller.signal.aborted) return;
      warm = { key: keyFor(range), data: fetchPdfRange(urls[0], range, length, controller.signal).catch(() => null) };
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
    retry() {
      queued.unshift(...failed.splice(0));
      pump();
    },
    abort,
  };
}
