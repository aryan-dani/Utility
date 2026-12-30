"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import type { VideoView } from "@/lib/videoListCache";
import {
  VIDEO_ROW_ESTIMATE,
  VIDEO_ROW_OVERSCAN,
  chunkRows,
  videoColumnCount,
  visibleRowRange,
} from "@/lib/videoWindow";

function subscribeResize(onChange: () => void) {
  window.addEventListener("resize", onChange);
  return () => window.removeEventListener("resize", onChange);
}

/** Read during render, so the first rows are never laid out in one column and then re-flowed. */
function useColumnCount(): number {
  return useSyncExternalStore(
    subscribeResize,
    () => videoColumnCount(window.innerWidth),
    () => 1,
  );
}

/**
 * Windowed grid. The catalog order is unchanged, so a Part 1 row stays
 * immediately before its Part 2. Off-screen lectures are not mounted.
 */
export function VideoWindow<T>({
  items,
  getKey,
  refreshing = false,
  onNearEnd,
  renderItem,
  restore,
  onView,
}: {
  items: readonly T[];
  getKey: (item: T) => string;
  refreshing?: boolean;
  onNearEnd?: () => void;
  renderItem: (item: T) => ReactNode;
  /** Where the reader was, when they come back to this page. Read once on mount. */
  restore?: VideoView;
  onView?: (view: VideoView) => void;
}) {
  const columns = useColumnCount();
  const rows = useMemo(() => chunkRows(items, columns), [items, columns]);
  const listRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const head = items.length > 0 ? getKey(items[0]) : "";
  const shapeKey = `${head}:${columns}`;
  const [shape, setShape] = useState(shapeKey);
  const [restored] = useState(() => (restore?.columns === columns ? restore : undefined));
  const [heights, setHeights] = useState<number[]>(() => restored?.heights ?? []);
  const [scrollY, setScrollY] = useState(() => restored?.scrollY ?? 0);
  const [viewportHeight, setViewportHeight] = useState(() =>
    typeof window === "undefined" ? 800 : window.innerHeight,
  );
  const [listTop, setListTop] = useState(() => restored?.listTop ?? 0);

  if (shape !== shapeKey) {
    setShape(shapeKey);
    setHeights([]);
  }

  const range = visibleRowRange({
    scrollY,
    viewportHeight,
    listTop,
    rowCount: rows.length,
    heights,
    estimate: VIDEO_ROW_ESTIMATE,
    overscan: VIDEO_ROW_OVERSCAN,
  });

  const latest = useRef({ start: range.start, end: range.end, rowCount: rows.length, heights, columns, onView });
  useEffect(() => {
    latest.current = { start: range.start, end: range.end, rowCount: rows.length, heights, columns, onView };
  });

  useLayoutEffect(() => {
    if (restored) window.scrollTo({ top: restored.scrollY, behavior: "instant" });
  }, [restored]);

  useEffect(() => {
    const read = () => {
      const root = listRef.current;
      if (!root) return;
      const y = window.scrollY;
      const height = window.innerHeight;
      const top = root.getBoundingClientRect().top + y;
      const shown = latest.current;
      shown.onView?.({ scrollY: y, listTop: top, columns: shown.columns, heights: shown.heights });
      // Scrolling inside the rows that are already mounted changes nothing on screen.
      const next = visibleRowRange({
        scrollY: y,
        viewportHeight: height,
        listTop: top,
        rowCount: shown.rowCount,
        heights: shown.heights,
        estimate: VIDEO_ROW_ESTIMATE,
        overscan: VIDEO_ROW_OVERSCAN,
      });
      if (next.start === shown.start && next.end === shown.end) return;
      setScrollY(y);
      setViewportHeight(height);
      setListTop((prev) => (Math.abs(prev - top) < 1 ? prev : top));
    };
    const frame = requestAnimationFrame(read);
    window.addEventListener("scroll", read, { passive: true });
    window.addEventListener("resize", read);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", read);
      window.removeEventListener("resize", read);
    };
  }, [rows.length, heights]);

  useEffect(() => {
    const root = listRef.current;
    if (!root) return;
    const measure = () => {
      const next = new Map<number, number>();
      for (const node of root.querySelectorAll<HTMLElement>("[data-row-index]")) {
        const index = Number(node.dataset.rowIndex);
        if (!Number.isInteger(index)) continue;
        const gap = Number.parseFloat(getComputedStyle(node).marginBottom) || 0;
        const height = node.getBoundingClientRect().height + gap;
        if (height > 0) next.set(index, height);
      }
      if (next.size === 0) return;
      setHeights((prev) => {
        const merged = prev.slice();
        let changed = false;
        for (const [index, height] of next) {
          if (Math.abs((merged[index] ?? 0) - height) > 1) {
            merged[index] = height;
            changed = true;
          }
        }
        return changed ? merged : prev;
      });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    return () => observer.disconnect();
  }, [range.start, range.end, rows.length, columns]);

  useEffect(() => {
    const node = endRef.current;
    if (!node || !onNearEnd) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) onNearEnd();
      },
      { rootMargin: "480px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [onNearEnd, rows.length]);

  return (
    <div
      ref={listRef}
      role="list"
      aria-busy={refreshing}
      className={`transition-opacity duration-150 ${refreshing ? "opacity-70" : ""}`}
      style={{ paddingTop: range.top }}
    >
      {rows.slice(range.start, range.end).map((row, offset) => {
        const index = range.start + offset;
        return (
          <ul
            key={getKey(row[0])}
            data-row-index={index}
            className="mb-7 grid grid-cols-1 gap-x-4 sm:grid-cols-2 xl:grid-cols-3"
          >
            {row.map((item) => renderItem(item))}
          </ul>
        );
      })}
      <div style={{ height: range.bottom }} />
      <div ref={endRef} className="h-px" aria-hidden />
    </div>
  );
}
