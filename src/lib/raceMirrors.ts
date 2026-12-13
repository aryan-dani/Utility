/** Give the preferred mirror a head start and cancel requests that lose. */
export async function raceMirrors<T>(
  mirrors: readonly string[],
  request: (url: string, signal: AbortSignal) => Promise<T>,
  signal: AbortSignal,
  headStartMs: number,
): Promise<{ value: T; index: number }> {
  signal.throwIfAborted();
  const controller = new AbortController();
  const combined = AbortSignal.any([signal, controller.signal]);
  const startNext: (() => void)[] = [];
  try {
    return await Promise.any(mirrors.map(async (url, index) => {
      if (index > 0) {
        await new Promise<void>((resolve, reject) => {
          const finish = () => {
            clearTimeout(timer);
            combined.removeEventListener("abort", cancel);
            resolve();
          };
          const cancel = () => {
            clearTimeout(timer);
            reject(combined.reason);
          };
          const timer = setTimeout(finish, index * headStartMs);
          startNext[index] = finish;
          combined.addEventListener("abort", cancel, { once: true });
        });
      }
      combined.throwIfAborted();
      try {
        return { value: await request(url, combined), index };
      } catch (error) {
        startNext[index + 1]?.();
        throw error;
      }
    }));
  } finally {
    controller.abort();
  }
}
