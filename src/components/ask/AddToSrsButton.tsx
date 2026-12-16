"use client";

import { memo, useEffect, useRef, useState } from "react";
import { Check, Plus } from "lucide-react";
import type { Flashcard } from "@/lib/ask/types";
import { notify } from "@/lib/toast";
import { useSRSStore } from "@/store/srsStore";

export const AddToSrsButton = memo(function AddToSrsButton({
  cards,
  defaultName,
}: {
  cards: Flashcard[];
  defaultName: string;
}) {
  const decks = useSRSStore((s) => s.decks);
  const createDeck = useSRSStore((s) => s.createDeck);
  const addMultipleCards = useSRSStore((s) => s.addMultipleCards);
  const initStore = useSRSStore((s) => s.initStore);

  const [isOpen, setIsOpen] = useState(false);
  const [added, setAdded] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    initStore();
  }, [initStore]);

  useEffect(() => {
    if (!isOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    document.addEventListener("mousedown", handleClick);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClick);
      document.removeEventListener("keydown", handleKey);
    };
  }, [isOpen]);

  const handleAddToDeck = (deckId: string) => {
    const formatted = cards.map((c) => ({ question: c.question, answer: c.answer }));
    addMultipleCards(deckId, formatted);
    setAdded(true);
    setIsOpen(false);
    notify.success("Added cards to SRS deck");
    setTimeout(() => setAdded(false), 2000);
  };

  const handleCreateAndAdd = () => {
    const newDeck = createDeck(defaultName);
    const formatted = cards.map((c) => ({ question: c.question, answer: c.answer }));
    addMultipleCards(newDeck.id, formatted);
    setAdded(true);
    setIsOpen(false);
    notify.success(`Created deck "${defaultName}" and added cards`);
    setTimeout(() => setAdded(false), 2000);
  };

  return (
    <div ref={dropdownRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        disabled={added}
        className="flex items-center gap-1.5 px-4 py-2 border border-border hover:bg-surface text-xs font-semibold rounded-xl text-foreground transition-colors shadow-xs whitespace-nowrap"
      >
        {added ? (
          <>
            <Check className="w-3.5 h-3.5 text-foreground" />
            Saved to SRS!
          </>
        ) : (
          <>
            <Plus className="w-3.5 h-3.5 text-muted shrink-0" />
            Add to SRS
          </>
        )}
      </button>

      {isOpen && (
        <div className="glass-panel glass-popover absolute right-0 bottom-full mb-2 w-56 border border-border shadow-popover rounded-2xl overflow-hidden z-[100] p-1.5 flex flex-col gap-0.5">
          <div className="px-3 py-1.5 border-b border-border/60 mb-1">
            <p className="text-[9px] uppercase font-extrabold tracking-wider text-muted">
              Select SRS Deck
            </p>
          </div>
          {decks.map((deck) => (
            <button
              key={deck.id}
              type="button"
              onClick={() => handleAddToDeck(deck.id)}
              className="w-full text-left px-3 py-2 text-xs font-semibold rounded-xl hover:bg-surface text-foreground transition-colors"
            >
              {deck.name}
            </button>
          ))}
          <button
            type="button"
            onClick={handleCreateAndAdd}
            className="w-full text-left px-3 py-2 text-xs font-bold rounded-xl text-primary bg-surface border border-border/80 hover:bg-surface-hover transition-colors mt-1"
          >
            + Create &quot;{defaultName.slice(0, 16)}...&quot;
          </button>
        </div>
      )}
    </div>
  );
});
