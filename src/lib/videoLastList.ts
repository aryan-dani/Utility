/**
 * The last unfiltered list this browser loaded, shown when the home server is
 * slow or down. The lectures play from YouTube, so the links stay useful.
 * Only public fields are stored: no votes or saves, and no hidden rows.
 */

const KEY = "utility-videos-last";
const MAX_ROWS = 50;

type StoredRow = { status: string; user_vote?: unknown; is_saved?: unknown };

export type LastList<Row> = { scope: string; rows: Row[]; units: string[] };

export function saveLastList<Row extends StoredRow>(scope: string, rows: Row[], units: string[]): void {
  try {
    const open = rows
      .filter((row) => row.status !== "hidden")
      .slice(0, MAX_ROWS)
      .map((row) => {
        const copy = { ...row };
        delete copy.user_vote;
        delete copy.is_saved;
        return copy;
      });
    if (open.length === 0) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify({ scope, rows: open, units }));
  } catch {
    // Storage can be full or blocked. The page works without the copy.
  }
}

export function readLastList<Row>(scope: string): LastList<Row> | null {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? "null") as LastList<Row> | null;
    if (!stored || stored.scope !== scope || !Array.isArray(stored.rows) || stored.rows.length === 0) return null;
    return { scope, rows: stored.rows, units: Array.isArray(stored.units) ? stored.units : [] };
  } catch {
    return null;
  }
}
