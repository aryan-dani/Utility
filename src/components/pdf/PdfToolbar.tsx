"use client";

import { memo } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Search,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { IconButton } from "@/components/ui/IconButton";
import { Kbd } from "@/components/ui/Kbd";
import { Toolbar, ToolbarGroup } from "@/components/ui/Toolbar";

export const PdfToolbar = memo(function PdfToolbar({
  title,
  page,
  pageCount,
  jumpValue,
  scale,
  textReady,
  findDisabled,
  onJumpChange,
  onJumpSubmit,
  onPageChange,
  onScaleChange,
  onOpenFind,
}: {
  title: string;
  page: number;
  pageCount: number;
  jumpValue: string;
  scale: number;
  textReady: boolean;
  findDisabled: boolean;
  onJumpChange: (val: string) => void;
  onJumpSubmit: () => void;
  onPageChange: (nextPage: number) => void;
  onScaleChange: (nextScale: number) => void;
  onOpenFind: () => void;
}) {
  return (
    <Toolbar className="shrink-0">
      <ToolbarGroup>
        <IconButton
          size="sm"
          label="Previous page"
          onClick={() => onPageChange(Math.max(1, page - 1))}
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </IconButton>
        <input
          value={jumpValue}
          onChange={(e) => onJumpChange(e.target.value.replace(/[^\d]/g, ""))}
          onKeyDown={(e) => {
            if (e.key === "Enter") onJumpSubmit();
          }}
          className="w-10 bg-transparent text-center text-xs font-semibold text-foreground outline-none tabular-nums"
          aria-label="Page number"
        />
        <span className="text-muted tabular-nums pr-1 text-xs">
          / {pageCount || "-"}
        </span>
        <IconButton
          size="sm"
          label="Next page"
          onClick={() => onPageChange(Math.min(pageCount, page + 1))}
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </IconButton>
      </ToolbarGroup>

      <ToolbarGroup>
        <IconButton
          size="sm"
          label="Zoom out"
          onClick={() => onScaleChange(Math.max(0.7, +(scale - 0.15).toFixed(2)))}
        >
          <ZoomOut className="h-3.5 w-3.5" />
        </IconButton>
        <span className="w-10 text-center text-xs font-semibold tabular-nums">
          {Math.round(scale * 100)}%
        </span>
        <IconButton
          size="sm"
          label="Zoom in"
          onClick={() => onScaleChange(Math.min(2.4, +(scale + 0.15).toFixed(2)))}
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </IconButton>
        <button
          type="button"
          onClick={() => onScaleChange(1)}
          className="px-1.5 min-h-8 rounded-md text-2xs font-bold uppercase tracking-wide text-muted hover:text-foreground"
        >
          Fit
        </button>
      </ToolbarGroup>

      <button
        type="button"
        disabled={findDisabled}
        onClick={onOpenFind}
        className={cn(
          "inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 text-xs font-semibold",
          !findDisabled
            ? "text-muted hover:text-foreground"
            : "text-muted/50 cursor-not-allowed",
        )}
      >
        <Search className="h-3.5 w-3.5" />
        Find
        {textReady ? (
          <Kbd className="hidden sm:inline-flex ml-0.5">Ctrl F</Kbd>
        ) : (
          <span className="text-2xs text-muted/70 ml-0.5">Indexing…</span>
        )}
      </button>

      <span className="ml-auto truncate text-muted text-xs hidden md:inline">
        {title}
      </span>
    </Toolbar>
  );
});
