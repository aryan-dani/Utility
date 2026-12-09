"use client";

import PageSkeleton from "@/components/PageSkeleton";
import ResourcesClient from "@/components/ResourcesClient";
import { useIsClient } from "@/lib/clientHooks";

/**
 * The static resources page is the split skeleton. The vault reads session
 * cache on its first render, so hydrating it over that skeleton throws
 * React #418. Mount the vault only after hydration.
 */
export default function ResourcesGate() {
  const ready = useIsClient();
  if (!ready) return <PageSkeleton variant="split" />;
  return <ResourcesClient />;
}
