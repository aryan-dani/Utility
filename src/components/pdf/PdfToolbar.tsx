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
    <Toolbar className="pdf-toolbar shrink-0 bg-background" aria-label={title}>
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
          className="w-10 min-h-11 sm:min-h-8 bg-transparent text-center text-xs font-semibold text-foreground outline-none tabular-nums"
          aria-label="Page number"
        />
        <span className="text-muted tabular-nums pr-1 text-xs">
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
          "pdf-find inline-flex min-h-11 sm:min-h-8 items-center justify-center gap-1.5 rounded-lg border border-border bg-background px-2.5 text-xs font-semibold",
          !findDisabled ? "text-muted hover:text-foreground" : "text-muted/50 cursor-not-allowed",
        )}
      >
        <Search className="h-3.5 w-3.5" />
        Find
        {indexFailed ? (
          <span className="text-2xs text-muted/70 ml-0.5">Failed</span>
        ) : textReady || findDisabled ? (
          <Kbd className="hidden sm:inline-flex ml-0.5">Ctrl F</Kbd>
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
        <span className="w-10 text-center text-xs font-semibold tabular-nums">
          {Math.round(scale * 100)}%
        </span>
        <IconButton
          size="sm"
          label="Zoom in"
          onClick={() => onScaleChange(Math.min(3, +(scale + 0.15).toFixed(2)))}
        >
          <ZoomIn className="h-3.5 w-3.5" />
        </IconButton>
        <button
          type="button"
          onClick={() => onFitChange(fit === "width" ? "page" : "width")}
          className="min-h-11 min-w-11 sm:min-h-8 px-1.5 sm:px-2.5 rounded-md text-xs font-semibold text-muted hover:text-foreground"
        >
          {fit === "width" ? "Fit page" : "Fit width"}
        </button>
      </ToolbarGroup>

      <div className="pdf-file-actions flex w-full flex-wrap items-stretch gap-1 sm:ml-auto sm:w-auto sm:gap-2">
        {onSaveOffline ? (
          <div className="flex min-w-0 items-stretch gap-1 sm:gap-2">
            <button
              type="button"
              onClick={onSaveOffline}
              disabled={offlineStatus === "saved"}
              aria-label={saveLabel}
              title={saveLabel}
              className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg border border-border bg-background sm:px-3 text-left text-foreground disabled:opacity-80"
            >
              {offlineStatus === "saved"
                ? <BookmarkCheck className="h-4 w-4 shrink-0 text-muted" aria-hidden />
                : <Bookmark className="h-4 w-4 shrink-0 text-muted" aria-hidden />}
              <span className="hidden min-w-0 sm:block">
                <span className="block text-xs font-semibold leading-tight">{saveLabel}</span>
                <span className="block text-2xs text-muted leading-tight">{saveHint}</span>
              </span>
            </button>
            {offlineStatus === "saved" && onRemoveOffline ? (
              <button
                type="button"
                onClick={onRemoveOffline}
                aria-label="Remove offline copy"
                title="Remove offline copy"
                className="pdf-remove-copy inline-flex min-h-11 min-w-11 justify-center items-center px-2 text-xs text-muted underline underline-offset-2"
              >
                <Trash2 className="h-4 w-4 sm:hidden" aria-hidden />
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
            title="Download"
            className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-lg border border-border bg-background sm:px-3 text-foreground"
          >
            <Download className="h-4 w-4 shrink-0 text-muted" aria-hidden />
            <span className="hidden min-w-0 sm:block">
              <span className="block text-xs font-semibold leading-tight">Download</span>
              <span className="block text-2xs text-muted leading-tight">Saves a copy on this computer</span>
            </span>
          </a>
        ) : null}
      </div>
    </Toolbar>
  );
});
