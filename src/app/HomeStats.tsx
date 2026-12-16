import { homeStatValue } from "./homeStatValue";

function StatFigure({ value }: { value: number | null }) {
  const shown = homeStatValue(value);
  if (shown == null) {
    return <span className="skeleton inline-block h-10 w-16 rounded-md align-middle" />;
  }
  return <span className="tabular-nums">{shown}</span>;
}

export type HomeStatsProps = {
  subjects: number | null;
  resources: number | null;
  semesters: number | null;
  branches: number | null;
};

export default function HomeStats({
  subjects,
  resources,
  semesters,
  branches,
}: HomeStatsProps) {
  const stats = [
    { label: "Subjects", value: subjects },
    { label: "Resources", value: resources },
    { label: "Semesters", value: semesters },
    { label: "Branches", value: branches },
  ] as const;

  return (
    <section className="w-full max-w-7xl mx-auto page-gutter pb-10 sm:pb-14">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 sm:gap-6">
        {stats.map(({ label, value }) => (
          <div
            key={label}
            className="glass-panel bg-card border border-border card-premium-hover p-6 rounded-2xl shadow-card text-center relative overflow-hidden"
          >
            <p className="text-4xl font-semibold text-foreground tracking-tight tabular-nums">
              <StatFigure value={value} />
            </p>
            <p className="text-[11px] font-bold uppercase tracking-widest text-muted mt-2">
              {label}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
