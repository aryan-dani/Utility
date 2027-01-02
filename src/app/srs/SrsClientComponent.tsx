"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { PageShell } from "@/components/ui/LayoutPrimitives";
import { SrsCompleteView } from "@/components/srs/SrsCompleteView";
import { SrsDashboard } from "@/components/srs/SrsDashboard";
import { SrsManageView } from "@/components/srs/SrsManageView";
import { SrsReviewView } from "@/components/srs/SrsReviewView";
import { SrsSyncBadge } from "@/components/srs/SrsSyncBadge";
import { buildDeckStatsMap, getDeckStats } from "@/components/srs/srsStats";
import { localDateKey } from "@/lib/dateLocal";
import type { GradeChoice } from "@/lib/srs/scheduling";
import { notify } from "@/lib/toast";
import { preloadable, preloadWhenIdle } from "@/lib/preloadable";
import { useSRSStore, type Deck, type Flashcard } from "@/store/srsStore";

const CreateDeckModal = preloadable(() =>
  import("@/components/srs/CreateDeckModal").then((m) => m.CreateDeckModal),
);

function shuffleCards<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export default function SrsClient() {
  const decks = useSRSStore((s) => s.decks);
  const cards = useSRSStore((s) => s.cards);
  const initialized = useSRSStore((s) => s.initialized);
  const syncing = useSRSStore((s) => s.syncing);
  const syncConflict = useSRSStore((s) => s.syncConflict);
  const pullFromCloud = useSRSStore((s) => s.pullFromCloud);
  const initStore = useSRSStore((s) => s.initStore);
  const createDeck = useSRSStore((s) => s.createDeck);
  const deleteDeck = useSRSStore((s) => s.deleteDeck);
  const addCard = useSRSStore((s) => s.addCard);
  const deleteCard = useSRSStore((s) => s.deleteCard);
  const gradeCard = useSRSStore((s) => s.gradeCard);
  const toggleStarCard = useSRSStore((s) => s.toggleStarCard);
  const addMultipleCards = useSRSStore((s) => s.addMultipleCards);

  const [view, setView] = useState<"dashboard" | "review" | "manage" | "session-complete">(
    "dashboard",
  );
  const [selectedDeckId, setSelectedDeckId] = useState<string | null>(null);
  const [showCreateDeckModal, setShowCreateDeckModal] = useState(false);
  const [legacyImported, setLegacyImported] = useState(false);

  const [reviewQueue, setReviewQueue] = useState<Flashcard[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [reviewSummary, setReviewSummary] = useState<{ gotIt: number; forgot: number } | null>(
    null,
  );
  const [forgottenCards, setForgottenCards] = useState<Flashcard[]>([]);
  const [isStarredOnlyReview, setIsStarredOnlyReview] = useState(false);

  useEffect(() => {
    initStore();
  }, [initStore]);

  useEffect(() => preloadWhenIdle(CreateDeckModal), []);

  const deckStatsMap = useMemo(() => buildDeckStatsMap(decks, cards), [decks, cards]);

  const activeDeck = useMemo(
    () => decks.find((d) => d.id === selectedDeckId) ?? null,
    [decks, selectedDeckId],
  );

  const selectedDeckCards = useMemo(() => {
    if (!selectedDeckId) return [];
    return cards.filter((c) => c.deckId === selectedDeckId);
  }, [cards, selectedDeckId]);

  const speakText = useCallback((text: string) => {
    if (typeof window !== "undefined" && window.speechSynthesis) {
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
    }
  }, []);

  const exportDeck = useCallback(
    (deck: Deck) => {
      const deckCards = cards.filter((c) => c.deckId === deck.id);
      const payload = {
        version: "utility-srs-v1",
        deckName: deck.name,
        cards: deckCards.map((c) => ({ question: c.question, answer: c.answer })),
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `deck-${deck.name.toLowerCase().replace(/\s+/g, "-")}.json`;
      a.click();
      URL.revokeObjectURL(url);
      notify.success("Deck exported");
    },
    [cards],
  );

  const handleImportDeck = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          const data = JSON.parse(ev.target?.result as string);
          if (data.deckName && Array.isArray(data.cards)) {
            const newD = createDeck(data.deckName);
            addMultipleCards(newD.id, data.cards);
            notify.success(
              `Imported deck "${data.deckName}" with ${data.cards.length} cards`,
            );
          } else {
            notify.error(
              "Invalid deck format. File must contain deckName and cards array.",
            );
          }
        } catch {
          notify.error("Could not parse JSON file.");
        }
      };
      reader.readAsText(file);
      e.target.value = "";
    },
    [addMultipleCards, createDeck],
  );

  const startReview = useCallback(
    (deckId: string, starredOnly = false) => {
      const today = localDateKey();
      const activeCards = cards.filter((c) => c.deckId === deckId);
      const queue = starredOnly
        ? activeCards.filter((c) => c.starred)
        : activeCards.filter((c) => c.nextReviewDate <= today);

      if (queue.length === 0) {
        if (starredOnly) notify.error("No starred cards in this deck.");
        return;
      }

      setIsStarredOnlyReview(starredOnly);
      setReviewQueue(shuffleCards(queue));
      setCurrentIndex(0);
      setReviewSummary({ gotIt: 0, forgot: 0 });
      setForgottenCards([]);
      setSelectedDeckId(deckId);
      setView("review");
    },
    [cards],
  );

  const handleGradeCard = useCallback(
    (card: Flashcard, grade: GradeChoice) => {
      const remembered = grade !== "hard";
      gradeCard(card.id, grade);

      if (!remembered) {
        setForgottenCards((prev) =>
          prev.some((c) => c.id === card.id) ? prev : [...prev, card],
        );
      }

      setReviewSummary((prev) =>
        prev
          ? {
              gotIt: prev.gotIt + (remembered ? 1 : 0),
              forgot: prev.forgot + (remembered ? 0 : 1),
            }
          : null,
      );
    },
    [gradeCard],
  );

  const handleToggleStarInReview = useCallback(
    (cardId: string) => {
      toggleStarCard(cardId);
      setReviewQueue((prev) =>
        prev.map((item) =>
          item.id === cardId ? { ...item, starred: !item.starred } : item,
        ),
      );
    },
    [toggleStarCard],
  );

  const startForgottenReview = useCallback(() => {
    if (forgottenCards.length === 0) return;
    setReviewQueue(shuffleCards(forgottenCards));
    setCurrentIndex(0);
    setReviewSummary({ gotIt: 0, forgot: 0 });
    setForgottenCards([]);
    setView("review");
  }, [forgottenCards]);

  const restartFullSession = useCallback(() => {
    if (!selectedDeckId) return;
    startReview(selectedDeckId, isStarredOnlyReview);
  }, [isStarredOnlyReview, selectedDeckId, startReview]);

  const quitToDashboard = useCallback(() => {
    setView("dashboard");
    setReviewSummary(null);
  }, []);

  const handleManageDeck = useCallback((deckId: string) => {
    setSelectedDeckId(deckId);
    setView("manage");
  }, []);

  const handleAdvanceIndex = useCallback(() => {
    setCurrentIndex((prev) => prev + 1);
  }, []);

  const handleCompleteSession = useCallback(() => {
    setView("session-complete");
  }, []);

  const handleOpenCreateModal = useCallback(() => {
    setShowCreateDeckModal(true);
  }, []);

  if (!initialized) {
    return (
      <div className="flex-1 flex items-center justify-center min-h-[60vh]">
        <div className="w-8 h-8 border-2 border-border border-t-foreground rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <PageShell>
      {syncConflict && (
        <div role="alert" className="mb-4 space-y-2 rounded-lg border border-border p-3 text-sm">
          <p className="font-medium">Your flashcards changed in another session.</p>
          <p>Export the decks you want to keep before loading the server version.</p>
          <button
            type="button"
            disabled={syncing}
            className="min-h-11 px-2 font-medium underline underline-offset-2"
            onClick={() => {
              if (window.confirm("Replace the flashcards on this device with the server version?")) {
                void pullFromCloud(true);
              }
            }}
          >
            Load server version
          </button>
        </div>
      )}
      {!legacyImported && view === "dashboard" && useSRSStore.getState().hasLegacyCards() && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-border p-3 text-sm">
          <p>Flashcards from an earlier version are saved on this device.</p>
          <button
            type="button"
            disabled={syncing}
            className="min-h-11 px-2 font-medium underline underline-offset-2"
            onClick={() => {
              if (useSRSStore.getState().importLegacyCards()) {
                setLegacyImported(true);
                notify.success("Flashcards imported on this device.");
              } else {
                notify.error("Import unavailable. Wait for sync to finish and try again.");
              }
            }}
          >
            Import my flashcards
          </button>
        </div>
      )}
      <SrsSyncBadge />

      {view === "dashboard" && (
        <SrsDashboard
          decks={decks}
          cards={cards}
          deckStatsMap={deckStatsMap}
          reviewSummary={reviewSummary}
          onDismissSummary={() => setReviewSummary(null)}
          onOpenCreateModal={handleOpenCreateModal}
          onImportDeckFile={handleImportDeck}
          onExportDeck={exportDeck}
          onDeleteDeck={deleteDeck}
          onStartReview={startReview}
          onManageDeck={handleManageDeck}
        />
      )}

      {view === "review" && reviewQueue.length > 0 && (
        <SrsReviewView
          reviewQueue={reviewQueue}
          currentIndex={currentIndex}
          onGradeCard={handleGradeCard}
          onAdvanceIndex={handleAdvanceIndex}
          onCompleteSession={handleCompleteSession}
          onToggleStar={handleToggleStarInReview}
          onSpeakText={speakText}
          onQuit={quitToDashboard}
        />
      )}

      {view === "manage" && activeDeck && (
        <SrsManageView
          deck={activeDeck}
          deckCards={selectedDeckCards}
          stats={getDeckStats(deckStatsMap, activeDeck.id)}
          onBack={() => setView("dashboard")}
          onAddCard={addCard}
          onDeleteCard={deleteCard}
          onToggleStarCard={toggleStarCard}
        />
      )}

      {view === "session-complete" && reviewSummary && (
        <SrsCompleteView
          reviewSummary={reviewSummary}
          forgottenCount={forgottenCards.length}
          onReviewForgotten={startForgottenReview}
          onRestartSession={restartFullSession}
          onBackToDashboard={quitToDashboard}
        />
      )}

      <CreateDeckModal
        open={showCreateDeckModal}
        onClose={() => setShowCreateDeckModal(false)}
        onCreateDeck={createDeck}
      />
    </PageShell>
  );
}
