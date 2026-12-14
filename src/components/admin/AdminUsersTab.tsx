"use client";

import { useDeferredValue, useMemo } from "react";
import { Search, Users } from "lucide-react";
import { Card, EmptyState, Input, Segmented, Skeleton } from "@/components/ui";
import { AdminUserRow } from "@/components/admin/AdminUserRow";
import { isActiveWithin } from "@/lib/admin/format";
import {
  USER_ACTIVE_OPTIONS,
  type AdminUser,
  type UserActiveFilter,
  type UserUsageRow,
} from "@/lib/admin/types";

interface AdminUsersTabProps {
  usersList: AdminUser[];
  loadingUsers: boolean;
  userSearch: string;
  onUserSearchChange: (q: string) => void;
  userActiveFilter: UserActiveFilter;
  onUserActiveFilterChange: (f: UserActiveFilter) => void;
  expandedUid: string | null;
  userUsage: Record<string, UserUsageRow[]>;
  loadingUsageUid: string | null;
  removingUid: string | null;
  currentUid: string | null;
  onToggleExpand: (uid: string) => void;
  onRemoveUser: (uid: string, label: string) => void;
}

export function AdminUsersTab({
  usersList,
  loadingUsers,
  userSearch,
  onUserSearchChange,
  userActiveFilter,
  onUserActiveFilterChange,
  expandedUid,
  userUsage,
  loadingUsageUid,
  removingUid,
  currentUid,
  onToggleExpand,
  onRemoveUser,
}: AdminUsersTabProps) {
  const deferredSearch = useDeferredValue(userSearch);

  const filteredUsers = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return usersList.filter((usr) => {
      if (userActiveFilter === "7d" && !isActiveWithin(usr, 7)) return false;
      if (userActiveFilter === "30d" && !isActiveWithin(usr, 30)) return false;
      if (!q) return true;
      const hay = `${usr.displayName} ${usr.email} ${usr.uid}`.toLowerCase();
      return hay.includes(q);
    });
  }, [usersList, deferredSearch, userActiveFilter]);

  return (
    <div className="flex flex-col gap-4 animate-fade-in">
      <Card className="rounded-2xl" padding="md">
        <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
          <div className="relative flex-1 min-w-0">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted pointer-events-none" />
            <Input
              type="text"
              value={userSearch}
              onChange={(e) => onUserSearchChange(e.target.value)}
              placeholder="Search name or email…"
              className="pl-9"
              aria-label="Search users"
              autoComplete="off"
              spellCheck={false}
            />
          </div>
          <Segmented
            value={userActiveFilter}
            options={USER_ACTIVE_OPTIONS}
            onChange={onUserActiveFilterChange}
            aria-label="Filter by activity"
            size="sm"
          />
        </div>
      </Card>

      <Card className="rounded-2xl overflow-hidden" padding="none">
        <div className="px-5 py-4 border-b border-border bg-surface/40 flex items-center gap-2">
          <Users className="w-4 h-4 text-foreground" />
          <h3 className="text-sm font-bold text-foreground">Registered users</h3>
          <span className="ml-auto text-2xs text-muted font-medium">
            {filteredUsers.length}
            {filteredUsers.length !== usersList.length
              ? ` of ${usersList.length}`
              : ""}{" "}
            · expand for files · remove deletes Firestore only
          </span>
        </div>

        {loadingUsers ? (
          <div className="p-5 space-y-2.5" aria-busy="true" aria-label="Loading users">
            <Skeleton className="h-12 w-full rounded-xl" />
            <Skeleton className="h-12 w-full rounded-xl" />
            <Skeleton className="h-12 w-full rounded-xl" />
          </div>
        ) : filteredUsers.length === 0 ? (
          <EmptyState
            className="border-0 rounded-none py-12"
            title="No users found"
            description={
              usersList.length === 0
                ? "No registered users found in the database."
                : "No users match this search or activity filter."
            }
          />
        ) : (
          <div role="region" aria-label="Registered users" tabIndex={0} className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-surface/40 border-b border-border text-muted font-bold uppercase tracking-wider select-none">
                  <th className="p-4 font-semibold w-8" />
                  <th className="p-4 font-semibold">User</th>
                  <th className="p-4 font-semibold">Email</th>
                  <th className="p-4 font-semibold">Opens</th>
                  <th className="p-4 font-semibold">Last file</th>
                  <th className="p-4 font-semibold">Last active</th>
                  <th className="p-4 font-semibold w-12" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border bg-card">
                {filteredUsers.map((usr) => {
                  const uid = usr.uid || usr.id;
                  return (
                    <AdminUserRow
                      key={usr.id}
                      usr={usr}
                      uid={uid}
                      searchQuery={deferredSearch}
                      expanded={expandedUid === uid}
                      usageRows={userUsage[uid]}
                      loadingUsage={loadingUsageUid === uid}
                      removing={removingUid === uid}
                      canRemove={uid !== currentUid}
                      onToggle={onToggleExpand}
                      onRemove={onRemoveUser}
                    />
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
