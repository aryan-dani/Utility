"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import AppLink from "@/components/ui/AppLink";
import { AnimatePresence, m } from "framer-motion";
import { LogOut, User } from "lucide-react";
import { useMotionSafe } from "@/lib/motion";

export type MenuCoords = {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
};

export function NavUserPopover({
  open,
  coords,
  panelRef,
  collapsed,
  onClose,
  onLogout,
}: {
  open: boolean;
  coords: MenuCoords | null;
  panelRef: React.RefObject<HTMLDivElement | null>;
  collapsed: boolean;
  onClose: () => void;
  onLogout: () => void;
}) {
  const motionSafe = useMotionSafe();

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement;
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      onClose();
      if (opener instanceof HTMLElement) opener.focus({ preventScroll: true });
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return createPortal(
    <AnimatePresence>
      {open && coords && (
        <m.div
          ref={panelRef}
          {...(collapsed ? motionSafe.tooltip : motionSafe.menu)}
          style={{
            position: "fixed",
            left: coords.left,
            width: coords.width,
            top: coords.top,
            bottom: coords.bottom,
            originX: collapsed ? 0 : 0.5,
            originY: coords.bottom === undefined ? 0 : 1,
            zIndex: 150,
          }}
          className="glass-panel glass-popover border rounded-2xl overflow-hidden p-1.5 flex flex-col gap-0.5"
        >
          <AppLink
            href="/profile"
            onClick={onClose}
            className="flex items-center gap-2.5 w-full px-2.5 py-2 text-xs font-semibold text-foreground hover:bg-surface rounded-xl transition-colors text-left"
          >
            <User className="w-3.5 h-3.5 shrink-0 text-muted" />
            <span>Profile Settings</span>
          </AppLink>
          <button
            type="button"
            onClick={onLogout}
            className="flex items-center gap-2.5 w-full px-2.5 py-2 text-xs font-semibold text-destructive hover:bg-destructive/10 rounded-xl transition-colors text-left"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            <span>Sign out</span>
          </button>
        </m.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
