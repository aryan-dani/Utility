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
  removeOfflinePdf,
  savePdfOffline,
} from "@/lib/driveFileCache";
import { createPdfRangeLoader, PDF_RANGE_CHUNK_SIZE, readPdfPrefix } from "@/lib/resources/pdfRange";
import { storeMaterial } from "@/lib/resources/deviceCache";
import { loadPdfRuntime } from "@/lib/resources/pdfRuntime";
import { pageAtScrollTop } from "@/lib/pdfPageLayout";
import { collectPdfPageText } from "@/lib/resources/pdfIndex";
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
  readerUrl?: string | null;
  readerBytes?: number;
  /** Drive identifier for matching existing offline copies. */
  driveUrl?: string | null;
  /** Known file size. Lets pdf.js range-read without a full download. */
  byteLength?: number | null;
  /** Saves a copy onto the computer. Separate from Save offline. */
  downloadHref?: string | null;
  contentVersion?: string | null;
  /** 1-based page to restore once the document opens. */
  initialPage?: number | null;
  onReady?: () => void;
  onFirstPaint?: () => void;
  onLoadFailure?: () => void;
}

type FindHit = { page: number; snippet: string; occurrence: number };

const BUFFER_PAGES = 3;
/** Matches `mb-4` on painted pages / placeholders. */
const PAGE_GAP_PX = 16;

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
      readerUrl,
      readerBytes,
      driveUrl = null,
      byteLength = null,
      downloadHref = null,
      contentVersion = null,
      initialPage = null,
      onReady,
      onFirstPaint,
      onLoadFailure,
    },
    ref,
  ) {
    const scrollRef = useRef<HTMLDivElement>(null);
    const findInputRef = useRef<HTMLInputElement>(null);
    const genRef = useRef(0);
    const docRef = useRef<PdfDocument | null>(null);
    const onReadyRef = useRef(onReady);
    const onLoadFailureRef = useRef(onLoadFailure);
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
      onLoadFailureRef.current = onLoadFailure;
    }, [onReady, onLoadFailure]);

    const [pdfjs, setPdfjs] = useState<PdfModule | null>(null);
    const [pdf, setPdf] = useState<PdfDocument | null>(null);
    const [paintedDocument, setPaintedDocument] = useState<PdfDocument | null>(null);
    const onPagePaint = useCallback((document: PdfDocument) => {
      setPaintedDocument(document);
      onFirstPaint?.();
    }, [onFirstPaint]);
    const [pageCount, setPageCount] = useState(0);
    const [page, setPage] = useState(1);
    const [scale, setScale] = useState(1);
    const [fit, setFit] = useState<"width" | "page" | null>("width");
    const [indexRequested, setIndexRequested] = useState(false);
    const [dimensions, setDimensions] = useState<{width: number; height: number} | null>(null);

    useEffect(() => {
      const root = scrollRef.current;
      if (!root || !dimensions || !fit) return;
      const observer = new ResizeObserver(([entry]) => {
        const { width, height } = entry.contentRect;
        if (!width || !height) return;
        const byWidth = (width - 2) / dimensions.width;
        const byHeight = (height - 2) / dimensions.height;
        setScale(Math.max(.05, Math.min(3, byWidth, fit === "page" ? byHeight : 1.7)));
      });
      observer.observe(root);
      return () => observer.disconnect();
    }, [dimensions, fit]);
    const [failure, setFailure] = useState<string | null>(null);
    const [interrupted, setInterrupted] = useState(false);
    const resumeRangesRef = useRef<() => void>(() => {});
    const [loading, setLoading] = useState(true);
    const [textReady, setTextReady] = useState(false);
    const [indexFailed, setIndexFailed] = useState(false);
    const [heights, setHeights] = useState<Record<number, number>>({});
    const [visible, setVisible] = useState<Set<number>>(() => new Set([1, 2, 3, 4]));
    const [retry, setRetry] = useState(0);
    const [offlineStatus, setOfflineStatus] = useState<"idle" | "saving" | "saved" | "failed">("idle");
    const downloadControllerRef = useRef<AbortController | null>(null);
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
      const controller = new AbortController();
      let task: ReturnType<PdfModule["getDocument"]> | undefined;
      let rangeLoader: ReturnType<typeof createPdfRangeLoader> | undefined;
      let opened = false;
      const fail = (error?: unknown) => {
        if (cancelled || gen !== genRef.current) return;
        setPdf(null);
        setFailure(
          (error as Error | undefined)?.name === "InvalidPDFException"
            ? "The file looks damaged."
            : navigator.onLine === false
              ? "You’re offline. Reconnect, then try again."
              : "The file server did not respond.",
        );
        setLoading(false);
        onLoadFailureRef.current?.();
      };
      resumeRangesRef.current = () => {
        setInterrupted(false);
        rangeLoader?.retry();
      };
      anchorPageRef.current = null;
      suppressProgressRef.current = false;

      queueMicrotask(() => {
        if (cancelled) return;
        setLoading(true);
        setFailure(null);
        setInterrupted(false);
        setOfflineStatus("idle");
        setTextReady(false);
        setIndexFailed(false);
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
          const cacheId = driveIdFromDownloadUrl(driveUrl || "") || driveId;
          const [mod, source] = await Promise.all([loadPdfRuntime(), (async () => {
            const cached = await matchCachedDriveFile(cacheId, contentVersion).catch(() => null);
            if (cached && cached.size > 0 && (!byteLength || cached.size === byteLength)) {
              return { cached: true, data: new Uint8Array(await cached.arrayBuffer()) } as const;
            }
            if (readerUrl && readerBytes && retry === 0) {
              try {
                const urls = preferredPdfRangeUrls({ filesUrl: readerUrl });
                const prefix = await readPdfPrefix(urls, readerBytes, controller.signal);
                return { cached: false, ...prefix } as const;
              } catch (error) {
                controller.signal.throwIfAborted();
                // A silent server will not answer for the original either.
                if ((error as Error)?.name === "TimeoutError") throw error;
                // The original remains available while a new derivative propagates.
              }
            }
            const prefix = await readPdfPrefix(preferredPdfRangeUrls({ filesUrl: sourceUrl }), byteLength, controller.signal);
            return { cached: false, ...prefix } as const;
          })()]);
          if (cancelled) return;
          if (source.cached || source.data.byteLength === source.length) {
            task = mod.getDocument({ data: source.data });
            if (source.cached) setOfflineStatus("saved");
          } else {
            const { length, urls, data } = source;
            const transport = new mod.PDFDataRangeTransport(length, data);
            rangeLoader = createPdfRangeLoader({
              urls,
              length,
              onData: (begin, bytes) => transport.onDataRange(begin, bytes),
              onFailure: () => {
                // Keep the pages already on screen; only an unopened document fails outright.
                if (opened) {
                  if (!cancelled) setInterrupted(true);
                  return;
                }
                fail();
                void task?.destroy().catch(() => {});
              },
            });
            transport.requestDataRange = rangeLoader.request;
            transport.abort = rangeLoader.abort;
            rangeLoader.prefetchTail(data);
            task = mod.getDocument({
              range: transport,
              length,
              disableAutoFetch: true,
              disableStream: true,
              rangeChunkSize: PDF_RANGE_CHUNK_SIZE,
            });
          }
          const doc = await task.promise;
          if (cancelled || gen !== genRef.current) return;
          docRef.current = doc;
          setPdfjs(mod);


          const resume =
            initialPage && initialPage > 1
              ? Math.min(doc.numPages, Math.max(1, Math.floor(initialPage)))
              : 1;
          const target = await doc.getPage(resume);
          if (cancelled || gen !== genRef.current) return;
          const viewport = target.getViewport({ scale: 1 });
          const root = scrollRef.current;
          if (root && root.clientWidth) {
            const style = getComputedStyle(root);
            const available = root.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
            setScale(Math.min(1.7, (available - 2) / viewport.width));
          }
          setDimensions(viewport);
          setPdf(doc);
          setPageCount(doc.numPages);
          setPage(resume);
          setJumpValue(String(resume));
          setVisible(visibleWindow(resume, doc.numPages));
          setLoading(false);
          opened = true;
          onReadyRef.current?.();
          // Let the target page mount before adjusting the scroll position.
          await new Promise((r) => requestAnimationFrame(() => r(undefined)));
          if (cancelled || gen !== genRef.current) return;

          if (resume > 1) {
            // Defer until slots exist in the DOM.
            requestAnimationFrame(() => {
              if (cancelled || gen !== genRef.current) return;
              lockToPageRef.current(resume);
            });
          }

        } catch (error) {
          fail(error);
        }
      })();

      return () => {
        cancelled = true;
        controller.abort();
        rangeLoader?.abort();
        downloadControllerRef.current?.abort();
        if (anchorClearTimerRef.current != null) {
          window.clearTimeout(anchorClearTimerRef.current);
          anchorClearTimerRef.current = null;
        }
        docRef.current = null;
        void task?.destroy().catch(() => {});
      };
    }, [driveId, ext, sourceUrl, readerUrl, readerBytes, driveUrl, byteLength, initialPage, contentVersion, retry]);

    useEffect(() => {
      if (!interrupted) return;
      const resume = () => resumeRangesRef.current();
      window.addEventListener("online", resume);
      return () => window.removeEventListener("online", resume);
    }, [interrupted]);

    // Find is the only action requiring every page.
    useEffect(() => {
      if (!pdf || !indexRequested) return;
      let cancelled = false;
      const signal = new AbortController();
      void collectPdfPageText(pdf, {
        signal: signal.signal,
        onPage: (texts) => {
          if (!cancelled) setPageTexts(texts);
        },
      }).then((result) => {
        if (cancelled) return;
        setPageTexts(result.texts);
        if (result.complete) setTextReady(true);
        else setIndexFailed(true);
      });
      return () => {
        cancelled = true;
        signal.abort();
      };
    }, [pdf, indexRequested]);

    async function saveOffline() {
      if (!sourceUrl || downloadControllerRef.current) return;
      const controller = new AbortController();
      downloadControllerRef.current = controller;
      setOfflineStatus("saving");
      try {
        await savePdfOffline(driveId, sourceUrl, {
          version: contentVersion,
          expectedBytes: byteLength,
          signal: controller.signal,
        });
        if (!controller.signal.aborted) setOfflineStatus("saved");
      } catch {
        if (!controller.signal.aborted) setOfflineStatus("failed");
      } finally {
        if (downloadControllerRef.current === controller) downloadControllerRef.current = null;
      }
    }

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

    // Keep a small local preview of the last settled page for the next open.
    useEffect(() => {
      if (!contentVersion || !resourceId || !pdf || paintedDocument !== pdf || page === 1) return;
      const timer = window.setTimeout(() => {
        const source = scrollRef.current?.querySelector<HTMLCanvasElement>(`[data-pdf-slot="${page}"] canvas`);
        if (!source?.width || !source.height) return;
        const thumbnail = document.createElement("canvas");
        const ratio = Math.min(1, 960 / Math.max(source.width, source.height));
        thumbnail.width = source.width * ratio;
        thumbnail.height = source.height * ratio;
        thumbnail.getContext("2d")?.drawImage(source, 0, 0, thumbnail.width, thumbnail.height);
        thumbnail.toBlob((blob) => {
          if (blob) void storeMaterial("previews", `resume:${resourceId}:${contentVersion}:${page}`, blob);
        }, "image/jpeg", .78);
      }, 1200);
      return () => clearTimeout(timer);
    }, [page, pdf, paintedDocument, contentVersion, resourceId, scale]);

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
      setIndexRequested(true);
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
          // A short final page can reach the bottom without reaching the top edge.
          const reachedEnd = root.scrollTop > 0 &&
            root.scrollHeight - root.clientHeight - root.scrollTop <= 1;
          const next = reachedEnd ? pageCount : pageAtScrollTop(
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
      <div className="pdf-workspace relative h-full w-full flex flex-col">
        <PdfToolbar
          title={title}
          page={page}
          pageCount={pageCount}
          jumpValue={jumpValue}
          scale={scale}
          textReady={!indexRequested || textReady}
          indexFailed={indexFailed}
          findDisabled={!pdf}
          onJumpChange={setJumpValue}
          onJumpSubmit={handleJumpSubmit}
          onPageChange={scrollToPage}
          fit={fit}
          onFitChange={setFit}
          onScaleChange={(next) => {
            setFit(null);
            setScale(next);
          }}
          onOpenFind={openFindBar}
          offlineStatus={sourceUrl ? offlineStatus : undefined}
          onSaveOffline={
            sourceUrl
              ? () => {
                  if (offlineStatus === "saving") {
                    downloadControllerRef.current?.abort();
                    setOfflineStatus("idle");
                  } else if (offlineStatus !== "saved") {
                    void saveOffline();
                  }
                }
              : undefined
          }
          onRemoveOffline={() => {
            void removeOfflinePdf(driveId, contentVersion)
              .then(() => setOfflineStatus("idle"))
              .catch(() => setOfflineStatus("failed"));
          }}
          downloadHref={downloadHref || fallbackUrl}
        />

        {findOpen && (
          <PdfFindBar
            inputRef={findInputRef}
            query={findQuery}
            hitIndex={clampedHitIndex}
            hitCount={hits.length}
            indexing={Boolean(pdf) && !textReady && !indexFailed}
            failed={indexFailed}
            onQueryChange={handleFindQueryChange}
            onStepHit={goHit}
            onClose={() => setFindOpen(false)}
          />
        )}

        {interrupted && (
          <div role="status" className="flex items-center justify-center gap-2 px-3 text-sm text-muted">
            Some pages didn’t load.
            <button type="button" className="min-h-11 px-2 underline text-foreground" onClick={() => resumeRangesRef.current()}>
              Try again
            </button>
          </div>
        )}

        <div ref={scrollRef} onDoubleClick={(event) => {
          if (window.getSelection()?.toString()) return;
          if (event.target instanceof HTMLInputElement) return;
          if (fit) {
            setFit(null);
            setScale(Math.min(3, scale * 2));
          } else setFit("width");
        }} className="flex-1 overflow-auto pdf-scroll p-2 sm:p-5">
          {loading && !failure && (
            <div className="flex flex-col items-center justify-center gap-3 py-16 text-muted w-full max-w-sm mx-auto px-4">
              <span className="loading-orb" aria-hidden />
              <p className="text-sm font-medium">Loading PDF…</p>
            </div>
          )}

          {failure && (
            <div className="flex flex-col items-center justify-center gap-3 py-16 text-center text-muted">
              <p role="status" className="text-sm">Could not load this PDF. {failure}</p>
              <button type="button" className="min-h-11 px-3 underline" onClick={() => setRetry((value) => value + 1)}>
                Try again
              </button>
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
              const shouldPaint = paintedDocument === pdf ? visible.has(n) : n === page;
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
                      onPaint={onPagePaint}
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
