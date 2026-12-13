"use client";

import { Fragment, useEffect, useState, type ReactNode } from "react";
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
  // Undefined means Firebase has yet to resolve its persisted session.
  const [uid, setUid] = useState<string | null | undefined>(undefined);
  const [authUnavailable, setAuthUnavailable] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let unsub = () => {};

    void (async () => {
      const [{ auth }, { onAuthStateChanged }] = await Promise.all([
        import("@/lib/firebase/auth"),
        import("firebase/auth"),
      ]);
      if (cancelled) return;

      unsub = onAuthStateChanged(auth, (user) => {
        if (!cancelled) setUid(user?.uid ?? null);
      });
      await auth.authStateReady();
    })().catch(() => {
      if (!cancelled) setAuthUnavailable(true);
    });

    return () => {
      cancelled = true;
      unsub();
    };
  }, [retry]);

  const locked = pathReady && !publicPage && uid === null;

  useEffect(() => {
    if (!locked) return;
    const navPath = navigationPathname(rawPathname) ?? pathname;
    const next = `${navPath}${window.location.search}`;
    router.replace(`/login?redirectTo=${encodeURIComponent(next)}`);
  }, [locked, pathname, rawPathname, router]);

  if (pathReady && publicPage) return children;

  if (pathReady && uid) {
    return (
      <Fragment key={uid}>
        <OnboardingStory />
        {children}
      </Fragment>
    );
  }
  return (
    <div className="p-6 text-sm text-muted" role="status">
      {authUnavailable ? (
        <>
          <p>Couldn’t load your session.</p>
          <button className="min-h-11 underline" type="button" onClick={() => {
            setAuthUnavailable(false);
            setRetry((value) => value + 1);
          }}>Try again</button>
        </>
      ) : locked ? "Opening sign-in…" : "Checking your session…"}
    </div>
  );
}
