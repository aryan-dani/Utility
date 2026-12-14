"use client";

import { useId, useRef, type ReactNode } from "react";
import { AnimatePresence, m } from "framer-motion";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/Button";
import { useMotionSafe } from "@/lib/motion";
import { useFocusTrapDialog } from "@/lib/hooks/useFocusTrapDialog";

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function Sheet({
  open,
  onClose,
  title,
  children,
  className,
}: SheetProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const motionSafe = useMotionSafe();

  useFocusTrapDialog({
    open,
    onClose,
    panelRef,
  });

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-modal md:hidden" role="dialog" aria-modal="true" aria-labelledby={title ? titleId : undefined} aria-label={title ? undefined : "Options"}>
          <m.button
            type="button"
            aria-label="Close sheet"
            {...motionSafe.fade}
            transition={{ duration: motionSafe.duration }}
            onClick={onClose}
            className="absolute inset-0 bg-background/80"
          />
          <m.div
            ref={panelRef}
            {...motionSafe.sheet}
            transition={{ duration: motionSafe.duration, ease: motionSafe.ease }}
            className={cn(
              "absolute inset-x-0 bottom-0 max-h-[min(88vh,720px)] flex flex-col",
              "rounded-t-2xl border border-border bg-card shadow-lg",
              "pb-[env(safe-area-inset-bottom)]",
              className,
            )}
          >
            <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-border" aria-hidden />
            <div className="flex items-center justify-between gap-3 px-4 py-3 shrink-0">
              {title ? (
                <h2 id={titleId} className="text-sm font-semibold text-foreground truncate">{title}</h2>
              ) : (
                <span />
              )}
              <Button
                variant="ghost"
                size="sm"
                onClick={onClose}
                aria-label="Close"
                className="tap-target shrink-0"
              >
                <X className="w-4 h-4" />
              </Button>
            </div>
            <div className="overflow-y-auto flex-1 px-3 pb-4">{children}</div>
          </m.div>
        </div>
      )}
    </AnimatePresence>
  );
}
