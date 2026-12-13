const FALLBACK_SCAN_AGE_MS = 45 * 60_000;
const MAX_PAGES = 5;

export type DriveCursor = { folderId: string; pageToken: string; scannedAt: number };
type DriveChangePage = { changeCount: number; nextPageToken?: string; newStartPageToken?: string };
type ChangeFeed = {
  start: () => Promise<string | null | undefined>;
  read: (pageToken: string) => Promise<DriveChangePage>;
};

export function parseDriveCursor(value: unknown): DriveCursor | null {
  if (!value || typeof value !== "object") return null;
  const cursor = value as Partial<DriveCursor>;
  if (typeof cursor.folderId !== "string" || !cursor.folderId ||
      typeof cursor.pageToken !== "string" || !cursor.pageToken ||
      typeof cursor.scannedAt !== "number" || !Number.isFinite(cursor.scannedAt)) return null;
  return { folderId: cursor.folderId, pageToken: cursor.pageToken, scannedAt: cursor.scannedAt };
}

export async function planDriveScan({
  mode, folderId, cursor, feed, now,
}: {
  mode: "incremental" | "full";
  folderId: string;
  cursor: DriveCursor | null;
  feed: ChangeFeed;
  now: number;
}): Promise<{ scan: boolean; checkpoint: DriveCursor | null }> {
  if (mode === "incremental" && cursor?.folderId === folderId &&
      now >= cursor.scannedAt && now - cursor.scannedAt < FALLBACK_SCAN_AGE_MS) {
    try {
      let token = cursor.pageToken;
      for (let index = 0; index < MAX_PAGES; index++) {
        const page = await feed.read(token);
        // A changed parent can affect descendants. Confirm membership with
        // the authoritative folder walk whenever the feed contains changes.
        if (page.changeCount > 0) break;
        if (page.nextPageToken) {
          token = page.nextPageToken;
          continue;
        }
        if (page.newStartPageToken) {
          return { scan: false, checkpoint: { ...cursor, pageToken: page.newStartPageToken } };
        }
        break;
      }
    } catch {
      // Listing remains available if a token becomes unusable or the feed fails.
    }
  }
  const token = await feed.start().catch(() => null);
  return {
    scan: true,
    // Capture this before listing so changes during the walk are picked up later.
    checkpoint: token ? { folderId, pageToken: token, scannedAt: now } : null,
  };
}
