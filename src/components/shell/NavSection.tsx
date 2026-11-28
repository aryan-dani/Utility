"use client";

import { useEffect, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { useLocalStorageBoolean, writeLocalStorageBoolean } from "@/lib/clientHooks";

export function NavSection({
  title,
  collapsed,
  hideCollapsedDivider = false,
  children,
}: {
  title: string;
  collapsed: boolean;
  /** Skip the hairline when the previous chrome already separates the first group. */
  hideCollapsedDivider?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="space-y-0.5">
      <div className="flex items-center px-2.5 relative overflow-hidden h-6">
        <div
          className="flex items-center gap-2 w-full transition-[opacity,transform] duration-200"
          style={{
            opacity: collapsed ? 0 : 1,
            transform: collapsed ? "translateX(-6px)" : undefined,
            pointerEvents: collapsed ? "none" : "auto",
          }}
        >
          <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted truncate">
            {title}
          </span>
          <div className="h-px flex-1 bg-border" />
        </div>

        {!hideCollapsedDivider && (
          <div
            className="absolute inset-0 flex items-center justify-center transition-opacity duration-200 pointer-events-none"
            style={{ opacity: collapsed ? 1 : 0 }}
          >
            <div className="w-3.5 h-px rounded-full bg-border" />
          </div>
        )}
      </div>
      {children}
    </div>
  );
}

export function CollapsibleNavSection({
  title,
  storageKey,
  defaultOpen = true,
  collapsed,
  hideCollapsedDivider = false,
  onLayoutChange,
  children,
}: {
  title: string;
  storageKey: string;
  defaultOpen?: boolean;
  collapsed: boolean;
  hideCollapsedDivider?: boolean;
  onLayoutChange?: () => void;
  children: ReactNode;
}) {
  const open = useLocalStorageBoolean(storageKey, defaultOpen);

  useEffect(() => {
    onLayoutChange?.();
  }, [open, collapsed, onLayoutChange]);

  const toggle = () => {
    writeLocalStorageBoolean(storageKey, !open);
  };

  if (collapsed) {
    return (
      <NavSection
        title={title}
        collapsed
        hideCollapsedDivider={hideCollapsedDivider}
      >
        {open ? children : null}
      </NavSection>
    );
  }

  return (
    <div className="space-y-0.5">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        className="flex items-center gap-2 w-full px-2.5 h-6 rounded-md hover:bg-surface/70 text-muted hover:text-foreground transition-colors"
      >
        <span className="text-[10px] font-bold uppercase tracking-[0.18em] truncate">
          {title}
        </span>
        <div className="h-px flex-1 bg-border" />
        <ChevronDown
          className={`w-3 h-3 shrink-0 transition-transform duration-200 ${
            open ? "rotate-180" : ""
          }`}
          aria-hidden
        />
      </button>
      {open ? children : null}
    </div>
  );
}
