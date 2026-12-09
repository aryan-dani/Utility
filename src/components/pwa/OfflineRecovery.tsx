'use client';

import { useEffect } from 'react';
import {
  campusFallbackUrl,
  shouldCampusHopOnNavigateFailure,
} from '@/lib/siteOrigins';
import {
  OFFLINE_RETURN_KEY,
  resolveOfflineRecoveryPath,
  takeOfflineReturnPath,
} from '@/lib/pwa/offlineReturn';

const BUST_KEY = "utility-sw-bust";
const BUST_VER = "2026-09-08-hydration-safari";

async function clearNonPdfCaches() {
  if (!("caches" in window)) return;
  const keys = await caches.keys();
  await Promise.all(
    keys
      .filter((key) => key !== "utility-pdf-v2" && !key.startsWith("utility-pdf"))
      .map((key) => caches.delete(key)),
  );
}

function splitReturnPath(returnPath: string): {
  pathname: string;
  search: string;
  hash: string;
} {
  try {
    const parsed = new URL(returnPath, "https://utility.local");
    return {
      pathname: parsed.pathname || "/",
      search: parsed.search || "",
      hash: parsed.hash || "",
    };
  } catch {
    return { pathname: "/", search: "", hash: "" };
  }
}

/**
 * Offline route while the browser reports online usually means the custom
 * domain is blocked (campus Wi-Fi). Hop to the Vercel host instead of
 * unregistering the worker and reloading utilityos.tech.
 *
 * Never hardcode `/` — that dumped planner/ask refreshes onto home with a
 * stale Study Planner active highlight from the interrupted navigation.
 */
export default function OfflineRecovery() {
  useEffect(() => {
    if (!navigator.onLine) return;

    const host = window.location.hostname;
    const stored =
      typeof sessionStorage !== "undefined"
        ? sessionStorage.getItem(OFFLINE_RETURN_KEY)
        : null;
    const returnPath = resolveOfflineRecoveryPath({
      stored,
      currentPath: window.location.pathname,
      currentSearch: window.location.search,
      currentHash: window.location.hash,
    });

    if (shouldCampusHopOnNavigateFailure(host, true)) {
      const { pathname, search, hash } = splitReturnPath(returnPath);
      window.location.replace(campusFallbackUrl(pathname, search, hash));
      return;
    }

    let cancelled = false;

    (async () => {
      try {
        if ("serviceWorker" in navigator) {
          const regs = await navigator.serviceWorker.getRegistrations();
          await Promise.all(regs.map((r) => r.unregister()));
        }
        await clearNonPdfCaches();
        try {
          localStorage.setItem(BUST_KEY, BUST_VER);
        } catch {
          /* ignore */
        }
        if (!cancelled) {
          window.location.replace(takeOfflineReturnPath(returnPath));
        }
      } catch (err) {
        console.error("Offline recovery failed:", err);
        if (!cancelled) window.location.reload();
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <p className="text-xs text-muted mt-4">
      You appear to be online. Recovering a fresh copy of the app…
    </p>
  );
}
