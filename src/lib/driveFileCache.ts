/**
 * Browser-side Cache API for Drive files fetched directly from Google.
 * Bytes never touch a Vercel Function - keeps Fast Origin Transfer near zero.
 */

const CACHE_NAME = "utility-pdf-v2";
const MAX_ENTRIES = 12;
const MAX_TOTAL_BYTES = 300 * 1024 * 1024; // 300 MB
const CLIENT_SOFT_CAP_BYTES = 120 * 1024 * 1024; // 120 MB

const CACHED_AT_HEADER = "x-cached-at";
const CACHED_BYTES_HEADER = "x-cached-bytes";
const PINNED_HEADER = "x-offline-download";
const CONTENT_VERSION_HEADER = "x-content-version";

export type DriveFetchProgress = {
  loaded: number;
  total: number | null;
};

export type FetchCachedDriveFileOptions = {
  onProgress?: (progress: DriveFetchProgress) => void;
  signal?: AbortSignal;
  /** Soft size cap; default 120 MB. */
  maxBytes?: number;
};

export function getDirectDownloadUrl(driveId: string): string {
  return `https://drive.usercontent.google.com/download?id=${encodeURIComponent(driveId)}&export=download&confirm=t`;
}

export function driveIdFromDownloadUrl(url: string): string | null {
  try {
    const id = new URL(url).searchParams.get("id");
    return id && id.length > 0 ? id : null;
  } catch {
    return null;
  }
}

function cacheKey(driveId: string): string {
  return getDirectDownloadUrl(driveId);
}

async function openCache(): Promise<Cache | null> {
  if (typeof caches === "undefined") return null;
  return caches.open(CACHE_NAME);
}

async function makeRoom(cache: Cache, replacingUrl: string, incomingBytes: number): Promise<boolean> {
  const entries: Array<{ request: Request; cachedAt: number; size: number; pinned: boolean }> = [];
  let totalBytes = incomingBytes;

  for (const request of await cache.keys()) {
    if (request.url === replacingUrl) continue;
    const res = await cache.match(request);
    if (!res) continue;
    const bytes = res.headers.get(CACHED_BYTES_HEADER);
    const size = bytes !== null && Number.isFinite(Number(bytes))
      ? Number(bytes) : (await res.blob()).size;
    entries.push({
      request,
      size,
      cachedAt: Number(res.headers.get(CACHED_AT_HEADER) || "0"),
      pinned: res.headers.get(PINNED_HEADER) === "1",
    });
    totalBytes += size;
  }

  const candidates = entries.filter((entry) => !entry.pinned).sort((a, b) => a.cachedAt - b.cachedAt);
  let count = entries.length + 1;
  const evict: Request[] = [];
  for (const candidate of candidates) {
    if (count <= MAX_ENTRIES && totalBytes <= MAX_TOTAL_BYTES) break;
    evict.push(candidate.request);
    count--;
    totalBytes -= candidate.size;
  }
  if (count > MAX_ENTRIES || totalBytes > MAX_TOTAL_BYTES) return false;
  for (const request of evict) await cache.delete(request);
  return true;
}

export async function clearDriveFileCache(): Promise<void> {
  if (typeof caches === "undefined") return;
  await caches.delete(CACHE_NAME);
}

export function offlineFileKey(id: string, version?: string | null): string {
  return version ? `${id}:${version}` : id;
}

/** List cached file versions without opening the file bodies. */
export async function listCachedDriveFileIds(): Promise<Set<string>> {
  const ids = new Set<string>();
  const cache = await openCache();
  if (!cache) return ids;
  const requests = await cache.keys();
  for (const req of requests) {
    try {
      const id = new URL(req.url).searchParams.get("id");
      if (id) {
        const response = await cache.match(req);
        if (response) ids.add(offlineFileKey(id, response.headers.get(CONTENT_VERSION_HEADER)));
      }
    } catch {
      /* ignore */
    }
  }
  return ids;
}

const storingIds = new Set<string>();

async function putCachedBlob(
  driveId: string,
  blob: Blob,
  options: { version?: string | null; pinned?: boolean } = {},
): Promise<boolean> {
  const cache = await openCache();
  const key = cacheKey(driveId);
  if (!cache || !(await makeRoom(cache, key, blob.size))) return false;
  await cache.put(key, new Response(blob, {
    headers: {
      "Content-Type": blob.type || "application/octet-stream",
      [CACHED_AT_HEADER]: String(Date.now()),
      [CACHED_BYTES_HEADER]: String(blob.size),
      ...(options.version ? { [CONTENT_VERSION_HEADER]: options.version } : {}),
      ...(options.pinned ? { [PINNED_HEADER]: "1" } : {}),
    },
  }));
  window.dispatchEvent(new Event("utility-offline-files-changed"));
  return true;
}

export async function removeOfflinePdf(driveId: string, version?: string | null): Promise<void> {
  const cache = await openCache();
  const key = cacheKey(driveId);
  if (version && (await cache?.match(key))?.headers.get(CONTENT_VERSION_HEADER) !== version) return;
  await cache?.delete(key);
  window.dispatchEvent(new Event("utility-offline-files-changed"));
}

/** Download a complete PDF on explicit request, separate from viewer range requests. */
export async function savePdfOffline(
  driveId: string,
  sourceUrl: string,
  options: { version?: string | null; expectedBytes?: number | null; signal: AbortSignal },
): Promise<void> {
  const { version, expectedBytes, signal } = options;
  if (!driveId || !sourceUrl || storingIds.has(driveId)) throw new Error("PDF download unavailable");
  if (expectedBytes && expectedBytes > CLIENT_SOFT_CAP_BYTES) throw new Error("PDF exceeds the offline size limit");
  storingIds.add(driveId);
  try {
    const existing = await matchCachedDriveFile(driveId, version);
    if (existing && (!expectedBytes || existing.size === expectedBytes)) {
      if (!(await putCachedBlob(driveId, existing, { version, pinned: true }))) {
        throw new Error("Device storage limit reached");
      }
      return;
    }
    const res = await fetch(sourceUrl, {
      mode: "cors",
      credentials: "omit",
      signal: AbortSignal.any([signal, AbortSignal.timeout(120_000)]),
    });
    if (res.status !== 200 || !res.body) throw new Error("PDF download failed");
    const reader = res.body.getReader();
    const chunks: BlobPart[] = [];
    let loaded = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      loaded += value.byteLength;
      if (loaded > CLIENT_SOFT_CAP_BYTES || (expectedBytes && loaded > expectedBytes)) {
        await reader.cancel();
        throw new Error("Unexpected PDF size");
      }
      chunks.push(value as BlobPart);
    }
    if (expectedBytes && loaded !== expectedBytes) throw new Error("PDF download was incomplete");
    const blob = new Blob(chunks, { type: "application/pdf" });
    const signature = new Uint8Array(await blob.slice(0, 5).arrayBuffer());
    if (String.fromCharCode(...signature) !== "%PDF-") throw new Error("Invalid PDF");
    if (version && /^[a-f0-9]{32}$/.test(version)) {
      const digest = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
      const prefix = Array.from(new Uint8Array(digest).slice(0, 16))
        .map((byte) => byte.toString(16).padStart(2, "0")).join("");
      if (prefix !== version) throw new Error("PDF version did not match the catalog");
    }
    signal.throwIfAborted();
    if (!(await putCachedBlob(driveId, blob, { version, pinned: true }))) {
      throw new Error("Device storage limit reached");
    }
  } finally {
    storingIds.delete(driveId);
  }
}

/** Read a previously cached Drive file. Never hits the network (avoids CORS 403). */
export async function matchCachedDriveFile(
  driveId: string,
  version?: string | null,
): Promise<Blob | null> {
  if (!driveId) return null;
  const cache = await openCache();
  if (!cache) return null;
  const hit = await cache.match(cacheKey(driveId));
  if (!hit || (version && hit.headers.get(CONTENT_VERSION_HEADER) !== version)) return null;
  return hit.blob();
}

/**
 * Cache-first Drive download. Bytes stay in the browser.
 *
 * Notebooks, source, and CSVs call this when the user opens a file that has
 * no stored preview — Drive's embed cannot render those types. The download
 * often 403s without CORS; those callers show an in-app error with a
 * download link instead of embedding Drive.
 */
export async function fetchCachedDriveFile(
  driveId: string,
  opts: FetchCachedDriveFileOptions = {},
): Promise<Blob> {
  if (!driveId) throw new Error("missing drive id");

  const url = cacheKey(driveId);
  const maxBytes = opts.maxBytes ?? CLIENT_SOFT_CAP_BYTES;
  const cached = await matchCachedDriveFile(driveId).catch(() => null);
  if (cached) {
    opts.onProgress?.({ loaded: cached.size, total: cached.size });
    return cached;
  }

  const res = await fetch(url, {
    signal: opts.signal,
    method: "GET",
    mode: "cors",
    credentials: "omit",
    redirect: "follow",
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(`drive download failed (${res.status})`);
  }

  const contentType = (res.headers.get("content-type") || "").toLowerCase();
  if (contentType.includes("text/html")) {
    throw new Error("drive interstitial or quota page");
  }

  const totalHeader = res.headers.get("content-length");
  const total = totalHeader ? Number(totalHeader) : null;
  if (total !== null && Number.isFinite(total) && total > maxBytes) {
    throw new Error("too large");
  }

  if (!res.body) {
    const blob = await res.blob();
    if (blob.size > maxBytes) throw new Error("too large");
    await putCachedBlob(driveId, blob).catch(() => false);
    opts.onProgress?.({ loaded: blob.size, total: blob.size });
    return blob;
  }

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      loaded += value.byteLength;
      if (loaded > maxBytes) {
        try {
          await reader.cancel();
        } catch {
          /* ignore */
        }
        throw new Error("too large");
      }
      opts.onProgress?.({ loaded, total });
    }
  }

  const blob = new Blob(chunks as BlobPart[], {
    type: contentType || "application/octet-stream",
  });

  await putCachedBlob(driveId, blob).catch(() => false);

  opts.onProgress?.({ loaded: blob.size, total: blob.size });
  return blob;
}
