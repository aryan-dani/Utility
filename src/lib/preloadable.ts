import { createElement, useEffect, useState, useSyncExternalStore, type ComponentType } from "react";

/**
 * Code-split an overlay without Suspense. React holds a Suspense fallback for
 * about 300 ms before revealing, which `next/dynamic` and `lazy` inherit, so a
 * dialog opened through them feels late even when its chunk is cached.
 */
export function preloadable<P extends object>(load: () => Promise<ComponentType<P>>) {
  let loaded: ComponentType<P> | null = null;
  let pending: Promise<void> | null = null;
  const listeners = new Set<() => void>();

  function preload(): Promise<void> {
    pending ??= load().then(
      (component) => {
        loaded = component;
        listeners.forEach((listener) => listener());
      },
      (error: unknown) => {
        pending = null;
        throw error;
      },
    );
    return pending;
  }

  function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  function Preloadable(props: P) {
    const component = useSyncExternalStore(subscribe, () => loaded, () => null);
    const [failure, setFailure] = useState<{ error: unknown } | null>(null);
    useEffect(() => {
      preload().catch((error: unknown) => setFailure({ error }));
    }, []);
    // Surface a missing chunk to the error boundary, as next/dynamic does.
    if (failure) throw failure.error;
    return component ? createElement(component, props) : null;
  }

  Preloadable.preload = () => {
    preload().catch(() => {});
  };
  return Preloadable;
}

/** Fetch small overlay chunks once the page is idle, so the first open is immediate. */
export function preloadWhenIdle(...targets: Array<{ preload: () => void }>): () => void {
  const run = () => targets.forEach((target) => target.preload());
  if (typeof window.requestIdleCallback === "function") {
    const id = window.requestIdleCallback(run, { timeout: 4000 });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(run, 2000);
  return () => window.clearTimeout(id);
}
