"use client";

import { memo, useDeferredValue, useMemo, useState } from "react";
import { ArrowLeft, Calendar, PlusCircle, Search, Star, Trash2, X } from "lucide-react";
import { Badge, Button, Card, EmptyState, Field, IconButton, Input, PageHeader, Textarea } from "@/components/ui";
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
    <div className="space-y-7">
      <div className="flex items-start gap-3 pb-6 border-b border-border">
        <IconButton
          variant="secondary"
          size="md"
          onClick={onBack}
          label="Back to decks"
          className="mt-1 shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
        </IconButton>
        <PageHeader
          className="flex-1 min-w-0"
          eyebrow="Deck manager"
          title={deck.name}
          description={`${stats.total} cards total · ${stats.due} due for review today`}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-7 items-start">
        <div className="lg:col-span-1">
          <Card padding="md" className="space-y-4 lg:sticky lg:top-24 z-10">
            <h3 className="text-xs font-bold uppercase tracking-wider text-foreground flex items-center gap-1.5">
              <PlusCircle className="w-4 h-4 text-muted" />
              Add New Card
            </h3>

            <form onSubmit={handleCreateCard} className="space-y-4">
              <Field label="Question / Term" htmlFor="new-card-q">
                <Textarea
                  id="new-card-q"
                  required
                  value={newCardQ}
                  onChange={(e) => setNewCardQ(e.target.value)}
                  placeholder="e.g., What is ACID in DBMS?"
                  rows={2}
                />
              </Field>

              <Field label="Answer / Definition" htmlFor="new-card-a">
                <Textarea
                  id="new-card-a"
                  required
                  value={newCardA}
                  onChange={(e) => setNewCardA(e.target.value)}
                  placeholder="e.g., Atomicity, Consistency, Isolation, Durability..."
                  rows={4}
                />
              </Field>

              <Button type="submit" variant="primary" size="md" className="w-full">
                Add Card
              </Button>
            </form>
          </Card>
        </div>

        <div className="lg:col-span-2">
          <Card padding="none" className="overflow-hidden">
            <div className="px-5 py-4 border-b border-border bg-surface/40 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-muted">
                  Cards in Deck
                </h3>
                <Badge className="tabular-nums">{filteredCards.length}</Badge>
              </div>
              {deckCards.length > 0 && (
                <div className="relative">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted pointer-events-none" />
                  <Input
                    type="search"
                    inputSize="sm"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search this deck…"
                    aria-label="Search cards in this deck"
                    className="pl-9 pr-9"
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
                <EmptyState
                  className="border-0 rounded-none py-12"
                  title="No cards in this deck"
                  description="Use the form on the left to add your first question and answer."
                />
              ) : filteredCards.length === 0 ? (
                <EmptyState
                  className="border-0 rounded-none py-12"
                  title="No matching cards"
                  description={`No cards match "${searchQuery.trim()}".`}
                />
              ) : (
                filteredCards.map((card) => (
                  <div
                    key={card.id}
                    className="p-5 flex items-start justify-between gap-4 hover:bg-surface/30 transition-colors content-visibility-auto"
                  >
                    <div className="space-y-2 flex-1 min-w-0">
                      <p className="text-sm font-semibold text-foreground leading-relaxed">
                        {card.question}
                      </p>
                      <p className="text-xs text-muted leading-relaxed whitespace-pre-wrap">
                        {card.answer}
                      </p>

                      <div className="flex items-center gap-2.5 pt-1 text-[11px] font-medium text-muted">
                        <Badge uppercase className="text-[10px]">Box {card.box}</Badge>
                        <span>·</span>
                        <span className="flex items-center gap-1 tabular-nums">
                          <Calendar className="w-3 h-3" />
                          Review: {card.nextReviewDate}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <IconButton
                        variant="ghost"
                        size="sm"
                        onClick={() => onToggleStarCard(card.id)}
                        label="Star card"
                      >
                        <Star
                          className={`w-3.5 h-3.5 ${card.starred ? "fill-foreground text-foreground" : ""}`}
                        />
                      </IconButton>
                      <IconButton
                        variant="ghost"
                        size="sm"
                        onClick={() => onDeleteCard(card.id)}
                        className="hover:text-destructive hover:bg-destructive/10"
                        label="Delete card"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </IconButton>
                    </div>
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
});
