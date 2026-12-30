"use client";

import { useEffect, useState } from "react";

const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour
const CACHE_PREFIX = "utility-admin-status:";

type AdminStatus = { isAdmin: boolean; email: string | null };

type CachedAdminStatus = AdminStatus & { fetchedAt: number };

function cacheKey(uid: string): string {
  return `${CACHE_PREFIX}${uid}`;
}

function readCache(uid: string): AdminStatus | null {
  try {
    const raw = sessionStorage.getItem(cacheKey(uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedAdminStatus;
    if (
      typeof parsed?.fetchedAt !== "number" ||
      Date.now() - parsed.fetchedAt > CACHE_TTL_MS
    ) {
      sessionStorage.removeItem(cacheKey(uid));
      return null;
    }
    return { isAdmin: !!parsed.isAdmin, email: parsed.email ?? null };
  } catch {
    return null;
  }
}

function writeCache(uid: string, status: AdminStatus): void {
  try {
    const payload: CachedAdminStatus = { ...status, fetchedAt: Date.now() };
    sessionStorage.setItem(cacheKey(uid), JSON.stringify(payload));
  } catch {
    // sessionStorage may be unavailable; ignore
  }
}

const inflight = new Map<string, Promise<AdminStatus>>();

/**
 * Asks the server once per session (1h TTL), keyed by uid. Navigation, the
 * command palette and admin pages share one request.
 */
export function fetchAdminStatus(
  getIdToken: () => Promise<string>,
  uid: string,
): Promise<AdminStatus> {
  const cached = readCache(uid);
  if (cached) return Promise.resolve(cached);

  let pending = inflight.get(uid);
  if (!pending) {
    pending = loadAdminStatus(getIdToken, uid).finally(() => inflight.delete(uid));
    inflight.set(uid, pending);
  }
  return pending;
}

async function loadAdminStatus(
  getIdToken: () => Promise<string>,
  uid: string,
): Promise<AdminStatus> {
  const { utilityFetch } = await import("@/lib/utilityServer");
  const homeRes = await utilityFetch("/v1/admin/me", {
    timeoutMs: 6_000,
    expectedUid: uid,
  });
  let res: Response;
  if (homeRes?.ok) {
    res = homeRes;
  } else {
    const token = await getIdToken();
    res = await fetch("/api/admin/me", {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(10_000),
    });
  }
  // Non-admins get a 200, so a failure here says nothing worth caching.
  if (!res.ok) return { isAdmin: false, email: null };
  const data = (await res.json()) as { isAdmin?: boolean; email?: string | null };
  const status: AdminStatus = {
    isAdmin: !!data.isAdmin,
    email: data.email ?? null,
  };
  writeCache(uid, status);
  return status;
}

/**
 * React hook to observe and query the current user's admin status.
 */
export function useAdminStatus(): { isAdmin: boolean; loading: boolean; email: string | null } {
  const [isAdmin, setIsAdmin] = useState(false);
  const [email, setEmail] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    let unsub = () => {};

    void (async () => {
      const [{ auth }, { onAuthStateChanged }] = await Promise.all([
        import("@/lib/firebase/auth"),
        import("firebase/auth"),
      ]);
      if (cancelled) return;

      unsub = onAuthStateChanged(auth, async (user) => {
        if (!user) {
          if (!cancelled) {
            setIsAdmin(false);
            setEmail(null);
            setLoading(false);
          }
          return;
        }
        try {
          const status = await fetchAdminStatus(
            () => user.getIdToken(),
            user.uid,
          );
          if (!cancelled) {
            setIsAdmin(status.isAdmin);
            setEmail(status.email);
            setLoading(false);
          }
        } catch {
          if (!cancelled) {
            setIsAdmin(false);
            setEmail(null);
            setLoading(false);
          }
        }
      });
    })();

    return () => {
      cancelled = true;
      unsub();
    };
  }, []);

  return { isAdmin, loading, email };
}
