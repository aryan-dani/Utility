"use client";

import { memo, type MouseEvent } from "react";
import {
  CheckCircle2,
  Code2,

  FileSpreadsheet,
  FileText,
  HardDrive,
  Link2,
  PenTool,
  Star,
} from "lucide-react";
import type { ResourceItem } from "@/lib/dataFetcher";
import { offlineFileKey } from "@/lib/driveFileCache";
import { getDriveFileId, getFileExtension, isCodeExtension } from "@/lib/fileUtils";
import { cleanResourceTitle } from "@/lib/titleUtils";
import { Button } from "@/components/ui/Button";
import { IconButton } from "@/components/ui/IconButton";
import { CATEGORY_CONFIG } from "@/lib/resources/filters";

interface ResourceCardProps {
  item: ResourceItem;
  onOpenResource: (item: ResourceItem) => void;
  onShare?: (item: ResourceItem) => void;
  onFavorite?: (item: ResourceItem) => void;
  isFavorite?: boolean;
  offlineDriveIds?: Set<string>;
  relatedCodes?: ResourceItem[];
}

const ResourceCard = memo(function ResourceCard({
  item,
  onOpenResource,
  onShare,
  onFavorite,
  isFavorite = false,
  relatedCodes = [],
  offlineDriveIds,
}: ResourceCardProps) {
  const offline = offlineDriveIds?.has(offlineFileKey(getDriveFileId(item.file_url) || item.id, item.native?.kind === "pdf" ? item.native.hash : null));
  const extension = getFileExtension(item.title, item.file_url);
  const isDrivePreview = item.file_url.includes("drive.google.com/file/d/");
  const isPdf = extension === "pdf" || (isDrivePreview && !extension);
  const isPpt = extension === "ppt" || extension === "pptx";
  const isDoc = extension === "doc" || extension === "docx";
  const isCode = isCodeExtension(extension) || item.category === "codes";
  const opensInViewer = isPdf || isPpt || isDrivePreview || isCode;
  const isSolved = item.category === "solved-question-bank";
  const config = CATEGORY_CONFIG[item.category] || CATEGORY_CONFIG["other"];
  const hasRelatedCode = relatedCodes.length > 0;

  const handleOpen = () => {
    if (opensInViewer) {
      onOpenResource(item);
    } else {
      window.open(item.file_url, "_blank", "noopener,noreferrer");
    }
  };

  const handleOpenCode = (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (relatedCodes.length === 1) {
      onOpenResource(relatedCodes[0]);
      return;
    }
    onOpenResource(item);
  };

  const FileIcon = isCode
    ? Code2
    : isPdf
      ? FileText
      : isPpt
        ? FileSpreadsheet
        : item.category === "writeup"
          ? PenTool
          : HardDrive;



  return (
    <div className="file-entry">
      <button type="button" onClick={handleOpen} className="file-entry-open" aria-label={`Open ${cleanResourceTitle(item.title)}`}>
        <span className="file-entry-icon">{isSolved ? <CheckCircle2 size={18} /> : <FileIcon size={18} />}</span>
        <span className="min-w-0">
          <span className="block font-semibold leading-snug">{cleanResourceTitle(item.title)}</span>
          <span className="text-xs text-muted">{extension.toUpperCase() || (isPdf ? "PDF" : isDoc ? "DOC" : "File")} · {config.label}{offline && " · Available offline"}</span>
        </span>
      </button>
      {hasRelatedCode && <Button variant="ghost" size="sm" onClick={handleOpenCode}>Code</Button>}
      {onFavorite && <IconButton label={isFavorite ? "Remove favorite" : "Add favorite"} variant="ghost" onClick={() => onFavorite(item)}>
        <Star size={16} className={isFavorite ? "text-primary fill-current" : ""} />
      </IconButton>}
      {onShare && <IconButton label="Copy share link" variant="ghost" onClick={() => onShare(item)}><Link2 size={16}/></IconButton>}
    </div>
  );
});

export default ResourceCard;
