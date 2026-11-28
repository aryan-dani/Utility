"use client";

import { useState } from "react";
import { notify } from "@/lib/toast";

function readGpaSnapshot(): {
  target: number;
  cgpa: number | null;
  markId: string | null;
  mark: number | null;
} {
  let target = 8.5;
  let cgpa: number | null = null;
  let markId: string | null = null;
  let mark: number | null = null;
  try {
    const roadmap = localStorage.getItem("gpa_roadmap_v1");
    if (roadmap) {
      const parsed = JSON.parse(roadmap) as {
        targetCGPA?: number;
        semestersData?: Record<
          string,
          { sgpa?: number; credits?: number; completed?: boolean }
        >;
      };
      if (typeof parsed.targetCGPA === "number") target = parsed.targetCGPA;
      let points = 0;
      let credits = 0;
      for (const row of Object.values(parsed.semestersData || {})) {
        if (!row?.completed || !row.credits || !row.sgpa) continue;
        points += row.sgpa * row.credits;
        credits += row.credits;
      }
      if (credits > 0) cgpa = points / credits;
    }
    const strategy = localStorage.getItem("gpa_strategy_v1");
    if (strategy) {
      const parsed = JSON.parse(strategy) as { marks?: Record<string, number> };
      const entry = Object.entries(parsed.marks || {})[0];
      if (entry) {
        markId = entry[0];
        mark = Number(entry[1]);
      }
    }
  } catch {
    /* ignore */
  }
  return { target, cgpa, markId, mark };
}

export function writeGpaTarget(next: number) {
  const raw = localStorage.getItem("gpa_roadmap_v1");
  const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
  localStorage.setItem(
    "gpa_roadmap_v1",
    JSON.stringify({ ...parsed, targetCGPA: next }),
  );
}

function nudgeSavedMark(delta: number): number | null {
  const raw = localStorage.getItem("gpa_strategy_v1");
  if (!raw) return null;
  const parsed = JSON.parse(raw) as { marks?: Record<string, number> };
  const marks = { ...(parsed.marks || {}) };
  const id = Object.keys(marks)[0];
  if (!id) return null;
  const nextVal = Math.min(
    100,
    Math.max(0, Math.round((Number(marks[id]) || 0) + delta)),
  );
  marks[id] = nextVal;
  localStorage.setItem("gpa_strategy_v1", JSON.stringify({ ...parsed, marks }));
  return nextVal;
}

export function CommandGpaPanel() {
  const [snap, setSnap] = useState(() => readGpaSnapshot());
  const [target, setTarget] = useState(snap.target);

  return (
    <div className="border-b border-border px-4 py-3 space-y-2">
      <p className="text-sm font-medium tabular-nums">
        {snap.cgpa == null
          ? "No completed semesters saved"
          : `CGPA ${snap.cgpa.toFixed(2)}`}
      </p>
      <label className="flex items-center gap-2 text-xs text-muted">
        Target
        <input
          type="number"
          min={5}
          max={10}
          step={0.1}
          value={target}
          onChange={(event) => setTarget(Number(event.target.value))}
          className="h-8 w-20 rounded-md border border-border bg-background px-2 text-foreground tabular-nums"
        />
        <button
          type="button"
          className="h-8 px-2 rounded-md border border-border hover:bg-surface transition-colors"
          onClick={() => {
            writeGpaTarget(target);
            notify.success(`Target ${target.toFixed(2)}`);
          }}
        >
          Save
        </button>
      </label>
      {snap.markId && snap.mark != null && (
        <div className="flex items-center gap-2 text-xs">
          <span className="truncate">{snap.markId}</span>
          <span className="tabular-nums">{snap.mark}</span>
          <button
            type="button"
            className="h-7 px-2 rounded-md border border-border hover:bg-surface transition-colors"
            onClick={() => {
              const next = nudgeSavedMark(-5);
              if (next != null) setSnap((prev) => ({ ...prev, mark: next }));
            }}
          >
            −5
          </button>
          <button
            type="button"
            className="h-7 px-2 rounded-md border border-border hover:bg-surface transition-colors"
            onClick={() => {
              const next = nudgeSavedMark(5);
              if (next != null) setSnap((prev) => ({ ...prev, mark: next }));
            }}
          >
            +5
          </button>
        </div>
      )}
    </div>
  );
}
