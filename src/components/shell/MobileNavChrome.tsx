"use client";

import { Suspense, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { ScopeSelector, Sheet } from "@/components/shell/lazyOverlays";
import { preloadWhenIdle } from "@/lib/preloadable";
import AppLink from "@/components/ui/AppLink";
import {
  ChevronDown,
  Layers,
  LogIn,
  MoreHorizontal,
  Search,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import type { AcademicYear, Branch, Semester } from "@/store/academicStore";
import { TabBar } from "@/components/ui/TabBar";
import { FocusTimerPill } from "@/components/shell/FocusTimerPill";
import { CampusMirrorPill } from "@/components/shell/CampusMirrorPill";
import { SegmentedThemeToggle } from "@/components/shell/ThemeToggle";
import { ACADEMIC_LINKS, TOOL_LINKS, PHONE_TABS, type NavLinkItem } from "@/components/shell/navConfig";

const NavUserMenu = dynamic(() => import("@/components/NavUserMenu"), {
  ssr: false,
  loading: () => <div className="w-10 h-10 skeleton rounded-xl" aria-hidden />,
});

export type MobilePanel = "workspace" | "more" | null;

export function MobileNavChrome({
  academicYear,
  branch,
  semester,
  panel,
  setPanel,
  moreLinks,
  isAdmin,
  userEmail,
  theme,
  setTheme,
  setSearchQuery,
  setCommandPaletteOpen,
  setAcademicYear,
  setBranch,
  setSemester,
  applyPrefsToUrl,
  setUserEmail,
  updateUrl,
  isActive,
  scopedHref,
}: {
  academicYear: AcademicYear;
  branch: Branch;
  semester: Semester;
  panel: MobilePanel;
  setPanel: (panel: MobilePanel) => void;
  moreLinks: NavLinkItem[];
  isAdmin: boolean;
  userEmail: string | undefined;
  theme: string | undefined;
  setTheme: (theme: string) => void;
  setSearchQuery: (query: string) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  setAcademicYear: (y: AcademicYear) => void;
  setBranch: (b: Branch) => void;
  setSemester: (s: Semester) => void;
  applyPrefsToUrl: (y: AcademicYear, b: Branch, s: Semester) => void;
  setUserEmail: (email: string | undefined) => void;
  updateUrl: (year: AcademicYear, branch: string, sem: number) => void;
  isActive: (href: string) => boolean;
  scopedHref: (href: string) => string;
}) {
  // The last panel stays rendered while the sheet slides away.
  const [shownPanel, setShownPanel] = useState<MobilePanel>(panel);
  if (panel && panel !== shownPanel) setShownPanel(panel);

  useEffect(() => {
    if (!window.matchMedia("(max-width: 767px)").matches) return;
    return preloadWhenIdle(Sheet, ScopeSelector);
  }, []);

  return (
    <>
      <header
        data-app-chrome=""
        className="glass-panel mobile-glass-header fixed top-0 inset-x-0 border-b z-sticky flex items-center justify-between gap-1.5 md:hidden"
      >
        <AppLink
          href="/"
          onClick={() => setSearchQuery("")}
          className="text-base font-bold tracking-tight text-foreground flex items-center gap-2 min-h-11 min-w-0"
        >
          <div className="w-8 h-8 rounded-xl bg-foreground flex items-center justify-center text-background shrink-0">
            <Layers className="w-[17px] h-[17px]" />
          </div>
          <span className="font-display font-medium truncate">Utility</span>
        </AppLink>

        <div className="flex items-center gap-1 shrink-0">
          <FocusTimerPill compact />
          <button
            type="button"
            className="inline-flex items-center gap-1 min-h-11 px-2 rounded-xl text-xs tabular-nums font-semibold text-foreground whitespace-nowrap"
            onClick={(event) => {
              // WebKit doesn't focus tapped buttons. Give the sheet a return target.
              event.currentTarget.focus({ preventScroll: true });
              setPanel("workspace");
            }}
            aria-label="Workspace"
            aria-haspopup="dialog"
            aria-expanded={panel === "workspace"}
          >
            {branch} · S{semester}
            <ChevronDown className="h-3 w-3 text-muted" aria-hidden />
          </button>
          <button
            type="button"
            className="tap-target shrink-0 rounded-xl text-foreground active:bg-surface"
            onClick={() => setCommandPaletteOpen(true)}
            aria-label="Search resources"
            title="Search (Ctrl+K)"
          >
            <Search className="w-5 h-5" />
          </button>
          <div className="phone-account w-11 shrink-0">
            <NavUserMenu
              collapsed
              academicYear={academicYear}
              branch={branch}
              semester={semester}
              setAcademicYear={setAcademicYear}
              setBranch={setBranch}
              setSemester={setSemester}
              onWorkspaceFromPrefs={applyPrefsToUrl}
              onUserChange={(u) => setUserEmail(u?.email)}
            />
          </div>
        </div>
      </header>

      <TabBar
        items={[
          ...PHONE_TABS.map((tab) => ({
            href: scopedHref(tab.href),
            label: tab.label,
            icon: <tab.Icon className="w-5 h-5" />,
            active: isActive(tab.href),
          })),
          {
            label: "More",
            icon: <MoreHorizontal className="w-5 h-5" />,
            active: panel === "more" || moreLinks.some((item) => isActive(item.href)),
            onClick: () => setPanel("more"),
            expanded: panel === "more",
          },
        ]}
      />

      {shownPanel && (
        <Sheet open={panel !== null} onClose={() => setPanel(null)} title={shownPanel === "workspace" ? "Workspace" : "More"}>
          {shownPanel === "workspace" ? (
            <ScopeSelector
              academicYear={academicYear}
              branch={branch}
              semester={semester}
              variant="phone"
              onAcademicYearChange={(val) => updateUrl(val, branch, semester)}
              onBranchChange={(val) => updateUrl(academicYear, val, semester)}
              onSemesterChange={(val) => updateUrl(academicYear, branch, val)}
            />
          ) : (
            <div className="space-y-4">
              <nav aria-label="More destinations">
                {[
                  { title: "Study", links: moreLinks.filter((link) => link.href === "/ask" || ACADEMIC_LINKS.includes(link)) },
                  { title: "Productivity", links: moreLinks.filter((link) => TOOL_LINKS.includes(link)) },
                  { title: "Campus and support", links: moreLinks.filter((link) => link.href !== "/ask" && !ACADEMIC_LINKS.includes(link) && !TOOL_LINKS.includes(link)) },
                ].map(({ title, links }) => (
                  <section key={title} className="mb-4 space-y-1.5">
                    <h3 className="px-1 text-xs font-semibold text-muted">{title}</h3>
                    <div className="grid grid-cols-2 gap-1.5">
                      {links.map((item) => (
                        <AppLink
                          key={item.href}
                          href={scopedHref(item.href)}
                          onClick={() => {
                            setSearchQuery("");
                            setPanel(null);
                          }}
                          aria-current={isActive(item.href) ? "page" : undefined}
                          className={`flex min-w-0 items-center gap-2 min-h-12 px-2.5 rounded-xl text-sm leading-tight ${
                            isActive(item.href)
                              ? "bg-foreground text-background"
                              : "bg-surface/60 text-foreground active:bg-surface"
                          }`}
                        >
                          <item.Icon className="w-4 h-4 shrink-0" />
                          <span className="min-w-0 break-words">{item.label}</span>
                        </AppLink>
                      ))}
                    </div>
                  </section>
                ))}
                {isAdmin && (
                  <AppLink
                    href="/admin"
                    onClick={() => setPanel(null)}
                    className="flex items-center gap-3 min-h-11 px-3 rounded-lg text-sm text-foreground hover:bg-surface"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    Admin
                  </AppLink>
                )}
              </nav>

              {!userEmail && (
                <div className="grid grid-cols-2 gap-2 border-t border-border/50 pt-3">
                  <AppLink
                    href="/signup"
                    id="mobile-more-create-account"
                    onClick={() => setPanel(null)}
                    className="flex min-h-11 w-full items-center justify-center gap-2 px-2 rounded-xl bg-foreground text-background font-semibold text-sm active:scale-95"
                  >
                    <UserPlus className="w-4 h-4 shrink-0" />
                    Create account
                  </AppLink>
                  <AppLink
                    href="/login"
                    onClick={() => setPanel(null)}
                    className="flex min-h-11 w-full items-center justify-center gap-2 px-2 rounded-xl border border-border text-foreground font-semibold text-sm active:scale-95"
                  >
                    <LogIn className="w-4 h-4 shrink-0" />
                    Sign in
                  </AppLink>
                </div>
              )}

              <div>
                <Suspense fallback={null}>
                  <CampusMirrorPill />
                </Suspense>
                <SegmentedThemeToggle theme={theme} setTheme={setTheme} />
              </div>
              <div className="flex flex-wrap gap-x-4 border-t border-border/60 text-sm text-muted">
                <AppLink href="/privacy" className="inline-flex min-h-11 items-center" onClick={() => setPanel(null)}>Privacy</AppLink>
                <AppLink href="/account/delete" className="inline-flex min-h-11 items-center" onClick={() => setPanel(null)}>Delete account</AppLink>
                <a
                  href="https://github.com/aryan-dani/Utility"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center"
                  onClick={() => setPanel(null)}
                >
                  Source code
                </a>
              </div>
            </div>
          )}
        </Sheet>
      )}
    </>
  );
}
