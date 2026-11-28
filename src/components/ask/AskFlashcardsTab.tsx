"use client";

import { memo, useMemo, useState } from "react";
import {
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Layers,
  Loader2,
  RotateCw,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { AddToSrsButton } from "@/components/ask/AddToSrsButton";
import type { Flashcard } from "@/lib/ask/types";
import { useMotionSafe } from "@/lib/motion";

interface AskFlashcardsTabProps {
  semester: number;
  subjects: string[];
  flashcardTopic: string;
  onTopicChange: (topic: string) => void;
  flashcards: Flashcard[];
  isGenerating: boolean;
  isPublishing: boolean;
  published: boolean;
  onGenerate: (e?: React.FormEvent) => void;
  onPublishDeck: () => void;
}

export const AskFlashcardsTab = memo(function AskFlashcardsTab({
  semester,
  subjects,
  flashcardTopic,
  onTopicChange,
  flashcards,
  isGenerating,
  isPublishing,
  published,
  onGenerate,
  onPublishDeck,
}: AskFlashcardsTabProps) {
  const motionSafe = useMotionSafe();
  const [currentCardIndex, setCurrentCardIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [knownCards, setKnownCards] = useState<Record<string, boolean>>({});
  const [lastCardsRef, setLastCardsRef] = useState(flashcards);

  // Reset card carousel cleanly when a new deck arrives without extra effect churn
  if (lastCardsRef !== flashcards) {
    setLastCardsRef(flashcards);
    setCurrentCardIndex(0);
    setIsFlipped(false);
    setKnownCards({});
  }

  const safeIndex =
    flashcards.length > 0 ? Math.min(currentCardIndex, flashcards.length - 1) : 0;
  const currentCard = flashcards[safeIndex];
  const currentCardKey = currentCard?.id ?? String(safeIndex);

  const knownCount = useMemo(
    () => Object.values(knownCards).filter(Boolean).length,
    [knownCards],
  );

  return (
    <div className="p-4 sm:p-6 overflow-y-auto min-h-0 h-full flex flex-col items-center">
      <div className="w-full max-w-2xl mb-8">
        <form onSubmit={onGenerate} className="flex gap-2">
          <Input
            type="text"
            inputSize="sm"
            placeholder="Enter a topic (e.g. DBMS Normalization, CPU Scheduling, Binary Trees)..."
            value={flashcardTopic}
            onChange={(e) => onTopicChange(e.target.value)}
            disabled={isGenerating}
            className="flex-1 shadow-xs"
          />
          <Button
            type="submit"
            disabled={isGenerating || !flashcardTopic.trim()}
            size="sm"
            className="shrink-0"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Generating…
              </>
            ) : (
              <>
                <Layers className="w-3.5 h-3.5" />
                Generate
              </>
            )}
          </Button>
        </form>

        <div className="flex flex-wrap gap-2 mt-3">
          <span className="text-xs font-semibold text-muted flex items-center mr-1">
            Try topics:
          </span>
          {subjects.slice(0, 4).map((sub) => (
            <button
              key={sub}
              type="button"
              onClick={() => onTopicChange(sub)}
              className="text-xs bg-surface border border-border hover:border-border-strong text-muted hover:text-foreground px-2.5 py-1 rounded-lg transition-colors shadow-xs"
            >
              {sub}
            </button>
          ))}
        </div>
      </div>

      {isGenerating ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center my-12">
          <Loader2 className="w-8 h-8 animate-spin text-primary mb-4" />
          <p className="text-sm font-semibold text-foreground mb-1">
            AI is reading your course materials...
          </p>
          <p className="text-xs text-muted max-w-xs">
            Creating high-yield flashcards grounded in your Sem {semester} curriculum.
          </p>
        </div>
      ) : currentCard ? (
        <div className="w-full max-w-xl flex flex-col items-center my-auto">
          <div className="flex items-center justify-between w-full mb-4 px-1">
            <span className="text-xs font-bold uppercase tracking-wider text-muted tabular-nums">
              Card {safeIndex + 1} of {flashcards.length}
            </span>
            <span className="text-xs font-semibold px-2.5 py-1 rounded-md bg-surface border border-border text-foreground tabular-nums">
              {knownCount} Known
            </span>
          </div>

          <div
            className="w-full min-h-[300px] cursor-pointer [perspective:1000px]"
            onClick={() => setIsFlipped((prev) => !prev)}
          >
            <div
              className={`w-full h-full min-h-[300px] relative [transform-style:preserve-3d] transition-transform ease-out ${
                motionSafe.reduce ? "duration-0" : "duration-500"
              }`}
              style={{
                transform: isFlipped ? "rotateY(180deg)" : "none",
              }}
            >
              {/* Front */}
              <div className="absolute inset-0 w-full h-full p-8 flex flex-col items-center justify-center text-center rounded-2xl border border-border bg-card shadow-md group select-none hover:border-foreground/35 transition-colors [backface-visibility:hidden]">
                <div className="absolute top-4 right-4 text-[10px] font-extrabold uppercase tracking-widest text-muted bg-surface px-2.5 py-1 rounded-md border border-border shadow-xs">
                  Question
                </div>
                <div className="absolute top-4 left-4 text-muted group-hover:text-foreground transition-colors">
                  <RotateCw className="w-4 h-4" />
                </div>
                <p className="text-lg sm:text-xl font-bold text-foreground max-w-md leading-snug px-4">
                  {currentCard.question}
                </p>
                <p className="absolute bottom-4 text-[11px] font-bold text-muted uppercase tracking-wider">
                  Click to reveal answer
                </p>
              </div>

              {/* Back */}
              <div className="absolute inset-0 w-full h-full p-8 flex flex-col items-center justify-center text-center rounded-2xl border border-border bg-card shadow-md group select-none hover:border-foreground/35 transition-colors [backface-visibility:hidden] [transform:rotateY(180deg)]">
                <div className="absolute top-4 right-4 text-[10px] font-extrabold uppercase tracking-widest text-muted bg-surface px-2.5 py-1 rounded-md border border-border shadow-xs">
                  Answer
                </div>
                <div className="absolute top-4 left-4 text-muted group-hover:text-foreground transition-colors">
                  <RotateCw className="w-4 h-4" />
                </div>
                <p className="text-lg sm:text-xl font-bold text-foreground max-w-md leading-snug px-4">
                  {currentCard.answer}
                </p>
                <p className="absolute bottom-4 text-[11px] font-bold text-muted uppercase tracking-wider">
                  Click to view question
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between w-full mt-6 gap-4">
            <button
              type="button"
              onClick={() => {
                setIsFlipped(false);
                setCurrentCardIndex(
                  (prev) => (prev - 1 + flashcards.length) % flashcards.length,
                );
              }}
              className="inline-flex items-center gap-1.5 h-8 px-3 bg-surface border border-border rounded-lg text-xs font-semibold text-foreground hover:bg-surface-hover transition-colors shadow-xs"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Prev
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setKnownCards((prev) => ({ ...prev, [currentCardKey]: false }));
                  setIsFlipped(false);
                  setCurrentCardIndex((prev) => (prev + 1) % flashcards.length);
                }}
                className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-semibold border transition-colors shadow-xs ${
                  knownCards[currentCardKey] === false
                    ? "bg-destructive text-destructive-foreground border-destructive"
                    : "bg-surface border-border text-muted hover:text-foreground"
                }`}
              >
                <XCircle className="w-3.5 h-3.5" />
                Review
              </button>

              <button
                type="button"
                onClick={() => {
                  setKnownCards((prev) => ({ ...prev, [currentCardKey]: true }));
                  setIsFlipped(false);
                  setCurrentCardIndex((prev) => (prev + 1) % flashcards.length);
                }}
                className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-semibold border transition-colors shadow-xs ${
                  knownCards[currentCardKey] === true
                    ? "bg-foreground text-background border-foreground font-semibold"
                    : "bg-surface border-border text-muted hover:text-foreground"
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Got it
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setIsFlipped(false);
                setCurrentCardIndex((prev) => (prev + 1) % flashcards.length);
              }}
              className="inline-flex items-center gap-1.5 h-8 px-3 bg-surface border border-border rounded-lg text-xs font-semibold text-foreground hover:bg-surface-hover transition-colors shadow-xs"
            >
              Next
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="mt-8 pt-6 border-t border-border w-full flex flex-col sm:flex-row items-center justify-between gap-4">
            <div>
              <h4 className="text-xs font-bold text-foreground">Save to Study Decks</h4>
              <p className="text-[11px] text-muted mt-0.5">
                Add these flashcards to your personal Spaced Repetition (SRS) box or publish
                them.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <AddToSrsButton
                cards={flashcards}
                defaultName={flashcardTopic || "Academic Flashcards"}
              />

              <button
                type="button"
                onClick={onPublishDeck}
                disabled={isPublishing || published}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-foreground text-background text-xs font-semibold hover:opacity-90 disabled:opacity-50 transition-opacity shadow-xs shrink-0 whitespace-nowrap"
              >
                {isPublishing ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Publishing...
                  </>
                ) : published ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-background" />
                    Published to Community!
                  </>
                ) : (
                  <>
                    <BookOpen className="w-3.5 h-3.5" />
                    Publish Deck
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center text-center my-12 px-4 max-w-sm">
          <div className="w-16 h-16 bg-surface border border-border flex items-center justify-center mb-6 rounded-2xl shadow-sm">
            <Layers className="w-8 h-8 text-muted" />
          </div>
          <h3 className="text-lg font-bold text-foreground mb-2">AI Flashcards</h3>
          <p className="text-sm text-muted leading-relaxed">
            Generate custom, high-yield flashcards instantly. Perfect for active recall and exam
            preparation.
          </p>
        </div>
      )}
    </div>
  );
});
