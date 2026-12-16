"use client";

import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, Bot, Brain, ChevronLeft, FileText, Globe, User } from "lucide-react";
import AppLink from "@/components/ui/AppLink";
import { IconButton } from "@/components/ui/IconButton";
import { PageHeader } from "@/components/ui/PageHeader";
import { Select, type SelectOption } from "@/components/ui/Select";
import { NotesDisclaimer } from "@/components/NotesDisclaimer";
import { CopyButton, ReportButton } from "@/components/ask/AskActions";
import { AskComposer } from "@/components/ask/AskComposer";
import { AskHistorySidebar } from "@/components/ask/AskHistorySidebar";
import { MessageContent } from "@/components/ask/MessageContent";
import { SourceCardList } from "@/components/ask/SourceCard";
import {
  ASK_CHROME_ROW,
  SUGGESTED_PROMPTS,
  getMessageContent,
  type AnswerMode,
  type ChatMessage,
  type ChatSession,
  type MessageSourcesEntry,
} from "@/lib/ask/types";
import type { RetrievalSource } from "@/lib/rag/types";

interface AskChatTabProps {
  branch: string;
  semester: number;
  sessions: ChatSession[];
  activeSessionId: string | null;
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  onCloseSidebar: () => void;
  selectedResourceId: string;
  onSelectResource: (id: string) => void;
  focusOptions: SelectOption<string>[];
  messages: ChatMessage[];
  status: string;
  isLoading: boolean;
  answerMode: AnswerMode;
  onAnswerModeChange: (mode: AnswerMode) => void;
  sourcesByMessageId: Record<string, MessageSourcesEntry>;
  liveAssistantSources: RetrievalSource[];
  liveScopeWidened: boolean;
  externalPrompt?: { nonce: number; text: string } | null;
  onNewChat: () => void;
  onSwitchSession: (sessionId: string) => void;
  onRenameSession: (sessionId: string, newTitle: string) => void;
  onDeleteSession: (sessionId: string) => void;
  onSendMessage: (text: string) => boolean;
  onRegenerate: () => void;
  onClearMessages: () => void;
  onStop: () => void;
  onOpenReport: (snippet: string) => void;
  onOpenCitation: (marker: string, sources?: RetrievalSource[]) => void;
}

export const AskChatTab = memo(function AskChatTab({
  branch,
  semester,
  sessions,
  activeSessionId,
  sidebarOpen,
  onToggleSidebar,
  onCloseSidebar,
  selectedResourceId,
  onSelectResource,
  focusOptions,
  messages,
  status,
  isLoading,
  answerMode,
  onAnswerModeChange,
  sourcesByMessageId,
  liveAssistantSources,
  liveScopeWidened,
  externalPrompt,
  onNewChat,
  onSwitchSession,
  onRenameSession,
  onDeleteSession,
  onSendMessage,
  onRegenerate,
  onClearMessages,
  onStop,
  onOpenReport,
  onOpenCitation,
}: AskChatTabProps) {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const stickToBottomRef = useRef(true);
  const [showScrollDown, setShowScrollDown] = useState(false);

  const [randomPrompts, setRandomPrompts] = useState(() =>
    SUGGESTED_PROMPTS.slice(0, 4),
  );
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const copy = [...SUGGESTED_PROMPTS];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      setRandomPrompts(copy.slice(0, 4));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;

    const handleScroll = () => {
      const gap = container.scrollHeight - container.scrollTop - container.clientHeight;
      const atBottom = gap < 96;
      stickToBottomRef.current = atBottom;
      setShowScrollDown(!atBottom && container.scrollHeight > container.clientHeight);
    };

    container.addEventListener("scroll", handleScroll, { passive: true });
    return () => container.removeEventListener("scroll", handleScroll);
  }, []);

  // Batch streaming scroll updates to once per animation frame (zero per-token layout thrash)
  useLayoutEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const content = container.querySelector("[data-chat-log]");
    if (!content) return;

    let rafId: number | null = null;
    const snap = () => {
      if (!stickToBottomRef.current) return;
      container.scrollTop = container.scrollHeight;
    };

    snap();
    const observer = new ResizeObserver(() => {
      if (rafId != null) return;
      rafId = requestAnimationFrame(() => {
        rafId = null;
        snap();
      });
    });
    observer.observe(content);
    return () => {
      observer.disconnect();
      if (rafId != null) cancelAnimationFrame(rafId);
    };
  }, [messages.length]);

  const scrollToBottom = () => {
    stickToBottomRef.current = true;
    const container = scrollContainerRef.current;
    if (container) {
      container.scrollTop = container.scrollHeight;
    }
    setShowScrollDown(false);
  };

  const handleSendMessageGuarded = useMemo(
    () => (text: string) => {
      stickToBottomRef.current = true;
      return onSendMessage(text);
    },
    [onSendMessage],
  );

  const lastMessageId = messages[messages.length - 1]?.id;

  return (
    <div className="min-h-0 min-w-0 h-full flex overflow-hidden w-full relative">
      <AskHistorySidebar
        open={sidebarOpen}
        sessions={sessions}
        activeSessionId={activeSessionId}
        onClose={onCloseSidebar}
        onNewChat={onNewChat}
        onSwitchSession={onSwitchSession}
        onRenameSession={onRenameSession}
        onDeleteSession={onDeleteSession}
      />

      <div className="flex-1 min-h-0 min-w-0 grid grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden">
        {/* Top Toolbar */}
        <div className={`${ASK_CHROME_ROW} justify-between flex-nowrap`}>
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <IconButton
              variant="secondary"
              size="sm"
              label={sidebarOpen ? "Hide chat history" : "Show chat history"}
              onClick={onToggleSidebar}
              className="max-md:min-h-11 max-md:min-w-11"
            >
              <ChevronLeft
                className={`w-3.5 h-3.5 transition-transform ${
                  sidebarOpen ? "" : "rotate-180"
                }`}
              />
            </IconButton>

            <div className="h-4 w-px bg-border hidden sm:block shrink-0" />

            <div className="flex items-center gap-2 min-w-0 flex-1">
              <span className="text-[10px] uppercase font-bold text-muted select-none hidden sm:inline shrink-0 tracking-wider">
                AI Focus
              </span>
              <Select
                value={selectedResourceId}
                options={focusOptions}
                onChange={onSelectResource}
                icon={selectedResourceId === "all" ? Globe : FileText}
                size="sm"
                searchable
                searchPlaceholder="Search documents…"
                className="w-full max-w-full sm:max-w-xs max-md:min-h-11"
              />
            </div>
          </div>

          {selectedResourceId !== "all" && (
            <span className="text-[10px] font-bold uppercase tracking-wider text-foreground bg-foreground/5 px-1.5 py-0.5 rounded border border-foreground/15 shrink-0 hidden sm:inline">
              Grounded
            </span>
          )}
        </div>

        {/* Transcript */}
        <div className="min-h-0 flex flex-col overflow-hidden">
          {status === "error" && (
            <div
              role="alert"
              className="mx-4 sm:mx-6 mt-3 shrink-0 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm text-destructive"
            >
              Something went wrong generating a reply. Check your connection and try again.
            </div>
          )}

          <div
            ref={scrollContainerRef}
            className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain px-3 sm:px-6 py-3 sm:py-6 relative [overflow-anchor:none]"
          >
            {messages.length === 0 ? (
              <div className="min-h-full flex flex-col items-center justify-center text-center sm:px-4">
                <div className="w-10 h-10 sm:w-16 sm:h-16 bg-surface border border-border flex items-center justify-center mb-2 sm:mb-6 rounded-xl sm:rounded-2xl shadow-sm">
                  <Brain className="w-5 h-5 sm:w-8 sm:h-8 text-foreground" />
                </div>
                <PageHeader
                  className="mb-2 sm:mb-4 sm:flex-col sm:items-center [&_p]:hidden"
                  title="Ask AI"
                />
                <NotesDisclaimer compact className="mb-3 max-w-md mx-auto" />
                <p className="text-xs text-muted mb-3 sm:mb-8 max-w-md mx-auto leading-relaxed">
                  Ask AI can be wrong. Report a response from any answer.{" "}
                  <AppLink
                    href="/privacy"
                    className="text-foreground underline underline-offset-4"
                  >
                    Privacy
                  </AppLink>
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-px bg-border/60 rounded-xl overflow-hidden border border-border/70 shadow-sm w-full max-w-lg">
                  {randomPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => handleSendMessageGuarded(prompt)}
                      className="text-left min-h-11 px-3.5 py-2.5 bg-card hover:bg-surface/50 text-sm text-muted hover:text-foreground transition-colors duration-[var(--dur-fast)] ease-[var(--ease-out-premium)] leading-snug w-full h-full"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-6" data-chat-log>
                {messages.map((m) => {
                  const isLastMessage = m.id === lastMessageId;
                  const savedEntry = sourcesByMessageId[m.id];
                  const msgSources =
                    savedEntry?.sources ??
                    (isLastMessage && liveAssistantSources.length > 0
                      ? liveAssistantSources
                      : undefined);
                  const msgWidened =
                    savedEntry?.widened ?? (isLastMessage ? liveScopeWidened : false);
                  const content = getMessageContent(m);

                  return (
                    <div
                      key={m.id}
                      className={`flex gap-1.5 sm:gap-3 group/msg ${
                        m.role === "user" ? "justify-end" : ""
                      }`}
                    >
                      {m.role === "assistant" && (
                        <div className="w-7 h-7 rounded-lg bg-surface border border-border flex items-center justify-center shrink-0 mt-0.5 shadow-xs">
                          <Bot className="w-3.5 h-3.5 text-foreground" />
                        </div>
                      )}

                      <div
                        className={
                          m.role === "user"
                            ? "w-fit min-w-0 max-w-[min(85%,28rem)] bg-foreground text-background rounded-2xl rounded-br-md px-3.5 py-2 shadow-sm"
                            : "min-w-0 flex-1 sm:max-w-[85%] bg-transparent px-1 sm:px-4 py-2 sm:py-3 relative group/bubble"
                        }
                      >
                        {m.role === "user" ? (
                          <p className="text-sm whitespace-pre-wrap wrap-anywhere">{content}</p>
                        ) : (
                          <div className="relative">
                            <MessageContent
                              content={content}
                              showCursor={isLoading && isLastMessage}
                              sources={msgSources}
                              onCitationClick={
                                msgSources?.length
                                  ? (marker) => onOpenCitation(marker, msgSources)
                                  : undefined
                              }
                            />
                            {msgSources && msgSources.length > 0 && (
                              <SourceCardList
                                sources={msgSources}
                                widened={msgWidened}
                                branch={branch}
                                semester={semester}
                                onCitationClick={(marker) => onOpenCitation(marker, msgSources)}
                              />
                            )}
                            <div className="mt-1 flex items-center justify-end md:absolute md:mt-0 md:top-0 md:right-0 md:opacity-0 md:group-hover/bubble:opacity-100 md:focus-within:opacity-100 transition-opacity">
                              <ReportButton
                                disabled={isLoading && isLastMessage}
                                onClick={() => onOpenReport(content.slice(0, 2000))}
                              />
                              <CopyButton text={content} />
                            </div>
                          </div>
                        )}
                      </div>

                      {m.role === "user" && (
                        <div className="w-7 h-7 rounded-lg bg-foreground flex items-center justify-center shrink-0 mt-0.5 shadow-xs">
                          <User className="w-3.5 h-3.5 text-background" />
                        </div>
                      )}
                    </div>
                  );
                })}

                {isLoading && messages[messages.length - 1]?.role === "user" && (
                  <div className="flex gap-3">
                    <div className="w-7 h-7 rounded-lg bg-surface border border-border flex items-center justify-center shrink-0 shadow-xs">
                      <Bot className="w-3.5 h-3.5 text-foreground" />
                    </div>
                    <div className="flex items-center gap-1.5 py-2" aria-label="Thinking">
                      <span className="w-1.5 h-1.5 rounded-full bg-muted opacity-50" />
                      <span className="w-1.5 h-1.5 rounded-full bg-muted opacity-75" />
                      <span className="w-1.5 h-1.5 rounded-full bg-muted" />
                    </div>
                  </div>
                )}
              </div>
            )}

            {showScrollDown && (
              <IconButton
                variant="secondary"
                size="sm"
                onClick={scrollToBottom}
                label="Scroll to latest message"
                className="glass-panel glass-popover absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full shadow-popover z-10"
              >
                <ArrowDown className="w-4 h-4" />
              </IconButton>
            )}
          </div>
        </div>

        <AskComposer
          selectedResourceId={selectedResourceId}
          answerMode={answerMode}
          onAnswerModeChange={onAnswerModeChange}
          hasMessages={messages.length > 0}
          isLoading={isLoading}
          externalPrompt={externalPrompt}
          onSendMessage={handleSendMessageGuarded}
          onRegenerate={onRegenerate}
          onClearMessages={onClearMessages}
          onStop={onStop}
        />
      </div>
    </div>
  );
});
