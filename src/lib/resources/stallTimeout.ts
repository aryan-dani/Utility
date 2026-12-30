/** Aborts when nothing has arrived for `ms`, so a slow transfer that is still moving is kept. */
export function stallTimer(parent: AbortSignal, ms: number) {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const clear = () => clearTimeout(timer);
  const touch = () => {
    clear();
    timer = setTimeout(() => controller.abort(new DOMException("Connection stalled", "TimeoutError")), ms);
  };
  touch();
  return { signal: AbortSignal.any([parent, controller.signal]), touch, clear };
}

export async function readBytes(response: Response, limit: number, onChunk: () => void): Promise<Uint8Array> {
  if (!response.body) return new Uint8Array(await response.arrayBuffer());
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    onChunk();
    total += value.byteLength;
    if (total > limit) {
      void reader.cancel().catch(() => {});
      throw new Error("Response too large");
    }
    chunks.push(value);
  }
  const data = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) {
    data.set(chunk, at);
    at += chunk.byteLength;
  }
  return data;
}
