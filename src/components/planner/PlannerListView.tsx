"use client";

import { memo, useMemo } from "react";
import { AnimatePresence } from "framer-motion";
import { CalendarDays, Plus } from "lucide-react";
import { TaskItem, type TaskActionHandlers } from "@/components/planner/TaskItem";
import { Button, Card, EmptyState } from "@/components/ui";
import { MONTH_NAMES, todayISO, type CalendarDayCell } from "@/lib/planner/calendar";
import type { PlanData } from "@/lib/planner/types";

interface PlannerListViewProps {
  calendarDays: CalendarDayCell[];
  planData: PlanData;
  month: number;
  year: number;
  today: string;
  actions: TaskActionHandlers;
  onAddBlankTaskAndOpen: (date: string) => void;
}

export const PlannerListView = memo(function PlannerListView({
  calendarDays,
  planData,
  month,
  year,
  today,
  actions,
  onAddBlankTaskAndOpen,
}: PlannerListViewProps) {
  const scheduledDays = useMemo(
    () =>
      calendarDays
        .filter((d) => d.isCurrentMonth && (planData[d.date] || []).length > 0)
        .map((day) => {
          const dateObj = new Date(`${day.date}T00:00:00`);
          return {
            date: day.date,
            tasks: planData[day.date] || [],
            dayName: dateObj.toLocaleDateString("en-US", { weekday: "long" }),
            dayNum: dateObj.getDate(),
            monthName: dateObj.toLocaleDateString("en-US", { month: "short" }),
          };
        }),
    [calendarDays, planData],
  );

  return (
    <div className="space-y-4 animate-fade-in">
      {scheduledDays.length === 0 ? (
        <EmptyState
          icon={<CalendarDays className="w-8 h-8" />}
          title="No tasks scheduled"
          description={`No tasks set for ${MONTH_NAMES[month - 1]}.`}
          action={
            <Button
              type="button"
              size="sm"
              onClick={() => onAddBlankTaskAndOpen(todayISO())}
            >
              <Plus className="w-3.5 h-3.5" />
              Create task for today
            </Button>
          }
        />
      ) : (
        <div className="flex flex-col gap-4">
          {scheduledDays.map(({ date, tasks, dayName, dayNum, monthName }) => {
            const isToday = date === today;

            return (
              <Card
                key={date}
                padding="md"
                className="flex flex-col md:flex-row gap-4 hover:border-border-strong transition-colors content-visibility-auto"
              >
                <div className="md:w-48 flex-shrink-0 flex items-center md:items-start gap-3 md:flex-col">
                  <div
                    className={`w-10 h-10 rounded-lg flex flex-col items-center justify-center ${
                      isToday
                        ? "bg-foreground text-background"
                        : "bg-surface border border-border text-foreground"
                    }`}
                  >
                    <span className="text-[9px] font-bold uppercase leading-none opacity-85">
                      {dayName.slice(0, 3)}
                    </span>
                    <span className="text-base font-black leading-none">{dayNum}</span>
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-foreground">{dayName}</h4>
                    <p className="text-[10px] text-muted">
                      {monthName} {dayNum}, {year}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onAddBlankTaskAndOpen(date)}
                    className="ml-auto md:ml-0 inline-flex items-center gap-1 text-[10px] font-bold text-muted hover:text-foreground transition-colors"
                  >
                    <Plus className="w-3 h-3" /> Add Task
                  </button>
                </div>

                <div className="flex-1 space-y-2">
                  <AnimatePresence>
                    {tasks.map((task) => (
                      <TaskItem key={task.id} date={date} task={task} actions={actions} />
                    ))}
                  </AnimatePresence>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
});
