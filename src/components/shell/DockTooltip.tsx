"use client";

import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, m } from "framer-motion";
import { useIsClient } from "@/lib/clientHooks";
import { useMotionSafe } from "@/lib/motion";

interface DockTooltipProps {
  label: string;
  badge?: string;
  shortcut?: string;
  disabled?: boolean;
  children: (props: {
    ref: React.RefObject<HTMLElement | null>;
    onMouseEnter: () => void;
    onMouseLeave: () => void;
    onFocus: () => void;
    onBlur: () => void;
  }) => React.ReactNode;
}

export function DockTooltip({
  label,
  badge,
  shortcut,
  disabled = false,
  children,
}: DockTooltipProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(
    null,
  );
  const mounted = useIsClient();
  const triggerRef = useRef<HTMLElement | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const motionSafe = useMotionSafe();

  useEffect(() => {
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      setOpen(false);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const showTooltip = () => {
    if (disabled) return;
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    if (triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      setCoords({
        top: rect.top + rect.height / 2,
        left: rect.right + 12,
      });
      setOpen(true);
    }
  };

  const hideTooltip = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => {
      setOpen(false);
    }, 50);
  };

  return (
    <>
      {children({
        ref: triggerRef,
        onMouseEnter: showTooltip,
        onMouseLeave: hideTooltip,
        onFocus: showTooltip,
        onBlur: hideTooltip,
      })}

      {mounted &&
        createPortal(
          <AnimatePresence>
            {open && coords && !disabled && (
              <m.div
                key="dock-tooltip"
                {...motionSafe.tooltip}
                style={{
                  position: "fixed",
                  top: coords.top,
                  left: coords.left,
                  translate: "0 -50%",
                  originX: 0,
                  zIndex: 9999,
                  pointerEvents: "none",
                }}
                className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-foreground text-background text-xs font-semibold shadow-2xl border border-background/20 whitespace-nowrap"
              >
                <span>{label}</span>
                {badge && (
                  <span className="px-1.5 py-0.5 rounded-md bg-background/20 text-background text-[9px] font-bold uppercase tracking-wider">
                    {badge}
                  </span>
                )}
                {shortcut && (
                  <kbd className="px-1.5 py-0.5 rounded-md bg-background/20 text-background text-[10px] font-mono font-medium">
                    {shortcut}
                  </kbd>
                )}
              </m.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </>
  );
}
