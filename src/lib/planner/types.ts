export type SubTask = {
  id: string;
  text: string;
  done: boolean;
};

export type TaskCategory =
  | "Revision"
  | "Exam Prep"
  | "Assignment"
  | "Project"
  | "General";

export type TaskStatus = "todo" | "in-progress" | "done";

export type Task = {
  id: string;
  text: string;
  done: boolean;
  subtasks: SubTask[];
  category?: TaskCategory;
  status?: TaskStatus;
  isRecurring?: boolean;
  recurringDays?: number[];
};

export type PlanData = Record<string, Task[]>; // "YYYY-MM-DD" -> Task[]

export type PlanMeta = {
  id?: string;
  title: string;
  month: number;
  year: number;
  is_public: boolean;
  updated_at?: string;
  server_updated_at?: string;
  local_dirty?: boolean;
  private_owner?: boolean;
};

export type Collaborator = {
  id: string;
  user_email: string;
  role: "editor" | "viewer";
};

export type PlannerViewMode = "calendar" | "list" | "kanban";

export const CATEGORY_COLORS: Record<
  TaskCategory,
  { bg: string; text: string; border: string }
> = {
  "Exam Prep": {
    bg: "bg-foreground/10 dark:bg-foreground/15",
    text: "text-foreground font-bold",
    border: "border-foreground/30",
  },
  Assignment: {
    bg: "bg-surface-hover/80 dark:bg-surface-hover/60",
    text: "text-muted-hover",
    border: "border-border-strong/50",
  },
  Project: {
    bg: "bg-foreground text-background dark:bg-foreground dark:text-background",
    text: "text-background dark:text-background font-semibold",
    border: "border-transparent",
  },
  Revision: {
    bg: "bg-surface",
    text: "text-foreground",
    border: "border-border-strong",
  },
  General: {
    bg: "bg-surface",
    text: "text-muted",
    border: "border-border",
  },
};
