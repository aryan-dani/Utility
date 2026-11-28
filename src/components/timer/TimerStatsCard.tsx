"use client";

import { memo } from "react";
import { Card } from "@/components/ui/Card";
import { SectionHeader } from "@/components/ui/LayoutPrimitives";

interface TimerStatsCardProps {
  sessions: number;
  todayMinutes: number;
}

export const TimerStatsCard = memo(function TimerStatsCard({
  sessions,
  todayMinutes,
}: TimerStatsCardProps) {
  return (
    <Card>
      <SectionHeader title="Session statistics" />
      <div className="grid grid-cols-2 gap-3 mt-4">
        <div className="bg-surface/50 border border-border rounded-lg p-3 text-center">
          <span className="text-2xs font-semibold uppercase tracking-widest text-muted">
            Completed
          </span>
          <p className="text-2xl font-semibold text-foreground mt-1 tabular-nums">{sessions}</p>
        </div>
        <div className="bg-surface/50 border border-border rounded-lg p-3 text-center">
          <span className="text-2xs font-semibold uppercase tracking-widest text-muted">
            Today&apos;s focus
          </span>
          <p className="text-2xl font-semibold text-foreground mt-1 tabular-nums">
            {todayMinutes}m
          </p>
        </div>
      </div>
    </Card>
  );
});
