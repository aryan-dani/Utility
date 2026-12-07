import { Suspense } from "react";
import nextDynamic from "next/dynamic";
import PageSkeleton from "@/components/PageSkeleton";

const VideosClient = nextDynamic(() => import("@/components/videos/VideosClient"), {
  ssr: false,
  loading: () => <PageSkeleton variant="list" />,
});

export const revalidate = 86400;
export const dynamic = "force-static";

export default function VideosPage() {
  return (
    <Suspense fallback={<PageSkeleton variant="list" />}>
      <VideosClient />
    </Suspense>
  );
}
