import { create } from 'zustand';
import { auth } from '@/lib/firebase/auth';
import { onAuthStateChanged } from 'firebase/auth';
import { logActivity } from '@/lib/activity';
import { localDateKey } from '@/lib/dateLocal';
import { applyGrade, type GradeChoice } from '@/lib/srs/scheduling';
import { generateId } from '@/lib/id';
import { legacySrsEnabled } from '@/lib/legacyWorkspace';

export interface Flashcard {
  id: string;
  deckId: string;
  question: string;
  answer: string;
  box: number; // 1 to 5
  nextReviewDate: string; // YYYY-MM-DD
  lastReviewedDate?: string;
  starred?: boolean;
}

export interface Deck {
  id: string;
  name: string;
  createdAt: string;
}

interface SRSState {
  decks: Deck[];
  cards: Flashcard[];
  initialized: boolean;
  accountId: string | null;
  syncing: boolean;
  syncConflict: boolean;

  initStore: () => void;
  hasLegacyCards: () => boolean;
  importLegacyCards: () => boolean;
  createDeck: (name: string) => Deck;
  deleteDeck: (deckId: string) => void;
  addCard: (deckId: string, question: string, answer: string) => void;
  deleteCard: (cardId: string) => void;
  addMultipleCards: (deckId: string, items: { question: string; answer: string }[]) => void;
  gradeCard: (cardId: string, grade: boolean | GradeChoice) => void;
  toggleStarCard: (cardId: string) => void;
  syncToCloud: () => Promise<void>;
  pullFromCloud: (replaceLocal?: boolean) => Promise<void>;
}

const DECKS_KEY = 'utility_srs_decks';
const CARDS_KEY = 'utility_srs_cards';
const META_KEY = 'utility_srs_meta';
const SYNC_DEBOUNCE_MS = 5_000;

type SRSMeta = { updated_at: string; pending?: boolean; server_updated_at?: string | null };

let cloudHydratingFor: string | null = null;
let syncTimer: ReturnType<typeof setTimeout> | null = null;
let pagehideRegistered = false;
const cloudWriting = new Set<string>();
let snapshotServerRevision: string | null | undefined;

function storageKey(key: string, uid: string | null): string {
  return `${key}:v2:${uid ? `user:${encodeURIComponent(uid)}` : "guest"}`;
}

function readLocal<T>(key: string): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) as T : null;
  } catch {
    return null;
  }
}

function readLocalMeta(uid: string): SRSMeta | null {
  return readLocal<SRSMeta>(storageKey(META_KEY, uid));
}

function writeLocalMeta(updatedAt: string, uid: string | null, pending = false, serverUpdatedAt?: string | null) {
  localStorage.setItem(storageKey(META_KEY, uid), JSON.stringify({ updated_at: updatedAt, pending, server_updated_at: serverUpdatedAt }));
}

function touchLocalMeta(uid: string | null) {
  writeLocalMeta(new Date().toISOString(), uid, true, uid ? snapshotServerRevision : undefined);
}

function getTodayString() {
  return localDateKey();
}

async function writeSrsToCloud(): Promise<void> {
  const user = auth.currentUser;
  const state = useSRSStore.getState();
  if (!user || state.accountId !== user.uid || cloudHydratingFor === user.uid || cloudWriting.has(user.uid) ||
      state.syncConflict || navigator.onLine === false) return;
  const base = readLocalMeta(user.uid);
  if (!base?.pending || snapshotServerRevision === undefined || base.server_updated_at !== snapshotServerRevision) return;
  cloudWriting.add(user.uid);
  useSRSStore.setState({ syncing: true });
  try {
    const payload = {
      decks: state.decks,
      cards: state.cards,
      baseUpdatedAt: snapshotServerRevision,
    };

    const { utilityFetch } = await import('@/lib/utilityServer');
    const home = await utilityFetch('/v1/srs', {
      method: 'PUT',
      body: payload,
      timeoutMs: 20_000,
      expectedUid: user.uid,
    });
    if (auth.currentUser !== user) return;
    if (home?.status === 409) {
      useSRSStore.setState({ syncConflict: true });
      return;
    }
    if (!home?.ok) return;
    const saved = await home.json() as { updated_at?: string };
    if (!saved.updated_at || !Number.isFinite(Date.parse(saved.updated_at)) || auth.currentUser !== user) return;
    const latest = useSRSStore.getState();
    const edited = latest.cards !== state.cards || latest.decks !== state.decks;
    snapshotServerRevision = saved.updated_at;
    writeLocalMeta(edited ? (readLocalMeta(user.uid)?.updated_at ?? saved.updated_at) : saved.updated_at,
      user.uid, edited, saved.updated_at);
    if (edited) scheduleSyncToCloud();
  } catch (e) {
    console.error('SRS sync error:', e);
  } finally {
    cloudWriting.delete(user.uid);
    if (useSRSStore.getState().accountId === user.uid) useSRSStore.setState({ syncing: false });
  }
}

function scheduleSyncToCloud() {
  if (syncTimer != null) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    syncTimer = null;
    void writeSrsToCloud();
  }, SYNC_DEBOUNCE_MS);
}

/** Flush any pending debounced SRS cloud sync immediately. */
export async function flushSyncToCloud(): Promise<void> {
  if (syncTimer != null) {
    clearTimeout(syncTimer);
    syncTimer = null;
  }
  await writeSrsToCloud();
}

function ensurePagehideFlush() {
  if (typeof window === 'undefined' || pagehideRegistered) return;
  pagehideRegistered = true;
  onAuthStateChanged(auth, (user) => {
    if ((user?.uid ?? null) === useSRSStore.getState().accountId) return;
    if (syncTimer !== null) clearTimeout(syncTimer);
    syncTimer = null;
    useSRSStore.getState().initStore();
  });
  window.addEventListener('pagehide', () => {
    void flushSyncToCloud();
  });
  window.addEventListener('online', () => {
    void useSRSStore.getState().pullFromCloud();
  });
  window.addEventListener('focus', () => {
    const uid = auth.currentUser?.uid;
    if (uid && readLocalMeta(uid)?.pending) void useSRSStore.getState().pullFromCloud();
  });
}

export const useSRSStore = create<SRSState>((set, get) => ({
  decks: [],
  cards: [],
  initialized: false,
  accountId: null,
  syncing: false,
  syncConflict: false,

  initStore: () => {
    const uid = auth.currentUser?.uid ?? null;
    if (get().initialized && get().accountId === uid) return;
    const decks = readLocal<Deck[]>(storageKey(DECKS_KEY, uid));
    const cards = readLocal<Flashcard[]>(storageKey(CARDS_KEY, uid));
    snapshotServerRevision = uid ? readLocalMeta(uid)?.server_updated_at : undefined;
    set({
      decks: Array.isArray(decks) ? decks : [],
      cards: Array.isArray(cards) ? cards : [],
      initialized: true,
      accountId: uid,
      syncing: false,
      syncConflict: false,
    });
    ensurePagehideFlush();
    get().pullFromCloud().catch(console.error);
  },

  hasLegacyCards: () => {
    const decks = readLocal<Deck[]>(DECKS_KEY);
    return Array.isArray(decks) && decks.length > 0 && !readLocal<boolean>("utility_srs_legacy_imported");
  },

  importLegacyCards: () => {
    const uid = auth.currentUser?.uid;
    if (!uid || get().accountId !== uid || get().syncing || !get().hasLegacyCards()) return false;
    const legacyDecks = readLocal<Deck[]>(DECKS_KEY) ?? [];
    const legacyCards = readLocal<Flashcard[]>(CARDS_KEY);
    const deckIds = new Set(get().decks.map((deck) => deck.id));
    const cardIds = new Set(get().cards.map((card) => card.id));
    const decks = [...get().decks, ...legacyDecks.filter((deck) => deck?.id && !deckIds.has(deck.id))];
    const validDecks = new Set(decks.map((deck) => deck.id));
    const cards = [...get().cards, ...(Array.isArray(legacyCards)
      ? legacyCards.filter((card) => card?.id && validDecks.has(card.deckId) && !cardIds.has(card.id))
      : [])];
    try {
      localStorage.setItem(storageKey(DECKS_KEY, uid), JSON.stringify(decks));
      localStorage.setItem(storageKey(CARDS_KEY, uid), JSON.stringify(cards));
      touchLocalMeta(uid);
      localStorage.setItem("utility_srs_legacy_imported", "true");
    } catch {
      return false;
    }
    set({ decks, cards });
    void get().syncToCloud();
    return true;
  },

  createDeck: (name) => {
    get().initStore();
    const newDeck: Deck = {
      id: generateId(),
      name,
      createdAt: new Date().toISOString(),
    };

    const nextDecks = [...get().decks, newDeck];
    set({ decks: nextDecks });
    localStorage.setItem(storageKey(DECKS_KEY, get().accountId), JSON.stringify(nextDecks));
    touchLocalMeta(get().accountId);
    get().syncToCloud().catch(console.error);
    return newDeck;
  },

  deleteDeck: (deckId) => {
    get().initStore();
    const nextDecks = get().decks.filter((d) => d.id !== deckId);
    const nextCards = get().cards.filter((c) => c.deckId !== deckId);
    set({ decks: nextDecks, cards: nextCards });
    localStorage.setItem(storageKey(DECKS_KEY, get().accountId), JSON.stringify(nextDecks));
    localStorage.setItem(storageKey(CARDS_KEY, get().accountId), JSON.stringify(nextCards));
    touchLocalMeta(get().accountId);
    get().syncToCloud().catch(console.error);
  },

  addCard: (deckId, question, answer) => {
    get().initStore();
    const newCard: Flashcard = {
      id: generateId(),
      deckId,
      question,
      answer,
      box: 1,
      nextReviewDate: getTodayString(),
    };

    const nextCards = [...get().cards, newCard];
    set({ cards: nextCards });
    localStorage.setItem(storageKey(CARDS_KEY, get().accountId), JSON.stringify(nextCards));
    touchLocalMeta(get().accountId);
    get().syncToCloud().catch(console.error);
  },

  addMultipleCards: (deckId, items) => {
    get().initStore();
    const newCards: Flashcard[] = items.map((item) => ({
      id: generateId(),
      deckId,
      question: item.question,
      answer: item.answer,
      box: 1,
      nextReviewDate: getTodayString(),
    }));

    const nextCards = [...get().cards, ...newCards];
    set({ cards: nextCards });
    localStorage.setItem(storageKey(CARDS_KEY, get().accountId), JSON.stringify(nextCards));
    touchLocalMeta(get().accountId);
    get().syncToCloud().catch(console.error);
  },

  deleteCard: (cardId) => {
    get().initStore();
    const nextCards = get().cards.filter((c) => c.id !== cardId);
    set({ cards: nextCards });
    localStorage.setItem(storageKey(CARDS_KEY, get().accountId), JSON.stringify(nextCards));
    touchLocalMeta(get().accountId);
    get().syncToCloud().catch(console.error);
  },

  gradeCard: (cardId, grade) => {
    get().initStore();
    const today = getTodayString();
    const nextCards = get().cards.map((c) => {
      if (c.id === cardId) {
        const { box, nextReview } = applyGrade(c, grade);
        return {
          ...c,
          box,
          nextReviewDate: nextReview,
          lastReviewedDate: today,
        };
      }
      return c;
    });

    set({ cards: nextCards });
    localStorage.setItem(storageKey(CARDS_KEY, get().accountId), JSON.stringify(nextCards));
    
    // Log review activity to heatmap
    logActivity('srs_flashcard_reviewed', 1);

    touchLocalMeta(get().accountId);
    get().syncToCloud().catch(console.error);
  },

  toggleStarCard: (cardId) => {
    get().initStore();
    const nextCards = get().cards.map((c) =>
      c.id === cardId ? { ...c, starred: !c.starred } : c
    );
    set({ cards: nextCards });
    localStorage.setItem(storageKey(CARDS_KEY, get().accountId), JSON.stringify(nextCards));
    touchLocalMeta(get().accountId);
    get().syncToCloud().catch(console.error);
  },

  syncToCloud: async () => {
    scheduleSyncToCloud();
  },

  pullFromCloud: async (replaceLocal = false) => {
    const user = auth.currentUser;
    if (!user || get().accountId !== user.uid || cloudHydratingFor === user.uid || cloudWriting.has(user.uid) || navigator.onLine === false) return;

    ensurePagehideFlush();
    const starting = get();
    cloudHydratingFor = user.uid;
    set({ syncing: true });
    try {
      const { utilityFetch } = await import('@/lib/utilityServer');
      const home = await utilityFetch('/v1/srs', { timeoutMs: 20_000, expectedUid: user.uid });
      if (!home?.ok) return;
      const canonical = await home.json() as { decks: Deck[]; cards: Flashcard[]; updated_at: string | null };
      if (!Array.isArray(canonical.decks) || !Array.isArray(canonical.cards) ||
          (canonical.updated_at !== null && (typeof canonical.updated_at !== 'string' || !Number.isFinite(Date.parse(canonical.updated_at))))) return;
      let cloudData = canonical;
      if (!canonical.updated_at && legacySrsEnabled) {
        const [{ db }, { doc, getDoc }] = await Promise.all([
          import('@/lib/firebase/db'),
          import('firebase/firestore'),
        ]);
        const docRef = doc(db, 'srs_data', user.uid);
        const docSnap = await getDoc(docRef);
        const legacy = docSnap.exists() ? docSnap.data()?.data : null;
        if (legacy && Array.isArray(legacy.decks) && Array.isArray(legacy.cards) && (legacy.decks.length || legacy.cards.length)) {
          cloudData = { decks: legacy.decks, cards: legacy.cards, updated_at: legacy.updated_at ?? null };
        }
      }

      if (auth.currentUser !== user) return;
      if (replaceLocal && (get().decks !== starting.decks || get().cards !== starting.cards)) return;
      const localMeta = readLocalMeta(user.uid);
      if (!replaceLocal && localMeta?.pending) {
        if (snapshotServerRevision === undefined) {
          if (cloudData.updated_at || cloudData.decks.length || cloudData.cards.length) {
            set({ syncConflict: true });
            return;
          }
          snapshotServerRevision = null;
          writeLocalMeta(localMeta.updated_at, user.uid, true, null);
        }
        cloudHydratingFor = null;
        await flushSyncToCloud();
        return;
      }
      const hasRemoteState = cloudData.updated_at || cloudData.decks.length || cloudData.cards.length;
      const hasLocalState = get().decks.length || get().cards.length;
      if (!replaceLocal && !hasRemoteState && hasLocalState) {
        snapshotServerRevision = null;
        writeLocalMeta(localMeta?.updated_at ?? new Date().toISOString(), user.uid, true, null);
        cloudHydratingFor = null;
        await flushSyncToCloud();
        return;
      }
      localStorage.setItem(storageKey(DECKS_KEY, user.uid), JSON.stringify(cloudData.decks));
      localStorage.setItem(storageKey(CARDS_KEY, user.uid), JSON.stringify(cloudData.cards));
      writeLocalMeta(cloudData.updated_at ?? new Date().toISOString(), user.uid, false, canonical.updated_at);
      snapshotServerRevision = canonical.updated_at;
      set({ decks: cloudData.decks, cards: cloudData.cards, syncConflict: false });
    } catch (e) {
      console.error('SRS pull error:', e);
    } finally {
      if (cloudHydratingFor === user.uid) cloudHydratingFor = null;
      if (get().accountId === user.uid) set({ syncing: false });
    }
  },
}));
