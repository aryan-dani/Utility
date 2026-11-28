"use client";

import { memo } from "react";
import { BookOpen, Check, Layers, ThumbsUp, Trash2, User } from "lucide-react";
import { Badge, Button, IconButton } from "@/components/ui";
import type { CommunityDeck } from "@/lib/community/types";

interface CommunityDeckCardProps {
  deck: CommunityDeck;
  isOwner: boolean;
  isUpvoted: boolean;
  isDeleting: boolean;
  isCopied: boolean;
  onStudy: (deck: CommunityDeck) => void;
  onCopy: (deck: CommunityDeck) => void;
  onUpvote: (deckId: string, currentUpvotes: number) => void;
  onRequestDelete: (deckId: string) => void;
}

export const CommunityDeckCard = memo(function CommunityDeckCard({
  deck,
  isOwner,
  isUpvoted,
  isDeleting,
  isCopied,
  onStudy,
  onCopy,
  onUpvote,
  onRequestDelete,
}: CommunityDeckCardProps) {
  const cardCount =
    typeof deck.cardCount === "number"
      ? deck.cardCount
      : Array.isArray(deck.flashcards)
        ? deck.flashcards.length
        : 0;

  return (
    <div className="content-visibility-auto bg-card p-6 flex flex-col justify-between transition-colors group">
      <div>
        <div className="flex items-start justify-between gap-4 mb-3">
          <Badge uppercase className="font-bold tracking-wider shrink-0">
            {deck.branch} · Sem {deck.semester}
          </Badge>
          <div className="flex items-center gap-1.5">
            {isOwner && (
              <IconButton
                variant="ghost"
                size="sm"
                onClick={() => onRequestDelete(deck.id)}
                disabled={isDeleting}
                className="hover:text-destructive hover:bg-destructive/10"
                label="Delete deck"
              >
                <Trash2 className={`w-4 h-4 ${isDeleting ? "opacity-50" : ""}`} />
              </IconButton>
            )}
            <Button
              type="button"
              size="sm"
              variant={isUpvoted ? "primary" : "secondary"}
              onClick={() => onUpvote(deck.id, deck.upvotes)}
              disabled={isUpvoted}
              className="tabular-nums gap-1.5 px-3"
            >
              <ThumbsUp className={`w-3.5 h-3.5 ${isUpvoted ? "fill-current" : ""}`} />
              {deck.upvotes}
            </Button>
          </div>
        </div>

        <h3 className="text-lg font-bold text-foreground leading-snug group-hover:text-primary transition-colors">
          {deck.title}
        </h3>

        <div className="flex items-center gap-4 text-xs text-muted mt-3 pt-3 border-t border-border">
          <div className="flex items-center gap-1.5">
            <User className="w-3.5 h-3.5" />
            <span className="truncate max-w-[120px]">{deck.author_name}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5" />
            <span>{cardCount} Cards</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5 mt-6 pt-4 border-t border-border">
        <Button
          variant="primary"
          size="sm"
          onClick={() => onStudy(deck)}
        >
          <BookOpen className="w-4 h-4" />
          Study Deck
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => onCopy(deck)}
        >
          {isCopied ? (
            <>
              <Check className="w-4 h-4 text-foreground" />
              Copied!
            </>
          ) : (
            "Save Deck"
          )}
        </Button>
      </div>
    </div>
  );
});
