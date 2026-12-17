"use client";

import { m, useReducedMotion } from "framer-motion";
import { MOTION } from "@/lib/motion";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import AppLink from "@/components/ui/AppLink";

export type TabBarItem = {
  href?: string;
  label: string;
  icon: ReactNode;
  active?: boolean;
  expanded?: boolean;
  onClick?: () => void;
};

export function TabBar({
  items,
  className,
}: {
  items: TabBarItem[];
  className?: string;
}) {
  const reduce = useReducedMotion();
  return (
    <nav
      aria-label="Primary"
      data-app-tabbar=""
      className={cn(
        "fixed inset-x-0 bottom-0 z-sticky md:hidden",
        "border-t border-border/80 bg-card/97",
        "pb-[env(safe-area-inset-bottom)]",
        className,
      )}
    >
      <ul className="grid grid-cols-5 h-full">
        {items.map((item) => {
          const content = (
            <>
              {item.active && (
                <m.span layoutId="mobile-nav-selection" aria-hidden
                  transition={reduce ? {duration: 0} : MOTION.spring}
                  className="absolute inset-0 -z-10 rounded-[1.3rem] bg-foreground/10 shadow-[var(--glass-rim)]" />
              )}
              <span className="w-5 h-5 flex items-center justify-center">{item.icon}</span>
              <span className="text-[11px] font-medium truncate max-w-full">{item.label}</span>
            </>
          );
          const classNameInner = cn(
            "relative isolate flex flex-col items-center justify-center gap-0.5 h-full min-h-11 w-full rounded-[1.3rem] text-muted",
            item.active && "text-primary font-semibold",
          );
          return (
            <li key={item.label} className="min-w-0">
              {item.href ? (
                <AppLink
                  href={item.href}
                  aria-current={item.active ? "page" : undefined}
                  className={classNameInner}
                >
                  {content}
                </AppLink>
              ) : (
                <button
                  type="button"
                  onClick={(event) => {
                    if (item.expanded !== undefined) event.currentTarget.focus({ preventScroll: true });
                    item.onClick?.();
                  }}
                  aria-expanded={item.expanded}
                  aria-haspopup={item.expanded === undefined ? undefined : "dialog"}
                  className={cn(classNameInner, "w-full")}
                >
                  {content}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
