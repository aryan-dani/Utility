"use client";

import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { m, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/cn";

export type SegmentedOption<T extends string | number> = {
  value: T;
  label: ReactNode;
};

export interface SegmentedProps<T extends string | number> {
  value: T;
  options: SegmentedOption<T>[];
  onChange: (value: T) => void;
  disabled?: boolean;
  size?: "sm" | "md";
  className?: string;
  "aria-label"?: string;
}

const sizeClasses = {
  sm: "min-h-11 sm:min-h-8 px-2.5 text-xs whitespace-nowrap",
  md: "min-h-11 sm:min-h-9 px-3 text-sm whitespace-nowrap",
};

export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  disabled = false,
  size = "md",
  className,
  "aria-label": ariaLabel,
}: SegmentedProps<T>) {
  const indicatorId = useId();
  const reduce = useReducedMotion();
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const selectedIndex = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  );

  const selectIndex = (index: number) => {
    if (disabled || options.length === 0) return;
    onChange(options[index].value);
    buttonRefs.current[index]?.focus();
  };

  const move = (delta: number) => {
    if (disabled || options.length === 0) return;
    const next = (selectedIndex + delta + options.length) % options.length;
    selectIndex(next);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      e.preventDefault();
      move(1);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      e.preventDefault();
      move(-1);
    } else if (e.key === "Home") {
      e.preventDefault();
      selectIndex(0);
    } else if (e.key === "End") {
      e.preventDefault();
      selectIndex(options.length - 1);
    }
  };

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      onKeyDown={onKeyDown}
      className={cn(
        "segmented inline-flex items-center gap-0.5 rounded-xl border border-border bg-surface/75 p-1 shadow-2xs",
        className,
      )}
    >
      {options.map((opt, index) => {
        const active = opt.value === value;
        return (
          <button
            data-glass-cursor=""
            ref={(el) => {
              buttonRefs.current[index] = el;
            }}
            key={String(opt.value)}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={active ? 0 : -1}
            disabled={disabled}
            onClick={() => onChange(opt.value)}
            className={cn(
              "relative isolate inline-flex flex-1 items-center justify-center rounded-lg font-medium tracking-tight transition-[background-color,color,box-shadow] duration-[var(--dur-fast)] ease-[var(--ease-out-premium)] disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
              sizeClasses[size],
              active
                ? "text-background font-semibold"
                : "text-muted hover:text-foreground hover:bg-card/50",
            )}
          >
            {active && (
              <m.span
                aria-hidden
                layoutId={reduce ? undefined : indicatorId}
                className="segment-selection pointer-events-none absolute inset-0 -z-10 rounded-[inherit] bg-foreground"
                transition={{ type: "spring", stiffness: 490, damping: 38 }}
              />
            )}
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
