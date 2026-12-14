"use client";

import { memo, type RefObject } from "react";
import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { IconButton } from "@/components/ui/IconButton";
import { Input } from "@/components/ui/Input";

export const PdfFindBar = memo(function PdfFindBar({
  inputRef,
  query,
  hitIndex,
  hitCount,
  indexing,
  failed = false,
  onQueryChange,
  onStepHit,
  onClose,
}: {
  inputRef: RefObject<HTMLInputElement | null>;
  query: string;
  hitIndex: number;
  hitCount: number;
  indexing: boolean;
  failed?: boolean;
  onQueryChange: (q: string) => void;
  onStepHit: (dir: number) => void;
  onClose: () => void;
}) {
  const status =
    failed && hitCount === 0
      ? "Index failed"
      : hitCount === 0
        ? query.trim()
          ? indexing
            ? "Indexing…"
            : "No matches"
          : indexing
            ? "Indexing…"
            : "Type to search"
        : `${hitIndex + 1} of ${hitCount}`;

  return (
    <div className="shrink-0 border-b border-border bg-background-subtle px-3 py-2">
      <div className="flex items-center gap-2 max-w-3xl">
        <div className="relative flex-1 min-w-0">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
          <Input
            ref={inputRef}
            inputSize="sm"
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                onStepHit(e.shiftKey ? -1 : 1);
              }
              if (e.key === "Escape") {
                e.preventDefault();
                onClose();
              }
            }}
            placeholder="Find in document"
            aria-label="Find in document"
            className="pl-8 pr-3 bg-card border-border"
          />
        </div>
        <span
          className="min-w-[5.5rem] text-center text-2xs font-semibold tabular-nums text-muted shrink-0"
          aria-live="polite"
        >
          {status}
        </span>
        <div className="flex items-center gap-0.5 shrink-0 rounded-lg border border-border bg-card p-0.5">
          <IconButton size="sm" label="Previous match" onClick={() => onStepHit(-1)}>
            <ChevronLeft className="h-3.5 w-3.5" />
          </IconButton>
          <IconButton size="sm" label="Next match" onClick={() => onStepHit(1)}>
            <ChevronRight className="h-3.5 w-3.5" />
          </IconButton>
        </div>
        <IconButton size="sm" label="Close find" onClick={onClose}>
          <X className="h-3.5 w-3.5" />
        </IconButton>
      </div>
    </div>
  );
});
