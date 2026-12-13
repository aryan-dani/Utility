import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { cache } from "react";
import SharedPlanView from "@/app/planner/shared/[planId]/SharedPlanView";
import { PageShell } from "@/components/ui/LayoutPrimitives";
import { readPublicSharedPlan } from "@/lib/planner/sharedPlan.server";

export const dynamic = "force-dynamic";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const getPublicPlan = cache(readPublicSharedPlan);
const robots = { index: false, follow: false };

export async function generateMetadata({
  params,
}: {
  params: Promise<{ planId: string }>;
}): Promise<Metadata> {
  const { planId } = await params;

  const result = await getPublicPlan(planId);
  if (result.state !== "public") return { title: "Shared study plan", robots };
  const { plan } = result;
  return { title: `${plan.title} | ${MONTHS[plan.month - 1]} ${plan.year}`, robots };
}

export default async function SharedPlanPage({
  params,
}: {
  params: Promise<{ planId: string }>;
}) {
  const { planId } = await params;

  const result = await getPublicPlan(planId);
  if (result.state === "unavailable") {
    return (
      <PageShell>
        <h1 className="text-2xl font-semibold">Shared plan temporarily unavailable</h1>
        <p className="mt-2 text-sm text-muted">Reload this page to check whether the plan is still shared.</p>
      </PageShell>
    );
  }
  if (result.state !== "public") notFound();
  return <SharedPlanView plan={result.plan} />;
}
