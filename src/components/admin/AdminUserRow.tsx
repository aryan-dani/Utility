"use client";

import Image from "next/image";
import { memo } from "react";
import { ChevronDown, ChevronRight, Loader2, Trash } from "lucide-react";
import { HighlightText } from "@/components/admin/AdminCharts";
import { formatWhen } from "@/lib/admin/format";
import type { AdminUser, UserUsageRow } from "@/lib/admin/types";

interface AdminUserRowProps {
  usr: AdminUser;
  uid: string;
  searchQuery: string;
  expanded: boolean;
  usageRows: UserUsageRow[] | undefined;
  loadingUsage: boolean;
  removing: boolean;
  canRemove: boolean;
  onToggle: (uid: string) => void;
  onRemove: (uid: string, label: string) => void;
}

export const AdminUserRow = memo(function AdminUserRow({
  usr,
  uid,
  searchQuery,
  expanded,
  usageRows,
  loadingUsage,
  removing,
  canRemove,
  onToggle,
  onRemove,
}: AdminUserRowProps) {
  const display = usr.displayName || usr.email?.split("@")[0] || "Student";

  return (
    <>
      <tr
        className="hover:bg-surface/10 transition-colors cursor-pointer"
        onClick={() => onToggle(uid)}
      >
        <td className="p-4 text-muted">
          {expanded ? (
            <ChevronDown className="w-3.5 h-3.5" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5" />
          )}
        </td>
        <td className="p-4">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-foreground text-background flex items-center justify-center text-xs font-black overflow-hidden border border-border/60 shrink-0">
              {usr.photoURL ? (
                <Image
                  src={usr.photoURL}
                  alt=""
                  width={32}
                  height={32}
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                  unoptimized
                />
              ) : (
                display[0] ?? "?"
              )}
            </div>
            <div className="min-w-0">
              <HighlightText
                text={display}
                query={searchQuery}
                className="font-semibold text-foreground block truncate"
              />
              <span className="text-[9px] font-extrabold uppercase tracking-wide text-muted block mt-0.5">
                {usr.provider || "Unknown"} · {usr.branch || "AIDS"} Sem{" "}
                {usr.semester || "-"}
              </span>
            </div>
          </div>
        </td>
        <td className="p-4 text-muted font-mono">
          <HighlightText text={usr.email || "No email"} query={searchQuery} />
        </td>
        <td className="p-4 font-bold text-foreground tabular-nums">
          {usr.resourceOpenCount || 0}
        </td>
        <td className="p-4 text-muted max-w-[12rem] truncate">
          {usr.lastOpenedTitle || "-"}
        </td>
        <td className="p-4 text-muted font-mono whitespace-nowrap">
          {formatWhen(usr.lastActive)}
        </td>
        <td className="p-4">
          {canRemove ? (
            <button
              type="button"
              disabled={removing}
              onClick={(e) => {
                e.stopPropagation();
                onRemove(uid, usr.displayName || usr.email || uid);
              }}
              className="p-1.5 text-muted hover:text-destructive hover:bg-destructive/10 rounded-lg disabled:opacity-50 transition-colors"
              title="Remove Firestore profile"
              aria-label={`Remove ${usr.displayName || usr.email || uid}`}
            >
              {removing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Trash className="w-3.5 h-3.5" />
              )}
            </button>
          ) : (
            <span className="text-[9px] font-bold uppercase text-muted">You</span>
          )}
        </td>
      </tr>
      {expanded && (
        <tr className="bg-surface/20">
          <td colSpan={7} className="p-4 sm:px-8">
            {loadingUsage ? (
              <div className="flex items-center gap-2 text-xs text-muted py-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Loading frequent files…
              </div>
            ) : !usageRows || usageRows.length === 0 ? (
              <p className="text-xs text-muted py-2">
                No in-app resource opens recorded for this user yet.
              </p>
            ) : (
              <ul className="space-y-2">
                {usageRows.map((row) => (
                  <li
                    key={`${uid}-${row.id}`}
                    className="flex items-center justify-between gap-3 text-xs rounded-xl border border-border/70 bg-card px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-foreground truncate">
                        {row.title}
                      </p>
                      <p className="text-2xs text-muted truncate">
                        {row.subject || "Uncategorized"}
                        {row.lastOpenedAt
                          ? ` · ${formatWhen(row.lastOpenedAt)}`
                          : ""}
                      </p>
                    </div>
                    <span className="font-bold tabular-nums text-foreground shrink-0">
                      {row.count}×
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </td>
        </tr>
      )}
    </>
  );
});
