"use client";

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

  return createPortal(
    <AnimatePresence>
      {open && coords && (
        <m.div
          ref={panelRef}
          initial={
            motionSafe.reduce
              ? false
              : {
                  opacity: 0,
                  y: collapsed ? 0 : 4,
                  x: collapsed ? -6 : 0,
                  scale: 0.96,
                }
          }
          animate={{ opacity: 1, y: 0, x: 0, scale: 1 }}
          exit={
            motionSafe.reduce
              ? undefined
              : {
                  opacity: 0,
                  y: collapsed ? 0 : 4,
                  x: collapsed ? -6 : 0,
                  scale: 0.96,
                }
          }
          transition={{
            duration: motionSafe.durations.fast,
            ease: motionSafe.ease,
          }}
          style={{
            position: "fixed",
            left: coords.left,
            width: coords.width,
            top: coords.top,
            bottom: coords.bottom,
            zIndex: 150,
          }}
          className="bg-card/98 border border-border/85 rounded-2xl shadow-2xl overflow-hidden p-1.5 flex flex-col gap-0.5"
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
