"use client";

import { useId, useRef, type ReactNode } from "react";
import { AnimatePresence, m } from "framer-motion";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/Button";
import { useMotionSafe } from "@/lib/motion";
import { useFocusTrapDialog } from "@/lib/hooks/useFocusTrapDialog";

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  /** sm: narrow dialog, md: default, lg: wide */
  size?: "sm" | "md" | "lg" | "full";
  showClose?: boolean;
  className?: string;
}

const sizeClasses = {
  sm: "max-w-md",
  md: "max-w-lg",
  lg: "max-w-2xl",
  full: "max-w-4xl",
};

export function Modal({
  open,
  onClose,
  title,
  children,
  size = "md",
  showClose = true,
  className,
}: ModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const motionSafe = useMotionSafe();

  useFocusTrapDialog({
    open,
    onClose,
    panelRef,
    lockOverscroll: true,
  });

  return (
    <AnimatePresence>
      {open && (
        <div
          className="phone-dialog-layer fixed inset-0 z-modal flex items-center justify-center p-4 sm:p-6"
        >
          <m.button
            type="button"
            aria-hidden="true"
            tabIndex={-1}
            {...motionSafe.fade}
            transition={{ duration: motionSafe.duration }}
            onClick={onClose}
            className="absolute inset-0 bg-background/75 backdrop-blur-sm"
          />

          <m.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={title ? titleId : undefined}
            aria-label={title ? undefined : "Dialog"}
            {...motionSafe.pop}
            transition={{ duration: motionSafe.duration, ease: motionSafe.ease }}
            className={cn(
              "glass-panel relative z-modal w-full rounded-2xl border border-border bg-card shadow-lg",
              "max-h-[min(85dvh,720px,100%)] flex flex-col overflow-hidden",
              sizeClasses[size],
              className,
            )}
          >
            {(title || showClose) && (
              <div className="flex items-center justify-between gap-3 border-b border-border px-4 sm:px-5 py-3 shrink-0">
                {title ? (
                  <h2 id={titleId} className="text-sm font-semibold text-foreground truncate">
                    {title}
                  </h2>
                ) : (
                  <span />
                )}
                {showClose && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={onClose}
                    aria-label="Close"
                    className="tap-target shrink-0 -mr-1"
                  >
                    <X className="w-4 h-4" />
                  </Button>
                )}
              </div>
            )}
            <div className="min-h-0 overflow-y-auto overscroll-contain flex-1 p-4 sm:p-5">{children}</div>
          </m.div>
        </div>
      )}
    </AnimatePresence>
  );
}
