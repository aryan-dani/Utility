"use client";

import { memo, useMemo } from "react";
import { Card } from "@/components/ui/Card";
import { SectionHeader } from "@/components/ui/LayoutPrimitives";
import { localDateKey } from "@/lib/activity";
import type { FocusLog } from "@/lib/timer/types";

interface WeeklyFocusChartCardProps {
  focusLogs: FocusLog[];
}

const DAYS_OF_WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

export const WeeklyFocusChartCard = memo(function WeeklyFocusChartCard({
  focusLogs,
}: WeeklyFocusChartCardProps) {
  const weeklyChartData = useMemo(() => {
    const minutesByDate = new Map<string, number>();
    for (const log of focusLogs) {
      minutesByDate.set(log.date, (minutesByDate.get(log.date) ?? 0) + log.minutes);
    }

    const data: Array<{ day: string; minutes: number; date: string }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dateString = localDateKey(d);
      data.push({
        day: DAYS_OF_WEEK[d.getDay()],
        minutes: minutesByDate.get(dateString) ?? 0,
        date: dateString,
      });
    }
    return data;
  }, [focusLogs]);

  const maxMinutes = useMemo(() => {
    const max = Math.max(...weeklyChartData.map((d) => d.minutes), 0);
    return max === 0 ? 60 : max;
  }, [weeklyChartData]);

  return (
    <Card>
      <SectionHeader title="Weekly study time" />
      <div className="flex justify-between items-end h-28 pt-4 px-1">
        {weeklyChartData.map((d) => {
          const ratio = Math.min(1, Math.max(0, d.minutes / maxMinutes));
          return (
            <div key={d.date} className="flex flex-col items-center flex-1 group relative">
              <div className="absolute -top-8 bg-foreground text-background text-xs font-bold rounded px-1.5 py-0.5 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity duration-150 pointer-events-none whitespace-nowrap shadow-md z-10 tabular-nums">
                {d.minutes}m
              </div>
              <div className="w-6 md:w-5 bg-surface/75 border border-border rounded-full overflow-hidden flex items-end h-20">
                <div
                  className="w-full h-full bg-foreground origin-bottom transition-transform duration-500 ease-out rounded-full"
                  style={{ transform: `scaleY(${ratio})` }}
                />
              </div>
              <span className="text-xs font-semibold text-muted mt-2">{d.day}</span>
            </div>
          );
        })}
      </div>
    </Card>
  );
});
