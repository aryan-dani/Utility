"use client";

import { memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import { m as motion } from "framer-motion";
import { Check, Minus, Plus, RefreshCw, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useMotionSafe } from "@/lib/motion";
import {
  CATEGORY_COLORS,
  type Task,
  type TaskCategory,
  type TaskStatus,
} from "@/lib/planner/types";

export interface TaskActionHandlers {
  onToggle: (date: string, taskId: string) => void;
  onDelete: (date: string, taskId: string) => void;
  onUpdate: (date: string, taskId: string, text: string) => void;
  onToggleSubtask: (date: string, taskId: string, subtaskId: string) => void;
  onAddSubtask: (date: string, taskId: string, text: string) => void;
  onDeleteSubtask: (date: string, taskId: string, subtaskId: string) => void;
  onUpdateCategory: (date: string, taskId: string, category: TaskCategory) => void;
  onToggleRecurring: (date: string, taskId: string) => void;
  onUpdateStatus: (date: string, taskId: string, status: TaskStatus) => void;
}

interface TaskItemProps {
  date: string;
  task: Task;
  actions: TaskActionHandlers;
  compact?: boolean;
}

export const TaskItem = memo(function TaskItem({
  date,
  task,
  actions,
  compact = false,
}: TaskItemProps) {
  const motionSafe = useMotionSafe();
  const [addingSubtask, setAddingSubtask] = useState(false);
  const [subtaskDraft, setSubtaskDraft] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const subtaskInputRef = useRef<HTMLInputElement>(null);

  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el || compact) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [compact, task.text]);

  useEffect(() => {
    if (!addingSubtask) return;
    const raf = requestAnimationFrame(() => {
      subtaskInputRef.current?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(raf);
  }, [addingSubtask]);

  if (compact) {
    return (
      <div className="flex items-center gap-1 group/task">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            actions.onToggle(date, task.id);
          }}
          aria-label={task.done ? "Mark task incomplete" : "Mark task complete"}
          className={`flex-shrink-0 w-3 h-3 rounded-xs border flex items-center justify-center transition-colors ${
            task.done
              ? "bg-foreground border-foreground text-background"
              : "border-border-strong hover:border-foreground"
          }`}
        >
          {task.done && <Check className="w-1.5 h-1.5" />}
        </button>
        <span
          className={`text-[10px] leading-tight truncate flex-1 ${
            task.done ? "line-through text-muted" : "text-foreground"
          }`}
        >
          {task.text}
        </span>
        {task.category && task.category !== "General" && (
          <span
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
              task.category === "Exam Prep"
                ? "bg-foreground"
                : task.category === "Assignment"
                  ? "bg-muted"
                  : task.category === "Project"
                    ? "bg-foreground-subtle"
                    : task.category === "Revision"
                      ? "bg-border-strong"
                      : "bg-border"
            }`}
          />
        )}
      </div>
    );
  }

  const subtasksDone = task.subtasks.filter((s) => s.done).length;
  const currentCategory = task.category || "General";
  const catColor = CATEGORY_COLORS[currentCategory] || CATEGORY_COLORS.General;
  const subtaskProgress =
    task.subtasks.length > 0 ? subtasksDone / task.subtasks.length : 0;

  const commitSubtask = () => {
    const trimmed = subtaskDraft.trim();
    if (trimmed) {
      actions.onAddSubtask(date, task.id, trimmed);
    }
    setSubtaskDraft("");
    setAddingSubtask(false);
  };

  return (
    <motion.div
      initial={motionSafe.reduce ? false : { opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={motionSafe.reduce ? undefined : { opacity: 0, scale: 0.96 }}
      transition={{ duration: motionSafe.durations.fast, ease: motionSafe.ease }}
      className={`group/task bg-background border rounded-xl p-3 transition-[border-color,opacity] ${
        task.done ? "border-border opacity-60" : "border-border shadow-card"
      }`}
    >
      <div className="flex items-start gap-2.5">
        <button
          type="button"
          onClick={() => actions.onToggle(date, task.id)}
          aria-label={task.done ? "Mark task incomplete" : "Mark task complete"}
          className={`flex-shrink-0 tap-target mt-0.5 rounded-md border-[1.5px] transition-colors ${
            task.done
              ? "bg-foreground border-foreground text-background"
              : "bg-card border-border-strong hover:border-foreground active:bg-surface"
          }`}
        >
          {task.done && <Check className="w-2.5 h-2.5" />}
        </button>

        <textarea
          ref={textareaRef}
          value={task.text}
          onChange={(e) => actions.onUpdate(date, task.id, e.target.value)}
          placeholder="Task…"
          rows={1}
          className={`bg-transparent outline-none resize-none overflow-hidden text-sm w-full leading-snug ${
            task.done ? "line-through text-muted" : "text-foreground"
          }`}
        />

        <Button
          variant="ghost"
          size="sm"
          onClick={() => actions.onDelete(date, task.id)}
          className="opacity-100 md:opacity-0 md:group-hover/task:opacity-100 flex-shrink-0 hover:text-destructive mt-0.5 tap-target md:min-h-0 md:min-w-0 p-0 min-h-0"
          aria-label="Delete task"
        >
          <X className="w-3.5 h-3.5" />
        </Button>
      </div>

      {/* Task properties */}
      <div className="flex flex-wrap items-center gap-2 mt-2 ml-7">
        <select
          value={currentCategory}
          onChange={(e) =>
            actions.onUpdateCategory(date, task.id, e.target.value as TaskCategory)
          }
          aria-label="Task category"
          className={`text-xs font-bold px-2 py-1.5 min-h-11 md:min-h-0 rounded-md border outline-none cursor-pointer ${catColor.bg} ${catColor.text} ${catColor.border}`}
        >
          <option value="General">General</option>
          <option value="Revision">Revision</option>
          <option value="Exam Prep">Exam Prep</option>
          <option value="Assignment">Assignment</option>
          <option value="Project">Project</option>
        </select>

        <select
          value={task.status || (task.done ? "done" : "todo")}
          onChange={(e) =>
            actions.onUpdateStatus(date, task.id, e.target.value as TaskStatus)
          }
          aria-label="Task status"
          className="ui-select ui-select-sm"
        >
          <option value="todo">To Do</option>
          <option value="in-progress">In Progress</option>
          <option value="done">Done</option>
        </select>

        <button
          type="button"
          onClick={() => actions.onToggleRecurring(date, task.id)}
          className={`flex items-center gap-1 text-xs font-bold px-2 py-1.5 min-h-11 md:min-h-0 rounded-md border transition-colors ${
            task.isRecurring
              ? "bg-primary/10 border-primary/20 text-primary"
              : "bg-surface border-border text-muted hover:text-foreground"
          }`}
          title="Repeat weekly on this day of week"
        >
          <RefreshCw className="w-2.5 h-2.5" />
          <span>{task.isRecurring ? "Weekly" : "One-time"}</span>
        </button>
      </div>

      {/* Subtasks */}
      {task.subtasks.length > 0 && (
        <div className="ml-7 mt-2 flex flex-col gap-1.5 border-l-2 border-border pl-3">
          {task.subtasks.map((sub) => (
            <div key={sub.id} className="flex items-center gap-2 group/sub">
              <button
                type="button"
                onClick={() => actions.onToggleSubtask(date, task.id, sub.id)}
                aria-label={sub.done ? "Mark subtask incomplete" : "Mark subtask complete"}
                className={`flex-shrink-0 w-3.5 h-3.5 rounded-sm border flex items-center justify-center transition-colors ${
                  sub.done
                    ? "bg-foreground border-foreground text-background"
                    : "border-border-strong hover:border-foreground"
                }`}
              >
                {sub.done && <Check className="w-2 h-2" />}
              </button>
              <span
                className={`text-xs ${
                  sub.done ? "line-through text-muted" : "text-foreground-subtle"
                }`}
              >
                {sub.text}
              </span>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => actions.onDeleteSubtask(date, task.id, sub.id)}
                className="opacity-100 md:opacity-0 md:group-hover/sub:opacity-100 hover:text-destructive ml-auto tap-target md:min-h-0 md:min-w-0 p-0 min-h-0"
                aria-label="Delete subtask"
              >
                <Minus className="w-3 h-3" />
              </Button>
            </div>
          ))}
        </div>
      )}

      {/* Add subtask inline composer (non-blocking alternative to window.prompt) */}
      {!task.done && (
        <div className="ml-7 mt-1.5">
          {addingSubtask ? (
            <div className="flex items-center gap-1.5">
              <input
                ref={subtaskInputRef}
                type="text"
                value={subtaskDraft}
                onChange={(e) => setSubtaskDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    commitSubtask();
                  } else if (e.key === "Escape") {
                    setSubtaskDraft("");
                    setAddingSubtask(false);
                  }
                }}
                onBlur={commitSubtask}
                placeholder="Subtask text…"
                className="flex-1 bg-surface border border-border rounded-md px-2 py-1 text-xs text-foreground placeholder:text-muted outline-none focus:border-foreground/40"
              />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setAddingSubtask(true)}
              className="flex items-center gap-1.5 text-[11px] text-muted hover:text-foreground transition-colors"
            >
              <Plus className="w-3 h-3" />
              <span>Add subtask</span>
            </button>
          )}
        </div>
      )}

      {/* Subtask progress */}
      {task.subtasks.length > 0 && (
        <div className="ml-7 mt-2 flex items-center gap-2">
          <div className="flex-1 h-1.5 bg-surface rounded-full overflow-hidden border border-border">
            <div
              className="h-full w-full bg-foreground origin-left transition-transform duration-300 rounded-full"
              style={{ transform: `scaleX(${subtaskProgress})` }}
            />
          </div>
          <span className="text-[10px] text-muted font-medium tabular-nums">
            {subtasksDone}/{task.subtasks.length}
          </span>
        </div>
      )}
    </motion.div>
  );
});
