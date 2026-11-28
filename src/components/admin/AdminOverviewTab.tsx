"use client";

import Image from "next/image";
import {
  Activity,
  BarChart3,
  Eye,
  Files,
  Flame,
  Loader2,
  PieChart,
  ShieldCheck,
  Users,
} from "lucide-react";
import { Card } from "@/components/ui";
import {
  ActivityFunnel,
  DonutChart,
  formatCompact,
  KpiTile,
  RankBars,
  ShareBars,
} from "@/components/admin/AdminCharts";
import type {
  ActiveUser,
  BranchCount,
  OverviewStats,
  ProviderCount,
  SemesterCount,
  TopResource,
} from "@/lib/admin/types";

interface AdminOverviewTabProps {
  homeHealth: string;
  loadingStats: boolean;
  overview: OverviewStats | null;
  byBranch: BranchCount[];
  bySemester: SemesterCount[];
  byProvider: ProviderCount[];
  topResources: TopResource[];
  mostActiveUsers: ActiveUser[];
}

export function AdminOverviewTab({
  homeHealth,
  loadingStats,
  overview,
  byBranch,
  bySemester,
  byProvider,
  topResources,
  mostActiveUsers,
}: AdminOverviewTabProps) {
  return (
    <div className="flex flex-col gap-5 sm:gap-6 animate-fade-in">
      {homeHealth ? <p className="text-sm text-muted">{homeHealth}</p> : null}
      {loadingStats && !overview ? (
        <div className="py-16 flex items-center justify-center">
          <Loader2 className="w-5 h-5 animate-spin text-muted" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
            <KpiTile
              label="Signed-in users"
              value={formatCompact(overview?.userCount ?? 0)}
              hint={
                overview?.activeRate7d != null
                  ? `${overview.activeRate7d}% active in last 7 days`
                  : undefined
              }
              icon={<Users className="w-3.5 h-3.5 text-foreground" />}
            />
            <KpiTile
              label="Engagement"
              value={`${overview?.engagementRate ?? 0}%`}
              hint={`${formatCompact(overview?.usersWithOpens ?? 0)} users have opened at least one file`}
              icon={<Flame className="w-3.5 h-3.5 text-foreground" />}
            />
            <KpiTile
              label="Resource opens"
              value={formatCompact(overview?.totalOpens ?? 0)}
              hint={`Avg ${overview?.avgOpensPerEngaged ?? 0} opens per engaged user`}
              icon={<Eye className="w-3.5 h-3.5 text-foreground" />}
            />
            <KpiTile
              label="Catalog reach"
              value={formatCompact(overview?.filesWithOpens ?? 0)}
              hint="Files with at least one signed-in open"
              icon={<Files className="w-3.5 h-3.5 text-foreground" />}
            />
          </div>

          <Card className="rounded-2xl" padding="md">
            <div className="flex items-center gap-2 mb-4">
              <Activity className="w-4 h-4 text-foreground" />
              <h3 className="text-sm font-bold text-foreground">Activity pulse</h3>
            </div>
            <ActivityFunnel
              segments={[
                {
                  label: "Active 7d",
                  value: overview?.activeLast7d ?? 0,
                  hint: "Signed in or opened a file",
                },
                {
                  label: "Active 30d",
                  value: overview?.activeLast30d ?? 0,
                  hint: "Still in the product monthly",
                },
                {
                  label: "Engaged",
                  value: overview?.usersWithOpens ?? 0,
                  hint: "Ever opened a vault file",
                },
                {
                  label: "Never opened",
                  value: overview?.neverOpened ?? 0,
                  hint: "Accounts with zero opens",
                },
              ]}
            />
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
            <Card className="rounded-2xl overflow-hidden" padding="none">
              <div className="px-5 py-4 border-b border-border bg-surface/40 flex items-center gap-2">
                <PieChart className="w-4 h-4 text-foreground" />
                <h3 className="text-sm font-bold text-foreground">
                  Users by branch
                </h3>
              </div>
              <div className="p-5">
                {byBranch.length === 0 ? (
                  <p className="text-sm text-muted text-center py-8">
                    No branch data yet.
                  </p>
                ) : (
                  <DonutChart
                    items={byBranch.map((r) => ({
                      key: r.branch,
                      label: r.branch,
                      value: r.count,
                    }))}
                    centerLabel="Users"
                    centerValue={formatCompact(overview?.userCount ?? 0)}
                  />
                )}
              </div>
            </Card>

            <Card className="rounded-2xl overflow-hidden" padding="none">
              <div className="px-5 py-4 border-b border-border bg-surface/40 flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-foreground" />
                <h3 className="text-sm font-bold text-foreground">
                  Users by semester
                </h3>
              </div>
              <div className="p-5">
                {bySemester.length === 0 ? (
                  <p className="text-sm text-muted text-center py-8">
                    No semester data yet.
                  </p>
                ) : (
                  <ShareBars
                    items={bySemester.map((r) => ({
                      key: r.semester,
                      label: r.semester,
                      value: r.count,
                    }))}
                  />
                )}
              </div>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5">
            <Card className="rounded-2xl overflow-hidden" padding="none">
              <div className="px-5 py-4 border-b border-border bg-surface/40 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <BarChart3 className="w-4 h-4 text-foreground shrink-0" />
                  <h3 className="text-sm font-bold text-foreground truncate">
                    Top resources
                  </h3>
                </div>
                <span className="text-2xs text-muted shrink-0">
                  by signed-in opens
                </span>
              </div>
              <RankBars
                empty="No signed-in viewer opens yet. Opens are counted when a signed-in user opens a file in the vault."
                items={topResources.map((r) => ({
                  key: r.id,
                  label: r.title,
                  meta: [
                    r.subject || "Uncategorized",
                    r.uniqueOpeners > 0 ? `${r.uniqueOpeners} openers` : null,
                  ]
                    .filter(Boolean)
                    .join(" · "),
                  value: r.opens,
                }))}
              />
            </Card>

            <Card className="rounded-2xl overflow-hidden" padding="none">
              <div className="px-5 py-4 border-b border-border bg-surface/40 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Flame className="w-4 h-4 text-foreground shrink-0" />
                  <h3 className="text-sm font-bold text-foreground truncate">
                    Most active users
                  </h3>
                </div>
                <span className="text-2xs text-muted shrink-0">lifetime opens</span>
              </div>
              <RankBars
                empty="Usage will appear here after signed-in students open resources in the app."
                items={mostActiveUsers
                  .filter((u) => u.resourceOpenCount > 0)
                  .map((u) => ({
                    key: u.uid,
                    label:
                      u.displayName || u.email?.split("@")[0] || "Student",
                    meta: u.lastOpenedTitle || u.email || "No file yet",
                    value: u.resourceOpenCount,
                    leading: (
                      <div className="w-8 h-8 rounded-lg bg-foreground text-background flex items-center justify-center text-xs font-black overflow-hidden border border-border/60 shrink-0">
                        {u.photoURL ? (
                          <Image
                            src={u.photoURL}
                            alt=""
                            width={32}
                            height={32}
                            className="w-full h-full object-cover"
                            referrerPolicy="no-referrer"
                            unoptimized
                          />
                        ) : (
                          u.displayName?.[0] ?? u.email?.[0] ?? "?"
                        )}
                      </div>
                    ),
                  }))}
              />
            </Card>
          </div>

          {byProvider.length > 1 && (
            <Card className="rounded-2xl overflow-hidden" padding="none">
              <div className="px-5 py-4 border-b border-border bg-surface/40 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-foreground" />
                <h3 className="text-sm font-bold text-foreground">
                  Sign-in providers
                </h3>
              </div>
              <div className="p-5">
                <ShareBars
                  items={byProvider.map((r) => ({
                    key: r.provider,
                    label: r.provider,
                    value: r.count,
                  }))}
                />
              </div>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
