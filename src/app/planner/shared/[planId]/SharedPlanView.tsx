"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ArrowLeft, Check, MoreHorizontal, User } from "lucide-react";
import { PageShell } from "@/components/ui/LayoutPrimitives";
import {
  DAY_LABELS,
  getCalendarDays,
  MONTH_NAMES,
  todayISO,
} from "@/lib/planner/calendar";
import type { PlanData } from "@/lib/planner/types";

interface SharedPlan {
  id: string;
  title: string;
  owner_email: string;
  month: number;
  year: number;
  data: PlanData;
  is_public: boolean;
}

export default function SharedPlanView({ plan }: { plan: SharedPlan }) {
  const planData = useMemo(() => (plan.data || {}) as PlanData, [plan.data]);
  const calendarDays = useMemo(
    () => getCalendarDays(plan.month, plan.year),
    [plan.month, plan.year],
  );
  const today = todayISO();

  const { totalTasks, doneTasks, progressRatio } = useMemo(() => {
    let total = 0;
    let done = 0;
    for (const tasks of Object.values(planData)) {
      if (!tasks) continue;
      total += tasks.length;
      for (const t of tasks) {
        if (t.done) done += 1;
      }
    }
    return {
      totalTasks: total,
      doneTasks: done,
      progressRatio: total > 0 ? done / total : 0,
    };
  }, [planData]);

  const orderedMobileDays = useMemo(() => {
    const monthDays = calendarDays.filter((d) => d.isCurrentMonth);
    const todayIdx = monthDays.findIndex((d) => d.date === today);
    const ordered =
      todayIdx >= 0
        ? [...monthDays.slice(todayIdx), ...monthDays.slice(0, todayIdx)]
        : monthDays;
    return ordered.map((d) => {
      const dateObj = new Date(`${d.date}T00:00:00`);
      return {
        ...d,
        dayShort: dateObj.toLocaleDateString("en-US", { weekday: "short" }),
        dayLong: dateObj.toLocaleDateString("en-US", { weekday: "long" }),
      };
    });
  }, [calendarDays, today]);

  return (
    <PageShell className="min-w-0">
      <div className="flex flex-col gap-4 mb-6 pb-5 border-b border-border">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div>
            <Link
              href="/planner"
              className="inline-flex items-center gap-1.5 text-[11px] text-muted hover:text-foreground mb-2 transition-colors"
            >
              <ArrowLeft className="w-3 h-3" /> Back to my planner
            </Link>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">{plan.title}</h1>
            <div className="flex items-center gap-2 mt-1">
              <div className="flex items-center gap-1.5 text-xs text-muted">
                <User className="w-3.5 h-3.5" />
                <span>Shared by {plan.owner_email?.split("@")[0] || "Anonymous"}</span>
              </div>
              <span className="text-xs text-muted">·</span>
              <span className="text-xs text-muted">
                {MONTH_NAMES[plan.month - 1]} {plan.year}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="px-3 py-1.5 rounded-lg bg-foreground/5 border border-foreground/15 text-[11px] font-bold text-foreground uppercase">
              Read-only
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex-1 h-3 bg-surface overflow-hidden border border-border rounded-full p-0.5">
            <div
              className="h-full w-full bg-foreground origin-left transition-transform duration-500 rounded-full"
              style={{ transform: `scaleX(${progressRatio})` }}
            />
          </div>
          <span className="text-xs font-semibold text-muted whitespace-nowrap tabular-nums">
            {doneTasks}/{totalTasks} tasks
          </span>
        </div>
      </div>

      {/* Calendar Grid */}
      <div className="hidden md:grid grid-cols-7 gap-px bg-border rounded-xl overflow-hidden border border-border shadow-card">
        {DAY_LABELS.map((d) => (
          <div key={d} className="bg-surface py-2.5 text-center">
            <span className="text-[11px] font-bold text-muted uppercase tracking-wider">{d}</span>
          </div>
        ))}

        {calendarDays.map(({ date, dayNum, isCurrentMonth }) => {
          const tasks = planData[date] || [];
          const isToday = date === today;
          const done = tasks.filter((t) => t.done).length;

          return (
            <div
              key={date}
              className={`bg-background min-h-[100px] sm:min-h-[120px] p-1.5 sm:p-2 flex flex-col ${
                !isCurrentMonth ? "opacity-40" : ""
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <span
                  className={`text-xs font-bold leading-none w-6 h-6 rounded-lg flex items-center justify-center ${
                    isToday ? "bg-foreground text-background" : "text-foreground"
                  }`}
                >
                  {dayNum}
                </span>
                {tasks.length > 0 && (
                  <span className="text-[9px] font-bold text-muted tabular-nums">
                    {done}/{tasks.length}
                  </span>
                )}
              </div>

              <div className="flex flex-col gap-0.5 flex-1 overflow-hidden">
                {tasks.slice(0, 3).map((task) => (
                  <div key={task.id} className="flex items-center gap-1.5">
                    <div
                      className={`flex-shrink-0 w-3.5 h-3.5 rounded-sm border flex items-center justify-center ${
                        task.done
                          ? "bg-foreground border-foreground text-background"
                          : "border-border-strong"
                      }`}
                    >
                      {task.done && <Check className="w-2 h-2" />}
                    </div>
                    <span
                      className={`text-[11px] leading-tight truncate ${
                        task.done ? "line-through text-muted" : "text-foreground"
                      }`}
                    >
                      {task.text}
                    </span>
                  </div>
                ))}
                {tasks.length > 3 && (
                  <span className="text-[10px] text-muted font-medium flex items-center gap-0.5 mt-0.5">
                    <MoreHorizontal className="w-3 h-3" /> +{tasks.length - 3} more
                  </span>
                )}
              </div>

              {tasks.length > 0 && (
                <div className="mt-auto pt-1">
                  <div className="h-1.5 bg-surface border border-border overflow-hidden rounded-full p-0.5">
                    <div
                      className="h-full w-full bg-foreground origin-left transition-transform duration-300 rounded-full"
                      style={{ transform: `scaleX(${done / tasks.length})` }}
                    />
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="md:hidden space-y-3">
        {orderedMobileDays.map(({ date, dayNum, dayShort, dayLong }) => {
          const tasks = planData[date] || [];
          const isToday = date === today;
          const done = tasks.filter((t) => t.done).length;
          return (
            <div
              key={date}
              className="bg-card border border-border rounded-xl p-3 content-visibility-auto"
            >
              <div className="flex items-center gap-3 mb-2">
                <div
                  className={`w-11 h-11 rounded-lg flex flex-col items-center justify-center shrink-0 ${
                    isToday
                      ? "bg-foreground text-background"
                      : "bg-surface border border-border text-foreground"
                  }`}
                >
                  <span className="text-[10px] font-bold uppercase leading-none opacity-85">
                    {dayShort}
                  </span>
                  <span className="text-base font-black leading-none">{dayNum}</span>
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-foreground">
                    {isToday ? "Today" : dayLong}
                  </p>
                  <p className="text-xs text-muted tabular-nums">
                    {tasks.length === 0 ? "No tasks" : `${done}/${tasks.length} done`}
                  </p>
                </div>
              </div>
              {tasks.length > 0 && (
                <div className="space-y-1.5">
                  {tasks.map((task) => (
                    <div key={task.id} className="flex items-center gap-2 text-sm">
                      <span
                        className={`w-4 h-4 rounded border shrink-0 ${
                          task.done
                            ? "bg-foreground border-foreground"
                            : "border-border-strong"
                        }`}
                      />
                      <span
                        className={`truncate ${
                          task.done ? "line-through text-muted" : "text-foreground"
                        }`}
                      >
                        {task.text || "Untitled"}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </PageShell>
  );
}
