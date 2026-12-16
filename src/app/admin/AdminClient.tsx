"use client";

import dynamic from "next/dynamic";
import { useState, useEffect, useCallback } from "react";
import { ShieldCheck, Loader2, CheckCircle2, ShieldAlert } from "lucide-react";
import AppLink from "@/components/ui/AppLink";
import type { Branch, Semester } from "@/lib/academic/scope";
import { PageHeader, Card, Segmented, Button, Modal, PageShell } from "@/components/ui";
import { useAdminStatus } from "@/lib/adminStatus";
import { useNavUserSession } from "@/lib/firebase/useNavUserSession";
import { authFetch } from "@/lib/authFetch";
import { utilityFetch } from "@/lib/utilityServer";
import { notify } from "@/lib/toast";
import { getErrorMessage } from "@/lib/admin/format";
import {
  TAB_OPTIONS,
  type ActiveUser,
  type AdminResource,
  type AdminSubject,
  type AdminTab,
  type AdminUser,
  type BranchCount,
  type OverviewStats,
  type ProviderCount,
  type SemesterCount,
  type TopResource,
  type UserActiveFilter,
  type UserUsageRow,
} from "@/lib/admin/types";

function TabLoading() {
  return (
    <div className="py-16 flex items-center justify-center">
      <Loader2 className="w-5 h-5 animate-spin text-muted" />
    </div>
  );
}

const AdminOverviewTab = dynamic(
  () =>
    import("@/components/admin/AdminOverviewTab").then((m) => m.AdminOverviewTab),
  { loading: TabLoading },
);
const AdminUsersTab = dynamic(
  () => import("@/components/admin/AdminUsersTab").then((m) => m.AdminUsersTab),
  { loading: TabLoading },
);
const AdminFilesTab = dynamic(
  () => import("@/components/admin/AdminFilesTab").then((m) => m.AdminFilesTab),
  { loading: TabLoading },
);
const AdminDriveTab = dynamic(
  () => import("@/components/admin/AdminDriveTab").then((m) => m.AdminDriveTab),
  { loading: TabLoading },
);

type ConfirmAction =
  | { kind: "delete-resource"; id: string }
  | { kind: "remove-user"; uid: string; label: string }
  | null;

export default function AdminClient({
  driveFolderUrl,
}: {
  driveFolderUrl?: string | null;
}) {
  const { user } = useNavUserSession();
  const currentUid = user?.uid ?? null;
  const { isAdmin, loading: loadingAuth, email: userEmail } = useAdminStatus();

  const [tab, setTab] = useState<AdminTab>("overview");
  const [homeHealth, setHomeHealth] = useState<string>("");
  const [usersList, setUsersList] = useState<AdminUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [branch, setBranch] = useState<Branch>("AIDS");
  const [semester, setSemester] = useState<Semester>(5);
  const [subjects, setSubjects] = useState<AdminSubject[]>([]);

  const [resources, setResources] = useState<AdminResource[]>([]);
  const [loadingResources, setLoadingResources] = useState(false);

  const [message, setMessage] = useState("");
  const [syncingDrive, setSyncingDrive] = useState(false);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);

  const [overview, setOverview] = useState<OverviewStats | null>(null);
  const [byBranch, setByBranch] = useState<BranchCount[]>([]);
  const [bySemester, setBySemester] = useState<SemesterCount[]>([]);
  const [byProvider, setByProvider] = useState<ProviderCount[]>([]);
  const [topResources, setTopResources] = useState<TopResource[]>([]);
  const [mostActiveUsers, setMostActiveUsers] = useState<ActiveUser[]>([]);
  const [loadingStats, setLoadingStats] = useState(false);

  const [expandedUid, setExpandedUid] = useState<string | null>(null);
  const [userUsage, setUserUsage] = useState<Record<string, UserUsageRow[]>>({});
  const [loadingUsageUid, setLoadingUsageUid] = useState<string | null>(null);
  const [userSearch, setUserSearch] = useState("");
  const [userActiveFilter, setUserActiveFilter] = useState<UserActiveFilter>("all");
  const [removingUid, setRemovingUid] = useState<string | null>(null);

  const fetchHomeHealth = useCallback(async () => {
    const res = await utilityFetch("/v1/admin/status");
    if (!res?.ok) {
      setHomeHealth("Home server offline");
      return;
    }
    const data = (await res.json()) as {
      lastSyncAt?: string | null;
      ragChunkCount?: string | null;
      diskFreeRatio?: number | null;
      lastBackupAt?: string | null;
      lastRestoreAt?: string | null;
    };
    const statusText = `Last sync ${data.lastSyncAt ?? "never"} · chunks ${data.ragChunkCount ?? "-"} · backup ${data.lastBackupAt ?? "unverified"} · restore ${data.lastRestoreAt ?? "unverified"} · disk free ${data.diskFreeRatio ?? "-"}`;
    setHomeHealth(statusText);
  }, []);

  useEffect(() => {
    if (!isAdmin || tab !== "overview") return;
    let cancelled = false;
    void utilityFetch("/v1/admin/status").then(async (res) => {
      if (cancelled) return;
      if (!res?.ok) {
        setHomeHealth("Home server offline");
        return;
      }
      const data = (await res.json()) as {
        lastSyncAt?: string | null;
        ragChunkCount?: string | null;
        diskFreeRatio?: number | null;
        lastBackupAt?: string | null;
        lastRestoreAt?: string | null;
      };
      if (cancelled) return;
      setHomeHealth(
        `Last sync ${data.lastSyncAt ?? "never"} · chunks ${data.ragChunkCount ?? "-"} · backup ${data.lastBackupAt ?? "unverified"} · restore ${data.lastRestoreAt ?? "unverified"} · disk free ${data.diskFreeRatio ?? "-"}`,
      );
    });
    return () => {
      cancelled = true;
    };
  }, [isAdmin, tab]);

  const fetchUsers = useCallback(async () => {
    await Promise.resolve();
    setLoadingUsers(true);
    try {
      const res = await authFetch("/api/admin/users");
      if (!res.ok) throw new Error(await res.text());
      const data = await res.json();
      setUsersList(data.users || []);
    } catch (err) {
      console.error("Error fetching users:", err);
    } finally {
      setLoadingUsers(false);
    }
  }, []);

  const fetchStats = useCallback(async () => {
    await Promise.resolve();
    setLoadingStats(true);
    try {
      const res = await authFetch("/api/admin/stats");
      if (!res.ok) throw new Error(await res.text());
      const data = await res.json();
      setOverview(data.overview || null);
      setByBranch(data.byBranch || []);
      setBySemester(data.bySemester || []);
      setByProvider(data.byProvider || []);
      setTopResources(data.topResources || []);
      setMostActiveUsers(data.mostActiveUsers || []);
    } catch (err) {
      console.error("Error fetching admin stats:", err);
    } finally {
      setLoadingStats(false);
    }
  }, []);

  useEffect(() => {
    if (!isAdmin || tab !== "overview") return;
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) void fetchStats();
    });
    return () => {
      cancelled = true;
    };
  }, [isAdmin, tab, fetchStats]);

  const fetchUserUsage = useCallback(async (uid: string) => {
    setLoadingUsageUid(uid);
    try {
      const res = await authFetch(
        `/api/admin/users/${encodeURIComponent(uid)}/usage`,
      );
      if (!res.ok) throw new Error(await res.text());
      const data = await res.json();
      setUserUsage((prev) => ({ ...prev, [uid]: data.resources || [] }));
    } catch (err) {
      console.error("Error fetching user usage:", err);
      setUserUsage((prev) => ({ ...prev, [uid]: [] }));
    } finally {
      setLoadingUsageUid(null);
    }
  }, []);

  const performRemoveUser = useCallback(
    async (uid: string, label: string) => {
      setRemovingUid(uid);
      setMessage("");
      try {
        const res = await authFetch(
          `/api/admin/users?uid=${encodeURIComponent(uid)}`,
          { method: "DELETE" },
        );
        if (!res.ok) {
          const text = await res.text();
          let err = text;
          try {
            err = JSON.parse(text).error || text;
          } catch {
            /* keep text */
          }
          throw new Error(err);
        }
        setUsersList((prev) => prev.filter((u) => (u.uid || u.id) !== uid));
        setUserUsage((prev) => {
          const next = { ...prev };
          delete next[uid];
          return next;
        });
        if (expandedUid === uid) setExpandedUid(null);
        setMessage(`✓ Removed profile for ${label}.`);
        void fetchStats();
      } catch (err) {
        setMessage(`Error removing user: ${getErrorMessage(err)}`);
      } finally {
        setRemovingUid(null);
      }
    },
    [expandedUid, fetchStats],
  );

  const handleRequestRemoveUser = useCallback(
    (uid: string, label: string) => {
      if (uid === currentUid) {
        setMessage("You cannot remove your own admin profile.");
        return;
      }
      setConfirmAction({ kind: "remove-user", uid, label });
    },
    [currentUid],
  );

  const handleTabChange = (next: AdminTab) => {
    setTab(next);
    if (next === "users") void fetchUsers();
    if (next === "overview") void fetchStats();
  };

  const handleSyncDrive = async () => {
    setSyncingDrive(true);
    setMessage("");
    try {
      if (!currentUid) {
        throw new Error("You must be signed in to sync Drive.");
      }
      const response = await authFetch("/api/webhooks/storage-sync", {
        method: "POST",
      });
      const text = await response.text();
      let data;
      try {
        data = JSON.parse(text);
      } catch {
        throw new Error(
          `Server returned status ${response.status} (Not JSON). Response snippet: ${text.substring(0, 300)}`,
        );
      }
      if (response.ok && data.success) {
        setMessage(
          `✓ ${data.message || "Google Drive sync triggered. It will take a few minutes to process."}`,
        );
      } else {
        setMessage(`Error syncing: ${data.error || "Failed to trigger sync"}`);
      }
    } catch (err) {
      setMessage(`Error syncing: ${getErrorMessage(err)}`);
    } finally {
      setSyncingDrive(false);
    }
  };

  const fetchAdminData = useCallback(async () => {
    if (!isAdmin || tab !== "manage") return;
    await Promise.resolve();
    setLoadingResources(true);
    try {
      const res = await authFetch(
        `/api/admin/resources?branch=${branch}&semester=${semester}`,
      );
      if (!res.ok) {
        throw new Error(await res.text());
      }
      const data = await res.json();
      setSubjects(data.subjects || []);
      setResources(data.resources || []);
    } catch (err) {
      console.error("Error fetching admin data:", err);
    } finally {
      setLoadingResources(false);
    }
  }, [branch, semester, isAdmin, tab]);

  useEffect(() => {
    if (!isAdmin || tab !== "manage") return;
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) void fetchAdminData();
    });
    return () => {
      cancelled = true;
    };
  }, [isAdmin, tab, fetchAdminData]);

  const performDeleteResource = async (id: string) => {
    try {
      const res = await authFetch(`/api/admin/resources?id=${id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        throw new Error(await res.text());
      }
      setResources((prev) => prev.filter((r) => r.id !== id));
      setMessage("✓ File deleted successfully from local database.");
    } catch (error: unknown) {
      notify.error(`Error deleting: ${getErrorMessage(error)}`);
    }
  };

  const handleSaveEdit = async (
    id: string,
    title: string,
    subjectId: string,
  ): Promise<boolean> => {
    try {
      const res = await authFetch("/api/admin/resources", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, title, subject_id: subjectId }),
      });
      if (!res.ok) {
        throw new Error(await res.text());
      }
      setResources((prev) =>
        prev.map((r) =>
          r.id === id ? { ...r, title, subject_id: subjectId } : r,
        ),
      );
      setMessage("✓ Resource updated.");
      return true;
    } catch (error: unknown) {
      notify.error(`Error updating: ${getErrorMessage(error)}`);
      return false;
    }
  };

  const toggleUserExpand = useCallback(
    (uid: string) => {
      if (expandedUid === uid) {
        setExpandedUid(null);
        return;
      }
      setExpandedUid(uid);
      if (!userUsage[uid]) {
        void fetchUserUsage(uid);
      }
    },
    [expandedUid, fetchUserUsage, userUsage],
  );

  if (loadingAuth) {
    return (
      <div className="flex-1 flex items-center justify-center min-h-[60vh] w-full">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-6 h-6 animate-spin text-muted" />
          <p className="text-xs text-muted font-semibold">Verifying admin access...</p>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <PageShell className="flex flex-col items-center justify-center text-center">
        <Card className="max-w-md w-full rounded-2xl p-8 flex flex-col items-center" padding="none">
          <ShieldAlert className="w-12 h-12 text-destructive mb-4" />
          <PageHeader
            className="text-center sm:flex-col sm:items-center [&_p]:mx-auto mb-2"
            title="Access Denied"
            description="You do not have permissions to access the admin dashboard. Please sign in with an authorized administrator account."
          />
          <AppLink
            href="/"
            className="mt-6 px-4 py-2 bg-foreground text-background font-semibold text-xs rounded-xl hover:opacity-90 transition-opacity shadow-xs"
          >
            Return Home
          </AppLink>
        </Card>
      </PageShell>
    );
  }

  return (
    <>
      <Modal
        open={confirmAction !== null}
        onClose={() => setConfirmAction(null)}
        size="sm"
        title={
          confirmAction?.kind === "remove-user"
            ? `Remove ${confirmAction.label}?`
            : "Delete local resource?"
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-muted leading-relaxed">
            {confirmAction?.kind === "remove-user"
              ? "This deletes their Firestore profile and usage stats. Their Google/GitHub login still works and a fresh profile can return on next visit."
              : "Warning: If this file still exists in Google Drive, it will be recreated on the next sync. Make sure to delete it from Drive first. Continue with local db deletion?"}
          </p>
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setConfirmAction(null)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => {
                const action = confirmAction;
                setConfirmAction(null);
                if (!action) return;
                if (action.kind === "remove-user") {
                  void performRemoveUser(action.uid, action.label);
                } else {
                  void performDeleteResource(action.id);
                }
              }}
            >
              {confirmAction?.kind === "remove-user" ? "Remove" : "Delete"}
            </Button>
          </div>
        </div>
      </Modal>

      <PageShell className="flex flex-col gap-6">
        <PageHeader
          eyebrow="System"
          title="Admin"
          description={
            userEmail
              ? `Signed in as ${userEmail}. Track who uses the vault and manage Drive sync.`
              : "Platform operations and signed-in usage."
          }
          actions={
            <div className="flex items-center gap-2 text-xs text-muted">
              <ShieldCheck className="w-4 h-4 text-foreground" />
              <span className="font-semibold tracking-tight">Admin access</span>
            </div>
          }
        />

        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <Segmented
            value={tab}
            options={TAB_OPTIONS}
            onChange={handleTabChange}
            aria-label="Admin sections"
            className="w-full sm:w-auto"
          />
          {tab === "overview" && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                void fetchStats();
                void fetchHomeHealth();
              }}
              disabled={loadingStats}
              className="sm:ml-auto"
            >
              {loadingStats ? "Refreshing…" : "Refresh"}
            </Button>
          )}
          {tab === "users" && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void fetchUsers()}
              disabled={loadingUsers}
              className="sm:ml-auto"
            >
              {loadingUsers ? "Refreshing…" : "Refresh"}
            </Button>
          )}
        </div>

        {message && (
          <div className="p-4 rounded-2xl text-sm font-medium border bg-card border-border text-foreground flex items-start gap-3 shadow-card">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <p>{message}</p>
          </div>
        )}

        {tab === "overview" && (
          <AdminOverviewTab
            homeHealth={homeHealth}
            loadingStats={loadingStats}
            overview={overview}
            byBranch={byBranch}
            bySemester={bySemester}
            byProvider={byProvider}
            topResources={topResources}
            mostActiveUsers={mostActiveUsers}
          />
        )}

        {tab === "drive" && (
          <AdminDriveTab
            driveFolderUrl={driveFolderUrl}
            syncingDrive={syncingDrive}
            onSyncDrive={() => void handleSyncDrive()}
          />
        )}

        {tab === "manage" && (
          <AdminFilesTab
            branch={branch}
            semester={semester}
            onBranchChange={setBranch}
            onSemesterChange={setSemester}
            subjects={subjects}
            resources={resources}
            loadingResources={loadingResources}
            onSaveEdit={handleSaveEdit}
            onRequestDelete={(id) =>
              setConfirmAction({ kind: "delete-resource", id })
            }
          />
        )}

        {tab === "users" && (
          <AdminUsersTab
            usersList={usersList}
            loadingUsers={loadingUsers}
            userSearch={userSearch}
            onUserSearchChange={setUserSearch}
            userActiveFilter={userActiveFilter}
            onUserActiveFilterChange={setUserActiveFilter}
            expandedUid={expandedUid}
            userUsage={userUsage}
            loadingUsageUid={loadingUsageUid}
            removingUid={removingUid}
            currentUid={currentUid}
            onToggleExpand={toggleUserExpand}
            onRemoveUser={handleRequestRemoveUser}
          />
        )}
      </PageShell>
    </>
  );
}
