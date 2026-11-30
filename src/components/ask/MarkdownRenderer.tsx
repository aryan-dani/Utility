"use client";

import {
  Children,
  cloneElement,
  isValidElement,
  useMemo,
  type ComponentPropsWithoutRef,
  type ReactElement,
  type ReactNode,
} from "react";
import ReactMarkdown from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import "katex/dist/katex.min.css";
import { CopyButton } from "@/components/ask/AskActions";
import { renderWithCitations } from "@/components/ask/SourceCard";
import { normalizeMathDelimiters } from "@/lib/markdownMath";
import type { RetrievalSource } from "@/lib/rag/types";

type MarkdownCodeProps = ComponentPropsWithoutRef<"code"> & { inline?: boolean };

function injectCitationChips(
  children: ReactNode,
  onCitationClick?: (marker: string) => void,
  sources?: RetrievalSource[],
): ReactNode {
  if (!onCitationClick && !sources?.length) return children;
  return Children.map(children, (child) => {
    if (typeof child === "string") {
      return <>{renderWithCitations(child, onCitationClick, sources)}</>;
    }
    if (
      isValidElement(child) &&
      (child as ReactElement<{ children?: ReactNode; className?: string }>).props.children != null
    ) {
      const el = child as ReactElement<{ children?: ReactNode; className?: string }>;
      // Never rewrite text inside KaTeX math trees.
      if (typeof el.props.className === "string" && el.props.className.includes("katex")) {
        return child;
      }
      return cloneElement(el, {
        children: injectCitationChips(el.props.children, onCitationClick, sources),
      });
    }
    return child;
  });
}

export function MarkdownRenderer({
  markdown,
  onCitationClick,
  sources,
}: {
  markdown: string;
  onCitationClick?: (marker: string) => void;
  sources?: RetrievalSource[];
}) {
  const markdownComponents = useMemo(
    () => ({
      pre: ({ children }: { children?: ReactNode }) => (
        <div className="relative group my-4">{children}</div>
      ),
      code: ({ inline, className, children, ...props }: MarkdownCodeProps) => {
        const match = /language-(\w+)/.exec(className || "");
        const lang = match ? match[1] : "";
        const code = String(children).replace(/\n$/, "");

        if (!inline && match) {
          return (
            <div className="rounded-xl overflow-hidden border border-border">
              <div className="flex items-center justify-between px-3 py-1.5 bg-surface-hover border-b border-border text-[10px] font-mono text-muted uppercase tracking-wider">
                {lang}
                <CopyButton text={code} />
              </div>
              <pre className="p-3 bg-surface overflow-x-auto m-0">
                <code className="text-xs font-mono text-foreground whitespace-pre">
                  {code}
                </code>
              </pre>
            </div>
          );
        }
        return (
          <code className={className} {...props}>
            {children}
          </code>
        );
      },
      p: ({ children }: { children?: ReactNode }) => (
        <p>{injectCitationChips(children, onCitationClick, sources)}</p>
      ),
      li: ({ children }: { children?: ReactNode }) => (
        <li>{injectCitationChips(children, onCitationClick, sources)}</li>
      ),
      td: ({ children }: { children?: ReactNode }) => (
        <td className="px-4 py-3 text-xs text-foreground/75 border-b border-border/40 font-semibold leading-relaxed">
          {injectCitationChips(children, onCitationClick, sources)}
        </td>
      ),
      table: ({ children }: { children?: ReactNode }) => (
        <div className="overflow-x-auto my-6 border border-border bg-card shadow-sm rounded-xl">
          <table className="min-w-full divide-y divide-border/60 text-xs">
            {children}
          </table>
        </div>
      ),
      thead: ({ children }: { children?: ReactNode }) => (
        <thead className="bg-surface/50 font-bold uppercase tracking-wider text-muted">
          {children}
        </thead>
      ),
      th: ({ children }: { children?: ReactNode }) => (
        <th className="px-4 py-3.5 text-left text-xs font-bold text-foreground/85 border-b border-border/60">
          {children}
        </th>
      ),
      tr: ({ children }: { children?: ReactNode }) => (
        <tr className="hover:bg-surface/20 transition-colors">{children}</tr>
      ),
    }),
    [onCitationClick, sources],
  );

  const normalized = useMemo(() => normalizeMathDelimiters(markdown), [markdown]);

  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm, remarkMath]}
      rehypePlugins={[rehypeKatex]}
      components={markdownComponents}
    >
      {normalized}
    </ReactMarkdown>
  );
}
