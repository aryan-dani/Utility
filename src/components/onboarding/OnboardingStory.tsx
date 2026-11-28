"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useAcademicStore } from "@/store/academicStore";
import { useNavUserSession } from "@/lib/firebase/useNavUserSession";
import { fetchHomeProfile, syncProfileToHome } from "@/lib/profileSync";
import {
  isAcademicYear,
  isBranch,
  isSemester,
  type AcademicYear,
  type Branch,
  type Semester,
} from "@/lib/academic/scope";
import { isAuthPage } from "@/lib/authRoutes";
import { onboardingKindFromCreatedAt, type OnboardingKind } from "@/lib/onboarding";
import { Modal } from "@/components/ui";
import { NewUserBody, ReturningBody } from "@/components/onboarding/OnboardingBodies";
import { NEW_STEPS } from "@/lib/onboarding/onboardingContent";
import { notify } from "@/lib/toast";

export function OnboardingStory() {
  const pathname = usePathname() || "/";
  const { user, authResolved } = useNavUserSession();
  const academicYear = useAcademicStore((s) => s.academicYear);
  const branch = useAcademicStore((s) => s.branch);
  const semester = useAcademicStore((s) => s.semester);
  const setWorkspace = useAcademicStore((s) => s.setWorkspace);

  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<OnboardingKind>("new");
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [year, setYear] = useState<AcademicYear>(academicYear);
  const [br, setBr] = useState<Branch>(branch);
  const [sem, setSem] = useState<Semester>(semester);

  const uid = user?.uid ?? null;

  useEffect(() => {
    if (!authResolved) return;
    let cancelled = false;

    if (!uid) {
      queueMicrotask(() => {
        if (cancelled) return;
        setOpen(false);
        setReady(true);
      });
      return () => {
        cancelled = true;
      };
    }

    void (async () => {
      try {
        const profile = await fetchHomeProfile();
        if (cancelled) return;
        if (!profile) {
          // Home unreachable: do not guess at onboarding; the next sign-in retries.
          setOpen(false);
          return;
        }
        if (profile.academicYear && isAcademicYear(profile.academicYear)) {
          setYear(profile.academicYear);
        }
        if (typeof profile.branch === "string" && isBranch(profile.branch)) {
          setBr(profile.branch);
        }
        if (typeof profile.semester === "number" && isSemester(profile.semester)) {
          setSem(profile.semester);
        }
        if (profile.onboardingCompletedAt) {
          setOpen(false);
        } else {
          const { auth } = await import("@/lib/firebase/auth");
          if (cancelled) return;
          setKind(onboardingKindFromCreatedAt(auth.currentUser?.metadata.creationTime));
          setStep(0);
          setOpen(true);
        }
      } catch {
        if (!cancelled) setOpen(false);
      } finally {
        if (!cancelled) setReady(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authResolved, uid]);

  const hideOnThisPage = isAuthPage(pathname) || pathname.startsWith("/clipboard/s/");
  const visible = ready && !!uid && open && !hideOnThisPage;
  const lastNewStep = NEW_STEPS.length - 1;
  const current = NEW_STEPS[step] ?? NEW_STEPS[0];

  const persistWorkspace = async (onboardingCompletedAt?: string) => {
    if (!uid) return;
    const saved = await syncProfileToHome({
      email: user?.email || "",
      academic_year: year,
      branch: br,
      semester: Number(sem),
      lastActive: new Date().toISOString(),
      ...(onboardingCompletedAt ? { onboarding_completed_at: onboardingCompletedAt } : {}),
    });
    if (!saved) throw new Error("Workspace save failed");
    setWorkspace(year, br, sem);
  };

  const finish = async () => {
    if (!uid) return;
    setSaving(true);
    try {
      await persistWorkspace(new Date().toISOString());
      setOpen(false);
    } catch {
      notify.error("Could not save your workspace. Try again.");
    } finally {
      setSaving(false);
    }
  };

  const next = async () => {
    if (kind === "returning") {
      await finish();
      return;
    }
    if (step === 0) {
      setSaving(true);
      try {
        await persistWorkspace();
        setStep(1);
      } catch {
        notify.error("Could not save your semester. Try again.");
      } finally {
        setSaving(false);
      }
      return;
    }
    if (step >= lastNewStep) {
      await finish();
      return;
    }
    setStep((s) => s + 1);
  };

  const canClose = kind === "returning" || step === lastNewStep;

  return (
    <Modal
      open={visible}
      onClose={() => {
        if (canClose) void finish();
      }}
      showClose={canClose}
      size="md"
      title={kind === "returning" ? "Still here. Thank you." : current.title}
    >
      {kind === "returning" ? (
        <ReturningBody
          year={year}
          br={br}
          sem={sem}
          setYear={setYear}
          setBr={setBr}
          setSem={setSem}
          saving={saving}
          onFinish={() => void finish()}
        />
      ) : (
        <NewUserBody
          step={step}
          lastStep={lastNewStep}
          year={year}
          br={br}
          sem={sem}
          setYear={setYear}
          setBr={setBr}
          setSem={setSem}
          saving={saving}
          onBack={() => setStep((s) => Math.max(0, s - 1))}
          onNext={() => void next()}
        />
      )}
    </Modal>
  );
}
