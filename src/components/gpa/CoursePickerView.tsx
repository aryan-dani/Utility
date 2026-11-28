"use client";

import { memo } from "react";
import { Calculator, GraduationCap } from "lucide-react";
import { FadeIn } from "@/components/Animations";
import { PageShell } from "@/components/ui/LayoutPrimitives";
import { PageHeader } from "@/components/ui/PageHeader";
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

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {Object.entries(COURSE_DATA).map(([key, data]) => (
            <button
              key={key}
              type="button"
              onClick={() => onSelectCourse(key)}
              className="group relative resource-card-hover rounded-2xl bg-card p-4 sm:p-8 text-left w-full h-full border border-border transition-[border-color,transform] duration-200 active:scale-[0.98] flex flex-col justify-between overflow-hidden"
            >
              <div>
                <div className="w-12 h-12 bg-surface border border-border rounded-xl flex items-center justify-center mb-6 transition-colors duration-200 group-hover:bg-foreground group-hover:text-background group-hover:border-foreground shadow-xs">
                  <GraduationCap className="w-6 h-6 text-foreground group-hover:text-background transition-colors" />
                </div>
                <h3 className="text-xl font-extrabold text-foreground mb-2 leading-tight tracking-tight">
                  {data.name}
                </h3>
              </div>
              <p className="text-muted text-[10px] font-extrabold uppercase tracking-widest mt-6">
                {data.totalCredits} Credits Total
              </p>
            </button>
          ))}
        </div>
      </FadeIn>
    </PageShell>
  );
});
