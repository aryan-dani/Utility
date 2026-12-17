"use client";

import { memo } from "react";
import { ArrowRight } from "lucide-react";
import type { CommandItem } from "@/lib/commandPalette/searchIndex";
import { HighlightText } from "@/components/ui/HighlightText";

export const CommandPaletteRow = memo(function CommandPaletteRow({
  item,
  globalIdx,
  isSelected,
  query,
  onSelectIndex,
  onPointerMode,
}: {
  item: CommandItem;
  globalIdx: number;
  isSelected: boolean;
  query: string;
  onSelectIndex: (idx: number) => void;
  onPointerMode: () => void;
}) {
  const Icon = item.icon;

  return (
    <button
      data-glass-cursor=""
      type="button"
      tabIndex={-1}
      data-index={globalIdx}
      data-selected={isSelected}
      onClick={item.action}
      onMouseMove={() => {
        onPointerMode();
        onSelectIndex(globalIdx);
      }}
      onMouseEnter={() => onSelectIndex(globalIdx)}
      className={`relative w-full flex items-center gap-3 px-3.5 py-3 min-h-11 rounded-xl text-left transition-[background-color,border-color,color] duration-150 text-sm group border focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0 ${
        isSelected
          ? "bg-foreground/[0.085] border-foreground/10 text-foreground font-semibold"
          : "border-transparent text-foreground-subtle hover:bg-surface/30 hover:text-foreground active:bg-surface/50"
      }`}
    >

      <div
        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
          isSelected
            ? "bg-background border border-border text-primary shadow-sm"
            : "bg-surface/60 border border-border/50 text-muted group-hover:text-foreground"
        }`}
      >
        <Icon className="w-4 h-4" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="truncate">
          <HighlightText text={item.title} query={query} />
        </p>
        {item.hint && (
          <p className="text-[10px] text-muted truncate mt-0.5 font-medium">
            {item.hint}
          </p>
        )}
      </div>
      {item.badge && (
        <span
          className={`text-[10px] px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider transition-colors ${
            isSelected
              ? "bg-background border border-border text-foreground shadow-sm"
              : "bg-surface border border-border/80 text-muted"
          }`}
        >
          {item.badge}
        </span>
      )}
      {item.shortcut && (
        <kbd
          className={`hidden sm:inline-flex px-2 py-0.5 text-[10px] font-bold rounded shadow-sm transition-colors ${
            isSelected
              ? "bg-background border border-border text-foreground shadow-sm"
              : "bg-surface border border-border/85 text-muted"
          }`}
        >
          Alt+{item.shortcut}
        </kbd>
      )}
      {isSelected && <ArrowRight className="w-4 h-4 shrink-0 text-muted" />}
    </button>
  );
});
