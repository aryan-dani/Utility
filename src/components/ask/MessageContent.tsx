"use client";

import dynamic from "next/dynamic";
import { memo } from "react";
import type { RetrievalSource } from "@/lib/rag/types";

const LazyMarkdownRenderer = dynamic(
  () => import("@/components/ask/MarkdownRenderer").then((m) => m.MarkdownRenderer),
  { ssr: false },
);

/** Close an unclosed fenced code block so streaming markdown does not swallow the rest of the reply. */
function stabilizeStreamingMarkdown(content: string): string {
  const fenceCount = content.match(/```/g)?.length ?? 0;
  if (fenceCount % 2 === 1) {
    return `${content}\n\`\`\``;
  }
  return content;
}

export const MessageContent = memo(function MessageContent({
  content,
  showCursor,
  onCitationClick,
  sources,
}: {
  content: string;
  showCursor?: boolean;
  onCitationClick?: (marker: string) => void;
  sources?: RetrievalSource[];
}) {
  const markdown = showCursor ? stabilizeStreamingMarkdown(content) : content;

  return (
    <div className="prose prose-sm dark:prose-invert max-w-none prose-p:leading-relaxed prose-pre:bg-surface prose-pre:border prose-pre:border-border prose-pre:rounded-xl prose-code:text-primary prose-code:bg-primary/5 prose-code:px-1 prose-code:py-0.5 prose-code:rounded prose-code:before:content-none prose-code:after:content-none">
      <LazyMarkdownRenderer
        markdown={markdown}
        onCitationClick={onCitationClick}
        sources={sources}
      />
      {showCursor ? (
        <span
          className="inline-block w-[2px] h-[1em] ml-0.5 align-text-bottom bg-foreground animate-pulse"
          aria-hidden
        />
      ) : null}
    </div>
  );
});
