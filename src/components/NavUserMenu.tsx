"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import AppLink from "@/components/ui/AppLink";
import { ChevronUp, UserPlus } from "lucide-react";
import type { AcademicYear, Branch, Semester } from "@/store/academicStore";
import { clearLocalUserData } from "@/lib/localUserData";
import { useAcademicStore } from "@/store/academicStore";
import { useIsClient } from "@/lib/clientHooks";
import { useNavUserSession, type NavUser } from "@/lib/firebase/useNavUserSession";
import { NavUserPopover, type MenuCoords } from "@/components/shell/NavUserPopover";

export default function NavUserMenu({
  collapsed,
  academicYear: _academicYear,
  branch: _branch,
  semester: _semester,
  setAcademicYear,
  setBranch,
  setSemester,
  onWorkspaceFromPrefs,
  onUserChange,
}: {
  collapsed: boolean;
  academicYear: AcademicYear;
  branch: Branch;
  semester: Semester;
  setAcademicYear: (y: AcademicYear) => void;
  setBranch: (b: Branch) => void;
  setSemester: (s: Semester) => void;
  onWorkspaceFromPrefs?: (
    year: AcademicYear,
    branch: Branch,
    semester: Semester,
  ) => void;
  onUserChange?: (user: NavUser | null) => void;
}) {
  const router = useRouter();
  const { user, authResolved } = useNavUserSession({
    setAcademicYear,
    setBranch,
    setSemester,
    onWorkspaceFromPrefs,
    onUserChange,
  });
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [menuCoords, setMenuCoords] = useState<MenuCoords | null>(null);
  const isClient = useIsClient();
  const userMenuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuPanelRef = useRef<HTMLDivElement>(null);

  const updateMenuCoords = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const gap = 8;
    if (collapsed) {
      setMenuCoords({
        left: rect.right + 12,
        top: Math.max(8, rect.bottom - 96),
        width: 176,
      });
      return;
    }
    setMenuCoords({
      left: rect.left,
      width: rect.width,
      bottom: window.innerHeight - rect.top + gap,
    });
  }, [collapsed]);

  useLayoutEffect(() => {
    if (!userMenuOpen) return;
    updateMenuCoords();
    window.addEventListener("resize", updateMenuCoords);
    window.addEventListener("scroll", updateMenuCoords, true);
    return () => {
      window.removeEventListener("resize", updateMenuCoords);
      window.removeEventListener("scroll", updateMenuCoords, true);
    };
  }, [userMenuOpen, updateMenuCoords]);

  useEffect(() => {
    if (!userMenuOpen) return;
    function handler(e: MouseEvent) {
      const target = e.target as Node;
      if (userMenuRef.current?.contains(target)) return;
      if (menuPanelRef.current?.contains(target)) return;
      setUserMenuOpen(false);
    }
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [userMenuOpen]);

  const handleLogout = async () => {
    const [{ auth }, { signOut }] = await Promise.all([
      import("@/lib/firebase/auth"),
      import("firebase/auth"),
    ]);
    await signOut(auth);
    clearLocalUserData();
    useAcademicStore.getState().resetWorkspace();
    setUserMenuOpen(false);
    router.push("/");
  };

  if (!authResolved) {
    if (collapsed) {
      return (
        <div
          className="w-10 h-10 rounded-xl border border-border skeleton"
          aria-label="Loading account"
        />
      );
    }
    return (
      <div
        className="w-full h-16 rounded-xl border border-border skeleton"
        aria-label="Loading account"
      />
    );
  }

  if (!user) {
    if (collapsed) {
      return (
        <div className="relative w-full flex justify-center">
          <AppLink
            href="/signup"
            aria-label="Create account"
            title="Create account"
            className="w-10 h-10 flex items-center justify-center rounded-xl text-muted hover:text-foreground hover:bg-foreground/[0.06] dark:hover:bg-white/[0.08] active:scale-[0.97] transition-[background-color,color,transform]"
          >
            <UserPlus className="w-4 h-4" />
          </AppLink>
        </div>
      );
    }
    return (
      <div className="flex w-full flex-col gap-2">
        <AppLink
          href="/signup"
          aria-label="Create account"
          className="flex w-full items-center justify-center py-2.5 rounded-xl bg-foreground text-background font-semibold text-xs hover:opacity-90 transition-[opacity,transform] shadow-xs active:scale-95"
        >
          Create account
        </AppLink>
        <AppLink
          href="/login"
          aria-label="Sign in"
          className="flex w-full items-center justify-center py-2 rounded-xl border border-border text-foreground font-semibold text-xs hover:bg-surface transition-[background-color,transform] active:scale-95"
        >
          Sign in
        </AppLink>
      </div>
    );
  }

  return (
    <div ref={userMenuRef} className="relative w-full flex justify-center">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setUserMenuOpen((o) => !o)}
        aria-label="User Menu"
        aria-expanded={userMenuOpen}
        className={`flex items-center ${collapsed ? "justify-center w-10 h-10" : "justify-between w-full p-2"} rounded-xl border border-transparent hover:border-border/80 hover:bg-surface/60 transition-[background-color,border-color,transform] group active:scale-95`}
        title={collapsed ? user.email : undefined}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-foreground text-background flex items-center justify-center text-xs font-extrabold uppercase shadow-xs shrink-0 overflow-hidden ring-1 ring-border/50 group-hover:ring-foreground/20 transition-colors">
            {user.photoURL ? (
              <Image
                src={user.photoURL}
                alt=""
                width={28}
                height={28}
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
                unoptimized
              />
            ) : (
              user.displayName?.[0] ?? user.email?.[0] ?? "?"
            )}
          </div>
          {!collapsed && (
            <div className="text-left min-w-0">
              <p className="text-xs font-bold text-foreground truncate">
                {user.displayName ?? user.email?.split("@")[0] ?? "User"}
              </p>
              <p className="text-[10px] text-muted truncate">
                {user.email ?? "No email shared"}
              </p>
            </div>
          )}
        </div>
        {!collapsed && (
          <ChevronUp
            className={`w-3.5 h-3.5 shrink-0 mr-0.5 transition-colors ${
              userMenuOpen ? "text-foreground" : "text-muted group-hover:text-foreground"
            }`}
          />
        )}
      </button>

      {isClient && (
        <NavUserPopover
          open={userMenuOpen}
          coords={menuCoords}
          panelRef={menuPanelRef}
          collapsed={collapsed}
          onClose={() => setUserMenuOpen(false)}
          onLogout={() => void handleLogout()}
        />
      )}
    </div>
  );
}
