"use client";

import { useSRSStore } from "@/store/srsStore";

export function SrsSyncBadge() {
  const syncing = useSRSStore((s) => s.syncing);
  if (!syncing) return null;

  return (
    <div className="mb-4 flex items-center gap-1.5 text-xs text-muted" aria-live="polite">
      <div className="w-3 h-3 border border-muted border-t-foreground rounded-full animate-spin" />
      <span>Syncing…</span>
    </div>
  );
}
