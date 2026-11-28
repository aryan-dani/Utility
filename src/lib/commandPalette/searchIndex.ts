import type { LucideIcon } from "lucide-react";
import type { CampusLookup } from "@/lib/campusLookup";

export interface CommandItem {
  id: string;
  title: string;
  category: "Quick Actions" | "Navigation" | "Subjects" | "Search";
  icon: LucideIcon;
  action: () => void;
  shortcut?: string;
  badge?: string;
  hint?: string;
}

export const SUBJECT_CACHE_TTL_MS = 5 * 60 * 1000;
export const subjectCache = new Map<
  string,
  { fetchedAt: number; subjects: Array<{ id: string; name: string }> }
>();

export function readSrsDecks(): Array<{ id: string; name: string }> {
  try {
    const raw = localStorage.getItem("utility_srs_decks");
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Array<{ id?: string; name?: string }>;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((deck) => deck.id && deck.name)
      .map((deck) => ({ id: String(deck.id), name: String(deck.name) }));
  } catch {
    return [];
  }
}

const seatIndexCache = new WeakMap<CampusLookup, Map<string, string>>();

function getSeatIndex(campus: CampusLookup): Map<string, string> {
  const existing = seatIndexCache.get(campus);
  if (existing) return existing;
  const map = new Map<string, string>();
  for (const row of campus.seats) {
    if (row.name && row.seat) {
      map.set(row.name.toLowerCase(), row.seat);
    }
  }
  seatIndexCache.set(campus, map);
  return map;
}

export function campusHitsFor(campus: CampusLookup | null, query: string) {
  if (!campus) return [];
  const seatIndex = getSeatIndex(campus);
  const hits: Array<{ id: string; title: string; badge: string; hint: string }> =
    [];
  for (const member of campus.staff) {
    const hay = `${member.name} ${member.designation} ${member.group}`.toLowerCase();
    if (!hay.includes(query)) continue;
    const seat = seatIndex.get(member.name.toLowerCase());
    hits.push({
      id: `staff-${member.name}`,
      title: member.name,
      badge: "Directory",
      hint: [member.designation, seat].filter(Boolean).join(" · "),
    });
    if (hits.length >= 4) return hits;
  }
  for (const lab of campus.labs) {
    if (!`${lab.name} ${lab.room}`.toLowerCase().includes(query)) continue;
    hits.push({
      id: `lab-${lab.name}`,
      title: lab.name,
      badge: "Lab",
      hint: [lab.room, lab.floor].filter(Boolean).join(" · "),
    });
    if (hits.length >= 6) break;
  }
  return hits;
}
