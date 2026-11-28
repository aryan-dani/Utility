"use client";

import { memo } from "react";
import { Code2, FileText, Table2 } from "lucide-react";
import { m as motion, useReducedMotion } from "framer-motion";
import type { ResourceItem } from "@/lib/dataFetcher";
import { getResourceFileRole } from "@/lib/resourceGroups";
import { MOTION } from "@/lib/motion";
import { cleanResourceTitle, shortCodeLabel } from "@/lib/titleUtils";

function siblingIcon(item: ResourceItem) {
  const role = getResourceFileRole(item);
  if (role === "dataset") return <Table2 className="h-3.5 w-3.5 text-muted shrink-0" />;
  if (role === "notebook" || role === "code") {
    return <Code2 className="h-3.5 w-3.5 text-muted shrink-0" />;
  }
  return <FileText className="h-3.5 w-3.5 text-muted shrink-0" />;
}

function siblingLabel(item: ResourceItem): string {
  const role = getResourceFileRole(item);
  if (role === "dataset" || role === "notebook" || role === "code") {
    return shortCodeLabel(item.title);
  }
  return cleanResourceTitle(item.title);
}

export const ViewerRelatedBar = memo(function ViewerRelatedBar({
  label,
  items,
  onOpenRelated,
}: {
  label: string;
  items: ResourceItem[];
  onOpenRelated?: (item: ResourceItem) => void;
}) {
  const reduceMotion = useReducedMotion();

  return (
    <motion.div
      initial={reduceMotion ? false : { y: 20, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{
        delay: reduceMotion ? 0 : MOTION.duration.fast,
        duration: MOTION.duration.base,
        ease: MOTION.ease,
      }}
      className="viewer-fullscreen-related absolute bottom-4 inset-x-0 z-10 flex justify-center px-4 pointer-events-none"
    >
      <div className="pointer-events-auto flex flex-col sm:flex-row items-stretch sm:items-center gap-2 bg-card border border-border rounded-2xl pl-3 pr-1.5 py-1.5 shadow-popover max-w-[min(96vw,48rem)]">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex items-center gap-1.5 h-8 shrink-0">
            <Code2 className="h-3.5 w-3.5 text-muted" />
            <span className="text-[10px] font-bold uppercase tracking-wider text-muted whitespace-nowrap leading-none">
              {label}
            </span>
          </div>
          <div className="w-px h-4 bg-border shrink-0" />
          <div className="flex items-center flex-wrap gap-1.5 min-w-0">
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onOpenRelated?.(item)}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl bg-surface hover:bg-surface-hover border border-border text-xs font-medium text-foreground transition-colors max-w-full leading-none"
                title={item.title}
              >
                {siblingIcon(item)}
                <span className="truncate">{siblingLabel(item)}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </motion.div>
  );
});
