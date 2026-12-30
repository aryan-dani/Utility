/**
 * The videos list, kept in memory so that coming back to the page shows it at
 * once and at the same place. Nothing here is written to disk.
 */

export type VideoView = { scrollY: number; listTop: number; columns: number; heights: number[] };

export type CachedList<Row> = {
  uid: string;
  rows: Row[];
  cursor: string | null;
  units: string[];
  view?: VideoView;
};

const MAX_LISTS = 6;
const HISTORY_WINDOW_MS = 4000;
const lists = new Map<string, CachedList<unknown>>();
let poppedAt = 0;

if (typeof window !== "undefined") {
  window.addEventListener("popstate", () => {
    poppedAt = Date.now();
  });
}

/** True right after Back or Forward, which is when the old scroll position is wanted. */
export function arrivedByHistory(now = Date.now()): boolean {
  return now - poppedAt < HISTORY_WINDOW_MS;
}

/** Rows carry the viewer's votes and saves, so another account never gets them. */
export function recallList<Row>(key: string, uid: string): CachedList<Row> | undefined {
  const found = lists.get(key);
  return found && found.uid === uid ? (found as CachedList<Row>) : undefined;
}

export function rememberList<Row>(key: string, list: Omit<CachedList<Row>, "view">): void {
  const view = lists.get(key)?.view;
  lists.delete(key);
  lists.set(key, { ...list, view });
  for (const oldest of lists.keys()) {
    if (lists.size <= MAX_LISTS) break;
    lists.delete(oldest);
  }
}

export function rememberView(key: string, view: VideoView): void {
  const found = lists.get(key);
  if (found) found.view = view;
}

export function forgetLists(): void {
  lists.clear();
  poppedAt = 0;
}
