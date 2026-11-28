import { pageFromSectionLabel } from "@/lib/resourceUrl";
import type { RetrievalSource } from "@/lib/rag/types";

export type CompanionTurn = {
  role: "user" | "assistant";
  text: string;
  sources?: RetrievalSource[];
};

function slideNumber(label: string | undefined): number | null {
  if (!label) return null;
  const match = label.match(/slide\s*(\d+)/i);
  if (!match) return null;
  const page = Number(match[1]);
  return Number.isFinite(page) && page > 0 ? page : null;
}

export function pageOf(source: RetrievalSource): number | null {
  return (
    pageFromSectionLabel(source.section_label) ??
    pageFromSectionLabel(source.heading) ??
    slideNumber(source.section_label) ??
    slideNumber(source.heading)
  );
}

export async function readGroundedReply(res: Response): Promise<CompanionTurn> {
  const reader = res.body?.getReader();
  if (!reader) return { role: "assistant", text: "" };
  const decoder = new TextDecoder();
  let buffer = "";
  let text = "";
  let sources: RetrievalSource[] = [];
  const applyLine = (line: string) => {
    const trimmed = line.trim();
    if (!trimmed.startsWith("data:")) return;
    const payload = trimmed.slice(5).trim();
    if (!payload || payload === "[DONE]") return;
    try {
      const event = JSON.parse(payload) as {
        type?: string;
        delta?: string;
        data?: RetrievalSource[];
      };
      if (event.type === "text-delta" && event.delta) text += event.delta;
      if (event.type === "data-sources" && Array.isArray(event.data)) {
        sources = event.data;
      }
    } catch {
      /* partial frame */
    }
  };

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() || "";
    for (const line of lines) applyLine(line);
  }
  if (buffer.trim()) applyLine(buffer);
  return { role: "assistant", text, sources };
}
