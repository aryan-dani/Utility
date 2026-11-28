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
  onQueryChange,
  onStepHit,
  onClose,
}: {
  inputRef: RefObject<HTMLInputElement | null>;
  query: string;
  hitIndex: number;
  hitCount: number;
  indexing: boolean;
  onQueryChange: (q: string) => void;
  onStepHit: (dir: number) => void;
  onClose: () => void;
}) {
  return (
    <div className="shrink-0 border-b border-border bg-card px-3 py-2 flex items-center gap-2">
      <Search className="h-3.5 w-3.5 text-muted shrink-0" />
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
        placeholder={indexing ? "Find in document (indexing pages…)" : "Find in document"}
        className="flex-1 min-w-0 border-0 bg-transparent shadow-none px-0"
      />
      <span className="text-2xs font-semibold tabular-nums text-muted shrink-0">
        {hitCount === 0
          ? query.trim()
            ? indexing
              ? "indexing…"
              : "0 matches"
            : ""
          : `${hitIndex + 1} / ${hitCount}`}
      </span>
      <IconButton size="sm" label="Previous match" onClick={() => onStepHit(-1)}>
        <ChevronLeft className="h-3.5 w-3.5" />
      </IconButton>
      <IconButton size="sm" label="Next match" onClick={() => onStepHit(1)}>
        <ChevronRight className="h-3.5 w-3.5" />
      </IconButton>
      <IconButton size="sm" label="Close find" onClick={onClose}>
        <X className="h-3.5 w-3.5" />
      </IconButton>
    </div>
  );
});
