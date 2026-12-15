import { ProgressClient } from "@/components/visualize/ProgressClient";
import type { Metadata } from "next";
import { PRIVATE_ROBOTS } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Your runs",
  description: "Saved mazes and visualizers you have finished.",
  alternates: null,
  openGraph: null,
  robots: PRIVATE_ROBOTS,
};

export default function VisualizeProgressPage() {
  return <ProgressClient />;
}
