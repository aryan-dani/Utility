"use client";

import { memo, useMemo } from "react";
import { AnimatePresence } from "framer-motion";
import { CalendarDays, Plus } from "lucide-react";
import { TaskItem, type TaskActionHandlers } from "@/components/planner/TaskItem";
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
        <div className="flex flex-col items-center justify-center py-16 bg-card border border-border rounded-xl">
          <CalendarDays className="w-12 h-12 text-muted/30 mb-3" />
          <h3 className="text-sm font-bold text-foreground">No tasks scheduled</h3>
          <p className="text-xs text-muted mt-1 mb-4">
            No tasks set for the month of {MONTH_NAMES[month - 1]}.
          </p>
          <button
            type="button"
            onClick={() => onAddBlankTaskAndOpen(todayISO())}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-foreground text-background rounded-lg text-xs font-bold hover:opacity-90 transition-opacity"
          >
            <Plus className="w-3.5 h-3.5" /> Create Task for Today
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {scheduledDays.map(({ date, tasks, dayName, dayNum, monthName }) => {
            const isToday = date === today;

            return (
              <div
                key={date}
                className="flex flex-col md:flex-row gap-4 bg-card border border-border rounded-xl p-4 shadow-sm hover:border-foreground/10 transition-colors content-visibility-auto"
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
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
});
