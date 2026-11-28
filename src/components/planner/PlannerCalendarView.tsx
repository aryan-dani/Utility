"use client";

import { memo, useMemo, useState } from "react";
import { MoreHorizontal, Plus } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { TaskItem, type TaskActionHandlers } from "@/components/planner/TaskItem";
import { DAY_LABELS, type CalendarDayCell } from "@/lib/planner/calendar";
import type { PlanData } from "@/lib/planner/types";
import { notify } from "@/lib/toast";

interface PlannerCalendarViewProps {
  calendarDays: CalendarDayCell[];
  planData: PlanData;
  today: string;
  actions: TaskActionHandlers;
  onSelectDate: (date: string) => void;
  onQuickAddTask: (date: string, text: string) => void;
  onAddBlankTaskAndOpen: (date: string) => void;
}

export const PlannerCalendarView = memo(function PlannerCalendarView({
  calendarDays,
  planData,
  today,
  actions,
  onSelectDate,
  onQuickAddTask,
  onAddBlankTaskAndOpen,
}: PlannerCalendarViewProps) {
  const [quickAddDate, setQuickAddDate] = useState<string | null>(null);
  const [quickAddText, setQuickAddText] = useState("");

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

  const commitQuickAdd = (date: string) => {
    const trimmed = quickAddText.trim();
    if (trimmed) {
      onQuickAddTask(date, trimmed);
      notify.success("Task added");
    }
    setQuickAddDate(null);
    setQuickAddText("");
  };

  return (
    <>
      <Card className="hidden lg:block rounded-2xl overflow-hidden animate-fade-in" padding="none">
        <div className="grid grid-cols-7 gap-px bg-border/80">
          {DAY_LABELS.map((d) => (
            <div key={d} className="bg-surface/80 py-2 text-center">
              <span className="text-[11px] font-bold text-muted uppercase tracking-wider">{d}</span>
            </div>
          ))}

          {calendarDays.map(({ date, dayNum, isCurrentMonth }) => {
            const tasks = planData[date] || [];
            const isToday = date === today;
            const done = tasks.filter((t) => t.done).length;
            const hasOverflow = tasks.length > 3;
            const isQuickAdding = quickAddDate === date;

            return (
              <div
                key={date}
                onClick={() => onSelectDate(date)}
                className={`h-[4.75rem] sm:h-[5.5rem] p-1.5 sm:p-2 flex flex-col overflow-hidden cursor-pointer transition-colors hover:bg-surface/60 group/cell relative ${
                  isCurrentMonth ? "bg-card" : "bg-surface/40 opacity-55"
                } ${isToday ? "ring-1 ring-inset ring-foreground/25" : ""}`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span
                    className={`text-xs font-bold leading-none w-6 h-6 rounded-lg flex items-center justify-center transition-colors ${
                      isToday
                        ? "bg-foreground text-background"
                        : "text-foreground group-hover/cell:bg-surface"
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
                    <TaskItem key={task.id} date={date} task={task} compact actions={actions} />
                  ))}
                  {hasOverflow && (
                    <span className="text-[10px] text-muted font-medium flex items-center gap-0.5 mt-0.5">
                      <MoreHorizontal className="w-3 h-3" />+{tasks.length - 3} more
                    </span>
                  )}
                </div>

                {isCurrentMonth && (
                  <div className="mt-1" onClick={(e) => e.stopPropagation()}>
                    {isQuickAdding ? (
                      <input
                        autoFocus
                        type="text"
                        value={quickAddText}
                        onChange={(e) => setQuickAddText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            commitQuickAdd(date);
                          } else if (e.key === "Escape") {
                            setQuickAddDate(null);
                            setQuickAddText("");
                          }
                        }}
                        onBlur={() => commitQuickAdd(date)}
                        placeholder="New task..."
                        className="w-full bg-surface border border-foreground/15 rounded-md px-1.5 py-0.5 text-[10px] text-foreground placeholder:text-muted/50 outline-none"
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setQuickAddDate(date);
                          setQuickAddText("");
                        }}
                        className="opacity-0 group-hover/cell:opacity-100 transition-opacity w-full py-0.5 rounded border border-dashed border-border-strong text-[9px] text-muted hover:text-foreground hover:bg-surface flex items-center justify-center gap-0.5"
                      >
                        <Plus className="w-2.5 h-2.5" /> Quick Add
                      </button>
                    )}
                  </div>
                )}

                {tasks.length > 0 && !isQuickAdding && (
                  <div className="mt-auto pt-1">
                    <div className="h-0.5 bg-surface rounded-full overflow-hidden">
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
      </Card>

      <div className="lg:hidden space-y-3 animate-fade-in">
        {orderedMobileDays.map(({ date, dayNum, dayShort, dayLong }) => {
          const tasks = planData[date] || [];
          const isToday = date === today;
          const done = tasks.filter((t) => t.done).length;
          return (
            <div
              key={date}
              className="bg-card border border-border rounded-xl p-3 active:bg-surface/50 content-visibility-auto"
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
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-foreground">
                    {isToday ? "Today" : dayLong}
                  </p>
                  <p className="text-xs text-muted tabular-nums">
                    {tasks.length === 0 ? "No tasks" : `${done}/${tasks.length} done`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onAddBlankTaskAndOpen(date)}
                  className="tap-target rounded-lg border border-border text-muted hover:text-foreground"
                  aria-label={`Add task on ${date}`}
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
              {tasks.length > 0 && (
                <button
                  type="button"
                  onClick={() => onSelectDate(date)}
                  className="w-full text-left space-y-1.5"
                >
                  {tasks.slice(0, 4).map((task) => (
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
                  {tasks.length > 4 && (
                    <p className="text-xs text-muted">+{tasks.length - 4} more</p>
                  )}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
});
