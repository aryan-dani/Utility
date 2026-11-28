import { Suspense } from "react";
import dynamic from "next/dynamic";
import PageSkeleton from "@/components/PageSkeleton";

const SrsClient = dynamic(() => import("./SrsClientComponent"), {
  loading: () => <PageSkeleton variant="list" />,
});

export const metadata = {
  title: "SRS Flashcards",
  description: "Spaced Repetition System for rapid memorization and learning.",
};

export default function SrsPage() {
  return (
    <Suspense fallback={<PageSkeleton variant="list" />}>
      <SrsClient />
    </Suspense>
  );
}
