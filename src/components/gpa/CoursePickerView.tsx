"use client";

import { memo } from "react";
import { Calculator, GraduationCap } from "lucide-react";
import { FadeIn } from "@/components/Animations";
import { PageHeader, PageShell } from "@/components/ui";
import { COURSE_DATA } from "@/lib/gpa/calculations";

interface CoursePickerViewProps {
  workspaceBranch: string;
  workspaceSemester: number;
  onSelectDefault: () => void;
  onSelectCourse: (courseKey: string) => void;
}

export const CoursePickerView = memo(function CoursePickerView({
  workspaceBranch,
  workspaceSemester,
  onSelectDefault,
  onSelectCourse,
}: CoursePickerViewProps) {
  return (
    <PageShell>
      <FadeIn>
        <div className="text-center mb-12">
          <PageHeader
            className="sm:flex-col sm:items-center [&_h1]:flex [&_h1]:items-center [&_h1]:justify-center [&_h1]:gap-3 [&_p]:mx-auto"
            title={
              <>
                <Calculator className="w-8 h-8 sm:w-10 sm:h-10" />
                Course Table Override
              </>
            }
            description={
              <>
                Workspace is {workspaceBranch} Sem {workspaceSemester}. Pick a Sem 4 fallback
                table if needed (CSE defaults to CORE).
                <button
                  type="button"
                  onClick={onSelectDefault}
                  className="mt-4 block w-full text-sm font-semibold text-primary underline underline-offset-4"
                >
                  Use workspace syllabus defaults
                </button>
              </>
            }
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {Object.entries(COURSE_DATA).map(([key, data]) => (
            <button
              key={key}
              type="button"
              onClick={() => onSelectCourse(key)}
              className="group relative rounded-2xl bg-card p-6 sm:p-7 text-left w-full h-full border border-border shadow-card hover:bg-card-hover hover:border-border-strong hover:shadow-card-hover transition-[background-color,border-color,box-shadow,transform] duration-200 active:scale-[0.985] flex flex-col justify-between overflow-hidden"
            >
              <div>
                <div className="w-11 h-11 bg-surface border border-border rounded-xl flex items-center justify-center mb-5 transition-colors duration-200 group-hover:bg-foreground group-hover:text-background group-hover:border-foreground">
                  <GraduationCap className="w-5 h-5 text-foreground group-hover:text-background transition-colors" />
                </div>
                <h3 className="text-lg font-semibold text-foreground mb-1 leading-snug tracking-tight">
                  {data.name}
                </h3>
              </div>
              <p className="text-muted text-[11px] font-bold uppercase tracking-widest mt-6 tabular-nums">
                {data.totalCredits} Credits Total
              </p>
            </button>
          ))}
        </div>
      </FadeIn>
    </PageShell>
  );
});
