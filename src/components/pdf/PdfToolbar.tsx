"use client";

import { memo } from "react";
import {
  Bookmark,
  BookmarkCheck,
  ChevronLeft,
  ChevronRight,
  Download,
  Search,
  Trash2,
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
  indexFailed = false,
  findDisabled,
  onJumpChange,
  onJumpSubmit,
  onPageChange,
  fit,
  onFitChange,
  onScaleChange,
  onOpenFind,
  offlineStatus = "idle",
  onSaveOffline,
  onRemoveOffline,
  downloadHref,
}: {
  title: string;
  page: number;
  pageCount: number;
  jumpValue: string;
  scale: number;
  fit: "width" | "page" | null;
  onFitChange: (mode: "width" | "page") => void;
  textReady: boolean;
  indexFailed?: boolean;
  findDisabled: boolean;
  onJumpChange: (val: string) => void;
  onJumpSubmit: () => void;
  onPageChange: (nextPage: number) => void;
  onScaleChange: (nextScale: number) => void;
  onOpenFind: () => void;
  offlineStatus?: "idle" | "saving" | "saved" | "failed";
  onSaveOffline?: () => void;
  onRemoveOffline?: () => void;
  downloadHref?: string | null;
}) {
  const saveLabel =
    offlineStatus === "saving"
      ? "Saving…"
      : offlineStatus === "saved"
        ? "Saved in this browser"
        : offlineStatus === "failed"
          ? "Couldn’t save offline"
          : "Save offline";
  const saveHint =
    offlineStatus === "saving"
      ? "Tap to cancel"
      : offlineStatus === "saved"
        ? "Ready the next time you open it"
        : offlineStatus === "failed"
          ? "Check your connection, then try again"
          : "Keeps it in this browser";
  return (
    <Toolbar className="pdf-toolbar shrink-0" aria-label={title}>
      <ToolbarGroup className="pdf-pages">
        <IconButton
          size="sm"
          disabled={page <= 1}
          label="Previous page"
          onClick={() => onPageChange(Math.max(1, page - 1))}
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </IconButton>
        <input
          inputMode="numeric"
          enterKeyHint="go"
          value={jumpValue}
          onChange={(e) => onJumpChange(e.target.value.replace(/[^\d]/g, ""))}
          onKeyDown={(e) => {
            if (e.key === "Enter") onJumpSubmit();
          }}
          className="w-9 min-h-11 sm:min-h-8 rounded-md bg-transparent text-center text-xs font-semibold text-foreground outline-none transition-colors hover:bg-foreground/[0.05] focus:bg-foreground/[0.08] tabular-nums"
          aria-label="Page number"
        />
        <span className="text-muted tabular-nums pr-1.5 text-xs font-medium">
          / {pageCount || "-"}
        </span>
        <IconButton
          size="sm"
          disabled={!pageCount || page >= pageCount}
          label="Next page"
          onClick={() => onPageChange(Math.min(pageCount, page + 1))}
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </IconButton>
      </ToolbarGroup>

      <button
        type="button"
        disabled={findDisabled}
        onClick={onOpenFind}
        aria-label="Find in document"
        className={cn(
          "pdf-find shadow-none inline-flex min-h-11 sm:min-h-9 items-center justify-center gap-1.5 rounded-xl border border-foreground/[0.08] bg-foreground/[0.04] px-3 text-xs font-medium transition-colors",
          !findDisabled
            ? "text-muted hover:text-foreground hover:bg-foreground/[0.08]"
            : "text-muted/50 cursor-not-allowed opacity-50",
        )}
      >
        <Search className="h-3.5 w-3.5 shrink-0" />
        <span>Find</span>
        {indexFailed ? (
          <span className="text-2xs text-muted/70 ml-0.5">Failed</span>
        ) : textReady || findDisabled ? (
          <Kbd className="hidden sm:inline-flex ml-0.5 border-foreground/10 bg-foreground/[0.05] text-[10px]">Ctrl F</Kbd>
        ) : (
          <span className="text-2xs text-muted/70 ml-0.5">Indexing…</span>
        )}
      </button>

      <ToolbarGroup className="pdf-zoom">
        <IconButton
          size="sm"
          label="Zoom out"
          onClick={() => onScaleChange(Math.max(0.1, +(scale - 0.15).toFixed(2)))}
        >
          <ZoomOut className="h-3.5 w-3.5" />
        </IconButton>
        <span className="w-11 text-center text-xs font-semibold tabular-nums">
          {Math.round(scale * 100)}%
        </span>
        <IconButton
          size="sm"
          label="Zoom in"
          onClick={() => onScaleChange(Math.min(3, +(scale + 0.15).toFixed(2)))}
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </IconButton>
        <span className="hidden sm:block h-4 w-px bg-foreground/10 mx-0.5" aria-hidden />
        <button
          type="button"
          onClick={() => onFitChange(fit === "width" ? "page" : "width")}
          className="min-h-11 min-w-11 sm:min-h-8 px-2 sm:px-2.5 rounded-lg text-xs font-medium text-muted hover:text-foreground hover:bg-foreground/[0.06] transition-colors"
        >
          {fit === "width" ? "Fit page" : "Fit width"}
        </button>
      </ToolbarGroup>

      <div className="pdf-file-actions flex w-full flex-wrap items-center gap-1.5 sm:ml-auto sm:w-auto">
        {onSaveOffline ? (
          <div className="flex min-w-0 items-center gap-1">
            <button
              type="button"
              onClick={onSaveOffline}
              disabled={offlineStatus === "saved"}
              aria-label={saveLabel}
              title={`${saveLabel} (${saveHint})`}
              className={cn(
                "shadow-none inline-flex min-h-11 min-w-11 sm:min-h-9 items-center justify-center gap-1.5 rounded-xl border px-2.5 sm:px-3 text-xs font-medium transition-colors",
                offlineStatus === "saved"
                  ? "border-foreground/20 bg-foreground/[0.09] text-foreground"
                  : "border-foreground/[0.08] bg-foreground/[0.04] hover:bg-foreground/[0.08] text-muted hover:text-foreground",
              )}
            >
              {offlineStatus === "saved"
                ? <BookmarkCheck className="h-3.5 w-3.5 shrink-0" aria-hidden />
                : <Bookmark className="h-3.5 w-3.5 shrink-0" aria-hidden />}
              <span className="hidden sm:inline whitespace-nowrap">
                {offlineStatus === "saved" ? "Saved offline" : saveLabel}
              </span>
            </button>
            {offlineStatus === "saved" && onRemoveOffline ? (
              <button
                type="button"
                onClick={onRemoveOffline}
                aria-label="Remove offline copy"
                title="Remove offline copy"
                className="pdf-remove-copy shadow-none inline-flex min-h-11 min-w-11 sm:min-h-9 sm:min-w-9 justify-center items-center rounded-xl border border-foreground/[0.08] bg-foreground/[0.04] hover:bg-destructive/10 hover:text-destructive hover:border-destructive/25 px-2 text-xs font-medium text-muted transition-colors"
              >
                <Trash2 className="h-3.5 w-3.5 sm:hidden" aria-hidden />
                <span className="hidden sm:inline">Remove</span>
              </button>
            ) : null}
          </div>
        ) : null}
        {downloadHref ? (
          <a
            href={downloadHref}
            download
            aria-label="Download"
            title="Download (Saves a copy on this computer)"
            className="inline-flex min-h-11 min-w-11 sm:min-h-9 items-center justify-center gap-1.5 rounded-xl border border-foreground/[0.08] bg-foreground/[0.04] hover:bg-foreground/[0.08] sm:px-3 text-xs font-medium text-muted hover:text-foreground transition-colors"
          >
            <Download className="h-3.5 w-3.5 shrink-0" aria-hidden />
            <span className="hidden sm:inline whitespace-nowrap">Download</span>
          </a>
        ) : null}
      </div>
    </Toolbar>
  );
});
