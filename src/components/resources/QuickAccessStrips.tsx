"use client";

import { memo, useMemo } from "react";
import { Clock, Star, X } from "lucide-react";
import type { ResourceItem } from "@/lib/dataFetcher";
import type { FavoriteResource } from "@/lib/favoriteResources";
import type { RecentResource } from "@/lib/recentResources";
import { getReadingProgress } from "@/lib/readingProgress";
import { cleanResourceTitle } from "@/lib/titleUtils";
import { IconButton } from "@/components/ui/IconButton";

export const QuickAccessStrips = memo(function QuickAccessStrips({
  favoriteResources,
  recentResources,
  resourceById,
  onOpenResource,
  onJumpSubject,
  onUnfavorite,
}: {
  favoriteResources: FavoriteResource[];
  recentResources: RecentResource[];
  resourceById: Map<string, ResourceItem>;
  onOpenResource: (item: ResourceItem) => void;
  onJumpSubject: (subjectName: string) => void;
  onUnfavorite: (id: string, title: string) => void;
}) {
  const progressById = useMemo(() => {
    const map = new Map<string, number | null>();
    for (const r of favoriteResources.slice(0, 8)) {
      if (!map.has(r.id)) map.set(r.id, getReadingProgress(r.id));
    }
    for (const r of recentResources.slice(0, 8)) {
      if (!map.has(r.id)) map.set(r.id, getReadingProgress(r.id));
    }
    return map;
  }, [favoriteResources, recentResources]);

  if (favoriteResources.length === 0 && recentResources.length === 0) {
    return null;
  }

  return (
    <>
      {favoriteResources.length > 0 && (
        <div className="rounded-xl border border-border/70 bg-card/80 p-3 shadow-card">
          <div className="flex items-center gap-1.5 mb-2.5">
            <div className="flex h-6 w-6 items-center justify-center rounded-md border border-border bg-foreground text-background">
              <Star className="w-3 h-3 fill-current" />
            </div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted">
              Favorites
            </p>
            <span className="text-[10px] font-semibold text-muted tabular-nums">
              {favoriteResources.length}
            </span>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-0.5 scrollbar-none">
            {favoriteResources.slice(0, 8).map((r) => {
              const live = resourceById.get(r.id);
              const resume = progressById.get(r.id);
              return (
                <div
                  key={r.id}
                  className="group/fav relative shrink-0 max-w-[12rem] rounded-lg border border-border bg-surface/60 pl-2.5 pr-1 py-1.5 flex items-center gap-1.5 hover:bg-surface-hover hover:border-border-strong transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (live) onOpenResource(live);
                      else if (r.subject_name) onJumpSubject(r.subject_name);
                    }}
                    className="min-w-0 flex-1 text-left"
                    title={cleanResourceTitle(r.title)}
                  >
                    <p className="text-xs font-medium text-foreground truncate">
                      {cleanResourceTitle(r.title)}
                    </p>
                    <p className="text-[10px] text-muted truncate mt-0.5">
                      {r.subject_name}
                      {resume ? ` · Resume p.${resume}` : ""}
                    </p>
                  </button>
                  <IconButton
                    size="sm"
                    variant="ghost"
                    label="Remove from favorites"
                    className="opacity-70 group-hover/fav:opacity-100 shrink-0"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      onUnfavorite(r.id, r.title);
                    }}
                  >
                    <X className="w-3.5 h-3.5" />
                  </IconButton>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {recentResources.length > 0 && (
        <div className="rounded-xl border border-border/70 bg-surface/40 p-3">
          <div className="flex items-center gap-1.5 mb-2">
            <Clock className="w-3.5 h-3.5 text-muted" />
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted">
              Recently viewed
            </p>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-0.5 scrollbar-none">
            {recentResources.slice(0, 8).map((r) => {
              const live = resourceById.get(r.id);
              const resume = progressById.get(r.id);
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    if (live) onOpenResource(live);
                    else if (r.subject_name) onJumpSubject(r.subject_name);
                  }}
                  className="shrink-0 max-w-[11rem] rounded-lg border border-border bg-card px-2.5 py-2 text-left hover:bg-surface-hover transition-colors"
                  title={cleanResourceTitle(r.title)}
                >
                  <p className="text-xs font-medium text-foreground truncate">
                    {cleanResourceTitle(r.title)}
                  </p>
                  <p className="text-[10px] text-muted truncate mt-0.5">
                    {r.subject_name}
                    {resume ? ` · Resume p.${resume}` : ""}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
});
