"use client";

import { memo, useCallback, useEffect, useRef, useState } from "react";
import { Mic, RotateCw, Send, Square, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { IconButton } from "@/components/ui/IconButton";
import { Segmented } from "@/components/ui/Segmented";
import type {
  AnswerMode,
  SpeechRecognition,
  SpeechRecognitionEvent,
  SpeechRecognitionWindow,
} from "@/lib/ask/types";
import { notify } from "@/lib/toast";

const ANSWER_MODE_OPTIONS: ReadonlyArray<readonly [AnswerMode, string]> = [
  ["quick", "Quick"],
  ["exam", "5-mark"],
  ["quiz", "Quiz me"],
];

interface AskComposerProps {
  selectedResourceId: string;
  answerMode: AnswerMode;
  onAnswerModeChange: (mode: AnswerMode) => void;
  hasMessages: boolean;
  isLoading: boolean;
  externalPrompt?: { nonce: number; text: string } | null;
  onSendMessage: (text: string) => boolean;
  onRegenerate: () => void;
  onClearMessages: () => void;
  onStop: () => void;
}

export const AskComposer = memo(function AskComposer({
  selectedResourceId,
  answerMode,
  onAnswerModeChange,
  hasMessages,
  isLoading,
  externalPrompt,
  onSendMessage,
  onRegenerate,
  onClearMessages,
  onStop,
}: AskComposerProps) {
  const [input, setInput] = useState("");
  const [isListening, setIsListening] = useState(false);

  const inputRef = useRef<HTMLTextAreaElement>(null);
  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const lastExternalNonceRef = useRef<number | null>(null);

  const syncTextareaHeight = useCallback(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    const nextHeight = `${Math.min(el.scrollHeight, 160)}px`;
    if (el.style.height !== nextHeight) {
      el.style.height = nextHeight;
    }
  }, []);

  // Sync external URL ?prompt=... without re-rendering parent AskChatTab while typing
  useEffect(() => {
    if (!externalPrompt || externalPrompt.nonce === lastExternalNonceRef.current) return;
    lastExternalNonceRef.current = externalPrompt.nonce;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setInput(externalPrompt.text);
      requestAnimationFrame(() => syncTextareaHeight());
    });
    return () => {
      cancelled = true;
    };
  }, [externalPrompt, syncTextareaHeight]);

  // Adjust height on value updates (voice dictation, clearing, programmatic prompt)
  useEffect(() => {
    syncTextareaHeight();
  }, [input, syncTextareaHeight]);

  // Speech recognition setup
  useEffect(() => {
    if (typeof window === "undefined") return;
    const speechWindow = window as SpeechRecognitionWindow;
    const SpeechRecognitionCtor =
      speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;
    if (SpeechRecognitionCtor) {
      const rec = new SpeechRecognitionCtor();
      rec.continuous = false;
      rec.interimResults = false;
      rec.lang = "en-US";

      rec.onstart = () => setIsListening(true);
      rec.onend = () => setIsListening(false);
      rec.onresult = (event: SpeechRecognitionEvent) => {
        const transcript = event.results[0][0].transcript;
        if (transcript) {
          setInput((prev) => (prev ? `${prev} ` : "") + transcript);
          notify.success("Voice transcribed");
        }
      };
      rec.onerror = (e: Event) => {
        console.error("Speech recognition error", e);
        setIsListening(false);
      };
      recognitionRef.current = rec;
    }

    return () => {
      try {
        recognitionRef.current?.abort?.();
      } catch {
        /* ignore */
      }
      recognitionRef.current = null;
    };
  }, []);

  const toggleListening = () => {
    if (!recognitionRef.current) {
      notify.error("Web Speech API is not supported in this browser.");
      return;
    }
    if (isListening) {
      recognitionRef.current.stop();
    } else {
      recognitionRef.current.start();
    }
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!input.trim() || isLoading) return;
    const sent = onSendMessage(input);
    if (sent) {
      setInput("");
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (input.trim() && !isLoading) {
        const sent = onSendMessage(input);
        if (sent) setInput("");
      }
    }
  };

  return (
    <div className="shrink-0 px-3 sm:px-6 pb-2 md:pb-4 md:safe-bottom pt-1">
      <form id="chat-form" onSubmit={handleSubmit} className="mx-auto w-full max-w-2xl">
        <div className="mb-2">
          <Segmented
            value={answerMode}
            onChange={onAnswerModeChange}
            size="sm"
            aria-label="Answer style"
            options={ANSWER_MODE_OPTIONS.map(([value, label]) => ({
              value,
              label,
            }))}
          />
        </div>

        <div
          data-glass-cursor-native=""
          className="glass-panel backdrop-blur-md rounded-2xl border border-border bg-card shadow-xs transition-[border-color,box-shadow] duration-[var(--dur-fast)] ease-[var(--ease-out-premium)] focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15"
        >
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              selectedResourceId !== "all"
                ? "Ask about this document…"
                : "Ask a question…"
            }
            rows={1}
            aria-label="Ask a question"
            enterKeyHint="send"
            className="block min-h-11 w-full resize-none overflow-y-auto bg-transparent px-4 pt-3.5 pb-2 text-sm font-normal leading-relaxed text-foreground outline-none placeholder:text-muted custom-scrollbar"
            disabled={isLoading}
          />

          <div className="flex items-center justify-between gap-2 px-2 pb-2">
            <div className="flex min-w-0 items-center gap-0.5">
              {hasMessages ? (
                <>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={onRegenerate}
                    disabled={isLoading}
                    aria-label="Regenerate"
                    className="max-md:min-h-11 max-md:min-w-11 max-md:px-0"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    <span className="hidden md:inline">Regenerate</span>
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={onClearMessages}
                    aria-label="Clear messages"
                    className="hover:text-destructive max-md:min-h-11 max-md:min-w-11 max-md:px-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span className="hidden md:inline">Clear</span>
                  </Button>
                </>
              ) : (
                <p className="hidden truncate px-2 text-[11px] leading-relaxed text-muted sm:block">
                  {selectedResourceId !== "all"
                    ? "Answers stay grounded in this document"
                    : "Grounded in your course materials"}
                </p>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <IconButton
                variant="secondary"
                size="sm"
                label={isListening ? "Stop listening" : "Voice input"}
                onClick={toggleListening}
                className={`max-md:min-h-11 max-md:min-w-11 ${isListening ? "border-destructive bg-destructive text-destructive-foreground ring-2 ring-destructive/30 hover:bg-destructive hover:text-destructive-foreground" : ""}`}
              >
                <Mic className="w-4 h-4" />
              </IconButton>

              <button
                type={isLoading ? "button" : "submit"}
                disabled={!isLoading && !input.trim()}
                onClick={isLoading ? onStop : undefined}
                className="inline-flex h-11 w-11 md:h-8 md:w-8 items-center justify-center rounded-lg bg-foreground text-background shadow-xs transition-[transform,opacity] duration-[var(--dur-fast)] ease-[var(--ease-out-premium)] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-30 disabled:active:scale-100"
                title={isLoading ? "Stop generating" : "Send"}
                aria-label={isLoading ? "Stop generating" : "Send"}
              >
                {isLoading ? (
                  <Square className="w-3.5 h-3.5 fill-current" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>
        </div>

        <p className="hidden md:block mt-2 text-center text-[11px] leading-relaxed text-muted">
          Enter to send · Shift+Enter for a new line · Answers can be wrong
        </p>
      </form>
    </div>
  );
});
