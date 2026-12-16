import AppLink from "@/components/ui/AppLink";
import type { Metadata } from "next";
import HomeHeatmap from "./HomeHeatmap";
import HomeStats from "./HomeStats";
import { homeStatValue } from "./homeStatValue";
import { HomeCockpit } from "@/components/home/HomeCockpit";
import { getHomeStats } from "@/lib/dataFetcher";
import { BRANCHES, SEMESTERS } from "@/lib/academic/scope";
import { homeJsonLd, indexableMeta, jsonLdScript } from "@/lib/seo";

/** Hourly ISR â€” catalog stats heal via revalidateTag("home-stats") after sync. */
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
      <HomeCockpit />

      <section className="w-full max-w-7xl mx-auto page-gutter pb-8 sm:pb-12 min-w-0">
        <HomeHeatmap />
      </section>

      <nav aria-label="Course indexes" className="page-gutter mx-auto w-full max-w-7xl pb-5"><AppLink className="inline-flex rounded-lg px-2 py-1 -mx-2 text-sm text-primary underline underline-offset-4" href="/mit-wpu">Browse all MIT-WPU course indexes</AppLink></nav>
      <HomeStats
        subjects={subjectCount}
        resources={resourceCount}
        semesters={semesterCount}
        branches={branchCount}
      />
    </div>
  );
}
