"use client";

import { GraduationCap, Hash, Link2, Link2Off } from "lucide-react";
import { Button } from "@/components/ui";
import { formatShareCode } from "@/lib/clipboard";
import { notify } from "@/lib/toast";

interface ShareCodeCardProps {
  shareId: string;
  shareExpiresAt: string | null;
  links: { canonical: string; campus: string };
  sharing: boolean;
  formatSaved: (iso: string | null) => string;
  onRevoke: () => void;
}

async function copyText(value: string, ok: string, fail: string) {
  try {
    await navigator.clipboard.writeText(value);
    notify.success(ok);
  } catch {
    notify.error(fail);
  }
}

export function ShareCodeCard({
  shareId,
  shareExpiresAt,
  links,
  sharing,
  formatSaved,
  onRevoke,
}: ShareCodeCardProps) {
  return (
    <div className="space-y-3 rounded-xl border border-border bg-card p-3 sm:p-4">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
          Join code
        </p>
        <p className="mt-1 font-mono text-2xl font-semibold tracking-wide text-foreground">
          {formatShareCode(shareId)}
        </p>
        {shareExpiresAt && (
          <p className="mt-1 text-[11px] text-muted">
            Live until {formatSaved(shareExpiresAt)}. The share is a snapshot of the last save.
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant="secondary"
          onClick={() =>
            void copyText(formatShareCode(shareId), "Code copied", "Could not copy the code.")
          }
          disabled={sharing}
        >
          <Hash className="w-3.5 h-3.5" />
          Copy code
        </Button>
        <Button
          size="sm"
          variant="secondary"
          onClick={() =>
            void copyText(links.canonical, "Link copied", "Could not copy the link.")
          }
          disabled={sharing}
        >
          <Link2 className="w-3.5 h-3.5" />
          Copy link
        </Button>
        <Button
          size="sm"
          variant="secondary"
          onClick={() =>
            void copyText(
              links.campus,
              "Campus link copied",
              "Could not copy the campus link.",
            )
          }
          disabled={sharing}
        >
          <GraduationCap className="w-3.5 h-3.5" />
          Campus link
        </Button>
        <Button size="sm" variant="ghost" onClick={onRevoke} disabled={sharing}>
          <Link2Off className="w-3.5 h-3.5" />
          Revoke
        </Button>
      </div>
    </div>
  );
}
