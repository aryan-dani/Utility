"use client";

import { memo } from "react";
import { Search, X } from "lucide-react";
import { m as motion } from "framer-motion";
import type { ResourceFilter } from "@/lib/resourceUrl";
import { RESOURCE_FILTERS } from "@/lib/resources/filters";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useMotionSafe } from "@/lib/motion";

export const VaultFilterHeader = memo(function VaultFilterHeader({
  selectedSubject,
  summaryHint,
  searchQuery,
  selectedFilter,
  filteredCount,
  filterCounts,
  onSearchChange,
  onSelectFilter,
  onClearFilters,
}: {
  selectedSubject: string;
  summaryHint: string;
  searchQuery: string;
  selectedFilter: ResourceFilter;
  filteredCount: number;
  filterCounts: Record<ResourceFilter, number>;
  onSearchChange: (val: string) => void;
  onSelectFilter: (filter: ResourceFilter) => void;
  onClearFilters: () => void;
}) {
  const { reduce, spring } = useMotionSafe();
  const hasFilters = Boolean(searchQuery) || (selectedFilter !== "all" && selectedFilter !== "social");

  return (
    <div className="vault-filters flex flex-col gap-2 border-b border-border pb-2">
      <div className="hidden lg:flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <h2 className="text-xl font-bold text-foreground tracking-tight">
            {selectedSubject}
          </h2>
          {hasFilters && (
            <div className="flex items-center gap-2">
              <Badge>
                {filteredCount} {filteredCount !== 1 ? "results" : "result"}
              </Badge>
              <Button
                variant="ghost"
                size="sm"
                onClick={onClearFilters}
                className="underline underline-offset-4"
              >
                Clear filters
              </Button>
            </div>
          )}
        </div>
        {summaryHint && (
          <p className="text-xs text-muted font-medium">{summaryHint}</p>
        )}
      </div>

      {selectedFilter !== "social" && (
        <div className="flex min-w-0 items-center gap-1.5">
          <div className="relative min-w-0 flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted pointer-events-none" />
            <Input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search files and topics…"
              className="min-h-11 pl-9"
              aria-label="Search vault"
              enterKeyHint="search"
            />
          </div>
          {hasFilters && (
            <button type="button" aria-label="Clear filters" onClick={onClearFilters} className="tap-target shrink-0 rounded-lg border border-border bg-surface lg:hidden">
              <X className="h-4 w-4" aria-hidden />
            </button>
          )}
        </div>
      )}

      <div className="flex gap-1.5 overflow-x-auto overscroll-x-contain pb-1 -mb-1 scrollbar-none relative">
        {RESOURCE_FILTERS.map(({ value, label, Icon }) => {
          const count = filterCounts[value] ?? 0;
          const active =
            value === "writeup"
              ? selectedFilter === "writeup" || selectedFilter === "codes"
              : selectedFilter === value;
          if (value !== "all" && value !== "social" && count === 0) {
            return null;
          }
          return (
            <Button
              key={value}
              variant={active ? "primary" : "secondary"}
              size="sm"
              aria-pressed={active}
              onClick={() => onSelectFilter(value)}
              className={`inline-flex items-center gap-1.5 min-h-11 md:min-h-8 px-2.5 text-xs font-medium whitespace-nowrap flex-shrink-0 relative ${
                active ? "border-transparent shadow-xs" : ""
              }`}
            >
              {active && (
                <motion.div
                  layoutId={reduce ? undefined : "activeFilter"}
                  className="absolute inset-0 bg-primary rounded-lg -z-10"
                  transition={reduce ? { duration: 0 } : spring}
                />
              )}
              <Icon
                className={`w-3 h-3 z-10 ${
                  active ? "text-primary-foreground" : "text-muted"
                }`}
              />
              <span className="z-10">{label}</span>
              <Badge
                variant={active ? "active" : "default"}
                className={`text-[9px] z-10 ${
                  active
                    ? "bg-background/20 text-primary-foreground/70 border-transparent"
                    : ""
                }`}
              >
                {value === "social" ? "Q&A" : count}
              </Badge>
            </Button>
          );
        })}
      </div>
    </div>
  );
});
