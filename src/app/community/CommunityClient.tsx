"use client";

import { useState, useMemo, useEffect, useDeferredValue, useCallback } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { auth } from "@/lib/firebase/auth";
import { useNavUserSession } from "@/lib/firebase/useNavUserSession";
import { useAcademicStore } from "@/store/academicStore";
import { useSRSStore } from "@/store/srsStore";
import {
  Search,
  ThumbsUp,
  BookOpen,
  ArrowRight,
  Clock,
  ExternalLink,
  Megaphone,
  MessagesSquare,
  Bug,
  Pin,
} from "lucide-react";
import { logActivity } from "@/lib/activity";
import { notify } from "@/lib/toast";
import { Button, Card, Modal, Segmented, PageHeader, PageShell } from "@/components/ui";
import { NeedsConnection, useOnline } from "@/components/NeedsConnection";
import { homeOrVercelJson } from "@/lib/homeApi";
import { WHATSAPP_COMMUNITY_URL, WHATSAPP_GROUPS } from "@/lib/communityLinks";
import {
  normalizeCommunityCards,
  type CommunityDeck,
  type CommunityFlashcard,
} from "@/lib/community/types";
import { CommunityDeckCard } from "@/components/community/CommunityDeckCard";

const CommunityStudyModal = dynamic(
  () =>
    import("@/components/community/CommunityStudyModal").then(
      (m) => m.CommunityStudyModal,
    ),
  { ssr: false },
);

export type { CommunityDeck, CommunityFlashcard };

const WHATSAPP_GROUP_ICONS = {
  Announcements: Megaphone,
  General: MessagesSquare,
  "Academic Help": BookOpen,
  "Feedback & Bugs": Bug,
} as const;

interface CommunityClientProps {
  initialDecks: CommunityDeck[];
}

export default function CommunityClient({
  initialDecks,
}: CommunityClientProps) {
  const router = useRouter();
  const { user } = useNavUserSession();
  const currentUserUid = user?.uid ?? null;
  const searchQuery = useAcademicStore((s) => s.searchQuery);
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const createDeck = useSRSStore((s) => s.createDeck);
  const addMultipleCards = useSRSStore((s) => s.addMultipleCards);
  const initStore = useSRSStore((s) => s.initStore);

  const [decks, setDecks] = useState<CommunityDeck[]>(initialDecks);
  const [selectedBranch, setSelectedBranch] = useState<string>("ALL");
  const [upvotedDecks, setUpvotedDecks] = useState<Record<string, boolean>>({});
  const [activeDeck, setActiveDeck] = useState<CommunityDeck | null>(null);
  const [copiedDeckId, setCopiedDeckId] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<"top" | "newest">("top");
  const [isDeleting, setIsDeleting] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const online = useOnline();

  useEffect(() => {
    initStore();
  }, [initStore]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await homeOrVercelJson("/api/community-decks");
        if (!res.ok) throw new Error("decks");
        const json = (await res.json()) as { decks?: CommunityDeck[] };
        if (!cancelled && Array.isArray(json.decks)) {
          setDecks(json.decks);
          setLoadFailed(false);
        }
      } catch {
        if (!cancelled) {
          setLoadFailed(true);
          notify.error(
            typeof navigator !== "undefined" && !navigator.onLine
              ? "Community decks need a connection."
              : "Could not load community decks.",
          );
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleUpvote = useCallback(
    async (deckId: string, currentUpvotes: number) => {
      if (upvotedDecks[deckId]) return;

      const firebaseUser = auth.currentUser;
      if (!firebaseUser) {
        notify.error("Sign in to upvote decks.");
        return;
      }

      const newUpvotes = currentUpvotes + 1;
      setUpvotedDecks((prev) => ({ ...prev, [deckId]: true }));
      setDecks((prev) =>
        prev.map((d) => (d.id === deckId ? { ...d, upvotes: newUpvotes } : d)),
      );

      try {
        const res = await homeOrVercelJson(`/api/community-decks/${deckId}`, {
          method: "POST",
          body: { action: "upvote" },
        });
        if (!res.ok) {
          throw new Error("Failed to upvote");
        }
        const data = await res.json();
        if (typeof data.upvotes === "number") {
          setDecks((prev) =>
            prev.map((d) =>
              d.id === deckId ? { ...d, upvotes: data.upvotes } : d,
            ),
          );
        }
        logActivity("community_deck_upvoted", 1);
      } catch (err) {
        console.warn("Upvote error:", err);
        setUpvotedDecks((prev) => {
          const next = { ...prev };
          delete next[deckId];
          return next;
        });
        setDecks((prev) =>
          prev.map((d) =>
            d.id === deckId ? { ...d, upvotes: currentUpvotes } : d,
          ),
        );
        notify.error("Could not upvote deck.");
      }
    },
    [upvotedDecks],
  );

  const performDeleteDeck = useCallback(async (deckId: string) => {
    setConfirmDeleteId(null);
    setIsDeleting(deckId);
    try {
      await notify.promise(
        (async () => {
          const res = await homeOrVercelJson(`/api/community-decks/${deckId}`, {
            method: "DELETE",
          });
          if (!res.ok) {
            const data = await res.json();
            throw new Error(data.error || "Failed to delete");
          }
          setDecks((prev) => prev.filter((d) => d.id !== deckId));
        })(),
        {
          loading: "Deleting deck…",
          success: "Deck deleted",
          error: "Could not delete deck",
          id: "community-delete-deck",
        },
      );
    } catch {
      // notify.promise already surfaced the error
    } finally {
      setIsDeleting(null);
    }
  }, []);

  const ensureDeckCards = useCallback(
    async (deck: CommunityDeck): Promise<CommunityDeck> => {
      if (Array.isArray(deck.flashcards) && deck.flashcards.length > 0) {
        return {
          ...deck,
          flashcards: normalizeCommunityCards(deck.flashcards),
        };
      }
      const res = await homeOrVercelJson(`/api/community-decks/${deck.id}`);
      if (!res.ok) {
        throw new Error("Failed to load deck cards");
      }
      const data = await res.json();
      const flashcards = normalizeCommunityCards(data.flashcards);
      const hydrated: CommunityDeck = {
        ...deck,
        flashcards,
        cardCount: data.cardCount ?? flashcards.length,
      };
      setDecks((prev) => prev.map((d) => (d.id === deck.id ? hydrated : d)));
      return hydrated;
    },
    [],
  );

  const handleCopyDeck = useCallback(
    async (deck: CommunityDeck) => {
      let full: CommunityDeck;
      try {
        full = await ensureDeckCards(deck);
      } catch {
        notify.error("Could not save deck.");
        return;
      }

      const newDeck = createDeck(full.title || "Community Deck");
      const cards = normalizeCommunityCards(full.flashcards);

      if (cards.length === 0) {
        notify.error("This deck has no cards to save.");
        return;
      }

      try {
        await notify.promise(
          Promise.resolve().then(() => {
            addMultipleCards(newDeck.id, cards);
            setCopiedDeckId(deck.id);
            logActivity("community_deck_copied", 1);
          }),
          {
            loading: "Saving deck…",
            success: `Saved “${newDeck.name}” to SRS (${cards.length} cards)`,
            error: "Could not save deck",
            id: "community-save-deck",
          },
        );
        router.push("/srs");
        setTimeout(() => setCopiedDeckId(null), 2000);
      } catch {
        // notify.promise already surfaced the error
      }
    },
    [addMultipleCards, createDeck, ensureDeckCards, router],
  );

  const handleStudyDeck = useCallback(
    async (deck: CommunityDeck) => {
      try {
        const full = await ensureDeckCards(deck);
        setActiveDeck(full);
      } catch {
        notify.error("Could not load deck.");
      }
    },
    [ensureDeckCards],
  );

  const filteredDecks = useMemo(() => {
    const queryLower = deferredSearchQuery.trim().toLowerCase();
    const result = decks.filter((deck) => {
      const matchBranch =
        selectedBranch === "ALL" || deck.branch === selectedBranch;
      const matchSearch =
        !queryLower ||
        deck.title.toLowerCase().includes(queryLower) ||
        deck.author_name.toLowerCase().includes(queryLower);
      return matchBranch && matchSearch;
    });

    if (sortBy === "top") {
      result.sort((a, b) => b.upvotes - a.upvotes);
    } else {
      result.sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
      );
    }

    return result;
  }, [decks, selectedBranch, deferredSearchQuery, sortBy]);

  return (
    <PageShell>
      {/* WhatsApp community */}
      <section className="mb-12 space-y-5">
        <PageHeader
          className="border-b border-border pb-6"
          eyebrow="WhatsApp community"
          title="Utility OS · MIT-WPU"
          description="One community invite unlocks four rooms. Pick what you need: updates, casual chat, academic help, or product feedback."
          actions={
            <Button
              variant="primary"
              size="md"
              className="shrink-0 rounded-xl"
              onClick={() => window.open(WHATSAPP_COMMUNITY_URL, "_blank", "noopener,noreferrer")}
            >
              Join on WhatsApp
              <ExternalLink className="w-3.5 h-3.5" />
            </Button>
          }
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {WHATSAPP_GROUPS.map(({ name, blurb, tip }) => {
            const Icon = WHATSAPP_GROUP_ICONS[name];
            return (
            <a
              key={name}
              href={WHATSAPP_COMMUNITY_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex gap-4 rounded-xl border border-border bg-card p-4 sm:p-5 text-left transition-colors hover:bg-surface/60 hover:border-border-strong focus-visible:outline-offset-2"
            >
              <div className="w-10 h-10 rounded-xl border border-border bg-surface flex items-center justify-center shrink-0 text-foreground group-hover:border-foreground/30 transition-colors">
                <Icon className="w-[18px] h-[18px]" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <h2 className="text-sm font-bold text-foreground">{name}</h2>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-muted shrink-0">
                    {tip}
                  </span>
                </div>
                <p className="text-xs text-muted leading-relaxed">{blurb}</p>
              </div>
            </a>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-3 rounded-xl border border-border bg-surface/40 px-4 py-3.5">
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <Pin className="w-4 h-4 text-muted shrink-0 mt-0.5" />
            <p className="text-xs text-muted leading-relaxed">
              <span className="font-semibold text-foreground">New members:</span>{" "}
              WhatsApp often hides messages posted before you joined. Open{" "}
              <span className="font-semibold text-foreground">Announcements</span>{" "}
              and read the pinned guide. That&apos;s the standing reference, not
              the dated update posts.
            </p>
          </div>
          <a
            href={WHATSAPP_COMMUNITY_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 shrink-0 text-xs font-semibold text-foreground underline underline-offset-4 hover:text-muted transition-colors"
          >
            Open community
            <ArrowRight className="w-3.5 h-3.5" />
          </a>
        </div>
      </section>

      {/* Decks header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8 gap-4 border-b border-border pb-6">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-foreground">
            Community Study Decks
          </h2>
          <p className="text-muted text-sm mt-1">
            Browse, upvote, and study flashcard decks shared by peer scholars
            across all engineering branches.
          </p>
        </div>

        {/* Branch Filter Pills */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <Segmented
            value={selectedBranch}
            onChange={setSelectedBranch}
            size="sm"
            aria-label="Filter by branch"
            options={["ALL", "AIDS", "CORE", "CSF"].map((b) => ({
              value: b,
              label: b,
            }))}
          />

          <div className="h-6 w-px bg-border hidden sm:block" />

          <Segmented
            value={sortBy}
            onChange={setSortBy}
            size="sm"
            aria-label="Sort decks"
            options={[
              { value: "top", label: <span className="inline-flex items-center gap-1.5"><ThumbsUp className="w-3.5 h-3.5" />Top</span> },
              { value: "newest", label: <span className="inline-flex items-center gap-1.5"><Clock className="w-3.5 h-3.5" />Newest</span> },
            ]}
          />
        </div>
      </div>

      {/* Decks Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-px bg-border/60 rounded-xl overflow-hidden border border-border/70 shadow-sm">
        {filteredDecks.map((deck) => (
          <CommunityDeckCard
            key={deck.id}
            deck={deck}
            isOwner={Boolean(currentUserUid && deck.author_uid === currentUserUid)}
            isUpvoted={Boolean(upvotedDecks[deck.id])}
            isDeleting={isDeleting === deck.id}
            isCopied={copiedDeckId === deck.id}
            onStudy={handleStudyDeck}
            onCopy={handleCopyDeck}
            onUpvote={handleUpvote}
            onRequestDelete={setConfirmDeleteId}
          />
        ))}
      </div>

      {/* Empty States */}
      {filteredDecks.length === 0 &&
        (loadFailed && !online ? (
          <NeedsConnection
            className="my-12"
            description="Community decks need the internet to load. Your saved SRS decks on this device still work offline."
          />
        ) : (
        <Card
          padding="lg"
          className="flex flex-col items-center justify-center p-16 text-center border-dashed bg-surface my-12"
        >
          <Search className="w-10 h-10 text-muted/30 mb-3" />
          <p className="text-base font-semibold text-foreground mb-1">
            No community decks found
          </p>
          <p className="text-sm text-muted mb-6">
            {searchQuery
              ? `No matches for "${searchQuery}"`
              : "Be the first scholar to publish a deck!"}
          </p>
          <Button variant="primary" size="sm" className="rounded-xl" onClick={() => { router.push("/ask"); }}>
            Generate & Publish a Deck
            <ArrowRight className="w-4 h-4" />
          </Button>
        </Card>
        ))}

      <CommunityStudyModal
        key={activeDeck?.id ?? "closed"}
        deck={activeDeck}
        onClose={() => setActiveDeck(null)}
      />

      <Modal
        open={confirmDeleteId !== null}
        onClose={() => setConfirmDeleteId(null)}
        size="sm"
        title="Delete community deck?"
      >
        <div className="space-y-4">
          <p className="text-sm text-muted leading-relaxed">
            This will permanently remove the deck from the Community page. Copies
            other students saved to their personal SRS remain on their accounts.
          </p>
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setConfirmDeleteId(null)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              size="sm"
              disabled={!confirmDeleteId || isDeleting === confirmDeleteId}
              onClick={() => confirmDeleteId && void performDeleteDeck(confirmDeleteId)}
            >
              Delete Deck
            </Button>
          </div>
        </div>
      </Modal>
    </PageShell>
  );
}
