import type { UIMessage } from "ai";
import { generateId } from "@/lib/id";
import type { RetrievalSource } from "@/lib/rag/types";

export type AskTab = "chat" | "flashcards" | "quiz";
export type AnswerMode = "quick" | "exam" | "quiz";

export const ASK_TAB_OPTIONS: { value: AskTab; label: string }[] = [
  { value: "chat", label: "Chat" },
  { value: "flashcards", label: "Flashcards" },
  { value: "quiz", label: "Quiz" },
];

/** Shared height so sidebar + chat toolbars share one baseline. */
export const ASK_CHROME_ROW =
  "h-11 shrink-0 border-b border-border flex items-center px-3 sm:px-4 gap-2";

/** Legacy persisted messages may include a plain `content` field. */
export type ChatMessage = UIMessage & { content?: string };

export interface MessageSourcesEntry {
  sources: RetrievalSource[];
  widened?: boolean;
}

export interface ChatSession {
  id: string;
  title: string;
  messages: ChatMessage[];
  createdAt: string;
  sourcesByMessageId?: Record<string, MessageSourcesEntry>;
}

export interface Flashcard {
  id: string;
  question: string;
  answer: string;
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  citations?: string[];
}

export interface SpeechRecognitionResultItem {
  transcript: string;
}

export interface SpeechRecognitionResult {
  0: SpeechRecognitionResultItem;
  length: number;
}

export interface SpeechRecognitionResultList {
  0: SpeechRecognitionResult;
  length: number;
}

export interface SpeechRecognitionEvent extends Event {
  results: SpeechRecognitionResultList;
}

export interface SpeechRecognition extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onstart: ((this: SpeechRecognition, ev: Event) => void) | null;
  onend: ((this: SpeechRecognition, ev: Event) => void) | null;
  onresult: ((this: SpeechRecognition, ev: SpeechRecognitionEvent) => void) | null;
  onerror: ((this: SpeechRecognition, ev: Event) => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

export interface SpeechRecognitionWindow extends Window {
  SpeechRecognition?: new () => SpeechRecognition;
  webkitSpeechRecognition?: new () => SpeechRecognition;
}

export const SUGGESTED_PROMPTS = [
  "Explain overfitting vs underfitting in Machine Learning with examples",
  "How do Graph Neural Networks embed nodes? Keep it exam-oriented.",
  "Walk through Matplotlib vs Seaborn for a DVP dashboard assignment",
  "Compare FCFS, SJF, and Round Robin OS scheduling with a small table",
  "Create 10 flashcards on OS deadlock prevention and Banker’s algorithm",
  "Outline UI/UX heuristic evaluation steps for a Sem 5 mini-project",
];

const SESSIONS_STORAGE_KEY = "utility_chat_sessions";

export function getMessageContent(m: ChatMessage): string {
  if (m.content) return m.content;
  if (m.parts && Array.isArray(m.parts)) {
    return m.parts.map((p) => (p.type === "text" ? p.text : "")).join("\n");
  }
  return "";
}

export function createInitialChatSession(): ChatSession {
  return {
    id: generateId(),
    title: "New Chat",
    messages: [],
    createdAt: new Date().toISOString(),
  };
}

export function loadChatSessionsFromStorage(): {
  sessions: ChatSession[];
  activeSessionId: string;
} {
  try {
    const saved = localStorage.getItem(SESSIONS_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved) as ChatSession[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return { sessions: parsed, activeSessionId: parsed[0].id };
      }
    }
  } catch (e) {
    console.error("Failed to parse chat sessions", e);
  }
  const session = createInitialChatSession();
  return { sessions: [session], activeSessionId: session.id };
}

export function saveChatSessionsToStorage(sessions: ChatSession[]): void {
  try {
    localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(sessions));
  } catch {
    /* ignore storage quota errors */
  }
}
