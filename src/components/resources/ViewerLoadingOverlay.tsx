"use client";

import { ExternalLink } from "lucide-react";
import { m as motion } from "framer-motion";
import { useMotionSafe } from "@/lib/motion";

export function ViewerLoadingOverlay({
  label,
  loadError,
  fallbackUrl,
}: {
  label: string;
  loadError: boolean;
  fallbackUrl: string;
}) {
  const motionSafe = useMotionSafe();

  return (
    <motion.div {...motionSafe.fade} className="absolute inset-0 flex flex-col items-center justify-between p-8 bg-background z-20">
      <div className="w-full flex-1 flex flex-col gap-6 mt-12 max-w-4xl mx-auto">
        <div className="skeleton h-8 rounded-lg w-1/3" />
        <div className="skeleton h-4 rounded-lg w-full" />
        <div className="skeleton h-4 rounded-lg w-5/6" />
        <div className="skeleton h-4 rounded-lg w-4/5" />
        <div className="flex-1 min-h-[200px] border border-border/40 rounded-xl p-6 flex flex-col gap-4">
          <div className="skeleton h-6 rounded-lg w-1/4" />
          <div className="skeleton h-40 rounded-lg w-full" />
          <div className="skeleton h-4 rounded-lg w-3/4" />
          <div className="skeleton h-4 rounded-lg w-1/2" />
        </div>
      </div>

      <div className="w-full text-center pb-8 flex flex-col items-center gap-3">
        <span className="loading-orb" aria-hidden />
        <p className="text-sm font-medium text-foreground/75 mt-2 tracking-wide">
          {label}
        </p>
        {loadError && (
          <motion.div
            {...motionSafe.fade}
            className="text-xs text-muted flex flex-col items-center gap-1.5 mt-2"
          >
            <span>Having trouble loading?</span>
            <a
              href={fallbackUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-foreground underline underline-offset-4 hover:text-muted transition-colors font-bold inline-flex items-center gap-1"
            >
              Open directly <ExternalLink className="h-3 w-3 inline" />
            </a>
          </motion.div>
        )}
      </div>
    </motion.div>
  );
}
