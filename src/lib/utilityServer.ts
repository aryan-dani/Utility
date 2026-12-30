/**
 * Browser client for the home-server API (api.utilityos.tech + campus fallback).
 * Attaches Firebase ID token. Uses a 5-minute circuit breaker in sessionStorage.
 */

import { requestToken } from "@/lib/firebase/requestToken";

const BREAKER_KEY = "utility_server_breaker";
const BREAKER_MS = 5 * 60 * 1000;
const HEALTH_TIMEOUT_MS = 2500;
const JSON_TIMEOUT_MS = 8000;
let preferredApiOrigin: string | undefined;

function orderedApiOrigins() {
  const origins = apiOrigins();
  return preferredApiOrigin && origins.includes(preferredApiOrigin)
    ? [preferredApiOrigin, ...origins.filter((origin) => origin !== preferredApiOrigin)]
    : origins;
}

const PRODUCTION_API_ORIGINS =
  "https://api.utilityos.tech,https://utility-api.aryandani.com";
const PRODUCTION_FILES_ORIGINS =
  "https://files.utilityos.tech,https://utility-files.aryandani.com";

/**
 * Live hosts only when this process is Vercel production, or the page itself
 * is a production host. Local and preview stay empty unless origins are set.
 */
function productionFallback(kind: "api" | "files"): string {
  if (process.env.VERCEL_ENV === "production") {
    return kind === "api" ? PRODUCTION_API_ORIGINS : PRODUCTION_FILES_ORIGINS;
  }
  if (typeof window === "undefined") return "";
  const host = window.location.hostname;
  if (
    host !== "utilityos.tech" &&
    host !== "www.utilityos.tech" &&
    host !== "planner-flax-six.vercel.app"
  ) {
    return "";
  }
  return kind === "api" ? PRODUCTION_API_ORIGINS : PRODUCTION_FILES_ORIGINS;
}

function parseOrigins(raw: string): string[] {
  return raw
    .split(",")
    .map((s) => s.trim().replace(/\/$/, ""))
    .filter(Boolean);
}

export function apiOrigins(): string[] {
  const raw = process.env.NEXT_PUBLIC_UTILITY_API_ORIGINS?.trim();
  return parseOrigins(raw || productionFallback("api"));
}

export function filesOrigins(): string[] {
  const raw = process.env.NEXT_PUBLIC_UTILITY_FILES_ORIGINS?.trim();
  return parseOrigins(raw || productionFallback("files"));
}

function breakerOpen(): boolean {
  if (typeof sessionStorage === "undefined") return false;
  const until = Number(sessionStorage.getItem(BREAKER_KEY) || "0");
  return Date.now() < until;
}

function tripBreaker(): void {
  if (typeof sessionStorage === "undefined") return;
  sessionStorage.setItem(BREAKER_KEY, String(Date.now() + BREAKER_MS));
}

function clearBreaker(): void {
  if (typeof sessionStorage === "undefined") return;
  sessionStorage.removeItem(BREAKER_KEY);
}

export function isUtilityServerLikelyDown(): boolean {
  return breakerOpen();
}

export async function probeUtilityServer(): Promise<boolean> {
  if (breakerOpen()) return false;
  for (const origin of orderedApiOrigins()) {
    try {
      const res = await fetch(`${origin}/health`, {
        signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS),
        cache: "no-store",
      });
      if (res.ok) {
        preferredApiOrigin = origin;
        clearBreaker();
        return true;
      }
    } catch {
      /* try next */
    }
  }
  tripBreaker();
  return false;
}

async function getIdToken(expectedUid?: string): Promise<string | null> {
  try {
    const { auth } = await import("@/lib/firebase/auth");
    const user = auth.currentUser;
    if (!user || (expectedUid && user.uid !== expectedUid)) return null;
    const token = await requestToken(user);
    return auth.currentUser === user ? token : null;
  } catch {
    return null;
  }
}

export type UtilityFetchOptions = {
  method?: string;
  body?: unknown;
  timeoutMs?: number;
  signal?: AbortSignal;
  /** Bind delayed operations to the account that created them. */
  expectedUid?: string;
  /** Skip auth header (for public home-server routes like /public/*). */
  public?: boolean;
  /** Optional cache mode override (defaults to no-store for user routes). */
  cache?: RequestCache;
  /** Optional extra headers (e.g. If-None-Match). */
  headers?: Record<string, string>;
};

export async function utilityFetch(
  path: string,
  opts: UtilityFetchOptions = {},
): Promise<Response | null> {
  opts.signal?.throwIfAborted();
  if (breakerOpen()) return null;
  const token = opts.public ? null : await getIdToken(opts.expectedUid);
  opts.signal?.throwIfAborted();
  if (!opts.public && !token) return null;

  const timeoutMs = opts.timeoutMs ?? JSON_TIMEOUT_MS;
  let lastResponse: Response | null = null;
  const method = (opts.method || (opts.body !== undefined ? "POST" : "GET")).toUpperCase();
  const read = method === "GET" || method === "HEAD";
  // Discover a reachable origin before sending a write when this tab has none.
  const primary = orderedApiOrigins()[0];
  if (!read && !preferredApiOrigin && primary && !(await probeUtilityServer())) return null;
  opts.signal?.throwIfAborted();
  const origins = orderedApiOrigins();
  const deadline = AbortSignal.timeout(timeoutMs);
  for (const [index, origin] of origins.entries()) {
    if (deadline.aborted) break;
    try {
      const headers: Record<string, string> = { ...(opts.headers ?? {}) };
      if (token) headers.Authorization = `Bearer ${token}`;
      if (opts.body !== undefined) headers["Content-Type"] = "application/json";
      const signals = [deadline];
      if (opts.signal) signals.push(opts.signal);
      if (read && index < origins.length - 1) {
        signals.push(AbortSignal.timeout(Math.max(1, Math.floor(timeoutMs / 2))));
      }
      const res = await fetch(`${origin}${path}`, {
        method,
        headers,
        body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
        signal: AbortSignal.any(signals),
        cache: opts.cache ?? (opts.public ? "default" : "no-store"),
      });
      // Try the campus fallback when the primary host is sick.
      if (res.status >= 500 && read) {
        if (lastResponse) void lastResponse.body?.cancel().catch(() => {});
        lastResponse = res;
        continue;
      }
      // A failed write makes the next one health-check before sending.
      preferredApiOrigin = res.status < 500 ? origin : undefined;
      clearBreaker();
      return res;
    } catch {
      opts.signal?.throwIfAborted();
      if (!read) {
        // A lost response is ambiguous. Repeating a mutation can commit it twice.
        preferredApiOrigin = undefined;
        return Response.json({ error: "The server did not confirm this change." }, { status: 503 });
      }
      /* try next origin */
    }
  }
  if (lastResponse) {
    return lastResponse;
  }
  tripBreaker();
  return null;
}

/**
 * Ask stream: home /v1/chat when the index has sources, otherwise the same
 * request against Vercel /api/chat.
 */
export async function groundedChatFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const token = await getIdToken();
  const headers = new Headers(init?.headers);
  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  const body = init?.body;
  if (!breakerOpen() && token && typeof body === "string") {
    for (const origin of apiOrigins()) {
      try {
        const res = await fetch(`${origin}/v1/chat`, {
          ...init,
          headers,
          body,
          signal: init?.signal ?? AbortSignal.timeout(60_000),
        });
        if (res.headers.get("X-Utility-Source-Count") === "0") break;
        if (res.ok || res.status === 401 || res.status === 429) {
          clearBreaker();
          return res;
        }
      } catch {
        /* try next origin, then Vercel */
      }
    }
  }
  return fetch(input, init);
}

export async function fetchPublicClipboard(id: string): Promise<Response> {
  if (!breakerOpen()) {
    for (const origin of apiOrigins()) {
      try {
        const res = await fetch(`${origin}/public/clipboard/${encodeURIComponent(id)}`, {
          cache: "no-store",
        });
        if (res.ok || res.status === 410 || res.status === 404) {
          if (res.ok || res.status === 410) return res;
        }
      } catch {
        /* try vercel */
      }
    }
  }
  return fetch(`/api/clipboard/share/${encodeURIComponent(id)}`, { cache: "no-store" });
}

/** Build a native file URL for a mirrored resource. */
export function nativeFileUrl(
  resourceId: string,
  hash: string,
  ext: string,
): string | null {
  const origins = filesOrigins();
  if (!origins[0]) return null;
  const cleanExt = ext.replace(/^\./, "");
  return `${origins[0]}/r/${encodeURIComponent(resourceId)}/${encodeURIComponent(hash)}.${cleanExt}`;
}

export function allNativeFileUrls(
  resourceId: string,
  hash: string,
  ext: string,
): string[] {
  const cleanExt = ext.replace(/^\./, "");
  return filesOrigins().map(
    (o) =>
      `${o}/r/${encodeURIComponent(resourceId)}/${encodeURIComponent(hash)}.${cleanExt}`,
  );
}
