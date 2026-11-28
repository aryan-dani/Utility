"use client";

import { memo, useMemo, useState } from "react";
import { BookOpen, CheckCircle2, HelpCircle, Loader2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { logActivity } from "@/lib/activity";
import type { QuizQuestion } from "@/lib/ask/types";

interface AskQuizTabProps {
  subjects: string[];
  quizTopic: string;
  onTopicChange: (topic: string) => void;
  quizQuestions: QuizQuestion[];
  isGenerating: boolean;
  onGenerate: (e?: React.FormEvent) => void;
}

export const AskQuizTab = memo(function AskQuizTab({
  subjects,
  quizTopic,
  onTopicChange,
  quizQuestions,
  isGenerating,
  onGenerate,
}: AskQuizTabProps) {
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [lastQuizRef, setLastQuizRef] = useState(quizQuestions);

  if (lastQuizRef !== quizQuestions) {
    setLastQuizRef(quizQuestions);
    setSelectedAnswers({});
    setQuizSubmitted(false);
  }

  const score = useMemo(() => {
    let correct = 0;
    for (const q of quizQuestions) {
      if (selectedAnswers[q.id] === q.correctIndex) correct += 1;
    }
    return correct;
  }, [quizQuestions, selectedAnswers]);

  return (
    <div className="p-4 sm:p-6 overflow-y-auto min-h-0 h-full flex flex-col items-center">
      <div className="w-full max-w-2xl mb-8">
        <form onSubmit={onGenerate} className="flex gap-2">
          <Input
            type="text"
            inputSize="sm"
            placeholder="Enter a topic for your quiz (e.g. OS Memory Management, Computer Networks)..."
            value={quizTopic}
            onChange={(e) => onTopicChange(e.target.value)}
            disabled={isGenerating}
            className="flex-1 shadow-xs"
          />
          <Button
            type="submit"
            disabled={isGenerating || !quizTopic.trim()}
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
                <HelpCircle className="w-3.5 h-3.5" />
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
            AI is crafting your quiz...
          </p>
          <p className="text-xs text-muted max-w-xs">
            Analyzing your syllabus and resource vault to create challenging MCQs.
          </p>
        </div>
      ) : quizQuestions.length > 0 ? (
        <div className="w-full max-w-2xl space-y-8 pb-12">
          {quizQuestions.map((q, qIndex) => (
            <div
              key={q.id}
              className="bg-card border border-border p-6 sm:p-8 rounded-2xl shadow-sm content-visibility-auto"
            >
              <div className="flex items-center justify-between mb-4">
                <span className="text-xs font-bold uppercase tracking-wider text-muted bg-surface px-2.5 py-1 rounded-md border border-border shadow-xs">
                  Question {qIndex + 1}
                </span>
              </div>

              <h3 className="text-base sm:text-lg font-bold text-foreground mb-6 leading-snug">
                {q.question}
              </h3>

              <div className="grid grid-cols-1 gap-px bg-border/60 rounded-xl overflow-hidden border border-border/70 shadow-sm">
                {q.options.map((opt, optIdx) => {
                  const isSelected = selectedAnswers[q.id] === optIdx;
                  const isCorrect = q.correctIndex === optIdx;

                  let btnStyle = "bg-card hover:bg-surface/50 text-foreground";
                  if (quizSubmitted) {
                    if (isCorrect) {
                      btnStyle = "bg-foreground/10 text-foreground font-bold";
                    } else if (isSelected && !isCorrect) {
                      btnStyle = "bg-destructive/10 text-destructive font-semibold";
                    }
                  } else if (isSelected) {
                    btnStyle = "bg-foreground text-background font-semibold";
                  }

                  return (
                    <button
                      key={optIdx}
                      type="button"
                      disabled={quizSubmitted}
                      onClick={() =>
                        setSelectedAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                      }
                      className={`w-full flex items-center justify-between p-4 text-sm text-left transition-colors ${btnStyle}`}
                    >
                      <span>{opt}</span>
                      {quizSubmitted && isCorrect && (
                        <CheckCircle2 className="w-4 h-4 text-foreground shrink-0 ml-2" />
                      )}
                      {quizSubmitted && isSelected && !isCorrect && (
                        <XCircle className="w-4 h-4 text-destructive shrink-0 ml-2" />
                      )}
                    </button>
                  );
                })}
              </div>

              {quizSubmitted && (
                <div className="mt-6 p-4 rounded-xl bg-surface border border-border text-xs text-muted leading-relaxed space-y-3">
                  <div>
                    <span className="font-semibold text-foreground block mb-1">
                      Explanation:
                    </span>
                    <p>{q.explanation}</p>
                  </div>
                  {q.citations && q.citations.length > 0 && (
                    <div className="pt-2.5 border-t border-border/40 flex flex-wrap gap-1.5 items-center">
                      <span className="font-bold text-[9px] text-muted uppercase tracking-wider mr-1">
                        Cited Sources:
                      </span>
                      {q.citations.map((cite, idx) => {
                        const cleanedCite = cite
                          .replace(/^\[?SOURCE:\s*/i, "")
                          .replace(/\]$/, "")
                          .trim();
                        if (
                          !cleanedCite ||
                          cleanedCite.toLowerCase() ===
                            "leave empty array if no context snippet was used."
                        ) {
                          return null;
                        }
                        return (
                          <span
                            key={idx}
                            className="inline-flex items-center gap-1 bg-card px-2.5 py-0.5 border border-border text-[9px] font-bold text-foreground rounded-md shadow-xs"
                          >
                            <BookOpen className="w-3 h-3 text-muted shrink-0" />
                            {cleanedCite}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}

          <div className="bg-surface border border-border p-6 flex flex-col sm:flex-row items-center justify-between gap-4 rounded-2xl shadow-sm">
            <div>
              {quizSubmitted ? (
                <>
                  <p className="text-lg font-bold text-foreground mb-1 tabular-nums">
                    Your Score: {score} / {quizQuestions.length}
                  </p>
                  <p className="text-xs text-muted">
                    {score === quizQuestions.length
                      ? "Perfect score! Excellent work."
                      : "Keep practicing to master these concepts!"}
                  </p>
                </>
              ) : (
                <>
                  <p className="text-base font-bold text-foreground mb-1">Ready to submit?</p>
                  <p className="text-xs text-muted">
                    Make sure you&apos;ve answered all questions before submitting.
                  </p>
                </>
              )}
            </div>

            <div className="flex gap-2 w-full sm:w-auto">
              {quizSubmitted ? (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedAnswers({});
                    setQuizSubmitted(false);
                  }}
                  className="flex-1 sm:flex-none px-6 py-3 bg-surface border border-border hover:bg-surface-hover rounded-xl text-sm font-semibold text-foreground transition-colors shadow-xs"
                >
                  Retake Quiz
                </button>
              ) : (
                <button
                  type="button"
                  disabled={Object.keys(selectedAnswers).length < quizQuestions.length}
                  onClick={() => {
                    setQuizSubmitted(true);
                    logActivity("quiz_submitted", quizQuestions.length);
                  }}
                  className="flex-1 sm:flex-none px-6 py-3 bg-foreground text-background rounded-xl text-sm font-semibold disabled:opacity-30 hover:opacity-90 transition-opacity shadow-sm"
                >
                  Submit Answers
                </button>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center text-center my-12 px-4 max-w-sm">
          <div className="w-16 h-16 bg-surface border border-border flex items-center justify-center mb-6 rounded-2xl shadow-sm">
            <HelpCircle className="w-8 h-8 text-muted" />
          </div>
          <h3 className="text-lg font-bold text-foreground mb-2">AI Practice Quiz</h3>
          <p className="text-sm text-muted leading-relaxed">
            Test your knowledge with AI-generated multiple-choice questions grounded in your
            course materials.
          </p>
        </div>
      )}
    </div>
  );
});
