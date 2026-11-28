"use client";

import { useEffect, useRef, useState } from "react";

function StatsCounter({ value }: { value: number }) {
  const [count, setCount] = useState(value);
  const [hasAnimated, setHasAnimated] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || hasAnimated || !Number.isFinite(value) || value <= 0) return;

    const reduce =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;

    let rafId = 0;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        observer.disconnect();
        setHasAnimated(true);

        const duration = 700;
        const startTime = performance.now();
        const step = (now: number) => {
          const t = Math.min(1, (now - startTime) / duration);
          // Cubic ease-out
          const eased = 1 - (1 - t) ** 3;
          setCount(Math.round(eased * value));
          if (t < 1) {
            rafId = requestAnimationFrame(step);
          }
        };
        rafId = requestAnimationFrame(step);
      },
      { rootMargin: "-40px" },
    );

    observer.observe(el);
    return () => {
      observer.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [value, hasAnimated]);

  return (
    <span ref={ref} className="tabular-nums">
      {count}
    </span>
  );
}

export type HomeStatsProps = {
  subjects: number;
  resources: number;
  semesters: number;
  branches: number;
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
            className="bg-card border border-border card-premium-hover p-6 rounded-2xl shadow-card text-center relative overflow-hidden"
          >
            <p className="text-4xl font-semibold text-foreground tracking-tight tabular-nums">
              <StatsCounter value={value} />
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
