"use client";

import { memo, useRef } from "react";
import { AnimatePresence, m as motion } from "framer-motion";
import { CalendarDays, Plus, X } from "lucide-react";
import { TaskItem, type TaskActionHandlers } from "@/components/planner/TaskItem";
import { useFocusTrapDialog } from "@/lib/hooks/useFocusTrapDialog";
import { useMotionSafe } from "@/lib/motion";
import { todayISO } from "@/lib/planner/calendar";
import type { Task } from "@/lib/planner/types";

interface DayPanelProps {
  date: string;
  tasks: Task[];
  actions: TaskActionHandlers;
  onAddTask: (date: string) => void;
  onClose: () => void;
}

export const DayPanel = memo(function DayPanel({
  date,
  tasks,
  actions,
  onAddTask,
  onClose,
}: DayPanelProps) {
  const motionSafe = useMotionSafe();
  const dialogRef = useRef<HTMLDivElement>(null);

  useFocusTrapDialog({
    open: true,
    onClose,
    panelRef: dialogRef,
  });

  const dateObj = new Date(`${date}T00:00:00`);
  const dayName = dateObj.toLocaleDateString("en-US", { weekday: "long" });
  const dayNum = dateObj.getDate();
  const monthName = dateObj.toLocaleDateString("en-US", { month: "long" });
  const isToday = date === todayISO();
  const done = tasks.filter((t) => t.done).length;
  const ratio = tasks.length > 0 ? done / tasks.length : 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-background/95 flex items-center justify-center p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="planner-day-title"
      onClick={onClose}
    >
      <motion.div
        ref={dialogRef}
        tabIndex={-1}
        initial={motionSafe.pop.initial}
        animate={motionSafe.pop.animate}
        exit={motionSafe.reduce ? undefined : { opacity: 0, scale: 0.96, y: 8 }}
        transition={{ duration: motionSafe.duration, ease: motionSafe.ease }}
        onClick={(e) => e.stopPropagation()}
        className="bg-card border border-border w-full max-w-lg shadow-popover rounded-2xl flex flex-col max-h-[85vh] outline-none"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <div className="flex items-center gap-3">
            <div
              className={`w-12 h-12 rounded-xl flex flex-col items-center justify-center ${
                isToday
                  ? "bg-foreground text-background"
                  : "bg-surface border border-border text-foreground"
              }`}
            >
              <span className="text-[10px] font-bold uppercase leading-none opacity-70">
                {dayName.slice(0, 3)}
              </span>
              <span className="text-lg font-black leading-none">{dayNum}</span>
            </div>
            <div>
              <h2 id="planner-day-title" className="text-sm font-bold text-foreground">
                {dayName}, {monthName} {dayNum}
              </h2>
              <p className="text-[11px] text-muted tabular-nums">
                {tasks.length === 0 ? "No tasks yet" : `${done} of ${tasks.length} complete`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="tap-target rounded-lg bg-surface border border-border text-muted hover:text-foreground transition-colors"
            aria-label="Close day details"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {tasks.length > 0 && (
          <div className="px-6 pt-3">
            <div className="h-2 bg-surface rounded-full overflow-hidden border border-border">
              <div
                className="h-full w-full bg-foreground origin-left transition-transform duration-500 rounded-full"
                style={{ transform: `scaleX(${ratio})` }}
              />
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-2">
          <AnimatePresence>
            {tasks.map((task) => (
              <TaskItem key={task.id} date={date} task={task} actions={actions} />
            ))}
          </AnimatePresence>

          {tasks.length === 0 && (
            <div className="flex flex-col items-center justify-center py-12 text-muted">
              <CalendarDays className="w-8 h-8 mb-2 opacity-30" />
              <p className="text-sm font-medium">No tasks for this day</p>
              <p className="text-xs mt-1">Click below to add one</p>
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-border">
          <button
            type="button"
            onClick={() => onAddTask(date)}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-surface border border-border text-foreground text-xs font-semibold hover:bg-surface-hover transition-colors"
          >
            <Plus className="w-3.5 h-3.5" /> Add Task
          </button>
        </div>
      </motion.div>
    </div>
  );
});
