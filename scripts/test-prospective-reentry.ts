import { createRecoveryBackup, RECOVERY_DATABASE_PAYLOAD } from "./recovery-backup.mjs";
import { inspectRecoveryDatabaseFile } from "./runtime-database-bootstrap.mjs";
import assert from "node:assert/strict";
import { applyBeforeSpecialSuccessor as applyReviewedChange, assertLegacyAuthoredHistory } from "./semantic-successor-checks";
import { mkdtempSync, mkdirSync, realpathSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { applyCanonicalDatabaseMigrations } from "./canonical-database-migrations.mjs";
import { getOrCreateDefaultWorkspaceIdentityV01, getOrCreateCanonicalProjectForLocalRootV01, normalizeLocalProjectRootRefV01, rebindCanonicalProjectLocalRootV01 } from "../lib/vnext/persistence/project-identity-registry";
import { readCurrentVNextAutomationWorkSnapshotV01, readBoundedAutomationCapabilityGrantV01 } from "../lib/vnext/persistence/bounded-automation-authority";
import { readSharedProjectInspectorV01 } from "../lib/vnext/runtime/shared-project-inspector";
import { inspectVNextOperatorPilotPacketLineageV01 } from "../lib/vnext/runtime/operator-pilot-project-continuity";
import { defineInitialProjectWorkV01 } from "../lib/vnext/runtime/project-work-initialization";
import { revisePreExecutionProjectWorkV01 } from "../lib/vnext/runtime/project-work-revision";
import { createProspectiveReentryHandler } from "../app/api/vnext/operator/prospective-reentry/handlers";
import { createVNextOperatorSemanticReviewHandlersV01 } from "../app/api/vnext/operator/semantic-review/handlers";
import { readProspectiveAuthorization, type ProspectiveAuthorizationRequest, type ProspectiveAuthorization } from "../lib/vnext/persistence/prospective-authorization";
import { buildSelectedWorkSourceEntry, compareSelectedWorkSources, readSelectedWorkSources, selectedWorkSourceInput } from "../lib/intake/selected-work-source-comparison";
import { bindGuideBriefCodexProjectionToPacketV02, buildTaskStartGuideBriefCodexProjectionV02 } from "../lib/vnext/guide-brief/project-guide-brief";
import { PROSPECTIVE_INPUT, readAgendaInput, judgeAgenda, prospectiveGuidance, readProspectiveHandoff, type Agenda, type ConditionalMethod, type Observation } from "../lib/vnext/prospective-agenda";
import { projectProspectiveConditionPreview, readProspectiveReviewEvidence } from "../lib/temporal-interpretation/prospective-conditions";
import { canonicalizeProtocolValueV01 as canonical, createProtocolSha256V01 as hash } from "../lib/vnext/protocol-primitives";
import { ProspectiveReentryHost, prospectiveHostFingerprint } from "../lib/vnext/runtime/prospective-reentry";
import { authorizeProspectiveInspection, prospectiveAuthorizationPreview } from "../lib/vnext/runtime/prospective-authorization";
import { readActiveProjectSelectionV01, selectActiveProjectV01 } from "../lib/vnext/persistence/project-lifecycle-registry";
import { mutateProjectControlV01, readProjectAutomationControlV01 } from "../lib/vnext/persistence/project-control-store";
import { listVNextCoreRecordsV01, readVNextCoreRecordV01 } from "../lib/vnext/persistence/durable-semantic-store";
import { readResultWorkPreparationV01, compareResultWorkSourcesV01, previewResultWorkV01, defineAuthoredSuccessorTaskV01 } from "../lib/vnext/runtime/authored-successor-task";
import { issueVNextLocalOperatorBootstrapV01, consumeVNextLocalOperatorBootstrapV01, readVNextLocalOperatorCredentialFromRequestV01, VNEXT_LOCAL_OPERATOR_SESSION_COOKIE_V01 } from "../lib/vnext/runtime/local-operator-session";
import { validateRecoveryCanonicalDatabaseV01 } from "./recovery-canonical-record-validator";
import type { TaskContextPacketV01 } from "../types/vnext/task-context-packet";
import type { SelectedWorkSourceInput } from "../types/vnext/project-work-revision";

const scope = { workspace_id: "workspace:11111111-1111-4111-8111-111111111111", project_id: "project:22222222-2222-4222-8222-222222222222" };
const T0 = "2026-10-02T00:00:00.000Z";
const at = (ms: number) => new Date(Date.parse(T0) + ms).toISOString();
const note = (value: unknown, provenance: SelectedWorkSourceInput["provenance"] = "user_declaration"): SelectedWorkSourceInput => ({
  source: "Constructed prospective mechanism fixture", text: typeof value === "string" ? value : canonical(value), provenance, label: "New candidate", observed_at: null,
});
const direction = note("Determine whether the selected release prerequisites support preparing a release recommendation.");
const directionRef = buildSelectedWorkSourceEntry(scope, direction).source_ref!;
const contents = ["Compatibility check: ready\n", "Recovery check: ready\n"];
const agenda: Agenda = {
  profile: PROSPECTIVE_INPUT, kind: "agenda", decision: "Prepare a release recommendation only when both prerequisites are present.",
  direction_ref: directionRef, interpretation: "The selected direction calls for complementary compatibility and recovery observations.", support_refs: [directionRef],
  premise_until: at(60_000), event_window: { earliest: at(9_000), latest: at(20_000) }, deadline: at(12_000),
  preparation_ms: { min: 100, max: 2_000 }, not_before: null, recheck_at: at(15_000), event_key: "release_event",
  inspections: [{ key: "compatible", path: "compatibility.txt", digest: hash(contents[0]!), contains: "ready" },
    { key: "recoverable", path: "recovery.txt", digest: hash(contents[1]!), contains: "ready" }],
  costs: { preparation: "Two bounded file reads", waiting: null, execution: "No commands or model calls", opportunity: null }, exploratory: false,
};
const method: ConditionalMethod = { profile: PROSPECTIVE_INPUT, kind: "method", id: "recommend", action: "Prepare the release recommendation for user review.",
  context: {}, premises: { compatible: true, recoverable: true }, support_refs: [directionRef], conflict_refs: [] };
const fallback: ConditionalMethod = { ...method, id: "document_failure", action: "Document the compatibility failure for review.", premises: { compatible: false } };
const notes = (a = agenda, m = method) => [direction, note(a, "derived_interpretation"), note(m, "derived_interpretation")];
const entries = (a = agenda, m = method) => notes(a, m).map(n => buildSelectedWorkSourceEntry(scope, n));
const observation = (key: string, value: boolean, ms = 11_000): Observation => ({ key, value, availability: value ? "observed" : "checked_absent", source_ref: hash(key), observed_at: at(ms), reason: "constructed_observation" });

function pure() {
  assert.equal(prospectiveGuidance({} as TaskContextPacketV01, T0), null);
  assert.equal(prospectiveGuidance({ ...scope, selected_context: [buildSelectedWorkSourceEntry(scope, direction)] } as TaskContextPacketV01, T0), null);
  assert.match(prospectiveGuidance({ ...scope, selected_context: entries({ ...agenda, preparation_ms: { min: 2, max: 1 } }) } as TaskContextPacketV01, T0)!, /could not be interpreted/);
  const input = readAgendaInput(entries(), at(1_000))!;
  assert.equal(judgeAgenda(input, at(9_999)).action, "defer");
  assert.equal(judgeAgenda(input, at(10_000)).action, "prepare");
  assert.equal(judgeAgenda(input, at(10_000)).event_occurred, null);
  const later = readAgendaInput(entries({ ...agenda, deadline: at(30_000) }), at(1_000))!;
  assert.equal(judgeAgenda(later, at(10_000)).action, "defer");
  assert.equal(judgeAgenda(later, at(10_000)).prepare_at, at(28_000));
  assert.equal(judgeAgenda(readAgendaInput(entries({ ...agenda, preparation_ms: null }), T0)!, at(10_000)).action, "defer");
  const one = [observation("compatible", true)];
  assert.equal(judgeAgenda(input, at(11_000), one).action, "defer", "One half of a complementary bundle cannot settle the decision");
  const pair = [...one, observation("recoverable", true)];
  assert.equal(judgeAgenda(input, at(11_000), pair).action, "retain");
  for (const cutoff of [10_500, 10_999]) {
    assert.deepEqual(judgeAgenda(input, at(cutoff), pair), judgeAgenda(input, at(cutoff)), "Future results cannot change any current judgment field or evidence reference");
    assert.equal(judgeAgenda(input, at(cutoff)).action, "prepare");
  }
  for (const cutoff of [11_000, 11_001]) {
    const available = judgeAgenda(input, at(cutoff), pair);
    assert.equal(available.action, "retain");
    assert.deepEqual(available.observations, pair);
    for (const row of pair) assert(available.source_refs.includes(row.source_ref));
  }
  const completionNote = buildSelectedWorkSourceEntry(scope, { ...note({ profile: PROSPECTIVE_INPUT, kind: "inspection_result", agenda_ref: input.source_ref,
    receipt_id: "constructed-earlier-completion", receipt_fingerprint: hash("earlier-completion"), observations: [] }, "user_declaration"), observed_at: at(10_000) });
  const completed = readAgendaInput([...entries(), completionNote], at(10_500))!;
  assert.equal(judgeAgenda(completed, at(10_500)).action, "defer", "An independently available completion report can still suppress repeated preparation");
  assert.deepEqual(judgeAgenda(completed, at(10_500), pair), judgeAgenda(completed, at(10_500)));
  assert.equal(judgeAgenda(input, at(11_000), [one[0]!, observation("recoverable", false)]).action, "withdraw");
  const unavailable: Observation = { ...observation("recoverable", false), availability: "channel_unavailable", value: null };
  assert.equal(judgeAgenda(input, at(11_000), [one[0]!, unavailable]).action, "defer");
  assert.match(judgeAgenda(input, at(11_000), [one[0]!, unavailable]).next_action, /channel unavailable/);
  const absent = observation("compatible", false);
  const mixed = [absent, unavailable];
  const alternate = { ...method, id: "alternate", premises: { recoverable: true } };
  const undecided = judgeAgenda({ ...input, methods: [method, alternate] }, at(11_000), mixed);
  assert.deepEqual([undecided.action, ...undecided.methods.map(m => m.status)], ["defer", "withdrawn", "missing"]);
  const alternatives = { ...input, methods: [method, fallback] };
  for (const methods of [alternatives.methods, [fallback, method]]) {
    const selected = judgeAgenda({ ...alternatives, methods }, at(11_000), mixed);
    assert.deepEqual([selected.action, selected.next_action, selected.next_recheck_at], ["retain", fallback.action, null]);
  }
  const shared = { ...fallback, premises: { compatible: false, recoverable: true } };
  assert.equal(judgeAgenda({ ...input, methods: [method, shared] }, at(11_000), mixed).action, "defer");
  assert.equal(judgeAgenda({ ...alternatives, agenda: { ...agenda, exploratory: true } }, at(11_000), mixed).action, "defer");
  assert.equal(judgeAgenda(alternatives, at(11_000), [...mixed, one[0]!]).action, "defer", "The fallback cannot use a disputed failure");
  const pending = judgeAgenda(alternatives, at(11_000), [absent]);
  assert.equal(pending.action, "defer", "A pending second check has no reported outcome");
  assert.deepEqual(judgeAgenda(alternatives, at(11_000), [absent, { ...unavailable, observed_at: at(11_001) }]), pending);
  assert.equal(judgeAgenda({ ...input, methods: [method, { ...alternate, premises: { compatible: true } }] }, at(11_000), mixed).action, "withdraw");
  assert.equal(judgeAgenda({ ...input, agenda: { ...agenda, exploratory: true } }, at(11_000), mixed).action, "defer");
  assert.deepEqual(judgeAgenda(input, at(11_000), [{ ...absent, observed_at: at(11_001) }, unavailable]),
    judgeAgenda(input, at(11_000), [unavailable]));
  const disputed = judgeAgenda({ ...input, methods: [{ ...method, conflict_refs: [directionRef] }] }, at(11_000), mixed);
  assert.deepEqual([disputed.action, disputed.methods[0]!.status], ["defer", "conflicting"]);
  const contradictions = [{ ...one[0]!, source_ref: hash("independent compatibility check") }, absent, observation("recoverable", false)];
  for (const premises of [method.premises, { recoverable: true, compatible: true }]) {
    const verdict = judgeAgenda({ ...input, methods: [{ ...method, premises }] }, at(11_000), contradictions);
    assert.deepEqual([verdict.action, verdict.methods[0]!.status], ["defer", "conflicting"]);
  }
  assert.equal(judgeAgenda(input, at(60_001), pair).action, "withdraw");
  assert.equal(judgeAgenda(input, at(20_000), pair).deadline_missed, true);
  assert.equal(judgeAgenda(input, at(20_000)).action, "defer", "A missed deadline never launches catch-up preparation");
  assert.equal(judgeAgenda(input, at(20_000)).next_recheck_at, null);
  assert.equal(input.agenda.deadline, at(12_000));
  const conditional = { ...input, methods: [{ ...method, context: { cue: true }, premises: { compatible: true } },
    { ...method, id: "alternate", context: { cue: false }, premises: { compatible: true }, action: "Use the alternate supported method." }] };
  const choose = (cue: boolean) => judgeAgenda(conditional, at(11_000), [...pair, observation("cue", cue)]);
  assert.deepEqual([choose(true).methods[0]!.status, choose(false).methods[0]!.status, choose(true).methods[0]!.status], ["supported", "other_context", "supported"]);
  const conflict = { ...conditional, methods: [{ ...conditional.methods[0]!, conflict_refs: [hash("prior contradictory result")] }, conditional.methods[1]!] };
  assert.equal(judgeAgenda(conflict, at(11_000), [...pair, observation("cue", false)]).methods[0]!.status, "conflicting");
  assert.equal(judgeAgenda(conditional, at(11_000), [observation("compatible", false), observation("recoverable", true), observation("cue", false)]).methods[0]!.status, "withdrawn");
  assert.equal(conditional.methods[0]!.context.cue, true, "Context changes never rewrite stored methods");
  const history = { ...conditional, observations: [...pair.map(o => ({ ...o, observed_at: at(9_000) })),
    observation("cue", true, 10_000), observation("cue", false, 11_000), observation("cue", true, 12_000)] };
  assert.deepEqual([10_000, 11_000, 12_000].map(ms => judgeAgenda(history, at(ms)).methods[0]!.status),
    ["supported", "other_context", "supported"], "Retained, dated cue history supports A to B to A without forgetting");
  assert.equal(judgeAgenda({ ...history, observations: [...history.observations, observation("cue", false, 12_000)] }, at(12_000)).methods[0]!.status, "conflicting");
  assert.equal(judgeAgenda({ ...history, observations: [...history.observations, observation("compatible", false, 11_000)] }, at(12_000)).methods[0]!.status, "conflicting", "A later cue cannot hide contradictory result evidence");

  // The same key can be an essential premise on one method and a context
  // cue on another. Keep both sides of a dispute, only the latest context
  // cue, and no observation that was still in the future at this cutoff.
  const cue = (value: boolean, ms: number) => buildSelectedWorkSourceEntry(scope, {
    ...note({ profile: PROSPECTIVE_INPUT, kind: "observation", key: "cue", availability: "observed", value }),
    observed_at: at(ms),
  });
  const first = cue(true, 8_000), second = cue(false, 9_000), future = cue(true, 10_000);
  const selected = [...entries(agenda, { ...method, premises: { cue: true } }),
    buildSelectedWorkSourceEntry(scope, note({ ...fallback, premises: {}, context: { cue: false } })), first, second, future];
  const handoff = readProspectiveHandoff({ ...scope, selected_context: selected } as TaskContextPacketV01, at(9_500))!.decision_criteria!;
  const premise = handoff.methods.find(row => row.id === method.id)!;
  const context = handoff.methods.find(row => row.id === fallback.id)!;
  assert.deepEqual([premise.status, premise.conditions[0]!.availability, premise.conditions[0]!.value, premise.conditions[0]!.observation_refs],
    ["conflicting", "conflicting", null, [first.source_ref, second.source_ref]]);
  assert.deepEqual([context.status, context.conditions[0]!.kind, context.conditions[0]!.availability, context.conditions[0]!.value, context.conditions[0]!.observation_refs],
    ["supported", "context", "observed", false, [second.source_ref]]);
  assert.equal(handoff.action, "defer");
  assert(!canonical(handoff).includes(future.source_ref!));

  const unavailableRef = hash("unavailable-support");
  const firstMethod = { ...method, premises: { cue: true }, support_refs: [first.source_ref!, future.source_ref!, unavailableRef] };
  const packet = { ...scope, generated_at: at(9_500), expires_at: at(10_000), integrity: { fingerprint: hash("packet") },
    selected_context: [...entries(agenda, firstMethod), buildSelectedWorkSourceEntry(scope, note({ ...fallback, premises: {} })),
      first, second, future] } as TaskContextPacketV01;
  const snapshot = projectProspectiveConditionPreview(packet, at(9_999))!;
  const reached = projectProspectiveConditionPreview(packet, at(10_000))!;
  assert.deepEqual(snapshot.clocks.conditions[0], { ref: hash("packet"), field: "valid_until", direction: "remaining",
    op: "gt", threshold_s: 0, seconds: 0.001, status: "met" });
  assert.equal(reached.clocks.conditions[0]!.status, "not_met");
  assert.equal(reached.clocks.information_cutoff, at(9_500));
  assert.deepEqual(snapshot.methods, reached.methods);
  const affected = reached.methods.find(row => row.id === firstMethod.id)!;
  assert.deepEqual(affected.support_refs, [first.source_ref]);
  assert(affected.missing_support);
  assert.deepEqual(affected.conditions[0]!.observation_refs, [first.source_ref, second.source_ref]);
  assert.deepEqual(reached.methods.find(row => row.id === fallback.id)!.conditions, []);
  for (const omitted of [future.source_ref!, unavailableRef, firstMethod.action, "next_action", "supported"]) {
    assert(!canonical(reached).includes(omitted), omitted);
  }
  assert.equal(projectProspectiveConditionPreview(packet, at(9_499)), null);
  assert.throws(() => projectProspectiveConditionPreview({ ...packet, project_id: "foreign-project" }, at(10_000)));
  const result = { profile: PROSPECTIVE_INPUT, kind: "inspection_result", agenda_ref: reached.agenda_ref,
    receipt_id: "selected-report", receipt_fingerprint: hash("selected-report"),
    observations: [observation("cue", true, 6_000)] };
  const laterReport = buildSelectedWorkSourceEntry(scope, { ...note(result), observed_at: at(14_000) });
  const reportPacket = { ...packet, selected_context: [...packet.selected_context, laterReport] };
  const localDirection = { status: "unconfigured", direction_ref: null, effective_ref: null } as const;
  const earlyReview = readProspectiveReviewEvidence(reportPacket, at(11_000), localDirection);
  const lateReview = readProspectiveReviewEvidence(reportPacket, at(15_000), localDirection);
  assert(!("decision_criteria" in earlyReview) && "decision_criteria" in lateReview);
  assert("temporal_condition_preview" in earlyReview && "temporal_condition_preview" in lateReview);
  assert.deepEqual(earlyReview.temporal_condition_preview.methods, lateReview.temporal_condition_preview.methods);
  assert(!canonical(lateReview.temporal_condition_preview).includes(laterReport.source_ref!));
  assert.deepEqual(readProspectiveReviewEvidence(reportPacket, at(15_000), { ...localDirection, status: "historical" }), {});
  const unrelatedReport = buildSelectedWorkSourceEntry(scope, { ...note({ ...result, agenda_ref: hash("unrelated-agenda") }), observed_at: at(8_000) });
  const mismatch = projectProspectiveConditionPreview({ ...packet, selected_context: [...packet.selected_context, unrelatedReport] }, at(10_000));
  assert(!canonical(mismatch).includes(unrelatedReport.source_ref!));
  const directlyCited = buildSelectedWorkSourceEntry(scope, { ...note({
    ...result, observations: [observation("another_cue", true, 6_000)],
  }), observed_at: at(8_000) });
  const conflictingReport = buildSelectedWorkSourceEntry(scope, { ...note({
    ...result, observations: [observation("another_cue", false, 6_500)],
  }), observed_at: at(8_500) });
  const methodWithReports = { ...firstMethod, support_refs: [unrelatedReport.source_ref!, directlyCited.source_ref!],
    conflict_refs: [unrelatedReport.source_ref!, conflictingReport.source_ref!] };
  const reportsPacket = { ...packet, selected_context: [...entries(agenda, methodWithReports), directlyCited, conflictingReport, unrelatedReport] };
  const reports = projectProspectiveConditionPreview(reportsPacket, at(10_000))!;
  assert.deepEqual(reports.methods[0]!.support_refs, [directlyCited.source_ref]);
  assert.deepEqual(reports.methods[0]!.conflict_refs, [conflictingReport.source_ref]);
  assert(reports.methods[0]!.missing_support && reports.methods[0]!.missing_conflict_source);
  assert(!canonical(reports).includes(unrelatedReport.source_ref!));
  assert.deepEqual(reports.methods[0]!.conditions[0]!.observation_refs, []);
  assert.equal(reports.clocks.conditions.find(fact => fact.ref === directlyCited.source_ref && fact.field === "observed_at")?.seconds, 2);
  assert.equal(reports.clocks.conditions.find(fact => fact.ref === conflictingReport.source_ref && fact.field === "observed_at")?.seconds, 1.5);
  assert(readAgendaInput(reportsPacket.selected_context, packet.generated_at)!.source_refs.includes(unrelatedReport.source_ref!));
  const dualRole = buildSelectedWorkSourceEntry(scope, note({ ...firstMethod, support_refs: [] }));
  const full = { ...packet, selected_context: [
    dualRole, buildSelectedWorkSourceEntry(scope, note({ ...agenda, direction_ref: dualRole.source_ref, support_refs: [] })),
    ...Array.from({ length: 6 }, (_, i) => cue(true, i + 1)),
  ] };
  assert.equal(projectProspectiveConditionPreview(full, at(10_000))!.clocks.conditions.length, 9);
}

async function testHost(hostCase: "disqualified" | "semantic" | "standard") {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), "augnes-prospective-")));
  let host: ProspectiveReentryHost | null = null;
  let db: Database.Database | null = null;
  try {
    const projectRoot = path.join(root, "operator-project-root");
    mkdirSync(projectRoot);
    const config = { ...scope, enabled: true as const, operator_id: "operator:prospective", database_path: path.join(root, "prospective.db") };
    db = new Database(config.database_path); db.pragma("foreign_keys=ON");
    applyCanonicalDatabaseMigrations(db);
    getOrCreateDefaultWorkspaceIdentityV01(db, { create_uuid: () => scope.workspace_id.slice(10), now: () => T0 });
    getOrCreateCanonicalProjectForLocalRootV01(db, { workspace_id: scope.workspace_id, local_root: normalizeLocalProjectRootRefV01(projectRoot, { base_path: root }) },
      { create_uuid: () => scope.project_id.slice(8), now: () => T0 });
    selectActiveProjectV01(db, { ...scope, expected_project_id: null, expected_revision: null, now: at(1) });
    const active = readActiveProjectSelectionV01(db, scope.workspace_id)!;
    let current = at(2);
    const now = () => current;
    const issue = issueVNextLocalOperatorBootstrapV01(db, { config, clock: { now } });
    const session = consumeVNextLocalOperatorBootstrapV01(db, { config, bootstrap_token: issue.bootstrap_token, clock: { now } });
    let cookie = `${VNEXT_LOCAL_OPERATOR_SESSION_COOKIE_V01}=${session.cookie_value}`;
    const credentialFromCookie = () => readVNextLocalOperatorCredentialFromRequestV01(new Request("http://127.0.0.1", { headers: { cookie } }));
    let credential = credentialFromCookie();
    const initial = defineInitialProjectWorkV01(db, { config, credential, clock: { now }, request: { action: "define_initial_project_work", ...scope,
      expected_active_project_id: scope.project_id, expected_active_selection_revision: active.selection_revision, expected_initialization_state: "not_defined",
      goal: "Prepare a source-grounded release recommendation", success_criteria: ["Inspect both selected prerequisites"], non_goals: ["Do not publish or deploy"] } });
    assert.equal(initial.packet.capability_grant, null);
    cookie = `${VNEXT_LOCAL_OPERATOR_SESSION_COOKIE_V01}=${initial.session_admission.cookie_value}`;
    const selectedAgenda = hostCase !== "standard"
      ? { ...agenda, inspections: [{ ...agenda.inspections[0]!, contains: "approved" }, agenda.inspections[1]!] }
      : agenda;
    const selectedNotes = entries(selectedAgenda);
    const comparison = compareSelectedWorkSources(initial.packet, selectedNotes);
    current = at(3);
    const revised = revisePreExecutionProjectWorkV01(db, { config, credential: credentialFromCookie(), clock: { now }, request: {
      action: "revise_pre_execution_project_work", ...scope, expected_active_project_id: scope.project_id, expected_active_selection_revision: active.selection_revision,
      expected_current_packet_id: initial.packet.packet_id, expected_current_packet_fingerprint: initial.packet.integrity.fingerprint,
      expected_current_lineage_kind: "initial_user_defined", ...initial.definition, selected_source_context: comparison.entries, expected_source_comparison: comparison.fingerprint } });
    const packet = revised.packet;
    assert.equal(packet.capability_grant, null);
    const packetBefore = canonical(packet);
    current = at(4);
    cookie = `${VNEXT_LOCAL_OPERATOR_SESSION_COOKIE_V01}=${revised.session_admission.cookie_value}`;
    credential = credentialFromCookie();
    const input = readAgendaInput(readSelectedWorkSources(packet), current)!;
    const start = (value: TaskContextPacketV01) => buildTaskStartGuideBriefCodexProjectionV02({ packet: value, project_name: null, evaluated_at: current });
    assert(!("decision_criteria" in start(initial.packet)));
    const pending = start(packet).decision_criteria!;
    assert.equal(pending.direction_owner, null);
    assert.equal(pending.agenda_ref, input.source_ref);
    assert.equal(pending.direction_ref, directionRef);
    assert.deepEqual(pending.agenda_support_refs, [directionRef]);
    assert.deepEqual(pending.methods[0]!.conditions.map(row => [row.kind, row.key, row.expected, row.availability, row.observation_refs]),
      [["premise", "compatible", true, "not_yet_observed", []], ["premise", "recoverable", true, "not_yet_observed", []]]);
    assert(!("decision_criteria" in bindGuideBriefCodexProjectionToPacketV02(start(packet), initial.packet)));
    // A separately prepared scoped start retains its exact existing guide
    // fingerprint across clock ticks, but still rechecks a changed judgment.
    const sealed = (time: string) => buildTaskStartGuideBriefCodexProjectionV02({ packet, project_name: null, evaluated_at: time, presealed_scope: true });
    assert(!("decision_criteria" in sealed(packet.generated_at)));
    assert.equal(hash(canonical(sealed(packet.generated_at))), hash(canonical(sealed(current))));
    assert.notEqual(sealed(at(60_001)).suggested_next_action, sealed(current).suggested_next_action);
    const change = hostCase === "semantic"
      ? applyReviewedChange(db, config, credential, now,
          ms => { current = new Date(Date.parse(current) + ms).toISOString(); })
      : null;
    if (change) {
      cookie = VNEXT_LOCAL_OPERATOR_SESSION_COOKIE_V01 + "=" + change.session_admission.cookie_value;
      credential = credentialFromCookie();
    }
    const control = readProjectAutomationControlV01(db, scope);
    mutateProjectControlV01(db, { ...scope, action: "enable_automation", expected_active_project_id: scope.project_id,
      expected_active_selection_revision: active.selection_revision, expected_control_revision: control?.revision ?? null }, { now });
    writeFileSync(path.join(projectRoot, "compatibility.txt"), contents[0]!);
    writeFileSync(path.join(projectRoot, "recovery.txt"), contents[1]!);

    function previewResultReview(receiptId: string, sources = selectedNotes) {
      assert(db);
      const prepared = readResultWorkPreparationV01(db, { config, receipt_id: receiptId, clock: { now } });
      assert(prepared.result_source);
      const selected = [...sources, prepared.result_source];
      const resultComparison = compareResultWorkSourcesV01(db, { config, binding: prepared.binding, notes: selected.map(selectedWorkSourceInput), clock: { now } });
      return previewResultWorkV01(db, { config, session_id: credentialFromCookie().session_id, binding: prepared.binding, clock: { now },
        definition: { goal: "Review the source-bound release recommendation", success_criteria: ["Keep judgment separate from release authority"], non_goals: ["Do not publish or deploy"] },
        selected_sources: { selected_source_context: resultComparison.entries, expected_source_comparison: resultComparison.fingerprint, omitted_sources: [] },
        include_compiled_packet: true });
    }
    const environment = { NODE_ENV: "test" as const, AUGNES_VNEXT_OPERATOR_PILOT_ENABLED: "1",
      AUGNES_VNEXT_OPERATOR_WORKSPACE_ID: scope.workspace_id, AUGNES_VNEXT_OPERATOR_PROJECT_ID: scope.project_id,
      AUGNES_VNEXT_OPERATOR_ID: config.operator_id, AUGNES_DB_PATH: config.database_path };
    if (hostCase !== "standard") {
      const preparation = { host_fingerprint: prospectiveHostFingerprint(), agenda_ref: input.source_ref };
      const request = prospectiveAuthorizationPreview(db, { config, ...preparation, at: current });
      const authorized = authorizeProspectiveInspection(db, { config, credential, clock: { now }, ...preparation, request });
      cookie = `${VNEXT_LOCAL_OPERATOR_SESSION_COOKIE_V01}=${authorized.session_admission.cookie_value}`;
      host = new ProspectiveReentryHost({ config, agenda_ref: input.source_ref, now });
      const armed = host.cycle.queueCurrentTask({ config, credential: credentialFromCookie(), clock: { now },
        preparation: { ...preparation, authorization_ref: { grant_id: authorized.grant.grant_id, grant_fingerprint: authorized.grant.grant_fingerprint } } });
      cookie = `${VNEXT_LOCAL_OPERATOR_SESSION_COOKIE_V01}=${armed.session_admission.cookie_value}`;
      rmSync(path.join(projectRoot, "recovery.txt"));
      current = at(10_100);
      const { state } = await host.runFor(3_000, new AbortController().signal);
      assert(state?.receipt_id);
      const { judgment, reason } = state.history.at(-1)!;
      assert.equal(reason, "source_bound_result_reentry");
      assert.deepEqual(judgment.observations.map(o => [o.key, o.availability, o.value, o.source_ref]), [
        ["compatible", "checked_absent", false, agenda.inspections[0]!.digest],
        ["recoverable", "channel_unavailable", null, agenda.inspections[1]!.digest],
      ]);
      assert.equal(judgment.methods[0]!.status, "withdrawn");
      assert.equal(judgment.authority, "recommendation_only");
      const activeAgendas = db.prepare("SELECT agenda_ref FROM vnext_prospective_reentry WHERE phase IN ('armed','claimed','settled')").all().length;
      const outcome = { action: judgment.action, phase: state.phase, next_wake_at: state.next_wake_at, active_agendas: activeAgendas };
      assert.deepEqual(outcome, { action: "withdraw", phase: "stopped", next_wake_at: null, active_agendas: 0 });
      assert.deepEqual(await host.wake(), { status: "stopped", state });
      change?.check("bounded_preparation", credentialFromCookie());
      // Change only what the alternative requires. Both follow-up packets cite the same inspection receipt.
      const executionRecords = () => listVNextCoreRecordsV01(db!, { ...scope, record_kinds: ["capability_grant", "run_receipt"], limit: 128 });
      const beforeReview = executionRecords();
      current = at(11_000);
      const withFallback = (alternative: ConditionalMethod) => [...selectedNotes, buildSelectedWorkSourceEntry(scope, note(alternative, "derived_interpretation"))];
      const shared = previewResultReview(state.receipt_id, withFallback({ ...fallback, premises: { ...fallback.premises, recoverable: true } }));
      assert(shared.compiled_packet && shared.writes === 0);
      const sharedReview = judgeAgenda(readAgendaInput(readSelectedWorkSources(shared.compiled_packet), current)!, current);
      const sharedGuide = buildTaskStartGuideBriefCodexProjectionV02({ packet: shared.compiled_packet, project_name: null, evaluated_at: current });
      assert.deepEqual([sharedReview.action, sharedReview.next_recheck_at], ["defer", null]);
      assert.match(sharedGuide.suggested_next_action!, /channel unavailable/);
      const independent = previewResultReview(state.receipt_id, withFallback(fallback));
      const { packet: successor, session_admission } = await defineAuthoredSuccessorTaskV01(db, { config, credential: credentialFromCookie(), request: independent.request, clock: { now } });
      assert.equal(successor.capability_grant, null);
      const review = judgeAgenda(readAgendaInput(readSelectedWorkSources(successor), current)!, current);
      const guide = buildTaskStartGuideBriefCodexProjectionV02({ packet: successor, project_name: null, evaluated_at: current });
      assert.deepEqual(Object.fromEntries(review.methods.map(m => [m.id, m.status])), { [method.id]: "withdrawn", [fallback.id]: "supported" });
      assert.deepEqual(review.observations, sharedReview.observations);
      assert.deepEqual(review.observations.map(o => [o.key, o.availability]), judgment.observations.map(o => [o.key, o.availability]));
      assert.deepEqual({ action: review.action, next: review.next_action, guide: guide.suggested_next_action?.startsWith(fallback.action), wake: review.next_recheck_at },
        { action: "retain", next: fallback.action, guide: true, wake: null });
      assert.equal(review.authority, "recommendation_only");
      assert.deepEqual(guide.required_checks, successor.constraints.required_checks);
      assert.equal(guide.can_execute_codex, false);
      const criteria = guide.decision_criteria!;
      assert.deepEqual([criteria.action, criteria.next_action, criteria.information_cutoff], [review.action, fallback.action, current]);
      assert.deepEqual(criteria.methods.map(({ id, status, action }) => ({ id, status, action })), review.methods);
      const main = criteria.methods.find(row => row.id === method.id)!, alternative = criteria.methods.find(row => row.id === fallback.id)!;
      assert.deepEqual(main.conditions.map(row => [row.inspection, row.availability, row.value]), [
        [{ path: "compatibility.txt", contains: "approved" }, "checked_absent", false],
        [{ path: "recovery.txt", contains: "ready" }, "channel_unavailable", null],
      ]);
      assert.deepEqual(alternative.conditions.map(row => [row.key, row.expected, row.availability]), [["compatible", false, "checked_absent"]]);
      const original = (ref: string) => JSON.parse(successor.selected_context.find(entry => entry.source_ref === ref)!.bounded_summary!);
      assert.deepEqual(original(main.source_ref), method);
      assert.deepEqual(original(alternative.source_ref), fallback);
      for (const condition of main.conditions) {
        assert.equal(condition.observation_refs.length, 1);
        assert(original(condition.observation_refs[0]!).observations.some((row: Observation) =>
          row.key === condition.key && row.availability === condition.availability));
      }
      const reviewRoute = createVNextOperatorSemanticReviewHandlersV01({ environment, clock: { now } });
      const reviewResponse = await reviewRoute.GET(new Request("http://127.0.0.1/api/vnext/operator/semantic-review", {
        headers: { host: "127.0.0.1", cookie: `${VNEXT_LOCAL_OPERATOR_SESSION_COOKIE_V01}=${session_admission.cookie_value}` },
      }));
      const body = await reviewResponse.json();
      assert.equal(reviewResponse.status, 200, canonical(body));
      assert.deepEqual(body.work_initialization.decision_criteria, criteria);
      const clocks = body.work_initialization.temporal_condition_preview;
      assert.equal(clocks.provenance, "selected_packet_excerpts");
      assert.equal(clocks.packet_ref, successor.integrity.fingerprint);
      assert.equal(clocks.clocks.information_cutoff, successor.generated_at);
      assert.equal(clocks.agenda_ref, criteria.agenda_ref);
      assert.deepEqual(clocks.methods.map((row: { source_ref: string }) => row.source_ref), criteria.methods.map(row => row.source_ref));
      assert(!canonical(clocks).includes(criteria.next_action));
      assert.equal(body.work_initialization.current_packet.packet_fingerprint, guide.packet_binding!.packet_fingerprint);
      assert.deepEqual(executionRecords(), beforeReview);
      assert.deepEqual(host.read(), state);
      console.log(JSON.stringify({ disqualified_agenda: outcome, observations: judgment.observations.map(o => o.availability),
        shared_fallback: sharedReview.action, selected_fallback: review.action, guide: guide.suggested_next_action, added_grants_or_receipts: 0 }));
      return;
    }
    const route = createProspectiveReentryHandler({ clock: { now }, environment });
    const endpoint = "http://127.0.0.1/api/vnext/operator/prospective-reentry";
    const post = (body: unknown, extra: Record<string, string> = {}) => route(new Request(endpoint, { method: "POST",
      headers: { host: "127.0.0.1", origin: "http://127.0.0.1", "content-type": "application/json", cookie, ...extra }, body: JSON.stringify(body) }));
    const refusedArm = await post({ action: "arm", agenda_ref: input.source_ref });
    assert.equal(refusedArm.status, 409);
    assert.equal((await refusedArm.json()).error, "bounded_automation_source_grant_required");
    const previewResponse = await route(new Request(`${endpoint}?agenda_ref=${input.source_ref}&preview=authorization`, { headers: { host: "127.0.0.1", cookie } }));
    const previewBody = await previewResponse.json();
    assert.equal(previewResponse.status, 200, canonical(previewBody));
    const authorizationRequest = previewBody.authorization_preview as ProspectiveAuthorizationRequest;
    assert.equal(authorizationRequest.packet_fingerprint, packet.integrity.fingerprint);
    assert.equal(authorizationRequest.budget.max_commands, 0);
    const countGrants = () => listVNextCoreRecordsV01(db!, { ...scope, record_kinds: ["capability_grant"], limit: 128 }).length;
    assert.equal(countGrants(), 0, "Preview grants no authority");
    assert.equal((await post({ action: "authorize", authorization: authorizationRequest }, { cookie: "" })).status, 401);
    assert.equal((await post({ action: "authorize", authorization: authorizationRequest }, { origin: "https://foreign.example" })).status, 403);
    for (const patch of [{ project_id: "project:foreign" }, { packet_fingerprint: hash("other") }, { host_fingerprint: hash("other") },
      { root_fingerprint: hash("other") }, { work_profile: "arbitrary_work" }, { control_revision: 999 }, { expires_at: at(60_001) }, { expires_at: T0 },
      { budget: { ...authorizationRequest.budget, max_commands: 1 } }, { budget: { ...authorizationRequest.budget, max_attempts: 2 } }]) {
      assert.equal((await post({ action: "authorize", authorization: { ...authorizationRequest, ...patch } })).status, 409, canonical(patch));
    }
    assert.equal(countGrants(), 0);
    const authorizedResponse = await post({ action: "authorize", authorization: authorizationRequest });
    const authorized = await authorizedResponse.json();
    assert.equal(authorizedResponse.status, 200, canonical(authorized));
    const grant = authorized.authorization as ProspectiveAuthorization;
    assert.equal(authorized.host_started, false);
    assert.equal(authorized.state, null);
    assert.equal(countGrants(), 1);
    assert.deepEqual(readProspectiveAuthorization(db, { ...scope, grant_id: grant.grant_id, grant_fingerprint: grant.grant_fingerprint }), grant);
    assert.equal(listVNextCoreRecordsV01(db, { ...scope, record_kinds: ["automation_work_item", "run_receipt"], limit: 128 }).length, 0);
    assert.equal((await post({ action: "authorize", authorization: authorizationRequest })).status, 409, "Consumed action nonce cannot be reused");
    cookie = authorizedResponse.headers.get("set-cookie")!.split(";")[0]!;
    const replayResponse = await post({ action: "authorize", authorization: authorizationRequest });
    assert.equal(replayResponse.status, 200);
    assert.equal((await replayResponse.json()).authorization.grant_id, grant.grant_id);
    assert.equal(countGrants(), 1, "Fresh authenticated exact request reuses its grant");
    cookie = replayResponse.headers.get("set-cookie")!.split(";")[0]!;
    const authorizationRef = { grant_id: grant.grant_id, grant_fingerprint: grant.grant_fingerprint };
    const inspector = readSharedProjectInspectorV01(db, { config, authenticated_session_id: credential.session_id, observed_at: current,
      target: { target_kind: "capability_grant", record_id: grant.grant_id, expected_fingerprint: grant.grant_fingerprint } });
    assert.match(canonical(inspector), /exact preparation authorization/);
    // Copies retain the grant produced by the authenticated route. Mutations
    // use production owners; none inserts or fabricates authority directly.
    for (const scenario of ["policy", "root", "source", "expiry"]) {
      const casePath = path.join(root, `authorization-${scenario}.db`);
      writeFileSync(casePath, db.serialize());
      const caseDb = new Database(casePath);
      const caseConfig = { ...config, database_path: casePath };
      const caseNow = () => scenario === "expiry" ? at(60_000) : at(5);
      let caseCookie = cookie;
      try {
        if (scenario === "policy") {
          mutateProjectControlV01(caseDb, { ...scope, action: "pause_automation", expected_active_project_id: scope.project_id,
            expected_active_selection_revision: active.selection_revision, expected_control_revision: authorizationRequest.control_revision }, { now: caseNow });
        } else if (scenario === "root") {
          const otherRoot = path.join(root, "other-root"); mkdirSync(otherRoot);
          rebindCanonicalProjectLocalRootV01(caseDb, { ...scope, local_root: normalizeLocalProjectRootRefV01(otherRoot, { base_path: root }) }, { now: caseNow });
        } else if (scenario === "source") {
          const next = revisePreExecutionProjectWorkV01(caseDb, { config: caseConfig, credential: credentialFromCookie(), clock: { now: caseNow }, request: {
            action: "revise_pre_execution_project_work", ...scope, expected_active_project_id: scope.project_id, expected_active_selection_revision: active.selection_revision,
            expected_current_packet_id: packet.packet_id, expected_current_packet_fingerprint: packet.integrity.fingerprint,
            expected_current_lineage_kind: "pre_execution_user_revision", ...initial.definition, goal: "Reconsider the release direction" } });
          caseCookie = `${VNEXT_LOCAL_OPERATOR_SESSION_COOKIE_V01}=${next.session_admission.cookie_value}`;
        }
        const caseRoute = createProspectiveReentryHandler({ environment: { ...environment, AUGNES_DB_PATH: casePath }, clock: { now: caseNow } });
        const response = await caseRoute(new Request(endpoint, { method: "POST", headers: { host: "127.0.0.1", origin: "http://127.0.0.1", "content-type": "application/json", cookie: caseCookie },
          body: JSON.stringify({ action: "arm", agenda_ref: input.source_ref, authorization_ref: authorizationRef }) }));
        assert.equal(response.status, 409, `${scenario}: ${canonical(await response.json())}`);
        assert.equal(listVNextCoreRecordsV01(caseDb, { ...scope, record_kinds: ["automation_work_item", "run_receipt"], limit: 128 }).length, 0);
      } finally { caseDb.close(); }
    }
    assert.equal((await post({ action: "arm", agenda_ref: input.source_ref, authorization_ref: { ...authorizationRef, grant_fingerprint: hash("foreign") } })).status, 409);
    const armResponse = await post({ action: "arm", agenda_ref: input.source_ref, authorization_ref: authorizationRef });
    const armBody = await armResponse.json();
    assert.equal(armResponse.status, 200, canonical(armBody));
    assert.equal(armBody.host_started, false);
    cookie = armResponse.headers.get("set-cookie")!.split(";")[0]!;
    credential = credentialFromCookie();
    assert.equal(canonical(readVNextCoreRecordV01(db, { ...scope, record_kind: "task_context_packet", record_id: packet.packet_id })!.payload), packetBefore, "Authorization never rewrites source history");
    host = new ProspectiveReentryHost({ config, agenda_ref: input.source_ref, now });
    assert.throws(() => host!.cycle.queueCurrentTask({ config, credential, clock: { now },
      preparation: { host_fingerprint: prospectiveHostFingerprint(), agenda_ref: input.source_ref, authorization_ref: authorizationRef } }), /prospective_agenda_already_armed/);
    assert.equal((await host.wake()).status, "not_due");
    const count = () => listVNextCoreRecordsV01(db!, { ...scope, record_kinds: ["run_receipt"], limit: 128 }).length;
    const before = count();
    const armed = host.read()!;
    const armedDatabase = db.serialize();
    const backup = await (createRecoveryBackup as unknown as (input: {
      databasePath: string; backupDirectory: string; applicationScopeFingerprint: string;
      sourceApplication: { application_version: string; build_identity: string; package_contract: string; package_contract_version: number; runtime_contract: string; runtime_schema_version: number };
      reason: string; inspectDatabase: typeof inspectRecoveryDatabaseFile; now: () => Date;
    }) => Promise<{ backupPath: string }>)({ databasePath: config.database_path, backupDirectory: path.join(root, "backups"),
      applicationScopeFingerprint: "a".repeat(64), sourceApplication: { application_version: "0.1.1", build_identity: hash("constructed_prospective_build"),
        package_contract: "augnes.distributable.v1", package_contract_version: 1, runtime_contract: "augnes-local-runtime-supervisor-v1", runtime_schema_version: 2 },
      reason: "manual_recovery", inspectDatabase: inspectRecoveryDatabaseFile, now: () => new Date(current) });
    const recoveredDatabase = readFileSync(path.join(backup.backupPath, RECOVERY_DATABASE_PAYLOAD));
    assert.deepEqual(host.read(), armed, "Backup normalization cannot change authoritative wake eligibility");
    // Reopen the exact same durable state before eligibility: interruption does
    // not lose the agenda, slide its deadline, or require another user 'next'.
    await host.live.shutdown();
    host = new ProspectiveReentryHost({ config, agenda_ref: input.source_ref, now });
    current = at(10_100);
    const starts = await Promise.allSettled([host.wake(), host.wake()]);
    assert(starts.some(r => r.status === "fulfilled" && r.value.status === "admitted"), canonical(starts));
    for (let i = 0; i < 100 && host.read()!.phase !== "settled"; i++) {
      current = at(11_000 + i);
      await new Promise(resolve => setTimeout(resolve, 10));
      await host.wake();
    }
    const settled = host.read()!;
    assert.equal(settled.phase, "settled", canonical(settled));
    assert.equal(count() - before, 1);
    assert.equal(settled.history.at(-1)!.reason, "source_bound_result_reentry");
    assert.equal(settled.history.at(-1)!.judgment.action, "retain", canonical(settled.history.at(-1)));
    assert.equal(settled.history.at(-1)!.judgment.observations.length, 2);
    assert.equal(settled.history[0]!.judgment.information_cutoff, armed.history[0]!.judgment.information_cutoff);
    assert(settled.receipt_id && settled.receipt_fingerprint);
    const executedWork = readCurrentVNextAutomationWorkSnapshotV01(db, { ...scope, work_id: settled.work_id })!;
    const finalRef = executedWork.cycle_binding!.final_grant_ref;
    const finalGrant = readBoundedAutomationCapabilityGrantV01(db, { ...scope, grant_id: finalRef.external_id, grant_fingerprint: finalRef.source_ref! });
    assert.equal(finalGrant.budget.max_commands, 0);
    assert.equal(finalGrant.budget.max_runtime_ms, 10_000);
    assert.equal(finalGrant.source_grant_ref.external_id, grant.grant_id);
    const executionPacketRef = executedWork.cycle_binding!.packet_ref;
    const executionLineage = inspectVNextOperatorPilotPacketLineageV01(db, { config, packet_id: executionPacketRef.external_id, packet_fingerprint: executionPacketRef.source_ref! });
    assert.equal(executionLineage.lineage_kind, "bounded_preparation");
    assert.equal(executionLineage.source_transition_receipt, null);
    assert.notEqual(executionLineage.packet.task.goal, packet.task.goal, "Preparation does not execute or retry the authored task");
    current = at(20_000);
    await host.wake(); await host.wake();
    assert.equal(count() - before, 1, "Overdue and duplicate checks cannot create a catch-up burst");
    assert.equal(host.read()!.history.at(-1)!.judgment.deadline_missed, true);
    await host.live.shutdown();
    host = new ProspectiveReentryHost({ config, agenda_ref: input.source_ref, now });
    await host.wake();
    assert.equal(count() - before, 1, "Restart reconciles the existing receipt without repeating work");
    // Independent disposable databases keep the exact admitted source history.
    // These are fault-injection engineering cases, not ordinary-use evidence.
    for (const scenario of ["paused", "cancelled", "expired", "foreign", "restore", "uncertain", "stale_file", "missing_file", "host_loop"]) {
      const casePath = path.join(root, `${scenario}.db`);
      writeFileSync(casePath, scenario === "restore" ? recoveredDatabase : armedDatabase);
      const caseConfig = { ...config, database_path: casePath };
      const caseDb = new Database(casePath);
      let caseHost = new ProspectiveReentryHost({ config: caseConfig, agenda_ref: input.source_ref, now });
      current = at(10_100);
      const caseCount = () => listVNextCoreRecordsV01(caseDb, { ...scope, record_kinds: ["run_receipt"], limit: 128 }).length;
      const caseBefore = caseCount();
      try {
        if (scenario === "paused") {
          const c = readProjectAutomationControlV01(caseDb, scope)!;
          mutateProjectControlV01(caseDb, { ...scope, action: "pause_automation", expected_active_project_id: scope.project_id,
            expected_active_selection_revision: active.selection_revision, expected_control_revision: c.revision }, { now });
          assert.equal((await caseHost.wake()).state.phase, "stopped");
        } else if (scenario === "cancelled") {
          caseHost.cancel({ credential, clock: { now } });
          assert.equal((await caseHost.wake()).status, "stopped");
          assert.equal(caseHost.read()!.history.at(-1)!.reason, "operator_cancelled");
          assert.equal(caseHost.cycle.read(caseConfig).status, "no_eligible_work", "A cancelled queued preparation cannot block a later eligible work item");
        } else if (scenario === "expired") {
          current = at(60_001);
          assert.equal((await caseHost.wake()).state.phase, "stopped");
        } else if (scenario === "foreign") {
          await caseHost.live.shutdown();
          caseHost = new ProspectiveReentryHost({ config: { ...caseConfig, project_id: "project:33333333-3333-4333-8333-333333333333" }, agenda_ref: input.source_ref, now });
          await assert.rejects(() => caseHost.wake(), /prospective_host_binding_required/);
        } else if (scenario === "restore") {
          await assert.rejects(() => caseHost.wake(), /prospective_recovery_suspended/);
          assert.equal(caseHost.cycle.read(caseConfig).status, "no_eligible_work");
          caseHost.cancel({ credential, clock: { now } });
          assert.equal((await caseHost.wake()).status, "stopped", "Explicit cancellation releases a restored agenda without restoring execution permission");
        } else if (scenario === "uncertain") {
          caseHost.live.startAdmittedPolicyTriggeredV01 = async () => { throw new Error("constructed_host_interruption_after_atomic_claim"); };
          await caseHost.wake();
          await caseHost.live.shutdown();
          caseHost = new ProspectiveReentryHost({ config: caseConfig, agenda_ref: input.source_ref, now });
          assert.equal((await caseHost.wake()).status, "reconciliation_required_no_retry");
          assert.equal((await caseHost.wake()).status, "reconciliation_required_no_retry");
        } else {
          if (scenario === "stale_file") writeFileSync(path.join(root, "operator-project-root", "recovery.txt"), "Changed source version: ready\n");
          if (scenario === "missing_file") rmSync(path.join(root, "operator-project-root", "recovery.txt"));
          const run = await caseHost.runFor(3_000, new AbortController().signal);
          assert.equal(run.state?.phase, "settled", canonical(run));
          assert.equal(caseCount() - caseBefore, 1);
          const judgment = run.state!.history.at(-1)!.judgment;
          assert.equal(judgment.action, scenario === "host_loop" ? "retain" : "defer");
          if (scenario !== "host_loop") assert.equal(judgment.observations[1]!.availability, scenario === "stale_file" ? "conflicting" : "channel_unavailable");
        }
        if (!["stale_file", "missing_file", "host_loop"].includes(scenario)) assert.equal(caseCount(), caseBefore);
      } finally {
        await caseHost.live.shutdown(); caseDb.close();
        writeFileSync(path.join(root, "operator-project-root", "recovery.txt"), contents[1]!);
      }
    }
    // The ordinary result writer carries the structured, attributed observation
    // into the ordinary authenticated successor writer and its fresh GuideBrief.
    current = at(21_000);
    const preview = previewResultReview(settled.receipt_id);
    const { packet: successor, session_admission } = await defineAuthoredSuccessorTaskV01(db, { config, credential, request: preview.request, clock: { now } });
    const successorInput = readAgendaInput(readSelectedWorkSources(successor), current)!;
    assert.equal(judgeAgenda(successorInput, current).action, "retain");
    assert.match(prospectiveGuidance(successor, current)!, /release recommendation/);
    assert.equal(successor.capability_grant, null, "Result reuse grants no subsequent execution");
    assert.equal(validateRecoveryCanonicalDatabaseV01(db).status, "valid");
    // A preparation can link a pre-execution revision to an ordinary task.
    // Only that later task receives a fresh review and semantic result.
    const { direct } = applyReviewedChange(db, config, session_admission.credential, now,
      ms => { current = new Date(Date.parse(current) + ms).toISOString(); });
    assertLegacyAuthoredHistory(db, config, direct, successor);
    console.log(JSON.stringify({ prospective_reentry: "pass", production_path: "ordinary initial authoring -> selected-source revision with null grant -> authenticated authorization preview and opt-in -> authenticated arm -> durable due wake -> atomic grant/native admission -> two real file reads -> receipt -> result event -> retained judgment -> ordinary successor",
      fixture: "constructed_exposed", model_calls: 0, inspection_runs: 1, ordinary_model_use: "not_run_no_authorized_case", comparative_usefulness: "not_run" }));
  } finally { await host?.live.shutdown(); db?.close(); rmSync(root, { recursive: true, force: true }); }
}
async function main() {
  pure();
  await testHost("semantic");
  if (process.argv.includes("--semantic-only")) return;
  await testHost("disqualified");
  if (!process.argv.includes("--disqualified-only")) await testHost("standard");
}
void main().catch(error => { console.error(error); process.exitCode = 1; });
