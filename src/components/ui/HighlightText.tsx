"use client";

import { memo, useMemo } from "react";

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export const HighlightText = memo(function HighlightText({
  text,
  query,
  className,
  markClassName = "bg-foreground/15 text-foreground rounded-[2px] px-0.5 font-semibold",
}: {
  text: string;
  query: string;
  className?: string;
  markClassName?: string;
}) {
  const parts = useMemo(() => {
    const trimmed = query.trim();
    if (!trimmed || !text) return null;
    const escaped = escapeRegExp(trimmed);
    const splitter = new RegExp(`(${escaped})`, "gi");
    const matcher = new RegExp(`^${escaped}$`, "i");
    return text.split(splitter).map((part) => ({
      part,
      match: matcher.test(part),
    }));
  }, [text, query]);

  if (!parts) {
    return className ? <span className={className}>{text}</span> : <>{text}</>;
  }

  const content = parts.map((item, i) =>
    item.match ? (
      <mark key={i} className={markClassName}>
        {item.part}
      </mark>
    ) : (
      item.part
    ),
  );

  return className ? <span className={className}>{content}</span> : <>{content}</>;
});
