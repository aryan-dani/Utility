"use client";

import { memo, useMemo } from "react";
import { TaskItem, type TaskActionHandlers } from "@/components/planner/TaskItem";
import type { CalendarDayCell } from "@/lib/planner/calendar";
import type { PlanData, Task } from "@/lib/planner/types";

interface PlannerKanbanViewProps {
  calendarDays: CalendarDayCell[];
  planData: PlanData;
  actions: TaskActionHandlers;
}

interface DayBucket {
  date: string;
  dateLabel: string;
  tasks: Task[];
}

export const PlannerKanbanView = memo(function PlannerKanbanView({
  calendarDays,
  planData,
  actions,
}: PlannerKanbanViewProps) {
  const buckets = useMemo(() => {
    const todo: DayBucket[] = [];
    const inProgress: DayBucket[] = [];
    const done: DayBucket[] = [];
    let todoCount = 0;
    let inProgressCount = 0;
    let doneCount = 0;

    for (const day of calendarDays) {
      if (!day.isCurrentMonth) continue;
      const dayTasks = planData[day.date] || [];
      if (dayTasks.length === 0) continue;
      const dateLabel = new Date(`${day.date}T00:00:00`).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      });

      const todoTasks: Task[] = [];
      const inProgressTasks: Task[] = [];
      const doneTasksList: Task[] = [];

      for (const t of dayTasks) {
        if (t.done || t.status === "done") {
          doneTasksList.push(t);
        } else if (t.status === "in-progress") {
          inProgressTasks.push(t);
        } else {
          todoTasks.push(t);
        }
      }

      if (todoTasks.length > 0) {
        todoCount += todoTasks.length;
        todo.push({ date: day.date, dateLabel, tasks: todoTasks });
      }
      if (inProgressTasks.length > 0) {
        inProgressCount += inProgressTasks.length;
        inProgress.push({ date: day.date, dateLabel, tasks: inProgressTasks });
      }
      if (doneTasksList.length > 0) {
        doneCount += doneTasksList.length;
        done.push({ date: day.date, dateLabel, tasks: doneTasksList });
      }
    }

    return { todo, inProgress, done, todoCount, inProgressCount, doneCount };
  }, [calendarDays, planData]);

  const columns = [
    {
      key: "todo",
      title: "To Do",
      dotClass: "bg-destructive",
      count: buckets.todoCount,
      groups: buckets.todo,
      emptyText: "No tasks to do",
    },
    {
      key: "in-progress",
      title: "In Progress",
      dotClass: "bg-muted",
      count: buckets.inProgressCount,
      groups: buckets.inProgress,
      emptyText: "No tasks in progress",
    },
    {
      key: "done",
      title: "Completed",
      dotClass: "bg-foreground",
      count: buckets.doneCount,
      groups: buckets.done,
      emptyText: "No completed tasks",
    },
  ] as const;

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start animate-fade-in">
      {columns.map((col) => (
        <div
          key={col.key}
          className="bg-card border border-border rounded-2xl shadow-card p-4 flex flex-col max-h-[80vh]"
        >
          <div className="flex items-center justify-between pb-3 border-b border-border/60 mb-3">
            <div className="flex items-center gap-2">
              <span className={`w-2 h-2 rounded-full ${col.dotClass}`} />
              <h3 className="text-xs font-bold text-foreground uppercase tracking-wider">
                {col.title}
              </h3>
            </div>
            <span className="text-[10px] font-bold bg-surface border border-border text-muted px-2 py-0.5 rounded-full tabular-nums">
              {col.count}
            </span>
          </div>

          <div className="overflow-y-auto space-y-4 flex-1 max-h-[60vh] pr-1">
            {col.groups.map(({ date, dateLabel, tasks }) => (
              <div key={date} className="space-y-2 content-visibility-auto">
                <span className="text-[9px] font-bold bg-surface border border-border text-muted px-1.5 py-0.5 rounded-md">
                  {dateLabel}
                </span>
                {tasks.map((task) => (
                  <TaskItem key={task.id} date={date} task={task} actions={actions} />
                ))}
              </div>
            ))}

            {col.count === 0 && (
              <div className="text-center py-8 text-muted text-xs">{col.emptyText}</div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
});
