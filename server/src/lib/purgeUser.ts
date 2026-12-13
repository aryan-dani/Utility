import { and, eq, inArray, or, sql } from "drizzle-orm";
import { rm } from "node:fs/promises";
import { join } from "node:path";
import type { getDb } from "../db/client.js";
import {
  activityLogs, clipboardShares, clipboards, communityDecks, communityDeckUpvotes, deletedNotes, healthMeta,
  plannerCollaborators, plannerPlans, plannerPresence, qaAnswers, qaQuestions,
  qaSaved, qaVotes, resourceUsage, srsState, studyPacks, userNotes, userProfiles, userSyncReceipts,
  visualizeTelemetry,
} from "../db/schema.js";
import { purgeUserVideoRows } from "./videos.js";

type Db = ReturnType<typeof getDb>;
type Transaction = Parameters<Parameters<Db["transaction"]>[0]>[0];
const FILE_PURGE_PREFIX = "account-purge-files/";

export function isPurgeableUserId(uid: string): boolean {
  return uid.length > 0 && uid.length <= 128 &&
    uid !== "." && uid !== ".." && !/[\\/\u0000]/.test(uid);
}

async function purgeQuestions(tx: Transaction, uid: string) {
  const ownedQuestions = tx.select({ id: qaQuestions.id }).from(qaQuestions).where(eq(qaQuestions.userId, uid));
  const removedAnswers = await tx.delete(qaAnswers).where(or(
    eq(qaAnswers.userId, uid),
    inArray(qaAnswers.questionId, ownedQuestions),
  )).returning({ id: qaAnswers.id, questionId: qaAnswers.questionId });
  const removedVotes = await tx.delete(qaVotes).where(or(
    eq(qaVotes.userId, uid),
    and(eq(qaVotes.targetType, "question"), inArray(qaVotes.targetId, ownedQuestions)),
    removedAnswers.length > 0
      ? and(eq(qaVotes.targetType, "answer"), inArray(qaVotes.targetId, removedAnswers.map(({ id }) => id)))
      : undefined,
  )).returning({ targetType: qaVotes.targetType, targetId: qaVotes.targetId });
  await tx.delete(qaSaved).where(eq(qaSaved.userId, uid));
  await tx.delete(qaQuestions).where(eq(qaQuestions.userId, uid));

  const changedQuestions = [...new Set([
    ...removedAnswers.map((answer) => answer.questionId),
    ...removedVotes.filter((vote) => vote.targetType === "question").map((vote) => vote.targetId),
  ])];
  if (changedQuestions.length > 0) {
    const acceptedMissing = sql`${qaQuestions.acceptedAnswerId} is not null and not exists (
      select 1 from qa_answers a where a.id = ${qaQuestions.acceptedAnswerId}
    )`;
    await tx.update(qaQuestions).set({
      acceptedAnswerId: sql`case when ${acceptedMissing} then null else ${qaQuestions.acceptedAnswerId} end`,
      status: sql`case when ${acceptedMissing} then 'open' else ${qaQuestions.status} end`,
      answerCount: sql`(select count(*)::int from qa_answers a where a.question_id = ${qaQuestions.id})`,
      upvotes: sql`(select count(*)::int from qa_votes v where v.target_type = 'question' and v.target_id = ${qaQuestions.id} and v.value = 1)`,
      downvotes: sql`(select count(*)::int from qa_votes v where v.target_type = 'question' and v.target_id = ${qaQuestions.id} and v.value = -1)`,
    }).where(inArray(qaQuestions.id, changedQuestions));
  }
  const changedAnswers = [...new Set(removedVotes.filter((vote) => vote.targetType === "answer").map((vote) => vote.targetId))];
  if (changedAnswers.length > 0) {
    await tx.update(qaAnswers).set({
      upvotes: sql`(select count(*)::int from qa_votes v where v.target_type = 'answer' and v.target_id = ${qaAnswers.id} and v.value = 1)`,
      downvotes: sql`(select count(*)::int from qa_votes v where v.target_type = 'answer' and v.target_id = ${qaAnswers.id} and v.value = -1)`,
    }).where(inArray(qaAnswers.id, changedAnswers));
  }
}

export async function purgeUserData(db: Db, filesRoot: string, uid: string, verifiedEmail?: string) {
  if (!isPurgeableUserId(uid)) throw new Error("Invalid Firebase user ID");
  await db.transaction(async (tx) => {
    await tx.delete(activityLogs).where(eq(activityLogs.userId, uid));
    await tx.delete(resourceUsage).where(eq(resourceUsage.userId, uid));
    await tx.delete(visualizeTelemetry).where(eq(visualizeTelemetry.userId, uid));
    await tx.delete(clipboardShares).where(eq(clipboardShares.ownerId, uid));
    await tx.delete(clipboards).where(eq(clipboards.userId, uid));
    await tx.delete(srsState).where(eq(srsState.userId, uid));
    await tx.delete(studyPacks).where(eq(studyPacks.scopeKey, `user:${uid}`));
    const ownedPlans = tx.select({ id: plannerPlans.id }).from(plannerPlans).where(eq(plannerPlans.ownerId, uid));
    await tx.delete(plannerPresence).where(or(eq(plannerPresence.userId, uid), inArray(plannerPresence.planId, ownedPlans)));
    const email = verifiedEmail?.trim().toLowerCase();
    await tx.delete(plannerCollaborators).where(or(
      eq(plannerCollaborators.ownerId, uid),
      email ? eq(plannerCollaborators.userEmail, email) : undefined,
    ));
    await tx.delete(plannerPlans).where(eq(plannerPlans.ownerId, uid));
    const votes = await tx.delete(communityDeckUpvotes).where(eq(communityDeckUpvotes.userId, uid))
      .returning({ deckId: communityDeckUpvotes.deckId });
    await tx.delete(communityDecks).where(eq(communityDecks.authorUid, uid));
    if (votes.length > 0) {
      await tx.update(communityDecks).set({
        upvotes: sql`(select count(*)::int from community_deck_upvotes v where v.deck_id = ${communityDecks.id})`,
      }).where(inArray(communityDecks.id, votes.map((vote) => vote.deckId)));
    }
    await purgeQuestions(tx, uid);
    await purgeUserVideoRows(tx, uid);
    await tx.delete(userNotes).where(eq(userNotes.userId, uid));
    await tx.delete(deletedNotes).where(eq(deletedNotes.userId, uid));
    await tx.delete(userSyncReceipts).where(eq(userSyncReceipts.userId, uid));
    await tx.delete(userProfiles).where(eq(userProfiles.uid, uid));
    await tx.insert(healthMeta).values({ key: FILE_PURGE_PREFIX + uid, value: "pending" })
      .onConflictDoNothing();
  });
  await completeFilePurge(db, filesRoot, uid);
}

async function completeFilePurge(db: Db, filesRoot: string, uid: string) {
  if (!isPurgeableUserId(uid)) throw new Error("Invalid Firebase user ID");
  await rm(join(filesRoot, "notes", uid), { recursive: true, force: true });
  await db.delete(healthMeta).where(eq(healthMeta.key, FILE_PURGE_PREFIX + uid));
}

export async function resumeFilePurges(db: Db, filesRoot: string) {
  const markers = await db.select({ key: healthMeta.key }).from(healthMeta)
    .where(sql`starts_with(${healthMeta.key}, ${FILE_PURGE_PREFIX})`).limit(100);
  let failures = 0;
  for (const { key } of markers) {
    try {
      await completeFilePurge(db, filesRoot, key.slice(FILE_PURGE_PREFIX.length));
    } catch {
      failures++;
    }
  }
  if (failures) console.warn("Note file cleanup pending", { failures });
}

export async function listStoredUserIds(db: Db, after: string, limit: number): Promise<string[]> {
  const result = await db.execute<{ uid: string }>(sql`
    select uid from (
      select uid from user_profiles
      union select user_id from activity_logs
      union select user_id from resource_usage
      union select user_id from visualize_telemetry
      union select owner_id from planner_plans
      union select owner_id from planner_collaborators
      union select user_id from planner_presence
      union select user_id from srs_state
      union select user_id from user_notes
      union select user_id from deleted_notes
      union select user_id from user_sync_receipts
      union select user_id from clipboards
      union select owner_id from clipboard_shares
      union select author_uid from community_decks
      union select user_id from community_deck_upvotes
      union select user_id from qa_questions
      union select user_id from qa_answers
      union select user_id from qa_votes
      union select user_id from qa_saved
      union select user_id from video_votes
      union select user_id from video_saves
      union select user_id from video_reports
      union select user_id from video_requests
      union select added_by from video_resources
      union select substr(scope_key, 6) from study_packs where scope_key like 'user:%'
    ) users where uid > ${after} order by uid limit ${limit}
  `);
  return result.rows.map(({ uid }) => uid);
}
