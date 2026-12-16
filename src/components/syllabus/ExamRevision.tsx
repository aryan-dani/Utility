"use client";

import { useState } from "react";
import AppLink from "@/components/ui/AppLink";
import { Modal } from "@/components/ui/Modal";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { localDateKey } from "@/lib/dateLocal";
import { buildResourcesHref } from "@/lib/resourceUrl";
import { computeMatchingResources } from "@/lib/syllabus/matchResources";
import { buildRevisionSchedule, REVISION_MINUTES_PER_UNIT } from "@/lib/syllabus/revisionSchedule";
import type { ResourceItemExt, SyllabusDisplaySubject, SyllabusModuleStatus } from "@/lib/syllabus/types";
import { cleanResourceTitle } from "@/lib/titleUtils";

export default function ExamRevision({
  subjects, resources, progress, scope, onStatus, onClose,
}: {
  subjects: SyllabusDisplaySubject[];
  resources: ResourceItemExt[];
  progress: Record<string, boolean | string>;
  scope: { academicYear: string; branch: string; semester: number };
  onStatus: (subjectId: string, unitIndex: number, status: SyllabusModuleStatus) => void;
  onClose: () => void;
}) {
  const [subjectId, setSubjectId] = useState(subjects[0]?.id ?? "");
  const [date, setDate] = useState("");
  const [minutes, setMinutes] = useState("60");
  const subject = subjects.find((item) => item.id === subjectId) ?? subjects[0];
  if (!subject) return null;

  const units = subject.modules.map((unit, index) => {
    const id = `${subject.id}_${index}`;
    const status = progress[id];
    return { ...unit, id, index, done: status === true || status === "mastered" };
  });
  const today = localDateKey();
  const schedule = buildRevisionSchedule(units.filter((unit) => !unit.done), today, date, Number(minutes));
  const vaultHref = buildResourcesHref({ ...scope, subject: subject.name });

  return (
    <Modal open onClose={onClose} title="Exam revision" size="lg">
      <div className="space-y-5">
        <div className="grid gap-3 sm:grid-cols-3">
          <Select
            label="Course"
            size="lg"
            value={subject.id}
            options={subjects.map(({ id, name }) => ({ value: id, label: name }))}
            onChange={setSubjectId}
          />
          <label className="space-y-1 text-sm">
            <span>Exam date</span>
            <Input type="date" min={today} value={date} onChange={(event) => setDate(event.target.value)} />
          </label>
          <label className="space-y-1 text-sm">
            <span>Minutes per day</span>
            <Input type="number" min={15} max={480} value={minutes} onChange={(event) => setMinutes(event.target.value)} />
          </label>
        </div>

        <section className="space-y-2" aria-labelledby="exam-revision-units">
          <h3 id="exam-revision-units" className="font-semibold">
            Units reviewed ({units.filter((unit) => unit.done).length}/{units.length})
          </h3>
          {units.map((unit) => {
            const matches = computeMatchingResources(unit.title, unit.desc, subject.name, resources);
            return (
              <div key={unit.id} className="rounded-lg border border-border px-3">
                <label className="flex min-h-11 items-center gap-3 text-sm">
                  <input
                    type="checkbox"
                    checked={unit.done}
                    onChange={(event) => onStatus(subject.id, unit.index, event.target.checked ? "mastered" : "not-started")}
                  />
                  {unit.title}
                </label>
                {matches.length > 0 && (
                  <ul className="mb-3 ml-7 space-y-1 text-sm text-muted">
                    {matches.map((file) => (
                      <li key={file.id}>
                        <AppLink className="underline underline-offset-2" href={buildResourcesHref({
                          ...scope, subject: file.subject_name, view: file.id,
                        })}>{cleanResourceTitle(file.title)}</AppLink>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
          <div className="flex flex-wrap gap-4 text-sm">
            <AppLink className="underline underline-offset-2" href={vaultHref}>Browse all course files</AppLink>
            <AppLink className="underline underline-offset-2" href={buildResourcesHref({ ...scope, subject: subject.name, filter: "pyq" })}>Previous-year questions</AppLink>
          </div>
        </section>

        <section className="space-y-2" aria-labelledby="exam-revision-schedule">
          <h3 id="exam-revision-schedule" className="font-semibold">Suggested schedule</h3>
          <p className="text-sm text-muted">Each remaining unit is estimated at {REVISION_MINUTES_PER_UNIT} minutes.</p>
          {!date ? <p className="text-sm">Choose an exam date to plan your revision.</p> : !schedule ? (
            <p role="status" className="text-sm">Choose a future date and enter 15â€“480 minutes per day.</p>
          ) : (
            <>
              {schedule.unscheduledMinutes > 0 && (
                <p role="status" className="text-sm">{schedule.unscheduledMinutes} minutes of revision remain unscheduled.</p>
              )}
              {schedule.days.length === 0 && <p className="text-sm">Youâ€™ve reviewed every unit.</p>}
              <ol className="space-y-2 text-sm">
                {schedule.days.map((day) => (
                  <li key={day.date} className="rounded-lg border border-border p-3">
                    <time dateTime={day.date} className="font-medium">{new Date(`${day.date}T00:00:00Z`).toLocaleDateString(undefined, { dateStyle: "medium", timeZone: "UTC" })}</time>
                    <ul className="mt-1 space-y-1 text-muted">
                      {day.sessions.map(({ id, title, minutes }) => <li key={id}>{title} Â· {minutes} min</li>)}
                    </ul>
                  </li>
                ))}
              </ol>
            </>
          )}
        </section>
      </div>
    </Modal>
  );
}
