import type { Metadata } from "next";
import Link from "next/link";
import AuthButtons from "./AuthButtons";
import HomeHeatmap from "./HomeHeatmap";
import HomeStats from "./HomeStats";
import { homeStatValue } from "./homeStatValue";
import HomeExamCountdown from "@/components/HomeExamCountdown";
import { HomeCockpit } from "@/components/home/HomeCockpit";
import { getHomeStats } from "@/lib/dataFetcher";
import { BRANCHES, SEMESTERS } from "@/lib/academic/scope";
import { homeJsonLd, indexableMeta, jsonLdScript } from "@/lib/seo";

/** Hourly ISR — catalog stats heal via revalidateTag("home-stats") after sync. */
export const revalidate = 3600;
export const metadata: Metadata = indexableMeta("/");

export default async function Home() {
  let subjectCount: number | null = null;
  let resourceCount: number | null = null;
  let branchCount: number | null = homeStatValue(BRANCHES.length);
  let semesterCount: number | null = homeStatValue(SEMESTERS.length);
  try {
    const globalStats = await getHomeStats();
    if (globalStats) {
      subjectCount = homeStatValue(globalStats.subjects);
      resourceCount = homeStatValue(globalStats.resources);
      branchCount = homeStatValue(globalStats.branches || BRANCHES.length);
      semesterCount = homeStatValue(globalStats.semesters || SEMESTERS.length);
    }
  } catch (err) {
    console.error("HomeStats fetch failed:", err);
  }

  return (
    <div className="flex-1 w-full flex flex-col relative overflow-x-clip">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdScript(homeJsonLd()) }}
      />
      {/* Hero — compact so the cockpit reads as the workspace, not a second landing */}
      <section className="w-full max-w-7xl mx-auto page-gutter pt-10 pb-6 sm:pt-14 sm:pb-8 flex flex-col items-center text-center">
        <p className="font-display text-4xl sm:text-5xl md:text-6xl text-foreground tracking-tight mb-3">
          Utility OS
        </p>
        <h1 className="text-base sm:text-lg md:text-xl font-medium tracking-tight leading-snug mb-5 text-foreground-subtle max-w-xl mx-auto">
          Everything for your semester. One place.
        </h1>
        <p className="text-sm text-muted max-w-xl mx-auto mb-5 leading-relaxed">
          MIT-WPU syllabus indexes, a free{" "}
          <Link href="/gpa" className="text-foreground underline-offset-2 hover:underline">
            GPA calculator
          </Link>
          , and an{" "}
          <Link href="/visualize" className="text-foreground underline-offset-2 hover:underline">
            algorithm visualizer
          </Link>
          , plus a public resource vault and a source-based AI tutor for AIDS, CSE, and ECE.
        </p>
        <div className="flex flex-col items-center gap-3">
          <Link href="/resources" className="inline-flex min-h-11 items-center rounded-lg bg-foreground px-4 text-sm font-semibold text-background">
            Browse course material
          </Link>
          <AuthButtons />
          <HomeExamCountdown />
        </div>
        <nav
          aria-label="Public study links"
          className="mt-6 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm"
        >
          <Link href="/mit-wpu" className="font-medium text-foreground underline-offset-2 hover:underline">
            MIT-WPU indexes
          </Link>
          <Link href="/gpa" className="font-medium text-foreground underline-offset-2 hover:underline">
            GPA calculator
          </Link>
          <Link href="/visualize" className="font-medium text-foreground underline-offset-2 hover:underline">
            Visualize
          </Link>
          <Link href="/campus" className="font-medium text-foreground underline-offset-2 hover:underline">
            Campus
          </Link>
          <Link href="/mit-wpu/ask-ai" className="font-medium text-foreground underline-offset-2 hover:underline">
            Ask AI
          </Link>
        </nav>
      </section>

      <HomeCockpit />

      <section className="w-full max-w-7xl mx-auto page-gutter pb-8 sm:pb-12 min-w-0">
        <HomeHeatmap />
      </section>

      <HomeStats
        subjects={subjectCount}
        resources={resourceCount}
        semesters={semesterCount}
        branches={branchCount}
      />
    </div>
  );
}
