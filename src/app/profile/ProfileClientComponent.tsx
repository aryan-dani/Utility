"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FirebaseError } from "firebase/app";
import { updateProfile, type User as FirebaseUser, type UserInfo } from "firebase/auth";
import {
  ArrowLeft,
  BookOpen,
  Brain,
  CalendarCheck,
  ExternalLink,
  FileText,
  GraduationCap,
  HardDrive,
  Link as LinkIcon,
  Loader2,
  LogOut,
  Palette,
  Save,
  User,
} from "lucide-react";
import { ScopeSelector } from "@/components/academic/ScopeSelector";
import { ConnectedAccountsCard } from "@/components/profile/ConnectedAccountsCard";
import { ProfileThemeToggle } from "@/components/profile/ProfileThemeToggle";
import AppLink from "@/components/ui/AppLink";
import { PageShell } from "@/components/ui/LayoutPrimitives";
import { PageHeader } from "@/components/ui/PageHeader";
import { BRANCH_OPTIONS_LONG, isAcademicYear } from "@/lib/academic/scope";
import { authFetch } from "@/lib/authFetch";
import {
  AVATAR_PRESETS,
  generateAvatarDataUrl,
  type AvatarPreset,
} from "@/lib/avatarPresets";
import { clearDriveFileCache } from "@/lib/driveFileCache";
import { describeError } from "@/lib/errors";
import { auth } from "@/lib/firebase/auth";
import {
  confirmMergeWithGithub,
  confirmMergeWithGoogle,
  consumeRedirectResult,
  getPendingMergeStep,
  markPendingAccountDelete,
  reauthenticateCurrentUser,
  startProviderLink,
  takePendingAccountDelete,
} from "@/lib/firebaseAuth";
import { clearLocalUserData } from "@/lib/localUserData";
import { fetchHomeProfile, syncProfileToHome } from "@/lib/profileSync";
import { notify } from "@/lib/toast";
import {
  DEFAULT_ACADEMIC_YEAR,
  DEFAULT_SEMESTER,
  workspaceQuery,
} from "@/lib/workspace";
import {
  useAcademicStore,
  type AcademicYear,
  type Branch,
  type Semester,
} from "@/store/academicStore";

const DeleteAccountSection = dynamic(
  () =>
    import("@/components/profile/DeleteAccountSection").then(
      (m) => m.DeleteAccountSection,
    ),
  { ssr: false },
);

export default function ProfileClientComponent() {
  const router = useRouter();
  const academicYear = useAcademicStore((s) => s.academicYear);
  const branch = useAcademicStore((s) => s.branch);
  const semester = useAcademicStore((s) => s.semester);
  const setAcademicYear = useAcademicStore((s) => s.setAcademicYear);
  const setBranch = useAcademicStore((s) => s.setBranch);
  const setSemester = useAcademicStore((s) => s.setSemester);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [linking, setLinking] = useState(false);
  const [mergeStep, setMergeStep] = useState<"github" | "google" | null>(null);
  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);

  const [displayName, setDisplayName] = useState("");
  const [photoURL, setPhotoURL] = useState("");
  const [tempPhotoUrl, setTempPhotoUrl] = useState("");
  const [selectedAcademicYear, setSelectedAcademicYear] =
    useState<AcademicYear>(DEFAULT_ACADEMIC_YEAR);
  const [selectedBranch, setSelectedBranch] = useState<Branch>("AIDS");
  const [selectedSemester, setSelectedSemester] = useState<Semester>(DEFAULT_SEMESTER);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [deletePassword, setDeletePassword] = useState("");
  const [deleting, setDeleting] = useState(false);

  const mergingRef = useRef(false);
  const deletingRef = useRef(false);
  const workspaceRef = useRef({ academicYear, branch, semester });

  useEffect(() => {
    workspaceRef.current = { academicYear, branch, semester };
  }, [academicYear, branch, semester]);

  // Precompute preset data URLs once on client so active badge matching compares encoded SVG accurately
  const presetUrls = useMemo(
    () =>
      AVATAR_PRESETS.map((p) => ({
        preset: p,
        url: generateAvatarDataUrl(p.emoji, p.start, p.end),
      })),
    [],
  );

  const submitAccountDeletion = useCallback(async () => {
    setDeleting(true);
    deletingRef.current = true;
    try {
      await auth.currentUser?.getIdToken(true);
      const res = await authFetch("/api/account", { method: "DELETE" });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as {
          error?: string;
          code?: string;
        };
        if (body.code === "requires-recent-login") {
          deletingRef.current = false;
          notify.error("Please confirm your identity and try again.");
          setDeleting(false);
          return;
        }
        throw new Error(
          typeof body.error === "string"
            ? body.error
            : "Could not delete the account.",
        );
      }
      clearLocalUserData();
      await auth.signOut();
      notify.success("Your Utility account was deleted.");
      router.push("/");
    } catch (err) {
      deletingRef.current = false;
      notify.error(describeError(err));
      setDeleting(false);
    }
  }, [router]);

  const submitAccountDeletionRef = useRef(submitAccountDeletion);
  useEffect(() => {
    submitAccountDeletionRef.current = submitAccountDeletion;
  }, [submitAccountDeletion]);

  // Run redirect check concurrently without blocking initial profile render when signed in
  useEffect(() => {
    let cancelled = false;
    mergingRef.current = true;
    (async () => {
      try {
        const outcome = await consumeRedirectResult(auth);
        if (cancelled) return;
        if (outcome.status === "linked") {
          setCurrentUser(outcome.user);
          setDisplayName(outcome.user.displayName || "");
          setPhotoURL(outcome.user.photoURL || "");
          setTempPhotoUrl(outcome.user.photoURL || "");
          setMergeStep(null);
          notify.success("Google and GitHub are now one account.");
        } else if (outcome.status === "reauthed") {
          setCurrentUser(outcome.user);
          if (takePendingAccountDelete()) {
            void submitAccountDeletionRef.current();
          }
        } else if (outcome.status === "needs-github-confirm") {
          setMergeStep("github");
        } else if (outcome.status === "needs-google-confirm") {
          setMergeStep("google");
        } else if (outcome.status === "error") {
          notify.error("Could not finish account linking. Please try again.");
        } else {
          setMergeStep(getPendingMergeStep());
        }
      } finally {
        mergingRef.current = false;
      }
    })();

    const unsubscribe = auth.onAuthStateChanged(async (user) => {
      if (!user) {
        if (mergingRef.current) return;
        if (deletingRef.current) {
          router.push("/");
          return;
        }
        notify.error("Please sign in to access your profile settings.");
        router.push("/login?redirectTo=/profile");
        return;
      }
      setCurrentUser(user);
      setDisplayName(user.displayName || "");
      setPhotoURL(user.photoURL || "");
      setTempPhotoUrl(user.photoURL || "");

      try {
        const profile = await fetchHomeProfile();
        const saved = profile?.exists ? profile : null;
        setSelectedAcademicYear(
          saved?.academicYear && isAcademicYear(saved.academicYear)
            ? saved.academicYear
            : workspaceRef.current.academicYear,
        );
        setSelectedBranch(
          saved?.branch
            ? (saved.branch as Branch)
            : workspaceRef.current.branch,
        );
        setSelectedSemester(
          saved?.semester
            ? (saved.semester as Semester)
            : workspaceRef.current.semester,
        );
        if (saved?.updatedAt) {
          setLastSavedAt(saved.updatedAt);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [router]);

  const applyLinkedUser = useCallback((user: FirebaseUser) => {
    setCurrentUser(user);
    setDisplayName(user.displayName || "");
    setPhotoURL(user.photoURL || "");
    setTempPhotoUrl(user.photoURL || "");
  }, []);

  const handleLinkGithub = useCallback(async () => {
    if (!auth.currentUser) return;
    setLinking(true);
    mergingRef.current = true;
    try {
      const outcome = await startProviderLink(auth, "github");
      if (outcome.status === "linked") {
        applyLinkedUser(outcome.user);
        setMergeStep(null);
        notify.success("GitHub is now linked. You can sign in with either provider.");
      } else if (outcome.status === "needs-google-confirm") {
        setMergeStep("google");
        notify.message("Confirm Google to finish merging into one profile.");
      }
    } catch (err: unknown) {
      const code = err instanceof FirebaseError ? err.code : undefined;
      if (code === "auth/popup-closed-by-user") {
        notify.error("Linking was cancelled. Please try again.");
      } else {
        notify.error(err, "Could not link GitHub.");
      }
    } finally {
      mergingRef.current = false;
      if (!auth.currentUser) router.push("/login?redirectTo=/profile");
      setLinking(false);
    }
  }, [applyLinkedUser, router]);

  const handleLinkGoogle = useCallback(async () => {
    if (!auth.currentUser) return;
    setLinking(true);
    mergingRef.current = true;
    try {
      const outcome = await startProviderLink(auth, "google");
      if (outcome.status === "linked") {
        applyLinkedUser(outcome.user);
        setMergeStep(null);
        notify.success("Google is now linked. You can sign in with either provider.");
      } else if (outcome.status === "needs-github-confirm") {
        setMergeStep("github");
        notify.message("Confirm GitHub to finish merging into one profile.");
      }
    } catch (err: unknown) {
      const code = err instanceof FirebaseError ? err.code : undefined;
      if (code === "auth/popup-closed-by-user") {
        notify.error("Linking was cancelled. Please try again.");
      } else {
        notify.error(err, "Could not link Google.");
      }
    } finally {
      mergingRef.current = false;
      if (!auth.currentUser) router.push("/login?redirectTo=/profile");
      setLinking(false);
    }
  }, [applyLinkedUser, router]);

  const handleConfirmGithubMerge = useCallback(async () => {
    if (!auth.currentUser) return;
    setLinking(true);
    mergingRef.current = true;
    try {
      const outcome = await confirmMergeWithGithub(auth);
      if (outcome.status === "linked") {
        applyLinkedUser(outcome.user);
        setMergeStep(null);
        notify.success("Google and GitHub are now one account.");
      }
    } catch (err: unknown) {
      notify.error(err, "Could not finish merging GitHub.");
    } finally {
      mergingRef.current = false;
      if (!auth.currentUser) router.push("/login?redirectTo=/profile");
      setLinking(false);
    }
  }, [applyLinkedUser, router]);

  const handleConfirmGoogleMerge = useCallback(async () => {
    if (!auth.currentUser) return;
    setLinking(true);
    mergingRef.current = true;
    try {
      const outcome = await confirmMergeWithGoogle(auth);
      if (outcome.status === "linked") {
        applyLinkedUser(outcome.user);
        setMergeStep(null);
        notify.success("Google and GitHub are now one account.");
      }
    } catch (err: unknown) {
      notify.error(err, "Could not finish merging Google.");
    } finally {
      mergingRef.current = false;
      if (!auth.currentUser) router.push("/login?redirectTo=/profile");
      setLinking(false);
    }
  }, [applyLinkedUser, router]);

  const handleDeleteAccount = useCallback(async () => {
    if (deleteConfirm !== "DELETE") {
      notify.error("Type DELETE to confirm.");
      return;
    }
    setDeleting(true);
    try {
      const reauth = await reauthenticateCurrentUser(auth, deletePassword);
      if (reauth.status === "password-required") {
        notify.error("Enter your password to delete this account.");
        setDeleting(false);
        return;
      }
      if (reauth.status === "redirecting") {
        markPendingAccountDelete();
        return;
      }
      await submitAccountDeletion();
    } catch (err) {
      notify.error(describeError(err));
      setDeleting(false);
    }
  }, [deleteConfirm, deletePassword, submitAccountDeletion]);

  if (loading) {
    return (
      <div
        className="flex flex-col min-h-screen items-center justify-center bg-background gap-3"
        role="status"
        aria-live="polite"
      >
        <span className="loading-orb" aria-hidden />
        <p className="text-xs font-semibold text-muted">Loading your preferences...</p>
      </div>
    );
  }

  if (!currentUser) {
    return null;
  }

  const isGoogle = currentUser.providerData?.some(
    (p: UserInfo) => p.providerId === "google.com",
  );
  const isGithub = currentUser.providerData?.some(
    (p: UserInfo) => p.providerId === "github.com",
  );
  const isPassword = currentUser.providerData?.some(
    (p: UserInfo) => p.providerId === "password",
  );
  const providerLabel = isGoogle
    ? "Google Account"
    : isGithub
      ? "GitHub Account"
      : "Email Account";

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await notify.promise(
        (async () => {
          await updateProfile(currentUser, {
            displayName: displayName.trim() || null,
            photoURL: photoURL.trim() || null,
          });

          const saved = await syncProfileToHome({
            displayName:
              displayName.trim() || currentUser.email?.split("@")[0] || "Student",
            email: currentUser.email || "",
            photoURL: photoURL.trim() || "",
            provider: providerLabel,
            academic_year: selectedAcademicYear,
            branch: selectedBranch,
            semester: Number(selectedSemester),
            lastActive: new Date().toISOString(),
          });
          if (!saved) throw new Error("Profile save failed");

          setAcademicYear(selectedAcademicYear);
          setBranch(selectedBranch);
          setSemester(selectedSemester);
        })(),
        {
          loading: "Saving profile…",
          success: "Profile and preferences updated",
          error: "Could not update profile",
          id: "profile-save",
        },
      );
      setLastSavedAt(new Date().toISOString());
    } catch {
      /* surfaced by notify.promise */
    } finally {
      setSaving(false);
    }
  };

  const selectPresetAvatar = (preset: AvatarPreset, dataUrl: string) => {
    const resolved =
      dataUrl || generateAvatarDataUrl(preset.emoji, preset.start, preset.end);
    setPhotoURL(resolved);
    setTempPhotoUrl(resolved);
  };

  const handleCustomPhotoUrlSubmit = () => {
    if (tempPhotoUrl.trim()) {
      setPhotoURL(tempPhotoUrl.trim());
      notify.success("Custom avatar image link applied");
    } else {
      setPhotoURL("");
      setTempPhotoUrl("");
    }
  };

  const workspaceQs = workspaceQuery(
    selectedAcademicYear,
    selectedBranch,
    selectedSemester,
  );
  const branchLabel =
    BRANCH_OPTIONS_LONG.find((b) => b.value === selectedBranch)?.label ?? selectedBranch;
  const memberSince = currentUser.metadata?.creationTime
    ? new Date(currentUser.metadata.creationTime).toLocaleDateString(undefined, {
        month: "short",
        year: "numeric",
      })
    : null;

  const quickLinks = [
    {
      href: `/resources?${workspaceQs}`,
      label: "Resources",
      desc: "Subject files & notes",
      icon: FileText,
    },
    {
      href: `/syllabus?${workspaceQs}`,
      label: "Syllabus",
      desc: "Track your courses",
      icon: BookOpen,
    },
    {
      href: `/planner?${workspaceQs}`,
      label: "Planner",
      desc: "Schedules & study logs",
      icon: CalendarCheck,
    },
    {
      href: `/ask?${workspaceQs}`,
      label: "Ask AI",
      desc: "RAG study assistant",
      icon: Brain,
    },
  ] as const;

  return (
    <PageShell className="bg-background relative overflow-x-hidden">
      <div className="max-w-4xl mx-auto">
        <AppLink
          href="/planner"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-foreground mb-8 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Workspace
        </AppLink>

        <PageHeader
          className="mb-8"
          eyebrow="Your account"
          title="Profile Settings"
          description="Personalize your avatar, set your academic workspace, and manage how you sign in across Utility."
        />

        <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-1 flex flex-col gap-5">
            <div className="bg-card border border-border/80 rounded-2xl p-6 shadow-xs flex flex-col items-center text-center relative overflow-hidden">
              <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-primary/30 to-foreground/20" />

              <div className="w-28 h-28 rounded-2xl bg-foreground text-background flex items-center justify-center text-4xl font-black shadow-md border border-border/70 overflow-hidden mb-4 shrink-0 ring-4 ring-background">
                {photoURL ? (
                  <Image
                    src={photoURL}
                    alt="Avatar"
                    width={112}
                    height={112}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                    unoptimized
                  />
                ) : (
                  displayName?.[0] ?? currentUser.email?.[0] ?? "?"
                )}
              </div>

              <h2 className="text-base font-bold text-foreground truncate max-w-full">
                {displayName || currentUser.email?.split("@")[0] || "Student"}
              </h2>
              <p className="text-[11px] text-muted font-mono mt-0.5 truncate max-w-full">
                {currentUser.email || "Private email"}
              </p>

              <div className="flex flex-wrap items-center justify-center gap-1.5 mt-3">
                <span className="inline-flex items-center text-[9px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-surface-hover/80 border border-border text-muted">
                  {providerLabel}
                </span>
                {memberSince && (
                  <span className="inline-flex items-center text-[9px] font-semibold px-2 py-0.5 rounded-full bg-surface/80 border border-border text-muted">
                    Since {memberSince}
                  </span>
                )}
              </div>
            </div>

            <div className="bg-card border border-border/80 rounded-2xl p-5 shadow-xs flex flex-col gap-3">
              <h3 className="text-xs font-bold text-foreground flex items-center gap-1.5">
                <GraduationCap className="w-3.5 h-3.5 text-muted" />
                Active workspace
              </h3>
              <div className="rounded-xl border border-border/80 bg-surface/40 p-3.5 space-y-2">
                <p className="text-sm font-bold text-foreground">{selectedAcademicYear}</p>
                <p className="text-xs text-muted leading-relaxed">{branchLabel}</p>
                <p className="text-xs font-semibold text-foreground">
                  Semester {selectedSemester}
                </p>
              </div>
              <p className="text-[10px] text-muted leading-relaxed">
                Resources, syllabus, and AI answers follow this scope after you save.
              </p>
              <AppLink
                href={`/resources?${workspaceQs}`}
                className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-foreground hover:text-foreground/80 border border-border rounded-xl px-3 py-2.5 bg-background hover:bg-surface/50 transition-colors"
              >
                Open resources
                <ExternalLink className="w-3 h-3" />
              </AppLink>
            </div>

            <div className="bg-card border border-border/80 rounded-2xl p-5 shadow-xs flex flex-col gap-3">
              <h3 className="text-xs font-bold text-foreground flex items-center gap-1.5">
                <Palette className="w-3.5 h-3.5 text-muted" />
                Appearance
              </h3>
              <ProfileThemeToggle />
              <p className="text-[10px] text-muted leading-relaxed">
                Choose light, dark, or match your system preference.
              </p>
            </div>

            <div className="bg-card border border-border/80 rounded-2xl p-5 shadow-xs flex flex-col gap-3">
              <h3 className="text-xs font-bold text-foreground flex items-center gap-1.5">
                <LinkIcon className="w-3.5 h-3.5 text-muted" />
                Custom Image Link
              </h3>
              <div className="flex gap-2">
                <input
                  type="url"
                  placeholder="https://example.com/avatar.jpg"
                  value={tempPhotoUrl}
                  onChange={(e) => setTempPhotoUrl(e.target.value)}
                  className="flex-1 min-w-0 w-full bg-surface/50 border border-border/70 rounded-xl px-3.5 py-2.5 text-xs outline-none focus:border-foreground/45 text-foreground placeholder:text-muted truncate transition-colors duration-200"
                />
                <button
                  type="button"
                  onClick={handleCustomPhotoUrlSubmit}
                  className="bg-surface hover:bg-surface-hover border border-border text-foreground font-bold text-xs px-4 py-2.5 rounded-xl transition-colors duration-200 shrink-0"
                >
                  Apply
                </button>
              </div>
              <p className="text-[10px] text-muted-hover leading-relaxed">
                Paste any public image URL (JPEG, PNG, SVG) to set it as your profile avatar.
              </p>
            </div>
          </div>

          <div className="lg:col-span-2 flex flex-col gap-6">
            <div className="bg-card border border-border/80 rounded-2xl p-6 shadow-xs flex flex-col gap-6">
              <h3 className="text-sm font-bold text-foreground flex items-center gap-2 pb-3 border-b border-border/50">
                <User className="w-4 h-4 text-muted" />
                General Information
              </h3>

              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold text-foreground">Display Name</label>
                <input
                  type="text"
                  required
                  placeholder="E.g., John Doe"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full bg-background border border-border/95 rounded-xl px-4 py-3 text-sm outline-none focus:ring-1 focus:ring-foreground focus:border-foreground text-foreground placeholder:text-muted transition-colors"
                />
              </div>

              <div className="flex flex-col gap-3">
                <label className="text-xs font-bold text-foreground">
                  Choose Preset Avatar (Monochrome)
                </label>
                <div className="grid grid-cols-4 sm:grid-cols-6 gap-3">
                  {presetUrls.map(({ preset, url }) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => selectPresetAvatar(preset, url)}
                      className="aspect-square rounded-xl active:scale-[0.97] transition-transform flex items-center justify-center text-2xl relative shadow-xs group border border-border/50 hover:border-foreground/30 overflow-hidden"
                      style={{
                        background: `linear-gradient(135deg, ${preset.start} 0%, ${preset.end} 100%)`,
                      }}
                      title={preset.label}
                    >
                      <span className="filter grayscale brightness-90">{preset.emoji}</span>
                      {photoURL !== "" && photoURL === url && (
                        <span className="absolute top-1 right-1 w-2 h-2 bg-foreground border border-background rounded-full" />
                      )}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="bg-card border border-border/80 rounded-2xl p-6 shadow-xs flex flex-col gap-5">
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-border/50">
                <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
                  <GraduationCap className="w-4 h-4 text-muted" />
                  Academic workspace
                </h3>
                <span className="text-[10px] font-semibold text-muted bg-surface border border-border rounded-full px-2 py-0.5 shrink-0">
                  Syncs app-wide
                </span>
              </div>

              <ScopeSelector
                variant="settings"
                academicYear={selectedAcademicYear}
                branch={selectedBranch}
                semester={selectedSemester}
                onAcademicYearChange={setSelectedAcademicYear}
                onBranchChange={setSelectedBranch}
                onSemesterChange={setSelectedSemester}
              />
              <p className="text-[10px] text-muted leading-relaxed">
                Pick your year, branch, and semester. Saving updates the sidebar,
                resources, syllabus tracker, and AI context.
              </p>
            </div>

            <div className="bg-card border border-border/80 rounded-2xl p-6 shadow-xs flex flex-col gap-4">
              <h3 className="text-sm font-bold text-foreground pb-3 border-b border-border/50">
                Quick shortcuts
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {quickLinks.map((item) => {
                  const Icon = item.icon;
                  return (
                    <AppLink
                      key={item.href}
                      href={item.href}
                      className="group flex items-start gap-3 rounded-xl border border-border/80 bg-background/60 p-3.5 hover:border-border-strong hover:bg-surface/40 transition-colors"
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-surface text-foreground group-hover:border-border-strong">
                        <Icon className="w-4 h-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-xs font-bold text-foreground">
                          {item.label}
                        </span>
                        <span className="block text-[10px] text-muted mt-0.5">
                          {item.desc}
                        </span>
                      </span>
                    </AppLink>
                  );
                })}
              </div>
            </div>

            <div className="bg-card border border-border/80 rounded-2xl p-6 shadow-xs flex flex-col gap-4">
              <h3 className="text-sm font-bold text-foreground pb-3 border-b border-border/50 flex items-center gap-2">
                <HardDrive className="w-4 h-4 text-muted" />
                Offline files
              </h3>
              <p className="text-xs text-muted leading-relaxed">
                Recently opened Drive files may stay in this browser. Clearing frees storage;
                they download again the next time you open them.
              </p>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await notify.promise(clearDriveFileCache(), {
                      loading: "Clearing offline files…",
                      success: "Offline files cleared",
                      error: "Could not clear offline cache",
                      id: "offline-cache-clear",
                    });
                  } catch {
                    /* surfaced by notify.promise */
                  }
                }}
                className="self-start inline-flex items-center gap-2 rounded-xl border border-border bg-surface px-3.5 py-2.5 text-xs font-semibold text-foreground hover:bg-surface-hover transition-colors"
              >
                Clear offline files
              </button>
            </div>

            <ConnectedAccountsCard
              isGoogle={isGoogle}
              isGithub={isGithub}
              mergeStep={mergeStep}
              linking={linking}
              onConfirmGithubMerge={() => void handleConfirmGithubMerge()}
              onConfirmGoogleMerge={() => void handleConfirmGoogleMerge()}
              onLinkGithub={() => void handleLinkGithub()}
              onLinkGoogle={() => void handleLinkGoogle()}
            />

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mt-1 rounded-2xl border border-border/80 bg-card/80 p-4">
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await auth.signOut();
                    router.push("/");
                  }}
                  className="flex items-center gap-2 text-xs font-bold text-destructive hover:bg-destructive/10 border border-destructive/20 hover:border-transparent px-4 py-2.5 rounded-xl transition-colors w-fit"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign out
                </button>
                {lastSavedAt && (
                  <p className="text-[10px] text-muted">
                    Last saved {new Date(lastSavedAt).toLocaleString()}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={saving}
                className="flex items-center justify-center gap-2 bg-foreground text-background font-bold text-sm px-6 py-3 rounded-xl hover:opacity-90 disabled:opacity-50 transition-[opacity,transform] active:scale-[0.97] duration-[var(--dur-fast)] ease-[var(--ease-out-premium)] shadow-md sm:ml-auto disabled:active:scale-100"
              >
                {saving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Saving changes...
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    Save Settings
                  </>
                )}
              </button>
            </div>
          </div>
        </form>

        <DeleteAccountSection
          deleteOpen={deleteOpen}
          deleteConfirm={deleteConfirm}
          deletePassword={deletePassword}
          deleting={deleting}
          requiresPassword={Boolean(isPassword && !isGoogle && !isGithub)}
          onOpen={() => setDeleteOpen(true)}
          onClose={() => {
            if (deleting) return;
            setDeleteOpen(false);
            setDeleteConfirm("");
            setDeletePassword("");
          }}
          onConfirmChange={setDeleteConfirm}
          onPasswordChange={setDeletePassword}
          onSubmit={() => void handleDeleteAccount()}
        />
      </div>
    </PageShell>
  );
}
