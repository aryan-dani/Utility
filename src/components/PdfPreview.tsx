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
import { matchCachedDriveFile } from "@/lib/driveFileCache";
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
  onReady?: () => void;
  onFail?: () => void;
}

type FindHit = { page: number; snippet: string; occurrence: number };

const BUFFER_PAGES = 3;

let cachedPdfjsModule: PdfModule | null = null;
async function getPdfjs(): Promise<PdfModule> {
  if (!cachedPdfjsModule) {
    const mod = await import("pdfjs-dist");
    mod.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
    cachedPdfjsModule = mod;
  }
  return cachedPdfjsModule;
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

    useEffect(() => {
      const gen = ++genRef.current;
      let cancelled = false;

      queueMicrotask(() => {
        if (cancelled) return;
        setLoading(true);
        setFailed(false);
        setTextReady(false);
        setPdf(null);
        setPageCount(0);
        setPage(1);
        setJumpValue("1");
        setVisible(new Set([1, 2, 3, 4]));
        setHitIndex(0);
        setPageTexts([]);
      });

      (async () => {
        try {
          const mod = await getPdfjs();
          let data: ArrayBuffer | null = null;
          if (sourceUrl) {
            const res = await fetch(sourceUrl, {
              mode: "cors",
              credentials: "omit",
              cache: "force-cache",
            });
            if (res.ok) {
              data = await res.arrayBuffer();
            }
          }
          if (!data) {
            const blob = await matchCachedDriveFile(driveId);
            if (!blob) throw new Error("not cached");
            data = await blob.arrayBuffer();
          }
          if (cancelled || gen !== genRef.current) return;
          const doc = await mod.getDocument({ data }).promise;
          if (cancelled || gen !== genRef.current) {
            void doc.destroy().catch(() => {});
            return;
          }
          docRef.current = doc;
          setPdfjs(mod);
          setPdf(doc);
          setPageCount(doc.numPages);
          setPage(1);
          setJumpValue("1");
          setVisible(
            new Set(
              Array.from(
                { length: Math.min(4, doc.numPages) },
                (_, i) => i + 1,
              ),
            ),
          );
          setLoading(false);
          // Reveal the PDF viewer immediately once the document opens instead of blocking on all pages.
          onReadyRef.current?.();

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
        if (docRef.current) {
          void docRef.current.destroy().catch(() => {});
          docRef.current = null;
        }
      };
    }, [driveId, ext, sourceUrl]);

    const onHeight = useCallback((pageNum: number, height: number) => {
      setHeights((prev) =>
        prev[pageNum] === height ? prev : { ...prev, [pageNum]: height },
      );
    }, []);

    const estimatedHeight = useMemo(() => {
      const vals = Object.values(heights);
      if (vals.length === 0) return 900;
      return vals.reduce((a, b) => a + b, 0) / vals.length;
    }, [heights]);

    const scrollToPage = useCallback((n: number) => {
      const el = scrollRef.current?.querySelector(`[data-pdf-page="${n}"]`);
      el?.scrollIntoView({ behavior: "smooth", block: "start" });
      setPage(n);
      setJumpValue(String(n));
    }, []);

    useEffect(() => {
      if (!activeHit) return;
      const el = scrollRef.current?.querySelector(
        `[data-pdf-page="${activeHit.page}"]`,
      );
      el?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, [activeHit]);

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

    // True sliding-window virtualization around intersecting pages.
    useEffect(() => {
      const root = scrollRef.current;
      if (!root || pageCount === 0) return;

      const intersecting = new Set<number>();
      const ratios = new Map<number, number>();

      const observer = new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            const num = Number((e.target as HTMLElement).dataset.pdfPage);
            if (!num) continue;
            if (e.isIntersecting) {
              intersecting.add(num);
              ratios.set(num, e.intersectionRatio);
            } else {
              intersecting.delete(num);
              ratios.delete(num);
            }
          }

          if (intersecting.size > 0) {
            let minPage = pageCount;
            let maxPage = 1;
            let bestPage: number | null = null;
            let bestRatio = 0.25;
            for (const num of intersecting) {
              if (num < minPage) minPage = num;
              if (num > maxPage) maxPage = num;
              const r = ratios.get(num) ?? 0;
              if (r >= bestRatio) {
                bestRatio = r;
                bestPage = num;
              }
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

            if (bestPage != null) {
              setPage(bestPage);
              setJumpValue(String(bestPage));
            }
          }
        },
        { root, threshold: [0.02, 0.25, 0.5] },
      );

      const nodes = root.querySelectorAll("[data-pdf-slot]");
      nodes.forEach((n) => observer.observe(n));
      return () => observer.disconnect();
    }, [pageCount, pdf]);

    useEffect(() => {
      if (!resourceId || page < 1) return;
      const timer = window.setTimeout(() => {
        setReadingProgress(resourceId, page);
        updateRecentPage(resourceId, page);
      }, 400);
      return () => window.clearTimeout(timer);
    }, [resourceId, page]);

    const goHit = useCallback(
      (dir: number) => {
        if (hits.length === 0) return;
        const next = (clampedHitIndex + dir + hits.length) % hits.length;
        setHitIndex(next);
        scrollToPage(hits[next].page);
      },
      [hits, clampedHitIndex, scrollToPage],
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
      scrollToPage(n);
    }, [pageCount, jumpValue, scrollToPage]);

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
                  style={{ minHeight: shouldPaint ? undefined : h }}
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
