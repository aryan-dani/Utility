import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Hono } from "hono";

const databaseUrl = process.env.UTILITY_TEST_DATABASE_URL;
if (!databaseUrl || !/^\/utility_test_[a-z0-9_]+$/.test(new URL(databaseUrl).pathname)) {
  throw new Error("Set UTILITY_TEST_DATABASE_URL to a disposable utility_test_* database");
}

const secret = randomUUID();
const removed = `removed-${randomUUID()}`;
const keeper = `keeper-${randomUUID()}`;
const publicId = `share-${randomUUID()}`;
const privateId = `private-${randomUUID()}`;
const questionId = `question-${randomUUID()}`;
const answerId = `answer-${randomUUID()}`;
const deckId = `deck-${randomUUID()}`;
const legacyNoteId = randomUUID();
let filesRoot;
let notePath;
let pool;
let closeDb;
let app;

before(async () => {
  filesRoot = await mkdtemp(join(tmpdir(), "utility-account-test-"));
  Object.assign(process.env, {
    NODE_ENV: "test",
    DATABASE_URL: databaseUrl,
    FILES_ROOT: filesRoot,
    UTILITY_API_SECRET: secret,
    FIREBASE_PROJECT_ID: "utility-integration-fixture",
    FIREBASE_CLIENT_EMAIL: "fixture@example.invalid",
    FIREBASE_PRIVATE_KEY: "unused-in-integration-tests",
  });
  const db = await import("../dist/db/client.js");
  pool = db.getPool();
  closeDb = db.closeDb;
  const { internalRoutes } = await import("../dist/api/routes/internal.js");
  const { healthRoutes } = await import("../dist/api/routes/health.js");
  const { plannerRoutes } = await import("../dist/api/routes/state/planner.js");
  const { noteRoutes } = await import("../dist/api/routes/state/notes.js");
  const { srsRoutes } = await import("../dist/api/routes/state/srs.js");
  const studentRoutes = new Hono();
  studentRoutes.use("*", async (c, next) => {
    c.set("user", { uid: keeper, emailVerified: true, email: "keeper@example.invalid" });
    await next();
  });
  studentRoutes.route("/", plannerRoutes);
  studentRoutes.route("/", noteRoutes);
  studentRoutes.route("/", srsRoutes);
  app = new Hono().route("/", healthRoutes).route("/internal", internalRoutes).route("/student", studentRoutes);

  await pool.query(`
    insert into planner_plans (id, owner_id, owner_email, month, year, title, is_public)
    values ($1, $2, 'fixture@example.invalid', 12, 2026, 'Fixture plan', true),
           ($3, $4, 'keeper@example.invalid', 12, 2026, 'Another plan', false)
  `, [publicId, removed, privateId, keeper]);
  await pool.query("insert into planner_presence (plan_id, user_id) values ($1, $2), ($3, $4)", [publicId, keeper, privateId, removed]);
  await pool.query("insert into planner_collaborators (id, plan_id, user_email, role, owner_id) values ($1, $2, $3, 'editor', $4)", [
    randomUUID(), privateId, "fixture@example.invalid", keeper,
  ]);
  await pool.query("insert into clipboards (user_id) values ($1), ($2)", [removed, keeper]);
  await pool.query("insert into clipboard_shares (id, owner_id, expires_at) values ($1, $2, now() + interval '1 day')", [randomUUID(), removed]);
  await pool.query("insert into srs_state (user_id) values ($1)", [removed]);
  await pool.query("insert into user_notes (id, user_id, title) values ($1, $2, 'Fixture note')", [randomUUID(), removed]);
  await pool.query("insert into study_packs (id, scope_key, payload) values ($1, $2, '{}')", [randomUUID(), `user:${removed}`]);
  await pool.query("insert into community_decks (id, title, branch, semester, author_uid, upvotes) values ($1, 'Deck', 'AIDS', 5, $2, 1)", [deckId, keeper]);
  await pool.query("insert into community_deck_upvotes (id, deck_id, user_id) values ($1, $2, $3)", [randomUUID(), deckId, removed]);
  await pool.query(`
    insert into qa_questions (id, user_id, academic_year, branch, semester, title, body, answer_count, upvotes, accepted_answer_id, status)
    values ($1, $2, '2026-2027', 'AIDS', 5, 'Question', 'Body', 1, 1, $3, 'resolved')
  `, [questionId, keeper, answerId]);
  await pool.query("insert into qa_answers (id, question_id, user_id, body, is_accepted) values ($1, $2, $3, 'Answer', true)", [answerId, questionId, removed]);
  await pool.query("insert into qa_votes (id, user_id, target_type, target_id, value) values ($1, $2, 'question', $3, 1)", [randomUUID(), removed, questionId]);
  const noteDirectory = join(filesRoot, "notes", removed);
  await mkdir(noteDirectory, { recursive: true });
  notePath = join(noteDirectory, "fixture.md");
  await writeFile(notePath, "Synthetic private note");
  const legacyDirectory = join(filesRoot, "notes", keeper);
  await mkdir(legacyDirectory, { recursive: true });
  await writeFile(join(legacyDirectory, `${legacyNoteId}.md`), "# Legacy title\n\nLegacy note text");
  await pool.query("insert into user_notes (id, user_id, title) values ($1, $2, 'Legacy title')", [legacyNoteId, keeper]);
});

after(async () => {
  await closeDb?.();
  if (filesRoot) await rm(filesRoot, { recursive: true, force: true });
});

function post(path, body, authenticated = true) {
  return app.request(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(authenticated ? { "X-Utility-Key": secret } : {}) },
    body: JSON.stringify(body),
  });
}

function put(path, body) {
  return app.request(path, {
    method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
}

test("keeps legacy note text, replays receipts and preserves the winning revision", async () => {
  const id = legacyNoteId;
  const path = `/student/notes/${id}`;
  const legacy = await app.request(path);
  assert.equal(legacy.status, 200);
  assert.equal(legacy.headers.get("Cache-Control"), "private, no-store");
  assert.equal((await legacy.json()).body, "Legacy note text");
  const operation = { operationId: randomUUID(), baseRevision: 1, title: "Edited", body: "Edited offline" };
  const competing = { ...operation, operationId: randomUUID(), body: "Other edit" };
  const changes = await Promise.all([put(`${path}/sync`, operation), put(`${path}/sync`, competing)]);
  assert.deepEqual(changes.map(({ status }) => status).sort(), [200, 409]);
  const winner = changes[0].status === 200 ? operation : competing;
  const receipt = await changes.find(({ status }) => status === 200).json();
  assert.deepEqual(receipt, { id, operationId: winner.operationId, revision: 2 });
  assert.deepEqual(await (await put(`${path}/sync`, winner)).json(), receipt);
  assert.deepEqual(await (await put(`${path}/sync`, { ...winner, body: "Changed request" })).json(), { code: "operation-reused" });
  assert.equal((await (await app.request(path)).json()).body, winner.body);
  assert.equal((await app.request(path, { method: "DELETE" })).status, 200);
  assert.deepEqual(await (await put(`${path}/sync`, winner)).json(), { code: "note-deleted" });
  assert.deepEqual(await (await put(`${path}/sync`, { ...operation, operationId: randomUUID(), baseRevision: null })).json(), { code: "note-deleted" });
  assert.equal((await app.request(path)).status, 404);
});

test("syncs an owned private Planner month with retry and compare-and-set", async () => {
  const path = "/student/planner/private-draft";
  const create = { operationId: randomUUID(), year: 2027, month: 1, title: "Offline plan", data: {}, base: null };
  const created = await put(path, create);
  assert.equal(created.status, 200);
  const receipt = await created.json();
  assert.deepEqual(await (await put(path, create)).json(), receipt);
  assert.equal((await put(path, { ...create, operationId: randomUUID() })).status, 409);
  const change = { ...create, operationId: randomUUID(), title: "Edited private plan", base: { id: receipt.id, updatedAt: receipt.updated_at } };
  const updates = await Promise.all([put(path, change), put(path, { ...change, operationId: randomUUID(), title: "Concurrent plan" })]);
  assert.deepEqual(updates.map(({ status }) => status).sort(), [200, 409]);
  const saved = await updates.find(({ status }) => status === 200).json();
  const next = { ...change, operationId: randomUUID(), base: { id: receipt.id, updatedAt: saved.updated_at } };
  await pool.query("update planner_plans set is_public = true where id = $1", [receipt.id]);
  assert.equal((await put(path, next)).status, 409);
  await pool.query("update planner_plans set is_public = false where id = $1", [receipt.id]);
  await pool.query("insert into planner_collaborators (id, plan_id, user_email, role, owner_id) values ($1, $2, $3, 'viewer', $4)",
    [randomUUID(), receipt.id, "viewer@example.invalid", keeper]);
  assert.equal((await put(path, next)).status, 409);
  assert.equal((await put(path, {
    ...create, year: 2026, month: 12, operationId: randomUUID(),
    base: { id: publicId, updatedAt: receipt.updated_at },
  })).status, 409);
});

test("rejects a stale offline SRS review while acknowledging an exact replay", async () => {
  const path = "/student/srs";
  const create = { decks: [{ id: "deck" }], cards: [{ id: "card", box: 1 }], baseUpdatedAt: null };
  const initial = await put(path, create);
  assert.equal(initial.status, 200);
  const initialState = await initial.json();
  assert.deepEqual(await (await put(path, create)).json(), initialState);
  const next = { ...create, cards: [{ id: "card", box: 2 }], baseUpdatedAt: initialState.updated_at };
  const commit = await put(path, next);
  assert.equal(commit.status, 200);
  const receipt = await commit.json();
  assert.deepEqual(await (await put(path, next)).json(), receipt);
  assert.deepEqual(await (await put(path, { ...next, cards: [{ id: "card", box: 3 }] })).json(), { code: "srs-conflict" });
  const saved = await app.request(path);
  assert.equal(saved.headers.get("Cache-Control"), "private, no-store");
  assert.deepEqual((await saved.json()).cards, next.cards);
});

test("shares the current plan without owner metadata and suppresses private plans and stale aliases", async () => {
  assert.equal((await app.request("/health/core")).status, 200);
  assert.equal((await post("/internal/planner-share", { planId: publicId }, false)).status, 401);
  const current = await post("/internal/planner-share", { planId: publicId });
  assert.equal(current.headers.get("Cache-Control"), "private, no-store");
  assert.deepEqual(await current.json(), {
    state: "public", plan: { id: publicId, title: "Fixture plan", month: 12, year: 2026, data: {} },
  });
  const oldLink = await post("/internal/planner-share", {
    planId: "superseded-legacy-share", legacy: { ownerUid: keeper, month: 12, year: 2026 },
  });
  assert.deepEqual(await oldLink.json(), { state: "private" });
});

test("removes an account's workspace and note file, corrects shared counters and supports safe retry", async () => {
  const url = "/internal/account-purge";
  assert.equal((await post(url, { uid: removed }, false)).status, 401);
  assert.equal((await post(url, { uid: "../outside" })).status, 400);
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await post(url, { uid: removed, verifiedEmail: "fixture@example.invalid" });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ok: true });
  }
  await assert.rejects(stat(notePath), { code: "ENOENT" });
  assert.deepEqual((await pool.query("select user_id from clipboards where user_id = any($1) order by user_id", [[removed, keeper]])).rows, [{ user_id: keeper }]);
  assert.equal((await pool.query("select id from planner_plans where owner_id = $1", [removed])).rowCount, 0);
  assert.equal((await pool.query("select id from planner_collaborators where user_email = 'fixture@example.invalid'")).rowCount, 0);
  assert.equal((await pool.query("select plan_id from planner_presence where plan_id = $1 or user_id = $2", [publicId, removed])).rowCount, 0);
  assert.equal((await pool.query("select id from clipboard_shares where owner_id = $1", [removed])).rowCount, 0);
  assert.equal((await pool.query("select id from user_notes where user_id = $1", [removed])).rowCount, 0);
  assert.equal((await pool.query("select user_id from srs_state where user_id = $1", [removed])).rowCount, 0);
  assert.equal((await pool.query("select id from study_packs where scope_key = $1", [`user:${removed}`])).rowCount, 0);
  assert.deepEqual((await pool.query("select status, answer_count, upvotes, accepted_answer_id from qa_questions where id = $1", [questionId])).rows, [
    { status: "open", answer_count: 0, upvotes: 0, accepted_answer_id: null },
  ]);
  assert.deepEqual((await pool.query("select upvotes from community_decks where id = $1", [deckId])).rows, [{ upvotes: 0 }]);
  assert.deepEqual(await (await post("/internal/planner-share", { planId: publicId })).json(), { state: "missing" });
});

test("rejects a stale planner save after another session advances the same revision", async () => {
  const existing = await (await app.request("/student/planner?year=2026&month=12")).json();
  assert.equal(existing.plan.id, privateId);
  const body = {
    planId: privateId, month: 12, year: 2026,
    title: "Updated safely", data: {}, is_public: false,
    baseUpdatedAt: existing.plan.updated_at,
  };
  const [first, second] = await Promise.all([
    post("/student/planner", body),
    post("/student/planner", { ...body, title: "Concurrent draft" }),
  ]);
  assert.deepEqual([first.status, second.status].sort(), [200, 409]);
  const conflict = first.status === 409 ? first : second;
  assert.equal((await conflict.json()).code, "plan-conflict");
  const winner = first.status === 200 ? "Updated safely" : "Concurrent draft";
  assert.equal((await pool.query("select title from planner_plans where id = $1", [privateId])).rows[0].title, winner);
});
