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

  useFocusTrapDialog({ open, onClose, panelRef, lockOverscroll: true });

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-modal md:hidden" role="dialog" aria-modal="true" aria-labelledby={title ? titleId : undefined} aria-label={title ? undefined : "Options"}>
          <m.button
            type="button"
            aria-hidden="true"
            tabIndex={-1}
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
              "phone-sheet absolute inset-x-0 bottom-0 flex flex-col overflow-hidden",
              "rounded-t-2xl border border-border bg-card shadow-lg",
              className,
            )}
          >
            <div className="mx-auto mt-2 h-1 w-9 shrink-0 rounded-full bg-border" aria-hidden />
            <div className="flex items-center justify-between gap-3 pb-2 pt-1 shrink-0">
              {title ? (
                <h2 id={titleId} className="text-xl font-semibold text-foreground truncate">{title}</h2>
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
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-3">{children}</div>
          </m.div>
        </div>
      )}
    </AnimatePresence>
  );
}
