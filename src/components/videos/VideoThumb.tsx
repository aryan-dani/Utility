"use client";

import { useState } from "react";
import { thumbSources } from "@/lib/videoThumbs";

/** A windowed card remounts on scroll, so a missing size is remembered instead of re-requested. */
const missingSizes = new Map<string, number>();

export function VideoThumb({
  youtubeId,
  fallback,
  priority = false,
}: {
  youtubeId: string;
  fallback: string;
  priority?: boolean;
}) {
  const [step, setStep] = useState(() => missingSizes.get(youtubeId) ?? 0);
  const sources = thumbSources(youtubeId, fallback);
  const source = sources[Math.min(step, sources.length - 1)];
  const next = () => {
    if (step >= sources.length - 1) return;
    missingSizes.set(youtubeId, step + 1);
    setStep(step + 1);
  };

  return (
    <div className="overflow-hidden rounded-xl bg-surface">
      {/* Browser loads i.ytimg.com directly, sized for the screen's pixel density. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={source.src}
        srcSet={source.srcSet}
        alt=""
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : "auto"}
        decoding="async"
        className="aspect-video w-full object-cover"
        onLoad={(event) => {
          // A missing size answers 404 with a 120px grey image, which still fires load.
          const width = event.currentTarget.naturalWidth;
          if (width > 0 && width < 200) next();
        }}
        onError={next}
      />
    </div>
  );
}
