/**
 * Prefer home-server /v1 routes; fall back to current Vercel /api routes.
 * An empty home index or an unreachable box falls through to Vercel.
 */

import { authFetch } from "@/lib/authFetch";
import { legacyPlannerEnabled } from "@/lib/legacyWorkspace";
import { utilityFetch } from "@/lib/utilityServer";
import type { RAGSearchResult } from "@/lib/ragSearch";

function stripJsonFence(text: string): string {
  return text.replace(/```json|```/g, "").trim();
}

function nonEmptyArray(value: unknown): value is unknown[] {
  return Array.isArray(value) && value.length > 0;
}

function quizCorrectIndex(
  item: Record<string, unknown>,
  options: string[],
): number {
  const raw = item.correctIndex ?? item.correct_index;
  const n = typeof raw === "number" ? raw : Number(raw);
  if (Number.isFinite(n) && n >= 0 && n < options.length) return n;
  const answer = String(item.a || item.answer || "").trim();
  if (answer) {
    const match = options.findIndex(
      (opt) => opt.trim().toLowerCase() === answer.toLowerCase(),
    );
    if (match >= 0) return match;
  }
  return 0;
}

export async function homeOrVercelSearch(params: {
  q: string;
  year: string;
  branch: string;
  semester: number;
  signal?: AbortSignal;
}): Promise<RAGSearchResult[]> {
  const qs = new URLSearchParams({
    q: params.q,
    year: params.year,
    branch: params.branch,
    semester: String(params.semester),
  });

  const home = await utilityFetch(`/v1/search?${qs.toString()}`, {
    timeoutMs: 15_000,
    signal: params.signal,
  });
  if (home?.ok) {
    const data = (await home.json()) as {
      results?: RAGSearchResult[];
      sources?: Array<{
        resourceId?: string;
        title?: string;
        text?: string;
        sectionLabel?: string | null;
      }>;
    };
    if (nonEmptyArray(data.results)) {
      return data.results as RAGSearchResult[];
    }
    if (nonEmptyArray(data.sources)) {
      return data.sources.map((s) => ({
        resource_id: s.resourceId,
        title: s.title || "Resource",
        subject_name: "",
        snippet: (s.text || "").slice(0, 400),
        section_label: s.sectionLabel ?? undefined,
      }));
    }
    // The home index now holds PDF text too, so an empty answer is a real miss.
    return [];
  }

  const res = await authFetch(`/api/search?${qs.toString()}`, {
    signal: params.signal,
  });
  if (!res.ok) return [];
  const data = (await res.json()) as { results?: RAGSearchResult[] };
  return data.results || [];
}

export type StudyRequest = {
  type: "flashcards" | "quiz" | "pyq";
  topic: string;
  context?: {
    academicYear?: string;
    branch?: string;
    semester?: number;
    subjects?: string[];
  };
};

export async function homeOrVercelStudy(
  body: StudyRequest,
): Promise<Record<string, unknown>> {
  const home = await utilityFetch("/v1/study", {
    method: "POST",
    body: {
      mode: body.type === "pyq" ? "pyq" : body.type === "quiz" ? "quiz" : "flashcards",
      query: body.topic,
      academicYear: body.context?.academicYear,
      branch: body.context?.branch,
      semester: body.context?.semester,
      type: body.type,
      topic: body.topic,
      context: body.context,
    },
    timeoutMs: 60_000,
  });

  if (home?.ok) {
    const data = (await home.json()) as {
      flashcards?: unknown;
      quiz?: unknown;
      text?: string;
      error?: string;
    };
    if (nonEmptyArray(data.flashcards) || nonEmptyArray(data.quiz)) {
      return data as Record<string, unknown>;
    }
    if (typeof data.text === "string" && data.text.trim()) {
      try {
        const parsed = JSON.parse(stripJsonFence(data.text)) as {
          items?: Array<Record<string, unknown>>;
          flashcards?: unknown;
          quiz?: unknown;
        };
        if (nonEmptyArray(parsed.flashcards) || nonEmptyArray(parsed.quiz)) {
          return parsed as Record<string, unknown>;
        }
        if (nonEmptyArray(parsed.items)) {
          if (body.type === "quiz") {
            return {
              quiz: parsed.items.map((item, i) => {
                const rawOpts = item.options;
                const options = Array.isArray(rawOpts)
                  ? rawOpts.map(String)
                  : [String(item.a || item.answer || "-")];
                return {
                  id: String(i + 1),
                  question: String(item.q || item.question || ""),
                  options,
                  correctIndex: quizCorrectIndex(item, options),
                  explanation: String(item.a || item.answer || ""),
                  citations: [],
                };
              }),
            };
          }
          return {
            flashcards: parsed.items.map((item, i) => ({
              id: String(i + 1),
              question: String(item.front || item.q || item.question || ""),
              answer: String(item.back || item.a || item.answer || ""),
            })),
          };
        }
      } catch {
        /* fall through to Vercel */
      }
    }
  }

  const res = await authFetch("/api/study", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  // A platform timeout answers with HTML, not JSON.
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    return {
      error:
        typeof data.error === "string"
          ? data.error
          : "Failed to generate study material",
    };
  }
  return data;
}

export async function homeOrVercelSummarize(
  resourceId: string,
  signal?: AbortSignal,
): Promise<{ summary?: string; error?: string; ok: boolean }> {
  const home = await utilityFetch(
    `/v1/resources/${encodeURIComponent(resourceId)}/summarize`,
    { timeoutMs: 60_000, signal },
  );
  if (home) {
    const data = (await home.json().catch(() => ({}))) as { summary?: string; error?: string };
    if (home.ok && data.summary) {
      return { summary: data.summary, ok: true };
    }
    // 404 (no indexed text) and a sick server both fall through to Vercel.
    if (!home.ok && home.status !== 404 && home.status < 500) {
      return { error: data.error || "Failed to generate summary", ok: false };
    }
  }

  const res = await authFetch(`/api/resources/summarize?id=${resourceId}`, {
    signal,
  });
  const data = (await res.json().catch(() => ({}))) as { summary?: string; error?: string };
  if (!res.ok) {
    return { error: data.error || "Failed to generate summary", ok: false };
  }
  return { summary: data.summary, ok: true };
}

export function homePayloadIsEmpty(path: string, data: unknown): boolean {
  if (!data || typeof data !== "object") return true;
  const row = data as Record<string, unknown>;
  if (path.startsWith("/v1/qa/questions") && Array.isArray(row.questions)) {
    return row.questions.length === 0;
  }
  if (path === "/v1/qa/saved" && Array.isArray(row.questions)) {
    return row.questions.length === 0;
  }
  if (path === "/v1/clipboard") return row.updated_at == null;
  if (path.startsWith("/v1/planner") && !path.includes("presence")) {
    return row.plan == null;
  }
  if (path === "/v1/community-decks" && Array.isArray(row.decks)) {
    return row.decks.length === 0;
  }
  if (path === "/v1/srs") return row.updated_at == null;
  return false;
}

/**
 * JSON call that tries the home server, then the matching Vercel route.
 * `vercelPath` is the current `/api/...` path.
 */
export async function homeOrVercelJson(
  vercelPath: string,
  init: { method?: string; body?: unknown; timeoutMs?: number; signal?: AbortSignal; expectedUid?: string } = {},
): Promise<Response> {
  const method = (init.method || (init.body !== undefined ? "POST" : "GET")).toUpperCase();
  const homePath = vercelPath.replace(/^\/api/, "/v1");
  const home = await utilityFetch(homePath, {
    method,
    body: init.body,
    timeoutMs: init.timeoutMs ?? 20_000,
    signal: init.signal,
    expectedUid: init.expectedUid,
  });
  const write = method !== "GET" && method !== "HEAD";
  if (!legacyPlannerEnabled && /^\/v1\/planner(?:[/?]|$)/.test(homePath)) {
    return home ?? Response.json({ error: "Planner is unavailable. Try again when connected." }, { status: 503 });
  }
  // A 404 means Kuro did not find the requested record. Preserve the legacy
  // path until the data is reconciled. A timeout or server error is ambiguous.
  if (write && home?.status !== 404) {
    return home ?? Response.json({ error: "The server is unavailable. Try again when connected." }, { status: 503 });
  }
  if (home?.ok && method === "GET") {
    // Read-only compatibility until each existing collection is reconciled.
    const data = await home.clone().json().catch(() => null);
    if (!homePayloadIsEmpty(homePath.split("?")[0] || homePath, data)) return home;
  } else if (home && (home.ok || [400, 401, 403, 413, 429].includes(home.status))) {
    return home;
  }
  return authFetch(vercelPath, {
    method,
    signal: init.signal,
    expectedUid: init.expectedUid,
    headers: init.body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
}

/** Doubt board: home when it has rows, otherwise the Firestore API. */
export async function qaFetch(vercelPath: string, init?: RequestInit): Promise<Response> {
  const method = init?.method || "GET";
  let body: unknown;
  if (typeof init?.body === "string") {
    try {
      body = JSON.parse(init.body);
    } catch {
      body = undefined;
    }
  }
  return homeOrVercelJson(vercelPath, { method, body, signal: init?.signal ?? undefined });
}

/** Heatmap counts: home logs → date→count, else Vercel /api/activity. */
export async function homeOrVercelActivityCounts(
  idToken: string,
): Promise<Record<string, number>> {
  const home = await utilityFetch("/v1/activity", { timeoutMs: 10_000 });
  if (home?.ok) {
    const data = (await home.json()) as {
      counts?: Record<string, number>;
      logs?: Array<{ loggedDate: string; count: number }>;
    };
    if (data.counts && typeof data.counts === "object") {
      return data.counts;
    }
    const counts: Record<string, number> = {};
    for (const log of data.logs || []) {
      const date = log.loggedDate;
      const n = Number(log.count) || 0;
      if (!date || n <= 0) continue;
      counts[date] = (counts[date] || 0) + n;
    }
    return counts;
  }

  const res = await fetch("/api/activity", {
    headers: { Authorization: `Bearer ${idToken}` },
  });
  if (!res.ok) throw new Error(await res.text());
  const data = (await res.json()) as { counts?: Record<string, number> };
  return data.counts && typeof data.counts === "object" ? data.counts : {};
}
