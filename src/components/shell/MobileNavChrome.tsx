"use client";

import { Suspense } from "react";
import dynamic from "next/dynamic";
import AppLink from "@/components/ui/AppLink";
import {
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

const Sheet = dynamic(
  () => import("@/components/ui/Sheet").then((mod) => ({ default: mod.Sheet })),
  { ssr: false },
);

const ScopeSelector = dynamic(
  () => import("@/components/academic/ScopeSelector").then((mod) => ({ default: mod.ScopeSelector })),
  { ssr: false },
);

export function MobileNavChrome({
  academicYear,
  branch,
  semester,
  moreOpen,
  setMoreOpen,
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
  tabActive,
  scopedHref,
}: {
  academicYear: AcademicYear;
  branch: Branch;
  semester: Semester;
  moreOpen: boolean;
  setMoreOpen: (open: boolean) => void;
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
  tabActive: (href: string) => boolean;
  scopedHref: (href: string) => string;
}) {
  return (
    <>
      <header
        data-app-chrome=""
        className="glass-panel mobile-glass-header fixed top-0 inset-x-0 w-full max-w-[100vw] h-[calc(3.5rem+env(safe-area-inset-top))] pt-[env(safe-area-inset-top)] border-b border-border/80 bg-card/97 z-sticky flex items-center justify-between gap-3 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] md:hidden transition-colors"
      >
        <AppLink
          href="/"
          onClick={() => setSearchQuery("")}
          className="text-sm font-bold tracking-tight text-foreground flex items-center gap-2 min-h-11 min-w-0"
        >
          <div className="w-6 h-6 rounded-lg bg-foreground flex items-center justify-center text-background shrink-0">
            <Layers className="w-3.5 h-3.5" />
          </div>
          <span className="font-display font-medium truncate">Utility</span>
        </AppLink>

        <div className="flex items-center gap-1 shrink-0">
          <FocusTimerPill />
          <button
            type="button"
            className="inline-flex items-center max-w-[7.5rem] min-h-11 px-2 rounded-lg text-2xs font-semibold text-muted truncate"
            onClick={() => setMoreOpen(true)}
            aria-label="Workspace"
          >
            {branch} · S{semester}
          </button>
          <button
            type="button"
            className="tap-target shrink-0 rounded-lg text-muted hover:text-foreground hover:bg-surface/50 active:bg-surface border border-transparent transition-colors"
            onClick={() => setCommandPaletteOpen(true)}
            aria-label="Search resources"
            title="Search (Ctrl+K)"
          >
            <Search className="w-5 h-5" />
          </button>
          <div className="max-w-[2.75rem]">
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
            active: tabActive(tab.href),
          })),
          {
            label: "More",
            icon: <MoreHorizontal className="w-5 h-5" />,
            active: moreOpen,
            onClick: () => setMoreOpen(true),
          },
        ]}
      />

      {moreOpen && (
        <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title="More">
          <div className="px-1 pb-2">
            <div className="bg-card border border-border/80 p-3 rounded-2xl mb-3">
              <p className="text-[10px] font-semibold tracking-[0.16em] uppercase text-muted/70 mb-2">
                Workspace
              </p>
              <ScopeSelector
                academicYear={academicYear}
                branch={branch}
                semester={semester}
                variant="sidebar"
                onAcademicYearChange={(val) => updateUrl(val, branch, semester)}
                onBranchChange={(val) => updateUrl(academicYear, val, semester)}
                onSemesterChange={(val) => updateUrl(academicYear, branch, val)}
              />
            </div>
            <nav aria-label="More destinations">
              {[
                { title: "Study", links: moreLinks.filter((link) => link.href === "/ask" || ACADEMIC_LINKS.includes(link)) },
                { title: "Productivity", links: moreLinks.filter((link) => TOOL_LINKS.includes(link)) },
                { title: "Campus and support", links: moreLinks.filter((link) => link.href !== "/ask" && !ACADEMIC_LINKS.includes(link) && !TOOL_LINKS.includes(link)) },
              ].map(({ title, links }) => (
                <section key={title} className="mb-4">
                  <h3 className="px-3 text-xs font-semibold text-muted">{title}</h3>
                  <div className="grid grid-cols-2 gap-1">
                    {links.map((item) => (
                      <AppLink
                        key={item.href}
                        href={scopedHref(item.href)}
                        onClick={() => {
                          setSearchQuery("");
                          setMoreOpen(false);
                        }}
                        className={`flex items-center gap-3 min-h-11 px-3 rounded-lg text-sm ${
                          isActive(item.href)
                            ? "bg-foreground text-background"
                            : "text-foreground hover:bg-surface"
                        }`}
                      >
                        <item.Icon className="w-4 h-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </AppLink>
                    ))}
                  </div>
                </section>
              ))}
              {isAdmin && (
                <AppLink
                  href="/admin"
                  onClick={() => setMoreOpen(false)}
                  className="flex items-center gap-3 min-h-11 px-3 rounded-lg text-sm text-foreground hover:bg-surface"
                >
                  <ShieldCheck className="w-4 h-4" />
                  Admin
                </AppLink>
              )}
            </nav>

            {!userEmail && (
              <div className="flex flex-col gap-2 mt-4 pt-3 border-t border-border/50">
                <AppLink
                  href="/signup"
                  id="mobile-more-create-account"
                  onClick={() => setMoreOpen(false)}
                  className="flex w-full items-center justify-center gap-2 py-2.5 rounded-xl bg-foreground text-background font-semibold text-sm hover:opacity-90 transition-[opacity,transform] active:scale-95"
                >
                  <UserPlus className="w-4 h-4" />
                  Create account
                </AppLink>
                <AppLink
                  href="/login"
                  onClick={() => setMoreOpen(false)}
                  className="flex w-full items-center justify-center gap-2 py-2 rounded-xl border border-border text-foreground font-semibold text-sm hover:bg-surface transition-[background-color,transform] active:scale-95"
                >
                  <LogIn className="w-4 h-4" />
                  Sign in
                </AppLink>
              </div>
            )}

            <div className="mt-4">
              <Suspense fallback={null}>
                <CampusMirrorPill />
              </Suspense>
              <SegmentedThemeToggle theme={theme} setTheme={setTheme} />
            </div>
          </div>
        </Sheet>
      )}
    </>
  );
}
