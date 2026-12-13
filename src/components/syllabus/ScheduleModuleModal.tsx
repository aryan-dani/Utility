"use client";

import { useState } from "react";
import { Calendar } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { Select } from "@/components/ui/Select";
import { localDateKey } from "@/lib/dateLocal";
import { auth } from "@/lib/firebase/auth";
import { homeOrVercelJson } from "@/lib/homeApi";
import { generateId } from "@/lib/id";
import type { Task, TaskCategory } from "@/lib/planner/types";
import { plannerStorageKey } from "@/lib/plannerStorage";
import { notify } from "@/lib/toast";

interface ScheduleModuleModalProps {
  schedulingModule: { subjectName: string; moduleTitle: string } | null;
  onClose: () => void;
}

const CATEGORY_OPTIONS: Array<{ value: TaskCategory; label: string }> = [
  { value: "Revision", label: "Revision" },
  { value: "Exam Prep", label: "Exam Prep" },
  { value: "Assignment", label: "Assignment" },
  { value: "Project", label: "Project" },
  { value: "General", label: "General" },
];

export function ScheduleModuleModal({
  schedulingModule,
  onClose,
}: ScheduleModuleModalProps) {
  const [scheduleDate, setScheduleDate] = useState(() => localDateKey());
  const [scheduleCategory, setScheduleCategory] = useState<TaskCategory>("Revision");
  const [scheduleTitle, setScheduleTitle] = useState(() =>
    schedulingModule
      ? `Study: ${schedulingModule.subjectName} - ${schedulingModule.moduleTitle}`
      : "",
  );
  const [saving, setSaving] = useState(false);

  const handleScheduleTask = async () => {
    if (!schedulingModule || saving) return;

    const dateParts = scheduleDate.split("-");
    const year = parseInt(dateParts[0], 10);
    const month = parseInt(dateParts[1], 10);
    if (!Number.isFinite(year) || !Number.isFinite(month)) return;

    const taskText =
      scheduleTitle.trim() ||
      `Study: ${schedulingModule.subjectName} - ${schedulingModule.moduleTitle}`;

    const newTask: Task = {
      id: generateId(),
      text: taskText,
      done: false,
      subtasks: [],
      category: scheduleCategory,
      status: "todo",
    };

    const user = auth.currentUser;
    const key = plannerStorageKey(year, month, user?.uid);
    const rememberLocally = (
      planData: Record<string, Task[]>,
      meta: {
        title: string;
        month: number;
        year: number;
        is_public: boolean;
        id?: string;
        updated_at?: string;
        server_updated_at?: string;
      },
    ) => {
      try {
        localStorage.setItem(key, JSON.stringify({ data: planData, meta }));
      } catch {
        /* ignore quota */
      }
    };

    setSaving(true);
    try {
      if (!user) {
        let planData: Record<string, Task[]> = {};
        let planMeta = { title: "Study Plan", month, year, is_public: false };
        try {
          const saved = localStorage.getItem(key);
          if (saved) {
            const parsed = JSON.parse(saved) as {
              data?: Record<string, Task[]>;
              meta?: typeof planMeta;
            };
            planData = parsed.data || {};
            planMeta = parsed.meta || planMeta;
          }
        } catch (e) {
          console.error(e);
        }
        const day = Array.isArray(planData[scheduleDate]) ? planData[scheduleDate] : [];
        planData = { ...planData, [scheduleDate]: [...day, newTask] };
        rememberLocally(planData, planMeta);
        notify.success(`Scheduled task on ${scheduleDate}`);
        onClose();
        return;
      }

      const existing = await homeOrVercelJson(`/api/planner?month=${month}&year=${year}`, { expectedUid: user.uid });
      if (!existing.ok) throw new Error("Could not load the cloud plan");
      const body = (await existing.json()) as {
        plan?: {
          id?: string;
          title?: string;
          is_public?: boolean;
          data?: Record<string, Task[]>;
          updated_at?: string;
        } | null;
      };
      const cloud = body.plan;
      const planData: Record<string, Task[]> = { ...(cloud?.data || {}) };
      const day = Array.isArray(planData[scheduleDate]) ? planData[scheduleDate] : [];
      planData[scheduleDate] = [...day, newTask];
      const title = cloud?.title || "Study Plan";
      const isPublic = !!cloud?.is_public;

      const saved = await homeOrVercelJson("/api/planner", {
        method: "POST",
        expectedUid: user.uid,
        body: {
          month,
          year,
          title,
          is_public: isPublic,
          data: planData,
          ...(cloud?.id ? { planId: cloud.id } : {}),
          ...(cloud?.id && cloud.updated_at ? { baseUpdatedAt: cloud.updated_at } : {}),
        },
      });
      if (!saved.ok) throw new Error("Could not save the cloud plan");
      const savedBody = (await saved.json()) as { id?: string; updated_at?: string };

      rememberLocally(planData, {
        title,
        month,
        year,
        is_public: isPublic,
        id: savedBody.id || cloud?.id,
        updated_at: new Date().toISOString(),
        server_updated_at: savedBody.updated_at,
      });
      notify.success(`Scheduled task on ${scheduleDate}`);
      onClose();
    } catch (err) {
      console.error("Planner sync error:", err);
      notify.error("Could not add this to your cloud plan.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={Boolean(schedulingModule)}
      onClose={onClose}
      title={
        <span className="flex items-center gap-2">
          <Calendar className="w-4 h-4 text-primary" />
          Schedule Study Session
        </span>
      }
      size="sm"
    >
      <div className="space-y-4 -mt-2">
        <div className="space-y-1">
          <label className="text-[10px] font-bold uppercase tracking-widest text-muted">
            Task Title
          </label>
          <Input
            inputSize="sm"
            type="text"
            value={scheduleTitle}
            onChange={(e) => setScheduleTitle(e.target.value)}
            className="rounded-xl text-xs font-semibold"
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-[10px] font-bold uppercase tracking-widest text-muted">
              Date
            </label>
            <Input
              inputSize="sm"
              type="date"
              value={scheduleDate}
              onChange={(e) => setScheduleDate(e.target.value)}
              className="rounded-xl text-xs font-semibold"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[10px] font-bold uppercase tracking-widest text-muted">
              Category
            </label>
            <Select<TaskCategory>
              size="sm"
              value={scheduleCategory}
              options={CATEGORY_OPTIONS}
              onChange={setScheduleCategory}
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-border">
          <Button variant="secondary" size="sm" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={() => void handleScheduleTask()}
            disabled={saving}
          >
            {saving ? "Scheduling…" : "Schedule Task"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
