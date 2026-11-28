"use client";

import { Eye, UploadCloud, X } from "lucide-react";

export function QAImageDropzoneOverlay({
  title,
  subtitle,
  compact = false,
}: {
  title: string;
  subtitle: string;
  compact?: boolean;
}) {
  return (
    <div
      className={`absolute inset-0 ${compact ? "z-20" : "z-30"} bg-card/95 border-2 border-dashed border-foreground/40 rounded-2xl flex flex-col items-center justify-center p-6 text-center`}
    >
      <UploadCloud
        className={`${compact ? "w-8 h-8" : "w-10 h-10"} text-foreground mb-2`}
      />
      <p className={`${compact ? "text-xs" : "text-sm"} font-bold text-foreground`}>
        {title}
      </p>
      <p className={`${compact ? "text-3xs" : "text-xs"} text-muted`}>{subtitle}</p>
    </div>
  );
}

export function QAAttachmentPreviewStrip({
  attachments,
  compact = false,
  onPreview,
  onRemove,
}: {
  attachments: string[];
  compact?: boolean;
  onPreview: (index: number) => void;
  onRemove: (index: number) => void;
}) {
  if (attachments.length === 0) return null;

  return (
    <div
      className={`flex flex-wrap gap-2.5 mb-3 ${
        compact ? "pt-2 border-t border-border/50" : ""
      }`}
    >
      {attachments.map((url, i) => (
        <div
          key={i}
          className={`relative group ${
            compact ? "w-18 h-18 bg-surface" : "w-20 h-20 bg-surface/60"
          } rounded-xl overflow-hidden border border-border shadow-xs`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={url}
            alt={`Attachment ${i + 1}`}
            className="w-full h-full object-cover"
          />
          <div
            className={`absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center ${
              compact ? "gap-1" : "gap-1.5"
            }`}
          >
            <button
              type="button"
              onClick={() => onPreview(i)}
              className="p-1 rounded-md bg-white/20 hover:bg-white/40 text-white transition-colors"
              title="View Fullscreen"
              aria-label={`View Attachment ${i + 1}`}
            >
              <Eye className={compact ? "w-3 h-3" : "w-3.5 h-3.5"} />
            </button>
            <button
              type="button"
              onClick={() => onRemove(i)}
              className="p-1 rounded-md bg-destructive/80 hover:bg-destructive text-white transition-colors"
              title="Remove"
              aria-label={`Remove Attachment ${i + 1}`}
            >
              <X className={compact ? "w-3 h-3" : "w-3.5 h-3.5"} />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
