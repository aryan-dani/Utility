"use client";

import {
  Suspense,
  startTransition,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  useAcademicStore,
  type AcademicYear,
  type Branch,
  type Semester,
} from "@/store/academicStore";
import { startNavigationProgress } from "@/components/NavigationProgress";
import {
  writeStoredWorkspace,
  workspaceQuery,
} from "@/lib/workspace";
import { fetchAdminStatus } from "@/lib/adminStatus";
import { navigationPathname, normalizePathname } from "@/lib/authRoutes";
import {
  useIsClient,
  useIsMac,
  useLocalStorageBoolean,
  useMediaQuery,
  writeLocalStorageBoolean,
} from "@/lib/clientHooks";
import { useIsStandalone } from "@/lib/pwa/displayMode";
import {
  MORE_GROUP_LINKS,
  MORE_LINKS,
  type NavLinkItem,
} from "@/components/shell/navConfig";
import { NavigationUrlSync } from "@/components/shell/NavigationUrlSync";
import { SidebarDock } from "@/components/shell/SidebarDock";
import { MobileNavChrome } from "@/components/shell/MobileNavChrome";
import { useMotionSafe } from "@/lib/motion";

export type { NavLinkItem };

function currentSearchParams(): URLSearchParams {
  if (typeof window === "undefined") return new URLSearchParams();
  return new URLSearchParams(window.location.search);
}

const SELECTOR_PREFIXES = ["/resources", "/syllabus", "/videos", "/gpa", "/ask", "/planner", "/qa"];

function NavigationInner() {
  const rawPathname = usePathname();
  const pathname = normalizePathname(rawPathname);
  const router = useRouter();
  const academicYear = useAcademicStore((s) => s.academicYear);
  const branch = useAcademicStore((s) => s.branch);
  const semester = useAcademicStore((s) => s.semester);
  const subject = useAcademicStore((s) => s.subject);
  const unit = useAcademicStore((s) => s.unit);
  const setAcademicYear = useAcademicStore((s) => s.setAcademicYear);
  const setBranch = useAcademicStore((s) => s.setBranch);
  const setSemester = useAcademicStore((s) => s.setSemester);
  const setWorkspace = useAcademicStore((s) => s.setWorkspace);
  const setSearchQuery = useAcademicStore((s) => s.setSearchQuery);
  const setCommandPaletteOpen = useAcademicStore((s) => s.setCommandPaletteOpen);

  const standalone = useIsStandalone();
  const motionSafe = useMotionSafe();
  const [moreOpen, setMoreOpen] = useState(false);
  const collapsed = useLocalStorageBoolean("sidebar-collapsed", false);
  const [userEmail, setUserEmail] = useState<string | undefined>();
  const [isAdmin, setIsAdmin] = useState(false);
  const isMac = useIsMac();
  const isClient = useIsClient();
  const isMd = useMediaQuery("(min-width: 768px)");
  const isLg = useMediaQuery("(min-width: 1024px)");
  const { theme, setTheme } = useTheme();
  const prefsAppliedRef = useRef(false);

  useEffect(() => {
    const id = requestAnimationFrame(() => setMoreOpen(false));
    return () => cancelAnimationFrame(id);
  }, [pathname]);

  const handleCollapseToggle = useCallback(() => {
    writeLocalStorageBoolean("sidebar-collapsed", !collapsed);
  }, [collapsed]);

  const updateUrl = useCallback(
    (newYear: AcademicYear, newBranch: string, newSem: number) => {
      const params = currentSearchParams();
      params.set("year", newYear);
      params.set("branch", newBranch);
      params.set("semester", newSem.toString());
      params.delete("subject");
      params.delete("filter");
      params.delete("view");
      params.delete("folder");
      setWorkspace(newYear, newBranch as Branch, newSem as Semester);
      writeStoredWorkspace(
        newYear,
        newBranch as Branch,
        newSem as Semester,
      );
      const navPath = navigationPathname(rawPathname);
      if (!navPath) return;
      startNavigationProgress();
      startTransition(() => {
        router.push(`${navPath}?${params.toString()}`);
      });
    },
    [rawPathname, router, setWorkspace],
  );

  const applyPrefsToUrl = useCallback(
    (prefYear: AcademicYear, prefBranch: Branch, prefSemester: Semester) => {
      if (prefsAppliedRef.current) return;
      const current = currentSearchParams();
      const hasYear = !!current.get("year");
      const hasBranch = !!current.get("branch");
      const hasSemester = !!current.get("semester");
      if (hasYear && hasBranch && hasSemester) {
        prefsAppliedRef.current = true;
        return;
      }
      setWorkspace(prefYear, prefBranch, prefSemester);
      writeStoredWorkspace(prefYear, prefBranch, prefSemester);
      prefsAppliedRef.current = true;
      const navPath = navigationPathname(rawPathname);
      if (!navPath) return;
      const params = currentSearchParams();
      if (!hasYear) params.set("year", prefYear);
      if (!hasBranch) params.set("branch", prefBranch);
      if (!hasSemester) params.set("semester", String(prefSemester));
      const nextQs = params.toString();
      const currentQs = current.toString();
      if (nextQs !== currentQs) {
        startTransition(() => {
          router.replace(`${navPath}?${nextQs}`);
        });
      }
    },
    [rawPathname, router, setWorkspace],
  );

  useEffect(() => {
    let cancelled = false;
    async function checkAdmin() {
      if (!userEmail) {
        setIsAdmin(false);
        return;
      }
      try {
        const { auth } = await import("@/lib/firebase/auth");
        const user = auth.currentUser;
        if (!user) {
          if (!cancelled) setIsAdmin(false);
          return;
        }
        const { isAdmin: admin } = await fetchAdminStatus(
          () => user.getIdToken(),
          user.uid,
        );
        if (!cancelled) setIsAdmin(admin);
      } catch {
        if (!cancelled) setIsAdmin(false);
      }
    }
    void checkAdmin();
    return () => {
      cancelled = true;
    };
  }, [userEmail]);

  const cycleTheme = useCallback(() => {
    setTheme(theme === "light" ? "dark" : theme === "dark" ? "system" : "light");
  }, [theme, setTheme]);

  const isActive = useCallback(
    (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href)),
    [pathname],
  );

  const showSelectors = pathname === "/" || SELECTOR_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`) || pathname.startsWith(p),
  );

  const scopedHref = useCallback(
    (href: string) => {
      const qs = workspaceQuery(academicYear, branch, semester, {
        subject,
        unit,
      });
      return `${href}?${qs}`;
    },
    [academicYear, branch, semester, subject, unit],
  );

  const moreGroupLinks = useMemo(
    () =>
      MORE_GROUP_LINKS.filter(
        (link) => !(standalone && link.href === "/install"),
      ),
    [standalone],
  );
  const moreLinks = useMemo(
    () =>
      MORE_LINKS.filter((link) => !(standalone && link.href === "/install")),
    [standalone],
  );

  const widthEase = motionSafe.reduce
    ? "duration-0"
    : "duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]";

  const showTabletRail = isClient && isMd && !isLg;
  const showDesktopRail = isClient && isLg;
  const showMobileChrome = isClient && !isMd;

  if (pathname === "/login" || pathname === "/signup") return null;

  return (
    <>
      <Suspense fallback={null}>
        <NavigationUrlSync />
      </Suspense>

      {/* Static CSS spacers match SSR first paint without double-mounting interactive docks */}
      <div
        className={`hidden lg:block shrink-0 transition-[width] ${widthEase} ${
          collapsed ? "w-[5.75rem]" : "w-[18.75rem]"
        }`}
        aria-hidden="true"
      />
      <div
        className="hidden md:block lg:hidden shrink-0 w-[5.75rem]"
        aria-hidden="true"
      />

      {!isClient && (
        <>
          <aside
            aria-hidden="true"
            data-app-chrome=""
            className="hidden lg:flex fixed top-3.5 left-3.5 bottom-3.5 z-40 flex-col shell-island w-[17.5rem] select-none"
          />
          <header
            aria-hidden="true"
            data-app-chrome=""
            className="fixed top-0 inset-x-0 h-[calc(3.5rem+env(safe-area-inset-top))] border-b border-border/80 bg-card/97 z-sticky md:hidden"
          />
        </>
      )}

      {(showDesktopRail || showTabletRail) && (
        <aside
          aria-label={showTabletRail ? "Tablet Navigation" : "Primary Navigation"}
          data-app-chrome=""
          className={`fixed top-3.5 left-3.5 bottom-3.5 z-40 flex flex-col shell-island transition-[width] ${widthEase} select-none ${
            showTabletRail || collapsed ? "w-[4.75rem]" : "w-[17.5rem]"
          }`}
        >
          <SidebarDock
            collapsed={showTabletRail || collapsed}
            showSelectors={showSelectors}
            pathname={pathname}
            handleCollapseToggle={handleCollapseToggle}
            setSearchQuery={setSearchQuery}
            setCommandPaletteOpen={setCommandPaletteOpen}
            academicYear={academicYear}
            branch={branch}
            semester={semester}
            updateUrl={updateUrl}
            isMac={isMac}
            theme={theme}
            setTheme={setTheme}
            cycleTheme={cycleTheme}
            applyPrefsToUrl={applyPrefsToUrl}
            setAcademicYear={setAcademicYear}
            setBranch={setBranch}
            setSemester={setSemester}
            setUserEmail={setUserEmail}
            isAdmin={isAdmin}
            moreGroupLinks={moreGroupLinks}
            isActive={isActive}
            scopedHref={scopedHref}
          />
        </aside>
      )}

      {showMobileChrome && (
        <MobileNavChrome
          academicYear={academicYear}
          branch={branch}
          semester={semester}
          moreOpen={moreOpen}
          setMoreOpen={setMoreOpen}
          moreLinks={moreLinks}
          isAdmin={isAdmin}
          userEmail={userEmail}
          theme={theme}
          setTheme={setTheme}
          setSearchQuery={setSearchQuery}
          setCommandPaletteOpen={setCommandPaletteOpen}
          setAcademicYear={setAcademicYear}
          setBranch={setBranch}
          setSemester={setSemester}
          applyPrefsToUrl={applyPrefsToUrl}
          setUserEmail={setUserEmail}
          updateUrl={updateUrl}
          isActive={isActive}
          tabActive={isActive}
          scopedHref={scopedHref}
        />
      )}
    </>
  );
}

export default function Navigation() {
  return <NavigationInner />;
}
