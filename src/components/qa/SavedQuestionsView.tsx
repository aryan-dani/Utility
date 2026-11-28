"use client";

import { useState, useEffect, useCallback } from "react";
import { Bookmark } from "lucide-react";
import { useNavUserSession } from "@/lib/firebase/useNavUserSession";
import { qaFetch as authFetch } from "@/lib/homeApi";
import { notify } from "@/lib/toast";
import { EmptyState, Skeleton } from "@/components/ui";
import { useAdminStatus } from "@/lib/adminStatus";
import { useQAInteractions } from "@/lib/qa/useQAInteractions";
import type { QAQuestion } from "@/lib/qa/types";
import { QAConfirmModal } from "./QAConfirmModal";
import QuestionCard from "./QuestionCard";
import QuestionThread from "./QuestionThread";

interface SavedQuestionsViewProps {
  onOpenThread?: (questionId: string) => void;
}

export default function SavedQuestionsView({ onOpenThread }: SavedQuestionsViewProps = {}) {
  const { user } = useNavUserSession();
  const currentUid = user?.uid ?? null;
  const [loading, setLoading] = useState(true);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const { isAdmin } = useAdminStatus();

  const [refreshTick, setRefreshTick] = useState(0);

  const {
    questions,
    setQuestions,
    userVotes,
    confirmDeleteId,
    setConfirmDeleteId,
    deletingId,
    applyViewerState,
    handleVote,
    handleSave,
    performDeleteQuestion,
  } = useQAInteractions({
    removeOnUnsave: true,
    onUnsaveRevert: () => setRefreshTick((t) => t + 1),
    onQuestionDeleted: (id) => {
      if (activeThreadId === id) setActiveThreadId(null);
    },
  });

  const fetchSaved = useCallback(
    async (showLoading = false) => {
      if (!currentUid) return;
      if (showLoading) setLoading(true);
      try {
        const res = await authFetch("/api/qa/saved");
        if (!res.ok) throw new Error();
        const json = await res.json();
        const next = (json.questions || []) as QAQuestion[];
        setQuestions(next);
        applyViewerState(next);
      } catch {
        notify.error("Could not load saved questions.");
      } finally {
        setLoading(false);
      }
    },
    [applyViewerState, currentUid, setQuestions],
  );

  useEffect(() => {
    if (!currentUid) return;
    let active = true;

    authFetch("/api/qa/saved")
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((json) => {
        if (!active) return;
        const next = (json.questions || []) as QAQuestion[];
        setQuestions(next);
        applyViewerState(next);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        notify.error("Could not load saved questions.");
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [applyViewerState, currentUid, refreshTick, setQuestions]);

  if (!currentUid) {
    return (
      <EmptyState
        icon={<Bookmark className="w-10 h-10" />}
        title="Sign in to see saved questions"
        description="Your bookmarked question threads will appear here."
      />
    );
  }

  if (loading) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading saved questions">
        <Skeleton className="h-36 w-full rounded-2xl" />
        <Skeleton className="h-36 w-full rounded-2xl" />
      </div>
    );
  }

  if (questions.length === 0) {
    return (
      <EmptyState
        icon={<Bookmark className="w-10 h-10" />}
        title="No saved questions"
        description="Bookmark questions you want to come back to. They will show up here."
      />
    );
  }

  if (activeThreadId && !onOpenThread) {
    return (
      <QuestionThread
        questionId={activeThreadId}
        open={true}
        onClose={() => setActiveThreadId(null)}
        onQuestionUpdated={fetchSaved}
      />
    );
  }

  return (
    <div className="space-y-4">
      <QAConfirmModal
        open={confirmDeleteId !== null}
        title="Delete question?"
        description="Delete this question and all its answers? This cannot be undone."
        busy={deletingId !== null}
        onCancel={() => setConfirmDeleteId(null)}
        onConfirm={() => {
          if (confirmDeleteId) void performDeleteQuestion(confirmDeleteId);
        }}
      />

      {questions.map((q) => (
        <QuestionCard
          key={q.id}
          question={q}
          userVote={userVotes[q.id] ?? null}
          isSaved={true}
          canDelete={Boolean(isAdmin || q.author_uid === currentUid)}
          onVote={(v) => void handleVote(q.id, v)}
          onSave={() => void handleSave(q.id)}
          onDelete={() => setConfirmDeleteId(q.id)}
          onClick={() => (onOpenThread ? onOpenThread(q.id) : setActiveThreadId(q.id))}
        />
      ))}
    </div>
  );
}
