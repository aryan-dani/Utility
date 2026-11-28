"use client";

import { memo } from "react";
import { m as motion } from "framer-motion";
import { RotateCcw, Trophy } from "lucide-react";
import { useMotionSafe } from "@/lib/motion";

interface SrsCompleteViewProps {
  reviewSummary: { gotIt: number; forgot: number };
  forgottenCount: number;
  onReviewForgotten: () => void;
  onRestartSession: () => void;
  onBackToDashboard: () => void;
}

export const SrsCompleteView = memo(function SrsCompleteView({
  reviewSummary,
  forgottenCount,
  onReviewForgotten,
  onRestartSession,
  onBackToDashboard,
}: SrsCompleteViewProps) {
  const motionSafe = useMotionSafe();
  const totalReviewed = reviewSummary.gotIt + reviewSummary.forgot;
  const accuracyPct =
    totalReviewed > 0 ? Math.round((reviewSummary.gotIt / totalReviewed) * 100) : 0;

  let feedbackMessage =
    "Spaced repetition takes time. Let's practice the ones you forgot to build memory paths.";
  if (accuracyPct === 100) {
    feedbackMessage = "Incredible! A perfect session! Your active recall is top tier.";
  } else if (accuracyPct >= 80) {
    feedbackMessage = "Fantastic retention! You are locking in these concepts.";
  } else if (accuracyPct >= 50) {
    feedbackMessage = "Good job! Spaced repetition is a process. Keep reinforcing.";
  }

  return (
    <div className="max-w-md mx-auto flex flex-col items-center justify-center min-h-[70vh] py-10">
      <motion.div
        initial={motionSafe.pop.initial}
        animate={motionSafe.pop.animate}
        transition={{ duration: motionSafe.duration, ease: motionSafe.ease }}
        className="w-full bg-card border border-border p-8 shadow-card rounded-2xl relative overflow-hidden flex flex-col items-center text-center"
      >
        <div className="w-16 h-16 bg-primary/10 border border-primary/20 text-primary rounded-2xl flex items-center justify-center mb-6">
          <Trophy className="w-8 h-8 text-primary" />
        </div>

        <h2 className="text-xl font-black text-foreground tracking-tight">Session Complete!</h2>
        <p className="text-xs text-muted mt-2 max-w-xs leading-relaxed">
          Excellent work completing your card queue. Here is how your active recall performed:
        </p>

        <div className="grid grid-cols-2 gap-4 w-full my-8">
          <div className="bg-surface/50 border border-border rounded-2xl p-4 flex flex-col items-center">
            <span className="text-[10px] font-bold text-muted uppercase tracking-widest">
              Accuracy
            </span>
            <p className="text-3xl font-black text-foreground mt-1.5 font-mono tabular-nums">
              {accuracyPct}%
            </p>
          </div>
          <div className="bg-surface/50 border border-border rounded-2xl p-4 flex flex-col items-center">
            <span className="text-[10px] font-bold text-muted uppercase tracking-widest">
              Cards Reviewed
            </span>
            <p className="text-3xl font-black text-foreground mt-1.5 font-mono tabular-nums">
              {totalReviewed}
            </p>
          </div>
        </div>

        <div className="w-full flex gap-3 text-xs font-semibold px-2 py-3 bg-surface/30 rounded-xl border border-border mb-6 tabular-nums">
          <div className="flex-1 text-center">
            <span className="text-foreground font-bold">{reviewSummary.gotIt}</span> Got It
          </div>
          <div className="w-px bg-border h-4 self-center" />
          <div className="flex-1 text-center">
            <span className="text-destructive font-bold">{reviewSummary.forgot}</span> Forgot
          </div>
        </div>

        <div className="bg-primary/5 border border-primary/10 rounded-2xl p-4 w-full mb-8 text-center text-xs font-semibold text-foreground/95 leading-relaxed">
          {feedbackMessage}
        </div>

        <div className="w-full space-y-2.5">
          {forgottenCount > 0 && (
            <button
              type="button"
              onClick={onReviewForgotten}
              className="w-full py-3 bg-foreground text-background hover:opacity-90 font-bold text-xs rounded-xl shadow-md transition-opacity flex items-center justify-center gap-2"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Review {forgottenCount} Forgotten Cards
            </button>
          )}

          <button
            type="button"
            onClick={onRestartSession}
            className="w-full py-3 border border-border hover:bg-surface-hover text-foreground font-semibold text-xs rounded-xl transition-colors"
          >
            Restart Session
          </button>

          <button
            type="button"
            onClick={onBackToDashboard}
            className="w-full py-3 border border-border bg-surface hover:bg-surface-hover text-foreground font-semibold text-xs rounded-xl transition-colors"
          >
            Back to Dashboard
          </button>
        </div>
      </motion.div>
    </div>
  );
});
