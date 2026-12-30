"use client";

import { useEffect, useRef, useState } from "react";
import { useAcademicStore, type AcademicYear, type Branch, type Semester } from "@/store/academicStore";
import { fetchHomeProfile, syncProfileToHome, type ProfileSyncFields } from "@/lib/profileSync";
import {
  WORKSPACE_SCOPE_VERSION,
  migrateWorkspacePrefs,
  parseBranch,
  parseSemester,
} from "@/lib/workspace";

export type NavUser = {
  uid: string;
  email: string | undefined;
  displayName: string | undefined;
  photoURL: string | undefined;
};

type Snapshot = {
  user: NavUser | null;
  authResolved: boolean;
};

let snapshot: Snapshot = { user: null, authResolved: false };
const listeners = new Set<(next: Snapshot) => void>();
let subscriberCount = 0;
let unsubscribeFirebase: (() => void) | null = null;
let lastSyncedUid: string | null = null;

function publish(next: Snapshot) {
  snapshot = next;
  listeners.forEach((fn) => fn(next));
}

/**
 * Token refreshes must not hand out a new `user` object: effects keyed on it
 * would refetch everything on each refresh.
 */
export function sameNavUser(a: NavUser | null, b: NavUser): boolean {
  return (
    a !== null &&
    a.uid === b.uid &&
    a.email === b.email &&
    a.displayName === b.displayName &&
    a.photoURL === b.photoURL
  );
}

async function syncUserPrefsOnce(
  uid: string,
  firebaseUser: {
    email: string | null;
    displayName: string | null;
    photoURL: string | null;
    providerData: Array<{ providerId?: string }>;
  },
  applyWorkspace: (
    year: AcademicYear,
    branch: Branch,
    semester: Semester,
  ) => void,
) {
  if (lastSyncedUid === uid) return;
  lastSyncedUid = uid;

  try {
    const prefs = await fetchHomeProfile();
    if (!prefs) return;

    const isGoogle = firebaseUser.providerData.some((p) => p.providerId === "google.com");
    const isGithub = firebaseUser.providerData.some((p) => p.providerId === "github.com");
    const provider = isGoogle
      ? "Google Account"
      : isGithub
        ? "GitHub Account"
        : "Email Account";

    const updateData: Record<string, unknown> = {
      email: firebaseUser.email || "",
      photoURL: firebaseUser.photoURL || "",
      displayName:
        firebaseUser.displayName ||
        firebaseUser.email?.split("@")[0] ||
        "Student",
      provider,
    };

    const lastActiveMs = prefs.lastActive ? new Date(prefs.lastActive).getTime() : 0;
    const DAY_MS = 24 * 60 * 60 * 1000;
    if (!Number.isFinite(lastActiveMs) || Date.now() - lastActiveMs >= DAY_MS) {
      updateData.lastActive = new Date().toISOString();
    }

    if (prefs.exists) {
      const prefBranch = parseBranch(prefs.branch ?? null);
      const prefSemester = parseSemester(prefs.semester ?? null);
      const migrated = migrateWorkspacePrefs({
        academicYear: prefs.academicYear ?? undefined,
        branch: prefBranch,
        semester: prefSemester,
        scopeVersion:
          typeof prefs.workspaceScopeVersion === "number"
            ? prefs.workspaceScopeVersion
            : null,
      });

      if (prefBranch && prefSemester) {
        applyWorkspace(migrated.academicYear, migrated.branch, migrated.semester);
      }

      if (migrated.migrated) {
        updateData.academic_year = migrated.academicYear;
        updateData.workspace_scope_version = WORKSPACE_SCOPE_VERSION;
      } else if (
        typeof prefs.workspaceScopeVersion !== "number" ||
        prefs.workspaceScopeVersion < WORKSPACE_SCOPE_VERSION
      ) {
        updateData.workspace_scope_version = WORKSPACE_SCOPE_VERSION;
      }

      const unchanged =
        prefs.email === updateData.email &&
        prefs.photoURL === updateData.photoURL &&
        prefs.displayName === updateData.displayName &&
        prefs.provider === updateData.provider &&
        !("lastActive" in updateData) &&
        !("academic_year" in updateData) &&
        !("workspace_scope_version" in updateData);
      if (unchanged) return;
    } else {
      updateData.lastActive = new Date().toISOString();
    }

    const sync: ProfileSyncFields = {
      displayName: String(updateData.displayName),
      email: String(updateData.email),
      photoURL: String(updateData.photoURL),
      provider: String(updateData.provider),
    };
    if (typeof updateData.lastActive === "string") sync.lastActive = updateData.lastActive;
    if (typeof updateData.academic_year === "string") sync.academic_year = updateData.academic_year;
    if (typeof updateData.workspace_scope_version === "number") {
      sync.workspace_scope_version = updateData.workspace_scope_version;
    }
    await syncProfileToHome(sync);
  } catch (err) {
    console.error("Error syncing user preferences:", err);
  }
}

export function useNavUserSession({
  setAcademicYear,
  setBranch,
  setSemester,
  onWorkspaceFromPrefs,
  onUserChange,
}: {
  setAcademicYear?: (y: AcademicYear) => void;
  setBranch?: (b: Branch) => void;
  setSemester?: (s: Semester) => void;
  onWorkspaceFromPrefs?: (
    year: AcademicYear,
    branch: Branch,
    semester: Semester,
  ) => void;
  onUserChange?: (user: NavUser | null) => void;
} = {}): Snapshot {
  const [state, setState] = useState<Snapshot>(snapshot);
  const callbacksRef = useRef({
    setAcademicYear,
    setBranch,
    setSemester,
    onWorkspaceFromPrefs,
    onUserChange,
  });

  useEffect(() => {
    callbacksRef.current = {
      setAcademicYear,
      setBranch,
      setSemester,
      onWorkspaceFromPrefs,
      onUserChange,
    };
  }, [setAcademicYear, setBranch, setSemester, onWorkspaceFromPrefs, onUserChange]);

  useEffect(() => {
    let active = true;
    const listener = (next: Snapshot) => {
      if (!active) return;
      setState(next);
      callbacksRef.current.onUserChange?.(next.user);
    };

    listeners.add(listener);
    if (snapshot.authResolved) listener(snapshot);

    subscriberCount += 1;
    if (subscriberCount === 1 && !unsubscribeFirebase) {
      let stopped = false;
      unsubscribeFirebase = () => {
        stopped = true;
      };

      void (async () => {
        const [{ auth }, { onIdTokenChanged }] = await Promise.all([
          import("@/lib/firebase/auth"),
          import("firebase/auth"),
        ]);
        if (stopped || subscriberCount <= 0) return;

        void auth.authStateReady().then(() => {
          if (stopped || snapshot.authResolved) return;
          publish({ user: snapshot.user, authResolved: true });
        });

        const unsub = onIdTokenChanged(auth, async (firebaseUser) => {
          if (stopped) return;
          if (firebaseUser) {
            const nextUser: NavUser = {
              uid: firebaseUser.uid,
              email: firebaseUser.email || undefined,
              displayName: firebaseUser.displayName || undefined,
              photoURL: firebaseUser.photoURL || undefined,
            };
            if (!snapshot.authResolved || !sameNavUser(snapshot.user, nextUser)) {
              publish({ user: nextUser, authResolved: true });
            }

            void syncUserPrefsOnce(firebaseUser.uid, firebaseUser, (y, b, s) => {
              const cb = callbacksRef.current;
              if (cb.onWorkspaceFromPrefs) {
                cb.onWorkspaceFromPrefs(y, b, s);
              } else if (cb.setAcademicYear && cb.setBranch && cb.setSemester) {
                cb.setAcademicYear(y);
                cb.setBranch(b);
                cb.setSemester(s);
              } else {
                useAcademicStore.getState().setWorkspace(y, b, s);
              }
            });

            try {
              const token = await firebaseUser.getIdToken();
              document.cookie = `__session=${token}; path=/; max-age=3600; SameSite=Lax; Secure`;
            } catch (e) {
              console.error("Error getting Firebase ID token:", e);
            }
          } else {
            lastSyncedUid = null;
            publish({ user: null, authResolved: true });
            document.cookie =
              "__session=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax";
          }
        });

        unsubscribeFirebase = () => {
          stopped = true;
          unsub();
        };
      })();
    }

    return () => {
      active = false;
      listeners.delete(listener);
      subscriberCount = Math.max(0, subscriberCount - 1);
      if (subscriberCount === 0 && unsubscribeFirebase) {
        unsubscribeFirebase();
        unsubscribeFirebase = null;
      }
    };
  }, []);

  return state;
}
