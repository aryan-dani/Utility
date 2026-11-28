"use client";

import { useState } from "react";
import { Badge, Button, Card, Modal } from "@/components/ui";
import { normalizeCommunityCards, type CommunityDeck } from "@/lib/community/types";

interface CommunityStudyModalProps {
  deck: CommunityDeck | null;
  onClose: () => void;
}

export function CommunityStudyModal({ deck, onClose }: CommunityStudyModalProps) {
  const [currentCardIdx, setCurrentCardIdx] = useState(0);
  const [showAnswer, setShowAnswer] = useState(false);

  const cards = deck ? normalizeCommunityCards(deck.flashcards) : [];
  const card = cards[currentCardIdx] ?? null;

  return (
    <Modal
      open={!!deck}
      onClose={onClose}
      size="lg"
      title={
        deck ? (
          <div>
            <Badge variant="outline" className="font-bold uppercase tracking-wider text-primary mb-1">
              Interactive Study Room
            </Badge>
            <div className="text-lg font-bold text-foreground">{deck.title}</div>
          </div>
        ) : undefined
      }
      className="min-h-[400px]"
    >
      {deck && (
        <>
          <div className="flex-1 flex flex-col items-center justify-center py-8 px-4 text-center -mt-2">
            {card ? (
              <Card
                padding="lg"
                hover
                onClick={() => setShowAnswer((v) => !v)}
                className="w-full max-w-lg min-h-[220px] max-h-[55vh] overflow-y-auto cursor-pointer shadow-sm select-none group relative hover:-translate-y-0.5 flex flex-col items-center justify-center"
              >
                <Badge className="absolute top-4 right-4 font-mono uppercase">
                  {showAnswer ? "Answer" : "Question"}
                </Badge>
                <p className="text-sm sm:text-base font-semibold text-foreground leading-relaxed px-4 whitespace-pre-wrap">
                  {showAnswer ? card.answer : card.question}
                </p>
                <span className="text-xs text-muted mt-6 italic group-hover:text-foreground transition-colors">
                  Click card to flip
                </span>
              </Card>
            ) : (
              <p className="text-sm text-muted">Invalid flashcard format.</p>
            )}
          </div>

          <div className="flex items-center justify-between border-t border-border pt-6 mt-auto">
            <span className="text-xs font-bold text-muted">
              Card {cards.length > 0 ? currentCardIdx + 1 : 0} of {cards.length}
            </span>
            <div className="flex items-center gap-3">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setCurrentCardIdx((prev) => Math.max(0, prev - 1));
                  setShowAnswer(false);
                }}
                disabled={currentCardIdx === 0}
                className="rounded-xl"
              >
                Previous
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setCurrentCardIdx((prev) => Math.min(Math.max(0, cards.length - 1), prev + 1));
                  setShowAnswer(false);
                }}
                disabled={currentCardIdx >= cards.length - 1}
                className="rounded-xl"
              >
                Next Card
              </Button>
            </div>
          </div>
        </>
      )}
    </Modal>
  );
}
