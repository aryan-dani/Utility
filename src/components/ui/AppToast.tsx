"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import {
  AlertCircle,
  Check,
  Info,
  Loader2,
  RefreshCw,
  Star,
  StarOff,
  X,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/Button";
import { MOTION_EASE } from "@/lib/motion";

export type AppToastKind =
  | "success"
  | "error"
  | "info"
  | "star"
  | "unstar"
  | "loading"
  | "update";

export interface AppToastProps {
  kind?: AppToastKind;
  title: string;
  description?: string;
  action?: {
    label: string;
    onClick: () => void;
  };
  secondaryAction?: {
    label: string;
    onClick: () => void;
  };
  icon?: ReactNode;
  onDismiss?: () => void;
  showClose?: boolean;
}

const kindIcon: Record<AppToastKind, ReactNode> = {
  success: <Check className="toast-check w-3.5 h-3.5" strokeWidth={2.5} />,
  error: <AlertCircle className="w-3.5 h-3.5" strokeWidth={2.25} />,
  info: <Info className="w-3.5 h-3.5" strokeWidth={2.25} />,
  star: <Star className="w-3.5 h-3.5 fill-current" strokeWidth={2} />,
  unstar: <StarOff className="w-3.5 h-3.5" strokeWidth={2.25} />,
  loading: <Loader2 className="w-3.5 h-3.5 animate-spin" strokeWidth={2.25} />,
  update: <RefreshCw className="w-3.5 h-3.5" strokeWidth={2.25} />,
};

const kindMeta: Record<AppToastKind, string> = {
  success: "Success",
  error: "Error",
  info: "Notice",
  star: "Favorites",
  unstar: "Favorites",
  loading: "Working",
  update: "System",
};

/** Fades new content in over the old when `id` changes; still on first mount. */
function Crossfade({ id, className, children }: { id: string; className?: string; children: ReactNode }) {
  const [shown, setShown] = useState({ id, node: children, previous: null as ReactNode });
  if (shown.id !== id) setShown({ id, node: children, previous: shown.node });

  return (
    <span className="relative block min-w-0">
      {shown.previous ? (
        <span
          key={`out-${shown.id}`}
          className={cn("toast-swap-out absolute inset-x-0 top-0 block", className)}
          onAnimationEnd={() => setShown((current) => ({ ...current, previous: null }))}
          aria-hidden
        >
          {shown.previous}
        </span>
      ) : null}
      <span key={shown.id} className={cn("block", shown.previous !== null && "toast-swap-in", className)}>
        {children}
      </span>
    </span>
  );
}

/** Eases the card to its new height when an update in place adds or drops lines. */
function useHeightMorph(content: string) {
  const ref = useRef<HTMLDivElement>(null);
  const last = useRef(0);
  useLayoutEffect(() => {
    const card = ref.current;
    if (!card) return;
    const from = last.current;
    const to = card.offsetHeight;
    last.current = to;
    if (!from || from === to || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // A microtask runs after sonner has measured the final height, before paint.
    queueMicrotask(() => {
      card.animate([{ height: `${from}px` }, { height: `${to}px` }], {
        duration: 240,
        easing: `cubic-bezier(${MOTION_EASE.join(",")})`,
      });
    });
  }, [content]);
  return ref;
}

export function AppToast({
  kind = "info",
  title,
  description,
  action,
  secondaryAction,
  icon,
  onDismiss,
  showClose = false,
}: AppToastProps) {
  const isError = kind === "error";
  const isUpdate = kind === "update";
  const isEmphasis = kind === "star" || isUpdate;
  const hasActions = Boolean(action || secondaryAction);
  const ref = useHeightMorph(`${kind}|${title}|${description ?? ""}`);

  useEffect(() => {
    if (!onDismiss) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      const host = ref.current?.closest("[data-sonner-toast]");
      const active = document.activeElement;
      if (!host || !(active instanceof Node) || !host.contains(active)) return;
      event.preventDefault();
      onDismiss();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onDismiss, ref]);

  return (
    <div
      ref={ref}
      className="app-toast-content glass-float pointer-events-auto w-[min(100vw-2rem,22rem)] overflow-hidden rounded-[var(--radius-2xl)]"
      data-tone={isError ? "error" : isUpdate ? "update" : undefined}
      role="status"
    >
      {/* Title bar - matches WindowChrome */}
      <div
        className={cn(
          "app-toast-part flex items-center gap-2 border-b px-3 py-2",
          isError
            ? "border-destructive/25 bg-destructive/5"
            : isUpdate
              ? "border-border bg-foreground/[0.04]"
              : "border-border bg-surface/80",
        )}
      >
        <div
          className={cn(
            "flex h-7 w-7 shrink-0 items-center justify-center rounded-md border transition-[color,background-color,border-color] duration-200",
            isError
              ? "border-destructive/30 bg-destructive/10 text-destructive"
              : isEmphasis
                ? "border-foreground/20 bg-foreground text-background"
                : "border-border bg-card text-foreground",
          )}
        >
          <Crossfade id={kind} className="toast-swap-icon">
            <span className="flex justify-center">{icon ?? kindIcon[kind]}</span>
          </Crossfade>
        </div>
        <p
          className={cn(
            "min-w-0 flex-1 truncate text-[10px] font-semibold uppercase tracking-[0.14em]",
            isError ? "text-destructive" : "text-muted",
          )}
        >
          <Crossfade id={kind}>{isUpdate ? "Update" : kindMeta[kind]}</Crossfade>
        </p>
        {showClose && onDismiss ? (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-border bg-card text-muted transition-colors hover:bg-surface-hover hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" strokeWidth={2.25} />
          </button>
        ) : null}
      </div>

      <div className={cn("app-toast-part px-3.5 py-3", isUpdate && "py-3.5")}>
        <p
          className={cn(
            "font-semibold tracking-tight text-foreground",
            isUpdate ? "text-base" : "text-sm",
          )}
        >
          <Crossfade id={title}>{title}</Crossfade>
        </p>
        {description ? (
          <p
            className={cn(
              "mt-1 leading-relaxed text-muted",
              isUpdate ? "text-[13px]" : "text-xs",
            )}
          >
            <Crossfade id={description}>{description}</Crossfade>
          </p>
        ) : null}

        {hasActions ? (
          <div
            className={cn(
              "mt-3 flex items-center gap-2 border-t border-border/70 pt-3",
              secondaryAction ? "justify-between" : "justify-end",
            )}
          >
            {secondaryAction ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={secondaryAction.onClick}
                className="min-h-8 rounded-lg px-3"
              >
                {secondaryAction.label}
              </Button>
            ) : (
              <span />
            )}
            {action ? (
              <Button
                size="sm"
                variant={isError ? "destructive" : "primary"}
                onClick={action.onClick}
                className="min-h-8 rounded-lg px-3.5"
              >
                {action.label}
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
