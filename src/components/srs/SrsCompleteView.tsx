"use client";

import { memo } from "react";
import { m as motion } from "framer-motion";
import { RotateCcw, Trophy } from "lucide-react";
import { Button, Card } from "@/components/ui";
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
        className="w-full"
      >
        <Card padding="lg" className="w-full p-8 relative overflow-hidden flex flex-col items-center text-center">
        <div className="w-14 h-14 bg-surface border border-border text-foreground rounded-2xl flex items-center justify-center mb-5">
          <Trophy className="w-7 h-7" />
        </div>

        <h2 className="font-display text-2xl font-normal text-foreground tracking-tight">Session complete</h2>
        <p className="text-xs text-muted mt-2 max-w-xs leading-relaxed">
          Excellent work completing your card queue. Here is how your active recall performed:
        </p>

        <div className="grid grid-cols-2 gap-3 w-full my-7">
          <div className="bg-surface/60 border border-border rounded-xl p-4 flex flex-col items-center">
            <span className="text-[10px] font-bold text-muted uppercase tracking-widest">
              Accuracy
            </span>
            <p className="text-3xl font-semibold text-foreground mt-1.5 font-mono tabular-nums">
              {accuracyPct}%
            </p>
          </div>
          <div className="bg-surface/60 border border-border rounded-xl p-4 flex flex-col items-center">
            <span className="text-[10px] font-bold text-muted uppercase tracking-widest">
              Cards Reviewed
            </span>
            <p className="text-3xl font-semibold text-foreground mt-1.5 font-mono tabular-nums">
              {totalReviewed}
            </p>
          </div>
        </div>

        <div className="w-full flex gap-3 text-xs font-semibold px-3 py-3 bg-surface/40 rounded-xl border border-border mb-6 tabular-nums">
          <div className="flex-1 text-center">
            <span className="text-foreground font-bold">{reviewSummary.gotIt}</span> Got It
          </div>
          <div className="w-px bg-border h-4 self-center" />
          <div className="flex-1 text-center">
            <span className="text-destructive font-bold">{reviewSummary.forgot}</span> Forgot
          </div>
        </div>

        <div className="bg-surface/50 border border-border rounded-xl p-4 w-full mb-7 text-center text-xs font-medium text-foreground/90 leading-relaxed">
          {feedbackMessage}
        </div>

        <div className="w-full space-y-2.5">
          {forgottenCount > 0 && (
            <Button
              type="button"
              variant="primary"
              size="md"
              onClick={onReviewForgotten}
              className="w-full"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Review {forgottenCount} Forgotten Cards
            </Button>
          )}

          <Button
            type="button"
            variant="secondary"
            size="md"
            onClick={onRestartSession}
            className="w-full"
          >
            Restart Session
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="md"
            onClick={onBackToDashboard}
            className="w-full border border-border"
          >
            Back to Dashboard
          </Button>
        </div>
        </Card>
      </motion.div>
    </div>
  );
});
