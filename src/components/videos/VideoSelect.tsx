"use client";

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, m } from "framer-motion";
import { Check, ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "@/lib/cn";
import { useMotionSafe } from "@/lib/motion";

export type VideoOption = { value: string; label: string };

/**
 * Same dark menu as the rest of the app: border, padding, chevron, focus, disabled.
 * The menu is portaled so a scrolling dialog cannot clip it.
 */
export function VideoSelect({
  id,
  value,
  options,
  onChange,
  placeholder = "Select",
  disabled = false,
  allowCustom = false,
}: {
  id?: string;
  value: string;
  options: VideoOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  allowCustom?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [box, setBox] = useState({ top: 0, left: 0, width: 0, opensUp: false });
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const motionSafe = useMotionSafe();

  const selected = options.find((option) => option.value === value);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (option) =>
        option.label.toLowerCase().includes(q) || option.value.toLowerCase().includes(q),
    );
  }, [options, query]);
  const custom = query.trim();
  const showCustom =
    allowCustom &&
    custom.length > 0 &&
    !options.some((option) => option.label.toLowerCase() === custom.toLowerCase() || option.value === custom);

  useLayoutEffect(() => {
    if (!open || !buttonRef.current) return;
    const place = () => {
      const rect = buttonRef.current?.getBoundingClientRect();
      if (!rect) return;
      const width = rect.width;
      const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
      const below = window.innerHeight - rect.bottom;
      const menuMax = Math.min(288, window.innerHeight * 0.4);
      const opensUp = below < 180 && rect.top > below;
      const top = opensUp
        ? Math.max(8, rect.top - menuMax - 6)
        : rect.bottom + 6;
      setBox({ top, left, width, opensUp });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      const target = event.target as Node;
      if (buttonRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
      setQuery("");
    };
    document.addEventListener("mousedown", onPointer);
    return () => document.removeEventListener("mousedown", onPointer);
  }, [open]);

  function choose(next: string) {
    onChange(next);
    setOpen(false);
    setQuery("");
  }

  return (
    <div className="relative">
      <button
        id={id}
        ref={buttonRef}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => {
          if (disabled) return;
          setOpen((current) => !current);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            setOpen(false);
            setQuery("");
          }
        }}
        className={cn(
          "flex h-9 w-full items-center justify-between gap-1.5 rounded-xl border border-border bg-card px-3 text-xs font-semibold text-foreground shadow-xs",
          "transition-[background-color,border-color,box-shadow] duration-150 hover:border-border-strong hover:bg-surface/80",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/20",
          "disabled:cursor-not-allowed disabled:opacity-40",
          open && "border-border-strong bg-surface/80 ring-2 ring-primary/20",
        )}
      >
        <span className={cn("truncate", !selected && "text-muted")}>
          {selected?.label ?? placeholder}
        </span>
        {box.opensUp && open ? (
          <ChevronUp className="h-3 w-3 shrink-0 text-foreground" />
        ) : (
          <ChevronDown className={cn("h-3 w-3 shrink-0", open ? "text-foreground" : "text-muted")} />
        )}
      </button>
      {typeof document !== "undefined"
        ? createPortal(
            <AnimatePresence>
              {open ? (
            <m.div
              ref={menuRef}
              id={listId}
              role="listbox"
              {...motionSafe.menu}
              style={{ top: box.top, left: box.left, width: box.width, originY: box.opensUp ? 1 : 0 }}
              className="fixed z-[250] max-h-[min(18rem,40vh)] overflow-y-auto overscroll-contain glass-panel glass-popover rounded-2xl border border-border p-1 shadow-popover"
            >
              {options.length > 8 ? (
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search…"
                  aria-label="Filter options"
                  className="mb-1 h-8 w-full rounded-lg border border-border bg-surface px-2 text-xs text-foreground outline-none focus-seamless"
                />
              ) : null}
              {filtered.map((option) => {
                const isSelected = option.value === value;
                return (
                  <button
                    key={option.value || "empty"}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => choose(option.value)}
                    className={cn(
                      "flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium",
                      isSelected
                        ? "bg-primary font-semibold text-primary-foreground"
                        : "text-muted hover:bg-surface hover:text-foreground",
                    )}
                  >
                    <span className="truncate">{option.label}</span>
                    {isSelected ? <Check className="h-3.5 w-3.5 shrink-0" /> : null}
                  </button>
                );
              })}
              {filtered.length === 0 && !showCustom ? (
                <p className="px-3 py-3 text-center text-xs text-muted">No matches</p>
              ) : null}
              {showCustom ? (
                <button
                  type="button"
                  onClick={() => choose(custom.slice(0, 80))}
                  className="mt-0.5 w-full rounded-lg px-3 py-2 text-left text-xs font-semibold text-foreground hover:bg-surface"
                >
                  Use “{custom}”
                </button>
              ) : null}
            </m.div>
              ) : null}
            </AnimatePresence>,
            document.body,
          )
        : null}
    </div>
  );
}
