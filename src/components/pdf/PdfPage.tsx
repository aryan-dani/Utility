"use client";

import { memo, useEffect, useRef, useState } from "react";

export type PdfModule = typeof import("pdfjs-dist");
export type PdfDocument = Awaited<ReturnType<PdfModule["getDocument"]>["promise"]>;

export const PdfPage = memo(function PdfPage({
  pdf,
  pdfjs,
  pageNumber,
  scale,
  findQuery,
  activeOccurrence,
  onHeight,
  onPaint,
}: {
  pdf: PdfDocument;
  pdfjs: PdfModule;
  pageNumber: number;
  scale: number;
  findQuery: string;
  activeOccurrence: number;
  onHeight: (page: number, height: number) => void;
  onPaint: (document: PdfDocument) => void;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const textDivsRef = useRef<HTMLElement[]>([]);
  const [textVersion, setTextVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let layer: InstanceType<PdfModule["TextLayer"]> | null = null;
    let renderTask: { cancel: () => void } | null = null;
    textDivsRef.current = [];

    async function paint() {
      const page = await pdf.getPage(pageNumber);
      if (cancelled) return;
      const viewport = page.getViewport({ scale });
      const canvas = canvasRef.current;
      const textEl = textRef.current;
      const wrap = wrapRef.current;
      if (!canvas || !textEl || !wrap) return;

      const pixelLimit = window.innerWidth < 768 ? 4_000_000 : 9_000_000;
      const outputScale = Math.min(window.devicePixelRatio || 1, 2,
        Math.sqrt(pixelLimit / (viewport.width * viewport.height)));
      canvas.width = Math.floor(viewport.width * outputScale);
      canvas.height = Math.floor(viewport.height * outputScale);
      canvas.style.width = `${viewport.width}px`;
      canvas.style.height = `${viewport.height}px`;
      wrap.style.width = `${viewport.width}px`;
      wrap.style.height = `${viewport.height}px`;
      onHeight(pageNumber, viewport.height);

      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const transform =
        outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : undefined;
      const task = page.render({ canvasContext: ctx, viewport, canvas, transform });
      renderTask = task;
      await task.promise;
      if (cancelled) return;
      onPaint(pdf);

      textEl.replaceChildren();
      const textContent = await page.getTextContent();
      if (cancelled) return;
      layer = new pdfjs.TextLayer({
        textContentSource: textContent,
        container: textEl,
        viewport,
      });
      await layer.render();
      if (cancelled) return;
      textDivsRef.current = layer.textDivs;
      setTextVersion((v) => v + 1);
    }

    void paint().catch(() => {});
    return () => {
      cancelled = true;
      try {
        renderTask?.cancel();
      } catch {
        /* ignore */
      }
      layer?.cancel();
    };
  }, [pdf, pdfjs, pageNumber, scale, onHeight, onPaint]);

  // Leaving the window frees the bitmap and decoded images; pdf.js otherwise keeps both for every page visited.
  useEffect(() => {
    const canvas = canvasRef.current;
    return () => {
      if (canvas) canvas.width = canvas.height = 0;
      void pdf.getPage(pageNumber).then((page) => page.cleanup()).catch(() => {});
    };
  }, [pdf, pageNumber]);

  // Apply search hit classes without repainting the PDF canvas on keystrokes.
  useEffect(() => {
    const divs = textDivsRef.current;
    if (divs.length === 0) return;
    const q = findQuery.trim().toLowerCase();
    let occurrence = 0;
    for (const el of divs) {
      el.classList.remove("pdf-find-hit", "pdf-find-hit-active");
      if (!q) continue;
      const t = (el.textContent || "").toLowerCase();
      let from = 0;
      let hitCountInDiv = 0;
      while (from <= t.length) {
        const at = t.indexOf(q, from);
        if (at < 0) break;
        hitCountInDiv += 1;
        from = at + q.length;
      }
      if (hitCountInDiv === 0) continue;
      el.classList.add("pdf-find-hit");
      for (let i = 0; i < hitCountInDiv; i++) {
        if (occurrence + i === activeOccurrence) {
          el.classList.add("pdf-find-hit-active");
        }
      }
      occurrence += hitCountInDiv;
    }
  }, [findQuery, activeOccurrence, textVersion]);

  return (
    <div
      ref={wrapRef}
      data-pdf-page={pageNumber}
      className="relative mx-auto mb-4 bg-white shadow-sm border border-border rounded-lg overflow-hidden"
    >
      <canvas ref={canvasRef} className="block max-w-full" />
      <div ref={textRef} className="pdf-text-layer" />
    </div>
  );
});
