"use client";

import { useEffect, useState } from "react";
import AppLink from "@/components/ui/AppLink";
import { Timer } from "lucide-react";
import {
  clearFocusRun,
  formatFocusClock,
  readFocusRun,
  subscribeFocusRun,
  tryClaimFocusCompletion,
  type FocusRun,
} from "@/lib/focusTimer";

export function FocusTimerPill({ compact = false }: { compact?: boolean }) {
  const [run, setRun] = useState<FocusRun | null>(null);
  const [clock, setClock] = useState("");

  useEffect(() => {
    const sync = () => setRun(readFocusRun());
    sync();
    return subscribeFocusRun(sync);
  }, []);

  useEffect(() => {
    if (!run) return;
    const tick = () => {
      const remaining = run.endsAt - Date.now();
      setClock(formatFocusClock(run.endsAt));
      if (remaining > 0) return;
      const claimed = tryClaimFocusCompletion();
      if (claimed && claimed.mode === "work") {
        void import("@/lib/activity").then(({ logActivity }) => {
          logActivity("focus_timer_completed", 1);
        });
      }
      clearFocusRun();
      setRun(null);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [run]);

  if (!run) return null;

  return (
    <AppLink
      href="/timer"
      className={`inline-flex items-center gap-1.5 px-2 rounded-lg border border-border bg-card text-xs font-medium tabular-nums text-foreground ${compact ? "min-h-11" : "h-8 max-w-[11rem]"}`}
      aria-label={`Focus timer, ${clock} remaining`}
      title={run.label}
    >
      <Timer className="w-3.5 h-3.5 shrink-0" />
      <span>{clock}</span>
      {!compact && <span className="truncate text-muted">{run.label}</span>}
    </AppLink>
  );
}
