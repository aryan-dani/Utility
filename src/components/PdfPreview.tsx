"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { ExternalLink } from "lucide-react";
import {
  driveIdFromDownloadUrl,
  matchCachedDriveFile,
  storeOpenedDriveFile,
} from "@/lib/driveFileCache";
import { pageAtScrollTop } from "@/lib/pdfPageLayout";
import { preferredPdfRangeUrls } from "@/lib/resources/pdfSource";
import { setReadingProgress } from "@/lib/readingProgress";
import { updateRecentPage } from "@/lib/recentResources";
import { PdfPage, type PdfDocument, type PdfModule } from "@/components/pdf/PdfPage";
import { PdfToolbar } from "@/components/pdf/PdfToolbar";
import { PdfFindBar } from "@/components/pdf/PdfFindBar";

export type PdfPreviewHandle = {
  /** Returns true if find UI was open and is now closed. */
  closeFind: () => boolean;
  openFind: () => void;
  scrollToPage: (page: number) => void;
};

interface PdfPreviewProps {
  driveId: string;
  ext?: string;
  title: string;
  fallbackUrl: string;
  resourceId?: string;
  sourceUrl?: string | null;
  /** Direct Drive download. Tried before the files hosts. */
  driveUrl?: string | null;
  /** Known file size. Lets pdf.js range-read without a full download. */
  byteLength?: number | null;
  /** 1-based page to restore once the document opens. */
  initialPage?: number | null;
  onReady?: () => void;
  onFail?: () => void;
}

type FindHit = { page: number; snippet: string; occurrence: number };

const BUFFER_PAGES = 3;
/** Matches `mb-4` on painted pages / placeholders. */
const PAGE_GAP_PX = 16;

const PDF_WORKER_URL = "/pdf.worker.min.mjs";

let cachedPdfjsModule: PdfModule | null = null;
let workerPrefetched = false;

function prefetchPdfWorker() {
  if (workerPrefetched || typeof document === "undefined") return;
  workerPrefetched = true;
  const link = document.createElement("link");
  link.rel = "preload";
  link.as = "fetch";
  link.href = PDF_WORKER_URL;
  link.crossOrigin = "anonymous";
  document.head.appendChild(link);
}

async function getPdfjs(): Promise<PdfModule> {
  prefetchPdfWorker();
  if (!cachedPdfjsModule) {
    const mod = await import("pdfjs-dist");
    mod.GlobalWorkerOptions.workerSrc = PDF_WORKER_URL;
    cachedPdfjsModule = mod;
  }
  return cachedPdfjsModule;
}

async function probeContentLength(urls: string[]): Promise<number | null> {
  try {
    return await Promise.any(
      urls.map(async (url) => {
        const res = await fetch(url, {
          method: "HEAD",
          mode: "cors",
          credentials: "omit",
          cache: "force-cache",
        });
        if (!res.ok) throw new Error(String(res.status));
        const length = Number(res.headers.get("content-length"));
        if (!Number.isInteger(length) || length <= 0) throw new Error("length");
        return length;
      }),
    );
  } catch {
    return null;
  }
}

/**
 * Fetch only the ranges pdf.js asks for. Tries urls in order and stays on
 * the first host that returns the requested slice.
 */
function openRangedPdf(mod: PdfModule, urls: string[], length: number) {
  let hostIndex = 0;
  let servedUrl = "";
  let anyServed = false;
  const transport = new mod.PDFDataRangeTransport(length, null);
  let task: ReturnType<PdfModule["getDocument"]> | null = null;
  const giveUp = () => {
    if (anyServed) return;
    void task?.destroy().catch(() => {});
  };
  const pull = (begin: number, end: number, index: number, retriesLeft = 1) => {
    const url = urls[index];
    if (!url) {
      if (retriesLeft > 0) pull(begin, end, 0, retriesLeft - 1);
      else giveUp();
      return;
    }
    const expected = end - begin;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25000);
    void fetch(url, {
      headers: { Range: `bytes=${begin}-${end - 1}` },
      mode: "cors",
      credentials: "omit",
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (res) => {
        const got = Number(res.headers.get("content-length"));
        const ranged = res.status === 206 || (res.ok && got === expected);
        if (!ranged) {
          await res.body?.cancel();
          throw new Error(String(res.status));
        }
        const bytes = new Uint8Array(await res.arrayBuffer());
        if (bytes.byteLength === 0) throw new Error("empty");
        clearTimeout(timer);
        hostIndex = index;
        servedUrl = url;
        anyServed = true;
        transport.onDataRange(begin, bytes);
      })
      .catch(() => {
        clearTimeout(timer);
        if (index < urls.length - 1) pull(begin, end, index + 1, retriesLeft);
        else if (retriesLeft > 0) pull(begin, end, 0, retriesLeft - 1);
        else giveUp();
      });
  };
  transport.requestDataRange = (begin, end) => {
    pull(begin, end, hostIndex);
  };
  task = mod.getDocument({
    range: transport,
    length,
    disableAutoFetch: true,
    disableStream: true,
    rangeChunkSize: 65536,
  });
  return {
    servedUrl: () => servedUrl,
    task,
  };
}

function visibleWindow(center: number, pageCount: number): Set<number> {
  const start = Math.max(1, center - BUFFER_PAGES);
  const end = Math.min(pageCount, center + BUFFER_PAGES);
  const next = new Set<number>();
  for (let i = start; i <= end; i++) next.add(i);
  return next;
}

const PdfPreview = forwardRef<PdfPreviewHandle, PdfPreviewProps>(
  function PdfPreview(
    {
      driveId,
      ext = "pdf",
      title,
      fallbackUrl,
      resourceId,
      sourceUrl,
      driveUrl = null,
      byteLength = null,
      initialPage = null,
      onReady,
      onFail,
    },
    ref,
  ) {
    const scrollRef = useRef<HTMLDivElement>(null);
    const findInputRef = useRef<HTMLInputElement>(null);
    const genRef = useRef(0);
    const docRef = useRef<PdfDocument | null>(null);
    const onReadyRef = useRef(onReady);
    const onFailRef = useRef(onFail);
    /** While set, scroll is locked to this page index through height settle. */
    const anchorPageRef = useRef<number | null>(null);
    const anchorGenRef = useRef(0);
    const anchorClearTimerRef = useRef<number | null>(null);
    const heightsRef = useRef<Record<number, number>>({});
    const pageCountRef = useRef(0);
    const resourceIdRef = useRef(resourceId);
    const suppressProgressRef = useRef(false);
    const programmaticScrollRef = useRef(false);

    useEffect(() => {
      onReadyRef.current = onReady;
      onFailRef.current = onFail;
    }, [onReady, onFail]);

    const [pdfjs, setPdfjs] = useState<PdfModule | null>(cachedPdfjsModule);
    const [pdf, setPdf] = useState<PdfDocument | null>(null);
    const [pageCount, setPageCount] = useState(0);
    const [page, setPage] = useState(1);
    const [scale, setScale] = useState(1.15);
    const [failed, setFailed] = useState(false);
    const [loading, setLoading] = useState(true);
    const [textReady, setTextReady] = useState(false);
    const [heights, setHeights] = useState<Record<number, number>>({});
    const [visible, setVisible] = useState<Set<number>>(() => new Set([1, 2, 3, 4]));
    const [findOpen, setFindOpen] = useState(false);
    const [findQuery, setFindQuery] = useState("");
    const [hitIndex, setHitIndex] = useState(0);
    const [jumpValue, setJumpValue] = useState("1");
    const [pageTexts, setPageTexts] = useState<string[]>([]);
    /** Bumped when an anchor releases so progress persistence re-runs. */
    const [progressEpoch, setProgressEpoch] = useState(0);

    heightsRef.current = heights;
    pageCountRef.current = pageCount;
    resourceIdRef.current = resourceId;

    useLayoutEffect(() => {
      if (docRef.current) {
        void docRef.current.destroy().catch(() => {});
        docRef.current = null;
      }
    }, [driveId]);

    const hits = useMemo(() => {
      const q = findQuery.trim().toLowerCase();
      if (!q || pageTexts.length === 0) return [] as FindHit[];
      const found: FindHit[] = [];
      pageTexts.forEach((text, pageNum) => {
        if (!text) return;
        const lower = text.toLowerCase();
        let from = 0;
        let occurrence = 0;
        while (found.length < 200) {
          const at = lower.indexOf(q, from);
          if (at < 0) break;
          found.push({
            page: pageNum,
            snippet: text.slice(Math.max(0, at - 24), at + q.length + 24),
            occurrence,
          });
          occurrence += 1;
          from = at + q.length;
        }
      });
      return found;
    }, [findQuery, pageTexts]);

    const clampedHitIndex = hits.length > 0 ? Math.min(hitIndex, hits.length - 1) : 0;
    const activeHit = hits[clampedHitIndex] ?? null;
    const activeOccurrenceOnPage = activeHit ? activeHit.occurrence : -1;

    const applyScrollToPage = useCallback((n: number, behavior: ScrollBehavior = "auto") => {
      const root = scrollRef.current;
      if (!root) return;
      const el = root.querySelector(`[data-pdf-slot="${n}"]`) as HTMLElement | null;
      if (!el) return;
      const top =
        el.getBoundingClientRect().top -
        root.getBoundingClientRect().top +
        root.scrollTop;
      programmaticScrollRef.current = true;
      root.scrollTo({ top: Math.max(0, top), behavior });
      window.requestAnimationFrame(() => {
        programmaticScrollRef.current = false;
      });
    }, []);

    const releaseAnchor = useCallback(
      (opts?: { persistPage?: number | null }) => {
        const persistPage = opts?.persistPage;
        anchorPageRef.current = null;
        suppressProgressRef.current = false;
        if (anchorClearTimerRef.current != null) {
          window.clearTimeout(anchorClearTimerRef.current);
          anchorClearTimerRef.current = null;
        }
        const rid = resourceIdRef.current;
        if (rid && persistPage != null && persistPage > 0) {
          setReadingProgress(rid, persistPage);
          updateRecentPage(rid, persistPage);
        }
        setProgressEpoch((n) => n + 1);
      },
      [],
    );

    const settleAnchorRef = useRef<() => boolean>(() => false);

    const lockToPage = useCallback(
      (n: number, opts?: { smooth?: boolean }) => {
        const count = pageCountRef.current;
        if (count <= 0) return;
        const target = Math.min(count, Math.max(1, n));
        const gen = ++anchorGenRef.current;
        // Never persist progress while heights are still settling under an anchor.
        suppressProgressRef.current = true;
        anchorPageRef.current = target;
        setVisible(visibleWindow(target, count));
        setPage(target);
        setJumpValue(String(target));

        const behavior: ScrollBehavior = opts?.smooth ? "smooth" : "auto";

        const settleIfReady = () => {
          if (gen !== anchorGenRef.current || anchorPageRef.current !== target) {
            return false;
          }
          const win = visibleWindow(target, pageCountRef.current);
          const measured = heightsRef.current;
          for (const p of win) {
            if (measured[p] == null) return false;
          }
          applyScrollToPage(target, "auto");
          releaseAnchor({ persistPage: target });
          return true;
        };
        settleAnchorRef.current = settleIfReady;

        // Double rAF: wait for the expanded virtual window to commit before measuring.
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            if (gen !== anchorGenRef.current) return;
            applyScrollToPage(target, behavior);
            settleIfReady();
          });
        });

        if (anchorClearTimerRef.current != null) {
          window.clearTimeout(anchorClearTimerRef.current);
        }
        // Safety: don't hold forever if a page never reports height.
        anchorClearTimerRef.current = window.setTimeout(() => {
          if (gen !== anchorGenRef.current || anchorPageRef.current !== target) {
            return;
          }
          applyScrollToPage(target, "auto");
          releaseAnchor({ persistPage: target });
        }, 2000);
      },
      [applyScrollToPage, releaseAnchor],
    );
    const lockToPageRef = useRef(lockToPage);
    lockToPageRef.current = lockToPage;

    useEffect(() => {
      const gen = ++genRef.current;
      let cancelled = false;
      anchorPageRef.current = null;
      suppressProgressRef.current = false;

      queueMicrotask(() => {
        if (cancelled) return;
        setLoading(true);
        setFailed(false);
        setTextReady(false);
        setPdf(null);
        setPageCount(0);
        setPage(1);
        setJumpValue("1");
        setHeights({});
        setVisible(new Set([1, 2, 3, 4]));
        setHitIndex(0);
        setPageTexts([]);
      });

      (async () => {
        try {
          const mod = await getPdfjs();
          let doc: PdfDocument | null = null;
          let servedUrl = "";
          const cacheId = driveIdFromDownloadUrl(driveUrl || "") || driveId;
          if (cacheId) {
            const cached = await matchCachedDriveFile(cacheId);
            const complete =
              !!cached &&
              cached.size > 0 &&
              (!byteLength || cached.size === byteLength);
            if (complete && cached) {
              const data = await cached.arrayBuffer();
              if (cancelled || gen !== genRef.current) return;
              doc = await mod.getDocument({ data }).promise;
            }
          }
          if (!doc) {
            const urls = preferredPdfRangeUrls({
              driveUrl,
              filesUrl: sourceUrl,
            });
            if (urls.length > 0) {
              const length =
                byteLength && byteLength > 0
                  ? byteLength
                  : await probeContentLength(urls);
              if (length) {
                try {
                  const opened = openRangedPdf(mod, urls, length);
                  doc = await opened.task.promise;
                  servedUrl = opened.servedUrl();
                } catch {
                  doc = null;
                }
              }
            }
          }
          if (!doc) throw new Error("not cached");
          if (cacheId && servedUrl) {
            void storeOpenedDriveFile(cacheId, servedUrl, byteLength).catch(() => {});
          }
          if (cancelled || gen !== genRef.current) {
            void doc.destroy().catch(() => {});
            return;
          }
          docRef.current = doc;
          setPdfjs(mod);
          setPdf(doc);
          setPageCount(doc.numPages);

          const resume =
            initialPage && initialPage > 1
              ? Math.min(doc.numPages, Math.max(1, Math.floor(initialPage)))
              : 1;
          setPage(resume);
          setJumpValue(String(resume));
          setVisible(visibleWindow(resume, doc.numPages));
          setLoading(false);
          onReadyRef.current?.();
          // Let page 1 take the worker before the rest of the file is indexed.
          await new Promise((r) => requestAnimationFrame(() => r(undefined)));
          if (cancelled || gen !== genRef.current) return;

          if (resume > 1) {
            // Defer until slots exist in the DOM.
            requestAnimationFrame(() => {
              if (cancelled || gen !== genRef.current) return;
              lockToPageRef.current(resume);
            });
          }

          // Extract text incrementally in small yielded chunks so first-page interaction stays smooth.
          const texts: string[] = [];
          const BATCH = 4;
          for (let i = 1; i <= doc.numPages; i += BATCH) {
            if (cancelled || gen !== genRef.current) return;
            const end = Math.min(doc.numPages, i + BATCH - 1);
            await Promise.all(
              Array.from({ length: end - i + 1 }, async (_, offset) => {
                const pageNum = i + offset;
                const p = await doc.getPage(pageNum);
                const tc = await p.getTextContent();
                texts[pageNum] = tc.items
                  .map((item) => ("str" in item ? item.str : ""))
                  .join(" ");
              }),
            );
            if (cancelled || gen !== genRef.current) return;
            // Flush snapshots periodically so Cmd+F returns hits as indexing finishes.
            if (i === 1 || end === doc.numPages || end % 20 === 0) {
              setPageTexts(texts.slice());
            }
            await new Promise((r) => setTimeout(r, 0));
          }
          if (cancelled || gen !== genRef.current) return;
          setTextReady(true);
        } catch {
          if (cancelled) return;
          if (gen === genRef.current) {
            setFailed(true);
            setLoading(false);
            onFailRef.current?.();
          }
        }
      })();

      return () => {
        cancelled = true;
        if (anchorClearTimerRef.current != null) {
          window.clearTimeout(anchorClearTimerRef.current);
          anchorClearTimerRef.current = null;
        }
        if (docRef.current) {
          void docRef.current.destroy().catch(() => {});
          docRef.current = null;
        }
      };
    }, [driveId, ext, sourceUrl, driveUrl, byteLength, initialPage]);

    const onHeight = useCallback(
      (pageNum: number, height: number) => {
        setHeights((prev) => {
          if (prev[pageNum] === height) return prev;
          const next = { ...prev, [pageNum]: height };
          // Eagerly mirror so settleIfReady can see this height before paint.
          heightsRef.current = next;
          return next;
        });
        // Re-pin while placeholders swap for real page metrics — this is the
        // main cure for "refresh on 64, land on 81".
        const anchor = anchorPageRef.current;
        if (anchor == null) return;
        requestAnimationFrame(() => {
          if (anchorPageRef.current !== anchor) return;
          if (settleAnchorRef.current()) return;
          applyScrollToPage(anchor, "auto");
        });
      },
      [applyScrollToPage],
    );

    const estimatedHeight = useMemo(() => {
      const vals = Object.values(heights);
      if (vals.length === 0) return 900;
      return vals.reduce((a, b) => a + b, 0) / vals.length;
    }, [heights]);

    const scrollToPage = useCallback(
      (n: number) => {
        lockToPage(n, { smooth: true });
      },
      [lockToPage],
    );

    // Zoom changes every page's painted height — re-pin so we don't drift.
    const scaleBootRef = useRef(true);
    useEffect(() => {
      if (scaleBootRef.current) {
        scaleBootRef.current = false;
        return;
      }
      if (!pdf || pageCount === 0) return;
      lockToPage(page);
      // Intentionally depends on scale only; page is read from the latest render.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [scale]);

    const activeHitKey = activeHit
      ? `${activeHit.page}:${activeHit.occurrence}`
      : "";
    useEffect(() => {
      if (!activeHit) return;
      lockToPage(activeHit.page, { smooth: true });
      // Only re-anchor when the active match identity changes.
      // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed by activeHitKey
    }, [activeHitKey, lockToPage]);

    const openFindBar = useCallback(() => {
      if (!pdf) return;
      setFindOpen(true);
      requestAnimationFrame(() => findInputRef.current?.focus({ preventScroll: true }));
    }, [pdf]);

    useImperativeHandle(
      ref,
      () => ({
        closeFind: () => {
          if (!findOpen) return false;
          setFindOpen(false);
          return true;
        },
        openFind: openFindBar,
        scrollToPage,
      }),
      [findOpen, openFindBar, scrollToPage],
    );

    // Expand the paint window from intersecting slots only — never trust IO for
    // the "current page" number (ratios drift while heights settle).
    useEffect(() => {
      const root = scrollRef.current;
      if (!root || pageCount === 0) return;

      const intersecting = new Set<number>();

      const observer = new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            const num = Number((e.target as HTMLElement).dataset.pdfSlot);
            if (!num) continue;
            if (e.isIntersecting) intersecting.add(num);
            else intersecting.delete(num);
          }

          if (anchorPageRef.current != null) {
            setVisible(visibleWindow(anchorPageRef.current, pageCount));
            return;
          }

          if (intersecting.size === 0) return;
          let minPage = pageCount;
          let maxPage = 1;
          for (const num of intersecting) {
            if (num < minPage) minPage = num;
            if (num > maxPage) maxPage = num;
          }
          const start = Math.max(1, minPage - BUFFER_PAGES);
          const end = Math.min(pageCount, maxPage + BUFFER_PAGES);
          setVisible((prev) => {
            const nextSize = end - start + 1;
            let unchanged = prev.size === nextSize;
            if (unchanged) {
              for (let i = start; i <= end; i++) {
                if (!prev.has(i)) {
                  unchanged = false;
                  break;
                }
              }
            }
            if (unchanged) return prev;
            const next = new Set<number>();
            for (let i = start; i <= end; i++) next.add(i);
            return next;
          });
        },
        { root, threshold: [0.02, 0.25] },
      );

      const nodes = root.querySelectorAll("[data-pdf-slot]");
      nodes.forEach((n) => observer.observe(n));
      return () => observer.disconnect();
    }, [pageCount, pdf]);

    // Derive current page from scroll position + measured heights.
    useEffect(() => {
      const root = scrollRef.current;
      if (!root || pageCount === 0) return;

      let raf = 0;
      const onScroll = () => {
        if (raf) return;
        raf = window.requestAnimationFrame(() => {
          raf = 0;
          // User scrolled during an anchor window — cancel snap-back.
          if (anchorPageRef.current != null && !programmaticScrollRef.current) {
            releaseAnchor({ persistPage: null });
          } else if (anchorPageRef.current != null) {
            return;
          }
          const next = pageAtScrollTop(
            root.scrollTop,
            pageCount,
            heightsRef.current,
            estimatedHeight,
            PAGE_GAP_PX,
          );
          setPage((prev) => (prev === next ? prev : next));
          setJumpValue((prev) => (prev === String(next) ? prev : String(next)));
        });
      };

      root.addEventListener("scroll", onScroll, { passive: true });
      return () => {
        root.removeEventListener("scroll", onScroll);
        if (raf) window.cancelAnimationFrame(raf);
      };
    }, [pageCount, pdf, estimatedHeight, releaseAnchor]);

    useEffect(() => {
      if (!resourceId || page < 1) return;
      if (suppressProgressRef.current || anchorPageRef.current != null) return;
      const timer = window.setTimeout(() => {
        if (suppressProgressRef.current || anchorPageRef.current != null) return;
        setReadingProgress(resourceId, page);
        updateRecentPage(resourceId, page);
      }, 400);
      return () => window.clearTimeout(timer);
    }, [resourceId, page, progressEpoch]);

    const goHit = useCallback(
      (dir: number) => {
        if (hits.length === 0) return;
        const next = (clampedHitIndex + dir + hits.length) % hits.length;
        setHitIndex(next);
      },
      [hits, clampedHitIndex],
    );

    const handleFindQueryChange = useCallback((next: string) => {
      setFindQuery(next);
      setHitIndex(0);
    }, []);

    useEffect(() => {
      function onKey(e: KeyboardEvent) {
        const mod = e.ctrlKey || e.metaKey;
        if (mod && e.key.toLowerCase() === "f") {
          e.preventDefault();
          e.stopPropagation();
          openFindBar();
        }
      }
      window.addEventListener("keydown", onKey, true);
      return () => window.removeEventListener("keydown", onKey, true);
    }, [openFindBar]);

    const handleJumpSubmit = useCallback(() => {
      const n = Math.min(pageCount, Math.max(1, Number(jumpValue) || 1));
      lockToPage(n, { smooth: true });
    }, [pageCount, jumpValue, lockToPage]);

    return (
      <div className="relative h-full w-full flex flex-col bg-background">
        <PdfToolbar
          title={title}
          page={page}
          pageCount={pageCount}
          jumpValue={jumpValue}
          scale={scale}
          textReady={textReady}
          findDisabled={!pdf}
          onJumpChange={setJumpValue}
          onJumpSubmit={handleJumpSubmit}
          onPageChange={scrollToPage}
          onScaleChange={setScale}
          onOpenFind={openFindBar}
        />

        {findOpen && (
          <PdfFindBar
            inputRef={findInputRef}
            query={findQuery}
            hitIndex={clampedHitIndex}
            hitCount={hits.length}
            indexing={!textReady}
            onQueryChange={handleFindQueryChange}
            onStepHit={goHit}
            onClose={() => setFindOpen(false)}
          />
        )}

        <div ref={scrollRef} className="flex-1 overflow-auto pdf-scroll p-4 sm:p-6">
          {loading && !failed && (
            <div className="flex flex-col items-center justify-center gap-3 py-16 text-muted w-full max-w-sm mx-auto px-4">
              <span className="loading-orb" aria-hidden />
              <p className="text-sm font-medium">Loading PDF…</p>
            </div>
          )}

          {failed && (
            <div className="flex flex-col items-center justify-center gap-3 py-16 text-center text-muted">
              <p className="text-sm">Could not render this PDF in-app.</p>
              <a
                href={fallbackUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-foreground underline underline-offset-4 text-sm inline-flex items-center gap-1 font-semibold"
              >
                Open on Drive <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          )}

          {pdf &&
            pdfjs &&
            Array.from({ length: pageCount }, (_, i) => i + 1).map((n) => {
              const h = heights[n] ?? estimatedHeight;
              const shouldPaint = visible.has(n);
              return (
                <div
                  key={n}
                  data-pdf-slot={n}
                  data-pdf-page={n}
                  style={{ minHeight: shouldPaint ? undefined : h + PAGE_GAP_PX }}
                >
                  {shouldPaint ? (
                    <PdfPage
                      pdf={pdf}
                      pdfjs={pdfjs}
                      pageNumber={n}
                      scale={scale}
                      findQuery={findQuery}
                      activeOccurrence={
                        activeHit?.page === n ? activeOccurrenceOnPage : -1
                      }
                      onHeight={onHeight}
                    />
                  ) : (
                    <div
                      className="mx-auto mb-4 rounded-lg border border-border bg-surface/40"
                      style={{ height: h }}
                    />
                  )}
                </div>
              );
            })}
        </div>
      </div>
    );
  },
);

export default PdfPreview;
