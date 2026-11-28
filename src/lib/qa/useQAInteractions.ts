"use client";

import { useCallback, useState } from "react";
import { qaFetch as authFetch } from "@/lib/homeApi";
import type { QAQuestion, VoteValue } from "@/lib/qa/types";
import { notify } from "@/lib/toast";

interface UseQAInteractionsOptions {
  removeOnUnsave?: boolean;
  onUnsaveRevert?: () => void;
  onQuestionDeleted?: (questionId: string) => void;
  notifyOnVoteError?: boolean;
}

export function useQAInteractions(options: UseQAInteractionsOptions = {}) {
  const {
    removeOnUnsave = false,
    onUnsaveRevert,
    onQuestionDeleted,
    notifyOnVoteError = false,
  } = options;

  const [questions, setQuestions] = useState<QAQuestion[]>([]);
  const [userVotes, setUserVotes] = useState<Record<string, VoteValue | null>>({});
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const applyViewerState = useCallback((next: QAQuestion[]) => {
    const votes: Record<string, VoteValue | null> = {};
    const saved = new Set<string>();
    for (const q of next) {
      if (q.user_vote === 1 || q.user_vote === -1) votes[q.id] = q.user_vote;
      if (q.is_saved) saved.add(q.id);
    }
    setUserVotes(votes);
    setSavedIds(saved);
  }, []);

  const handleVote = useCallback(
    async (questionId: string, value: VoteValue) => {
      const old = userVotes[questionId] ?? null;
      const isToggle = old === value;
      const delta = isToggle ? -1 : old ? 0 : 1;

      setUserVotes((prev) => ({ ...prev, [questionId]: isToggle ? null : value }));
      setQuestions((prev) =>
        prev.map((q) =>
          q.id === questionId ? { ...q, upvotes: q.upvotes + delta } : q,
        ),
      );

      try {
        const res = await authFetch("/api/qa/vote", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            target_type: "question",
            target_id: questionId,
            value,
          }),
        });
        if (!res.ok) throw new Error(`vote ${res.status}`);
      } catch {
        setUserVotes((prev) => ({ ...prev, [questionId]: old }));
        setQuestions((prev) =>
          prev.map((q) =>
            q.id === questionId ? { ...q, upvotes: q.upvotes - delta } : q,
          ),
        );
        if (notifyOnVoteError) notify.error("Vote failed.");
      }
    },
    [notifyOnVoteError, userVotes],
  );

  const handleSave = useCallback(
    async (questionId: string) => {
      if (removeOnUnsave) {
        setQuestions((prev) => prev.filter((q) => q.id !== questionId));
        try {
          const res = await authFetch("/api/qa/save", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ question_id: questionId }),
          });
          if (!res.ok) throw new Error(`unsave ${res.status}`);
        } catch {
          onUnsaveRevert?.();
        }
        return;
      }

      const wasSaved = savedIds.has(questionId);
      setSavedIds((prev) => {
        const next = new Set(prev);
        if (wasSaved) next.delete(questionId);
        else next.add(questionId);
        return next;
      });
      try {
        const res = await authFetch("/api/qa/save", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ question_id: questionId }),
        });
        if (!res.ok) throw new Error(`save ${res.status}`);
      } catch {
        setSavedIds((prev) => {
          const next = new Set(prev);
          if (wasSaved) next.add(questionId);
          else next.delete(questionId);
          return next;
        });
      }
    },
    [onUnsaveRevert, removeOnUnsave, savedIds],
  );

  const performDeleteQuestion = useCallback(
    async (questionId: string) => {
      setConfirmDeleteId(null);
      setDeletingId(questionId);
      try {
        const res = await authFetch(`/api/qa/questions/${questionId}`, {
          method: "DELETE",
        });
        if (!res.ok) throw new Error();
        setQuestions((prev) => prev.filter((q) => q.id !== questionId));
        onQuestionDeleted?.(questionId);
        notify.success("Question deleted.");
      } catch {
        notify.error("Could not delete question.");
      } finally {
        setDeletingId(null);
      }
    },
    [onQuestionDeleted],
  );

  return {
    questions,
    setQuestions,
    userVotes,
    savedIds,
    confirmDeleteId,
    setConfirmDeleteId,
    deletingId,
    applyViewerState,
    handleVote,
    handleSave,
    performDeleteQuestion,
  };
}
