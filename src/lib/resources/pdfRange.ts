const RANGE_TIMEOUT_MS = 7_000;
const MAX_CONCURRENT_RANGES = 3;

type Range = { begin: number; end: number };

export async function fetchPdfRange(
  url: string,
  { begin, end }: Range,
  length: number,
  signal: AbortSignal,
): Promise<Uint8Array> {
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
  const keyFor = ({ begin, end }: Range) => `${begin}:${end}`;

  function abort() {
    controller.abort();
    queued.length = 0;
    pending.clear();
  }

  async function deliver(range: Range) {
    const start = preferred;
    // Try every origin once, then retry the original origin once.
    for (let offset = 0; offset <= urls.length && !controller.signal.aborted; offset++) {
      const index = (start + offset) % urls.length;
      const url = urls[index];
      if (!url) break;
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(RANGE_TIMEOUT_MS)]);
      let bytes: Uint8Array;
      try {
        bytes = await fetchPdfRange(url, range, length, signal);
      } catch {
        continue;
      }
      if (controller.signal.aborted) return;
      preferred = index;
      onData(range.begin, bytes);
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
