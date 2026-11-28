import { Suspense } from "react";
import dynamic from "next/dynamic";
import PageSkeleton from "@/components/PageSkeleton";

const TimerClient = dynamic(() => import("./TimerClientComponent"), {
  loading: () => <PageSkeleton variant="simple" />,
});

export const metadata = {
  title: "Focus Timer",
  description: "Study with the Pomodoro technique to stay productive.",
};

export default function TimerPage() {
  return (
    <Suspense fallback={<PageSkeleton variant="simple" />}>
      <TimerClient />
    </Suspense>
  );
}
