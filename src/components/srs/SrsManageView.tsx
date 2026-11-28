"use client";

import { memo, useDeferredValue, useMemo, useState } from "react";
import { ArrowLeft, Calendar, PlusCircle, Search, Star, Trash2, X } from "lucide-react";
import type { DeckStats } from "@/components/srs/srsStats";
import type { Deck, Flashcard } from "@/store/srsStore";

interface SrsManageViewProps {
  deck: Deck;
  deckCards: Flashcard[];
  stats: DeckStats;
  onBack: () => void;
  onAddCard: (deckId: string, question: string, answer: string) => void;
  onDeleteCard: (cardId: string) => void;
  onToggleStarCard: (cardId: string) => void;
}

export const SrsManageView = memo(function SrsManageView({
  deck,
  deckCards,
  stats,
  onBack,
  onAddCard,
  onDeleteCard,
  onToggleStarCard,
}: SrsManageViewProps) {
  const [newCardQ, setNewCardQ] = useState("");
  const [newCardA, setNewCardA] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const deferredSearch = useDeferredValue(searchQuery);

  const needle = deferredSearch.trim().toLowerCase();
  const filteredCards = useMemo(() => {
    if (!needle) return deckCards;
    return deckCards.filter(
      (c) =>
        c.question.toLowerCase().includes(needle) ||
        c.answer.toLowerCase().includes(needle),
    );
  }, [deckCards, needle]);

  const handleCreateCard = (e: React.FormEvent) => {
    e.preventDefault();
    const q = newCardQ.trim();
    const a = newCardA.trim();
    if (!q || !a) return;
    onAddCard(deck.id, q, a);
    setNewCardQ("");
    setNewCardA("");
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-6 border-b border-border">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to decks"
            className="tap-target rounded-xl border border-border hover:bg-surface text-muted hover:text-foreground transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-foreground">{deck.name}</h1>
            <p className="text-xs text-muted mt-0.5 tabular-nums">
              Deck details: {stats.total} cards total, {stats.due} due for review today.
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-1">
          <div className="bg-card border border-border p-5 space-y-4 rounded-2xl shadow-sm lg:sticky lg:top-24 z-10">
            <h3 className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
              <PlusCircle className="w-4.5 h-4.5" />
              Add New Card
            </h3>

            <form onSubmit={handleCreateCard} className="space-y-4 pt-2">
              <div className="space-y-2">
                <label className="text-[10px] font-bold uppercase tracking-widest text-muted">
                  Question / Term
                </label>
                <textarea
                  required
                  value={newCardQ}
                  onChange={(e) => setNewCardQ(e.target.value)}
                  placeholder="e.g., What is ACID in DBMS?"
                  rows={2}
                  className="w-full bg-surface border border-border rounded-xl px-4.5 py-3 text-sm text-foreground outline-none focus:ring-1 focus:ring-foreground resize-none"
                />
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-bold uppercase tracking-widest text-muted">
                  Answer / Definition
                </label>
                <textarea
                  required
                  value={newCardA}
                  onChange={(e) => setNewCardA(e.target.value)}
                  placeholder="e.g., Atomicity, Consistency, Isolation, Durability..."
                  rows={4}
                  className="w-full bg-surface border border-border rounded-xl px-4.5 py-3 text-sm text-foreground outline-none focus:ring-1 focus:ring-foreground resize-none"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3 bg-foreground text-background hover:bg-foreground/90 font-bold text-xs rounded-xl shadow-md transition-opacity"
              >
                Add Card
              </button>
            </form>
          </div>
        </div>

        <div className="lg:col-span-2 space-y-4">
          <div className="bg-card border border-border overflow-hidden rounded-2xl shadow-sm">
            <div className="px-5 py-4 border-b border-border bg-surface/30 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted">
                Cards in Deck
              </h3>
              {deckCards.length > 0 && (
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted pointer-events-none" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search this deck…"
                    aria-label="Search cards in this deck"
                    className="w-full h-9 pl-8 pr-8 rounded-lg border border-border bg-card text-sm text-foreground placeholder:text-muted outline-none focus:ring-1 focus:ring-foreground"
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
            </div>

            <div className="divide-y divide-border overflow-x-auto">
              {deckCards.length === 0 ? (
                <div className="p-8 text-center text-xs text-muted">
                  No cards in this deck. Use the panel on the left to add one!
                </div>
              ) : filteredCards.length === 0 ? (
                <div className="p-8 text-center text-xs text-muted">
                  No cards match &ldquo;{searchQuery.trim()}&rdquo;.
                </div>
              ) : (
                filteredCards.map((card) => (
                  <div
                    key={card.id}
                    className="p-5 flex items-start justify-between gap-4 hover:bg-surface/10 transition-colors content-visibility-auto"
                  >
                    <div className="space-y-2 flex-1 min-w-0">
                      <p className="text-xs font-bold text-foreground leading-relaxed">
                        {card.question}
                      </p>
                      <p className="text-[11px] text-muted leading-relaxed whitespace-pre-wrap">
                        {card.answer}
                      </p>

                      <div className="flex items-center gap-3 pt-2 text-[10px] font-bold text-muted uppercase">
                        <span className="px-1.5 py-0.5 bg-surface border border-border rounded text-[9px] font-extrabold text-foreground">
                          Box {card.box}
                        </span>
                        <span>•</span>
                        <span className="flex items-center gap-1 tabular-nums">
                          <Calendar className="w-3 h-3" />
                          Review: {card.nextReviewDate}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onToggleStarCard(card.id)}
                        className="p-2 text-muted hover:text-foreground rounded-lg transition-colors"
                        title="Star Card"
                        aria-label="Star card"
                      >
                        <Star
                          className={`w-3.5 h-3.5 ${card.starred ? "fill-foreground text-foreground" : ""}`}
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteCard(card.id)}
                        className="p-2 text-muted hover:text-destructive rounded-lg hover:bg-destructive/10 transition-colors"
                        title="Delete Card"
                        aria-label="Delete card"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
});
