import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import {
  driveIdFromDownloadUrl,
  fetchCachedDriveFile,
  getDirectDownloadUrl,
  listCachedDriveFileIds,
  matchCachedDriveFile,
  offlineFileKey,
  removeOfflinePdf,
  savePdfOffline,
} from "./driveFileCache";

describe("getDirectDownloadUrl", () => {
  it("encodes drive id with special characters", () => {
    const id = "abc/def+ghi=";
    const url = getDirectDownloadUrl(id);
    expect(url).toBe(
      `https://drive.usercontent.google.com/download?id=${encodeURIComponent(id)}&export=download&confirm=t`,
    );
    expect(url).toContain(encodeURIComponent(id));
    expect(url).not.toContain("abc/def");
  });

  it("reads the id back out of the download url", () => {
    const id = "1kj0zPw7zvfw-Is_Z6iVef6Vfl45izYGY";
    expect(driveIdFromDownloadUrl(getDirectDownloadUrl(id))).toBe(id);
    expect(driveIdFromDownloadUrl("not a url")).toBeNull();
  });
});

const file = "%PDF-1.4\nSynthetic offline fixture";
const version = createHash("sha256").update(file).digest("hex").slice(0, 32);
const source = "https://files.example.test/fixture.pdf";
const entries = new Map<string, Response>();

beforeEach(() => {
  entries.clear();
  const key = (request: string | Request) => typeof request === "string" ? request : request.url;
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("caches", {
    open: async () => ({
      put: async (request: string | Request, response: Response) => entries.set(key(request), response.clone()),
      match: async (request: string | Request) => entries.get(key(request))?.clone(),
      keys: async () => [...entries.keys()].map((url) => new Request(url)),
      delete: async (request: string | Request) => entries.delete(key(request)),
    }),
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("offline PDF copies", () => {
  it("reads the explicitly saved version during a later file-host outage", async () => {
    const fetch = vi.fn(async () => new Response(file));
    vi.stubGlobal("fetch", fetch);
    await savePdfOffline("fixture", source, { version, expectedBytes: file.length, signal: new AbortController().signal });
    fetch.mockRejectedValue(new TypeError("File host is unreachable"));
    const stored = await matchCachedDriveFile("fixture", version);
    expect(await stored?.text()).toBe(file);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(await listCachedDriveFileIds()).toEqual(new Set([offlineFileKey("fixture", version)]));
    expect(await matchCachedDriveFile("fixture", "a-new-version-with-the-same-size")).toBeNull();
  });

  it("never stores a truncated copy or a different file with matching size", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(new Response(file.slice(0, -1)))
      .mockResolvedValueOnce(new Response(file.replace("fixture", "example"))));
    const signal = new AbortController().signal;
    await expect(savePdfOffline("fixture", source, { version, expectedBytes: file.length, signal })).rejects.toThrow(/incomplete/i);
    await expect(savePdfOffline("fixture", source, { version, expectedBytes: file.length, signal })).rejects.toThrow(/version/i);
    expect(await matchCachedDriveFile("fixture")).toBeNull();
  });

  it("preserves explicit downloads when automatic caching reaches the entry limit", async () => {
    const fetch = vi.fn(async () => new Response(file));
    vi.stubGlobal("fetch", fetch);
    const options = { version, expectedBytes: file.length, signal: new AbortController().signal };
    for (let index = 0; index < 12; index++) {
      await savePdfOffline(`fixture-${index}`, source, options);
    }
    await expect(savePdfOffline("extra", source, options)).rejects.toThrow(/limit/i);
    const temporary = await fetchCachedDriveFile("uncached");
    expect(await temporary.text()).toBe(file);
    expect(await matchCachedDriveFile("uncached")).toBeNull();
    expect((await listCachedDriveFileIds()).size).toBe(12);
    expect(await matchCachedDriveFile("fixture-0", version)).not.toBeNull();
    await removeOfflinePdf("fixture-0", version);
    expect(await matchCachedDriveFile("fixture-0", version)).toBeNull();
  });
});
