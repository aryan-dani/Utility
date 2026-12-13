import { describe, expect, it, vi } from "vitest";
import { parseDriveCursor, planDriveScan } from "./driveChangeFeed.js";

const folderId = "course-files";
const cursor = { folderId, pageToken: "old", scannedAt: 1_000 };

describe("Drive change cursor", () => {
  it("skips the walk only after a complete empty feed and retains the last scan time", async () => {
    const read = vi.fn()
      .mockResolvedValueOnce({ changeCount: 0, nextPageToken: "more" })
      .mockResolvedValueOnce({ changeCount: 0, newStartPageToken: "new" });
    const start = vi.fn();
    expect(await planDriveScan({ mode: "incremental", folderId, cursor, feed: { read, start }, now: 2_000 })).toEqual({
      scan: false, checkpoint: { folderId, pageToken: "new", scannedAt: 1_000 },
    });
    expect(start).not.toHaveBeenCalled();
    expect(read).toHaveBeenLastCalledWith("more");
  });

  it("walks after a move or uncertain feed, capturing a fresh token before the walk", async () => {
    const start = vi.fn().mockResolvedValue("baseline");
    for (const read of [vi.fn().mockResolvedValue({ changeCount: 1 }), vi.fn().mockRejectedValue(new Error("unavailable"))]) {
      expect(await planDriveScan({ mode: "incremental", folderId, cursor, feed: { read, start }, now: 2_000 })).toEqual({
        scan: true, checkpoint: { folderId, pageToken: "baseline", scannedAt: 2_000 },
      });
    }
    expect(start).toHaveBeenCalledTimes(2);
  });

  it("falls back to the walk periodically and can run without a change token", async () => {
    const read = vi.fn();
    const start = vi.fn().mockRejectedValue(new Error("unavailable"));
    expect(await planDriveScan({ mode: "incremental", folderId, cursor, feed: { read, start }, now: 45 * 60_000 + 1_001 })).toEqual({
      scan: true, checkpoint: null,
    });
    expect(read).not.toHaveBeenCalled();
    expect(parseDriveCursor({ folderId, pageToken: "bad", scannedAt: "not a timestamp" })).toBeNull();
  });
});
