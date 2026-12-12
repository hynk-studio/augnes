import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import Database from "better-sqlite3";
import { POST } from "../app/api/work/[work_id]/events/route";
import { withOwnedDatabaseAsync } from "../lib/db/connection-ownership.mjs";
import { appendWorkEvent, listWorkEvents } from "../lib/work";
import { applyCanonicalDatabaseMigrations } from "./canonical-database-migrations.mjs";

const scope = "project:work-commit";
const workId = "WORK-1";
const input = { scope, summary: "Verified output", related_state_keys: ["state:a"] };

async function post(body: Record<string, unknown>) {
  const request = new Request(`http://localhost/api/work/${workId}/events`, {
    method: "POST",
    body: JSON.stringify(body),
  });
  const response = await POST(request, { params: Promise.resolve({ work_id: workId }) });
  return { status: response.status, body: await response.json() };
}

// Trigger only on the writer's temporary schema. Keep the prepared database's
// schema intact and observe durable rows independently from the control handle.
async function injectFailure(
  db: Database.Database,
  target: "trace" | "timestamp" | "readback",
  body: Record<string, unknown>,
) {
  const prepare = Database.prototype.prepare;
  const match = {
    trace: /INSERT (?:OR IGNORE )?INTO coordination_events/i,
    timestamp: /UPDATE work_items/i,
    readback: /FROM coordination_events\s+WHERE event_id/i,
  }[target];
  const operation = target === "trace" ? "INSERT ON coordination_events" : "UPDATE ON work_items";
  let hits = 0;
  Database.prototype.prepare = function (this: Database.Database, sql: string) {
    if (this.name === db.name && match.test(sql)) {
      hits++;
      if (target === "readback") throw new Error("fixture trace read failure");
      this.exec(`CREATE TEMP TRIGGER fail_write BEFORE ${operation}
        BEGIN SELECT RAISE(ABORT, 'fixture write failure'); END`);
    }
    return prepare.call(this, sql);
  } as typeof prepare;
  try {
    const result = await post(body);
    assert.equal(hits, 1);
    return result;
  } finally {
    Database.prototype.prepare = prepare;
  }
}

async function verifyCommit(db: Database.Database) {
  applyCanonicalDatabaseMigrations(db);
  db.prepare("INSERT INTO work_items (scope, work_id, title) VALUES (?, ?, 'Test')").run(scope, workId);
  const counts = () => db.prepare(`SELECT (SELECT count(*) FROM work_events) AS work,
    (SELECT count(*) FROM coordination_events) AS trace`).get();
  const updated = () => db.prepare("SELECT updated_at FROM work_items").pluck().get();

  const first = await injectFailure(db, "trace", input);
  assert.deepEqual(counts(), { work: 1, trace: 0 });
  assert.equal(first.status, 201);
  assert.equal(first.body.coordination_status, "unconfirmed");
  assert.equal(first.body.idempotent_replay, false);
  assert.deepEqual(listWorkEvents({ workId, scope }), [first.body.event]);
  assert.equal(updated(), first.body.event.created_at);
  assert.ok(first.body.idempotency_key);
  const retry = { ...input, idempotency_key: first.body.idempotency_key };

  db.exec("UPDATE work_items SET updated_at = 'later'");
  const conflict = await post({ ...retry, related_state_keys: ["state:b"] });
  assert.equal(conflict.status, 409);
  assert.deepEqual(counts(), { work: 1, trace: 0 });
  for (let i = 0; i < 2; i++) {
    const replay = await post(retry);
    assert.equal(replay.status, 200);
    assert.equal(replay.body.idempotent_replay, true);
    assert.equal(replay.body.coordination_status, "recorded");
    assert.deepEqual(replay.body.event, first.body.event);
    assert.equal(updated(), "later");
    assert.deepEqual(counts(), { work: 1, trace: 1 });
  }
  assert.deepEqual(db.prepare("SELECT event_id, payload_ref, created_at FROM coordination_events").get(), {
    event_id: `event:${first.body.event.id}`,
    payload_ref: first.body.event.id,
    created_at: first.body.event.created_at,
  });

  const explicit = { ...input, idempotency_key: "client-key" };
  const failed = await injectFailure(db, "timestamp", explicit);
  assert.ok(failed.status >= 400);
  assert.equal(updated(), "later");
  assert.deepEqual(counts(), { work: 1, trace: 1 });
  const saved = await post(explicit);
  assert.equal(saved.status, 201);
  assert.equal(saved.body.idempotency_key, explicit.idempotency_key);
  assert.deepEqual((await post(explicit)).body.event, saved.body.event);
  assert.equal((await post({ ...input, idempotency_key: " " })).status, 400);
  assert.deepEqual(counts(), { work: 2, trace: 2 });

  const direct = appendWorkEvent({ ...input, work_id: workId });
  assert.equal(direct.work_id, workId);
  assert.notEqual(direct.id, first.body.event.id);
  assert.deepEqual(counts(), { work: 3, trace: 3 });

  const other = { ...explicit, scope: "project:other" };
  assert.equal((await post(other)).status, 404);
  db.prepare("INSERT INTO work_items (scope, work_id, title) VALUES (?, ?, 'Other')").run(other.scope, workId);
  const uncertain = await injectFailure(db, "readback", other);
  assert.equal(uncertain.status, 201);
  assert.equal(uncertain.body.coordination_status, "unconfirmed");
  assert.notEqual(uncertain.body.event.id, saved.body.event.id);
  assert.deepEqual(counts(), { work: 4, trace: 4 });
  const confirmed = await post(other);
  assert.equal(confirmed.status, 200);
  assert.equal(confirmed.body.coordination_status, "recorded");
  assert.deepEqual(confirmed.body.event, uncertain.body.event);
  assert.deepEqual(counts(), { work: 4, trace: 4 });
}

export async function testWorkEventCommit() {
  const previous = process.env.AUGNES_DB_PATH;
  const root = mkdtempSync(path.join(tmpdir(), "augnes-work-event-"));
  try {
    const databasePath = path.join(root, "fixture.db");
    process.env.AUGNES_DB_PATH = databasePath;
    await withOwnedDatabaseAsync(new Database(databasePath), verifyCommit);
    console.log("work-event commit, trace recovery, keyed replay and rollback passed");
  } finally {
    if (previous === undefined) delete process.env.AUGNES_DB_PATH;
    else process.env.AUGNES_DB_PATH = previous;
    rmSync(root, { recursive: true, force: true });
  }
}

if (path.resolve(process.argv[1] ?? "") === fileURLToPath(import.meta.url)) {
  testWorkEventCommit().catch(error => { console.error(error); process.exitCode = 1; });
}
