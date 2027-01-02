"use client";

import React, {
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import dynamic from "next/dynamic";
import AppLink from "@/components/ui/AppLink";
import { m } from "framer-motion";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Layers,
  Monitor,
  Moon,
  Search,
  ShieldCheck,
  Sun,
} from "lucide-react";
import type { AcademicYear, Branch, Semester } from "@/store/academicStore";
import { LEGACY_ACADEMIC_YEAR } from "@/lib/workspace";
import { useIsClient } from "@/lib/clientHooks";
import { SegmentedThemeToggle } from "@/components/shell/ThemeToggle";
import { FocusTimerPill } from "@/components/shell/FocusTimerPill";
import { CampusMirrorPill } from "@/components/shell/CampusMirrorPill";
import { countDueCards } from "@/lib/srsDue";
import { DockTooltip } from "@/components/shell/DockTooltip";
import {
  ACADEMIC_LINKS,
  branchMonogram,
  PINNED_LINKS,
  TOOL_LINKS,
  type NavLinkItem,
} from "@/components/shell/navConfig";
import {
  CollapsibleNavSection,
  NavSection,
} from "@/components/shell/NavSection";
import {
  WorkspaceScopePopover,
  type ScopeCoords,
} from "@/components/shell/WorkspaceScopePopover";
import { useMotionSafe } from "@/lib/motion";

const NavUserMenu = dynamic(() => import("@/components/NavUserMenu"), {
  ssr: false,
  loading: () => <div className="h-10 w-full skeleton rounded-xl" aria-hidden />,
});

type PillBox = { x: number; y: number; width: number; height: number };

export type SidebarDockProps = {
  collapsed: boolean;
  showSelectors: boolean;
  pathname: string;
  handleCollapseToggle: () => void;
  setSearchQuery: (query: string) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  academicYear: AcademicYear;
  branch: Branch;
  semester: Semester;
  updateUrl: (year: AcademicYear, branch: string, sem: number) => void;
  isMac: boolean;
  theme: string | undefined;
  setTheme: (theme: string) => void;
  cycleTheme: () => void;
  applyPrefsToUrl: (
    prefYear: AcademicYear,
    prefBranch: Branch,
    prefSemester: Semester,
  ) => void;
  setAcademicYear: (year: AcademicYear) => void;
  setBranch: (branch: Branch) => void;
  setSemester: (semester: Semester) => void;
  setUserEmail: (email: string | undefined) => void;
  isAdmin: boolean;
  moreGroupLinks: NavLinkItem[];
  isActive: (href: string) => boolean;
  scopedHref: (href: string) => string;
};

export function SidebarDock({
  collapsed: isCollapsed,
  showSelectors,
  pathname,
  handleCollapseToggle,
  setSearchQuery,
  setCommandPaletteOpen,
  academicYear,
  branch,
  semester,
  updateUrl,
  isMac,
  theme,
  setTheme,
  cycleTheme,
  applyPrefsToUrl,
  setAcademicYear,
  setBranch,
  setSemester,
  setUserEmail,
  isAdmin,
  moreGroupLinks,
  isActive,
  scopedHref,
}: SidebarDockProps) {
  const motionSafe = useMotionSafe();
  const isClient = useIsClient();
  const scrollRef = useRef<HTMLDivElement>(null);
  const selectorGridRef = useRef<HTMLDivElement>(null);
  const scopeRef = useRef<HTMLDivElement>(null);
  const scopePanelRef = useRef<HTMLDivElement>(null);
  const skipNextSpring = useRef(true);
  const [scopeOpen, setScopeOpen] = useState(false);
  const [scopeCoords, setScopeCoords] = useState<ScopeCoords | null>(null);
  const [layoutTick, setLayoutTick] = useState(0);
  const [pill, setPill] = useState<PillBox | null>(null);
  const [pillMotion, setPillMotion] = useState(false);
  const [dueCount, setDueCount] = useState(0);
  const pillBoxRef = useRef<PillBox | null>(null);

  const onLayoutChange = useCallback(() => {
    setLayoutTick((n) => n + 1);
  }, []);

  // Close workspace popover on route transitions cleanly via effect callback.
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      setScopeOpen(false);
    });
    return () => cancelAnimationFrame(id);
  }, [pathname]);

  useEffect(() => {
    const read = () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") {
        return;
      }
      setDueCount(countDueCards());
    };
    read();
    const id = window.setInterval(read, 30_000);
    window.addEventListener("focus", read);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("focus", read);
    };
  }, []);

  const measure = useCallback((opts?: { animate?: boolean }) => {
    const scroller = scrollRef.current;
    if (!scroller) {
      skipNextSpring.current = true;
      pillBoxRef.current = null;
      setPill(null);
      setPillMotion(false);
      return;
    }
    const active = scroller.querySelector<HTMLElement>("[data-nav-active='true']");
    if (!active) {
      skipNextSpring.current = true;
      pillBoxRef.current = null;
      setPill(null);
      setPillMotion(false);
      return;
    }
    const animate = opts?.animate ?? !skipNextSpring.current;
    skipNextSpring.current = false;
    const next: PillBox = {
      x: active.offsetLeft,
      y: active.offsetTop,
      width: active.offsetWidth,
      height: active.offsetHeight,
    };
    const prev = pillBoxRef.current;
    const same =
      prev !== null &&
      prev.x === next.x &&
      prev.y === next.y &&
      prev.width === next.width &&
      prev.height === next.height;
    if (same) {
      if (!animate) setPillMotion(false);
      return;
    }
    pillBoxRef.current = next;
    setPillMotion(animate);
    setPill(next);
  }, []);

  useLayoutEffect(() => {
    measure();
  }, [pathname, isAdmin, layoutTick, measure]);

  useLayoutEffect(() => {
    measure({ animate: false });
  }, [isCollapsed, measure]);

  useEffect(() => {
    measure({ animate: false });

    const grid = selectorGridRef.current;
    const onEnd = (event: TransitionEvent) => {
      if (event.target !== grid) return;
      measure({ animate: true });
    };
    grid?.addEventListener("transitionend", onEnd);

    return () => {
      grid?.removeEventListener("transitionend", onEnd);
    };
  }, [showSelectors, isCollapsed, measure]);

  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;

    const sync = () => measure({ animate: false });
    const ro = new ResizeObserver(sync);
    ro.observe(scroller);

    const aside = scroller.parentElement;
    const onWidthEnd = (event: TransitionEvent) => {
      if (event.target !== aside || event.propertyName !== "width") return;
      sync();
    };
    aside?.addEventListener("transitionend", onWidthEnd);

    return () => {
      ro.disconnect();
      aside?.removeEventListener("transitionend", onWidthEnd);
    };
  }, [measure]);

  useLayoutEffect(() => {
    if (!scopeOpen || !showSelectors) return;
    const el = scopeRef.current;
    if (!el) return;

    const update = () => {
      const rect = el.getBoundingClientRect();
      const next: ScopeCoords = isCollapsed
        ? { top: rect.top, left: rect.right + 12, width: 288 }
        : {
            top: rect.bottom + 8,
            left: rect.left + 8,
            width: Math.max(rect.width - 16, 220),
          };
      setScopeCoords((prev) =>
        prev &&
        prev.top === next.top &&
        prev.left === next.left &&
        prev.width === next.width
          ? prev
          : next,
      );
    };

    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [scopeOpen, showSelectors, isCollapsed]);

  useEffect(() => {
    if (!scopeOpen) return;
    function handler(e: MouseEvent) {
      const target = e.target as Node;
      if (scopeRef.current?.contains(target)) return;
      if (scopePanelRef.current?.contains(target)) return;
      setScopeOpen(false);
    }
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [scopeOpen]);

  const renderNavLink = (link: NavLinkItem) => {
    const finalHref = scopedHref(link.href);
    const active = isActive(link.href);

    return (
      <DockTooltip
        key={link.href}
        label={link.label}
        badge={link.featured ? "Core" : undefined}
        disabled={!isCollapsed}
      >
        {({ ref, onMouseEnter, onMouseLeave, onFocus, onBlur }) => (
          <AppLink
            ref={ref as React.RefObject<HTMLAnchorElement>}
            href={finalHref}
            data-nav-active={active ? "true" : undefined}
            onClick={() => setSearchQuery("")}
            onMouseEnter={onMouseEnter}
            onMouseLeave={onMouseLeave}
            onFocus={onFocus}
            onBlur={onBlur}
            aria-label={link.label}
            data-glass-cursor=""
            className={`relative z-10 flex items-center my-0.5 rounded-xl group transition-colors ${
              isCollapsed
                ? "w-10 h-10 mx-auto justify-center px-0"
                : "w-full h-10 px-2.5 justify-start"
            }`}
          >
            {!active && (
              <div className="absolute inset-0 rounded-xl bg-foreground/[0.04] dark:bg-white/[0.06] opacity-0 group-hover:opacity-100 transition-opacity" />
            )}

            <div
              className={`flex items-center justify-center shrink-0 relative z-10 transition-transform group-active:scale-[0.97] ${
                isCollapsed ? "w-10 h-10" : "w-6 h-6"
              }`}
            >
              <link.Icon
                className={`w-[18px] h-[18px] transition-colors ${
                  active
                    ? "text-primary-foreground"
                    : "text-muted group-hover:text-foreground"
                }`}
              />
            </div>

            {!isCollapsed && (
              <div className="flex items-center justify-between flex-1 min-w-0 ml-2.5 relative z-10 overflow-hidden transition-transform group-active:scale-[0.97]">
                <span
                  className={`truncate text-sm font-medium tracking-tight ${
                    active
                      ? "text-primary-foreground font-semibold"
                      : "text-muted group-hover:text-foreground"
                  }`}
                >
                  {link.label}
                </span>
                {link.href === "/srs" && dueCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-md text-3xs font-bold tabular-nums shrink-0 ml-2 bg-foreground text-background">
                    {dueCount}
                  </span>
                )}
                {link.featured && (
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-3xs font-bold uppercase tracking-[0.12em] shrink-0 ml-2 transition-colors ${
                      active
                        ? "bg-background/20 text-background"
                        : "bg-foreground/10 text-foreground dark:bg-white/10 dark:text-foreground"
                    }`}
                  >
                    Core
                  </span>
                )}
              </div>
            )}
          </AppLink>
        )}
      </DockTooltip>
    );
  };

  const rowEase = motionSafe.reduce
    ? "duration-0"
    : "duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]";

  return (
    <div data-collapsed={isCollapsed} className="sidebar-dock flex flex-col h-full select-none overflow-hidden rounded-shell">
      <div
        className={`h-[3.75rem] flex items-center border-b border-border/50 shrink-0 relative ${
          isCollapsed ? "justify-center px-0" : "justify-between px-3"
        }`}
      >
        {isCollapsed ? (
          <DockTooltip label="Expand sidebar">
            {({ ref, onMouseEnter, onMouseLeave, onFocus, onBlur }) => (
              <button
                ref={ref as React.RefObject<HTMLButtonElement>}
                type="button"
                onClick={handleCollapseToggle}
                onMouseEnter={onMouseEnter}
                onMouseLeave={onMouseLeave}
                onFocus={onFocus}
                onBlur={onBlur}
                aria-label="Expand sidebar"
                data-glass-cursor=""
                title="Expand sidebar"
                className="w-9 h-9 rounded-[14px] bg-foreground text-background flex items-center justify-center shadow-md transition-[opacity,transform] active:scale-[0.97] group relative cursor-pointer"
              >
                <Layers className="w-[1.125rem] h-[1.125rem] transition-opacity duration-200 group-hover:opacity-0" />
                <ChevronRight className="w-[1.125rem] h-[1.125rem] absolute opacity-0 group-hover:opacity-100 transition-opacity duration-200" />
              </button>
            )}
          </DockTooltip>
        ) : (
          <>
            <AppLink
              href="/"
              onClick={() => setSearchQuery("")}
              aria-label="Utility OS Home"
              className="inline-flex w-fit items-center gap-2.5 group min-w-0 rounded-[14px] pr-2 py-0.5"
            >
              <div className="w-9 h-9 rounded-[14px] bg-foreground text-background flex items-center justify-center shadow-md shrink-0">
                <Layers className="w-[1.125rem] h-[1.125rem]" />
              </div>
              <div className="flex items-center gap-1.5 min-w-0 py-0.5">
                <span className="font-display text-[1.125rem] leading-tight font-bold tracking-tight text-foreground truncate">
                  Utility
                </span>
                <span className="inline-flex items-center text-[0.625rem] leading-none font-mono font-bold uppercase tracking-widest px-1.5 py-1 rounded-md bg-surface/90 border border-border/80 text-muted shrink-0">
                  OS
                </span>
              </div>
            </AppLink>

            <button
              type="button"
              onClick={handleCollapseToggle}
              aria-label="Collapse sidebar"
              data-glass-cursor=""
              title="Collapse sidebar"
              className="w-8 h-8 rounded-xl hover:bg-surface active:bg-surface-hover border border-transparent hover:border-border/70 text-muted hover:text-foreground transition-[background-color,border-color,color,transform] shrink-0 hidden lg:inline-flex items-center justify-center cursor-pointer active:scale-[0.97]"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </>
        )}
      </div>

      <div
        className={`relative z-30 shrink-0 flex flex-col gap-1.5 pt-2 ${
          isCollapsed ? "items-center px-0" : "px-2.5"
        }`}
      >
        <div
          ref={selectorGridRef}
          className={`grid transition-[grid-template-rows] ${rowEase} ${
            showSelectors ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
          }`}
        >
          <div className="min-h-0 overflow-hidden">
            <div ref={scopeRef} className="relative">
              <DockTooltip
                label={`${branch} · Sem ${semester}`}
                badge="Switch"
                disabled={!isCollapsed || scopeOpen}
              >
                {({ ref, onMouseEnter, onMouseLeave, onFocus, onBlur }) => (
                  <button
                    ref={ref as React.RefObject<HTMLButtonElement>}
                    type="button"
                    onClick={() => setScopeOpen((o) => !o)}
                    onMouseEnter={onMouseEnter}
                    onMouseLeave={onMouseLeave}
                    onFocus={onFocus}
                    onBlur={onBlur}
                    tabIndex={showSelectors ? 0 : -1}
                    aria-hidden={!showSelectors}
                    aria-expanded={scopeOpen}
                    aria-label={`Workspace ${branch} Semester ${semester}`}
                    data-glass-cursor=""
                    className={`sidebar-scope relative flex items-center rounded-xl active:scale-[0.97] transition-[background-color,border-color,color,transform] ${
                      isCollapsed
                        ? `w-10 h-10 justify-center flex-col gap-0.5 border border-foreground/10 bg-foreground/[0.045] text-foreground aria-expanded:bg-foreground/10`
                        : "w-full h-10 px-3 justify-between bg-surface/50 hover:bg-surface border border-border/70 hover:border-border-strong text-muted hover:text-foreground shadow-xs"
                    }`}
                  >
                    {isCollapsed ? (
                      <>
                        <span className="text-[12px] font-extrabold tracking-tight uppercase leading-none">
                          {branchMonogram(branch)}
                        </span>
                        <span className="text-[9px] font-bold tabular-nums leading-none text-muted">
                          S{semester}
                        </span>
                      </>
                    ) : (
                      <>
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="inline-flex items-center justify-center h-5 px-1.5 pt-[1px] rounded-md bg-foreground text-background text-[10px] font-extrabold tracking-wide uppercase leading-none shrink-0 shadow-2xs">
                            {branch.slice(0, 4)}
                          </span>
                          <div className="flex items-baseline gap-1.5 overflow-hidden min-w-0">
                            <span className="text-xs font-bold text-foreground truncate leading-none">
                              Sem {semester}
                            </span>
                            <span className="text-[11px] font-medium text-muted truncate leading-none">
                              ·{" "}
                              {academicYear === LEGACY_ACADEMIC_YEAR
                                ? "Archive"
                                : academicYear.split("-")[0]}
                            </span>
                          </div>
                        </div>
                        <ChevronDown
                          className={`w-3.5 h-3.5 shrink-0 transition-colors ${
                            scopeOpen ? "text-foreground" : "text-muted"
                          }`}
                        />
                      </>
                    )}
                  </button>
                )}
              </DockTooltip>
            </div>
          </div>
        </div>

        {!isCollapsed && (
          <div className="px-3 pb-2 flex flex-wrap gap-1.5">
            <FocusTimerPill />

          </div>
        )}

        <DockTooltip
          label="Search"
          shortcut={isMac ? "⌘K" : "Ctrl+K"}
          disabled={!isCollapsed}
        >
          {({ ref, onMouseEnter, onMouseLeave, onFocus, onBlur }) => (
            <button
              ref={ref as React.RefObject<HTMLButtonElement>}
              type="button"
              onClick={() => setCommandPaletteOpen(true)}
              onMouseEnter={onMouseEnter}
              onMouseLeave={onMouseLeave}
              onFocus={onFocus}
              onBlur={onBlur}
              aria-label="Search resources"
              data-glass-cursor=""
              className={`flex items-center rounded-xl active:scale-[0.97] transition-[background-color,border-color,color,transform] ${
                isCollapsed
                  ? "w-10 h-10 justify-center text-muted hover:text-foreground hover:bg-foreground/[0.06] dark:hover:bg-white/[0.08]"
                  : "w-full h-10 px-3 justify-between bg-surface/50 hover:bg-surface border border-border/70 hover:border-border-strong text-muted hover:text-foreground shadow-xs"
              }`}
            >
              <div className="w-5 h-5 flex items-center justify-center shrink-0">
                <Search className="w-[18px] h-[18px]" />
              </div>
              {!isCollapsed && (
                <div className="flex items-center justify-between flex-1 ml-2 overflow-hidden min-w-0">
                  <span className="text-xs font-medium truncate">Search…</span>
                  <kbd
                    className="kbd hidden sm:inline-flex bg-background/60 border border-border/70 text-[10px] ml-1.5 shrink-0"
                    suppressHydrationWarning
                  >
                    {isMac ? "⌘K" : "Ctrl+K"}
                  </kbd>
                </div>
              )}
            </button>
          )}
        </DockTooltip>
      </div>

      <div
        ref={scrollRef}
        className={`sidebar-links relative flex-1 overflow-y-auto custom-scrollbar overflow-x-hidden py-2.5 space-y-3 ${
          isCollapsed ? "px-0" : "px-2.5"
        }`}
      >
        {pill && (
          <m.div
            aria-hidden
            className="sidebar-selection absolute top-0 rounded-xl bg-primary shadow-md pointer-events-none z-0"
            initial={false}
            animate={{ y: pill.y }}
            transition={
              pillMotion && !motionSafe.reduce
                ? motionSafe.spring
                : { duration: 0 }
            }
            style={{ left: pill.x, width: pill.width, height: pill.height }}
          />
        )}

        <NavSection title="Workspace" collapsed={isCollapsed} hideCollapsedDivider>
          {PINNED_LINKS.map(renderNavLink)}
        </NavSection>

        <CollapsibleNavSection
          title="Study"
          storageKey="nav-academic-open"
          defaultOpen
          collapsed={isCollapsed}
          onLayoutChange={onLayoutChange}
        >
          {ACADEMIC_LINKS.map(renderNavLink)}
        </CollapsibleNavSection>

        <CollapsibleNavSection
          title="Productivity"
          storageKey="nav-tools-open"
          defaultOpen
          collapsed={isCollapsed}
          onLayoutChange={onLayoutChange}
        >
          {TOOL_LINKS.map(renderNavLink)}
        </CollapsibleNavSection>

        <CollapsibleNavSection
          title="Campus & more"
          storageKey="nav-more-open"
          defaultOpen={false}
          collapsed={isCollapsed}
          onLayoutChange={onLayoutChange}
        >
          {moreGroupLinks.map(renderNavLink)}
          {!isCollapsed && (
            <Suspense fallback={null}>
              <CampusMirrorPill />
            </Suspense>
          )}
          {isAdmin && (
            <DockTooltip
              label="Admin Dashboard"
              disabled={!isCollapsed}
            >
              {({ ref, onMouseEnter, onMouseLeave, onFocus, onBlur }) => (
                <AppLink
                  ref={ref as React.RefObject<HTMLAnchorElement>}
                  href="/admin"
                  onClick={() => setSearchQuery("")}
                  onMouseEnter={onMouseEnter}
                  onMouseLeave={onMouseLeave}
                  onFocus={onFocus}
                  onBlur={onBlur}
                  aria-label="Admin Dashboard"
                  data-glass-cursor=""
                  className={`relative z-10 flex items-center my-0.5 rounded-xl group transition-colors ${
                    isCollapsed
                      ? "w-10 h-10 mx-auto justify-center px-0"
                      : "w-full h-10 px-2.5 justify-start"
                  } ${
                    isActive("/admin")
                      ? "bg-primary/15 text-primary border border-primary/30 font-semibold"
                      : "text-muted hover:text-foreground hover:bg-surface"
                  }`}
                >
                  <div
                    className={`flex items-center justify-center shrink-0 relative z-10 transition-transform group-active:scale-[0.97] ${
                      isCollapsed ? "w-10 h-10" : "w-6 h-6"
                    }`}
                  >
                    <ShieldCheck className="w-[18px] h-[18px]" />
                  </div>
                  {!isCollapsed && (
                    <div className="flex items-center flex-1 min-w-0 ml-2.5 relative z-10 overflow-hidden transition-transform group-active:scale-[0.97]">
                      <span className="truncate text-sm font-medium tracking-tight">
                        Admin Dashboard
                      </span>
                    </div>
                  )}
                </AppLink>
              )}
            </DockTooltip>
          )}
        </CollapsibleNavSection>
      </div>

      <div
        className={`sidebar-footer border-t border-border/50 space-y-2 bg-surface/30 dark:bg-card/40 rounded-b-[24px] shrink-0 overflow-visible ${
          isCollapsed ? "p-2" : "p-2.5"
        }`}
      >
        {isCollapsed ? (
          <div className="flex justify-center">
            <DockTooltip label={`Theme: ${theme ?? "system"}`}>
              {({ ref, onMouseEnter, onMouseLeave, onFocus, onBlur }) => (
                <button
                  ref={ref as React.RefObject<HTMLButtonElement>}
                  type="button"
                  onClick={cycleTheme}
                  onMouseEnter={onMouseEnter}
                  onMouseLeave={onMouseLeave}
                  onFocus={onFocus}
                  onBlur={onBlur}
                  className="w-10 h-10 flex items-center justify-center rounded-xl text-muted hover:text-foreground hover:bg-foreground/[0.06] dark:hover:bg-white/[0.08] active:scale-[0.97] transition-[background-color,color,transform]"
                  aria-label="Cycle color theme"
                >
                  {theme === "light" ? (
                    <Sun className="w-4 h-4" />
                  ) : theme === "dark" ? (
                    <Moon className="w-4 h-4" />
                  ) : (
                    <Monitor className="w-4 h-4" />
                  )}
                </button>
              )}
            </DockTooltip>
          </div>
        ) : (
          <SegmentedThemeToggle theme={theme} setTheme={setTheme} />
        )}

        <NavUserMenu
          collapsed={isCollapsed}
          academicYear={academicYear}
          branch={branch}
          semester={semester}
          setAcademicYear={setAcademicYear}
          setBranch={setBranch}
          setSemester={setSemester}
          onWorkspaceFromPrefs={applyPrefsToUrl}
          onUserChange={(u) => setUserEmail(u?.email)}
        />

        <div className="flex justify-center pt-0.5 border-t border-border/20">
          {isCollapsed ? (
            <div className="flex flex-col items-center gap-0.5 py-0.5">
              <DockTooltip label="Crafted by Aryan Dani">
                {({ ref, onMouseEnter, onMouseLeave, onFocus, onBlur }) => (
                  <a
                    ref={ref as React.RefObject<HTMLAnchorElement>}
                    href="https://www.aryandani.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    onMouseEnter={onMouseEnter}
                    onMouseLeave={onMouseLeave}
                    onFocus={onFocus}
                    onBlur={onBlur}
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-[9px] font-black tracking-wider text-muted/55 hover:text-foreground hover:bg-surface/80 transition-colors"
                    aria-label="Crafted by Aryan Dani"
                  >
                    AD
                  </a>
                )}
              </DockTooltip>
              <DockTooltip label="Source code">
                {({ ref, onMouseEnter, onMouseLeave, onFocus, onBlur }) => (
                  <a
                    ref={ref as React.RefObject<HTMLAnchorElement>}
                    href="https://github.com/aryan-dani/Utility"
                    target="_blank"
                    rel="noopener noreferrer"
                    onMouseEnter={onMouseEnter}
                    onMouseLeave={onMouseLeave}
                    onFocus={onFocus}
                    onBlur={onBlur}
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-[9px] font-black tracking-wider text-muted/55 hover:text-foreground hover:bg-surface/80 transition-colors"
                    aria-label="Source code"
                  >
                    Src
                  </a>
                )}
              </DockTooltip>
            </div>
          ) : (
            <p className="text-[10px] text-muted/50 text-center tracking-tight font-semibold py-0.5">
              Crafted by{" "}
              <a
                href="https://www.aryandani.com"
                target="_blank"
                rel="noopener noreferrer"
                className="font-extrabold hover:underline hover:text-foreground text-muted/80 transition-colors rounded-md px-1"
              >
                Aryan Dani
              </a>
              {" · "}
              <a
                href="https://github.com/aryan-dani/Utility"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:underline hover:text-foreground text-muted/80 transition-colors rounded-md px-1"
              >
                Source code
              </a>
            </p>
          )}
        </div>
      </div>

      {isClient && showSelectors && (
        <WorkspaceScopePopover
          open={scopeOpen}
          coords={scopeCoords}
          panelRef={scopePanelRef}
          isCollapsed={isCollapsed}
          academicYear={academicYear}
          branch={branch}
          semester={semester}
          onUpdateUrl={updateUrl}
          onClose={() => setScopeOpen(false)}
        />
      )}
    </div>
  );
}
