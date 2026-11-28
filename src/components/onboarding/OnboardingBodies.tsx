"use client";

import { ExternalLink, Sparkles } from "lucide-react";
import { ScopeSelector } from "@/components/academic/ScopeSelector";
import { Button, ButtonLink } from "@/components/ui";
import type { AcademicYear, Branch, Semester } from "@/lib/academic/scope";
import { WHATSAPP_COMMUNITY_URL } from "@/lib/communityLinks";
import { NEW_STEPS, RETURNING_NOTES } from "@/lib/onboarding/onboardingContent";

export function ReturningBody({
  year,
  br,
  sem,
  setYear,
  setBr,
  setSem,
  saving,
  onFinish,
}: {
  year: AcademicYear;
  br: Branch;
  sem: Semester;
  setYear: (v: AcademicYear) => void;
  setBr: (v: Branch) => void;
  setSem: (v: Semester) => void;
  saving: boolean;
  onFinish: () => void;
}) {
  return (
    <div className="space-y-4">
      <p className="text-sm leading-relaxed text-muted">
        Thanks for using Utility. A few things changed so the tools stay useful
        on campus Wi-Fi and we can see what each semester actually needs.
      </p>
      <ul className="space-y-2.5">
        {RETURNING_NOTES.map((note) => (
          <li
            key={note.title}
            className="rounded-xl border border-border bg-surface/40 p-3"
          >
            <p className="text-sm font-semibold text-foreground">{note.title}</p>
            <p className="mt-0.5 text-xs leading-relaxed text-muted">{note.blurb}</p>
          </li>
        ))}
      </ul>
      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
          Confirm your semester
        </p>
        <ScopeSelector
          variant="settings"
          academicYear={year}
          branch={br}
          semester={sem}
          onAcademicYearChange={setYear}
          onBranchChange={setBr}
          onSemesterChange={setSem}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          onClick={() =>
            window.open(WHATSAPP_COMMUNITY_URL, "_blank", "noopener,noreferrer")
          }
          variant="secondary"
        >
          Feedback & Bugs
          <ExternalLink className="h-3.5 w-3.5" />
        </Button>
        <ButtonLink href="/community" variant="ghost" size="sm">
          Community
        </ButtonLink>
      </div>
      <div className="flex justify-end">
        <Button size="sm" disabled={saving} onClick={onFinish}>
          {saving ? "Saving…" : "Got it"}
        </Button>
      </div>
    </div>
  );
}

export function NewUserBody({
  step,
  lastStep,
  year,
  br,
  sem,
  setYear,
  setBr,
  setSem,
  saving,
  onBack,
  onNext,
}: {
  step: number;
  lastStep: number;
  year: AcademicYear;
  br: Branch;
  sem: Semester;
  setYear: (v: AcademicYear) => void;
  setBr: (v: Branch) => void;
  setSem: (v: Semester) => void;
  saving: boolean;
  onBack: () => void;
  onNext: () => void;
}) {
  const current = NEW_STEPS[step] ?? NEW_STEPS[0];

  return (
    <div className="space-y-4">
      <div className="flex gap-1" aria-hidden>
        {NEW_STEPS.map((s, i) => (
          <span
            key={s.title}
            className={`h-1 flex-1 rounded-full ${
              i <= step ? "bg-foreground" : "bg-border"
            }`}
          />
        ))}
      </div>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
        {step + 1} / {NEW_STEPS.length}
      </p>
      <div>
        <p className="text-base font-semibold tracking-tight text-foreground">
          {current.heading}
        </p>
        <p className="mt-1.5 text-sm leading-relaxed text-muted">{current.body}</p>
      </div>

      {step === 0 && (
        <ScopeSelector
          variant="settings"
          academicYear={year}
          branch={br}
          semester={sem}
          onAcademicYearChange={setYear}
          onBranchChange={setBr}
          onSemesterChange={setSem}
        />
      )}

      {"items" in current && current.items && (
        <ul className="space-y-2.5">
          {current.items.map(({ title, blurb, Icon }) => (
            <li
              key={title}
              className="flex gap-3 rounded-xl border border-border bg-surface/40 p-3"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-card">
                <Icon className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground">{title}</p>
                <p className="text-xs leading-relaxed text-muted">{blurb}</p>
              </div>
            </li>
          ))}
        </ul>
      )}

      {step === lastStep && (
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            onClick={() =>
              window.open(WHATSAPP_COMMUNITY_URL, "_blank", "noopener,noreferrer")
            }
          >
            Open Feedback & Bugs
            <ExternalLink className="h-3.5 w-3.5" />
          </Button>
          <ButtonLink href="/community" variant="secondary" size="sm">
            Community page
          </ButtonLink>
        </div>
      )}

      {step === 1 && (
        <p className="flex items-start gap-2 text-xs leading-relaxed text-muted">
          <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          Sign-in keeps Vault, Ask, and the Doubt Board on your semester so the
          catalog — and campus stats — stay accurate.
        </p>
      )}

      <div className="flex items-center justify-between gap-2 pt-1">
        <Button variant="ghost" size="sm" disabled={step === 0 || saving} onClick={onBack}>
          Back
        </Button>
        <Button size="sm" disabled={saving} onClick={onNext}>
          {step === 0
            ? "Save and continue"
            : step === lastStep
              ? saving
                ? "Saving…"
                : "Start using Utility"
              : "Next"}
        </Button>
      </div>
    </div>
  );
}
