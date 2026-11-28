"use client";

import { cn } from "@/lib/cn";

export function Switch({
  checked,
  onCheckedChange,
  disabled,
  label,
  className,
}: {
  checked: boolean;
  onCheckedChange: (next: boolean) => void;
  disabled?: boolean;
  label?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        "relative inline-flex h-6 w-10 shrink-0 items-center rounded-full border p-0.5 transition-colors duration-[var(--dur-fast)] ease-[var(--ease-out-premium)]",
        checked
          ? "border-foreground bg-foreground"
          : "border-border bg-surface hover:border-border-strong",
        disabled && "opacity-40 cursor-not-allowed",
        className,
      )}
    >
      <span
        className={cn(
          "block h-4.5 w-4.5 rounded-full bg-background shadow-xs transition-transform duration-[var(--dur-fast)] ease-[var(--ease-out-premium)]",
          checked ? "translate-x-4" : "translate-x-0",
        )}
      />
    </button>
  );
}
