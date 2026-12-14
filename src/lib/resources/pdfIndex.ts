export type PdfTextItem = { str?: string };

export type PdfTextPage = {
  getTextContent: () => Promise<{ items: ReadonlyArray<PdfTextItem | object> }>;
};

export type PdfTextDocument = {
  numPages: number;
  getPage: (pageNumber: number) => Promise<PdfTextPage>;
};

function withTimeout<T>(promise: Promise<T>, ms: number, signal?: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error("aborted"));
      return;
    }
    const timer = setTimeout(() => reject(new Error("timeout")), ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new Error("aborted"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
    const finish = (fn: () => void) => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      fn();
    };
    promise.then(
      (value) => finish(() => resolve(value)),
      (error) => finish(() => reject(error)),
    );
  });
}

function pageText(items: ReadonlyArray<PdfTextItem | object>): string {
  return items.map((item) => ("str" in item && item.str ? item.str : "")).join(" ");
}

/**
 * Read each page's text. A page that never returns ends the pass so Find
 * does not stay on "Indexing…" forever.
 */
export async function collectPdfPageText(
  doc: PdfTextDocument,
  options?: {
    signal?: AbortSignal;
    pageTimeoutMs?: number;
    onPage?: (texts: string[]) => void;
  },
): Promise<{ texts: string[]; complete: boolean }> {
  const timeoutMs = options?.pageTimeoutMs ?? 20_000;
  const texts: string[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    if (options?.signal?.aborted) return { texts, complete: false };
    try {
      const page = await withTimeout(doc.getPage(n), timeoutMs, options?.signal);
      const content = await withTimeout(page.getTextContent(), timeoutMs, options?.signal);
      texts[n] = pageText(content.items);
      options?.onPage?.(texts.slice());
    } catch (error) {
      if (options?.signal?.aborted || (error instanceof Error && error.message === "aborted")) {
        return { texts, complete: false };
      }
      texts[n] = "";
      return { texts, complete: false };
    }
  }
  return { texts, complete: true };
}
