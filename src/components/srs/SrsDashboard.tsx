"use client";

import { memo, useDeferredValue, useMemo, useRef, useState } from "react";
import { m as motion } from "framer-motion";
import {
  BookOpen,
  Calendar,
  Download,
  FolderOpen,
  Layers,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Modal } from "@/components/ui/Modal";
import { StudyPackPanel } from "@/components/srs/StudyPackPanel";
import { getDeckStats, type DeckStats } from "@/components/srs/srsStats";
import { useMotionSafe } from "@/lib/motion";
import type { Deck, Flashcard } from "@/store/srsStore";

const LEITNER_COLORS = [
  "bg-foreground/20",
  "bg-foreground/40",
  "bg-foreground/60",
  "bg-foreground/80",
  "bg-foreground",
] as const;

interface SrsDashboardProps {
  decks: Deck[];
  cards: Flashcard[];
  deckStatsMap: Map<string, DeckStats>;
  reviewSummary: { gotIt: number; forgot: number } | null;
  onDismissSummary: () => void;
  onOpenCreateModal: () => void;
  onImportDeckFile: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onExportDeck: (deck: Deck) => void;
  onDeleteDeck: (deckId: string) => void;
  onStartReview: (deckId: string, starredOnly?: boolean) => void;
  onManageDeck: (deckId: string) => void;
}

export const SrsDashboard = memo(function SrsDashboard({
  decks,
  cards,
  deckStatsMap,
  reviewSummary,
  onDismissSummary,
  onOpenCreateModal,
  onImportDeckFile,
  onExportDeck,
  onDeleteDeck,
  onStartReview,
  onManageDeck,
}: SrsDashboardProps) {
  const motionSafe = useMotionSafe();
  const [searchQuery, setSearchQuery] = useState("");
  const deferredSearch = useDeferredValue(searchQuery);
  const [pendingDeleteDeck, setPendingDeleteDeck] = useState<Deck | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const searchNeedle = deferredSearch.trim().toLowerCase();

  // Single O(C) pass builds deck match set only when searching
  const filteredDecks = useMemo(() => {
    const sortedDecks = [...decks].sort((a, b) => getDeckStats(deckStatsMap, b.id).due - getDeckStats(deckStatsMap, a.id).due);
    if (!searchNeedle) return sortedDecks;
    const matchingCardDecks = new Set<string>();
    for (const card of cards) {
      if (matchingCardDecks.has(card.deckId)) continue;
      if (
        card.question.toLowerCase().includes(searchNeedle) ||
        card.answer.toLowerCase().includes(searchNeedle)
      ) {
        matchingCardDecks.add(card.deckId);
      }
    }
    return sortedDecks.filter(
      (deck) =>
        deck.name.toLowerCase().includes(searchNeedle) ||
        matchingCardDecks.has(deck.id),
    );
  }, [cards, decks, deckStatsMap, searchNeedle]);

  return (
    <div className="space-y-8">
      <PageHeader
        className="pb-6 border-b border-border"
        title="Flashcards (SRS)"
        description="Decks with cards due today appear first."
        actions={
          <>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 text-xs font-semibold border border-border bg-surface hover:bg-surface-hover rounded-xl px-4 py-2.5 transition-colors text-foreground"
              title="Import Deck from JSON"
            >
              <Upload className="w-4 h-4" />
              Import Deck
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              className="hidden"
              onChange={onImportDeckFile}
            />
            <button
              onClick={onOpenCreateModal}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-background bg-foreground hover:bg-foreground/90 rounded-xl px-4 py-2.5 transition-opacity shadow-sm"
            >
              <Plus className="w-4 h-4" />
              Create Deck
            </button>
          </>
        }
      />



      {decks.length > 0 && (
        <div className="relative max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search decks and cards…"
            aria-label="Search decks and cards"
            className="w-full h-10 pl-9 pr-8 rounded-xl border border-border bg-card text-sm text-foreground placeholder:text-muted outline-none focus:ring-1 focus:ring-foreground"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted hover:text-foreground transition-colors"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {reviewSummary && (reviewSummary.gotIt > 0 || reviewSummary.forgot > 0) && (
        <motion.div
          initial={motionSafe.reduce ? false : { opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: motionSafe.duration, ease: motionSafe.ease }}
          className="bg-surface border border-border rounded-2xl p-4 flex justify-between items-center"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-primary/10 text-primary border border-primary/20 rounded-xl flex items-center justify-center">
              <Sparkles className="w-4.5 h-4.5" />
            </div>
            <div>
              <h4 className="text-xs font-bold text-foreground">Review Completed!</h4>
              <p className="text-[10px] text-muted font-medium mt-0.5">
                You reviewed {reviewSummary.gotIt + reviewSummary.forgot} cards:{" "}
                {reviewSummary.gotIt} got it, {reviewSummary.forgot} forgot.
              </p>
            </div>
          </div>
          <button
            onClick={onDismissSummary}
            className="text-xs text-muted hover:text-foreground font-semibold px-2 py-1 rounded-lg transition-colors"
          >
            Dismiss
          </button>
        </motion.div>
      )}

      {decks.length === 0 && (
        <div className="text-center py-16 border border-dashed border-border rounded-2xl bg-card">
          <FolderOpen className="w-10 h-10 text-muted/50 mx-auto mb-4" />
          <h3 className="text-sm font-bold text-foreground">No card decks yet</h3>
          <p className="text-xs text-muted mt-1 max-w-[280px] mx-auto leading-relaxed">
            Create a deck to start organizing your definitions, formulas, or general syllabus
            concepts.
          </p>
          <button
            onClick={onOpenCreateModal}
            className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold border border-border bg-surface hover:bg-surface-hover rounded-xl px-3.5 py-2 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Get Started
          </button>
        </div>
      )}

      {decks.length > 0 && searchNeedle && filteredDecks.length === 0 && (
        <div className="text-center py-12 border border-dashed border-border rounded-2xl bg-card">
          <Search className="w-8 h-8 text-muted/40 mx-auto mb-3" />
          <h3 className="text-sm font-bold text-foreground">No matches</h3>
          <p className="text-xs text-muted mt-1">
            Nothing in your decks matches &ldquo;{searchQuery.trim()}&rdquo;.
          </p>
        </div>
      )}

      {filteredDecks.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-px bg-border/60 rounded-xl overflow-hidden border border-border/70 shadow-sm">
          {filteredDecks.map((deck) => {
            const stat = getDeckStats(deckStatsMap, deck.id);
            const { total, due, starred, mastery, boxes } = stat;

            return (
              <div
                key={deck.id}
                className="group flex flex-col justify-between bg-card p-5 transition-colors relative overflow-hidden content-visibility-auto"
              >
                {/* Mastery Progress Bar */}
                <div className="absolute top-0 left-0 right-0 h-1 bg-surface overflow-hidden">
                  <div
                    className="h-full w-full bg-foreground origin-left transition-transform duration-500"
                    style={{ transform: `scaleX(${mastery / 100})` }}
                  />
                </div>

                <div>
                  <div className="flex justify-between items-start mb-4">
                    <div className="p-2 bg-surface rounded-xl border border-border/80 text-muted group-hover:text-primary transition-colors">
                      <BookOpen className="w-4 h-4" />
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => onExportDeck(deck)}
                        className="opacity-100 md:opacity-0 md:group-hover:opacity-100 p-2 min-h-11 min-w-11 md:p-1.5 md:min-h-0 md:min-w-0 text-muted hover:text-foreground rounded-lg transition-opacity inline-flex items-center justify-center"
                        title="Export Deck to JSON"
                        aria-label={`Export deck ${deck.name}`}
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => setPendingDeleteDeck(deck)}
                        className="opacity-100 md:opacity-0 md:group-hover:opacity-100 p-2 min-h-11 min-w-11 md:p-1.5 md:min-h-0 md:min-w-0 text-muted hover:text-destructive rounded-lg transition-opacity inline-flex items-center justify-center"
                        title="Delete Deck"
                        aria-label={`Delete deck ${deck.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <h3 className="text-sm font-bold text-foreground truncate">{deck.name}</h3>

                  <div className="flex items-center gap-4 mt-4 text-[10px] font-bold text-muted uppercase select-none">
                    <span className="flex items-center gap-1 tabular-nums">
                      <Layers className="w-3.5 h-3.5" />
                      {total} {total === 1 ? "Card" : "Cards"}
                    </span>
                    <span>·</span>
                    <span
                      className={`flex items-center gap-1 tabular-nums ${due > 0 ? "text-primary-hover font-extrabold" : ""}`}
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      {due} Due
                    </span>
                  </div>

                  {total > 0 && (
                    <div className="mt-4 space-y-1">
                      <div className="flex justify-between items-center text-[9px] text-muted font-bold uppercase select-none">
                        <span>Leitner Boxes (1-5)</span>
                        <span className="flex items-center gap-0.5 tabular-nums">
                          {starred}{" "}
                          <Star className="w-3 h-3 fill-foreground text-foreground inline-block" />
                        </span>
                      </div>
                      <div className="h-1.5 w-full flex rounded-full overflow-hidden bg-surface border border-border">
                        {boxes.map((count, idx) => {
                          if (count === 0) return null;
                          return (
                            <div
                              key={idx}
                              style={{ width: `${(count / total) * 100}%` }}
                              className={LEITNER_COLORS[idx]}
                              title={`Box ${idx + 1}: ${count} card(s)`}
                            />
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex flex-col gap-2 mt-5 pt-3 border-t border-border/60">
                  <div className="flex gap-2">
                    <button
                      onClick={() => onStartReview(deck.id)}
                      disabled={due === 0}
                      className={`flex-1 text-center font-bold text-xs rounded-xl py-2.5 transition-colors ${
                        due > 0
                          ? "bg-foreground text-background hover:bg-foreground/90 shadow-sm"
                          : "bg-surface text-muted cursor-not-allowed border border-border/60"
                      }`}
                    >
                      {due > 0 ? `Review (${due})` : "All Reviewed"}
                    </button>

                    <button
                      onClick={() => onManageDeck(deck.id)}
                      className="px-3 py-2.5 font-bold text-xs border border-border text-muted hover:text-foreground hover:bg-surface rounded-xl transition-colors"
                      title="Manage Deck"
                    >
                      Edit
                    </button>
                  </div>

                  {starred > 0 && (
                    <button
                      onClick={() => onStartReview(deck.id, true)}
                      className="w-full text-center font-bold text-[10px] text-foreground bg-foreground/5 border border-foreground/10 hover:bg-foreground/10 rounded-lg py-1.5 transition-colors flex items-center justify-center gap-1"
                    >
                      <Star className="w-3.5 h-3.5 fill-foreground text-foreground" />
                      Review Starred ({starred})
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <StudyPackPanel />
      {pendingDeleteDeck && (
        <Modal
          open={Boolean(pendingDeleteDeck)}
          onClose={() => setPendingDeleteDeck(null)}
          title="Delete deck?"
          size="sm"
        >
          <div className="space-y-4">
            <p className="text-sm text-muted leading-relaxed">
              Delete <span className="font-semibold text-foreground">{pendingDeleteDeck.name}</span>
              ? All cards in this deck will be deleted permanently.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingDeleteDeck(null)}
                className="px-4 py-2 border border-border hover:bg-surface-hover text-xs font-semibold rounded-xl text-muted transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteDeck(pendingDeleteDeck.id);
                  setPendingDeleteDeck(null);
                }}
                className="px-4 py-2 bg-destructive text-destructive-foreground hover:opacity-90 text-xs font-bold rounded-xl shadow-sm transition-opacity"
              >
                Delete Deck
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
});
