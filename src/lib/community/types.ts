export type RawCommunityFlashcard = {
  front?: string;
  back?: string;
  question?: string;
  answer?: string;
};

export interface CommunityFlashcard {
  question: string;
  answer: string;
}

export interface CommunityDeck {
  id: string;
  title: string;
  branch: string;
  semester: number;
  author_name: string;
  author_uid?: string;
  upvotes: number;
  cardCount?: number;
  flashcards: CommunityFlashcard[];
  created_at: string;
}

/**
 * Normalizes both server-canonical `{ front, back }` cards and legacy `{ question, answer }` cards.
 */
export function normalizeCommunityCard(card: RawCommunityFlashcard): CommunityFlashcard {
  return {
    question: String(card?.question ?? card?.front ?? "").trim(),
    answer: String(card?.answer ?? card?.back ?? "").trim(),
  };
}

export function normalizeCommunityCards(cards?: RawCommunityFlashcard[] | null): CommunityFlashcard[] {
  if (!Array.isArray(cards)) return [];
  return cards
    .map(normalizeCommunityCard)
    .filter((card) => card.question.length > 0 && card.answer.length > 0);
}
