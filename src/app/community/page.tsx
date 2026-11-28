import { Suspense } from "react";
import dynamic from "next/dynamic";
import PageSkeleton from "@/components/PageSkeleton";

const CommunityClient = dynamic(() => import("./CommunityClient"), {
  loading: () => <PageSkeleton variant="list" />,
});

export const revalidate = 86400;

export default function CommunityPage() {
  return (
    <Suspense fallback={<PageSkeleton variant="list" />}>
      <CommunityClient initialDecks={[]} />
    </Suspense>
  );
}
