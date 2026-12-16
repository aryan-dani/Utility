"use client";

import { readMaterial, removeMaterial, storeMaterial } from "./resources/deviceCache";
import { useEffect, useState } from "react";
import type { ResourceItem } from "@/lib/dataFetcher";
import { useAcademicStore } from "@/store/academicStore";
import { utilityFetch } from "@/lib/utilityServer";

export type WorkspaceResourcesState = {
  resources: ResourceItem[];
  subjects: string[];
  syllabusUrl: string | null;
  loading: boolean;
  error: string | null;
  academicYear: string;
  branch: string;
  semester: number;
};

type CacheEntry = {
  resources: ResourceItem[];
  subjects: string[];
  syllabusUrl: string | null;
  /** Server workspace_catalogs.updated_at — used to detect Drive syncs. */
  updatedAt: string | null;
  savedAt?: number;
  etag?: string;
};

/** Paint saved catalogs immediately, with a short freshness window between reads. */
const STORAGE_TTL_MS = 1000 * 60 * 60 * 24 * 7;
const FRESH_CATALOG_MS = 2 * 60_000;
const STORAGE_PREFIX = "utility.workspace.v6:";

const cache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<CacheEntry>>();

function cacheKey(year: string, branch: string, semester: number): string {
  return `v6:${year}:${branch}:${semester}`;
}

function storageKey(key: string): string {
  return `${STORAGE_PREFIX}${key}`;
}

function isFresh(entry: CacheEntry | undefined, ttl: number): boolean {
  if (!entry?.savedAt) return false;
  return Date.now() - entry.savedAt < ttl;
}

function readStored(storage: Storage, key: string): CacheEntry | null {
  try {
    const raw = storage.getItem(storageKey(key));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEntry;
    if (!isFresh(parsed, STORAGE_TTL_MS)) {
      storage.removeItem(storageKey(key));
      return null;
    }
    if (!Array.isArray(parsed.resources) || parsed.resources.length === 0) {
      storage.removeItem(storageKey(key));
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function readSession(key: string): CacheEntry | null {
  if (typeof window === "undefined") return null;
  return readStored(sessionStorage, key) ?? readStored(localStorage, key);
}

function writeSession(key: string, entry: CacheEntry) {
  if (typeof window === "undefined") return;
  if (entry.resources.length === 0) {
    void removeMaterial(storageKey(key));
    return;
  }
  const raw = JSON.stringify(entry);
  void storeMaterial("catalog", storageKey(key), raw);
  try {
    sessionStorage.removeItem(storageKey(key));
    localStorage.removeItem(storageKey(key));
  } catch {
    // Private browsing.
  }
}

function deriveSubjects(resources: ResourceItem[]): string[] {
  return Array.from(
    new Set(
      resources
        .map((r) => r.subject_name)
        .filter((name): name is string => typeof name === "string" && name.length > 0),
    ),
  ).sort((a, b) => a.localeCompare(b));
}

function deriveSyllabusUrlFromResources(
  resources: ResourceItem[],
): string | null {
  const hit = resources.find((r) => {
    const t = r.title.toLowerCase();
    const subject = (r.subject_name || "").toLowerCase();
    return (
      (subject === "syllabus" || t.includes("syllabus")) &&
      !t.includes("notes")
    );
  });
  return hit?.file_url ?? null;
}

function getCachedEntry(key: string): CacheEntry | null {
  const mem = cache.get(key);
  if (mem && mem.resources.length > 0) return mem;
  const session = readSession(key);
  if (session) {
    cache.set(key, session);
    return session;
  }
  return null;
}

/** Exported for unit tests — Drive sync must replace painted cache entries. */
export function catalogChanged(
  prev: Pick<CacheEntry, "resources" | "syllabusUrl" | "updatedAt"> | null,
  next: Pick<CacheEntry, "resources" | "syllabusUrl" | "updatedAt">,
): boolean {
  if (!prev) return true;
  if (prev.updatedAt && next.updatedAt && prev.updatedAt !== next.updatedAt) {
    return true;
  }
  if (prev.resources.length !== next.resources.length) return true;
  if (prev.syllabusUrl !== next.syllabusUrl) return true;
  return false;
}

async function restoreCatalog(key: string) {
  const existing = getCachedEntry(key);
  if (existing) return existing;
  const raw = await readMaterial<string>(storageKey(key));
  if (!raw) return null;
  try {
    const parsed: CacheEntry = JSON.parse(raw);
    if (Array.isArray(parsed?.resources) && isFresh(parsed, STORAGE_TTL_MS)) {
      cache.set(key, parsed);
      return parsed;
    }
  } catch { /* Refresh malformed catalogs. */ }
  return null;
}

async function fetchWorkspaceFromNetwork(
  academicYear: string,
  branch: string,
  semester: number,
): Promise<CacheEntry> {
  const key = cacheKey(academicYear, branch, semester);
  const existing = inflight.get(key);
  if (existing) return existing;

  const promise = (async () => {
    const saved = await restoreCatalog(key);
    if (saved && (isFresh(saved, FRESH_CATALOG_MS) || navigator.onLine === false)) return saved;
    const qs = `year=${encodeURIComponent(academicYear)}&branch=${encodeURIComponent(branch)}&semester=${semester}`;
    let res: Response | null = await utilityFetch(`/public/catalog?${qs}`, {
      public: true,
      timeoutMs: 6_000,
    }).catch(() => null);
    let data: { resources?: unknown; syllabusUrl?: unknown; updatedAt?: unknown } | null = null;
    if (res?.ok) {
      data = await res.json().catch(() => null);
      // Empty Postgres catalog with null updatedAt: fall back to Vercel/Firestore.
      if (!data || (!Array.isArray(data.resources) || (data.resources.length === 0 && !data.updatedAt))) {
        res = null;
        data = null;
      }
    } else if (res && res.status !== 304) {
      res = null;
    }
    if (!res) {
      // No fixed ?v= bump — uploads revalidate server tags; client always
      // revalidates in the background and compares updatedAt.
      res = await fetch(`/api/resources/list?${qs}`, {
        signal: AbortSignal.timeout(12_000),
        headers: saved?.etag ? { "If-None-Match": saved.etag } : {},
      });
    }
    if (res.status === 304 && saved) {
      const fresh = { ...saved, savedAt: Date.now() };
      cache.set(key, fresh);
      writeSession(key, fresh);
      return fresh;
    }
    if (!res.ok) throw new Error("Failed to load resources");
    data ??= await res.json();
    const resources: ResourceItem[] = Array.isArray(data?.resources)
      ? (data.resources as ResourceItem[])
      : [];
    const syllabusUrl =
      (typeof data?.syllabusUrl === "string" && data.syllabusUrl) ||
      deriveSyllabusUrlFromResources(resources);
    const updatedAt =
      typeof data?.updatedAt === "string" && data.updatedAt
        ? data.updatedAt
        : res.headers.get("X-Catalog-Updated-At");
    const entry: CacheEntry = {
      resources,
      subjects: deriveSubjects(resources),
      syllabusUrl,
      updatedAt,
      etag: res.url.includes("/api/resources/list")
        ? (res.headers.get("etag") ?? undefined)
        : undefined,
      savedAt: Date.now(),
    };
    cache.set(key, entry);
    writeSession(key, entry);
    return entry;
  })().finally(() => {
    inflight.delete(key);
  });

  inflight.set(key, promise);
  return promise;
}

/** Client-side workspace catalog with module-level cache (shared across Resources/Ask/Syllabus). */
export async function loadWorkspaceResources(
  academicYear: string,
  branch: string,
  semester: number,
): Promise<CacheEntry> {
  const cached = getCachedEntry(cacheKey(academicYear, branch, semester));
  if (cached && isFresh(cached, FRESH_CATALOG_MS)) {
    return cached;
  }
  return fetchWorkspaceFromNetwork(academicYear, branch, semester);
}

export function clearWorkspaceResourcesCache(
  academicYear: string,
  branch: string,
  semester: number,
): void {
  const key = cacheKey(academicYear, branch, semester);
  cache.delete(key);
  void removeMaterial(storageKey(key));
  if (typeof window !== "undefined") {
    try {
      sessionStorage.removeItem(storageKey(key));
      localStorage.removeItem(storageKey(key));
    } catch {
      // ignore
    }
  }
}

export function useWorkspaceResources(): WorkspaceResourcesState & {
  retry: () => void;
} {
  const academicYear = useAcademicStore((s) => s.academicYear);
  const branch = useAcademicStore((s) => s.branch);
  const semester = useAcademicStore((s) => s.semester);
  const key = cacheKey(academicYear, branch, semester);

  // Render the same first frame on the server and in the browser.
  const [resources, setResources] = useState<ResourceItem[]>([]);
  const [subjects, setSubjects] = useState<string[]>([]);
  const [syllabusUrl, setSyllabusUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);

  const [prevKey, setPrevKey] = useState(key);
  if (prevKey !== key) {
    setPrevKey(key);
    const hit = getCachedEntry(key);
    if (hit) {
      setResources(hit.resources);
      setSubjects(hit.subjects);
      setSyllabusUrl(hit.syllabusUrl);
      setLoading(false);
      setError(null);
    } else {
      setResources([]);
      setSubjects([]);
      setSyllabusUrl(null);
      setLoading(true);
      setError(null);
    }
  }

  useEffect(() => {
    let cancelled = false;
    function paint(entry: CacheEntry) {
      setResources(entry.resources);
      setSubjects(entry.subjects);
      setSyllabusUrl(entry.syllabusUrl);
      setLoading(false);
      setError(null);
    }

    async function load() {
      const painted = await restoreCatalog(key);
      if (cancelled) return;
      if (painted) {
        paint(painted);
        if (isFresh(painted, FRESH_CATALOG_MS) || navigator.onLine === false) return;
      }
      try {
        const entry = await fetchWorkspaceFromNetwork(academicYear, branch, semester);
        const etagUpdated = Boolean(entry.etag && painted?.etag !== entry.etag);
        if (!cancelled && (!painted || etagUpdated || catalogChanged(painted, entry))) paint(entry);
      } catch (err) {
        if (cancelled || painted) return;
        setError(err instanceof Error ? err.message : "Failed to load");
        setLoading(false);
      }
    }
    void load();

    return () => {
      cancelled = true;
    };
  }, [key, academicYear, branch, semester, retryNonce]);

  const retry = () => {
    clearWorkspaceResourcesCache(academicYear, branch, semester);
    setError(null);
    setLoading(true);
    setRetryNonce((n) => n + 1);
  };

  return {
    resources,
    subjects,
    syllabusUrl,
    loading,
    error,
    academicYear,
    branch,
    semester,
    retry,
  };
}
