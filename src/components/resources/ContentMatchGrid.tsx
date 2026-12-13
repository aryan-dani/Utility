"use client";

import { memo } from "react";
import { FileSearch, Loader2 } from "lucide-react";
import type { ResourceItem } from "@/lib/dataFetcher";
import type { RAGSearchResult } from "@/lib/ragSearch";
import { pageFromSectionLabel } from "@/lib/resourceUrl";
import { cleanResourceTitle } from "@/lib/titleUtils";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";

export const ContentMatchGrid = memo(function ContentMatchGrid({
  results,
  searching,
  resourceById,
  onOpenResource,
}: {
  results: RAGSearchResult[];
  searching: boolean;
  resourceById: Map<string, ResourceItem>;
  onOpenResource: (item: ResourceItem, page?: number | null) => void;
}) {
  if (results.length === 0 && !searching) return null;

  const openHit = (result: RAGSearchResult) => {
    if (!result.resource_id) return;
    const resource = resourceById.get(result.resource_id);
    if (!resource) return;
    onOpenResource(
      resource,
      result.section_label ? pageFromSectionLabel(result.section_label) : null,
    );
  };

  return (
    <div className="space-y-4 bg-surface/40 border border-border rounded-xl p-5 shadow-sm overflow-hidden">
      <div className="flex items-center gap-2.5 border-b border-border pb-3">
        <div className="w-7 h-7 rounded-lg bg-surface border border-border flex items-center justify-center text-foreground">
          {searching ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <FileSearch className="w-3.5 h-3.5" />
          )}
        </div>
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
            Content Matches
          </h3>
          <p className="text-[10px] font-medium text-muted">
            Matches inside documents
            {results.length > 0 ? ` · ${results.length} snippets` : ""}
            {searching ? " · searching…" : ""}
          </p>
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {results.map((result, idx) => (
          <Card
            key={`${result.resource_id}-${idx}`}
            hover
            padding="sm"
            role="button"
            tabIndex={0}
            onClick={() => openHit(result)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                openHit(result);
              }
            }}
            className="group text-left cursor-pointer flex flex-col justify-between h-full shadow-xs"
          >
            <div>
              <Badge className="text-[10px]">{result.subject_name}</Badge>
              <h4
                className="text-sm font-medium text-foreground mt-2 mb-2 line-clamp-1 group-hover:text-primary transition-colors"
                title={result.title}
              >
                {cleanResourceTitle(result.title)}
              </h4>
              <div className="border-l-2 border-border-strong pl-3 text-xs text-muted leading-relaxed font-mono line-clamp-3">
                &ldquo;...{result.snippet}...&rdquo;
              </div>
            </div>
            <div className="mt-3 pt-2 border-t border-border flex items-center justify-between text-[10px] font-medium uppercase tracking-wider text-muted group-hover:text-foreground transition-colors">
              <span>Open document</span>
              <span>→</span>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
});
