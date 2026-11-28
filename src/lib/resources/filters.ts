import type { LucideIcon } from "lucide-react";
import {
  BookOpenCheck,
  ClipboardList,
  FileSpreadsheet,
  FileText,
  Layers,
  MessageCircle,
} from "lucide-react";
import type { ResourceCategory } from "@/lib/dataFetcher";
import type { ResourceFilter } from "@/lib/resourceUrl";

export const RESOURCE_FILTERS: {
  value: ResourceFilter;
  label: string;
  Icon: LucideIcon;
}[] = [
  { value: "all", label: "All", Icon: Layers },
  { value: "notes", label: "Notes", Icon: FileText },
  { value: "question-bank", label: "Question Banks", Icon: BookOpenCheck },
  { value: "ppt", label: "Presentations", Icon: FileSpreadsheet },
  { value: "pyq", label: "PYQ", Icon: FileText },
  { value: "writeup", label: "Assignments", Icon: ClipboardList },
  { value: "social", label: "Social", Icon: MessageCircle },
];

export const CATEGORY_CONFIG: Record<
  ResourceCategory,
  { color: string; label: string }
> = {
  notes: { color: "var(--accent-notes)", label: "Notes" },
  "question-bank": { color: "var(--accent-qb)", label: "Question Bank" },
  "solved-question-bank": {
    color: "var(--accent-qb-solved)",
    label: "Solved QB",
  },
  ppt: { color: "var(--accent-ppt)", label: "Presentation" },
  pyq: { color: "var(--accent-pyq)", label: "PYQ" },
  writeup: { color: "var(--accent-writeup)", label: "Writeup" },
  codes: { color: "var(--accent-codes)", label: "Codes" },
  other: { color: "var(--accent-other)", label: "Other" },
};

export function isAssignmentCategory(category: string): boolean {
  return category === "writeup" || category === "codes";
}

export function filterLabel(filter: ResourceFilter): string | null {
  if (filter === "all") return null;
  if (filter === "social") return "Social";
  if (filter === "writeup" || filter === "codes") return "Assignments";
  const match = RESOURCE_FILTERS.find((f) => f.value === filter);
  return match?.label ?? filter;
}
