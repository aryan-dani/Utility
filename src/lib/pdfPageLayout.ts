/** Pure layout helpers for the virtualized PDF scroller. */

export function pageHeight(
  page: number,
  heights: Record<number, number>,
  estimatedHeight: number,
): number {
  return heights[page] ?? estimatedHeight;
}

/** Top offset (px) of `page` within the scroll content, 1-based pages. */
export function pageOffset(
  page: number,
  pageCount: number,
  heights: Record<number, number>,
  estimatedHeight: number,
  gap = 0,
): number {
  const target = Math.min(Math.max(1, page), Math.max(1, pageCount));
  let top = 0;
  for (let i = 1; i < target; i++) {
    top += pageHeight(i, heights, estimatedHeight) + gap;
  }
  return top;
}

/**
 * Page whose top edge is at or just above `scrollTop` (with a small lead-in so
 * the "current" page flips when it owns most of the viewport top).
 */
export function pageAtScrollTop(
  scrollTop: number,
  pageCount: number,
  heights: Record<number, number>,
  estimatedHeight: number,
  gap = 0,
  leadIn = 48,
): number {
  if (pageCount <= 1) return 1;
  let cursor = 0;
  const probe = Math.max(0, scrollTop + leadIn);
  for (let i = 1; i <= pageCount; i++) {
    const h = pageHeight(i, heights, estimatedHeight) + gap;
    if (probe < cursor + h || i === pageCount) return i;
    cursor += h;
  }
  return pageCount;
}
