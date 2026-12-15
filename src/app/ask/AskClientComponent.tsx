"use client";

import dynamic from "next/dynamic";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import AcademicBreadcrumb from "@/components/AcademicBreadcrumb";
import { NeedsConnection, useOnline } from "@/components/NeedsConnection";
import { ButtonLink } from "@/components/ui/ButtonLink";
import { PageShell } from "@/components/ui/LayoutPrimitives";
import { Segmented } from "@/components/ui/Segmented";
import { AskChatTab } from "@/components/ask/AskChatTab";
import { AskFlashcardsTab } from "@/components/ask/AskFlashcardsTab";
import { AskQuizTab } from "@/components/ask/AskQuizTab";
import { stripInvalidCitations, validMarkerSet } from "@/lib/agent/router";
import { logActivity } from "@/lib/activity";
import { titleFromFirstMessage } from "@/lib/ask/chatTitle";
import {
  ASK_TAB_OPTIONS,
  getMessageContent,
  loadChatSessionsFromStorage,
  saveChatSessionsToStorage,
  type AnswerMode,
  type AskTab,
  type ChatMessage,
  type ChatSession,
  type Flashcard,
  type MessageSourcesEntry,
  type QuizQuestion,
} from "@/lib/ask/types";
import { authFetch, getAuthHeaders } from "@/lib/authFetch";
import { auth } from "@/lib/firebase/auth";
import { homeOrVercelJson, homeOrVercelStudy } from "@/lib/homeApi";
import { generateId } from "@/lib/id";
import type { RetrievalSource } from "@/lib/rag/types";
import { buildResourcesHref, pageFromSectionLabel } from "@/lib/resourceUrl";
import { notify } from "@/lib/toast";
import { useWorkspaceResources } from "@/lib/useWorkspaceResources";
import { groundedChatFetch } from "@/lib/utilityServer";
import { useAcademicStore } from "@/store/academicStore";

const ReportResponseModal = dynamic(
  () =>
    import("@/components/ask/ReportResponseModal").then((m) => m.ReportResponseModal),
  { ssr: false },
);

const EMPTY_MESSAGES: ChatMessage[] = [];
const EMPTY_SOURCES_RECORD: Record<string, MessageSourcesEntry> = {};

export default function AskClient() {
  const online = useOnline();
  const academicYear = useAcademicStore((s) => s.academicYear);
  const branch = useAcademicStore((s) => s.branch);
  const semester = useAcademicStore((s) => s.semester);
  const { resources, subjects } = useWorkspaceResources();

  const [activeTab, setActiveTab] = useState<AskTab>("chat");
  const searchParams = useSearchParams();
  const router = useRouter();

  const [selectedResourceId, setSelectedResourceId] = useState<string>("all");
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [sessionsReady, setSessionsReady] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportText, setReportText] = useState("");
  const [reportReason, setReportReason] = useState("inaccurate");
  const [reportSending, setReportSending] = useState(false);
  const [answerMode, setAnswerMode] = useState<AnswerMode>("quick");
  const [externalPrompt, setExternalPrompt] = useState<{
    nonce: number;
    text: string;
  } | null>(null);

  const [flashcardTopic, setFlashcardTopic] = useState("");
  const [flashcards, setFlashcards] = useState<Flashcard[]>([]);
  const [isGeneratingFlashcards, setIsGeneratingFlashcards] = useState(false);
  const [isPublishingDeck, setIsPublishingDeck] = useState(false);
  const [publishedDeck, setPublishedDeck] = useState(false);

  const [quizTopic, setQuizTopic] = useState("");
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([]);
  const [isGeneratingQuiz, setIsGeneratingQuiz] = useState(false);

  const [liveAssistantSources, setLiveAssistantSources] = useState<RetrievalSource[]>([]);
  const [liveScopeWidened, setLiveScopeWidened] = useState(false);
  const liveSourcesRef = useRef<{
    sources: RetrievalSource[];
    widened: boolean;
  }>({ sources: [], widened: false });

  const focusOptions = useMemo(
    () => [
      { value: "all" as const, label: "Entire Library (RAG Search)" },
      ...resources.map((res) => ({
        value: res.id,
        label: res.title,
      })),
    ],
    [resources],
  );

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const loaded = loadChatSessionsFromStorage();
      setSessions(loaded.sessions);
      setActiveSessionId(loaded.activeSessionId);
      setSessionsReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const apply = () => setSidebarOpen(mq.matches);
    queueMicrotask(apply);
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  const chatBody = useMemo(
    () => ({
      context: {
        academicYear,
        branch,
        semester,
        subjects,
        resourceId: selectedResourceId !== "all" ? selectedResourceId : undefined,
        answerMode,
      },
    }),
    [academicYear, branch, semester, subjects, selectedResourceId, answerMode],
  );

  const chatTransport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/chat",
        headers: async (): Promise<Record<string, string>> => getAuthHeaders(),
        body: chatBody,
        fetch: groundedChatFetch,
      }),
    [chatBody],
  );

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) ?? null,
    [sessions, activeSessionId],
  );

  const initialMessages = useMemo(
    () => activeSession?.messages ?? EMPTY_MESSAGES,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only re-seed when switching session ID
    [activeSessionId],
  );

  const { messages = [], sendMessage, regenerate, status, setMessages, stop } = useChat({
    id: activeSessionId || undefined,
    messages: initialMessages,
    transport: chatTransport,
    onData: (dataPart: { type?: string; data?: unknown }) => {
      if (dataPart?.type === "data-sources" && Array.isArray(dataPart.data)) {
        const nextSources = dataPart.data as RetrievalSource[];
        liveSourcesRef.current.sources = nextSources;
        setLiveAssistantSources(nextSources);
      }
      if (dataPart?.type === "data-scope") {
        const scope = dataPart.data as { widened?: boolean };
        const widened = Boolean(scope?.widened);
        liveSourcesRef.current.widened = widened;
        setLiveScopeWidened(widened);
      }
    },
  });

  const isLoading = status === "submitted" || status === "streaming";
  const lastScrubbedMsgRef = useRef<string | null>(null);
  const lastPersistedKeyRef = useRef<string>("");

  // Bind received stream sources permanently onto the finished assistant message and scrub invalid citations
  useEffect(() => {
    if (status !== "ready" || messages.length === 0) return;
    const last = messages[messages.length - 1] as ChatMessage;
    if (last?.role !== "assistant") return;
    const msgId = last.id || String(messages.length);
    if (lastScrubbedMsgRef.current === msgId) return;
    lastScrubbedMsgRef.current = msgId;

    const currentSources = liveSourcesRef.current.sources;
    const currentWidened = liveSourcesRef.current.widened;
    const markers = validMarkerSet(currentSources);
    const scrubPartText = (text: string) => stripInvalidCitations(text, markers);

    if (currentSources.length > 0 && activeSessionId) {
      queueMicrotask(() => {
        setSessions((prev) => {
          const updated = prev.map((s) => {
            if (s.id !== activeSessionId) return s;
            return {
              ...s,
              sourcesByMessageId: {
                ...(s.sourcesByMessageId || {}),
                [msgId]: { sources: currentSources, widened: currentWidened },
              },
            };
          });
          saveChatSessionsToStorage(updated);
          return updated;
        });
      });
    }

    if (Array.isArray(last.parts)) {
      let changed = false;
      const nextParts = last.parts.map((p) => {
        if (p?.type === "text" && typeof p.text === "string") {
          const cleaned = scrubPartText(p.text);
          if (cleaned !== p.text) {
            changed = true;
            return { ...p, text: cleaned };
          }
        }
        return p;
      });
      if (changed) {
        setMessages((prev) => {
          const copy = [...prev];
          copy[copy.length - 1] = {
            ...copy[copy.length - 1],
            parts: nextParts as ChatMessage["parts"],
          };
          return copy;
        });
      }
    } else if (typeof last.content === "string") {
      const cleaned = scrubPartText(last.content);
      if (cleaned !== last.content) {
        setMessages((prev) => {
          const copy = [...prev];
          copy[copy.length - 1] = { ...copy[copy.length - 1], content: cleaned };
          return copy;
        });
      }
    }
  }, [activeSessionId, messages, setMessages, status]);

  const buildMergedSessions = useCallback(
    (baseSessions: ChatSession[]): ChatSession[] => {
      if (!activeSessionId) return baseSessions;
      return baseSessions.map((s) => {
        if (s.id !== activeSessionId) return s;
        let title = s.title;
        if (title === "New Chat" && messages.length > 0) {
          const firstUserMsg = messages.find((m) => m.role === "user");
          if (firstUserMsg) {
            const content = getMessageContent(firstUserMsg);
            if (content) title = titleFromFirstMessage(content);
          }
        }
        return { ...s, messages, title };
      });
    },
    [activeSessionId, messages],
  );

  // Persist completed messages without re-stringifying on every render
  useEffect(() => {
    if (!sessionsReady || !activeSessionId) return;
    if (status !== "ready" && status !== "error") return;
    const lastMsg = messages[messages.length - 1];
    const lastLen = lastMsg ? getMessageContent(lastMsg).length : 0;
    const persistKey = `${activeSessionId}:${messages.length}:${lastMsg?.id ?? ""}:${lastLen}`;
    if (persistKey === lastPersistedKeyRef.current) return;

    const currentSession = sessions.find((s) => s.id === activeSessionId);
    if (!currentSession) return;
    const prevLast = currentSession.messages[currentSession.messages.length - 1];
    const prevLen = prevLast ? getMessageContent(prevLast).length : 0;
    if (
      currentSession.messages.length === messages.length &&
      prevLast?.id === lastMsg?.id &&
      prevLen === lastLen
    ) {
      lastPersistedKeyRef.current = persistKey;
      return;
    }

    lastPersistedKeyRef.current = persistKey;
    const merged = buildMergedSessions(sessions);
    saveChatSessionsToStorage(merged);
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) setSessions(merged);
    });
    return () => {
      cancelled = true;
    };
  }, [activeSessionId, buildMergedSessions, messages, sessions, sessionsReady, status]);

  const displaySessions = useMemo(
    () =>
      activeSessionId && (status === "ready" || status === "error")
        ? buildMergedSessions(sessions)
        : sessions,
    [activeSessionId, buildMergedSessions, sessions, status],
  );

  const handleNewChat = useCallback(() => {
    const newSession: ChatSession = {
      id: generateId(),
      title: "New Chat",
      messages: [],
      createdAt: new Date().toISOString(),
    };
    const next = [newSession, ...sessions];
    setSessions(next);
    saveChatSessionsToStorage(next);
    liveSourcesRef.current = { sources: [], widened: false };
    setLiveAssistantSources([]);
    setLiveScopeWidened(false);
    setActiveSessionId(newSession.id);
  }, [sessions]);

  const handleDeleteSession = useCallback(
    (sessionId: string) => {
      const updated = sessions.filter((s) => s.id !== sessionId);
      if (updated.length > 0) {
        setSessions(updated);
        saveChatSessionsToStorage(updated);
        if (activeSessionId === sessionId) {
          setActiveSessionId(updated[0].id);
        }
      } else {
        const fresh: ChatSession = {
          id: generateId(),
          title: "New Chat",
          messages: [],
          createdAt: new Date().toISOString(),
        };
        setSessions([fresh]);
        saveChatSessionsToStorage([fresh]);
        setActiveSessionId(fresh.id);
      }
    },
    [activeSessionId, sessions],
  );

  const handleRenameSession = useCallback((sessionId: string, newTitle: string) => {
    setSessions((prev) => {
      const updated = prev.map((s) =>
        s.id === sessionId ? { ...s, title: newTitle } : s,
      );
      saveChatSessionsToStorage(updated);
      return updated;
    });
  }, []);

  const handleSwitchSession = useCallback(
    (sessionId: string) => {
      const merged = buildMergedSessions(sessions);
      setSessions(merged);
      saveChatSessionsToStorage(merged);
      if (merged.some((s) => s.id === sessionId)) {
        liveSourcesRef.current = { sources: [], widened: false };
        setLiveAssistantSources([]);
        setLiveScopeWidened(false);
        setActiveSessionId(sessionId);
      }
    },
    [buildMergedSessions, sessions],
  );

  // Sync URL query params (?tab=...&topic=...&prompt=...) safely inside an effect
  const searchParamsKey = searchParams.toString();
  const lastParamsKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (lastParamsKeyRef.current === searchParamsKey) return;
    lastParamsKeyRef.current = searchParamsKey;

    const tab = searchParams.get("tab");
    const topic = searchParams.get("topic");
    const prompt = searchParams.get("prompt");
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      if (tab === "flashcards" || tab === "quiz" || tab === "chat") {
        setActiveTab(tab);
      }
      if (topic) {
        if (tab === "flashcards") setFlashcardTopic(topic);
        else if (tab === "quiz") setQuizTopic(topic);
      }
      if (prompt && tab === "chat") {
        setExternalPrompt((prev) => ({ nonce: (prev?.nonce ?? 0) + 1, text: prompt }));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [searchParams, searchParamsKey]);

  // Keep the document viewport locked while the chat tab streams
  useEffect(() => {
    if (activeTab !== "chat") return;
    const { documentElement, body } = document;
    const prev = {
      htmlOverflow: documentElement.style.overflow,
      bodyOverflow: body.style.overflow,
      htmlOverscroll: documentElement.style.overscrollBehavior,
      bodyOverscroll: body.style.overscrollBehavior,
    };
    documentElement.style.overflow = "hidden";
    body.style.overflow = "hidden";
    documentElement.style.overscrollBehavior = "none";
    body.style.overscrollBehavior = "none";
    return () => {
      documentElement.style.overflow = prev.htmlOverflow;
      body.style.overflow = prev.bodyOverflow;
      documentElement.style.overscrollBehavior = prev.htmlOverscroll;
      body.style.overscrollBehavior = prev.bodyOverscroll;
    };
  }, [activeTab]);

  const handleSendMessage = useCallback(
    (text: string): boolean => {
      if (!text.trim() || isLoading) return false;
      if (!auth.currentUser) {
        notify.error("Please sign in to use Ask AI.");
        return false;
      }
      if (!navigator.onLine) {
        notify.error("Ask AI needs a connection.");
        return false;
      }
      // Pre-warm Markdown renderer chunk right as query dispatches
      void import("@/components/ask/MarkdownRenderer");
      liveSourcesRef.current = { sources: [], widened: false };
      setLiveAssistantSources([]);
      setLiveScopeWidened(false);
      sendMessage({ text });
      logActivity("ai_prompt", 1);
      return true;
    },
    [isLoading, sendMessage],
  );

  const handleRegenerate = useCallback(() => {
    liveSourcesRef.current = { sources: [], widened: false };
    setLiveAssistantSources([]);
    setLiveScopeWidened(false);
    regenerate();
  }, [regenerate]);

  const handleClearMessages = useCallback(() => {
    setMessages([]);
    liveSourcesRef.current = { sources: [], widened: false };
    setLiveAssistantSources([]);
    setLiveScopeWidened(false);
    if (activeSessionId) {
      setSessions((prev) => {
        const updated = prev.map((s) =>
          s.id === activeSessionId
            ? { ...s, messages: [], sourcesByMessageId: undefined }
            : s,
        );
        saveChatSessionsToStorage(updated);
        return updated;
      });
    }
  }, [activeSessionId, setMessages]);

  const openCitation = useCallback(
    (marker: string, messageSources?: RetrievalSource[]) => {
      const pool = messageSources ?? liveSourcesRef.current.sources;
      const normalized = `S${marker.replace(/^S/i, "")}`;
      const source = pool.find((s) => s.marker === marker || s.marker === normalized);
      if (!source?.resource_id) {
        notify.message("Source not available");
        return;
      }
      const page = pageFromSectionLabel(source.section_label);
      const href = buildResourcesHref({
        academicYear,
        branch,
        semester,
        subject: source.subject_name,
        view: source.resource_id,
        page,
      });
      router.push(href);
    },
    [academicYear, branch, router, semester],
  );

  const handleGenerateFlashcards = useCallback(
    async (e?: React.FormEvent) => {
      e?.preventDefault();
      if (!flashcardTopic.trim() || isGeneratingFlashcards) return;
      await Promise.resolve();
      setIsGeneratingFlashcards(true);
      setFlashcards([]);

      try {
        if (!auth.currentUser) {
          notify.error("Please sign in to generate flashcards.");
          return;
        }
        const data = await homeOrVercelStudy({
          type: "flashcards",
          topic: flashcardTopic,
          context: { academicYear, branch, semester, subjects },
        });
        if (Array.isArray(data.flashcards)) {
          setFlashcards(data.flashcards as Flashcard[]);
          logActivity("flashcard_generated", data.flashcards.length);
        }
      } catch (err) {
        console.error("Failed to generate flashcards:", err);
        notify.error("Failed to generate flashcards. Please try again.");
      } finally {
        setIsGeneratingFlashcards(false);
      }
    },
    [academicYear, branch, flashcardTopic, isGeneratingFlashcards, semester, subjects],
  );

  const handlePublishDeck = useCallback(async () => {
    if (flashcards.length === 0 || isPublishingDeck) return;
    setIsPublishingDeck(true);
    try {
      if (!auth.currentUser) {
        notify.error("Sign in to publish a deck.");
        return;
      }
      const authorName = auth.currentUser.email
        ? auth.currentUser.email.split("@")[0]
        : "Anonymous Scholar";

      await notify.promise(
        (async () => {
          const normalizedCards = flashcards.map((c) => ({
            front: c.question,
            back: c.answer,
          }));
          const res = await homeOrVercelJson("/api/community-decks", {
            method: "POST",
            body: {
              title: flashcardTopic || "Academic Flashcards",
              branch,
              semester,
              author_name: authorName,
              flashcards: normalizedCards,
            },
          });
          if (!res.ok) throw new Error(await res.text());
          setPublishedDeck(true);
          logActivity("community_deck_published", 1);
        })(),
        {
          loading: "Publishing deck…",
          success: "Deck published to Community Vault",
          error: "Could not publish deck",
          id: "ask-publish-deck",
        },
      );
      setTimeout(() => setPublishedDeck(false), 3000);
    } catch {
      /* surfaced by notify.promise */
    } finally {
      setIsPublishingDeck(false);
    }
  }, [branch, flashcardTopic, flashcards, isPublishingDeck, semester]);

  const handleGenerateQuiz = useCallback(
    async (e?: React.FormEvent) => {
      e?.preventDefault();
      if (!quizTopic.trim() || isGeneratingQuiz) return;
      await Promise.resolve();
      setIsGeneratingQuiz(true);
      setQuizQuestions([]);

      try {
        if (!auth.currentUser) {
          notify.error("Please sign in to generate a quiz.");
          return;
        }
        const data = await homeOrVercelStudy({
          type: "quiz",
          topic: quizTopic,
          context: { academicYear, branch, semester, subjects },
        });
        if (Array.isArray(data.quiz)) {
          setQuizQuestions(data.quiz as QuizQuestion[]);
          logActivity("quiz_generated", data.quiz.length);
        }
      } catch (err) {
        console.error("Failed to generate quiz:", err);
        notify.error("Failed to generate quiz. Please try again.");
      } finally {
        setIsGeneratingQuiz(false);
      }
    },
    [academicYear, branch, isGeneratingQuiz, quizTopic, semester, subjects],
  );

  const autoFiredRef = useRef(false);
  useEffect(() => {
    if (autoFiredRef.current) return;
    if (searchParams.get("auto") !== "true") return;
    const topic = searchParams.get("topic");
    if (!topic?.trim()) return;
    const tab = searchParams.get("tab");
    if (tab === "flashcards" && flashcardTopic === topic) {
      autoFiredRef.current = true;
      void Promise.resolve().then(() => void handleGenerateFlashcards());
    } else if (tab === "quiz" && quizTopic === topic) {
      autoFiredRef.current = true;
      void Promise.resolve().then(() => void handleGenerateQuiz());
    }
  }, [
    flashcardTopic,
    handleGenerateFlashcards,
    handleGenerateQuiz,
    quizTopic,
    searchParams,
  ]);

  const handleOpenReport = useCallback((snippet: string) => {
    setReportText(snippet);
    setReportReason("inaccurate");
    setReportOpen(true);
  }, []);

  const submitAiReport = useCallback(async () => {
    if (!auth.currentUser) {
      notify.error("Sign in to report a response.");
      return;
    }
    if (!reportText.trim()) return;
    setReportSending(true);
    try {
      const res = await authFetch("/api/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "ai-report",
          reason: reportReason,
          message: reportText.slice(0, 2000),
        }),
      });
      if (!res.ok) throw new Error("Could not send the report.");
      notify.success("Thanks, we received your report.");
      setReportOpen(false);
      setReportText("");
    } catch (err) {
      notify.error(err, "Could not send the report.");
    } finally {
      setReportSending(false);
    }
  }, [reportReason, reportText]);

  const handleToggleSidebar = useCallback(() => setSidebarOpen((v) => !v), []);
  const handleCloseSidebar = useCallback(() => setSidebarOpen(false), []);
  const handleStop = useCallback(() => stop?.(), [stop]);

  return (
    <PageShell
      width="full"
      className="ask-workspace flex flex-col flex-1 min-h-0 overflow-hidden !py-0 max-md:!px-0 md:h-dvh"
    >
      <section className="glass-panel bg-card lg:rounded-xl border-y md:border-x border-border flex flex-col overflow-hidden flex-1 min-h-0">
        {!online && (
          <div className="px-4 sm:px-5 pt-3 shrink-0">
            <NeedsConnection description="Ask AI needs the internet to answer. Planner, Timer, and your saved flashcards still work offline." />
          </div>
        )}

        <div className="grid grid-rows-[auto_minmax(0,1fr)] min-h-0 flex-1">
          <div className="border-b border-border bg-card/60 px-3 sm:px-5 py-1.5 sm:py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shrink-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 min-w-0 sm:flex-col sm:items-start">
              <AcademicBreadcrumb
                branch={branch}
                semester={semester}
                crumbs={[
                  { label: "Ask AI" },
                  {
                    label: "Vault",
                    href: buildResourcesHref({ academicYear, branch, semester }),
                  },
                ]}
              />
              <Segmented
                value={activeTab}
                options={ASK_TAB_OPTIONS}
                onChange={setActiveTab}
                size="sm"
                aria-label="Ask modes"
                className="w-fit max-w-full"
              />
            </div>

            <ButtonLink
              href={`/syllabus?year=${encodeURIComponent(academicYear)}&branch=${branch}&semester=${semester}`}
              variant="secondary"
              size="sm"
              className="max-md:hidden"
            >
              Syllabus
            </ButtonLink>
          </div>

          {activeTab === "chat" && (
            <AskChatTab
              branch={branch}
              semester={semester}
              sessions={displaySessions}
              activeSessionId={activeSessionId}
              sidebarOpen={sidebarOpen}
              onToggleSidebar={handleToggleSidebar}
              onCloseSidebar={handleCloseSidebar}
              selectedResourceId={selectedResourceId}
              onSelectResource={setSelectedResourceId}
              focusOptions={focusOptions}
              messages={messages}
              status={status}
              isLoading={isLoading}
              answerMode={answerMode}
              onAnswerModeChange={setAnswerMode}
              sourcesByMessageId={
                activeSession?.sourcesByMessageId ?? EMPTY_SOURCES_RECORD
              }
              liveAssistantSources={liveAssistantSources}
              liveScopeWidened={liveScopeWidened}
              externalPrompt={externalPrompt}
              onNewChat={handleNewChat}
              onSwitchSession={handleSwitchSession}
              onRenameSession={handleRenameSession}
              onDeleteSession={handleDeleteSession}
              onSendMessage={handleSendMessage}
              onRegenerate={handleRegenerate}
              onClearMessages={handleClearMessages}
              onStop={handleStop}
              onOpenReport={handleOpenReport}
              onOpenCitation={openCitation}
            />
          )}

          {activeTab === "flashcards" && (
            <AskFlashcardsTab
              semester={semester}
              subjects={subjects}
              flashcardTopic={flashcardTopic}
              onTopicChange={setFlashcardTopic}
              flashcards={flashcards}
              isGenerating={isGeneratingFlashcards}
              isPublishing={isPublishingDeck}
              published={publishedDeck}
              onGenerate={handleGenerateFlashcards}
              onPublishDeck={handlePublishDeck}
            />
          )}

          {activeTab === "quiz" && (
            <AskQuizTab
              subjects={subjects}
              quizTopic={quizTopic}
              onTopicChange={setQuizTopic}
              quizQuestions={quizQuestions}
              isGenerating={isGeneratingQuiz}
              onGenerate={handleGenerateQuiz}
            />
          )}
        </div>
      </section>

      {reportOpen && (
        <ReportResponseModal
          open={reportOpen}
          sending={reportSending}
          reason={reportReason}
          onReasonChange={setReportReason}
          onClose={() => {
            if (!reportSending) setReportOpen(false);
          }}
          onSubmit={() => void submitAiReport()}
        />
      )}
    </PageShell>
  );
}
