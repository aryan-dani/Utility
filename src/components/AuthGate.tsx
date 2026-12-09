"use client";

import { useEffect, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import {
  isAuthPage,
  isPublicPath,
  navigationPathname,
  normalizePathname,
} from "@/lib/authRoutes";

const OnboardingStory = dynamic(
  () =>
    import("@/components/onboarding/OnboardingStory").then((m) => ({
      default: m.OnboardingStory,
    })),
  { ssr: false },
);

/** Offline auth resolve — long enough for IndexedDB, short enough to feel usable. */
const AUTH_OFFLINE_TIMEOUT_MS = 2500;

/**
 * Gate write / accountability surfaces (QA, Ask, planner, notes, clipboard,
 * SRS, community, profile, admin). Read-only vault tools stay public and never
 * block paint on a Firebase Auth round-trip.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const rawPathname = usePathname();
  const pathname = normalizePathname(rawPathname);
  const router = useRouter();
  /** Until the App Router publishes a real path, do not treat the page as `/`. */
  const pathReady = navigationPathname(rawPathname) != null;
  const publicPage = isPublicPath(pathname) || isAuthPage(pathname);
  /** `undefined` = still resolving; only used on private routes. */
  const [uid, setUid] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    if (!pathReady || publicPage) return;

    let cancelled = false;
    let finished = false;
    let unsub = () => {};
    let timer = 0;

    const finish = (nextUid: string | null) => {
      if (cancelled || finished) return;
      finished = true;
      setUid(nextUid);
    };

    void (async () => {
      const [{ auth }, { onAuthStateChanged }] = await Promise.all([
        import("@/lib/firebase/auth"),
        import("firebase/auth"),
      ]);
      if (cancelled) return;

      unsub = onAuthStateChanged(auth, (user) => {
        finish(user?.uid ?? null);
      });

      void auth.authStateReady().then(() => {
        if (cancelled || finished) return;
        finish(auth.currentUser?.uid ?? null);
      });

      timer = window.setTimeout(() => {
        if (cancelled || finished) return;
        if (typeof navigator !== "undefined" && !navigator.onLine) {
          finish(auth.currentUser?.uid ?? null);
        }
      }, AUTH_OFFLINE_TIMEOUT_MS);
    })();

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      unsub();
    };
  }, [pathReady, publicPage]);

  const ready = !pathReady || publicPage || uid !== undefined;
  const locked = pathReady && ready && !publicPage && !uid;

  useEffect(() => {
    if (!locked) return;
    const navPath = navigationPathname(rawPathname) ?? pathname;
    const next = `${navPath}${window.location.search}`;
    router.replace(`/login?redirectTo=${encodeURIComponent(next)}`);
  }, [locked, pathname, rawPathname, router]);

  const onboarding =
    pathReady && !publicPage && typeof uid === "string" ? (
      <OnboardingStory />
    ) : null;

  return (
    <>
      {onboarding}
      {children}
    </>
  );
}
