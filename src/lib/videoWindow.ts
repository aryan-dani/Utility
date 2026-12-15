/** How many catalog rows the first browse paint asks the home server for. */
export const VIDEO_BROWSE_PAGE = 12;

/** Search stays one ranked page. The grid still windows those rows. */
export const VIDEO_SEARCH_PAGE = 24;

/** Used only when the server does not speak cursors yet, so a short page cannot drop lectures. */
export const VIDEO_LEGACY_PAGE = 50;

export function catalogNextCursor(
  data: { next_cursor?: string | null },
  searching: boolean,
): { paged: boolean; cursor: string | null } {
  const paged = Object.prototype.hasOwnProperty.call(data, "next_cursor");
  if (searching || !paged) return { paged, cursor: null };
  return { paged, cursor: data.next_cursor ?? null };
}

export const VIDEO_ROW_ESTIMATE = 420;
export const VIDEO_ROW_OVERSCAN = 1;

export function videoColumnCount(viewportWidth: number): number {
  if (viewportWidth >= 1280) return 3;
  if (viewportWidth >= 640) return 2;
  return 1;
}

/** Keeps server order. Adjacent lectures, including Part 1 then Part 2, stay adjacent. */
export function chunkRows<T>(items: readonly T[], columns: number): T[][] {
  const width = Math.max(1, Math.floor(columns));
  const rows: T[][] = [];
  for (let index = 0; index < items.length; index += width) {
    rows.push(items.slice(index, index + width));
  }
  return rows;
}

export function visibleRowRange(input: {
  scrollY: number;
  viewportHeight: number;
  listTop: number;
  rowCount: number;
  heights: readonly number[];
  estimate: number;
  overscan: number;
}): { start: number; end: number; top: number; bottom: number } {
  const stride = (index: number) => input.heights[index] ?? input.estimate;
  const offsets: number[] = [];
  let cursor = 0;
  for (let index = 0; index < input.rowCount; index += 1) {
    offsets.push(cursor);
    cursor += stride(index);
  }
  const total = cursor;
  const viewStart = input.scrollY - input.listTop;
  const viewEnd = viewStart + Math.max(input.viewportHeight, 1);
  let start = 0;
  while (start < input.rowCount && offsets[start] + stride(start) < viewStart) start += 1;
  let end = start;
  while (end < input.rowCount && offsets[end] < viewEnd) end += 1;
  start = Math.max(0, start - input.overscan);
  end = Math.min(input.rowCount, Math.max(end + input.overscan, start));
  return {
    start,
    end,
    top: offsets[start] ?? 0,
    bottom: Math.max(0, total - (offsets[end] ?? total)),
  };
}
