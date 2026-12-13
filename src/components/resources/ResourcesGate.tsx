"use client";

import { useEffect } from "react";
import PageSkeleton from "@/components/PageSkeleton";
import ResourcesClient from "@/components/ResourcesClient";
import { useIsClient } from "@/lib/clientHooks";
import { loadWorkspaceResources } from "@/lib/useWorkspaceResources";
import { readStoredWorkspace, resolveWorkspace } from "@/lib/workspace";

/**
 * The static resources page is the split skeleton. The vault reads session
 * cache on its first render, so hydrating it over that skeleton throws
 * React #418. Mount the vault only after hydration.
 */
export default function ResourcesGate() {
  const ready = useIsClient();
  useEffect(() => {
    if (navigator.onLine === false) return;
    const params = new URLSearchParams(window.location.search);
    const scope = resolveWorkspace({
      year: params.get("year"), branch: params.get("branch"), semester: params.get("semester"),
    }, readStoredWorkspace());
    void loadWorkspaceResources(scope.academicYear, scope.branch, scope.semester).catch(() => {});
  }, []);
  if (!ready) return <PageSkeleton variant="split" />;
  return <ResourcesClient />;
}
