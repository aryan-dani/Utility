"use client";

import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { Button, Card, EmptyState, Select, Skeleton } from "@/components/ui";
import { utilityFetch } from "@/lib/utilityServer";
import { useAcademicStore } from "@/store/academicStore";
import { useSRSStore } from "@/store/srsStore";
import { notify } from "@/lib/toast";

type PackCard = { question?: string; answer?: string };
type PackQuiz = {
  question?: string;
  options?: string[];
  correctIndex?: number;
  explanation?: string;
};

interface CachedStudyPack {
  cards: PackCard[];
  quiz: PackQuiz[];
  createdAt: string | null;
  empty: boolean;
}

const studyPackCache = new Map<number, CachedStudyPack>();

export function StudyPackPanel() {
  const semester = useAcademicStore((s) => s.semester);
  const decks = useSRSStore((s) => s.decks);
  const createDeck = useSRSStore((s) => s.createDeck);
  const addMultipleCards = useSRSStore((s) => s.addMultipleCards);

  const [packState, setPackState] = useState<{
    semester: number;
    loaded: boolean;
    cards: PackCard[];
    quiz: PackQuiz[];
    createdAt: string | null;
    empty: boolean;
  }>(() => {
    const cached = studyPackCache.get(semester);
    if (cached) {
      return { semester, loaded: true, ...cached };
    }
    return {
      semester,
      loaded: false,
      cards: [],
      quiz: [],
      createdAt: null,
      empty: false,
    };
  });
  const [deckId, setDeckId] = useState("");

  useEffect(() => {
    const cached = studyPackCache.get(semester);
    if (cached) {
      let cancelled = false;
      queueMicrotask(() => {
        if (!cancelled) {
          setPackState({ semester, loaded: true, ...cached });
        }
      });
      return () => {
        cancelled = true;
      };
    }

    let cancelled = false;
    void (async () => {
      const res = await utilityFetch(`/v1/study-pack?semester=${semester}`);
      if (cancelled) return;
      if (!res?.ok) {
        const entry: CachedStudyPack = {
          cards: [],
          quiz: [],
          createdAt: null,
          empty: true,
        };
        studyPackCache.set(semester, entry);
        setPackState({ semester, loaded: true, ...entry });
        return;
      }
      const data = (await res.json()) as {
        pack?: { flashcards?: PackCard[]; quiz?: PackQuiz[] } | null;
        created_at?: string;
      };
      const flashcards = (
        Array.isArray(data.pack?.flashcards) ? data.pack.flashcards : []
      ).filter((card) => card.question && card.answer);
      const questions = (
        Array.isArray(data.pack?.quiz) ? data.pack.quiz : []
      ).filter((item) => item.question);
      const entry: CachedStudyPack = {
        cards: flashcards,
        quiz: questions,
        createdAt: data.created_at || null,
        empty: flashcards.length === 0 && questions.length === 0,
      };
      studyPackCache.set(semester, entry);
      setPackState({ semester, loaded: true, ...entry });
    })();
    return () => {
      cancelled = true;
    };
  }, [semester]);

  const { loaded, cards, quiz, createdAt, empty } =
    packState.semester === semester
      ? packState
      : { loaded: false, cards: [], quiz: [], createdAt: null, empty: false };

  const copyCards = () => {
    const items = cards.map((card) => ({
      question: String(card.question),
      answer: String(card.answer),
    }));
    if (items.length === 0) return;
    const existing = decks.find((deck) => deck.id === deckId);
    const deck = existing ?? createDeck(`Semester ${semester} pack`);
    addMultipleCards(deck.id, items);
    notify.success(`Added ${items.length} cards to ${deck.name}`);
  };

  return (
    <Card padding="md" className="space-y-4">
      <div className="flex items-center gap-2">
        <Sparkles className="w-4 h-4 text-muted" />
        <h2 className="text-sm font-semibold text-foreground">
          Semester {semester} study pack
        </h2>
      </div>
      {!loaded ? (
        <div className="space-y-2.5" aria-busy="true" aria-label="Loading nightly pack">
          <Skeleton className="h-4 w-48" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : empty ? (
        <EmptyState
          className="py-8"
          title="No pack for this semester yet"
          description="A fresh pack is generated at 04:45 IST from the notes already in the vault."
        />
      ) : (
        <>
          <p className="text-xs text-muted font-medium">
            {cards.length} flashcards
            {quiz.length ? ` and ${quiz.length} quiz questions` : ""}
            {createdAt ? ` · ${new Date(createdAt).toLocaleDateString()}` : ""}
          </p>
          <ul className="space-y-2">
            {cards.slice(0, 5).map((card, index) => (
              <li
                key={`${card.question}-${index}`}
                className="rounded-xl border border-border bg-surface/40 px-3.5 py-2.5 text-sm"
              >
                <p className="font-medium text-foreground">{card.question}</p>
                <p className="text-xs text-muted mt-0.5 leading-relaxed">{card.answer}</p>
              </li>
            ))}
          </ul>
          {quiz.length > 0 ? (
            <ul className="space-y-2">
              {quiz.slice(0, 5).map((item, index) => {
                const options = item.options || [];
                const correct = options[item.correctIndex ?? 0];
                return (
                  <li
                    key={`${item.question}-${index}`}
                    className="rounded-xl border border-border bg-surface/40 px-3.5 py-2.5 text-sm"
                  >
                    <p className="font-medium text-foreground">{item.question}</p>
                    <p className="text-xs text-muted mt-0.5 leading-relaxed">
                      {correct || item.explanation || "See the explanation in review."}
                    </p>
                  </li>
                );
              })}
            </ul>
          ) : null}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Select<string>
              value={deckId}
              onChange={setDeckId}
              size="sm"
              className="min-w-[180px]"
              options={[
                { value: "", label: "New semester deck" },
                ...decks.map((deck) => ({ value: deck.id, label: deck.name })),
              ]}
            />
            <Button type="button" size="sm" onClick={copyCards} disabled={cards.length === 0}>
              Copy cards into deck
            </Button>
          </div>
        </>
      )}
    </Card>
  );
}
