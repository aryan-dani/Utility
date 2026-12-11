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

async function evictIfNeeded(cache: Cache): Promise<void> {
  const keys = await cache.keys();
  if (keys.length === 0) return;

  type Entry = { request: Request; cachedAt: number; size: number };
  const entries: Entry[] = [];
  let totalBytes = 0;

  for (const request of keys) {
    const res = await cache.match(request);
    if (!res) continue;
    const cachedAt = Number(res.headers.get(CACHED_AT_HEADER) || "0");
    const sizeHeader = Number(res.headers.get(CACHED_BYTES_HEADER) || "NaN");
    const size = Number.isFinite(sizeHeader)
      ? sizeHeader
      : (await res.clone().arrayBuffer()).byteLength;
    totalBytes += size;
    entries.push({ request, cachedAt, size });
  }

  entries.sort((a, b) => a.cachedAt - b.cachedAt);

  while (
    entries.length > MAX_ENTRIES ||
    totalBytes > MAX_TOTAL_BYTES
  ) {
    const oldest = entries.shift();
    if (!oldest) break;
    await cache.delete(oldest.request);
    totalBytes -= oldest.size;
  }
}

export async function clearDriveFileCache(): Promise<void> {
  if (typeof caches === "undefined") return;
  await caches.delete(CACHE_NAME);
}

/** Return cached Google Drive file IDs from the local Cache API without network traffic. */
export async function listCachedDriveFileIds(): Promise<Set<string>> {
  const ids = new Set<string>();
  const cache = await openCache();
  if (!cache) return ids;
  const requests = await cache.keys();
  for (const req of requests) {
    try {
      const id = new URL(req.url).searchParams.get("id");
      if (id) ids.add(id);
    } catch {
      /* ignore */
    }
  }
  return ids;
}

const storingIds = new Set<string>();

async function putCachedBlob(driveId: string, blob: Blob): Promise<void> {
  const cache = await openCache();
  if (!cache) return;
  await cache.put(
    cacheKey(driveId),
    new Response(blob, {
      status: 200,
      headers: {
        "Content-Type": blob.type || "application/pdf",
        [CACHED_AT_HEADER]: String(Date.now()),
        [CACHED_BYTES_HEADER]: String(blob.size),
      },
    }),
  );
  await evictIfNeeded(cache);
}

/**
 * Save a file the user already opened so the next open can skip the network.
 * `sourceUrl` is the host that actually served the bytes.
 */
export async function storeOpenedDriveFile(
  driveId: string,
  sourceUrl: string,
  expectedBytes?: number | null,
): Promise<void> {
  if (!driveId || !sourceUrl || storingIds.has(driveId)) return;
  const maxBytes = CLIENT_SOFT_CAP_BYTES;
  const expected =
    expectedBytes && expectedBytes > 0 ? expectedBytes : null;
  if (expected !== null && expected > maxBytes) return;

  const existing = await matchCachedDriveFile(driveId);
  if (existing && existing.size > 0 && (expected === null || existing.size === expected)) {
    return;
  }

  storingIds.add(driveId);
  try {
    const res = await fetch(sourceUrl, {
      method: "GET",
      mode: "cors",
      credentials: "omit",
      redirect: "follow",
      cache: "no-store",
    });
    if (!res.ok || !res.body) return;
    const contentType = (res.headers.get("content-type") || "").toLowerCase();
    if (contentType.includes("text/html")) return;

    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let loaded = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      loaded += value.byteLength;
      if (loaded > maxBytes) {
        await reader.cancel().catch(() => {});
        return;
      }
      chunks.push(value);
    }
    if (expected !== null && loaded !== expected) return;
    if (loaded < 5) return;
    const blob = new Blob(chunks as BlobPart[], {
      type: contentType || "application/pdf",
    });
    const signature = new Uint8Array(await blob.slice(0, 5).arrayBuffer());
    const head = String.fromCharCode(...signature);
    if (!head.startsWith("%PDF")) return;
    await putCachedBlob(driveId, blob);
  } catch {
    /* leave the cache empty; the next open tries again */
  } finally {
    storingIds.delete(driveId);
  }
}

/** Read a previously cached Drive file. Never hits the network (avoids CORS 403). */
export async function matchCachedDriveFile(
  driveId: string,
): Promise<Blob | null> {
  if (!driveId) return null;
  const cache = await openCache();
  if (!cache) return null;
  const hit = await cache.match(cacheKey(driveId));
  if (!hit) return null;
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
  const cache = await openCache();

  const cached = await matchCachedDriveFile(driveId);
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
    if (cache) {
      await cache.put(
        url,
        new Response(blob, {
          status: 200,
          headers: {
            "Content-Type": contentType || "application/octet-stream",
            [CACHED_AT_HEADER]: String(Date.now()),
            [CACHED_BYTES_HEADER]: String(blob.size),
          },
        }),
      );
      await evictIfNeeded(cache);
    }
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

  if (cache) {
    await cache.put(
      url,
      new Response(blob, {
        status: 200,
        headers: {
          "Content-Type": contentType || "application/octet-stream",
          [CACHED_AT_HEADER]: String(Date.now()),
          [CACHED_BYTES_HEADER]: String(blob.size),
        },
      }),
    );
    await evictIfNeeded(cache);
  }

  opts.onProgress?.({ loaded: blob.size, total: blob.size });
  return blob;
}
