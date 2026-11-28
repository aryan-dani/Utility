"use client";

import { useEffect, useState } from "react";
import {
  isUtilityServerLikelyDown,
  probeUtilityServer,
} from "@/lib/utilityServer";

/** Quiet banner when the home server is unreachable. Pauses polling while hidden. */
export function ServerStatusBanner() {
  const [down, setDown] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        return;
      }
      if (isUtilityServerLikelyDown()) {
        if (!cancelled) setDown(true);
        return;
      }
      const ok = await probeUtilityServer();
      if (!cancelled) setDown(!ok);
    };
    const onVis = () => {
      if (document.visibilityState === "visible") void run();
    };
    void run();
    document.addEventListener("visibilitychange", onVis);
    const id = window.setInterval(run, 60_000);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVis);
      window.clearInterval(id);
    };
  }, []);

  if (!down) return null;

  return (
    <div className="w-full max-w-7xl mx-auto page-gutter pt-3.5 flex justify-center">
      <div
        role="status"
        className="inline-flex items-center gap-2 rounded-full border border-border bg-card/95 px-4 py-1.5 text-center text-xs text-muted shadow-card"
      >
        <span className="h-1.5 w-1.5 rounded-full bg-muted shrink-0" aria-hidden />
        <span>
          Home server unreachable from this origin: using Drive previews and cached data.
        </span>
      </div>
    </div>
  );
}
