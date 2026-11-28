import { localDateKey } from "@/lib/dateLocal";
import type { Deck, Flashcard } from "@/store/srsStore";

export interface DeckStats {
  total: number;
  due: number;
  starred: number;
  mastery: number;
  boxes: [number, number, number, number, number];
}

const EMPTY_STATS: DeckStats = {
  total: 0,
  due: 0,
  starred: 0,
  mastery: 0,
  boxes: [0, 0, 0, 0, 0],
};

/**
 * Compute per-deck statistics in a single O(C) pass over all flashcards.
 */
export function buildDeckStatsMap(
  decks: Deck[],
  cards: Flashcard[],
): Map<string, DeckStats> {
  const today = localDateKey();
  const map = new Map<string, DeckStats>();

  for (const deck of decks) {
    map.set(deck.id, {
      total: 0,
      due: 0,
      starred: 0,
      mastery: 0,
      boxes: [0, 0, 0, 0, 0],
    });
  }

  const masteredCount = new Map<string, number>();

  for (const card of cards) {
    let stat = map.get(card.deckId);
    if (!stat) {
      stat = {
        total: 0,
        due: 0,
        starred: 0,
        mastery: 0,
        boxes: [0, 0, 0, 0, 0],
      };
      map.set(card.deckId, stat);
    }
    stat.total += 1;
    if (card.nextReviewDate <= today) stat.due += 1;
    if (card.starred) stat.starred += 1;
    const clampedBox = Math.max(1, Math.min(card.box, 5));
    stat.boxes[clampedBox - 1] += 1;
    if (card.box >= 4) {
      masteredCount.set(card.deckId, (masteredCount.get(card.deckId) ?? 0) + 1);
    }
  }

  for (const [deckId, stat] of map.entries()) {
    if (stat.total > 0) {
      const mastered = masteredCount.get(deckId) ?? 0;
      stat.mastery = Math.round((mastered / stat.total) * 100);
    }
  }

  return map;
}

export function getDeckStats(
  statsMap: Map<string, DeckStats>,
  deckId: string,
): DeckStats {
  return statsMap.get(deckId) ?? EMPTY_STATS;
}
