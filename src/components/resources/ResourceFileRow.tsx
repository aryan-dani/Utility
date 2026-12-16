"use client";

import { offlineFileKey } from "@/lib/driveFileCache";

import { memo, useEffect, useRef, type MouseEvent } from "react";
import {
  Code2,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  HardDrive,
  ImageIcon,
  Link2,
  PenTool,
  Star,
  Table2,
} from "lucide-react";
import type { ResourceItem } from "@/lib/dataFetcher";
import {
  getDriveFileId,
  getFileExtension,
  isCodeExtension,
  isCsvExtension,
  isImageExtension,
  isNotebookExtension,
} from "@/lib/fileUtils";
import { getResourceFileRole } from "@/lib/resourceGroups";
import { cleanResourceTitle } from "@/lib/titleUtils";
import { Button } from "@/components/ui/Button";
import { IconButton } from "@/components/ui/IconButton";

interface ResourceFileRowProps {
  item: ResourceItem;
  onOpenResource: (item: ResourceItem) => void;
  onSummarize?: (item: ResourceItem) => void;
  onShare?: (item: ResourceItem) => void;
  onFavorite?: (item: ResourceItem) => void;
  isFavorite?: boolean;
  offlineDriveIds?: Set<string>;
  depth?: number;
  highlight?: boolean;
  scrollTarget?: boolean;
}

function roleLabel(item: ResourceItem): string {
  const role = getResourceFileRole(item);
  switch (role) {
    case "writeup":
      return "Writeup";
    case "notebook":
      return "Notebook";
    case "dataset":
      return "Dataset";
    case "code":
      return "Code";
    case "notes":
      return "Notes";
    case "ppt":
      return "Presentation";
    case "pyq":
      return "PYQ";
    case "qb":
      return item.category === "solved-question-bank" ? "Solved QB" : "QB";
    default:
      return "File";
  }
}

const ResourceFileRow = memo(function ResourceFileRow({
  item,
  onOpenResource,
  onSummarize,
  onShare,
  onFavorite,
  isFavorite = false,
  offlineDriveIds,
  depth = 0,
  highlight = false,
  scrollTarget = false,
}: ResourceFileRowProps) {
  const rowRef = useRef<HTMLDivElement>(null);
  const extension = getFileExtension(item.title, item.file_url);
  const isDrivePreview = item.file_url.includes("drive.google.com/file/d/");
  const isPdf = extension === "pdf" || (isDrivePreview && !extension);
  const isPpt = extension === "ppt" || extension === "pptx";
  const isDoc = extension === "doc" || extension === "docx";
  const isNotebook = isNotebookExtension(extension);
  const isCsv = isCsvExtension(extension);
  const isImage = isImageExtension(extension);
  const isCode =
    !isCsv &&
    !isImage &&
    (isCodeExtension(extension) || item.category === "codes");
  const opensInViewer =
    isPdf || isPpt || isDrivePreview || isCode || isCsv || isImage;
  const isSummarizable =
    (isPdf || isPpt || isDoc || (isDrivePreview && !isCode && !isCsv && !isImage)) &&
    !!onSummarize;
  const role = getResourceFileRole(item);
  const driveId = getDriveFileId(item.file_url);
  const pdfVersion = item.native?.kind === "pdf" ? item.native.hash : null;
  const offline = Boolean(offlineDriveIds?.has(offlineFileKey(driveId || item.id, pdfVersion)));

  const FileIcon =
    role === "dataset" || isCsv
      ? Table2
      : isImage
        ? ImageIcon
        : isNotebook
          ? Code2
          : role === "writeup"
            ? PenTool
            : isCode
              ? Code2
              : isPpt
                ? FileSpreadsheet
                : FileText;

  const handleOpen = () => {
    if (opensInViewer) {
      onOpenResource(item);
    } else {
      window.open(item.file_url, "_blank", "noopener,noreferrer");
    }
  };

  const paddingLeft = 12 + Math.min(depth, 3) * 12;

  useEffect(() => {
    if (scrollTarget && rowRef.current) {
      rowRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [scrollTarget]);

  const stop = (e: MouseEvent, fn: () => void) => {
    e.preventDefault();
    e.stopPropagation();
    fn();
  };

  return (
    <div
      ref={rowRef}
      data-glass-cursor-no-snap=""
      className={`group flex items-center gap-3 py-2.5 pr-3 border-b border-border/50 last:border-b-0 hover:bg-surface/60 transition-colors cursor-pointer content-visibility-auto ${
        highlight ? "bg-surface/80" : "bg-transparent"
      }`}
      style={{ paddingLeft }}
      onClick={handleOpen}
    >
      <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 bg-surface border border-border text-muted group-hover:text-foreground transition-colors">
        <FileIcon className="w-3.5 h-3.5" />
      </div>

      <div className="min-w-0 flex-1">
        <p
          className="text-sm font-medium text-foreground truncate leading-snug"
          title={item.title}
        >
          {cleanResourceTitle(item.title)}
        </p>
        <p className="text-2xs font-semibold text-muted uppercase tracking-wider mt-0.5 flex items-center gap-1.5">
          <span>
            {roleLabel(item)}
            {extension ? ` · ${extension.toUpperCase()}` : ""}
          </span>
          {offline && (
            <span
              className="inline-flex items-center gap-0.5 normal-case tracking-normal text-2xs font-medium text-foreground/70"
              title="Available offline"
            >
              <HardDrive className="w-2.5 h-2.5" />
              Offline
            </span>
          )}
        </p>
      </div>

      <div className="flex items-center gap-1.5 flex-shrink-0 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 transition-opacity">
        {onFavorite && (
          <IconButton
            size="sm"
            label={isFavorite ? "Remove favorite" : "Add favorite"}
            variant={isFavorite ? "primary" : "secondary"}
            onClick={(e) => stop(e, () => onFavorite(item))}
          >
            <Star
              className={`w-3.5 h-3.5 ${isFavorite ? "fill-current" : ""}`}
            />
          </IconButton>
        )}
        {onShare && (
          <Button
            size="sm"
            variant="secondary"
            onClick={(e) => stop(e, () => onShare(item))}
            aria-label="Copy share link"
            title="Copy share link"
            className="gap-1"
          >
            <Link2 className="w-3 h-3 text-muted" />
            <span className="hidden sm:inline">Share</span>
          </Button>
        )}
        <Button
          size="sm"
          variant="secondary"
          onClick={(e) => stop(e, handleOpen)}
          aria-label={`Open ${cleanResourceTitle(item.title)}`}
          className="gap-1"
        >
          <ExternalLink className="w-3 h-3 text-muted" />
          <span className="hidden sm:inline">Open</span>
        </Button>
        {isSummarizable && (
          <Button
            size="sm"
            variant="primary"
            onClick={(e) => stop(e, () => onSummarize?.(item))}
          >
            Summarize
          </Button>
        )}
      </div>
    </div>
  );
});

export default ResourceFileRow;
