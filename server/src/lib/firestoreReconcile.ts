import { isDeepStrictEqual } from "node:util";
import { int, text, toDate } from "./firestoreValues.js";

export type LegacyDocument = { id: string; data: Record<string, unknown> };

export type Plan = {
  id: string;
  ownerId: string;
  ownerEmail: string | null;
  month: number;
  year: number;
  title: string;
  isPublic: boolean;
  data: unknown;
  updatedAt: Date;
};

export type StudyState = { userId: string; decks: unknown; cards: unknown; updatedAt: Date };

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype;
}

function validId(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 128 && !value.includes("\0");
}

function ownMonth(plan: Plan) {
  return JSON.stringify([plan.ownerId, plan.year, plan.month]);
}

export function reconcilePlans(documents: LegacyDocument[], postgres: Plan[], sharedIds: ReadonlySet<string>) {
  const report = {
    scanned: documents.length, invalid: 0, duplicateMonth: 0, matching: 0, divergent: 0,
    differingId: 0, differingVisibility: 0, newerInFirestore: 0, idCollision: 0, missingShared: 0, missingPrivate: 0,
  };
  const candidates: Plan[] = [];
  const groups = new Map<string, Plan[]>();
  const ambiguousMonths = new Set<string>();
  const byMonth = new Map(postgres.map((row) => [ownMonth(row), row]));
  const byId = new Map(postgres.map((row) => [row.id, row]));
  for (const { id, data } of documents) {
    const ownerId = data.owner_id;
    const year = int(data.year, 0);
    const month = int(data.month, 0);
    const updatedAt = toDate(data.updated_at);
    if (!validId(id) || !validId(ownerId) || year < 2000 || year > 2200 || month < 1 || month > 12 || !updatedAt || !record(data.data)) {
      report.invalid++;
      if (validId(ownerId) && year >= 2000 && year <= 2200 && month >= 1 && month <= 12) {
        ambiguousMonths.add(JSON.stringify([ownerId, year, month]));
      }
      continue;
    }
    const row = {
      id, ownerId, year, month, updatedAt, data: data.data,
      ownerEmail: text(data.owner_email, 254),
      title: text(data.title, 200) ?? "Plan",
      isPublic: data.is_public === true,
    };
    const key = ownMonth(row);
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }
  for (const [key, group] of groups) {
    if (group.length !== 1 || ambiguousMonths.has(key)) {
      report.duplicateMonth += group.length;
      continue;
    }
    const [legacy] = group;
    const sameId = byId.get(legacy.id);
    if (sameId && ownMonth(sameId) !== key) {
      report.idCollision++;
      continue;
    }
    const current = byMonth.get(key);
    if (current) {
      const matches = current.id === legacy.id && current.title === legacy.title &&
        current.isPublic === legacy.isPublic && isDeepStrictEqual(current.data, legacy.data);
      if (matches) report.matching++;
      else {
        report.divergent++;
        if (current.id !== legacy.id) report.differingId++;
        if (current.isPublic !== legacy.isPublic) report.differingVisibility++;
        if (legacy.updatedAt > current.updatedAt) report.newerInFirestore++;
      }
      continue;
    }
    if (legacy.isPublic || sharedIds.has(legacy.id)) {
      report.missingShared++;
      continue;
    }
    report.missingPrivate++;
    candidates.push(legacy);
  }
  return { report, candidates };
}

export function reconcileSrs(documents: LegacyDocument[], postgres: StudyState[]) {
  const report = { scanned: documents.length, invalid: 0, empty: 0, matching: 0, divergent: 0, missing: 0 };
  const candidates: StudyState[] = [];
  const byUid = new Map(postgres.map((row) => [row.userId, row]));
  for (const { id, data } of documents) {
    const payload = data.data;
    const updatedAt = record(payload) ? toDate(payload.updated_at) : null;
    if (!validId(id) || !record(payload) || !updatedAt || !Array.isArray(payload.decks) || !Array.isArray(payload.cards) ||
        !payload.decks.every((value) => record(value) && validId(value.id)) ||
        !payload.cards.every((value) => record(value) && validId(value.id))) {
      report.invalid++;
      continue;
    }
    const current = byUid.get(id);
    if (current) {
      if (isDeepStrictEqual(current.decks, payload.decks) && isDeepStrictEqual(current.cards, payload.cards)) report.matching++;
      else report.divergent++;
    } else if (!payload.decks.length && !payload.cards.length) {
      report.empty++;
    } else {
      report.missing++;
      candidates.push({ userId: id, decks: payload.decks, cards: payload.cards, updatedAt });
    }
  }
  return { report, candidates };
}
