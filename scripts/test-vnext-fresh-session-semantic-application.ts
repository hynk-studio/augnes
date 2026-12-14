import { buildEpisodeDeltaProposalV01 } from "../lib/vnext/episode-delta-proposal";
import { recordVNextOperatorPilotProposalRevisionV01 } from "../lib/vnext/runtime/operator-pilot-proposal-revision";
import { insertLegacySemanticSiblingFixture } from "./legacy-semantic-sibling-fixture";
import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { createVNextOperatorSemanticReviewHandlersV01 } from "../app/api/vnext/operator/semantic-review/handlers";
import {
  buildSemanticReviewLoopTaskContextPacketFixture,
  buildSemanticReviewLoopRunReceiptFixture,
  buildSemanticReviewLoopProposalFixture,
} from "../fixtures/vnext/protocol/semantic-review-loop-v0-1";
import {
  insertVNextCoreRecordV01,
  readVNextCoreRecordV01,
  countVNextCoreRecordsV01,
  listVNextSemanticStateEntriesV01,
} from "../lib/vnext/persistence/durable-semantic-store";
import { admitStructuredRunReceiptV01 } from "../lib/vnext/persistence/structured-run-receipt-admission";
import {
  getOrCreateDefaultWorkspaceIdentityV01,
  getOrCreateCanonicalProjectForLocalRootV01,
  normalizeLocalProjectRootRefV01,
} from "../lib/vnext/persistence/project-identity-registry";
import { defineInitialProjectWorkV01 } from "../lib/vnext/runtime/project-work-initialization";
import { mutateProjectControlV01 } from "../lib/vnext/persistence/project-control-store";
import { selectActiveProjectV01 } from "../lib/vnext/persistence/project-lifecycle-registry";
import { createEpisodeDeltaCandidateFingerprintV01 } from "../lib/vnext/review-decision";
import {
  readVNextLocalOperatorPilotConfigV01,
  openVNextLocalOperatorDatabaseV01,
  issueVNextLocalOperatorBootstrapV01,
  consumeVNextLocalOperatorBootstrapV01,
  readVNextLocalOperatorCredentialFromRequestV01,
  revokeVNextLocalOperatorSessionByIdV01,
  authenticateVNextLocalOperatorSessionV01,
  VNEXT_LOCAL_OPERATOR_SESSION_COOKIE_V01,
  type VNextLocalOperatorSessionCredentialV01,
} from "../lib/vnext/runtime/local-operator-session";
import {
  recordVNextOperatorPilotReviewDecisionV01,
  readVNextOperatorPilotSemanticReviewV01,
  validateVNextOperatorPilotReviewDecisionProvenanceV01,
} from "../lib/vnext/runtime/operator-pilot-review-material";
import { inspectOperatorContinuityForDisplayV01, projectVNextOperatorPilotContinuityV01, readCurrentProjectWorkPacketLineageV01 } from "../lib/vnext/runtime/operator-pilot-project-continuity";
import {
  prepareVNextOperatorPilotSemanticCommitPreviewV01,
  confirmVNextOperatorPilotSemanticCommitV01,
  applyVNextOperatorPilotReviewedSemanticTransitionV01,
  validateVNextOperatorPilotSemanticGateConfirmationProvenanceV01,
} from "../lib/vnext/runtime/operator-pilot-semantic-transition";
import {
  exportActivePortableProjectV01,
  previewActivePortableProjectV01,
  parseAndValidatePortableProjectV01,
} from "../lib/vnext/portability/portable-project";
import { validateRecoveryCanonicalDatabaseV01 } from "./recovery-canonical-record-validator";
import { readVNextOperatorPilotProposalDurableLineageV01 } from "../lib/vnext/runtime/operator-pilot-workbench-lineage";
import { readVNextOperatorPilotReviewWindowConfigV01 } from "../lib/vnext/runtime/operator-pilot-review-window-config-v0-1";
import { applyCanonicalDatabaseMigrations } from "./canonical-database-migrations.mjs";
import { genericCliBuilderInputFixture } from "../fixtures/vnext/protocol/task-context-packet-v0-1";
import { buildTaskContextPacketV01 } from "../lib/vnext/task-context-packet";
import type { TaskContextPacketV01 } from "../types/vnext/task-context-packet";
import {
  compileTaskContextPacketFromPersistedSemanticStateV01,
  compileTaskContextPacketFromPersistedSemanticStateInsideTransactionV01,
  VNEXT_BOUNDED_AUTOMATION_CONTEXT_COMPILER_VERSION_V01,
} from "../lib/vnext/runtime/persisted-semantic-context-compiler";
import { PROJECT_WORK_HISTORY_READ_BUDGET_V01, readProjectWorkPacketHistoryV01 } from "../lib/vnext/runtime/project-work-packet-history";
import { installZeroNetworkGuard } from "./test-harness-zero-network-guard.mjs";

const root = mkdtempSync(path.join(tmpdir(), "augnes-fresh-action-session-"));
const guard = installZeroNetworkGuard({ allowLoopback: false });
const cases: string[] = [];
let sequence = 0;

type Source = "generic" | "initial" | "dense" | "sparse";
function fixture(run: (f: ReturnType<typeof prepareFixture>) => void, source: Source = "generic") {
  const f = prepareFixture(source);
  try {
    run(f);
  } finally {
    closeFixture(f);
  }
}

function closeFixture(f: Fixture) {
  try {
    for (const session_id of f.sessions)
      revokeVNextLocalOperatorSessionByIdV01(f.db, {
        config: f.config,
        session_id,
        clock: f.clock,
      });
  } finally {
    f.db.close();
  }
}

function prepareFixture(source: Source = "generic") {
  const folder = path.join(root, String(++sequence));
  mkdirSync(folder);
  const material = path.join(folder, "material");
  mkdirSync(material);
  const db = new Database(path.join(folder, "fixture.db"));
  db.pragma("foreign_keys = ON");
  db.exec(readFileSync("lib/db/schema.sql", "utf8"));
  let time = source === "initial" ? "2026-07-09T23:59:50.000Z" : "2026-07-11T09:00:00.000Z";
  const clock = { now: () => time };
  const set = (value: string) => {
    time = value;
  };
  const workspace = getOrCreateDefaultWorkspaceIdentityV01(db, {
    now: clock.now,
  });
  const project = getOrCreateCanonicalProjectForLocalRootV01(
    db,
    {
      workspace_id: workspace.workspace_id,
      local_root: normalizeLocalProjectRootRefV01(material, {
        base_path: path.parse(material).root,
      }),
      display_name: "Synthetic fresh action session",
    },
    { now: clock.now },
  ).project;
  const selection = selectActiveProjectV01(db, {
    workspace_id: workspace.workspace_id,
    project_id: project.project_id,
    now: time,
    expected_project_id: null,
    expected_revision: null,
  });
  const environment: NodeJS.ProcessEnv = {
    NODE_ENV: "test",
    AUGNES_DB_PATH: path.join(folder, "fixture.db"),
    AUGNES_VNEXT_OPERATOR_PILOT_ENABLED: "1",
    AUGNES_VNEXT_OPERATOR_WORKSPACE_ID: workspace.workspace_id,
    AUGNES_VNEXT_OPERATOR_PROJECT_ID: project.project_id,
    AUGNES_VNEXT_OPERATOR_ID: "operator:fresh-action-fixture",
  };
  const config = readVNextLocalOperatorPilotConfigV01(environment);
  const context = {
    fixture_id: "fresh-action",
    workspace_id: config.workspace_id,
    project_id: config.project_id,
    run_id: "run:synthetic-source",
  };
  const sessions: string[] = [];
  const exchangeSession = () => {
    const issued = issueVNextLocalOperatorBootstrapV01(db, { config, clock });
    const exchanged = consumeVNextLocalOperatorBootstrapV01(db, {
      config,
      clock,
      bootstrap_token: issued.bootstrap_token,
    });
    sessions.push(exchanged.session.session_id);
    return exchanged;
  };
  const session = () => exchangeSession().credential;
  let packet: TaskContextPacketV01;
  if (source === "initial") {
    // Exercise the real genesis chain checked by backup and restore. Its
    // definition must precede the synthetic July 10 receipt and filler rows.
    applyCanonicalDatabaseMigrations(db);
    packet = defineInitialProjectWorkV01(db, {
      config, credential: session(), clock,
      request: {
        action: "define_initial_project_work",
        workspace_id: config.workspace_id,
        project_id: config.project_id,
        expected_active_project_id: config.project_id,
        expected_active_selection_revision: selection.selection_revision,
        expected_initialization_state: "not_defined",
        goal: "Recover the saved result",
        success_criteria: ["Preserve every source record"],
        non_goals: [],
      },
    }).packet;
    set("2026-07-11T09:00:00.000Z");
  } else {
    if (source === "sparse" || source === "dense") {
      const input = structuredClone(genericCliBuilderInputFixture);
      packet = buildTaskContextPacketV01({
        ...input, workspace_id: context.workspace_id, project_id: context.project_id,
        constraints: { ...input.constraints, data_classification: "public_safe",
          context_budget: { ...input.constraints.context_budget, max_selected_entries: source === "sparse" ? 2 : 8 } },
      });
    } else {
      packet = buildSemanticReviewLoopTaskContextPacketFixture(context, { data_classification: "public_safe" });
    }
    putPacket(db, packet);
  }
  const receipt = buildSemanticReviewLoopRunReceiptFixture(context, packet);
  const proposal = buildSemanticReviewLoopProposalFixture(
    context,
    packet,
    receipt,
    { primary_delta_type: "agent_plan_delta" },
  );
  admitStructuredRunReceiptV01(db, receipt);
  insertVNextCoreRecordV01(db, {
    record_kind: "episode_delta_proposal",
    record_id: proposal.proposal_id,
    workspace_id: config.workspace_id,
    project_id: config.project_id,
    fingerprint: proposal.integrity.fingerprint,
    payload: proposal,
    created_at: proposal.created_at,
    idempotency_key: null,
  });
  const fromCookie = (value: string) =>
    readVNextLocalOperatorCredentialFromRequestV01(
      new Request("http://localhost:3000/api/vnext/operator/semantic-review", {
        headers: {
          cookie: `${VNEXT_LOCAL_OPERATOR_SESSION_COOKIE_V01}=${value}`,
        },
      }),
    );
  let a = session();
  const candidate = proposal.proposed_deltas[0]!;
  const result = recordVNextOperatorPilotReviewDecisionV01(db, {
    config,
    credential: a,
    clock,
    request: {
      proposal_id: proposal.proposal_id,
      proposal_fingerprint: proposal.integrity.fingerprint,
      candidate_id: candidate.candidate_id,
      candidate_fingerprint:
        createEpisodeDeltaCandidateFingerprintV01(candidate),
      decision: "accept",
      revisit: null,
      rationale_summary:
        "Synthetic explicit acceptance of one bounded candidate.",
    },
  });
  a = fromCookie(result.session_cookie.value);
  const decision = result.decision;
  const binding = {
    proposal_id: proposal.proposal_id,
    proposal_fingerprint: proposal.integrity.fingerprint,
    decision_id: decision.decision_id,
    decision_fingerprint: decision.integrity.fingerprint,
  };
  const preview = (credential: VNextLocalOperatorSessionCredentialV01) =>
    prepareVNextOperatorPilotSemanticCommitPreviewV01(db, {
      config,
      credential,
      clock,
      request: binding,
    });
  const review = (
    credential: VNextLocalOperatorSessionCredentialV01 | null,
  ) => {
    if (credential)
      authenticateVNextLocalOperatorSessionV01(db, {
        config,
        credential,
        clock,
      });
    return readVNextOperatorPilotSemanticReviewV01(db, {
      config,
      proposal_id: proposal.proposal_id,
      authenticated_session_id: credential?.session_id ?? null,
    });
  };
  const count = (kind: string) =>
    (
      db
        .prepare(
          "SELECT count(*) AS n FROM vnext_core_records WHERE record_kind = ?",
        )
        .get(kind) as { n: number }
    ).n;
  const revoke = (credential: VNextLocalOperatorSessionCredentialV01) =>
    revokeVNextLocalOperatorSessionByIdV01(db, {
      config,
      session_id: credential.session_id,
      clock,
    });
  return {
    db,
    config,
    clock,
    set,
    selection,
    sessions,
    environment,
    exchangeSession,
    session,
    a,
    decision,
    proposal,
    candidate,
    packet,
    binding,
    preview,
    review,
    revoke,
    fromCookie,
    count,
  };
}

type Fixture = ReturnType<typeof prepareFixture>;
function assertPendingAcceptances(f: Fixture, expected: number) {
  const changes = f.db.prepare("SELECT total_changes()").pluck();
  const before = changes.get();
  const continuity = projectVNextOperatorPilotContinuityV01(f.db, {
    config: f.config,
    clock: f.clock,
  });
  assert.equal(continuity.pending_accepted_decision_count, expected);
  assert.equal(changes.get(), before, "continuity must not mutate review history");
}

function fresh(f: Fixture) {
  f.set("2026-07-11T09:01:00.000Z");
  f.revoke(f.a);
  f.set("2026-07-11T09:02:00.000Z");
  return f.session();
}
function confirm(
  f: Fixture,
  credential: VNextLocalOperatorSessionCredentialV01,
  preview: ReturnType<Fixture["preview"]>,
) {
  return confirmVNextOperatorPilotSemanticCommitV01(f.db, {
    config: f.config,
    credential,
    clock: f.clock,
    preview_binding_cookie: preview.preview_binding_cookie,
    request: {
      ...f.binding,
      confirmation_digest: preview.preview.confirmation_digest,
    },
  });
}
function apply(
  f: Fixture,
  credential: VNextLocalOperatorSessionCredentialV01,
  gate: ReturnType<typeof confirm>["gate_record"],
) {
  return applyVNextOperatorPilotReviewedSemanticTransitionV01(f.db, {
    config: f.config,
    credential,
    clock: f.clock,
    request: {
      ...f.binding,
      gate_record_id: gate.gate_record_id,
      gate_record_fingerprint: gate.integrity.fingerprint,
      prior_packet_id: f.packet.packet_id,
      prior_packet_fingerprint: f.packet.integrity.fingerprint,
    },
  });
}
function rejected(
  f: Fixture,
  name: string,
  run: () => unknown,
  expected: RegExp,
) {
  const before = [
    "review_decision",
    "semantic_commit_gate",
    "state_transition_receipt",
    "semantic_state",
  ].map(f.count);
  assert.throws(run, expected, name);
  assert.deepEqual(
    [
      "review_decision",
      "semantic_commit_gate",
      "state_transition_receipt",
      "semantic_state",
    ].map(f.count),
    before,
  );
  cases.push(name);
}
// Existing fixture fault-injection pattern: changes are confined to a savepoint
// in the newly created synthetic DB, rolled back before cleanup. Positive
// records are produced by the normal owners; no historical study DB is used.
function sessionFault(
  f: Fixture,
  sql: string,
  values: string[],
  run: () => void,
) {
  f.db.exec("SAVEPOINT session_fault");
  try {
    f.db.prepare(sql).run(...values);
    run();
  } finally {
    f.db.exec("ROLLBACK TO session_fault; RELEASE session_fault");
  }
}

const packetBytes = (packet: TaskContextPacketV01) => Buffer.byteLength(JSON.stringify(packet));

function putPacket(db: Database.Database, packet: TaskContextPacketV01, key: string | null = null) {
  insertVNextCoreRecordV01(db, {
    record_kind: "task_context_packet",
    record_id: packet.packet_id,
    workspace_id: packet.workspace_id,
    project_id: packet.project_id,
    fingerprint: packet.integrity.fingerprint,
    idempotency_key: key,
    payload: packet,
    created_at: packet.generated_at,
  });
  return packetBytes(packet);
}

function changeScope(f: Fixture, action: "include_personal_perspective" | "exclude_personal_perspective", revision: number | null) {
  return mutateProjectControlV01(f.db, {
    workspace_id: f.config.workspace_id, project_id: f.config.project_id,
    expected_active_project_id: f.config.project_id,
    expected_active_selection_revision: f.selection.selection_revision,
    expected_control_revision: revision, action,
  }, f.clock).personal_perspective!;
}

function checkDirectPacketReplay(f: Fixture) {
  applyCanonicalDatabaseMigrations(f.db);
  const session = fresh(f);
  const preview = f.preview(session);
  f.set("2026-07-11T09:03:00.000Z");
  const confirmed = confirm(f, session, preview);
  const gate = confirmed.gate_record;
  f.set("2026-07-11T09:04:00.000Z");
  assert.equal(changeScope(f, "include_personal_perspective", null).scope_revision, 1);
  const original = apply(f, confirmed.session_admission.credential, gate);
  assert.equal(original.status, "applied");
  const receipt = original.transition_receipt;
  const compile = (db: Database.Database, prior: TaskContextPacketV01) =>
    compileTaskContextPacketFromPersistedSemanticStateV01(db, {
      workspace_id: f.config.workspace_id,
      project_id: f.config.project_id,
      prior_packet: prior,
      transition_receipt_id: receipt.transition_receipt_id,
      transition_receipt_fingerprint: receipt.integrity.fingerprint,
      expiry_policy: { mode: "explicit", expires_at: null },
      clock: f.clock,
    });
  const tip = () => projectVNextOperatorPilotContinuityV01(f.db, {
    config: f.config, clock: f.clock,
  }).latest_compiled_packet?.packet_id;
  f.set("2026-07-11T09:04:01.000Z");
  assert.equal(changeScope(f, "exclude_personal_perspective", 1).scope_revision, 2);
  const beforeSelection = f.db.serialize();
  const next = compile(f.db, original.later_packet);
  assert.equal(next.personal_perspective_selection.scope_status, "excluded");
  assert.equal(next.personal_perspective_selection.scope_revision, 2);
  assert.equal(next.personal_perspective_selection.eligible_selected_count, 0);
  assert(next.later_packet.compatibility.source_refs.some(r => r.source_ref === "scope-revision:2"));
  assert(!original.later_packet.compatibility.source_refs.some(r => r.source_ref === "scope-revision:2"));
  assert.equal(next.status, "inserted");
  assert.equal(tip(), next.later_packet.packet_id);
  f.set("2026-07-11T09:04:02.000Z");
  // Simulate another child becoming visible only at insertion. Catching
  // the refusal inside the caller's transaction must leave no partial row.
  const changed = new Database(beforeSelection);
  try {
    const row = f.db.prepare("SELECT * FROM vnext_core_records WHERE record_kind='task_context_packet' AND record_id=?")
      .raw().get(next.later_packet.packet_id) as unknown[];
    changed.exec("CREATE TEMP TABLE earlier AS SELECT * FROM vnext_core_records LIMIT 0");
    changed.prepare("INSERT INTO earlier VALUES (" + row.map(() => "?").join(",") + ")").run(...row);
    changed.exec(`CREATE TEMP TRIGGER insert_earlier AFTER INSERT ON vnext_core_records
      WHEN NEW.record_kind='task_context_packet' AND NEW.record_id <> (SELECT record_id FROM earlier)
      BEGIN INSERT INTO vnext_core_records SELECT * FROM earlier; END`);
    changed.exec("BEGIN IMMEDIATE");
    assert.throws(() => compileTaskContextPacketFromPersistedSemanticStateInsideTransactionV01(changed, {
      workspace_id: f.config.workspace_id, project_id: f.config.project_id, prior_packet: original.later_packet,
      transition_receipt_id: receipt.transition_receipt_id, transition_receipt_fingerprint: receipt.integrity.fingerprint,
      expiry_policy: { mode: "explicit", expires_at: null }, clock: f.clock,
    }), /prior_task_context_packet_already_advanced/);
    assert(changed.inTransaction);
    assert(beforeSelection.equals(changed.serialize()));
    changed.exec("COMMIT");
  } finally { changed.close(); }
  const replay = apply(f, original.session_admission.credential, gate);
  assert.equal(replay.status, "exact_replay");
  assert.equal(replay.packet_status, "exact_replay");
  assert.deepEqual(replay.later_packet, original.later_packet);
  assert.deepEqual(replay.transition_receipt, receipt);
  assert.equal(tip(), next.later_packet.packet_id);
  assert.equal(f.count("task_context_packet"), 3);
  assert.equal(f.count("state_transition_receipt"), 1);
  assert.equal(f.count("semantic_state"), 1);
  assert.equal(validateRecoveryCanonicalDatabaseV01(f.db).status, "valid");

  // Project controls order edits by revision. A later edit may have an
  // earlier wall-clock sample than the scope reference in this result.
  const edited = new Database(f.db.serialize());
  try {
    const copy = { ...f, db: edited };
    f.set("2026-07-11T09:03:59.999Z");
    assert.equal(changeScope(copy, "include_personal_perspective", 2).scope_revision, 3);
    f.set("2026-07-11T09:04:03.000Z");
    const checked = apply(copy, replay.session_admission.credential, gate);
    assert.equal(checked.packet_status, "exact_replay");
    assert.deepEqual(checked.later_packet, original.later_packet);
    assert.deepEqual(checked.transition_receipt, receipt);
    assert.equal(validateRecoveryCanonicalDatabaseV01(edited).status, "valid");
  } finally { edited.close(); }

  // Fork the synthetic database so every failed replay uses a fresh nonce.
  const refused = (
    change: (db: Database.Database) => void,
    expected: RegExp,
    request: Fixture = f,
  ) => {
    const db = new Database(f.db.serialize());
    try {
      change(db);
      const before = db.serialize();
      assert.throws(() => apply({ ...request, db }, replay.session_admission.credential, gate), expected);
      assert(before.equals(db.serialize()), "A refused replay must leave the entire history and nonce intact");
    } finally { db.close(); }
  };
  for (const [parent, child] of [[f.packet, original.later_packet], [original.later_packet, next.later_packet]] as const) {
    refused((db) => {
      const before = db.serialize();
      assert.throws(() => compile(db, parent), /prior_task_context_packet_already_advanced/);
      assert(before.equals(db.serialize()));
      insertLegacySemanticSiblingFixture(db, child);
    }, /operator_pilot_compiled_packet_replay_conflict/);
  }
  // A valid envelope with an absent intermediate packet is not a linear proof.
  refused((db) => {
    const control = new Database(db.serialize());
    try {
      const missing = compile(control, next.later_packet);
      const before = db.serialize();
      assert.throws(() => compile(db, missing.later_packet), /prior_task_context_packet_missing/);
      assert(before.equals(db.serialize()));
      putPacket(db, compile(control, missing.later_packet).later_packet);
    } finally { control.close(); }
  }, /operator_pilot_compiled_packet_relation_invalid/);
  // Even a genuine compiled payload can have a non-compiler envelope.
  refused((db) => {
    const control = new Database(db.serialize());
    try {
      const child = compile(control, next.later_packet).later_packet;
      putPacket(db, child, child.integrity.fingerprint);
      assert.notEqual(validateRecoveryCanonicalDatabaseV01(db).status, "valid");
    } finally { control.close(); }
  }, /operator_pilot_compiled_packet_relation_invalid/);
  refused(() => {}, /operator_pilot_prior_packet_proposal_binding_mismatch/, {
    ...f, packet: next.later_packet,
  });
  refused((db) => {
    assert.equal(db.prepare("UPDATE vnext_semantic_target_heads SET revision = revision + 1").run().changes, 1);
  }, /state_replay_conflict/);
  refused((db) => {
    // The observed time of revision one is still bound to the stored creation.
    assert.equal(db.prepare("UPDATE vnext_project_personal_perspective_scopes SET created_at = ?")
      .run("2026-07-11T09:03:59.999Z").changes, 1);
  }, /operator_pilot_compiled_packet_replay_conflict/);
  cases.push("same_receipt_reselection_replays_direct_child_and_preserves_unique_tip");
}

function checkSemanticPacketHistory(f: Fixture) {
  const { gate_record: gate, session_admission } = confirm(f, f.a, f.preview(f.a));
  const credential = session_admission.credential;
  // Ordinary generic packets have no semantic ancestry. Vary the UTF-8 size
  // without changing the reviewed proposal, approval, or compiler inputs.
  const filler = (n: number, bytes = 0) => buildTaskContextPacketV01({
    ...genericCliBuilderInputFixture,
    workspace_id: f.config.workspace_id,
    project_id: f.config.project_id,
    task: {
      ...genericCliBuilderInputFixture.task,
      goal: `Budget ${n}:${"가".repeat(Math.floor(bytes / 3))}${"x".repeat(bytes % 3)}`,
    },
  });
  // Measure the actual compiler output in an isolated control. Replays
  // across the former history boundary must keep both original identities.
  const control = new Database(f.db.serialize());
  let expected: ReturnType<typeof apply>;
  try {
    control.transaction(() => {
      for (let n = 1; n <= 126; n++) putPacket(control, filler(n));
    })();
    expected = apply({ ...f, db: control }, credential, gate);
    let current = expected.session_admission.credential;
    for (const count of [128, 129, 130]) {
      if (count > 128) putPacket(control, filler(count));
      const replay = apply({ ...f, db: control }, current, gate);
      assert.equal(countVNextCoreRecordsV01(control, { record_kind: "task_context_packet" }), count);
      assert.equal(replay.status, "exact_replay");
      assert.equal(replay.packet_status, "exact_replay");
      assert.deepEqual(replay.later_packet, expected.later_packet);
      assert.deepEqual(replay.transition_receipt, expected.transition_receipt);
      current = replay.session_admission.credential;
    }
  } finally { control.close(); }

  // Fill a common prefix and adjust only packet 177 by one byte.
  const outputBytes = packetBytes(expected.later_packet);
  const limit = PROJECT_WORK_HISTORY_READ_BUDGET_V01.packet_bytes;
  let occupied = packetBytes(f.packet);
  const overhead = packetBytes(filler(176));
  const padding = Math.floor((limit - occupied - outputBytes) / 176) - overhead;
  f.db.transaction(() => {
    for (let n = 1; n <= 175; n++) occupied += putPacket(f.db, filler(n, padding));
  })();
  for (const remaining of [outputBytes, outputBytes - 1]) {
    const database_path = path.join(root, `packet-history-${remaining}.db`);
    writeFileSync(database_path, f.db.serialize(), { mode: 0o600 });
    const db = new Database(database_path, { fileMustExist: true });
    const branch = { ...f, db, config: { ...f.config, database_path } };
    try {
      db.pragma("foreign_keys = ON");
      const last = filler(176, limit - remaining - occupied - overhead);
      assert.equal(occupied + putPacket(db, last), limit - remaining);
      if (remaining === outputBytes) {
        const applied = apply(branch, credential, gate);
        assert.equal(applied.status, "applied");
        assert.equal(applied.packet_status, "inserted");
        assert.deepEqual(applied.later_packet, expected.later_packet);
        assert.deepEqual(applied.transition_receipt, expected.transition_receipt);
        const replay = apply(branch, applied.session_admission.credential, gate);
        assert.equal(replay.status, "exact_replay");
        assert.equal(replay.packet_status, "exact_replay");
        assert.deepEqual(replay.later_packet, applied.later_packet);
        assert.deepEqual(replay.transition_receipt, applied.transition_receipt);
        const input = {
          workspace_id: f.config.workspace_id,
          project_id: f.config.project_id,
          prior_packet: f.packet,
          transition_receipt_id: applied.transition_receipt.transition_receipt_id,
          transition_receipt_fingerprint: applied.transition_receipt.integrity.fingerprint,
          expiry_policy: { mode: "explicit" as const, expires_at: applied.later_packet.expires_at },
          clock: f.clock,
        };
        assert.equal(compileTaskContextPacketFromPersistedSemanticStateV01(db, input).status, "exact_replay");
        const full = db.serialize();
        assert.throws(() => compileTaskContextPacketFromPersistedSemanticStateV01(db, {
          ...input, prior_packet: applied.later_packet,
        }), /project_work_history_read_budget_exceeded/);
        assert(full.equals(db.serialize()));

        // Model the old writer in a disposable image: add an earlier, valid
        // generic input to the exact-fit fixture, leaving the real unmodified
        // semantic output as the only packet beyond the byte limit.
        const legacy = new Database(full);
        try {
          const extra = filler(177);
          assert(extra.generated_at < applied.later_packet.generated_at && packetBytes(extra) < outputBytes);
          putPacket(legacy, extra);
          const saved = legacy.serialize();
          const display = () => inspectOperatorContinuityForDisplayV01(legacy, branch);
          const denied = /project_work_history_read_budget_exceeded/;
          assert.throws(() => legacy.transaction(() => readProjectWorkPacketHistoryV01(legacy, branch.config))(), denied);
          assert.throws(() => projectVNextOperatorPilotContinuityV01(legacy, branch), denied);
          assert.throws(() => readCurrentProjectWorkPacketLineageV01(legacy, branch.config), denied);
          assert.throws(() => compileTaskContextPacketFromPersistedSemanticStateV01(legacy, {
            ...input, prior_packet: applied.later_packet,
          }), denied);
          assert.equal(display().latest_compiled_packet?.packet_id, applied.later_packet.packet_id);
          assert.equal(validateRecoveryCanonicalDatabaseV01(legacy).status, "valid");
          assert(saved.equals(legacy.serialize()), "Inspection must preserve every original byte");
          // A second spill cannot be mistaken for a unique semantic output.
          putPacket(legacy, filler(178, outputBytes));
          assert.throws(display, denied);
          cases.push("legacy_semantic_output_recovery_with_genesis_preserves_strict_execution_and_write_budgets");
        } finally { legacy.close(); }
      } else {
        const before = db.serialize();
        assert.throws(() => apply(branch, credential, gate), {
          code: "operator_pilot_packet_history_bound_exceeded", status: 422,
        });
        assert(before.equals(db.serialize()), "Refusal preserves all records, heads, projections, gate and nonce");
        authenticateVNextLocalOperatorSessionV01(db, { config: branch.config, clock: f.clock, credential });
      }
    } finally { db.close(); }
    const reopened = new Database(database_path, { readonly: true, fileMustExist: true });
    try {
      const packets = countVNextCoreRecordsV01(reopened, { ...f.config, record_kind: "task_context_packet" });
      assert.equal(packets, remaining === outputBytes ? 178 : 177);
      assert.equal(validateRecoveryCanonicalDatabaseV01(reopened).status, "valid");
    } finally { reopened.close(); }
  }
  cases.push("semantic_packet_history_exact_fit_replay_and_atomic_overflow_refusal");
}

async function checkReviewSnapshot(f: Fixture, detail: boolean) {
  assert.equal(f.db.pragma("journal_mode = WAL", { simple: true }), "wal");
  const writer = fresh(f);
  const preview = f.preview(writer);
  f.set("2026-07-11T09:03:00.000Z");
  const confirmed = confirm(f, writer, preview);
  f.set("2026-07-11T09:04:00.000Z");
  const viewer = f.exchangeSession();
  const query = detail ? "?" + new URLSearchParams({ proposal_id: f.proposal.proposal_id }) : "";
  const request = () => new Request("http://127.0.0.1/api/vnext/operator/semantic-review" + query, {
    headers: { host: "127.0.0.1", cookie: `${VNEXT_LOCAL_OPERATOR_SESSION_COOKIE_V01}=${viewer.cookie_value}` },
  });
  let reader: Database.Database;
  let commit: (() => void) | undefined;
  const { GET } = createVNextOperatorSemanticReviewHandlersV01({
    environment: f.environment,
    open_database(config) {
      reader = openVNextLocalOperatorDatabaseV01(config);
      reader.pragma("query_only = ON");
      return reader;
    },
    strategic_dependencies: {
      read_model_capability() {
        assert.equal(reader.inTransaction, false);
        return { status: "unavailable", summary: "Synthetic fixture", verification: "trusted_local_status" };
      },
      read_cost_budget() {
        assert.equal(reader.inTransaction, false);
        return null;
      },
    },
    clock: {
      now() {
        // The lineage (detail) or continuity (list) reader samples its clock
        // after the proposal read. Commit through a separate live connection.
        if (reader?.open && reader.inTransaction && commit) {
          const run = commit;
          commit = undefined;
          run();
        }
        return f.clock.now();
      },
    },
  });
  const read = async () => {
    const response = await GET(request());
    const body = await response.json();
    assert.equal(response.status, 200, body.error_code);
    assert.equal(response.headers.has("set-cookie"), false);
    assert.equal(body.semantic_authority_granted, false);
    assert.equal(body.status, detail ? "proposal_detail" : "proposal_list");
    assert.equal(reader.open, false);
    return body;
  };
  const before = await read();
  assert.equal(f.count("state_transition_receipt"), 0);
  let receiptId = "";
  let packetId = "";
  commit = () => {
    const result = apply(f, confirmed.session_admission.credential, confirmed.gate_record);
    assert.equal(result.status, "applied");
    receiptId = result.transition_receipt.transition_receipt_id;
    packetId = result.later_packet.packet_id;
  };
  const during = await read();
  assert.equal(f.count("state_transition_receipt"), 1);
  const after = await read();
  for (const body of [before, after]) {
    const applied = body === after;
    const proposal = detail ? body.proposal : body.proposals[0];
    const continuity = (detail ? proposal : body).project_continuity;
    const summary = proposal.decision_application_summary;
    assert.equal(proposal.proposal_id, f.proposal.proposal_id);
    assert.equal(proposal.transition_status, applied ? "applied" : "not_applied");
    assert.equal(summary.status, applied ? "project_updated" : "ready_to_complete");
    assert.equal(summary.effective_decision.decision_id, f.decision.decision_id);
    assert.equal(summary.effective_decision.matching_transition_receipt_id, applied ? receiptId : null);
    assert.equal(continuity.pending_accepted_decision_count, applied ? 0 : 1);
    assert.equal(continuity.latest_applied_transition?.transition_receipt_id ?? null, applied ? receiptId : null);
    if (detail) {
      assert.equal(proposal.durable_lineage.overall_status, applied ? "packet_compiled" : "not_applied");
      assert.equal(proposal.durable_lineage.chains[0]?.transition.receipt_id ?? null, applied ? receiptId : null);
      assert.equal(proposal.transition_receipts.length, applied ? 1 : 0);
      if (applied) assert.equal(proposal.transition_receipts[0].transition_receipt_id, receiptId);
    } else {
      assert.equal(body.work_initialization.current_packet?.packet_id ?? null, applied ? packetId : null);
    }
  }
  assert.deepEqual(during, before, "the in-flight GET must retain its entire pre-commit snapshot");
  f.revoke(viewer.credential);
  assert.equal((await GET(request())).status, 401);
  assert.equal(validateRecoveryCanonicalDatabaseV01(f.db).status, "valid");
  cases.push(detail ? "semantic_review_detail_wal_snapshot" : "semantic_review_list_wal_snapshot");
}

const record = (
  f: Fixture,
  candidate: Fixture["candidate"],
  decision: "accept" | "reject",
  credential = f.session(),
  clock = f.clock,
) => recordVNextOperatorPilotReviewDecisionV01(f.db, {
  config: f.config,
  credential,
  clock,
  request: {
    proposal_id: f.proposal.proposal_id,
    proposal_fingerprint: f.proposal.integrity.fingerprint,
    candidate_id: candidate.candidate_id,
    candidate_fingerprint: createEpisodeDeltaCandidateFingerprintV01(candidate),
    decision,
    revisit: null,
    rationale_summary: "Synthetic explicit review of one bounded candidate.",
  },
});

function checkInterleavedReceipts(f: Fixture, sparse: boolean) {
  const { db, config, clock } = f;
  applyCanonicalDatabaseMigrations(db);
  const at = (minute: number, second = 0) =>
    f.set(new Date(Date.parse("2026-07-11T09:00:00Z") + minute * 60_000 + second * 1_000).toISOString());
  const accept = (packet: TaskContextPacketV01, proposal: Fixture["proposal"], index: number) => {
    const candidate = proposal.proposed_deltas[index]!;
    const { decision } = record({ ...f, proposal }, candidate, "accept");
    const binding = {
      proposal_id: proposal.proposal_id, proposal_fingerprint: proposal.integrity.fingerprint,
      decision_id: decision.decision_id, decision_fingerprint: decision.integrity.fingerprint,
    };
    const preview = (credential: VNextLocalOperatorSessionCredentialV01) =>
      prepareVNextOperatorPilotSemanticCommitPreviewV01(db, { config, credential, clock, request: binding });
    return { ...f, packet, proposal, candidate, binding, decision, preview };
  };
  const authorize = (subject: Fixture) => {
    const session = subject.session();
    return confirm(subject, session, subject.preview(session));
  };
  const first = authorize(f);
  at(1);
  const earlier = sparse ? accept(f.packet, f.proposal, 1) : null;
  at(2);
  const x = apply(f, first.session_admission.credential, first.gate_record);
  at(3);
  const sibling = earlier ?? accept(f.packet, f.proposal, 1);
  const second = authorize(sibling);
  at(4);
  const before = db.serialize();
  assert.throws(() => apply(sibling, second.session_admission.credential, second.gate_record),
    /operator_pilot_prior_packet_already_advanced/);
  assert(before.equals(db.serialize()), "Failed apply must also roll back nonce and target heads");
  assert.equal(f.count("review_decision"), 2);
  assertPendingAcceptances(f, 1);
  assert.equal(validateRecoveryCanonicalDatabaseV01(db).status, "valid");

  // A new proposal can legitimately extend B. Its acceptance must be new too.
  const packet = x.later_packet;
  const context = { fixture_id: "independent-second", workspace_id: config.workspace_id,
    project_id: config.project_id, run_id: "run:independent-second" };
  const timeline_anchor_at = "2026-07-11T09:04:05.000Z";
  const receipt = buildSemanticReviewLoopRunReceiptFixture(context, packet, { timeline_anchor_at });
  const proposal = buildSemanticReviewLoopProposalFixture(context, packet, receipt, {
    primary_delta_type: "agent_plan_delta", candidate_namespace: "second", timeline_anchor_at,
  });
  admitStructuredRunReceiptV01(db, receipt);
  insertVNextCoreRecordV01(db, {
    record_kind: "episode_delta_proposal", record_id: proposal.proposal_id,
    workspace_id: config.workspace_id, project_id: config.project_id,
    fingerprint: proposal.integrity.fingerprint, payload: proposal,
    created_at: proposal.created_at, idempotency_key: null,
  });
  at(5);
  const next = accept(packet, proposal, 0);
  at(6);
  const gate = authorize(next);
  at(7);
  const y = apply(next, gate.session_admission.credential, gate.gate_record);
  const replay = (subject: Fixture, result: typeof x, authorization: typeof first, source = db) => {
    const copy = new Database(source.serialize());
    try {
      const again = apply({ ...subject, db: copy }, result.session_admission.credential, authorization.gate_record);
      assert.equal(again.status, "exact_replay");
      assert.equal(again.packet_status, "exact_replay");
      assert.deepEqual(again.later_packet, result.later_packet);
      assert.deepEqual(again.transition_receipt, result.transition_receipt);
      assert.deepEqual(copy.prepare("SELECT * FROM vnext_core_records ORDER BY rowid").all(),
        source.prepare("SELECT * FROM vnext_core_records ORDER BY rowid").all());
    } finally { copy.close(); }
  };
  at(7, 1);
  replay(f, x, first);
  replay(next, y, gate);
  // A bounded marker alone is not a queued work item or a transition.
  // Inspecting the two proposals must still find their own real outputs.
  if (sparse) {
    const display = new Database(db.serialize());
    try {
      const child = y.later_packet;
      const marked = buildTaskContextPacketV01({
        ...child, generated_at: "2026-07-11T09:07:01.000Z",
        compatibility: { ...child.compatibility, source_contracts: [
          ...child.compatibility.source_contracts, VNEXT_BOUNDED_AUTOMATION_CONTEXT_COMPILER_VERSION_V01,
        ] },
        authority_notes: child.authority_summary.notes,
      });
      putPacket(display, marked);
      const saved = display.serialize();
      for (const [subject, result] of [[f, x], [next, y]] as const) {
        const detail = readVNextOperatorPilotProposalDurableLineageV01(display, {
          config, proposal: subject.proposal, clock,
        });
        assert.equal(detail.chains[0]!.compiled_packet?.packet_id, result.later_packet.packet_id);
      }
      assert.throws(() => apply({ ...next, db: display }, y.session_admission.credential, gate.gate_record),
        /operator_pilot_compiled_packet_replay_conflict/);
      assert(saved.equals(display.serialize()));
    } finally { display.close(); }
  }
  // Both actions must see the fork above Y, including the direct parent B.
  const fork = new Database(db.serialize());
  try {
    insertLegacySemanticSiblingFixture(fork, x.later_packet);
    const saved = fork.serialize();
    for (const [subject, result, approval] of [[f, x, first], [next, y, gate]] as const) {
      assert.throws(() => apply({ ...subject, db: fork }, result.session_admission.credential, approval.gate_record),
        /operator_pilot_compiled_packet_replay_conflict/);
      assert.throws(() => readVNextOperatorPilotProposalDurableLineageV01(fork, {
        config, proposal: subject.proposal, clock,
      }), /operator_pilot_workbench_lineage_packet_relation_ambiguous/);
      assert(saved.equals(fork.serialize()), "Fork refusal must preserve both branches and the caller's nonce");
    }
  } finally { fork.close(); }

  if (sparse) {
    const extend = (prior_packet: TaskContextPacketV01, result: typeof x) =>
      compileTaskContextPacketFromPersistedSemanticStateV01(db, {
        workspace_id: config.workspace_id, project_id: config.project_id, prior_packet,
        transition_receipt_id: result.transition_receipt.transition_receipt_id,
        transition_receipt_fingerprint: result.transition_receipt.integrity.fingerprint,
        expiry_policy: { mode: "explicit", expires_at: null }, clock,
      }).later_packet;
    const tip = (subject: Fixture) => readVNextOperatorPilotProposalDurableLineageV01(db, {
      config, proposal: subject.proposal, clock,
    }).chains[0]!.compiled_packet?.packet_id;
    at(7, 2);
    const d = extend(y.later_packet, x);
    assert.equal(tip(f), d.packet_id);
    assert.equal(tip(next), y.later_packet.packet_id);
    assert.equal(validateRecoveryCanonicalDatabaseV01(db).status, "valid");
    at(7, 3);
    const e = extend(d, y);
    assert.equal(tip(f), d.packet_id);
    assert.equal(tip(next), e.packet_id);
    assert.equal(readCurrentProjectWorkPacketLineageV01(db, config)?.packet.packet_id, e.packet_id);
    assert.equal(validateRecoveryCanonicalDatabaseV01(db).status, "valid");
    replay(f, x, first);
    replay(next, y, gate);
  } else {
    // X was selected in B. A correction to X changes neither Y's current
    // target nor the historical snapshot in the exact output of Y.
    const third = { ...context, fixture_id: "correct-first", run_id: "run:correct-first" };
    const time = { timeline_anchor_at: "2026-07-11T09:07:05.000Z" };
    const run = buildSemanticReviewLoopRunReceiptFixture(third, y.later_packet, time);
    const draft = buildSemanticReviewLoopProposalFixture(third, y.later_packet, run, {
      primary_delta_type: "agent_plan_delta", ...time,
    });
    const candidate = draft.proposed_deltas[0]!;
    candidate.target_refs = structuredClone(f.candidate.target_refs);
    const correction = buildEpisodeDeltaProposalV01({ ...draft, authority_notes: draft.authority_summary.notes });
    admitStructuredRunReceiptV01(db, run);
    insertVNextCoreRecordV01(db, {
      record_kind: "episode_delta_proposal", record_id: correction.proposal_id,
      workspace_id: config.workspace_id, project_id: config.project_id,
      fingerprint: correction.integrity.fingerprint, payload: correction,
      created_at: correction.created_at, idempotency_key: null,
    });
    at(8);
    const revised = recordVNextOperatorPilotProposalRevisionV01(db, {
      config, credential: f.session(), clock, request: {
        action: "revise", proposal_id: correction.proposal_id, proposal_fingerprint: correction.integrity.fingerprint,
        candidate_id: candidate.candidate_id, candidate_fingerprint: createEpisodeDeltaCandidateFingerprintV01(candidate),
        delta_type: "agent_plan_delta", operation: "revise", title: "Correct only the first plan",
        proposed_state_summary: "Require a second review of the first plan.",
        rationale_summary: "Keep the other plan unchanged.", uncertainties: [], limitations: ["No execution requested."],
      },
    }).proposal;
    at(9);
    const index = revised.proposed_deltas.findIndex(c => c.candidate_id === revised.operation_revision!.revised_candidate.candidate_id);
    assert(index > 0);
    const last = accept(y.later_packet, revised, index);
    at(10);
    const approved = authorize(last);
    at(11);
    const z = apply(last, approved.session_admission.credential, approved.gate_record);
    assert.deepEqual(z.transition_receipt.effects.map(e => e.before_state), x.transition_receipt.effects.map(e => e.after_state));
    assert.equal(validateRecoveryCanonicalDatabaseV01(db).status, "valid");
    at(11, 1);
    const saved = db.serialize();
    assert.throws(() => apply(f, x.session_admission.credential, first.gate_record), /state_replay_conflict/);
    replay(next, y, gate);
    assert.throws(() => compileTaskContextPacketFromPersistedSemanticStateV01(db, {
      workspace_id: config.workspace_id, project_id: config.project_id, prior_packet: packet,
      transition_receipt_id: y.transition_receipt.transition_receipt_id,
      transition_receipt_fingerprint: y.transition_receipt.integrity.fingerprint,
      expiry_policy: { mode: "reuse_prior" }, clock,
    }), /prior_packet_stale_local_semantic_state_selection/);
    assert.equal(readCurrentProjectWorkPacketLineageV01(db, config)?.packet.packet_id, z.later_packet.packet_id);
    assert(saved.equals(db.serialize()));
    // A change of scope does not retroactively add a context source to Y.
    at(11, 2);
    assert.equal(changeScope(f, "exclude_personal_perspective", null).status, "excluded");
    replay(next, y, gate);
    // The same edit committed after Y can also be sampled 1 ms before Y.
    const earlier = new Database(saved);
    try {
      f.set(new Date(Date.parse(y.later_packet.generated_at) - 1).toISOString());
      assert.equal(changeScope({ ...f, db: earlier }, "exclude_personal_perspective", null).scope_revision, 1);
      at(11, 3);
      replay(next, y, gate, earlier);
      assert.equal(validateRecoveryCanonicalDatabaseV01(earlier).status, "valid");
    } finally { earlier.close(); }
  }
  cases.push(sparse ? "interleaved_receipts_and_two_prior_acceptances" : "later_acceptance_and_dense_replay");
}

function checkSessionCases() {
  fixture((f) => {
    const original = structuredClone(f.decision);
    assert.equal(f.preview(f.a).preview_is_write, false);
    f.set("2026-07-11T09:01:00.000Z");
    f.revoke(f.a);
    assert.equal(f.review(null).decision_history[0]?.status, "valid");
    assert.equal(f.review(null).decision_history[0]?.pilot_actionable, false);
    f.set("2026-07-11T09:02:00.000Z");
    let b = f.session();
    const preview = f.preview(b);
    assert.equal(
      f.review(b).decision_application_summary.status,
      "ready_to_complete",
    );
    f.set("2026-07-11T09:03:00.000Z");
    const confirmed = confirmVNextOperatorPilotSemanticCommitV01(f.db, {
      config: f.config,
      credential: b,
      clock: f.clock,
      preview_binding_cookie: preview.preview_binding_cookie,
      request: {
        ...f.binding,
        confirmation_digest: preview.preview.confirmation_digest,
      },
    });
    b = confirmed.session_admission.credential;
    const gate = confirmed.gate_record;
    assert.equal(
      gate.operator_confirmation_basis_refs?.filter(
        (r) => r.ref_type === "local_operator_session_action",
      )[0]?.external_id,
      b.session_id,
    );
    assert.deepEqual(gate.operator_actor_ref, f.decision.actor_ref);
    f.set("2026-07-11T09:04:00.000Z");
    const request = {
      ...f.binding,
      gate_record_id: gate.gate_record_id,
      gate_record_fingerprint: gate.integrity.fingerprint,
      prior_packet_id: f.packet.packet_id,
      prior_packet_fingerprint: f.packet.integrity.fingerprint,
    };
    const applied = applyVNextOperatorPilotReviewedSemanticTransitionV01(f.db, {
      config: f.config,
      credential: b,
      clock: f.clock,
      request,
    });
    assert.equal(applied.status, "applied");
    assertPendingAcceptances(f, 0);
    assert.equal(f.count("review_decision"), 1);
    assert.equal(f.count("state_transition_receipt"), 1);
    assert.deepEqual(
      readVNextCoreRecordV01(f.db, {
        ...f.config,
        record_kind: "review_decision",
        record_id: f.decision.decision_id,
      })!.payload,
      original,
    );
    const state = listVNextSemanticStateEntriesV01(f.db, f.config)[0]!;
    assert(state);
    assert.equal(
      state.bounded_state_summary,
      f.candidate.proposed_state_summary,
    );
    const stateRecord = readVNextCoreRecordV01(f.db, {
      ...f.config,
      record_kind: "semantic_state",
      record_id: state.state_ref.external_id,
    });
    assert(stateRecord);
    const content = (
      stateRecord.payload as {
        state_content: { proposed_state_summary: string };
      }
    ).state_content;
    assert.equal(
      content.proposed_state_summary,
      f.candidate.proposed_state_summary,
    );
    assert.equal(Object.hasOwn(content, "limitations"), false);
    assert.equal(Object.hasOwn(content, "uncertainties"), false);
    const replay = applyVNextOperatorPilotReviewedSemanticTransitionV01(f.db, {
      config: f.config,
      credential: applied.session_admission.credential,
      clock: f.clock,
      request,
    });
    assert.equal(replay.status, "exact_replay");
    assert.equal(f.count("review_decision"), 1);
    assert.equal(f.count("state_transition_receipt"), 1);
    assert.equal(validateRecoveryCanonicalDatabaseV01(f.db).status, "valid");
    const portable = exportActivePortableProjectV01(f.db, {
      preview_fingerprint: previewActivePortableProjectV01(f.db).preview_fingerprint,
      include_personal_perspective: false,
      exported_at: f.clock.now(),
    });
    assert.deepEqual(
      portable.package.operator_provenance_sessions
        .map((session) => session.session_id)
        .sort(),
      [f.a.session_id, b.session_id].sort(),
    );
    assert.deepEqual(
      parseAndValidatePortableProjectV01(portable.bytes),
      portable.package,
    );
    cases.push("fresh_confirmation_gate_recovery_and_portable_reconstruction");
    const lineage = readVNextOperatorPilotProposalDurableLineageV01(f.db, {
      config: f.config,
      proposal: f.proposal,
      clock: f.clock,
    });
    assert(lineage);
    f.set("2026-07-11T09:05:00.000Z");
    f.revoke(b);
    assert.equal(validateRecoveryCanonicalDatabaseV01(f.db).status, "valid");
    assert.equal(
      validateVNextOperatorPilotSemanticGateConfirmationProvenanceV01(f.db, {
        config: f.config,
        proposal: f.proposal,
        decision: f.decision,
        gate,
      }).status,
      "valid",
    );
    cases.push(
      "session_A_decision_revoke_A_fresh_B_preview_confirm_apply_one_decision",
    );
  });

  fixture((f) => {
    // Expiration after the Decision is also historical, without revival of A.
    f.set("2026-07-11T17:01:00.000Z");
    const b = f.session();
    assert.equal(f.review(null).decision_history[0]?.status, "valid");
    assert.equal(f.preview(b).preview_is_write, false);
    cases.push(
      "expired_original_session_valid_historical_decision_fresh_preview",
    );
  });
  for (const field of ["workspace_id", "project_id", "operator_id"] as const)
    fixture((f) => {
      const b = fresh(f);
      const config = { ...f.config, [field]: `foreign:${field}` };
      rejected(
        f,
        `fresh_${field}_mismatch`,
        () =>
          prepareVNextOperatorPilotSemanticCommitPreviewV01(f.db, {
            config,
            credential: b,
            clock: f.clock,
            request: f.binding,
          }),
        /operator_session_scope_mismatch/,
      );
    });
  for (const [name, sql, values, code] of [
    [
      "missing_original_history",
      "DELETE FROM vnext_local_operator_sessions WHERE session_id = ?",
      [],
      "operator_pilot_decision_session_missing",
    ],
    [
      "decision_after_original_expiry",
      "UPDATE vnext_local_operator_sessions SET expires_at = ? WHERE session_id = ?",
      ["2026-07-11T08:59:59.000Z"],
      "operator_pilot_decision_outside_session_lifetime",
    ],
    [
      "decision_after_original_revocation",
      "UPDATE vnext_local_operator_sessions SET revoked_at = ? WHERE session_id = ?",
      ["2026-07-11T08:59:59.000Z"],
      "operator_pilot_decision_after_session_revocation",
    ],
  ] as const)
    fixture((f) => {
      const b = fresh(f);
      sessionFault(f, sql, [...values, f.a.session_id], () =>
        rejected(f, name, () => f.preview(b), new RegExp(code)),
      );
    });
  fixture((f) => {
    fresh(f);
    const decision = structuredClone(f.decision);
    decision.actor_ref.source_ref = `sha256:${"0".repeat(64)}`;
    const result = validateVNextOperatorPilotReviewDecisionProvenanceV01(f.db, {
      config: f.config,
      proposal: f.proposal,
      decision,
      authenticated_session_id: null,
    });
    assert.equal(result.status, "invalid");
    assert(
      result.errors.includes("operator_pilot_decision_actor_binding_invalid"),
    );
    cases.push("original_decision_provenance_tamper");
  });
  fixture((f) => {
    const b = fresh(f),
      preview = f.preview(b),
      c = f.session();
    rejected(
      f,
      "session_C_cannot_use_B_cookie",
      () => confirm(f, c, preview),
      /operator_pilot_preview_binding_(invalid|mismatch)/,
    );
    rejected(
      f,
      "confirmation_digest_changed",
      () =>
        confirm(f, b, {
          ...preview,
          preview: {
            ...preview.preview,
            confirmation_digest: `sha256:${"0".repeat(64)}`,
          },
        }),
      /operator_pilot_preview_binding_mismatch/,
    );
    rejected(
      f,
      "review_window_configuration_changed",
      () =>
        confirmVNextOperatorPilotSemanticCommitV01(f.db, {
          config: f.config,
          credential: b,
          clock: f.clock,
          preview_binding_cookie: preview.preview_binding_cookie,
          request: {
            ...f.binding,
            confirmation_digest: preview.preview.confirmation_digest,
          },
          review_window_config: readVNextOperatorPilotReviewWindowConfigV01({
            AUGNES_VNEXT_OPERATOR_PREVIEW_MAX_AGE_MS: "1800000",
          }),
        }),
      /operator_pilot_preview_binding_mismatch/,
    );
    f.set("2026-07-11T09:18:00.000Z");
    rejected(
      f,
      "expired_preview",
      () => confirm(f, b, preview),
      /semantic_commit_preview_confirmation_window_expired/,
    );
  });
  for (const kind of ["revoked", "expired"] as const)
    fixture((f) => {
      const b = fresh(f),
        preview = f.preview(b);
      if (kind === "revoked") {
        f.set("2026-07-11T09:03:00.000Z");
        f.revoke(b);
      } else f.set("2026-07-11T17:03:00.000Z");
      rejected(
        f,
        `fresh_confirmation_session_${kind}`,
        () => confirm(f, b, preview),
        new RegExp(`operator_session_${kind}`),
      );
      rejected(
        f,
        `fresh_review_session_${kind}`,
        () => f.review(b),
        new RegExp(`operator_session_${kind}`),
      );
    });
  fixture((f) => {
    const b = fresh(f),
      preview = f.preview(b);
    f.set("2026-07-11T09:03:00.000Z");
    const confirmed = confirm(f, b, preview);
    const c = f.session();
    rejected(
      f,
      "apply_wrong_confirmation_session",
      () => apply(f, c, confirmed.gate_record),
      /operator_pilot_gate_session_continuity_mismatch/,
    );
    rejected(
      f,
      "apply_mismatched_gate",
      () =>
        apply(f, confirmed.session_admission.credential, {
          ...confirmed.gate_record,
          integrity: {
            ...confirmed.gate_record.integrity,
            fingerprint: `sha256:${"0".repeat(64)}`,
          },
        }),
      /operator_pilot_gate_fingerprint_mismatch/,
    );
    const unknown = structuredClone(confirmed.gate_record);
    const basis = unknown.operator_confirmation_basis_refs!.find(
      (r) => r.ref_type === "local_operator_session_action",
    )!;
    basis.compatibility_namespace = "unknown.confirmation.v9";
    assert.equal(
      validateVNextOperatorPilotSemanticGateConfirmationProvenanceV01(f.db, {
        config: f.config,
        proposal: f.proposal,
        decision: f.decision,
        gate: unknown,
      }).status,
      "invalid",
    );
    cases.push("unsupported_confirmation_profile_refused");
    const legacy = structuredClone(confirmed.gate_record);
    legacy.operator_confirmation_basis_refs!.find(
      (r) => r.ref_type === "local_operator_session_action",
    )!.compatibility_namespace = "augnes.vnext.local-operator-session.v0.1";
    assert(
      validateVNextOperatorPilotSemanticGateConfirmationProvenanceV01(f.db, {
        config: f.config,
        proposal: f.proposal,
        decision: f.decision,
        gate: legacy,
      }).errors.includes("operator_pilot_gate_session_continuity_mismatch"),
    );
    cases.push("legacy_gate_still_requires_original_decision_session");
  });
  for (const stage of ["before_preview", "before_confirmation"] as const)
    fixture((f) => {
      const b = fresh(f),
        preview = stage === "before_confirmation" ? f.preview(b) : null;
      const c = f.session(),
        competing = f.preview(c);
      f.set("2026-07-11T09:03:00.000Z");
      const confirmed = confirm(f, c, competing);
      f.set("2026-07-11T09:04:00.000Z");
      apply(f, confirmed.session_admission.credential, confirmed.gate_record);
      rejected(
        f,
        `target_changed_${stage}`,
        () => (preview ? confirm(f, b, preview) : f.preview(b)),
        /pilot_add_requires_observed_absent_state/,
      );
      assert.notEqual(
        f.review(b).decision_application_summary.status,
        "ready_to_complete",
      );
    });
  fixture((f) => {
    const revise = (prior: Fixture["decision"], decision: "accept" | "reject") => {
      const at = (ms: number) => new Date(Date.parse(prior.decided_at) + ms).toISOString();
      f.set(at(-1));
      const credential = f.session();
      // Preflight sees a later time. The observation under the write lock wins.
      const clock = { now: () => f.db.inTransaction ? f.clock.now() : at(1) };
      const submit = () => record(f, f.candidate, decision, credential, clock);
      const changes = f.db.prepare("SELECT total_changes()").pluck();
      const before = changes.get();
      for (const delta of [-1, 0]) {
        f.set(at(delta));
        assert.throws(submit, { code: "operator_pilot_decision_time_conflict", status: 409 });
        assert.equal(changes.get(), before, "refusal must not rotate the nonce or write any record");
      }
      f.set(at(1));
      const saved = submit();
      assert.equal(saved.status, "inserted");
      assert.equal(saved.decision.decided_at, at(1));
      const replay = record(f, f.candidate, decision, f.fromCookie(saved.session_cookie.value));
      assert.equal(replay.status, "exact_replay");
      assert.deepEqual(replay.decision, saved.decision);
      return saved.decision;
    };
    const denial = revise(f.decision, "reject");
    assertPendingAcceptances(f, 0);
    rejected(
      f,
      "later_rejection_blocks_fresh_preview",
      () => f.preview(f.session()),
      /operator_pilot_decision_not_current/,
    );
    // A different candidate may be reviewed at the same instant as the rejection.
    assert.equal(record(f, f.proposal.proposed_deltas[1]!, "accept").status, "inserted");
    assertPendingAcceptances(f, 1);
    revise(denial, "accept");
    assertPendingAcceptances(f, 2);
    assert.equal(f.count("review_decision"), 4);
    assert.equal(f.count("state_transition_receipt"), 0);
    cases.push("same_candidate_decision_order_conflict_retry_and_exact_replay");
  });
  for (const withSibling of [false, true]) fixture((f) => {
    const b = fresh(f),
      preview = f.preview(b);
    f.set("2026-07-11T09:03:00.000Z");
    const confirmed = confirm(f, b, preview);
    if (withSibling) {
      f.set("2026-07-11T09:03:30.000Z");
      record(f, f.proposal.proposed_deltas[1]!, "accept");
    }
    assertPendingAcceptances(f, withSibling ? 2 : 1);
    f.set("2026-07-11T09:04:00.000Z");
    // Only an explicitly authored decision supersedes the original acceptance.
    record(f, f.candidate, "reject");
    const review = f.review(null);
    assert.equal(review.decision_application_summary.status, "rejected");
    assert.equal(review.decision_history.length, withSibling ? 3 : 2);
    assert.deepEqual(review.decision_history[0]?.decision, f.decision);
    assertPendingAcceptances(f, withSibling ? 1 : 0);
    const suffix = withSibling ? "_with_pending_sibling" : "";
    rejected(
      f,
      `superseded_decision_cannot_preview${suffix}`,
      () => f.preview(confirmed.session_admission.credential),
      /operator_pilot_decision_not_current/,
    );
    rejected(
      f,
      `superseded_decision_cannot_apply_old_gate${suffix}`,
      () =>
        apply(f, confirmed.session_admission.credential, confirmed.gate_record),
      /operator_pilot_decision_not_current/,
    );
    assert.equal(f.count("state_transition_receipt"), 0);
  });
  fixture((f) => {
    const b = fresh(f);
    for (const field of [
      "proposal_fingerprint",
      "decision_fingerprint",
    ] as const)
      rejected(
        f,
        `fresh_action_changed_${field}`,
        () =>
          prepareVNextOperatorPilotSemanticCommitPreviewV01(f.db, {
            config: f.config,
            credential: b,
            clock: f.clock,
            request: { ...f.binding, [field]: `sha256:${"0".repeat(64)}` },
          }),
        /operator_pilot_(?:proposal_fingerprint_mismatch|decision_missing)/,
      );
    rejected(
      f,
      "fresh_action_cannot_change_candidate_operation",
      () =>
        prepareVNextOperatorPilotSemanticCommitPreviewV01(f.db, {
          config: f.config,
          credential: b,
          clock: f.clock,
          request: {
            ...f.binding,
            candidate_id: "other",
            operation: "replace",
          },
        }),
      /unknown|request|field/,
    );
    assert.equal(f.count("review_decision"), 1);
  });
}

async function main() {
  try {
    const mode = process.argv[2];
    assert(!mode || ["--sessions", "--packet-history", "--receipt-lineage"].includes(mode));
    if (!mode || mode === "--sessions") {
      for (const detail of [false, true]) {
        const f = prepareFixture();
        try { await checkReviewSnapshot(f, detail); }
        finally { closeFixture(f); }
      }
      checkSessionCases();
    }
    if (!mode || mode === "--packet-history") {
      fixture(checkDirectPacketReplay);
      fixture(checkSemanticPacketHistory, "initial");
    }
    if (!mode || mode === "--receipt-lineage") {
      for (const source of ["sparse", "dense"] as const)
        fixture(f => checkInterleavedReceipts(f, source === "sparse"), source);
    }
  } finally {
    guard.restore();
    rmSync(root, { recursive: true, force: true });
    assert.equal(existsSync(root), false);
    assert.equal(guard.attempts.length, 0);
  }
  console.log(JSON.stringify({
    status: "passed",
    cases,
    owned_resources_removed: true,
    provider_calls: 0,
  }));
}

void main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
