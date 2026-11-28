"use client";

import { useState, useEffect, useMemo, useCallback, useDeferredValue } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { Plus, Loader2, MessageCircle, LogIn } from "lucide-react";
import { useNavUserSession } from "@/lib/firebase/useNavUserSession";
import { qaFetch as authFetch } from "@/lib/homeApi";
import { notify } from "@/lib/toast";
import { useAcademicStore } from "@/store/academicStore";
import { Button, EmptyState } from "@/components/ui";
import { ButtonLink } from "@/components/ui/ButtonLink";
import type {
  QAQuestion,
  QuestionCategory,
  QuestionStatus,
} from "@/lib/qa/types";
import { rankQuestions } from "@/lib/qa/types";
import { useAdminStatus } from "@/lib/adminStatus";
import { useQAInteractions } from "@/lib/qa/useQAInteractions";
import { QAConfirmModal } from "./QAConfirmModal";
import QuestionCard from "./QuestionCard";
import QuestionComposer from "./QuestionComposer";
import QuestionThread from "./QuestionThread";
import QASearchBar from "./QASearchBar";

interface QASubjectTabProps {
  subjectName: string;
  resourceId?: string;
}

export default function QASubjectTab({ subjectName, resourceId }: QASubjectTabProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const academicYear = useAcademicStore((s) => s.academicYear);
  const branch = useAcademicStore((s) => s.branch);
  const semester = useAcademicStore((s) => s.semester);
  const { user } = useNavUserSession();
  const signedIn = Boolean(user);
  const currentUid = user?.uid ?? null;

  const [loading, setLoading] = useState(true);
  const [composerOpen, setComposerOpen] = useState(false);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    return new URLSearchParams(window.location.search).get("thread");
  });

  const [searchQuery, setSearchQuery] = useState("");
  const deferredSearch = useDeferredValue(searchQuery);
  const [categoryFilter, setCategoryFilter] = useState<QuestionCategory | "all">("all");
  const [statusFilter, setStatusFilter] = useState<QuestionStatus | "all">("all");

  const { isAdmin } = useAdminStatus();

  const {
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
  } = useQAInteractions({
    notifyOnVoteError: true,
    onQuestionDeleted: (id) => {
      if (activeThreadId === id) setActiveThreadId(null);
    },
  });

  const fetchQuestions = useCallback(
    async (showLoading = false) => {
      if (!currentUid) return;
      if (showLoading) setLoading(true);
      try {
        const params = new URLSearchParams({
          academic_year: academicYear,
          branch,
          semester: String(semester),
          subject_name: subjectName,
        });
        if (resourceId) params.set("resource_id", resourceId);

        const res = await authFetch(`/api/qa/questions?${params}`);
        if (!res.ok) throw new Error();
        const json = await res.json();
        const next = (json.questions || []) as QAQuestion[];
        setQuestions(next);
        applyViewerState(next);
      } catch {
        notify.error("Could not load questions.");
      } finally {
        setLoading(false);
      }
    },
    [
      academicYear,
      applyViewerState,
      branch,
      currentUid,
      resourceId,
      semester,
      setQuestions,
      subjectName,
    ],
  );

  useEffect(() => {
    if (!signedIn) return;

    let active = true;
    const params = new URLSearchParams({
      academic_year: academicYear,
      branch,
      semester: String(semester),
      subject_name: subjectName,
    });
    if (resourceId) params.set("resource_id", resourceId);

    void authFetch(`/api/qa/questions?${params}`)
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
        notify.error("Could not load questions.");
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [
    signedIn,
    academicYear,
    applyViewerState,
    branch,
    semester,
    setQuestions,
    subjectName,
    resourceId,
  ]);

  const handleCreateQuestion = async (data: {
    subject_name: string;
    resource_id?: string;
    resource_title?: string;
    resource_url?: string;
    category: QuestionCategory;
    topic_unit: string;
    body: string;
    attachments: string[];
  }) => {
    const res = await authFetch("/api/qa/questions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        academic_year: academicYear,
        branch,
        semester,
        ...data,
        subject_name: data.subject_name || subjectName,
        resource_id: data.resource_id || resourceId,
      }),
    });
    if (!res.ok) {
      notify.error("Could not post question.");
      return;
    }
    notify.success("Question posted!");
    void fetchQuestions(true);
  };

  const filtered = useMemo(() => {
    let result = questions;
    if (categoryFilter !== "all") {
      result = result.filter((q) => q.category === categoryFilter);
    }
    if (statusFilter !== "all") {
      result = result.filter((q) => q.status === statusFilter);
    }
    if (deferredSearch.trim()) {
      const q = deferredSearch.toLowerCase();
      result = result.filter(
        (item) =>
          item.body.toLowerCase().includes(q) ||
          item.topic_unit?.toLowerCase().includes(q) ||
          item.author_name.toLowerCase().includes(q),
      );
    }
    return rankQuestions(result);
  }, [questions, categoryFilter, statusFilter, deferredSearch]);

  if (!signedIn) {
    return (
      <EmptyState
        icon={<LogIn className="w-10 h-10" />}
        title="Sign in to view the doubt board"
        description="Questions and answers stay behind an account so posts stay accountable. Browse notes freely — sign in only to ask or reply."
        action={
          <ButtonLink
            href={`/login?redirectTo=${encodeURIComponent(
              searchParams.toString()
                ? `${pathname}?${searchParams.toString()}`
                : pathname || "/resources",
            )}`}
            variant="primary"
            size="sm"
            className="rounded-xl"
          >
            Sign in
          </ButtonLink>
        }
      />
    );
  }

  if (activeThreadId) {
    return (
      <div className="py-2">
        <QuestionThread
          questionId={activeThreadId}
          open={true}
          onClose={() => {
            setActiveThreadId(null);
            if (typeof window !== "undefined") {
              const url = new URL(window.location.href);
              url.searchParams.delete("thread");
              window.history.pushState({}, "", url.toString());
            }
          }}
          onQuestionUpdated={fetchQuestions}
        />
      </div>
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

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-foreground">
            Doubt Board · {subjectName}
          </h3>
          <p className="text-xs text-muted mt-0.5">
            Ask questions about paper-format problems, syllabus scope, or share solutions
          </p>
        </div>
        <Button
          variant="primary"
          size="sm"
          onClick={() => setComposerOpen(true)}
          className="rounded-xl shrink-0"
        >
          <Plus className="w-4 h-4" />
          Ask Question
        </Button>
      </div>

      <QASearchBar
        query={searchQuery}
        onQueryChange={setSearchQuery}
        category={categoryFilter}
        onCategoryChange={setCategoryFilter}
        status={statusFilter}
        onStatusChange={setStatusFilter}
      />

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-5 h-5 animate-spin text-muted" />
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<MessageCircle className="w-10 h-10" />}
          title="No questions yet"
          description={
            searchQuery
              ? `No results for "${searchQuery}"`
              : "Be the first to ask a question about this subject!"
          }
        />
      ) : (
        <div className="space-y-4">
          {filtered.map((q) => (
            <QuestionCard
              key={q.id}
              question={q}
              userVote={userVotes[q.id] ?? null}
              isSaved={savedIds.has(q.id)}
              canDelete={Boolean(
                isAdmin || (currentUid && q.author_uid === currentUid),
              )}
              onVote={(v) => void handleVote(q.id, v)}
              onSave={() => void handleSave(q.id)}
              onDelete={() => setConfirmDeleteId(q.id)}
              onClick={() => {
                setActiveThreadId(q.id);
                if (typeof window !== "undefined") {
                  const url = new URL(window.location.href);
                  url.searchParams.set("thread", q.id);
                  window.history.pushState({ thread: q.id }, "", url.toString());
                }
              }}
            />
          ))}
        </div>
      )}

      <QuestionComposer
        open={composerOpen}
        onClose={() => setComposerOpen(false)}
        onSubmit={handleCreateQuestion}
        subjectName={subjectName}
      />
    </div>
  );
}
