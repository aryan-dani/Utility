"use client";

import { notify } from "@/lib/toast";

export type ClipboardPreviewState = {
  code: string;
  status: "loading" | "ready" | "error";
  text: string;
};

export function CommandClipboardPanel({
  clip,
}: {
  clip: ClipboardPreviewState;
}) {
  return (
    <div className="border-b border-border px-4 py-3 space-y-2">
      <p className="text-xs font-medium text-muted">Clipboard {clip.code}</p>
      <pre className="max-h-32 overflow-auto whitespace-pre-wrap text-sm font-mono">
        {clip.status === "loading" ? "Loading…" : clip.text || "(empty)"}
      </pre>
      {clip.status === "ready" && (
        <button
          type="button"
          className="h-8 px-3 rounded-lg border border-border text-xs font-medium hover:bg-surface transition-colors"
          onClick={() => {
            void navigator.clipboard.writeText(clip.text);
            notify.success("Copied");
          }}
        >
          Copy
        </button>
      )}
    </div>
  );
}
