"use client";

import { memo, useCallback, useEffect, useRef, useState } from "react";
import { m as motion } from "framer-motion";
import { ArrowLeft, Check, HelpCircle, Star, Volume2, X } from "lucide-react";
import { useMotionSafe } from "@/lib/motion";
import type { GradeChoice } from "@/lib/srs/scheduling";
import type { Flashcard } from "@/store/srsStore";

interface SrsReviewViewProps {
  reviewQueue: Flashcard[];
  currentIndex: number;
  onGradeCard: (card: Flashcard, grade: GradeChoice, isLastCard: boolean) => void;
  onAdvanceIndex: () => void;
  onCompleteSession: () => void;
  onToggleStar: (cardId: string) => void;
  onSpeakText: (text: string) => void;
  onQuit: () => void;
}

export const SrsReviewView = memo(function SrsReviewView({
  reviewQueue,
  currentIndex,
  onGradeCard,
  onAdvanceIndex,
  onCompleteSession,
  onToggleStar,
  onSpeakText,
  onQuit,
}: SrsReviewViewProps) {
  const motionSafe = useMotionSafe();
  const [isFlipped, setIsFlipped] = useState(false);

  const gradeLockRef = useRef(false);
  const swapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const currentCard = reviewQueue[currentIndex];
  const progressRatio = reviewQueue.length > 0 ? (currentIndex + 1) / reviewQueue.length : 0;

  useEffect(() => {
    return () => {
      if (swapTimerRef.current) clearTimeout(swapTimerRef.current);
    };
  }, []);

  const handleGrade = useCallback(
    (grade: GradeChoice) => {
      if (!currentCard || gradeLockRef.current) return;
      gradeLockRef.current = true;
      const isLast = currentIndex + 1 >= reviewQueue.length;
      onGradeCard(currentCard, grade, isLast);
      setIsFlipped(false);

      const swapDelayMs = motionSafe.reduce ? 0 : 180;
      if (swapTimerRef.current) clearTimeout(swapTimerRef.current);
      swapTimerRef.current = setTimeout(() => {
        swapTimerRef.current = null;
        gradeLockRef.current = false;
        if (isLast) {
          onCompleteSession();
        } else {
          onAdvanceIndex();
        }
      }, swapDelayMs);
    },
    [
      currentCard,
      currentIndex,
      motionSafe.reduce,
      onAdvanceIndex,
      onCompleteSession,
      onGradeCard,
      reviewQueue.length,
    ],
  );

  // Keep latest handlers in a ref so global keyboard listener attaches once per review view
  const keyActionsRef = useRef({
    flip: () => setIsFlipped((prev) => !prev),
    grade: handleGrade,
    quit: onQuit,
  });

  useEffect(() => {
    keyActionsRef.current = {
      flip: () => setIsFlipped((prev) => !prev),
      grade: handleGrade,
      quit: onQuit,
    };
  }, [handleGrade, onQuit]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        keyActionsRef.current.flip();
      } else if (e.key === "1") {
        e.preventDefault();
        keyActionsRef.current.grade("hard");
      } else if (e.key === "2") {
        e.preventDefault();
        keyActionsRef.current.grade("good");
      } else if (e.key === "3") {
        e.preventDefault();
        keyActionsRef.current.grade("easy");
      } else if (e.key === "Escape") {
        e.preventDefault();
        keyActionsRef.current.quit();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  if (!currentCard) return null;

  return (
    <div className="max-w-2xl mx-auto flex flex-col items-center justify-center min-h-[75vh]">
      <div className="w-full flex justify-between items-center mb-8 pb-4 border-b border-border">
        <button
          onClick={onQuit}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-foreground transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Quit Session
        </button>
        <span className="text-[10px] font-bold text-muted uppercase tracking-wider tabular-nums">
          Card {currentIndex + 1} of {reviewQueue.length}
        </span>
      </div>

      {/* Session Progress Bar (composited scaleX) */}
      <div className="w-full h-1 bg-surface rounded-full overflow-hidden mb-12">
        <div
          className="h-full w-full bg-foreground origin-left transition-transform duration-300"
          style={{ transform: `scaleX(${progressRatio})` }}
        />
      </div>

      {/* 3D Flip Flashcard */}
      <div
        onClick={() => setIsFlipped((prev) => !prev)}
        className="w-full h-80 cursor-pointer [perspective:1000px] mb-12 group select-none"
      >
        <motion.div
          animate={{ rotateY: isFlipped ? 180 : 0 }}
          transition={{ duration: motionSafe.durations.slow, ease: motionSafe.ease }}
          className="relative w-full h-full [transform-style:preserve-3d]"
        >
          {/* Front Side (Question) */}
          <div className="absolute inset-0 w-full h-full bg-card border border-border p-8 flex flex-col justify-between rounded-2xl shadow-card [backface-visibility:hidden] group-hover:shadow-card-hover transition-shadow duration-200">
            <div className="flex justify-between items-center shrink-0">
              <span className="text-[10px] font-bold text-muted uppercase tracking-widest flex items-center gap-1">
                <HelpCircle className="w-3.5 h-3.5" /> Question
              </span>
              <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={() => onSpeakText(currentCard.question)}
                  className="tap-target text-muted hover:text-foreground rounded-lg bg-surface/50 border border-border hover:bg-surface transition-colors"
                  title="Speak Question"
                  aria-label="Speak question"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onToggleStar(currentCard.id)}
                  className="tap-target text-muted hover:text-foreground rounded-lg bg-surface/50 border border-border hover:bg-surface transition-colors"
                  title="Star Card"
                  aria-label="Star card"
                >
                  <Star
                    className={`w-3.5 h-3.5 ${currentCard.starred ? "fill-foreground text-foreground" : ""}`}
                  />
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 flex items-center justify-center text-center overflow-y-auto px-1 my-2">
              <p className="text-lg font-bold text-foreground leading-relaxed max-w-md my-auto">
                {currentCard.question}
              </p>
            </div>

            <span className="text-[10px] text-muted text-center font-semibold shrink-0">
              Click the card or press <kbd className="kbd">Space</kbd> to flip
            </span>
          </div>

          {/* Back Side (Answer) */}
          <div className="absolute inset-0 w-full h-full bg-card border border-border p-8 flex flex-col justify-between rounded-2xl shadow-card [backface-visibility:hidden] [transform:rotateY(180deg)] group-hover:shadow-card-hover transition-shadow duration-200">
            <div className="flex justify-between items-center shrink-0">
              <span className="text-[10px] font-bold text-primary uppercase tracking-widest flex items-center gap-1">
                <Check className="w-3.5 h-3.5" /> Answer
              </span>
              <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={() => onSpeakText(currentCard.answer)}
                  className="tap-target text-muted hover:text-foreground rounded-lg bg-surface/50 border border-border hover:bg-surface transition-colors"
                  title="Speak Answer"
                  aria-label="Speak answer"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onToggleStar(currentCard.id)}
                  className="tap-target text-muted hover:text-foreground rounded-lg bg-surface/50 border border-border hover:bg-surface transition-colors"
                  title="Star Card"
                  aria-label="Star card"
                >
                  <Star
                    className={`w-3.5 h-3.5 ${currentCard.starred ? "fill-foreground text-foreground" : ""}`}
                  />
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 flex items-center justify-center text-center overflow-y-auto px-1 my-2">
              <p className="text-base font-semibold text-foreground/90 leading-relaxed max-w-md whitespace-pre-wrap my-auto">
                {currentCard.answer}
              </p>
            </div>

            <span className="text-[10px] text-muted text-center font-semibold shrink-0">
              Leitner Box {currentCard.box}
            </span>
          </div>
        </motion.div>
      </div>

      {/* Actions & Choices */}
      <div className="w-full flex flex-col sm:flex-row justify-center items-center gap-4">
        <button
          type="button"
          onClick={() => handleGrade("hard")}
          className="w-full sm:w-44 flex items-center justify-center gap-2 border border-border bg-card hover:bg-surface-hover text-foreground py-3 text-xs font-bold rounded-xl shadow-xs transition-[background-color,transform] duration-150 hover:-translate-y-0.5"
        >
          <X className="w-4 h-4" />
          <span>
            Hard <kbd className="kbd">1</kbd>
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleGrade("good")}
          className="w-full sm:w-44 flex items-center justify-center gap-2 border border-border bg-card hover:bg-surface-hover text-foreground py-3 text-xs font-bold rounded-xl shadow-xs transition-[background-color,transform] duration-150 hover:-translate-y-0.5"
        >
          <Check className="w-4 h-4" />
          <span>
            Good <kbd className="kbd">2</kbd>
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleGrade("easy")}
          className="w-full sm:w-44 flex items-center justify-center gap-2 border border-border bg-card hover:bg-surface-hover text-foreground py-3 text-xs font-bold rounded-xl shadow-xs transition-[background-color,transform] duration-150 hover:-translate-y-0.5"
        >
          <Check className="w-4 h-4" />
          <span>
            Easy <kbd className="kbd">3</kbd>
          </span>
        </button>
      </div>

      <div className="mt-8 text-center text-muted/60 text-[10px] font-semibold hidden md:block">
        Tip: Space flips. 1 Hard, 2 Good, 3 Easy.
      </div>
    </div>
  );
});
