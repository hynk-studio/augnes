#!/usr/bin/env node
import { buildEvidenceRecordV01 } from "../lib/vnext/project-verify-material.ts";
import { admitEvidenceRecordV01, readEvidenceRecordV01 } from "../lib/vnext/persistence/project-verify-material-store.ts";
import { readProjectWorkRevisionEligibilityStrictV01 } from "../lib/vnext/runtime/project-work-revision.ts";

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import {
  existsSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

import {
  readActiveProjectSelectionV01,
  selectActiveProjectV01,
} from "../lib/vnext/persistence/project-lifecycle-registry.ts";
import { activateProject, openProjectOptions, clickSelector, saveBrowserExpectation } from "./operator-work-expectation-browser-actions-v1.mjs";
import { runOperatorExecutionBrowserChildV1 } from "./operator-execution-browser-child-v1.mjs";
import { admitPersistedHostTaskContextPacketV01 } from "../lib/vnext/runtime/direct-native-host-round-trip.ts";
import { projectVNextOperatorPilotContinuityV01 } from "../lib/vnext/runtime/operator-pilot-project-continuity.ts";
import { readProjectWorkInitializationV01 } from "../lib/vnext/runtime/project-work-initialization.ts";
import { assertNativeViewportFit as assertMeasuredNativeViewportFit } from "./operator-native-viewport-fit.mjs";

const require = createRequire(import.meta.url);
const Database = require("better-sqlite3");
const CHILD_ID = "operator-native-host-execution";
const VALIDATION_SCOPE = "operator-native-host-execution";
assert(
  ["operator-native-host-execution"].includes(VALIDATION_SCOPE),
  "unsupported operator native-host execution scope",
);
const LIVE_TIMEOUT_MS = 90_000;

async function assertNativeViewportFit(lifecycle, requested, label) {
  try {
    return await assertMeasuredNativeViewportFit(lifecycle, requested, label);
  } catch (error) {
    if (!label.startsWith("control-")) {
      // Secondary geometry cannot replace the already retained first verdict.
      // No text, attributes, source locators or page contents are emitted.
      const overflow = await lifecycle.evaluateJson(`(() => {
        const boundary=document.documentElement.clientWidth;
        const elements=[...document.body.querySelectorAll('*')];
        if(elements.length>5000)return {error:'element_inventory_bound',element_count:elements.length};
        const rows=[];
        for(let index=0;index<elements.length;index++){
          const el=elements[index], r=el.getBoundingClientRect();
          if(!r.width || (r.left>=-1&&r.right<=boundary+1))continue;
          const s=getComputedStyle(el);
          rows.push({index,tag:el.tagName,classes:String(el.className).slice(0,256),parent_index:elements.indexOf(el.parentElement),left:r.left,right:r.right,width:r.width,scroll_width:el.scrollWidth,client_width:el.clientWidth,display:s.display,position:s.position,min_width:s.minWidth,width_style:s.width,max_width:s.maxWidth,overflow_x:s.overflowX,white_space:s.whiteSpace,overflow_wrap:s.overflowWrap,grid_columns:s.gridTemplateColumns,box_sizing:s.boxSizing});
        }
        return {boundary,element_count:elements.length,overflow_count:rows.length,selected:rows.slice(0,40),omitted:Math.max(0,rows.length-40)};
      })()`).catch(() => ({ error: "secondary_geometry_unavailable" }));
      console.log(JSON.stringify({ native_viewport_overflow: { checkpoint: label, geometry: overflow } }));
    }
    throw error;
  }
}

async function assertNativeViewportControls(lifecycle) {
  const actualRequest = { width: 1440, height: 1000, mobile: false, deviceScaleFactor: 1 };
  await lifecycle.cdp().send("Emulation.setDeviceMetricsOverride", actualRequest);
  await assertNativeViewportFit(lifecycle, actualRequest, "control-fitting");
  const reject = async (request, checkpoint, expected) => {
    let failure;
    await assert.rejects(assertNativeViewportFit(lifecycle, request, checkpoint), error => {
      failure = error;
      return error.evidence?.status === expected;
    });
    return failure;
  };
  const wrongViewport = await reject({ ...actualRequest, width: 768, height: 1024 },
    "control-wrong-viewport", "viewport_mismatch");
  assert.equal(wrongViewport.evidence.original_predicate, true,
    "The old predicate accepts fitting content at the wrong actual viewport");
  assert.equal(await lifecycle.evaluateBoolean(`(() => {
    if(document.querySelector('#native-viewport-overflow-control')) return false;
    const box=document.createElement('div');box.id='native-viewport-overflow-control';
    box.style.cssText='position:absolute;left:0;top:0;width:1680px;height:1px;pointer-events:none';
    document.body.appendChild(box);return true;
  })()`), true);
  let firstOverflow;
  try {
    firstOverflow = await reject(actualRequest, "control-persistent-overflow-first", "document_overflow");
    await reject(actualRequest, "control-persistent-overflow-second", "document_overflow");
  } finally {
    await lifecycle.evaluateBoolean(`(() => { document.querySelector('#native-viewport-overflow-control')?.remove();return true; })()`);
  }
  await assertNativeViewportFit(lifecycle, actualRequest, "control-restored-fitting");
  assert.equal(firstOverflow.evidence.status, "document_overflow");
  assert(firstOverflow.evidence.actual.scroll_width > actualRequest.width + 1);
  assert.equal(wrongViewport.evidence.status, "viewport_mismatch");
  console.log(JSON.stringify({ native_viewport_browser_controls: "pass",
    wrong_viewport_old_predicate: true, wrong_viewport_rejected: true,
    persistent_overflow_rejected_twice: true, first_failure_retained_after_fit: true }));
}

await runOperatorExecutionBrowserChildV1({
  child_id: CHILD_ID,
  prepare: async ({ fixture, temporary_root }) => ({
    project_id: fixture.manifest.profile_project_id,
    approval_trace_path: path.join(
      temporary_root,
      "browser-approval-barriers.jsonl",
    ),
    second_approval_release_path: path.join(
      temporary_root,
      "browser-second-approval.release",
    ),
    terminal_release_path: path.join(
      temporary_root,
      "browser-terminal.release",
    ),
  }),
  console_allowlist: (entry) =>
    ([
      "first_work_definition_and_start",
      "live_native_host_approval_lifecycle",
      // The following project's existing authentication bootstrap is now
      // attributed to this final primary-project phase.
      "executed_reviewed_follow_up",
    ].includes(entry.phase) &&
      entry.request_path === "/api/vnext/operator/session" &&
      entry.response_status === 401 &&
      entry.text ===
        "Failed to load resource: the server responded with a status of 401 (Unauthorized)") ||
    (entry.phase === "first_work_definition_and_start" &&
      entry.request_path === "/api/vnext/operator/project-continuity" &&
      entry.response_status === 409 &&
      entry.text ===
        "Failed to load resource: the server responded with a status of 409 (Conflict)") ||
    ([
      "first_work_definition_and_start",
      "direct_native_host_round_trip",
      "live_native_host_approval_lifecycle",
      "bounded_automation_execution",
      "executed_reviewed_follow_up",
    ].includes(entry.phase) &&
      entry.request_path === "/favicon.ico" &&
      entry.response_status === 404 &&
      entry.text ===
        "Failed to load resource: the server responded with a status of 404 (Not Found)"),
  execute: async ({
    fixture,
    lifecycle,
    result,
    detailed_field_owner: completeDetailedFieldOwner,
    semantic_marker_owner: recordOwner,
    prepared,
  }) => {
    function completeDetailedField(id) {
      return completeDetailedFieldOwner(id);
    }
    function record(id) {
      return recordOwner(id);
    }
    const appOrigin = lifecycle.app_origin;
    const firstWorkProjectId = fixture.manifest.profile_project_id;
    assert.match(firstWorkProjectId, /^project:/u);
    const firstWorkGoal =
      "Preserve exact packet and project-root binding through one explicit local operation.";
    const firstRevisionGoal = "한국어로 수정한 실행 전 목표를 보존한다.";
    const revisedWorkGoal =
      "Execute the latest mixed Unicode revision exactly 🚀 한글.";
    // Fixed before execution. This text enters only through the post-result
    // revision form; fixture initialization contains no follow-up outcome.
    const postResultCorrection = "Post-result user correction: the host check under X proves bounded delivery only. Reject the explanation that this establishes success under every condition. Preserve the reported X check; Y remains untested and the cause is uncertain. Defer Y until its missing evidence is reviewed. Next check: verify this corrected validation context reaches fresh preparation before revisiting Y.";
    const criteria = [
      "The saved definition creates no run",
      "Explicit activation admits one exact run",
    ];
    const nonGoals = [
      "Do not write project files",
      "Do not select or invoke an external provider",
    ];
    await lifecycle.runPhase("first_work_definition_and_start", async () => {
      await lifecycle.navigate(`${appOrigin}/workbench/semantic-review#first-work`);
      await lifecycle.waitForCondition(
        `document.querySelector('[data-vnext-operator-session="locked"]') !== null && document.querySelector('[data-first-work-composer]') === null`,
        "locked first-work operator state",
      );
      result.first_work_locked_operator_state = true;
      completeDetailedField("first_work_locked_operator_state");
      assert.equal(await lifecycle.authenticate(), true);
      result.credential_private_material_boundary = true;
      await lifecycle.waitForCondition(
        `document.querySelector('[data-first-work-composer="project_work_initialization.v0.1"][data-first-work-state="not_defined"]') !== null`,
        "first-work setup state",
      );
      const setupState = readFirstWorkState(
        fixture.writable_database_path,
        firstWorkProjectId,
      );
      assert.deepEqual(setupState, {
        packets: 0,
        receipts: 0,
        proposals: 0,
        decisions: 0,
        transitions: 0,
        semantic_state: 0,
        runs: 0,
      });
      result.first_work_setup_state = true;
      completeDetailedField("first_work_setup_state");
      await assertNativeViewportControls(lifecycle);
      assert.deepEqual(readFirstWorkState(fixture.writable_database_path, firstWorkProjectId), setupState,
        "Viewport controls create no work or execution records");
      await lifecycle.waitForCondition(
        `document.activeElement?.id === 'first-work-goal'`,
        "first-work goal focus",
      );
      assert.equal(
        await lifecycle.evaluateBoolean(
          `document.querySelector('[data-first-work-action="save"]')?.disabled === true`,
        ),
        true,
      );
      await lifecycle.setFormControlValue(
        'textarea[name="first-work-goal"]',
        firstWorkGoal,
      );
      await lifecycle.waitForCondition(
        `document.body.textContent.includes('Add at least one success criterion.') && document.querySelector('[data-first-work-action="save"]')?.disabled === true`,
        "first-work criteria refusal",
      );
      await lifecycle.setFormControlValue(
        'textarea[name="first-work-success-criteria"]',
        criteria.join("\n"),
      );
      await lifecycle.setFormControlValue(
        'textarea[name="first-work-goal"]',
        "",
      );
      await lifecycle.waitForCondition(
        `document.body.textContent.includes('Enter the project goal before saving.') && document.querySelector('[data-first-work-action="save"]')?.disabled === true`,
        "first-work goal refusal",
      );
      await lifecycle.setFormControlValue(
        'textarea[name="first-work-goal"]',
        "🚀".repeat(2_000),
      );
      await lifecycle.setFormControlValue(
        'textarea[name="first-work-success-criteria"]',
        "The complete Unicode goal remains executable",
      );
      await lifecycle.waitForCondition(
        `document.querySelector('[data-first-work-action="save"]:not(:disabled)') !== null`,
        "first-work Unicode boundary",
      );
      await lifecycle.setFormControlValue(
        'textarea[name="first-work-goal"]',
        "🚀".repeat(2_001),
      );
      await lifecycle.waitForCondition(
        `document.querySelector('[data-first-work-action="save"]')?.disabled === true && document.body.textContent.includes('Shorten the goal to 2,000 characters or fewer.')`,
        "first-work Unicode over-boundary refusal",
      );
      const exactDefinition = firstWorkDefinitionAtJsonBytes(12_000);
      await lifecycle.setFormControlValue(
        'textarea[name="first-work-goal"]',
        exactDefinition.goal,
      );
      await lifecycle.setFormControlValue(
        'textarea[name="first-work-success-criteria"]',
        exactDefinition.success_criteria.join("\n"),
      );
      await lifecycle.setFormControlValue(
        'textarea[name="first-work-non-goals"]',
        exactDefinition.non_goals.join("\n"),
      );
      await lifecycle.waitForCondition(
        `document.querySelector('[data-first-work-action="save"]:not(:disabled)') !== null`,
        "first-work exact byte boundary",
      );
      await lifecycle.setFormControlValue(
        'textarea[name="first-work-non-goals"]',
        [
          ...exactDefinition.non_goals.slice(0, -1),
          `${exactDefinition.non_goals.at(-1)}x`,
        ].join("\n"),
      );
      await lifecycle.waitForCondition(
        `document.querySelector('[data-first-work-action="save"]')?.disabled === true && document.body.textContent.includes('Shorten the complete definition')`,
        "first-work byte over-boundary refusal",
      );
      await lifecycle.setFormControlValue(
        'textarea[name="first-work-goal"]',
        firstWorkGoal,
      );
      await lifecycle.setFormControlValue(
        'textarea[name="first-work-success-criteria"]',
        criteria.join("\n"),
      );
      await lifecycle.setFormControlValue(
        'textarea[name="first-work-non-goals"]',
        nonGoals.join("\n"),
      );
      await lifecycle.waitForCondition(
        `document.querySelector('[data-first-work-action="save"]:not(:disabled)') !== null`,
        "first-work valid definition",
      );
      assert.equal(
        await lifecycle.evaluateBoolean(`(() => {
          const goal = document.querySelector('textarea[name="first-work-goal"]');
          const criteria = document.querySelector('textarea[name="first-work-success-criteria"]');
          const nonGoals = document.querySelector('textarea[name="first-work-non-goals"]');
          const save = document.querySelector('[data-first-work-action="save"]');
          return [goal, criteria, nonGoals, save].every((entry) => entry instanceof HTMLElement) &&
            Boolean(goal.compareDocumentPosition(criteria) & Node.DOCUMENT_POSITION_FOLLOWING) &&
            Boolean(criteria.compareDocumentPosition(nonGoals) & Node.DOCUMENT_POSITION_FOLLOWING) &&
            Boolean(nonGoals.compareDocumentPosition(save) & Node.DOCUMENT_POSITION_FOLLOWING);
        })()`),
        true,
      );
      result.first_work_composer_validation = true;
      completeDetailedField("first_work_composer_validation");
      const saveRequestStart = lifecycle.requests.length;
      const saveResponseStart = lifecycle.responses.length;
      assert.equal(
        await lifecycle.evaluateBoolean(`(() => {
          const form = document.querySelector('[data-first-work-composer] form');
          if (!(form instanceof HTMLFormElement)) return false;
          form.requestSubmit(); form.requestSubmit(); return true;
        })()`),
        true,
      );
      await lifecycle.waitForHostCondition(
        () =>
          lifecycle.responses.slice(saveResponseStart).some(
            (entry) =>
              entry.path === "/api/vnext/operator/project-continuity" &&
              entry.method === "POST" &&
              entry.status === 201,
          ),
        "first-work save",
      );
      const saveResponse = lifecycle.responses
        .slice(saveResponseStart)
        .find(
          (entry) =>
            entry.path === "/api/vnext/operator/project-continuity" &&
            entry.method === "POST",
        );
      assert(saveResponse);
      const saveResponseBody = await lifecycle.cdp().send(
        "Network.getResponseBody",
        { requestId: saveResponse.request_id },
      );
      const savedBody = JSON.parse(saveResponseBody.body);
      assert.deepEqual(
        {
          status: savedBody.status,
          run_created: savedBody.run_created,
          execution_started: savedBody.execution_started,
          provider_called: savedBody.provider_called,
          project_files_written: savedBody.project_files_written,
          proposal_created: savedBody.proposal_created,
          review_decision_created: savedBody.review_decision_created,
          transition_created: savedBody.transition_created,
          semantic_state_changed: savedBody.semantic_state_changed,
        },
        {
          status: "inserted",
          run_created: false,
          execution_started: false,
          provider_called: false,
          project_files_written: false,
          proposal_created: false,
          review_decision_created: false,
          transition_created: false,
          semantic_state_changed: false,
        },
      );
      assert.equal(
        lifecycle.requests
          .slice(saveRequestStart)
          .filter(
            (entry) =>
              entry.path === "/api/vnext/operator/project-continuity" &&
              entry.method === "POST",
          ).length,
        1,
      );
      await lifecycle.waitForCondition(
        `document.querySelector('[data-first-work-composer]') === null && document.body.textContent.includes('First work defined. No execution has started.') && document.querySelector('[data-delegated-work-action="start"]:not(:disabled)') !== null`,
        "first work saved without execution",
      );
      const saved = readFirstWorkState(
        fixture.writable_database_path,
        firstWorkProjectId,
      );
      assert.deepEqual(saved, {
        packets: 1,
        receipts: 0,
        proposals: 0,
        decisions: 0,
        transitions: 0,
        semantic_state: 0,
        runs: 0,
      });
      result.first_work_saved_without_execution = true;
      completeDetailedField("first_work_saved_without_execution");
      result.first_work_start_eligible = true;
      completeDetailedField("first_work_start_eligible");
      // Legitimate unselected support is admitted in this child's disposable DB.
      // All work definition/revision saves below still use real Browser controls.
      const supportDb = new Database(fixture.writable_database_path, { fileMustExist: true });
      let supportEvidence;
      try {
        const at = new Date().toISOString();
        const ref = { ref_version: "external_ref.v0.1", ref_type: "project_verify_source",
          external_id: "note:browser-unselected-support", trust_class: "user_declaration", observed_at: at };
        supportEvidence = buildEvidenceRecordV01({ workspace_id: fixture.manifest.workspace_id, project_id: firstWorkProjectId,
          identity_namespace: "augnes.test.browser-support.v0.1", identity_key: "unselected-support",
          evidence_kind: "user_declared_material", subject_refs: [ref], source_refs: [ref],
          source_observed_or_reported_at: at, recorded_at: at, trust_class: "user_declaration", coverage: "partial",
          bounded_summary: "Unselected background observation; it does not execute or accept this preparation.",
          material_fingerprint: null, limitations: ["No semantic acceptance."], uncertainty: ["Applicability is unverified."],
          producer: { producer_kind: "user", producer_profile: "disposable-browser-support.v0.1" },
        });
        assert.equal(admitEvidenceRecordV01(supportDb, { ...supportEvidence, evidence: supportEvidence }).status, "inserted");
      } finally { supportDb.close(); }
      await lifecycle.waitForRequestQuiet();
      await lifecycle.navigate(`${appOrigin}/workbench/semantic-review#first-work`);
      await lifecycle.waitForCondition(
        `document.querySelector('[data-delegated-work-action="start"]:not(:disabled)') !== null && document.querySelector('[data-current-work-definition="read-only"][data-current-work-definition-phase="pre_execution"]')?.textContent?.includes('Unstarted work') === true && document.querySelector('[data-current-work-definition="read-only"]')?.textContent?.includes(${JSON.stringify(firstWorkGoal)}) === true && document.querySelector('[data-work-revision-action="open"]') !== null`,
        "first-work reload persistence",
      );
      result.first_work_reload_persisted = true;
      completeDetailedField("first_work_reload_persisted");

      const beforeCancel = readFirstWorkState(
        fixture.writable_database_path,
        firstWorkProjectId,
      );
      assert.equal(
        await lifecycle.evaluateBoolean(`(() => {
          const button = document.querySelector('[data-work-revision-action="open"]');
          if (!button) return false;
          button.click(); return true;
        })()`),
        true,
      );
      await lifecycle.waitForCondition(
        `document.querySelector('[data-work-revision-composer="pre_execution_user_revision"]') !== null && document.activeElement?.id === 'work-revision-goal' && document.querySelector('[data-work-revision-action="save"]')?.disabled === true`,
        "prefilled unchanged revision form",
      );
      const prefilledRevision = await lifecycle.evaluateJson(`(() => ({
        goal: document.querySelector('textarea[name="work-revision-goal"]')?.value ?? null,
        criteria: document.querySelector('textarea[name="work-revision-success-criteria"]')?.value ?? null,
        non_goals: document.querySelector('textarea[name="work-revision-non-goals"]')?.value ?? null
      }))()`);
      assert.equal(
        prefilledRevision.goal,
        firstWorkGoal,
        `revision goal prefill mismatch: ${JSON.stringify(prefilledRevision)}`,
      );
      await lifecycle.setFormControlValue(
        'textarea[name="work-revision-goal"]',
        "",
      );
      await lifecycle.waitForCondition(
        `document.querySelector('[data-work-revision-action="save"]')?.disabled === true && document.body.textContent.includes('Enter the project goal before saving.')`,
        "revision invalid goal",
      );
      await lifecycle.setFormControlValue(
        'textarea[name="work-revision-goal"]',
        firstWorkGoal,
      );
      await lifecycle.setFormControlValue(
        'textarea[name="work-revision-success-criteria"]',
        "",
      );
      await lifecycle.waitForCondition(
        `document.querySelector('[data-work-revision-action="save"]')?.disabled === true && document.body.textContent.includes('Add at least one success criterion.')`,
        "revision invalid criteria",
      );
      assert.equal(
        await lifecycle.evaluateBoolean(`(() => {
          const button = document.querySelector('[data-work-revision-action="cancel"]');
          if (!button) return false;
          button.click(); return true;
        })()`),
        true,
      );
      await lifecycle.waitForCondition(
        `document.querySelector('[data-work-revision-composer]') === null && document.activeElement?.matches('[data-work-revision-action="open"]') === true`,
        "revision cancel focus return",
      );
      assert.deepEqual(
        readFirstWorkState(
          fixture.writable_database_path,
          firstWorkProjectId,
        ),
        beforeCancel,
      );
      result.work_revision_cancel_zero_write = true;
      completeDetailedField("work_revision_cancel_zero_write");

      await lifecycle.evaluateBoolean(`(() => {
        const button = document.querySelector('[data-work-revision-action="open"]');
        if (!button) return false;
        button.click(); return true;
      })()`);
      await lifecycle.waitForCondition(
        `document.querySelector('[data-work-revision-action="save"]')?.disabled === true`,
        "revision form reopened",
      );
      await lifecycle.setFormControlValue(
        'textarea[name="work-revision-goal"]',
        firstRevisionGoal,
      );
      await lifecycle.setFormControlValue(
        'textarea[name="work-revision-success-criteria"]',
        "수정된 목표가 현재 작업으로 표시된다\nNo execution starts on save",
      );
      await lifecycle.setFormControlValue(
        'textarea[name="work-revision-non-goals"]',
        "",
      );
      const selectedCorrection = "User correction: reject A only under X; Y remains untested. Defer Y until B arrives. Open question: does Z matter? Next check: compare X and Y with B.";
      await lifecycle.evaluateBoolean(`(() => {
        const details = document.querySelector('[data-selected-work-sources]');
        if (!(details instanceof HTMLDetailsElement)) return false;
        details.open = true; return true;
      })()`);
      await lifecycle.setFormControlValue('#selected-note-source', 'Selected conversation, revision 2');
      await lifecycle.setFormControlValue('#selected-note-provenance', 'user_declaration');
      await lifecycle.setFormControlValue('#selected-note-kind', 'Changed assumption / user correction');
      await lifecycle.setFormControlValue('#selected-note-text', selectedCorrection);
      await lifecycle.evaluateBoolean(`(() => {
        document.querySelector('[data-selected-source-action="add"]').click(); return true;
      })()`);
      await lifecycle.waitForCondition(
        `document.querySelector('[data-work-revision-action="save"]')?.disabled === true && document.querySelector('[data-selected-work-sources]')?.textContent?.includes(${JSON.stringify(selectedCorrection)}) === true`,
        "selected notes require a current comparison",
      );
      const comparisonDatabase = new Database(fixture.writable_database_path, { readonly: true, fileMustExist: true });
      try {
        const beforeComparison = comparisonDatabase.serialize();
        await lifecycle.evaluateBoolean(`(() => {
          document.querySelector('[data-selected-source-action="compare"]').click(); return true;
        })()`);
        await lifecycle.waitForCondition(
          `document.querySelector('[data-selected-work-sources] [role="status"]')?.textContent?.includes('1 selected') === true`,
          "selected notes compared without persistence",
        );
        assert(beforeComparison.equals(comparisonDatabase.serialize()), "Browser comparison must write no database state");
      } finally {
        comparisonDatabase.close();
      }
      await lifecycle.waitForCondition(
        `document.querySelector('[data-work-revision-action="save"]:not(:disabled)') !== null`,
        "valid Korean revision",
      );
      await lifecycle.evaluateBoolean(`(() => {
        const form = document.querySelector('[data-work-revision-composer] form');
        if (!(form instanceof HTMLFormElement)) return false;
        form.requestSubmit(); form.requestSubmit(); return true;
      })()`);
      await lifecycle.waitForCondition(
        `document.body.textContent.includes('Work definition revised. No execution has started.') && document.querySelector('[data-current-work-definition="read-only"][data-current-work-definition-phase="pre_execution"]')?.textContent?.includes('Unstarted work') === true && document.querySelector('[data-current-work-definition="read-only"]')?.textContent?.includes(${JSON.stringify(firstRevisionGoal)}) === true`,
        "first work revision saved",
      );
      assert.deepEqual(
        readFirstWorkState(
          fixture.writable_database_path,
          firstWorkProjectId,
        ),
        { ...beforeCancel, packets: 2 },
      );
      const selectedReadback = await lifecycle.evaluateJson(`(async () => {
        const response = await fetch('/api/vnext/operator/semantic-review', { cache: 'no-store', headers: { 'Augnes-Project-Id': new URL(location.href).searchParams.get('project_id') } });
        return (await response.json()).work_initialization.selected_source_context;
      })()`);
      assert.equal(selectedReadback.length, 1);
      assert.equal(selectedReadback[0].bounded_summary, selectedCorrection);
      assert.equal(selectedReadback[0].compatibility_source_ref.external_id, 'Selected conversation, revision 2');
      assert.equal(selectedReadback[0].trust_class, 'user_declaration');
      assert.equal(selectedReadback[0].currentness.status, 'unknown');
      await lifecycle.navigate(`${appOrigin}/workbench/semantic-review?support-material-reopen=1`);
      await lifecycle.waitForCondition(
        `document.querySelector('[data-current-work-definition]')?.textContent.includes(${JSON.stringify(firstRevisionGoal)}) && document.querySelector('[data-work-revision-action="open"]') !== null`,
        "revision saved with Evidence survives a fresh Browser read",
      );
      const reopenedSupportDb = new Database(fixture.writable_database_path, { readonly: true, fileMustExist: true });
      try {
        assert.deepEqual(readEvidenceRecordV01(reopenedSupportDb, { ...supportEvidence, evidence_id: supportEvidence.evidence_id }), supportEvidence);
        const reopened = readProjectWorkInitializationV01(reopenedSupportDb, supportEvidence);
        assert.equal(reopened.revision_eligibility.status, "eligible_revised_packet");
        assert.deepEqual(reopened.selected_source_context, selectedReadback, "Evidence is preserved without automatic context selection");
      } finally { reopenedSupportDb.close(); }
      console.log(JSON.stringify({ support_material_browser_edit_compare_save_reopen: "pass", support_preserved: true, implicit_selection: false }));

      const sessionSentinel = "SESSION-BOUND-UNSAVED-REVISION";
      await lifecycle.evaluateBoolean(`(() => {
        const button = document.querySelector('[data-work-revision-action="open"]');
        if (!button) return false;
        button.click(); return true;
      })()`);
      await lifecycle.waitForCondition(
        `document.querySelector('[data-work-revision-composer]') !== null`,
        "session-bound revision editor",
      );
      await lifecycle.setFormControlValue(
        'textarea[name="work-revision-goal"]',
        sessionSentinel,
      );
      await lifecycle.waitForRequestQuiet();
      assert.equal(
        await lifecycle.evaluateBoolean(`(() => {
          const button = [...document.querySelectorAll('[data-vnext-operator-session="authenticated"] button')]
            .find((entry) => entry.textContent?.includes('Log out and revoke session'));
          if (!(button instanceof HTMLButtonElement)) return false;
          button.click(); return true;
        })()`),
        true,
      );
      await lifecycle.waitForCondition(
        `document.querySelector('[data-vnext-operator-session="locked"]') !== null && document.querySelector('[data-work-revision-composer]') === null && !document.body.textContent.includes(${JSON.stringify(sessionSentinel)})`,
        "revision editor closed on session lock",
      );
      assert.equal(await lifecycle.authenticate(), true);
      await lifecycle.waitForCondition(
        `document.querySelector('[data-work-revision-composer]') !== null && document.querySelector('#work-revision-goal')?.value === ${JSON.stringify(sessionSentinel)}`,
        "original project draft restored after matching reauthentication",
      );

      const projectSentinel = "PROJECT-BOUND-UNSAVED-REVISION";
      await lifecycle.waitForCondition(
        `document.querySelector('[data-work-revision-composer]') !== null`,
        "project-bound revision editor",
      );
      await lifecycle.setFormControlValue(
        'textarea[name="work-revision-goal"]',
        projectSentinel,
      );
      selectFixtureActiveProject(
        fixture.writable_database_path,
        fixture.manifest.workspace_id,
        fixture.manifest.project_id,
      );
      await lifecycle.evaluateBoolean(
        `(() => { window.dispatchEvent(new Event('focus')); return true; })()`,
      );
      await lifecycle.waitForCondition(
        `document.querySelector('[data-work-revision-composer]') !== null && document.querySelector('#work-revision-goal')?.value === ${JSON.stringify(projectSentinel)} && document.querySelector('[data-work-revision-action="save"]')?.disabled === false`,
        "unchanged A editor survives unrelated project selection",
      );
      await lifecycle.waitForRequestQuiet();
      selectFixtureActiveProject(
        fixture.writable_database_path,
        fixture.manifest.workspace_id,
        firstWorkProjectId,
      );
      await lifecycle.evaluateBoolean(`(() => { window.dispatchEvent(new Event('focus')); return true; })()`);
      await lifecycle.waitForCondition(`document.querySelector('#work-revision-goal')?.value === ${JSON.stringify(projectSentinel)}`, "A draft survives A B A");
      await lifecycle.evaluateBoolean(`(() => { document.querySelector('[data-work-revision-action="cancel"]').click(); return true; })()`);
      await lifecycle.waitForCondition(
        `document.querySelector('[data-work-revision-action="open"]') !== null && document.querySelector('[data-delegated-work-action="start"][data-augnes-primary-action="start-codex-work"]:not(:disabled)') !== null && document.querySelector('[data-work-revision-composer]') === null && !document.body.textContent.includes(${JSON.stringify(projectSentinel)})`,
        "explicit cancellation discards preserved draft without changing saved work",
      );
      const staleInitialization = await lifecycle.evaluateJson(`(async () => {
        const response = await fetch('/api/vnext/operator/semantic-review', { cache: 'no-store', headers: { 'Augnes-Project-Id': new URL(location.href).searchParams.get('project_id') } });
        const body = await response.json();
        return body.work_initialization;
      })()`);
      const revisionViewports = [
        [1440, 1000],
        [1280, 900],
        [768, 1024],
        [430, 932],
        [390, 844],
      ];
      for (const [width, height] of revisionViewports) {
        await lifecycle.cdp().send("Emulation.setDeviceMetricsOverride", {
          width,
          height,
          deviceScaleFactor: 1,
          mobile: width < 600,
        });
        await assertNativeViewportFit(lifecycle, { width, height, mobile: width < 600, deviceScaleFactor: 1 }, "revision-summary");
        const summaryMetrics = await lifecycle.evaluateJson(`(() => {
          const revise = document.querySelector('[data-work-revision-action="open"]');
          const start = document.querySelector('[data-delegated-work-action="start"]');
          const primary = [...document.querySelectorAll('[data-augnes-primary-action]')]
            .filter((entry) => entry.getBoundingClientRect().width > 0);
          return {
            width: window.innerWidth,
            no_overflow: document.documentElement.scrollWidth <= window.innerWidth + 1,
            revise_height: revise?.getBoundingClientRect().height ?? 0,
            start_height: start?.getBoundingClientRect().height ?? 0,
            primary_count: primary.length,
            revision_visible: Boolean(revise),
            start_enabled: start instanceof HTMLButtonElement && !start.disabled
          };
        })()`);
        assert.equal(summaryMetrics.width, width);
        assert.equal(summaryMetrics.no_overflow, true);
        assert.equal(summaryMetrics.revise_height >= 44, true);
        assert.equal(summaryMetrics.start_height >= 44, true);
        assert.equal(summaryMetrics.primary_count, 1);
        assert.equal(summaryMetrics.revision_visible, true);
        assert.equal(summaryMetrics.start_enabled, true);
      }
      await lifecycle.cdp().send("Page.bringToFront");
      assert.equal(
        await lifecycle.evaluateBoolean(`(() => {
          const button = document.querySelector('[data-work-revision-action="open"]');
          if (!button) return false;
          button.click(); return true;
        })()`),
        true,
      );
      await lifecycle.waitForCondition(
        `document.activeElement?.id === 'work-revision-goal' && document.querySelector('[data-delegated-work-action="start"]') === null`,
        "revision editor focus",
      );
      await lifecycle.evaluateBoolean(`(() => { document.querySelector('[data-selected-work-sources]').open = true; return true; })()`);
      for (const [width, height] of revisionViewports) {
        await lifecycle.cdp().send("Emulation.setDeviceMetricsOverride", {
          width,
          height,
          deviceScaleFactor: 1,
          mobile: width < 600,
        });
        await assertNativeViewportFit(lifecycle, { width, height, mobile: width < 600, deviceScaleFactor: 1 }, "revision-editor");
        const editorMetrics = await lifecycle.evaluateJson(`(() => {
          const save = document.querySelector('[data-work-revision-action="save"]');
          const cancel = document.querySelector('[data-work-revision-action="cancel"]');
          const primary = [...document.querySelectorAll('[data-augnes-primary-action]')]
            .filter((entry) => entry.getBoundingClientRect().width > 0);
          return {
            save_height: save?.getBoundingClientRect().height ?? 0,
            cancel_height: cancel?.getBoundingClientRect().height ?? 0,
            primary_count: primary.length,
            keyboard_order: Boolean(save && cancel && (save.compareDocumentPosition(cancel) & Node.DOCUMENT_POSITION_FOLLOWING))
          };
        })()`);
        assert.equal(editorMetrics.save_height >= 44, true);
        assert.equal(editorMetrics.cancel_height >= 44, true);
        assert.equal(editorMetrics.primary_count, 1);
        assert.equal(editorMetrics.keyboard_order, true);
      }
      await lifecycle.cdp().send("Emulation.setDeviceMetricsOverride", {
        width: 1440,
        height: 1000,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await lifecycle.navigate(
        `${appOrigin}/workbench/semantic-review?revision-viewport-return=1#first-work`,
      );
      await lifecycle.waitForCondition(
        `document.querySelector('[data-work-revision-action="open"]') !== null`,
        "revision summary restored after viewport checks",
      );
      result.work_revision_browser_viewports = true;
      completeDetailedField("work_revision_browser_viewports");
      assert.equal(
        await lifecycle.evaluateBoolean(
          `!/(TaskContextPacket|packet fingerprint|work_definition_revision|pre_execution_user_revision|session id|revision compiler)/i.test(document.body.innerText)`,
        ),
        true,
      );
      result.work_revision_no_protocol_leakage = true;
      completeDetailedField("work_revision_no_protocol_leakage");
      const exactReplay = await lifecycle.evaluateJson(`(async () => {
        const read = await fetch('/api/vnext/operator/semantic-review', { cache: 'no-store', headers: { 'Augnes-Project-Id': new URL(location.href).searchParams.get('project_id') } });
        const current = (await read.json()).work_initialization;
        const eligibility = current.revision_eligibility;
        const response = await fetch('/api/vnext/operator/project-continuity', {
          method: 'POST', headers: { 'content-type': 'application/json', 'Augnes-Project-Id': new URL(location.href).searchParams.get('project_id') },
          body: JSON.stringify({
            action: 'revise_pre_execution_project_work',
            workspace_id: eligibility.workspace_id,
            project_id: eligibility.project_id,
            expected_active_project_id: eligibility.active_project_id,
            expected_active_selection_revision: eligibility.active_selection_revision,
            expected_current_packet_id: eligibility.current_packet_id,
            expected_current_packet_fingerprint: eligibility.current_packet_fingerprint,
            expected_current_lineage_kind: eligibility.current_lineage_kind,
            ...current.current_work
          })
        });
        return { status: response.status, body: await response.json(), current };
      })()`);
      assert.equal(exactReplay.status, 200);
      assert.equal(exactReplay.body.status, "exact_replay");
      assert.equal(exactReplay.body.run_created, false);
      assert.equal(exactReplay.body.execution_started, false);
      assert.equal(
        readFirstWorkState(
          fixture.writable_database_path,
          firstWorkProjectId,
        ).packets,
        2,
      );
      result.work_revision_append_only_and_replay = true;
      completeDetailedField("work_revision_append_only_and_replay");
      result.work_revision_saved_without_execution = true;
      completeDetailedField("work_revision_saved_without_execution");

      // P1.5: explicitly exclude the note, then find it from saved history and
      // deliberately reselect through the real UI/comparison/revision route.
      const recallDb = new Database(fixture.writable_database_path, { readonly: true, fileMustExist: true });
      const historicalNotePackets = recallDb.prepare("SELECT record_id, payload_json FROM vnext_core_records WHERE project_id = ? AND record_kind = 'task_context_packet' ORDER BY record_id").all(firstWorkProjectId);
      try {
        await lifecycle.evaluateBoolean(`(() => { document.querySelector('[data-work-revision-action="open"]').click(); return true; })()`);
        await lifecycle.waitForCondition(`document.querySelector('[data-selected-source-action="exclude"]') !== null`, "saved selected note available for exclusion");
        await lifecycle.evaluateBoolean(`(() => {
          document.querySelector('[data-selected-work-sources]').open = true;
          document.querySelector('[data-selected-source-action="exclude"]').click(); return true;
        })()`);
        await lifecycle.evaluateBoolean(`(() => { document.querySelector('[data-selected-source-action="compare"]').click(); return true; })()`);
        await lifecycle.waitForCondition(`document.querySelector('[data-selected-work-sources] [role="status"]')?.textContent.includes('0 selected') === true`, "explicit exclusion compared");
        await lifecycle.evaluateBoolean(`(() => { document.querySelector('[data-work-revision-composer] form').requestSubmit(); return true; })()`);
        await lifecycle.waitForCondition(`document.querySelector('[data-work-revision-composer]') === null`, "explicit note exclusion saved");
        assert.equal(readFirstWorkState(fixture.writable_database_path, firstWorkProjectId).packets, 3);
        const excludedInitialization = await lifecycle.evaluateJson(`(async () => {
          const response = await fetch('/api/vnext/operator/semantic-review', { cache: 'no-store', headers: { 'Augnes-Project-Id': new URL(location.href).searchParams.get('project_id') } });
          return (await response.json()).work_initialization;
        })()`);
        assert.deepEqual(excludedInitialization.selected_source_context ?? [], []);
        await lifecycle.evaluateBoolean(`(() => { document.querySelector('[data-work-revision-action="open"]').click(); return true; })()`);
        await lifecycle.waitForCondition(`document.querySelector('[data-retained-work-sources]') !== null`, "retained note search in existing revision form");
        await lifecycle.evaluateBoolean(`(() => {
          document.querySelector('[data-selected-work-sources]').open = true;
          document.querySelector('[data-retained-work-sources]').open = true; return true;
        })()`);
        await lifecycle.setFormControlValue('#retained-source-query', 'conversation');
        await lifecycle.waitForCondition(`document.querySelector('[data-retained-source-action="search"]:not(:disabled)') !== null`, "retained source query ready");
        const beforeLookup = recallDb.serialize();
        await lifecycle.evaluateBoolean(`(() => { document.querySelector('[data-retained-source-action="search"]').click(); return true; })()`);
        await lifecycle.waitForCondition(`document.querySelector('[data-retained-source-results]') !== null || document.querySelector('[data-retained-work-sources] [role="alert"]') !== null`, "retained source lookup answered");
        const lookupView = await lifecycle.evaluateJson(`(() => ({
          error: document.querySelector('[data-retained-work-sources] [role="alert"]')?.textContent ?? null,
          historical_note: document.querySelector('[data-retained-source-results]')?.textContent.includes('Historical — not selected in current work') === true,
          query: document.querySelector('#retained-source-query')?.value
        }))()`);
        assert.equal(lookupView.error, null, JSON.stringify(lookupView));
        assert.equal(lookupView.historical_note, true, JSON.stringify(lookupView));
        assert(beforeLookup.equals(recallDb.serialize()), "Historical lookup writes nothing and does not reselect notes");
        assert.equal(await lifecycle.evaluateBoolean(`document.querySelector('[data-selected-source-action="exclude"]') === null`), true);
        for (const [width, height] of revisionViewports) {
          await lifecycle.cdp().send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 600 });
          await assertNativeViewportFit(lifecycle, { width, height, mobile: width < 600, deviceScaleFactor: 1 }, "retained-source-editor");
          assert.equal(await lifecycle.evaluateBoolean(`document.querySelector('[data-retained-source-results]')?.textContent.includes(${JSON.stringify(selectedCorrection)}) === true`), true);
        }
        const staleLookup = await lifecycle.evaluateJson(`(async () => {
          const old = ${JSON.stringify(staleInitialization)};
          const response = await fetch('/api/vnext/operator/project-continuity', {
            method: 'POST', headers: { 'content-type': 'application/json', 'Augnes-Project-Id': new URL(location.href).searchParams.get('project_id') },
            body: JSON.stringify({ action: 'lookup_retained_work_sources', query: 'conversation',
              expected_active_project_id: old.active_project_id, expected_active_selection_revision: old.active_selection_revision,
              expected_current_packet_id: old.current_packet.packet_id, expected_current_packet_fingerprint: old.current_packet.packet_fingerprint })
          });
          return { status: response.status, body: await response.json() };
        })()`);
        assert.equal(staleLookup.status, 409);
        assert.equal(staleLookup.body.error_code, 'work_revision_current_packet_changed');
        assert(beforeLookup.equals(recallDb.serialize()), "Stale historical lookup refuses without writes");
        await lifecycle.evaluateBoolean(`(() => { document.querySelector('[data-retained-source-action="select"]').click(); return true; })()`);
        await lifecycle.waitForCondition(`document.querySelector('[data-selected-source-action="exclude"]') !== null && document.querySelector('[data-work-revision-action="save"]')?.disabled === true`, "historical selection requires fresh comparison");
        await lifecycle.evaluateBoolean(`(() => { document.querySelector('[data-selected-source-action="compare"]').click(); return true; })()`);
        await lifecycle.waitForCondition(`document.querySelector('[data-selected-work-sources] > [role="status"]')?.textContent.includes('1 selected') === true`, "reselected history compared against current work");
        assert(beforeLookup.equals(recallDb.serialize()), "Reselection comparison remains zero-write");
        await lifecycle.evaluateBoolean(`(() => { document.querySelector('[data-work-revision-composer] form').requestSubmit(); return true; })()`);
        await lifecycle.waitForCondition(`document.querySelector('[data-work-revision-composer]') === null`, "reselected historical note saved by existing writer");
        const recalledReadback = await lifecycle.evaluateJson(`(async () => {
          const response = await fetch('/api/vnext/operator/semantic-review', { cache: 'no-store', headers: { 'Augnes-Project-Id': new URL(location.href).searchParams.get('project_id') } });
          return (await response.json()).work_initialization.selected_source_context;
        })()`);
        assert.deepEqual(recalledReadback, selectedReadback, "Original excerpt identity, provenance, chronology and conditions survive actual reselection");
        assert.equal(readFirstWorkState(fixture.writable_database_path, firstWorkProjectId).packets, 4);
        assert.deepEqual(recallDb.prepare("SELECT record_id, payload_json FROM vnext_core_records WHERE project_id = ? AND record_kind = 'task_context_packet' ORDER BY record_id").all(firstWorkProjectId).filter((row) => historicalNotePackets.some((prior) => prior.record_id === row.record_id)), historicalNotePackets);
      } finally { recallDb.close(); }

      await lifecycle.navigate(`${appOrigin}/`);
      await lifecycle.waitForCondition(
        `document.querySelector('[data-blank-state="v0.1"]')?.textContent?.includes(${JSON.stringify(firstRevisionGoal)}) === true && document.querySelector('[data-blank-state-focus="first_work_not_defined"]') === null`,
        "Project Home revised work goal",
      );
      const guideGoal = await lifecycle.evaluateJson(`(async () => {
        const response = await fetch('/api/augnes/read/guide-brief?scope=project%3Aaugnes', {
          headers: { 'x-augnes-local-readonly': 'guide-brief-v0.2' }, cache: 'no-store'
        });
        const body = await response.json();
        return {
          coordinate: body.coordinate?.goal,
          chatgpt: body.projections?.chatgpt?.goal,
          codex: body.projections?.codex?.current_goal,
          workplane: body.projections?.ai_workplane?.current_goal
        };
      })()`);
      assert.deepEqual(new Set(Object.values(guideGoal)), new Set([firstRevisionGoal]));
      result.first_work_goal_cross_surface = true;
      completeDetailedField("first_work_goal_cross_surface");
      await lifecycle.navigate(`${appOrigin}/workbench/semantic-review`);
      await lifecycle.waitForCondition(
        `document.querySelector('[data-delegated-work-action="start"]:not(:disabled)') !== null`,
        "separate first-work host start action",
      );
      // Explicit identity is independent of wording: prepare a different task
      // with the same definition, then the existing revision/Start cases continue.
      const beforeNewPreparation = readFirstWorkState(fixture.writable_database_path, firstWorkProjectId);
      const newWorkBasis = await lifecycle.evaluateJson(`(async () => (await (await fetch('/api/vnext/operator/project-continuity', { headers: { 'Augnes-Project-Id': new URL(location.href).searchParams.get('project_id') } })).json()).work_initialization)()`);
      await clickSelector(lifecycle, '[data-new-work-action="open"]');
      await lifecycle.waitForCondition(`document.querySelector('[data-new-work-composer]') !== null`, "different-task composer");
      await lifecycle.setFormControlValue('#new-work-goal', newWorkBasis.current_work.goal);
      await lifecycle.setFormControlValue('#new-work-success-criteria', newWorkBasis.current_work.success_criteria.join('\n'));
      await lifecycle.setFormControlValue('#new-work-non-goals', newWorkBasis.current_work.non_goals.join('\n'));
      await lifecycle.evaluateBoolean(`(() => { document.querySelector('[data-selected-work-sources]').open = true; return true; })()`);
      for (let i = 0; i < (newWorkBasis.selected_source_context ?? []).length; i++) {
        await lifecycle.evaluateBoolean(`(() => { document.querySelectorAll('[data-new-source-carry]')[${i}].click(); return true; })()`);
        await lifecycle.waitForCondition(`document.querySelectorAll('[data-new-source-carry]')[${i}].disabled`, "explicit selected note carry");
      }
      await clickSelector(lifecycle, '[data-selected-source-action="compare"]');
      await lifecycle.waitForCondition(`document.querySelector('[data-augnes-primary-action="preview-new-work"]:not(:disabled)') !== null`, "new-task compared selection");
      await clickSelector(lifecycle, '[data-augnes-primary-action="preview-new-work"]');
      await lifecycle.waitForCondition(`document.querySelector('[data-new-work-preview]') !== null`, "new-task preview");
      assert.deepEqual(readFirstWorkState(fixture.writable_database_path, firstWorkProjectId), beforeNewPreparation, "preview changes no preparation");
      for (const [width, height] of [[390, 844], [768, 1024], [1440, 1000]]) {
        await lifecycle.cdp().send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 600 });
        await assertNativeViewportFit(lifecycle, { width, height, mobile: width < 600, deviceScaleFactor: 1 }, "new-task-preparation");
        assert.equal(await lifecycle.evaluateBoolean(`document.querySelector('[data-new-work-preview]').textContent.includes('not marked complete')`), true);
      }
      await clickSelector(lifecycle, '[data-new-work-action="save"]');
      await lifecycle.waitForCondition(`document.querySelector('[data-previous-preparation]') !== null && document.querySelector('[data-current-work-definition-phase="pre_execution"]') !== null`, "new task saved without execution");
      const afterNewPreparation = await lifecycle.evaluateJson(`(async () => (await (await fetch('/api/vnext/operator/project-continuity', { headers: { 'Augnes-Project-Id': new URL(location.href).searchParams.get('project_id') } })).json()).work_initialization)()`);
      assert.equal(afterNewPreparation.state, 'defined_new_task');
      assert.equal(afterNewPreparation.current_packet.lineage_kind, 'pre_execution_new_task');
      assert.notEqual(afterNewPreparation.current_packet.packet_fingerprint, newWorkBasis.current_packet.packet_fingerprint);
      assert.deepEqual(afterNewPreparation.current_work, newWorkBasis.current_work);
      assert.deepEqual(afterNewPreparation.selected_source_context, newWorkBasis.selected_source_context);
      assert.equal(afterNewPreparation.previous_preparation.marked_complete, false);
      assert.deepEqual(readFirstWorkState(fixture.writable_database_path, firstWorkProjectId), { ...beforeNewPreparation, packets: beforeNewPreparation.packets + 1 });
      await lifecycle.navigate(`${appOrigin}/workbench/semantic-review`);
      await lifecycle.waitForCondition(`document.querySelector('[data-previous-preparation]') !== null && document.querySelector('[data-work-revision-action="open"]') !== null`, "independently reopened new-task Browser");
      console.log(JSON.stringify({ new_work_browser_preview_save_reopen_viewports: 'pass', no_execution_created: true }));
      const staleRevisionTabOpen = await lifecycle.cdp().send("Runtime.evaluate", {
        expression: `(() => {
          window.__cux7StaleSubmitTab = window.open('/workbench/semantic-review?revision-stale-after-start=1', 'cux7-revision-stale-submit-tab');
          return Boolean(window.__cux7StaleSubmitTab);
        })()`,
        awaitPromise: true,
        returnByValue: true,
        userGesture: true,
      });
      assert.equal(staleRevisionTabOpen.exceptionDetails, undefined);
      assert.equal(staleRevisionTabOpen.result?.value, true);
      const sourceBindingTabOpen = await lifecycle.cdp().send(
        "Runtime.evaluate",
        {
          expression: `(() => {
            window.__cux7SourceBindingTab = window.open('/workbench/semantic-review?revision-source-binding=1', 'cux7-revision-source-binding-tab');
            return Boolean(window.__cux7SourceBindingTab);
          })()`,
          awaitPromise: true,
          returnByValue: true,
          userGesture: true,
        },
      );
      assert.equal(sourceBindingTabOpen.exceptionDetails, undefined);
      assert.equal(sourceBindingTabOpen.result?.value, true);
      await lifecycle.waitForCondition(
        `Boolean(document.querySelector('[data-work-revision-action="open"]') && window.__cux7StaleSubmitTab?.document.querySelector('[data-work-revision-action="open"]') && window.__cux7SourceBindingTab?.document.querySelector('[data-work-revision-action="open"]'))`,
        "revision tabs prepared from one exact source",
      );
      assert.equal(
        await lifecycle.evaluateBoolean(`(() => {
          const tab = window.__cux7StaleSubmitTab;
          const bindingTab = window.__cux7SourceBindingTab;
          const mainButton = document.querySelector('[data-work-revision-action="open"]');
          const tabButton = tab?.document.querySelector('[data-work-revision-action="open"]');
          const bindingButton = bindingTab?.document.querySelector('[data-work-revision-action="open"]');
          if (!(mainButton instanceof HTMLButtonElement) || !(tabButton instanceof tab.HTMLButtonElement) || !(bindingButton instanceof bindingTab.HTMLButtonElement)) return false;
          mainButton.click();
          tabButton.click();
          bindingButton.click();
          return true;
        })()`),
        true,
      );
      await lifecycle.waitForCondition(
        `Boolean(document.querySelector('[data-work-revision-composer]') && window.__cux7StaleSubmitTab?.document.querySelector('[data-work-revision-composer]') && window.__cux7SourceBindingTab?.document.querySelector('[data-work-revision-composer]'))`,
        "revision editors mounted from one exact source",
      );
      assert.equal(
        await lifecycle.evaluateBoolean(`(() => {
          const setValue = (tab, selector, value) => {
            const control = tab.document.querySelector(selector);
            if (!(control instanceof tab.HTMLTextAreaElement)) return false;
            const setter = Object.getOwnPropertyDescriptor(tab.HTMLTextAreaElement.prototype, 'value')?.set;
            setter?.call(control, value);
            control.dispatchEvent(new tab.Event('input', { bubbles: true }));
            return true;
          };
          const tab = window.__cux7StaleSubmitTab;
          for (const target of [window, tab]) {
            if (!setValue(target, 'textarea[name="work-revision-goal"]', ${JSON.stringify(revisedWorkGoal)})) return false;
            if (!setValue(target, 'textarea[name="work-revision-success-criteria"]', 'The explicit Start executes this exact revision')) return false;
            if (!setValue(target, 'textarea[name="work-revision-non-goals"]', 'Do not treat Save as execution')) return false;
          }
          return true;
        })()`),
        true,
      );
      await lifecycle.waitForCondition(
        `Boolean(document.querySelector('[data-work-revision-action="save"]:not(:disabled)') && window.__cux7StaleSubmitTab?.document.querySelector('[data-work-revision-action="save"]:not(:disabled)'))`,
        "identical stale-after-start revision requests ready",
      );
      await lifecycle.cdp().send("Page.bringToFront");
      assert.equal(
        await lifecycle.evaluateBoolean(`(() => {
          const originalFetch = window.fetch.bind(window);
          window.__cux7SecondRevisionRequestBody = null;
          window.fetch = async (...args) => {
            const url = String(args[0] ?? '');
            const method = String(args[1]?.method ?? 'GET').toUpperCase();
            if (url.includes('/api/vnext/operator/project-continuity') && method === 'POST') {
              window.__cux7SecondRevisionRequestBody = String(args[1]?.body ?? '');
            }
            return originalFetch(...args);
          };
          return true;
        })()`),
        true,
      );
      assert.equal(
        await lifecycle.evaluateBoolean(`(() => {
          const form = document.querySelector('[data-work-revision-composer] form');
          if (!(form instanceof HTMLFormElement)) return false;
          form.requestSubmit();
          return true;
        })()`),
        true,
      );
      await lifecycle.waitForCondition(
        `document.querySelector('[data-current-work-definition="read-only"][data-current-work-definition-phase="pre_execution"]')?.textContent?.includes(${JSON.stringify(revisedWorkGoal)}) === true`,
        "tab A second revision saved",
      );
      const identicalStaleRevisionRequestBody = await lifecycle.evaluateJson(
        `window.__cux7SecondRevisionRequestBody`,
      );
      assert.equal(typeof identicalStaleRevisionRequestBody, "string");
      assert.notEqual(identicalStaleRevisionRequestBody, "");
      const staleResponse = await lifecycle.evaluateJson(`(async () => {
        const eligibility = ${JSON.stringify(staleInitialization)}.revision_eligibility;
        const response = await fetch('/api/vnext/operator/project-continuity', {
          method: 'POST', headers: { 'content-type': 'application/json', 'Augnes-Project-Id': new URL(location.href).searchParams.get('project_id') },
          body: JSON.stringify({
            action: 'revise_pre_execution_project_work',
            workspace_id: eligibility.workspace_id,
            project_id: eligibility.project_id,
            expected_active_project_id: eligibility.active_project_id,
            expected_active_selection_revision: eligibility.active_selection_revision,
            expected_current_packet_id: eligibility.current_packet_id,
            expected_current_packet_fingerprint: eligibility.current_packet_fingerprint,
            expected_current_lineage_kind: eligibility.current_lineage_kind,
            goal: 'A stale tab must not overwrite the current revision',
            success_criteria: ['The stale compare-and-set is refused'],
            non_goals: []
          })
        });
        return { status: response.status, body: await response.json() };
      })()`);
      assert.equal(staleResponse.status, 409);
      assert.equal(
        staleResponse.body.error_code,
        "work_revision_current_packet_changed",
      );
      result.work_revision_stale_cas_refused = true;
      completeDetailedField("work_revision_stale_cas_refused");
      await lifecycle.evaluateBoolean(
        `(() => {
          const tab = window.__cux7SourceBindingTab;
          tab?.focus();
          tab?.dispatchEvent(new tab.Event('focus'));
          return true;
        })()`,
      );
      await lifecycle.waitForCondition(
        `Boolean(window.__cux7SourceBindingTab?.document.querySelector('[data-work-draft-conflict]') && window.__cux7SourceBindingTab.document.querySelector('[data-work-revision-action="save"]')?.disabled === true && window.__cux7SourceBindingTab.document.querySelector('textarea[name="work-revision-goal"]')?.value === ${JSON.stringify(firstRevisionGoal)} && window.__cux7SourceBindingTab.document.querySelector('[data-work-draft-current-goal]')?.textContent?.includes(${JSON.stringify(revisedWorkGoal)}) === true)`,
        "another-tab packet refresh retains draft and disables stale saving",
      );
      await lifecycle.evaluateBoolean(`(() => {
        const tab = window.__cux7SourceBindingTab;
        const discard = Array.from(tab.document.querySelectorAll('[data-work-draft-conflict] button')).find(button => button.textContent === 'Discard draft and view saved work');
        discard.click();
        return true;
      })()`);
      await lifecycle.waitForCondition(`window.__cux7SourceBindingTab?.document.querySelector('[data-work-revision-action="open"]') !== null`, "explicitly discarded draft exposes current saved work");
      assert.equal(
        await lifecycle.evaluateBoolean(`(() => {
          const tab = window.__cux7SourceBindingTab;
          const button = tab?.document.querySelector('[data-work-revision-action="open"]');
          if (!(button instanceof tab.HTMLButtonElement)) return false;
          button.click();
          return true;
        })()`),
        true,
      );
      await lifecycle.waitForCondition(
        `window.__cux7SourceBindingTab?.document.querySelector('textarea[name="work-revision-goal"]')?.value === ${JSON.stringify(revisedWorkGoal)}`,
        "fresh editor uses refreshed packet definition",
      );
      assert.equal(
        await lifecycle.evaluateBoolean(`(() => {
          const tab = window.__cux7SourceBindingTab;
          const goal = tab?.document.querySelector('textarea[name="work-revision-goal"]');
          const cancel = tab?.document.querySelector('[data-work-revision-action="cancel"]');
          if (!(goal instanceof tab.HTMLTextAreaElement) || !(cancel instanceof tab.HTMLButtonElement)) return false;
          if (goal.value === ${JSON.stringify(firstRevisionGoal)}) return false;
          cancel.click();
          return true;
        })()`),
        true,
      );
      await lifecycle.waitForRequestQuiet();
      await lifecycle.evaluateBoolean(
        `(() => { window.__cux7SourceBindingTab?.close(); return true; })()`,
      );
      await lifecycle.cdp().send("Page.bringToFront");
      await lifecycle.waitForCondition(
        `document.querySelector('[data-current-work-definition="read-only"][data-current-work-definition-phase="pre_execution"]')?.textContent?.includes(${JSON.stringify(revisedWorkGoal)}) === true && document.querySelector('[data-current-work-goal]')?.textContent?.includes(${JSON.stringify(firstRevisionGoal)}) === false && Boolean(window.__cux7StaleSubmitTab?.document.querySelector('[data-work-revision-composer]')) && document.querySelector('[data-delegated-work-action="start"]:not(:disabled)') !== null`,
        "tab A saved the exact revision while tab B remained stale",
      );
      assert.deepEqual(
        readFirstWorkState(fixture.writable_database_path, firstWorkProjectId),
        {
          packets: 6,
          receipts: 0,
          proposals: 0,
          decisions: 0,
          transitions: 0,
          semantic_state: 0,
          runs: 0,
        },
      );
      await saveBrowserExpectation(lifecycle, "satisfied", "P32_FORECAST_ONLY_PRESTART");
      const firstWorkStartResponse = lifecycle.responses.length;
      assert.equal(
        await lifecycle.evaluateBoolean(`(() => {
          const button = document.querySelector('[data-delegated-work-action="start"]');
          if (!(button instanceof HTMLButtonElement) || button.disabled) return false;
          button.click(); return true;
        })()`),
        true,
      );
      await lifecycle.waitForHostCondition(
        () =>
          lifecycle.responses.slice(firstWorkStartResponse).some(
            (entry) =>
              entry.path === "/api/vnext/operator/host-round-trip" &&
              entry.method === "POST" &&
              entry.status === 202,
          ),
        "first-work explicit start",
      );
      try {
        await lifecycle.waitForCondition(
          `document.querySelector('[data-current-work-definition="read-only"][data-current-work-definition-phase="current_context"]')?.textContent?.includes('Work definition') === true && document.querySelector('[data-current-work-definition="read-only"]')?.textContent?.includes('Unstarted work') === false && Boolean(window.__cux7StaleSubmitTab?.document.querySelector('[data-work-revision-composer]'))`,
          "queued revision work uses neutral definition label while stale tab remains mounted",
        );
      } catch (error) {
        // Read each term without navigation, refresh, private text or a new wait.
        try {
          console.log(JSON.stringify({ queued_revision_definition_terms: await lifecycle.evaluateJson(`(() => {
            const definition = document.querySelector('[data-current-work-definition="read-only"]');
            return {
              current_context_phase: definition?.getAttribute('data-current-work-definition-phase') === 'current_context',
              neutral_definition_text: definition?.textContent?.includes('Work definition') === true,
              unstarted_text_absent: definition?.textContent?.includes('Unstarted work') === false,
              stale_composer_mounted: Boolean(window.__cux7StaleSubmitTab?.document.querySelector('[data-work-revision-composer]')),
              main_revision_action_present: Boolean(document.querySelector('[data-work-revision-action="open"]')),
              main_revision_composer_mounted: Boolean(document.querySelector('[data-work-revision-composer]'))
            };
          })()`) }));
        } catch {
          console.log(JSON.stringify({ queued_revision_definition_terms: "capture_unavailable" }));
        }
        throw error;
      }
      assert.equal(
        await lifecycle.evaluateJson(`Boolean(document.querySelector('[data-work-revision-action="open"], [data-work-revision-composer]'))`),
        false,
        "The observing tab invalidates pre-execution editing on admission",
      );
      assert.equal(
        readFirstWorkState(fixture.writable_database_path, firstWorkProjectId).receipts,
        0,
        "Neutral definition and stale-tab checks complete before any result receipt exists",
      );
      const firstRun = await waitForLiveState(
        fixture.writable_database_path,
        firstWorkProjectId,
        "waiting_for_approval",
        LIVE_TIMEOUT_MS,
      );
      const liveRouteAfterStart = await lifecycle.evaluateJson(`(async () => {
        const response = await fetch('/api/vnext/operator/host-round-trip', { cache: 'no-store', headers: { 'Augnes-Project-Id': new URL(location.href).searchParams.get('project_id') } });
        return { status: response.status, body: await response.json() };
      })()`);
      assert.equal(
        liveRouteAfterStart.body?.delegated_work?.stage,
        "waiting_for_approval",
        `live route did not project the admitted revision run: ${JSON.stringify(liveRouteAfterStart)}`,
      );
      assert.equal(firstRun.packet_lineage_kind, "pre_execution_user_revision");
      assert.equal(firstRun.source_transition_receipt_id, null);
      assert.equal(firstRun.first_work_definition_id, null);
      assert.match(
        firstRun.work_definition_revision_id,
        /^work-definition-revision:5:/u,
      );
      const initialTurnStart = traceEntries(prepared.approval_trace_path).find(
        (entry) =>
          entry.kind === "received" && entry.value?.method === "turn/start",
      );
      assert.equal(initialTurnStart?.value.work_expectation_sentinel_present, false, "The actual rendered worker input excludes the expectation");
      assert.deepEqual(
        {
          guide_brief_section: initialTurnStart?.value.guide_brief_section,
          guide_brief_version_v0_2:
            initialTurnStart?.value.guide_brief_version_v0_2,
          task_context_packet_section:
            initialTurnStart?.value.task_context_packet_section,
          guide_before_task_context_packet:
            initialTurnStart?.value.guide_before_task_context_packet,
        },
        {
          guide_brief_section: true,
          guide_brief_version_v0_2: true,
          task_context_packet_section: true,
          guide_before_task_context_packet: true,
        },
      );
      await lifecycle.waitForCondition(
        `document.querySelector('[data-delegated-work-stage="waiting_for_approval"] [data-delegated-work-action="cancel"]:not(:disabled)') !== null && document.querySelector('[data-current-work-definition="read-only"][data-current-work-definition-phase="current_context"]')?.textContent?.includes('Unstarted work') === false && document.querySelector('[data-work-revision-action="open"]') === null`,
        "first-work admitted cancellation boundary",
      );
      const packetsBeforeStaleSubmit = readFirstWorkState(
        fixture.writable_database_path,
        firstWorkProjectId,
      ).packets;
      const staleSubmission = await lifecycle.evaluateJson(`(() => {
          const tab = window.__cux7StaleSubmitTab;
          if (!tab || tab.closed) return { submitted: false, reason: 'tab_unavailable' };
          const originalFetch = tab.fetch.bind(tab);
          const exactRequestBody = ${JSON.stringify(identicalStaleRevisionRequestBody)};
          tab.__cux7RevisionMutationResponse = null;
          tab.fetch = async (...args) => {
            const url = String(args[0] ?? '');
            const method = String(args[1]?.method ?? 'GET').toUpperCase();
            const requestArgs = url.includes('/api/vnext/operator/project-continuity') && method === 'POST'
              ? [args[0], { ...(args[1] ?? {}), body: exactRequestBody }]
              : args;
            const response = await originalFetch(...requestArgs);
            if (url.includes('/api/vnext/operator/project-continuity') && method === 'POST') {
              const body = await response.clone().json();
              tab.__cux7RevisionMutationResponse = { status: response.status, body };
            }
            return response;
          };
          tab.focus();
          const form = tab.document.querySelector('[data-work-revision-composer] form');
          if (!(form instanceof tab.HTMLFormElement)) {
            return {
              submitted: false,
              reason: 'form_unavailable',
              composer_present: Boolean(tab.document.querySelector('[data-work-revision-composer]')),
              definition_phase: tab.document.querySelector('[data-current-work-definition="read-only"]')?.getAttribute('data-current-work-definition-phase') ?? null,
              revision_action_present: Boolean(tab.document.querySelector('[data-work-revision-action="open"]'))
            };
          }
          form.requestSubmit();
          return { submitted: true, reason: null };
        })()`);
      assert.equal(
        staleSubmission.submitted,
        true,
        JSON.stringify(staleSubmission),
      );
      await lifecycle.waitForCondition(
        `window.__cux7StaleSubmitTab?.__cux7RevisionMutationResponse !== null`,
        "exact stale successor response observed after start",
      );
      await lifecycle.waitForCondition(
        `window.__cux7StaleSubmitTab?.document.querySelector('[data-work-draft-conflict]') !== null && window.__cux7StaleSubmitTab?.document.querySelector('[data-work-revision-action="save"]')?.disabled === true`,
        "stale revision draft retained and saving disabled after start refusal",
      );
      try {
        await lifecycle.waitForCondition(
          `window.__cux7StaleSubmitTab?.document.body.textContent.includes('Work started or blocking work history appeared before this revision was saved.') === true`,
          "stale revision refusal explanation settled",
        );
      } catch (error) {
        try {
          console.log(JSON.stringify({ stale_revision_refusal_terms: await lifecycle.evaluateJson(`(() => {
            const tab = window.__cux7StaleSubmitTab;
            return {
              response_status: tab?.__cux7RevisionMutationResponse?.status ?? null,
              execution_started_refusal: tab?.__cux7RevisionMutationResponse?.body?.error_code === 'work_revision_execution_started',
              composer_mounted: Boolean(tab?.document.querySelector('[data-work-revision-composer]')),
              refusal_copy_visible: tab?.document.body.textContent.includes('Work started or blocking work history appeared before this revision was saved.') === true
            };
          })()`) }));
        } catch {
          console.log(JSON.stringify({ stale_revision_refusal_terms: "capture_unavailable" }));
        }
        throw error;
      }
      const staleTabState = await lifecycle.evaluateJson(`(async () => {
        const tab = window.__cux7StaleSubmitTab;
        const response = tab.__cux7RevisionMutationResponse;
        const [reviewResponse, delegatedResponse] = await Promise.all([
          tab.fetch('/api/vnext/operator/semantic-review', { cache: 'no-store', headers: { 'Augnes-Project-Id': new URL(tab.location.href).searchParams.get('project_id') } }),
          tab.fetch('/api/vnext/operator/host-round-trip', { cache: 'no-store', headers: { 'Augnes-Project-Id': new URL(tab.location.href).searchParams.get('project_id') } })
        ]);
        const review = await reviewResponse.json();
        const delegated = await delegatedResponse.json();
        return {
          status: response?.status ?? null,
          error_code: response?.body?.error_code ?? null,
          composer_present: Boolean(tab.document.querySelector('[data-work-revision-composer]')),
          draft_save_disabled: tab.document.querySelector('[data-work-revision-action="save"]')?.disabled === true,
          revised_goal_visible: tab.document.querySelector('[data-work-draft-current-goal]')?.textContent?.includes(${JSON.stringify(revisedWorkGoal)}) === true,
          revision_action_present: Boolean(tab.document.querySelector('[data-work-revision-action="open"]')),
          refusal_copy_visible: tab.document.body.textContent.includes('Work started or blocking work history appeared before this revision was saved.'),
          success_copy_visible: tab.document.body.textContent.includes('Work definition revised. No execution has started.'),
          exact_source_goal: review.work_initialization?.current_work?.goal ?? null,
          exact_source_eligibility: review.work_initialization?.revision_eligibility?.status ?? null,
          exact_delegated_stage: delegated.delegated_work?.stage ?? null
        };
      })()`);
      assert.deepEqual(staleTabState, {
        status: 409,
        error_code: "work_revision_execution_started",
        composer_present: true,
        draft_save_disabled: true,
        revised_goal_visible: true,
        revision_action_present: false,
        refusal_copy_visible: true,
        success_copy_visible: false,
        exact_source_goal: revisedWorkGoal,
        exact_source_eligibility: "blocked_execution_started",
        exact_delegated_stage: "waiting_for_approval",
      });
      const staleAfterStart = await lifecycle.evaluateJson(`(() => {
        const response = window.__cux7StaleSubmitTab.__cux7RevisionMutationResponse;
        return {
          status: response.status,
          error_code: response.body?.error_code ?? null,
          has_run_created: Object.hasOwn(response.body ?? {}, 'run_created'),
          has_execution_started: Object.hasOwn(response.body ?? {}, 'execution_started')
        };
      })()`);
      assert.deepEqual(staleAfterStart, {
        status: 409,
        error_code: "work_revision_execution_started",
        has_run_created: false,
        has_execution_started: false,
      });
      assert.equal(
        readFirstWorkState(
          fixture.writable_database_path,
          firstWorkProjectId,
        ).packets,
        packetsBeforeStaleSubmit,
      );
      await lifecycle.waitForRequestQuiet();
      await lifecycle.evaluateBoolean(
        `(() => { window.__cux7StaleSubmitTab?.close(); return true; })()`,
      );
      result.work_revision_exact_successor_after_history_refused = true;
      completeDetailedField(
        "work_revision_exact_successor_after_history_refused",
      );
      result.work_revision_editor_source_bound = true;
      completeDetailedField("work_revision_editor_source_bound");
      result.work_revision_hidden_after_start = true;
      completeDetailedField("work_revision_hidden_after_start");
      result.work_revision_explicit_start_uses_revision = true;
      completeDetailedField("work_revision_explicit_start_uses_revision");
      result.first_work_explicit_start_admitted = true;
      completeDetailedField("first_work_explicit_start_admitted");
      assert.equal(
        await lifecycle.evaluateBoolean(`(() => {
          const button = document.querySelector('[data-delegated-work-stage="waiting_for_approval"] [data-delegated-work-action="cancel"]');
          if (!(button instanceof HTMLButtonElement) || button.disabled) return false;
          button.click(); return true;
        })()`),
        true,
      );
      const cancelledFirstRun = await waitForLiveState(
        fixture.writable_database_path,
        firstWorkProjectId,
        "cancelled",
        LIVE_TIMEOUT_MS,
      );
      assert.equal(cancelledFirstRun.run_ref, firstRun.run_ref);
      assert.equal(cancelledFirstRun.pending_approval, null);
      await lifecycle.navigate(
        `${appOrigin}/workbench/semantic-review?post-revision-terminal=1`,
      );
      await lifecycle.waitForCondition(
        `document.querySelector('[data-current-work-definition="read-only"][data-current-work-definition-phase="current_context"]')?.textContent?.includes('Work definition') === true && document.querySelector('[data-current-work-definition="read-only"]')?.textContent?.includes('Unstarted work') === false && document.querySelector('[data-work-revision-action="open"]') === null`,
        "terminal revision work uses neutral definition label",
      );
      result.work_revision_definition_label_truthful = true;
      completeDetailedField("work_revision_definition_label_truthful");
      const cancelledReceipt = directState(fixture.writable_database_path, firstWorkProjectId).latest_receipt;
      assert(cancelledReceipt);
      await lifecycle.navigate(`${appOrigin}/workbench/results/${cancelledReceipt.receipt_id.replace(":", "~")}`);
      await lifecycle.waitForCondition(`document.querySelector('[data-expectation-eligibility="not_observed"]') !== null`, "cancelled expectation remains unobserved");
      assert.equal(await lifecycle.evaluateBoolean(`document.querySelector('[data-expectation-comparison="mismatch"]') === null && document.querySelector('[data-expectation-action="report"]') === null`), true);
      await lifecycle.navigate("about:blank");
      await lifecycle.terminateRuntime();
    }, { request_quiet: false });

    selectFixtureActiveProject(fixture.writable_database_path, fixture.manifest.workspace_id, fixture.manifest.project_id);
    await lifecycle.restartRuntime(fixture.manifest.project_id);
    await lifecycle.navigate(`${appOrigin}/workbench/semantic-review`);
    assert.equal(await lifecycle.authenticate(), true);
    await lifecycle.waitForCondition(`document.querySelector('[data-current-work-definition]') !== null`, "primary project for native execution");
    rmSync(prepared.approval_trace_path, { force: true });

    let directAfter;
    await lifecycle.runPhase("direct_native_host_round_trip", async () => {
      await lifecycle.navigate(
        `${appOrigin}/projects/${encodeURIComponent(fixture.manifest.project_id)}`,
      );
      await lifecycle.waitForCondition(
        `document.querySelector('[data-blank-state="v0.1"]') !== null`,
        "native-host Project Home",
      );
      await activateProject(lifecycle);
      await lifecycle.waitForCondition(
        `Array.from(document.querySelectorAll('[data-blank-state="v0.1"][data-blank-state-active="true"][data-blank-state-project-management-hydrated="true"]')).some((entry) => entry.getBoundingClientRect().width > 0)`,
        "hydrated active native-host Project Home",
      );
      const managementShape = await lifecycle.evaluateJson(`(() => {
        const roots = Array.from(document.querySelectorAll('[data-blank-state="v0.1"]')).map((entry) => ({
          visible: entry.getBoundingClientRect().width > 0,
          active: entry.getAttribute('data-blank-state-active'),
          hydrated: entry.getAttribute('data-blank-state-project-management-hydrated'),
          presentation: entry.getAttribute('data-blank-state-presentation'),
          details_count: entry.querySelectorAll('details[data-blank-state-project-settings-recovery="true"]').length,
          options_count: entry.querySelectorAll('[data-blank-state-project-options="true"]').length,
          direct_host_count: entry.querySelectorAll('[data-direct-host-round-trip="v0.3"]').length
        }));
        return { roots };
      })()`);
      assert.equal(
        managementShape.roots.some(
          (entry) =>
            entry.visible &&
            entry.active === "true" &&
            entry.options_count === 1 &&
            entry.direct_host_count === 1,
        ),
        true,
        JSON.stringify(managementShape),
      );
      await openProjectOptions(lifecycle);
      await lifecycle.waitForCondition(
        `document.querySelector('[data-direct-host-round-trip="v0.3"] [data-direct-host-action="deterministic"]') !== null`,
        "deterministic direct-host action",
      );
      result.direct_host_project_home_active = true;
      completeDetailedField("direct_host_project_home_active");
      const actionShape = await lifecycle.evaluateJson(`(() => {
        const root = document.querySelector('[data-direct-host-round-trip="v0.3"]');
        const labels = root
          ? Array.from(root.querySelectorAll('button, a')).map((entry) => entry.textContent?.trim() ?? '')
          : [];
        return {
          action_present: Boolean(root),
          form_field_count: root?.querySelectorAll('input, textarea, select, [contenteditable="true"]').length ?? -1,
          start_button_count: root?.querySelectorAll('[data-direct-host-action="deterministic"]').length ?? -1,
          live_control_count: root?.querySelectorAll('[data-delegated-work-action], [data-live-host-action]').length ?? -1,
          copy_or_paste_action: labels.some((label) => /copy|paste/i.test(label)),
          retired_control_count: Array.from(document.querySelectorAll('button, a')).filter((entry) =>
            /copy taskcontextpacket|handoff capsule|core handoff|launch card|paste result|result report/i.test(entry.textContent ?? '')
          ).length,
          result_textarea_count: document.querySelectorAll('textarea[name*="result" i], textarea[data-result-report], [data-result-paste]').length
        };
      })()`);
      assert.deepEqual(actionShape, {
        action_present: true,
        form_field_count: 0,
        start_button_count: 1,
        live_control_count: 0,
        copy_or_paste_action: false,
        retired_control_count: 0,
        result_textarea_count: 0,
      });
      result.direct_host_no_copy_paste = true;
      completeDetailedField("direct_host_no_copy_paste");
      const before = directState(
        fixture.writable_database_path,
        fixture.manifest.project_id,
      );
      const requestStart = lifecycle.requests.length;
      const responseStart = lifecycle.responses.length;
      await clickSelector(lifecycle, '[data-direct-host-action="deterministic"]');
      await lifecycle.waitForHostCondition(
        () =>
          lifecycle.responses.slice(responseStart).some(
            (entry) =>
              entry.path === "/api/vnext/operator/host-round-trip" &&
              entry.method === "POST",
          ),
        "deterministic direct-host response",
      );
      const request = lifecycle.requests
        .slice(requestStart)
        .find(
          (entry) =>
            entry.path === "/api/vnext/operator/host-round-trip" &&
            entry.method === "POST",
        );
      assert.equal(request?.post_data, "{}");
      result.direct_host_request_body_empty = true;
      completeDetailedField("direct_host_request_body_empty");
      const response = lifecycle.responses.find(
        (entry) => entry.request_id === request?.request_id,
      );
      result.direct_host_status = response?.status ?? null;
      completeDetailedField("direct_host_status");
      if (response?.status !== 201) {
        const responseBody = response?.request_id
          ? await lifecycle
              .cdp()
              .send("Network.getResponseBody", {
                requestId: response.request_id,
              })
              .catch(() => ({ body: "unavailable" }))
          : { body: "missing" };
        assert.equal(
          response?.status,
          201,
          `deterministic_direct_host_refused:${responseBody.body}`,
        );
      }
      await lifecycle.waitForCondition(
        `document.querySelector('[data-direct-host-round-trip-status="completed"]') !== null && document.body.textContent.includes('Result saved')`,
        "deterministic result persisted",
      );
      directAfter = directState(
        fixture.writable_database_path,
        fixture.manifest.project_id,
      );
      assert.equal(directAfter.direct_receipts, before.direct_receipts + 1);
      assert.equal(directAfter.runs, before.runs + 1);
      assert.deepEqual(directAfter.semantic_authority_counts, {
        ...before.semantic_authority_counts,
        proposals: before.semantic_authority_counts.proposals + 1,
      });
      assert(directAfter.latest_receipt);
      assert(directAfter.packet);
      assert.equal(directAfter.latest_receipt.workspace_id, fixture.manifest.workspace_id);
      assert.equal(directAfter.latest_receipt.project_id, fixture.manifest.project_id);
      assert.equal(
        directAfter.latest_receipt.task_context_packet_ref?.external_id,
        fixture.manifest.packet_id,
      );
      assert.equal(
        directAfter.latest_receipt.task_context_packet_ref?.source_ref,
        fixture.manifest.packet_fingerprint,
      );
      assert.equal(
        directAfter.latest_receipt.work_ref?.external_id,
        typeof directAfter.packet.work_ref === "string"
          ? directAfter.packet.work_ref
          : directAfter.packet.work_ref?.external_id,
      );
      assert.equal(
        directAfter.latest_receipt.source_refs.some(
          (entry) =>
            entry.ref_type === "state_transition_receipt" &&
            entry.external_id === fixture.manifest.transition_receipt_id &&
            entry.source_ref === fixture.manifest.transition_receipt_fingerprint,
        ),
        true,
      );
      assert.equal(
        directAfter.latest_receipt.compatibility.external_refs.some(
          (entry) =>
            entry.ref_type === "task_definition" &&
            entry.external_id === `${fixture.manifest.packet_id}:task`,
        ),
        true,
      );
      assert.equal(
        directAfter.latest_receipt.compatibility.external_refs.some(
          (entry) =>
            entry.ref_type === "project_root_scope" &&
            entry.external_id === fixture.manifest.project_id &&
            /^sha256:[a-f0-9]{64}$/u.test(entry.source_ref ?? ""),
        ),
        true,
      );
      assert.equal(
        directAfter.latest_receipt.execution_environment.runtime_labels.includes(
          "interactive",
        ),
        true,
      );
      assert.equal(directAfter.latest_receipt.result_summary.outcome, "completed");
      assert.deepEqual(
        {
          raw_prompt_persisted:
            directAfter.latest_receipt.privacy_egress.raw_prompt_persisted,
          raw_output_persisted:
            directAfter.latest_receipt.privacy_egress.raw_output_persisted,
          raw_transcript_persisted:
            directAfter.latest_receipt.privacy_egress.raw_transcript_persisted,
          secret_material_persisted:
            directAfter.latest_receipt.privacy_egress.secret_material_persisted,
        },
        {
          raw_prompt_persisted: false,
          raw_output_persisted: false,
          raw_transcript_persisted: false,
          secret_material_persisted: false,
        },
      );
      for (const [key, value] of Object.entries(
        directAfter.latest_receipt.authority_summary,
      )) {
        if (key !== "notes") assert.equal(value, false, key);
      }
      assert.equal(
        JSON.stringify(directAfter.latest_receipt).includes(
          directAfter.normalized_root,
        ),
        false,
      );
      result.direct_host_receipt_persisted = true;
      completeDetailedField("direct_host_receipt_persisted");
      result.direct_host_packet_bound = true;
      completeDetailedField("direct_host_packet_bound");
      record("active_project_direct_host_round_trip_persists_exact_packet_receipt");
      record("direct_host_round_trip_has_zero_copy_paste_or_internal_id_input");
    });

    await lifecycle.runPhase("live_native_host_approval_lifecycle", async () => {
      const aiWorkplaneMountRequestStart = lifecycle.requests.length;
      await lifecycle.navigate(`${appOrigin}/workbench/semantic-review`);
      await lifecycle.waitForCondition(
        `document.querySelector('[data-delegated-work="delegated_work_projection.v0.1"]') !== null && document.querySelector('[data-current-work-definition="read-only"][data-current-work-definition-phase="current_context"]')?.textContent?.includes('Unstarted work') === false && document.querySelector('[data-work-revision-action="open"]') === null`,
        "live delegated work projection",
      );
      const initialReads = lifecycle.requests
        .slice(aiWorkplaneMountRequestStart)
        .filter(
        (entry) =>
          entry.path === "/api/vnext/operator/host-round-trip" &&
          entry.method === "GET",
      ).length;
      assert.equal(initialReads, 1);
      result.delegated_work_single_initial_read = true;
      completeDetailedField("delegated_work_single_initial_read");
      const liveRequestStart = lifecycle.requests.length;
      const responseStart = lifecycle.responses.length;
      await clickSelector(lifecycle, '[data-delegated-work-action="start"]');
      await lifecycle.waitForHostCondition(
        () =>
          lifecycle.responses.slice(responseStart).some(
            (entry) =>
              entry.path === "/api/vnext/operator/host-round-trip" &&
              entry.status === 202,
          ),
        "managed-live start",
      );
      const firstApproval = await waitForLiveState(
        fixture.writable_database_path,
        fixture.manifest.project_id,
        "waiting_for_approval",
        LIVE_TIMEOUT_MS,
      );
      assert(firstApproval.pending_approval);
      await lifecycle.waitForCondition(
        `document.querySelector('[data-delegated-work-stage="waiting_for_approval"] [data-delegated-work-action="approve-once"]:not(:disabled)') !== null && document.querySelector('[data-current-work-definition="read-only"][data-current-work-definition-phase="current_context"]')?.textContent?.includes('Unstarted work') === false`,
        "first approval control",
      );
      const pendingShape = await lifecycle.evaluateJson(`(() => {
        const root = document.querySelector('[data-delegated-work="delegated_work_projection.v0.1"]');
        return {
          form_field_count: root?.querySelectorAll('input, textarea, select, [contenteditable="true"]').length ?? -1,
          approval_present: document.querySelector('[data-delegated-work-approval="pending"]') !== null,
          approve_once_present: document.querySelector('[data-delegated-work-action="approve-once"]') !== null,
          polling: root?.getAttribute('data-delegated-work-polling') ?? null,
          primary_action_count: document.querySelectorAll('[data-ai-workplane-primary-action]').length,
          raw_protocol_visible: /jsonrpc|OPENAI_API_KEY/u.test(document.body.textContent ?? '')
        };
      })()`);
      assert.deepEqual(pendingShape, {
        form_field_count: 0,
        approval_present: true,
        approve_once_present: true,
        polling: "false",
        primary_action_count: 1,
        raw_protocol_visible: false,
      });
      result.live_codex_waiting_for_approval = true;
      completeDetailedField("live_codex_waiting_for_approval");
      result.project_home_current_run_visible = true;
      completeDetailedField("project_home_current_run_visible");
      const pollingCount = lifecycle.requests.filter(
        (entry) =>
          entry.path === "/api/vnext/operator/host-round-trip" &&
          entry.method === "GET",
      ).length;
      const pollingObservedAt = Date.now();
      await lifecycle.waitForHostCondition(
        () => Date.now() - pollingObservedAt >= 900,
        "approval polling observation",
        2_000,
      );
      assert.equal(
        lifecycle.requests.filter(
          (entry) =>
            entry.path === "/api/vnext/operator/host-round-trip" &&
            entry.method === "GET",
        ).length,
        pollingCount,
      );
      result.live_codex_untouched_approval_polling_stopped = true;
      completeDetailedField("live_codex_untouched_approval_polling_stopped");
      const turnStartsBefore = traceMethodCount(prepared.approval_trace_path, "turn/start");
      await lifecycle.navigate(`${appOrigin}/`);
      await lifecycle.waitForCondition(
        `document.querySelector('[data-delegated-work-summary="waiting_for_approval"]') !== null`,
        "Project Home managed-live resumption",
      );
      await lifecycle.navigate(`${appOrigin}/workbench/semantic-review`);
      await lifecycle.waitForCondition(
        `document.querySelector('[data-delegated-work-action="approve-once"]:not(:disabled)') !== null`,
        "same managed-live run after return",
      );
      assert.equal(traceMethodCount(prepared.approval_trace_path, "turn/start"), turnStartsBefore);
      assert.equal(
        readLatestLiveProjection(
          fixture.writable_database_path,
          fixture.manifest.project_id,
        ).run_ref,
        firstApproval.run_ref,
      );
      result.live_codex_leave_return_same_run = true;
      completeDetailedField("live_codex_leave_return_same_run");
      result.live_codex_leave_return_no_new_turn = true;
      completeDetailedField("live_codex_leave_return_no_new_turn");
      const firstApprovalResponseStart = lifecycle.responses.length;
      await clickSelector(lifecycle, '[data-delegated-work-action="approve-once"]');
      await lifecycle.waitForHostCondition(
        () =>
          lifecycle.responses.slice(firstApprovalResponseStart).some(
            (entry) =>
              entry.path === "/api/vnext/operator/host-round-trip" &&
              entry.method === "POST" &&
              entry.status === 200,
          ),
        "first approval response",
      );
      await waitForLiveState(
        fixture.writable_database_path,
        fixture.manifest.project_id,
        "running",
        LIVE_TIMEOUT_MS,
      );
      const runningAfterFirst = readLatestLiveProjection(
        fixture.writable_database_path,
        fixture.manifest.project_id,
      );
      assert.equal(runningAfterFirst.run_ref, firstApproval.run_ref);
      assert.equal(runningAfterFirst.pending_approval, null);
      assert.equal(
        runningAfterFirst.control_revision > firstApproval.control_revision,
        true,
      );
      await lifecycle.waitForCondition(
        `document.querySelector('[data-delegated-work-stage="working"]') !== null && document.querySelector('[data-delegated-work-stage="working"]')?.querySelectorAll('[data-augnes-primary-action]').length === 0 && document.querySelector('[data-current-work-definition="read-only"][data-current-work-definition-phase="current_context"]')?.textContent?.includes('Unstarted work') === false`,
        "managed-live working projection after first approval",
      );
      const turnStartsBeforeProgressVisit = traceMethodCount(
        prepared.approval_trace_path,
        "turn/start",
      );
      await lifecycle.navigate(`${appOrigin}/`);
      await lifecycle.waitForCondition(
        `document.querySelector('[data-blank-state="v0.1"]') !== null`,
        "Project Home while managed-live work continues",
      );
      await lifecycle.navigate(`${appOrigin}/workbench/semantic-review`);
      await lifecycle.waitForCondition(
        `document.querySelector('[data-delegated-work-stage="working"]') !== null`,
        "managed-live Workplane after progress visit",
      );
      assert.equal(
        traceMethodCount(prepared.approval_trace_path, "turn/start"),
        turnStartsBeforeProgressVisit,
      );
      result.live_codex_approved_once = true;
      completeDetailedField("live_codex_approved_once");
      writeFileSync(prepared.second_approval_release_path, "released\n", {
        mode: 0o600,
      });
      await waitForTraceEntry(
        prepared.approval_trace_path,
        (entry) =>
          entry.kind === "browser_release_observed" &&
          entry.value?.label === "browser_second_approval",
        "second approval release observation",
        30_000,
      );
      await waitForTraceEntry(
        prepared.approval_trace_path,
        (entry) =>
          entry.kind === "approval_emitted" &&
          entry.value?.approval_index === 2,
        "second approval emission",
        30_000,
      );
      const secondApproval = await waitForDistinctApproval(
        fixture.writable_database_path,
        fixture.manifest.project_id,
        firstApproval.pending_approval.approval_ref,
        LIVE_TIMEOUT_MS,
      );
      await lifecycle.waitForCondition(
        `document.querySelector('[data-delegated-work-stage="waiting_for_approval"] [data-delegated-work-action="approve-once"]:not(:disabled)') !== null`,
        "second approval control",
      );
      assert.notEqual(
        secondApproval.pending_approval.approval_ref,
        firstApproval.pending_approval.approval_ref,
      );
      assert.equal(secondApproval.run_ref, firstApproval.run_ref);
      assert.equal(
        secondApproval.control_revision > firstApproval.control_revision,
        true,
      );
      assert.equal(
        secondApproval.pending_approval.control_revision >
          firstApproval.pending_approval.control_revision,
        true,
      );
      result.live_codex_second_approval = true;
      completeDetailedField("live_codex_second_approval");
      result.ai_workplane_approval_refresh_count = 2;
      completeDetailedField("ai_workplane_approval_refresh_count");
      const secondApprovalResponseStart = lifecycle.responses.length;
      await clickSelector(lifecycle, '[data-delegated-work-action="approve-once"]');
      await lifecycle.waitForHostCondition(
        () =>
          lifecycle.responses.slice(secondApprovalResponseStart).some(
            (entry) =>
              entry.path === "/api/vnext/operator/host-round-trip" &&
              entry.method === "POST" &&
              entry.status === 200,
          ),
        "second approval response",
      );
      await waitForLiveState(
        fixture.writable_database_path,
        fixture.manifest.project_id,
        "running",
        LIVE_TIMEOUT_MS,
      );
      const runningAfterSecond = readLatestLiveProjection(
        fixture.writable_database_path,
        fixture.manifest.project_id,
      );
      assert.equal(runningAfterSecond.run_ref, firstApproval.run_ref);
      assert.equal(runningAfterSecond.pending_approval, null);
      assert.equal(
        runningAfterSecond.control_revision > secondApproval.control_revision,
        true,
      );
      writeFileSync(prepared.terminal_release_path, "released\n", {
        mode: 0o600,
      });
      await waitForLiveState(
        fixture.writable_database_path,
        fixture.manifest.project_id,
        "completed",
        LIVE_TIMEOUT_MS,
      );
      await lifecycle.waitForCondition(
        `document.querySelector('[data-delegated-work-stage="result_ready"] [data-ai-workplane-primary-action="review-result"]') !== null && document.querySelector('[data-current-work-definition="read-only"][data-current-work-definition-phase="current_context"]')?.textContent?.includes('Unstarted work') === false && document.querySelector('[data-work-revision-action="open"]') === null`,
        "managed-live terminal result",
        LIVE_TIMEOUT_MS,
      );
      const liveAfter = directState(
        fixture.writable_database_path,
        fixture.manifest.project_id,
      );
      assert.equal(liveAfter.direct_receipts, directAfter.direct_receipts + 1);
      assert.equal(liveAfter.runs, directAfter.runs + 1);
      assert.deepEqual(liveAfter.semantic_authority_counts, {
        ...directAfter.semantic_authority_counts,
        proposals: directAfter.semantic_authority_counts.proposals + 1,
      });
      assert(liveAfter.latest_receipt);
      assert.equal(liveAfter.latest_receipt.result_summary.outcome, "completed");
      assert.equal(liveAfter.latest_receipt.privacy_egress.egress_status, "occurred");
      assert.equal(liveAfter.latest_receipt.privacy_egress.raw_prompt_persisted, false);
      assert.equal(liveAfter.latest_receipt.privacy_egress.raw_transcript_persisted, false);
      assert.equal(liveAfter.latest_receipt.model_invocations.length, 0);
      assert.equal(
        JSON.stringify(liveAfter.latest_receipt).includes(
          liveAfter.normalized_root,
        ),
        false,
      );
      result.live_codex_status = "completed";
      completeDetailedField("live_codex_status");
      result.live_codex_receipt_persisted = true;
      completeDetailedField("live_codex_receipt_persisted");
      result.live_codex_no_internal_id_input = true;
      completeDetailedField("live_codex_no_internal_id_input");
      const liveRequests = lifecycle.requests
        .slice(liveRequestStart)
        .filter(
          (entry) =>
            entry.path === "/api/vnext/operator/host-round-trip" &&
            entry.method === "POST",
        );
      assert.equal(liveRequests.length, 3);
      assert.deepEqual(JSON.parse(liveRequests[0].post_data), {
        action: "start_live",
      });
      const approvalBodies = liveRequests
        .slice(1)
        .map((entry) => JSON.parse(entry.post_data));
      for (const body of approvalBodies) {
        assert.deepEqual(Object.keys(body).sort(), [
          "action",
          "approval_ref",
          "control_revision",
          "run_ref",
        ]);
        assert.equal(body.action, "approve_once");
        assert.equal(
          ["packet_json", "handoff_text", "result_text", "result_paste"].some(
            (key) => Object.hasOwn(body, key),
          ),
          false,
        );
      }
      assert.notEqual(
        approvalBodies[0].approval_ref,
        approvalBodies[1].approval_ref,
      );
      assert.equal(
        approvalBodies[1].control_revision > approvalBodies[0].control_revision,
        true,
      );
      const timing = readApprovalTiming(prepared.approval_trace_path);
      result.approval_barrier_timing = timing;
      completeDetailedField("approval_barrier_timing");
      const timeline = await lifecycle.evaluateJson(`(() => {
        const root = document.querySelector('[aria-label="Delegated Codex work progress"]');
        const text = root?.textContent ?? '';
        return {
          present: Boolean(root),
          result_saved: text.includes('Result saved'),
          private_material: /jsonrpc|OPENAI_API_KEY|raw command output|provider output/i.test(text),
          checkpoints: root?.querySelectorAll('[data-delegated-work-timeline-kind^="checkpoint_"]').length ?? 0,
          primary_action_count: document.querySelectorAll('[data-ai-workplane-primary-action]').length
        };
      })()`);
      assert.equal(timeline.present, true);
      assert.equal(timeline.result_saved, true);
      assert.equal(timeline.private_material, false);
      assert.equal(timeline.checkpoints >= 2, true);
      assert.equal(timeline.primary_action_count, 1);
      result.delegated_work_timeline_public_safe = true;
      completeDetailedField("delegated_work_timeline_public_safe");
      await lifecycle.navigate(`${appOrigin}/`);
      const expectedReviewHref = `/workbench/results/${liveAfter.latest_receipt.receipt_id.replace(":", "~")}?project_id=${encodeURIComponent(fixture.manifest.project_id)}`;
      await lifecycle.waitForCondition(
        `document.querySelector('[data-latest-run-result="completed"] [data-review-result-link="true"]')?.getAttribute('href') === ${JSON.stringify(expectedReviewHref)} && document.querySelector('[data-current-host-run]') === null && document.querySelector('[data-delegated-work-summary="result_ready"]') !== null`,
        "Project Home latest terminal result",
      );
      const latestResultShape = await lifecycle.evaluateJson(`(() => {
        const root = document.querySelector('[data-latest-run-result="completed"]');
        const visibleText = document.querySelector('[data-blank-state="v0.1"]')?.innerText ?? '';
        return {
          present: Boolean(root),
          href: root?.querySelector('[data-review-result-link="true"]')?.getAttribute('href') ?? '',
          has_summary: root?.textContent?.includes('The deterministic fake App Server completed the bounded live lifecycle.') ?? false,
          form_field_count: root?.querySelectorAll('input, textarea, select, [contenteditable="true"]').length ?? -1,
          primary_action_count: document.querySelectorAll('[data-blank-state-primary-action]').length,
          protocol_vocabulary_absent: !/(TaskContextPacket|RunReceipt|CriterionAssessment|EpisodeDeltaProposal|ReviewDecision|StateTransitionReceipt|packet fingerprint)/iu.test(visibleText)
        };
      })()`);
      assert.deepEqual(latestResultShape, {
        present: true,
        href: expectedReviewHref,
        has_summary: true,
        form_field_count: 0,
        primary_action_count: 1,
        protocol_vocabulary_absent: true,
      });
      result.project_home_latest_result_visible = true;
      completeDetailedField("project_home_latest_result_visible");
      record("active_project_live_codex_refreshes_two_approval_boundaries_and_persists_one_receipt");
      record("live_codex_product_path_uses_zero_copy_paste_or_internal_id_entry");
      record("project_home_distinguishes_latest_terminal_result_with_server_generated_review_link");
    });

    await lifecycle.runPhase("executed_reviewed_follow_up", async () => {
      const projectId = fixture.manifest.project_id;
      const db = new Database(fixture.writable_database_path, { readonly: true, fileMustExist: true });
      const historyRows = () => db.prepare("SELECT record_id, record_kind, payload_json FROM vnext_core_records WHERE project_id = ? ORDER BY record_id").all(projectId);
      try {
        const originalRows = historyRows();
        assert.equal(JSON.stringify(originalRows).includes(postResultCorrection), false);
        const before = readFirstWorkState(fixture.writable_database_path, projectId);
        const beforeRead = db.serialize();
        // The normal Project Home result link names the just-executed managed
        // native-host result. No proposal/result fixture is injected here.
        await clickSelector(lifecycle, '[data-review-result-link="true"]');
        await lifecycle.waitForCondition(`document.querySelector('[data-result-to-proposal-link="true"]') !== null && document.querySelector('[data-ai-workplane-guide="guide_brief.v0.2"][data-ai-workplane-guide-loading="false"]') !== null`, "executed result and GuideBrief are ready for review");
        await clickSelector(lifecycle, '[data-result-to-proposal-link="true"]');
        await lifecycle.waitForCondition(`document.querySelector('[data-vnext-operation-revision-form="v0.1"]') !== null && document.querySelector('[data-ai-workplane-guide="guide_brief.v0.2"][data-ai-workplane-guide-loading="false"]') !== null`, "post-result correction entry");
        assert(beforeRead.equals(db.serialize()), "Result and proposal navigation are zero-write");
        const sourcePath = await lifecycle.evaluateString("location.pathname");
        const sourceDetail = await lifecycle.evaluateJson(`(async () => {
          const id = decodeURIComponent(location.pathname.split('/').at(-1)).replace('~', ':');
          const response = await fetch('/api/vnext/operator/semantic-review?proposal_id=' + encodeURIComponent(id), { cache: 'no-store', headers: { 'Augnes-Project-Id': new URL(location.href).searchParams.get('project_id') } });
          return (await response.json()).proposal;
        })()`);
        assert.equal(sourceDetail.proposal.source_assessment.observed.execution.status, "completed");
        assert.equal(sourceDetail.proposal.source_assessment.comparison.task_success_status, "unknown");
        const sourceReceipt = originalRows.map((row) => JSON.parse(row.payload_json)).find((payload) => payload.receipt_id === sourceDetail.proposal.run_receipt_refs[0].external_id);
        assert(sourceReceipt);
        assert.equal(sourceReceipt.execution.status, "completed");
        assert.equal(await lifecycle.evaluateBoolean(`document.querySelector('[data-vnext-operation-revision-form]')?.querySelectorAll('input[name*="fingerprint"], input[name*="nonce"], input[name*="id"]').length === 0`), true);
        await lifecycle.setFormControlValue('[data-vnext-operation-revision-form] input', "Preserve the result's limits and review Y later");
        await lifecycle.setFormControlValue('[data-vnext-operation-revision-form] textarea', postResultCorrection);
        await lifecycle.setFormControlValue('[data-vnext-operation-revision-form] textarea', "The executed host result is bounded; this user correction does not verify untested conditions.", 1);
        await clickSelector(lifecycle, '[data-vnext-operation-revision-form] button[type="submit"]');
        await lifecycle.waitForCondition(`location.pathname !== ${JSON.stringify(sourcePath)} && document.querySelector('[data-vnext-candidate-accept-eligible="true"] [data-vnext-operator-decision-form]') !== null`, "source-bound immutable correction created");
        const revisionCounts = readFirstWorkState(fixture.writable_database_path, projectId);
        assert.deepEqual(revisionCounts, { ...before, proposals: before.proposals + 1 });
        const revisedDetail = await lifecycle.evaluateJson(`(async () => {
          const id = decodeURIComponent(location.pathname.split('/').at(-1)).replace('~', ':');
          const response = await fetch('/api/vnext/operator/semantic-review?proposal_id=' + encodeURIComponent(id), { cache: 'no-store', headers: { 'Augnes-Project-Id': new URL(location.href).searchParams.get('project_id') } });
          return (await response.json()).proposal;
        })()`);
        assert.deepEqual(revisedDetail.proposal.source_assessment, sourceDetail.proposal.source_assessment);
        assert.deepEqual(revisedDetail.proposal.observations, sourceDetail.proposal.observations);
        assert.deepEqual(revisedDetail.proposal.attestations, sourceDetail.proposal.attestations);
        assert.equal(revisedDetail.proposal.operation_revision.authored_by_ref.trust_class, "user_declaration");
        // P3.1: consume the authenticated revision on the normal screen. These
        // expected facts come from the predeclared correction and exact source,
        // not from wording generated after observing the UI.
        const revisionBinding = revisedDetail.proposal.operation_revision;
        const priorCandidate = sourceDetail.candidates.find((entry) => entry.candidate.candidate_id === revisionBinding.source.candidate_id);
        assert(priorCandidate);
        const comparison = '[data-selected-change-revision]';
        const beforeSelection = db.serialize();
        const screenContrast = await lifecycle.evaluateJson(`(() => {
          const element = document.querySelector(${JSON.stringify(comparison)});
          return {
            status: element?.getAttribute('data-selected-change-revision'),
            before: element?.querySelector('[data-revision-before]')?.textContent,
            after: element?.querySelector('[data-revision-after]')?.textContent,
            rationale: element?.querySelector('[data-revision-rationale]')?.textContent,
            source: element?.querySelector('[data-revision-source]')?.getAttribute('href'),
            observation: Boolean(element?.querySelector('[data-revision-source-lane="observation"]')),
            report: element?.querySelector('[data-revision-result-report]')?.textContent,
            in_closed_disclosure: Boolean(element?.closest('details:not([open])')),
            action_owner: document.querySelector('[data-selected-work-current-stage]')?.getAttribute('data-selected-work-primary-action-owner')
          };
        })()`);
        assert.equal(screenContrast.status, "partial");
        assert.equal(screenContrast.before, priorCandidate.candidate.proposed_state_summary);
        assert.equal(screenContrast.after, postResultCorrection);
        assert.equal(screenContrast.rationale, "The executed host result is bounded; this user correction does not verify untested conditions.");
        assert.equal(screenContrast.observation, true);
        assert(screenContrast.report.includes(sourceReceipt.result_summary.summary));
        assert.equal(screenContrast.in_closed_disclosure, false);
        const sourceLink = new URL(screenContrast.source, appOrigin);
        assert.equal(sourceLink.pathname, "/workbench/inspector");
        assert.equal(sourceLink.searchParams.get("record_id"), revisionBinding.source.proposal_id);
        assert.equal(sourceLink.searchParams.get("fingerprint"), revisionBinding.source.proposal_fingerprint);
        assert.equal(sourceLink.searchParams.get("project_id"), fixture.manifest.project_id);
        assert.equal(screenContrast.action_owner, "decision");
        assert.equal(await lifecycle.evaluateBoolean(`document.querySelector('#selected-work-decision [data-vnext-operator-decision-form]') !== null`), true);
        await lifecycle.setFormControlValue('[data-vnext-candidate-selector]', revisionBinding.source.candidate_id);
        await lifecycle.waitForCondition(`document.querySelector(${JSON.stringify(comparison)}) === null`, "earlier selection clears revised comparison");
        await lifecycle.setFormControlValue('[data-vnext-candidate-selector]', revisionBinding.revised_candidate.candidate_id);
        await lifecycle.waitForCondition(`document.querySelector('[data-revision-after]')?.textContent === ${JSON.stringify(postResultCorrection)}`, "exact revised selection restores comparison");
        for (const [width, height] of [[390, 844], [768, 1024], [1440, 1000]]) {
          await lifecycle.cdp().send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
          await assertNativeViewportFit(lifecycle, { width, height, mobile: false, deviceScaleFactor: 1 }, "revision-comparison");
          assert.equal(await lifecycle.evaluateBoolean(`document.querySelector('[data-revision-after]').scrollWidth <= document.querySelector('[data-revision-after]').clientWidth + 1`), true, `revision comparison fits ${width}px`);
        }
        assert(beforeSelection.equals(db.serialize()), "Reading and selecting the comparison create no decision, Transition or other record");
        const eligibleForm = '[data-vnext-candidate-accept-eligible="true"] [data-vnext-operator-decision-form]';
        await lifecycle.setFormControlValue(`${eligibleForm} select`, "accept");
        await lifecycle.setFormControlValue(`${eligibleForm} textarea`, "Accept only the corrected validation state. Y remains deferred; execution requires its separate action.");
        await clickSelector(lifecycle, `${eligibleForm} button[type="submit"]`);
        await lifecycle.waitForCondition(`document.querySelector('[data-vnext-transition-action="preview"]:not(:disabled)') !== null`, "reviewed correction awaits independent Transition");
        assert.equal(await lifecycle.evaluateString(`document.querySelector('[data-revision-after]')?.textContent`), postResultCorrection);
        assert.equal(await lifecycle.evaluateBoolean(`document.querySelector('#selected-work-decision [data-vnext-operator-decision-form]') === null && document.querySelector('[data-vnext-transition-action="apply"]') === null`), true, "Saved decision still requires the existing Transition workflow");
        assert.deepEqual(readFirstWorkState(fixture.writable_database_path, projectId), { ...revisionCounts, decisions: before.decisions + 1 });
        const previewBefore = db.serialize();
        await lifecycle.waitForCondition(`document.querySelector('[data-ai-workplane-guide="guide_brief.v0.2"][data-ai-workplane-guide-loading="false"]') !== null`, "GuideBrief settled before correction impact review");
        await clickSelector(lifecycle, '[data-vnext-transition-action="preview"]');
        await lifecycle.waitForCondition(`document.querySelector('[data-vnext-transition-step="preview"][data-vnext-transition-step-status="prepared"] input[type="checkbox"]:not(:disabled)') !== null`, "read-only correction impact preview");
        assert(previewBefore.equals(db.serialize()));
        await clickSelector(lifecycle, '[data-vnext-transition-step="preview"] input[type="checkbox"]');
        await lifecycle.waitForCondition(`document.querySelector('[data-vnext-transition-action="confirm"]:not(:disabled)') !== null`, "correction confirmation is enabled");
        await clickSelector(lifecycle, '[data-vnext-transition-action="confirm"]');
        await lifecycle.waitForCondition(`document.querySelector('[data-vnext-transition-step="confirmation"][data-vnext-transition-step-status="recorded"] input[type="checkbox"]:not(:disabled)') !== null`, "separate correction gate");
        assert.equal(readFirstWorkState(fixture.writable_database_path, projectId).transitions, before.transitions);
        await clickSelector(lifecycle, '[data-vnext-transition-step="confirmation"] input[type="checkbox"]');
        await lifecycle.waitForCondition(`document.querySelector('[data-vnext-transition-action="apply"]:not(:disabled)') !== null`, "reviewed correction application is enabled");
        await clickSelector(lifecycle, '[data-vnext-transition-action="apply"]');
        await lifecycle.waitForCondition(`document.querySelector('[data-selected-work-current-stage="project_updated"]') !== null`, "reviewed correction applied and later packet persisted");
        assert.equal(await lifecycle.evaluateString(`document.querySelector('[data-revision-after]')?.textContent`), postResultCorrection, "Application preserves the recorded comparison while lifecycle changes");
        await lifecycle.waitForCondition(`document.querySelector('[data-ai-workplane-guide="guide_brief.v0.2"][data-ai-workplane-guide-loading="false"]') !== null`, "GuideBrief settled after correction application");
        assert.deepEqual(readFirstWorkState(fixture.writable_database_path, projectId), { ...before, proposals: before.proposals + 1, decisions: before.decisions + 1, transitions: before.transitions + 1, semantic_state: before.semantic_state + 1, packets: before.packets + 1 });
        assert.deepEqual(historyRows().filter((row) => originalRows.some((prior) => prior.record_id === row.record_id)), originalRows);
        result.post_result_browser_correction = true;
        completeDetailedField("post_result_browser_correction");

        await lifecycle.restartRuntimePreservingBrowserSession(projectId);
        const freshDb = new Database(fixture.writable_database_path, { readonly: true, fileMustExist: true });
        let preparedPacket;
        try {
          const config = { enabled: true, workspace_id: fixture.manifest.workspace_id, project_id: projectId, operator_id: fixture.manifest.operator_id, database_path: fixture.writable_database_path };
          const beforePreparation = freshDb.serialize();
          const continuity = projectVNextOperatorPilotContinuityV01(freshDb, { config });
          const current = continuity.latest_compiled_packet;
          const admitted = await admitPersistedHostTaskContextPacketV01(freshDb, { config, packet_id: current.packet_id, packet_fingerprint: current.packet_fingerprint, evaluated_at: new Date().toISOString() });
          preparedPacket = admitted.packet;
          assert.deepEqual(preparedPacket.task, directAfter.packet.task);
          assert.deepEqual(preparedPacket.work_ref, directAfter.packet.work_ref);
          assert.equal(preparedPacket.selected_context.filter((entry) => entry.entry_kind === "accepted_state_ref" && entry.bounded_summary === postResultCorrection).length, 1);
          assert(beforePreparation.equals(freshDb.serialize()));
        } finally { freshDb.close(); }
        await lifecycle.navigate(`${appOrigin}/`);
        await lifecycle.waitForCondition(`document.querySelector('[data-blank-state-project-management-hydrated="true"]') !== null`, "reconstructed project preparation");
        await openProjectOptions(lifecycle);
        const nextResponseStart = lifecycle.responses.length;
        await clickSelector(lifecycle, '[data-direct-host-action="deterministic"]');
        await lifecycle.waitForHostCondition(() => lifecycle.responses.slice(nextResponseStart).some((entry) => entry.path === "/api/vnext/operator/host-round-trip" && entry.method === "POST" && entry.status === 201), "new prepared native-host execution");
        await lifecycle.waitForCondition(`document.querySelector('[data-direct-host-round-trip-status="completed"]') !== null`, "successor result persisted");
        const after = directState(fixture.writable_database_path, projectId);
        assert.equal(after.runs, before.runs + 1);
        assert.notEqual(after.latest_receipt.run_id, sourceReceipt.run_id);
        assert.equal(after.latest_receipt.task_context_packet_ref.external_id, preparedPacket.packet_id);
        assert.equal(after.latest_receipt.task_context_packet_ref.source_ref, preparedPacket.integrity.fingerprint);
        assert.equal(after.latest_receipt.source_refs.some((ref) => ref.ref_type === "state_transition_receipt" && ref.external_id !== fixture.manifest.transition_receipt_id), true);
        result.post_result_fresh_successor_execution = true;
        completeDetailedField("post_result_fresh_successor_execution");
        record("executed_result_user_correction_reaches_fresh_preparation_and_distinct_execution");
        const beforeNextWork = readFirstWorkState(fixture.writable_database_path, projectId);
        const retainedRows = historyRows();
        await lifecycle.navigate(`${appOrigin}/projects/${encodeURIComponent(projectId)}`);
        await lifecycle.waitForCondition(`document.querySelector('[data-review-result-link="true"]') !== null`, "latest result available");
        await lifecycle.evaluateBoolean(`(() => {
          const links = Array.from(document.querySelectorAll('[data-review-result-link="true"]'));
          if (links.some(link => link.getBoundingClientRect().width > 0)) return true;
          const details = links[0]?.closest('details');
          details?.querySelector('summary')?.click();
          return Boolean(details);
        })()`);
        await lifecycle.waitForCondition(`Array.from(document.querySelectorAll('[data-review-result-link="true"]')).some(link => link.getBoundingClientRect().width > 0)`, "visible result link after More context");
        await clickSelector(lifecycle, '[data-review-result-link="true"]');
        await lifecycle.waitForCondition(`document.querySelector('[data-result-work-action="open"]') !== null`, "result-to-next-work action");
        await clickSelector(lifecycle, '[data-result-work-action="open"]');
        await lifecycle.waitForCondition(`document.querySelector('#new-work-goal') !== null`, "receipt-bound next-work editor");
        const nextGoal = "Check calibration before reconsidering the untested warm condition";
        const nextJudgment = "Retain the bounded host observation. Revise the explanation: it does not establish warm behavior. Warm remains untested, not prohibited; defer judgment until calibration is available. This is an explicit user correction, not verified truth.";
        await lifecycle.setFormControlValue('#new-work-goal', nextGoal);
        await lifecycle.setFormControlValue('#new-work-success-criteria', 'Read the selected observation and preserve its applicability conditions');
        await lifecycle.setFormControlValue('#new-work-non-goals', 'Do not test warm behavior or accept semantic changes');
        await lifecycle.evaluateBoolean(`(() => { document.querySelector('[data-selected-work-sources]').open = true; return true; })()`);
        await clickSelector(lifecycle, '[data-new-source-carry]');
        await lifecycle.setFormControlValue('#selected-note-source', 'Explicit result review, revision 1');
        await lifecycle.setFormControlValue('#selected-note-provenance', 'user_declaration');
        await lifecycle.setFormControlValue('#selected-note-kind', 'Changed assumption / user correction');
        await lifecycle.setFormControlValue('#selected-note-text', nextJudgment);
        await clickSelector(lifecycle, '[data-selected-source-action="add"]');
        await lifecycle.setFormControlValue('#selected-note-source', 'Unrelated draft');
        await lifecycle.setFormControlValue('#selected-note-text', 'EXCLUDED_NEXT_WORK_NOTE: unrelated typography');
        await clickSelector(lifecycle, '[data-selected-source-action="add"]');
        await lifecycle.evaluateBoolean(`(() => { document.querySelectorAll('[data-selected-source-action="exclude"]')[2].click(); return true; })()`);
        await clickSelector(lifecycle, '[data-selected-source-action="compare"]');
        await lifecycle.waitForCondition(`document.querySelector('[data-selected-work-sources] [role="status"]')?.textContent.includes('2 selected')`, "explicit selected-material comparison");
        await clickSelector(lifecycle, '[data-augnes-primary-action="preview-new-work"]');
        await lifecycle.waitForCondition(`document.querySelector('[data-result-work-preview]') !== null`, "next-work review preview");
        assert.equal(await lifecycle.evaluateBoolean(`document.querySelector('[data-result-work-preview]').textContent.includes(${JSON.stringify(nextJudgment)})`), true);
        await clickSelector(lifecycle, '[data-result-work-action="edit"]');
        await lifecycle.waitForCondition(`document.querySelector('[data-result-work-preview]') === null && document.querySelector('#new-work-goal')?.value === ${JSON.stringify(nextGoal)} && document.querySelectorAll('[data-selected-source-action="exclude"]').length === 2`, "edit preserves the reviewed draft and selection");
        await clickSelector(lifecycle, '[data-augnes-primary-action="preview-new-work"]');
        await lifecycle.waitForCondition(`document.querySelector('[data-result-work-preview]')?.textContent.includes(${JSON.stringify(nextJudgment)})`, "revised preview retains the correction");
        for (const [width, height] of [[390, 844], [768, 1024], [1440, 1000]]) {
          await lifecycle.cdp().send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 600 });
          await assertNativeViewportFit(lifecycle, { width, height, mobile: width < 600, deviceScaleFactor: 1 }, "result-preparation");
        }
        assert.deepEqual(readFirstWorkState(fixture.writable_database_path, projectId), beforeNextWork);
        await clickSelector(lifecycle, '[data-result-work-action="save"]');
        await lifecycle.waitForCondition(`document.querySelector('[data-result-work-saved]') !== null`, "receipt-backed next work saved");
        assert.deepEqual(readFirstWorkState(fixture.writable_database_path, projectId), { ...beforeNextWork, packets: beforeNextWork.packets + 1 });
        for (const row of retainedRows) assert.deepEqual(historyRows().find(value => value.record_id === row.record_id), row);
        const fresh = new Database(fixture.writable_database_path, { readonly: true, fileMustExist: true });
        try {
          const initialization = readProjectWorkInitializationV01(fresh, { workspace_id: fixture.manifest.workspace_id, project_id: projectId });
          assert.equal(initialization.current_work.goal, nextGoal);
          const strictEligibility = readProjectWorkRevisionEligibilityStrictV01(fresh, { workspace_id: fixture.manifest.workspace_id, project_id: projectId });
          assert.equal(strictEligibility.eligible, true, JSON.stringify(strictEligibility));
          assert.equal(initialization.revision_eligibility.eligible, true, JSON.stringify(initialization.revision_eligibility));
          assert.equal(initialization.selected_source_context.length, 2);
          assert(initialization.selected_source_context.some(entry => entry.bounded_summary === nextJudgment && entry.trust_class === "user_declaration" && entry.currentness.status === "unknown"));
          assert(!JSON.stringify(initialization.selected_source_context).includes('EXCLUDED_NEXT_WORK_NOTE'));
        } finally { fresh.close(); }
        await clickSelector(lifecycle, '[data-result-work-saved] a');
        await lifecycle.waitForCondition(`document.querySelector('[data-current-work-goal]')?.textContent === ${JSON.stringify(nextGoal)} && document.querySelectorAll('[data-current-work-source-text]').length === 2`, "fresh current-work source consumer");
        assert.equal(await lifecycle.evaluateBoolean(`document.querySelector('[data-current-work-sources]').textContent.includes(${JSON.stringify(nextJudgment)})`), true);
        // Reopen B only after its first save and a fresh navigation. This is
        // the same-task editor, not the unsaved result composer above.
        const savedBRows = historyRows();
        const savedBPacket = savedBRows.filter(row => row.record_kind === "task_context_packet").map(row => JSON.parse(row.payload_json)).find(packet => packet.task.goal === nextGoal);
        // This UI authors fresh ordinary work. Historical finite packets keep
        // their separate predecessor-writer coverage in durable-work-resumption.
        assert.equal(savedBPacket?.expires_at, null, "Fresh ordinary successor work is durable");
        assert.equal(savedBPacket.capability_grant, null, "Saving work does not renew execution authority");
        await lifecycle.waitForCondition(`document.querySelector('[data-work-revision-action="open"]') !== null`, "saved successor revision action");
        assert.equal(await lifecycle.evaluateBoolean(`document.querySelector('[data-new-work-action="open"]') === null`), true);
        await clickSelector(lifecycle, '[data-work-revision-action="open"]');
        await lifecycle.waitForCondition(`document.querySelector('#work-revision-goal')?.value === ${JSON.stringify(nextGoal)}`, "saved B reopened for revision");
        const revisedGoal = "Review calibration evidence without generalizing to warm conditions";
        await lifecycle.setFormControlValue('#work-revision-goal', revisedGoal);
        await lifecycle.evaluateBoolean(`(() => { document.querySelector('[data-selected-work-sources]').open = true; return true; })()`);
        await lifecycle.setFormControlValue('#selected-note-source', 'Explicit saved-preparation correction');
        await lifecycle.setFormControlValue('#selected-note-provenance', 'user_declaration');
        await lifecycle.setFormControlValue('#selected-note-kind', 'Deferred item / revisit condition');
        const savedCorrection = "Defer a warm conclusion until warm evidence is selected; the cold observation is retained.";
        await lifecycle.setFormControlValue('#selected-note-text', savedCorrection);
        await clickSelector(lifecycle, '[data-selected-source-action="add"]');
        await clickSelector(lifecycle, '[data-selected-source-action="compare"]');
        await lifecycle.waitForCondition(`document.querySelector('[data-selected-work-sources] [role="status"]')?.textContent.includes('3 selected')`, "saved B source revision compared");
        const savedSourceText = await lifecycle.evaluateString(`document.querySelector('[data-selected-work-sources]').textContent`);
        assert(savedSourceText.includes(savedCorrection), "The complete selected correction remains visible");
        for (const [width, height] of [[390, 844], [768, 1024], [1440, 1000]]) {
          await lifecycle.cdp().send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 600 });
          await assertNativeViewportFit(lifecycle, { width, height, mobile: width < 600, deviceScaleFactor: 1 }, "saved-successor-editor");
          assert.equal(await lifecycle.evaluateString(`document.querySelector('[data-selected-work-sources]').textContent`), savedSourceText,
            "Responsive source rendering wraps the complete content without dropping text");
        }
        assert.deepEqual(historyRows(), savedBRows, "Editing and comparison do not append history");
        await clickSelector(lifecycle, '[data-augnes-primary-action="save-work-revision"]');
        await lifecycle.waitForCondition(`document.querySelector('#work-revision-goal') === null && document.querySelector('[data-current-work-goal]')?.textContent === ${JSON.stringify(revisedGoal)}`, "saved successor revision displayed");
        assert.deepEqual(readFirstWorkState(fixture.writable_database_path, projectId), { ...beforeNextWork, packets: beforeNextWork.packets + 2 });
        for (const row of savedBRows) assert.deepEqual(historyRows().find(value => value.record_id === row.record_id), row);
        const revisedPacket = historyRows().filter(row => row.record_kind === "task_context_packet").map(row => JSON.parse(row.payload_json)).find(packet => packet.task.goal === revisedGoal);
        assert.equal(revisedPacket.expires_at, savedBPacket.expires_at);
        assert.equal(revisedPacket.capability_grant, null);
        assert.deepEqual(revisedPacket.constraints.required_checks, savedBPacket.constraints.required_checks);
        assert.deepEqual(revisedPacket.constraints.forbidden_actions, savedBPacket.constraints.forbidden_actions);
        assert.deepEqual(revisedPacket.selected_context.filter(entry => entry.entry_kind === "accepted_state_ref"), savedBPacket.selected_context.filter(entry => entry.entry_kind === "accepted_state_ref"));
        await lifecycle.navigate(`${appOrigin}/workbench/semantic-review`);
        await lifecycle.waitForCondition(`document.querySelector('[data-current-work-goal]')?.textContent === ${JSON.stringify(revisedGoal)} && document.querySelectorAll('[data-current-work-source-text]').length === 3 && document.querySelector('[data-ai-workplane-guide="guide_brief.v0.2"][data-ai-workplane-guide-loading="false"]') !== null`, "revised successor fresh Browser read and settled GuideBrief");
        assert.equal(await lifecycle.evaluateBoolean(`document.querySelector('[data-current-work-sources]').textContent.includes(${JSON.stringify(savedCorrection)})`), true);
        console.log(JSON.stringify({ saved_successor_reopen_revision_ui: "pass", fresh_selected_notes: 3, appended_revision_packets: 1, new_runs: 0, semantic_changes: 0 }));
        console.log(JSON.stringify({ outcome_judgment_next_work_ui: "pass", explicit_selected_notes: 2, outcome_source_copies: 0, new_runs: 0, semantic_changes: 0 }));
      } finally { db.close(); }
    });

    assert(fixture.manifest.automation_project_id);
    assert(fixture.manifest.automation_packet_id);
    assert.match(
      fixture.manifest.automation_packet_fingerprint ?? "",
      /^sha256:[a-f0-9]{64}$/u,
    );
    selectFixtureActiveProject(
      fixture.writable_database_path,
      fixture.manifest.workspace_id,
      fixture.manifest.automation_project_id,
    );
    await lifecycle.restartRuntime(fixture.manifest.automation_project_id);
    await lifecycle.navigate(`${appOrigin}/workbench/semantic-review`);
    assert.equal(await lifecycle.authenticate(), true);

    await lifecycle.runPhase("bounded_automation_execution", async () => {
      await lifecycle.navigate(
        `${appOrigin}/projects/${encodeURIComponent(fixture.manifest.automation_project_id)}`,
      );
      await lifecycle.waitForCondition(
        `document.querySelector('[data-blank-state="v0.1"][data-blank-state-active="true"][data-blank-state-project-management-hydrated="true"]') !== null`,
        "bounded automation Project Home",
      );
      const beforeBoundedCycle = directState(
        fixture.writable_database_path,
        fixture.manifest.automation_project_id,
      );
      await openProjectOptions(lifecycle);
      await lifecycle.waitForCondition(
        `Array.from(document.querySelectorAll('[data-project-control-kind="automation"][data-project-controls-hydrated="true"]')).some((entry) => entry.getBoundingClientRect().width > 0 && Array.from(entry.querySelectorAll('button')).some((button) => button.textContent?.trim() === 'Pause') && !Array.from(entry.querySelectorAll('button')).some((button) => button.textContent?.trim() === 'Enable'))`,
        "fixture-owned enabled automation control",
      );
      await lifecycle.waitForCondition(
        `Array.from(document.querySelectorAll('[data-project-control-kind="automation"] button')).some((entry) => entry.textContent?.trim() === 'Queue bounded project verification')`,
        "bounded automation queue eligibility",
      );
      const queueResponseStart = lifecycle.responses.length;
      await clickVisibleButton(lifecycle, "Queue bounded project verification");
      await lifecycle.waitForHostCondition(
        () =>
          lifecycle.responses.slice(queueResponseStart).some(
            (entry) =>
              entry.path === "/api/vnext/operator/automation-cycle" &&
              entry.method === "POST",
          ),
        "bounded automation queue response",
      );
      const queueResponse = lifecycle.responses
        .slice(queueResponseStart)
        .find(
          (entry) =>
            entry.path === "/api/vnext/operator/automation-cycle" &&
            entry.method === "POST",
        );
      assert(queueResponse);
      if (queueResponse.status !== 202) {
        const responseBody = await lifecycle
          .cdp()
          .send("Network.getResponseBody", {
            requestId: queueResponse.request_id,
          })
          .then((entry) => JSON.parse(entry.body))
          .catch(() => ({ error_code: "unavailable" }));
        throw new Error(
          `bounded_automation_queue_refused:${queueResponse.status}:${responseBody.error_code ?? "unknown"}`,
        );
      }
      await lifecycle.waitForCondition(
        `Array.from(document.querySelectorAll('[data-project-control-kind="automation"] button')).some((entry) => entry.textContent?.trim() === 'Run one bounded cycle')`,
        "bounded automation cycle eligibility",
      );
      await openProjectOptions(lifecycle);
      const runResponseStart = lifecycle.responses.length;
      await clickVisibleButton(lifecycle, "Run one bounded cycle");
      await lifecycle.waitForHostCondition(
        () =>
          lifecycle.responses.slice(runResponseStart).some(
            (entry) =>
              entry.path === "/api/vnext/operator/automation-cycle" &&
              entry.method === "POST",
          ),
        "bounded automation run response",
      );
      const runResponse = lifecycle.responses
        .slice(runResponseStart)
        .find(
          (entry) =>
            entry.path === "/api/vnext/operator/automation-cycle" &&
            entry.method === "POST",
        );
      assert(runResponse);
      if (runResponse.status !== 202) {
        const responseBody = await lifecycle
          .cdp()
          .send("Network.getResponseBody", {
            requestId: runResponse.request_id,
          })
          .then((entry) => JSON.parse(entry.body))
          .catch(() => ({ error_code: "unavailable" }));
        throw new Error(
          `bounded_automation_run_refused:${runResponse.status}:${responseBody.error_code ?? "unknown"}`,
        );
      }
      await lifecycle.waitForHostCondition(
        async () => {
          const state = await lifecycle.evaluateJson(`(async () => {
            const response = await fetch('/api/vnext/operator/automation-cycle', { cache: 'no-store', headers: { 'Augnes-Project-Id': ${JSON.stringify(fixture.manifest.automation_project_id)} } });
            return { status: response.status, body: await response.json() };
          })()`);
          return (
            state.status === 200 &&
            state.body?.automation_cycle?.status === "review_needed"
          );
        },
        "bounded automation review-needed",
      );
      await lifecycle.cdp().send("Page.reload", { ignoreCache: true });
      await lifecycle.waitForCondition(
        `document.querySelector('[data-blank-state-automation-run="review_needed"]') !== null && document.querySelector('[data-blank-state-automation-stop="review_needed"]') !== null`,
        "bounded automation durable review-needed",
      );
      await openProjectOptions(lifecycle);
      await lifecycle.waitForCondition(
        `Array.from(document.querySelectorAll('a')).some((entry) => entry.textContent?.trim() === 'Review suggested change' && entry.getBoundingClientRect().width > 0) && Array.from(document.querySelectorAll('a')).some((entry) => entry.textContent?.trim() === 'Share outcome' && entry.getBoundingClientRect().width > 0)`,
        "bounded automation review actions",
      );
      const afterBoundedCycle = directState(
        fixture.writable_database_path,
        fixture.manifest.automation_project_id,
      );
      assert.equal(
        afterBoundedCycle.direct_receipts,
        beforeBoundedCycle.direct_receipts + 1,
      );
      assert.equal(afterBoundedCycle.runs, beforeBoundedCycle.runs + 1);
      assert.deepEqual(afterBoundedCycle.semantic_authority_counts, {
        ...beforeBoundedCycle.semantic_authority_counts,
        packets: beforeBoundedCycle.semantic_authority_counts.packets + 1,
        proposals: beforeBoundedCycle.semantic_authority_counts.proposals + 1,
      });
      assert.equal(
        afterBoundedCycle.latest_receipt.execution_environment.runtime_labels.includes(
          "policy_triggered",
        ),
        true,
      );
      const boundedPacket = readLatestBoundedAutomationPacket(
        fixture.writable_database_path,
        fixture.manifest.automation_project_id,
      );
      assert(boundedPacket);
      // The compiled cycle and the packet that was queued share a semantic
      // transition. Only the cycle is current after the exact work claim.
      const boundedDb = new Database(fixture.writable_database_path, { readonly: true, fileMustExist: true });
      try {
        const scope = { workspace_id: fixture.manifest.workspace_id, project_id: fixture.manifest.automation_project_id };
        const config = { ...scope, enabled: true, operator_id: fixture.manifest.operator_id, database_path: fixture.writable_database_path };
        const continuity = projectVNextOperatorPilotContinuityV01(boundedDb, { config });
        const initialization = readProjectWorkInitializationV01(boundedDb, scope);
        assert.notEqual(boundedPacket.packet_id, fixture.manifest.automation_packet_id);
        assert.equal(continuity.latest_compiled_packet?.packet_fingerprint, boundedPacket.integrity.fingerprint);
        assert.equal(initialization.current_packet?.packet_fingerprint, boundedPacket.integrity.fingerprint);
      } finally { boundedDb.close(); }
      assert.equal(
        boundedPacket.compatibility.source_contracts.includes(
          "vnext_bounded_automation_context_compiler.v0.1",
        ),
        true,
      );
      result.bounded_automation_cycle_started = true;
      completeDetailedField("bounded_automation_cycle_started");
      result.bounded_automation_review_needed = true;
      completeDetailedField("bounded_automation_review_needed");
      const beforeBoundedReload = readDatabaseSnapshot(
        fixture.writable_database_path,
      );
      await lifecycle.cdp().send("Page.reload", { ignoreCache: true });
      await lifecycle.waitForCondition(
        `document.querySelector('[data-blank-state-automation-run="review_needed"]') !== null && document.querySelector('[data-project-automation-inspector="true"]') !== null`,
        "bounded automation idempotent reload",
      );
      assert.deepEqual(
        readDatabaseSnapshot(fixture.writable_database_path),
        beforeBoundedReload,
      );
      result.bounded_automation_reload_idempotent = true;
      completeDetailedField("bounded_automation_reload_idempotent");
      await lifecycle.waitForCondition(
        `Array.from(document.querySelectorAll('[data-project-automation-inspector="true"]')).some((entry) => entry.getBoundingClientRect().width > 0 && /^\\/workbench\\/inspector\\?target=automation_run&/u.test(entry.getAttribute('href') ?? ''))`,
        "bounded automation exact Inspector link",
      );
      const inspectorHref = await lifecycle.evaluateString(
        `Array.from(document.querySelectorAll('[data-project-automation-inspector="true"]')).find((entry) => entry.getBoundingClientRect().width > 0)?.getAttribute('href') ?? ''`,
      );
      assert.match(inspectorHref, /^\/workbench\/inspector\?target=automation_run&/u);
      await lifecycle.navigate(new URL(inspectorHref, appOrigin).toString());
      await lifecycle.waitForCondition(
        `document.querySelector('[data-shared-project-inspector="v0.1"][data-inspector-target-kind="automation_run"] [data-inspector-section="automation"]') !== null`,
        "bounded automation Inspector",
      );
      const inspectorShape = await lifecycle.evaluateJson(`(() => {
        const root = document.querySelector('[data-shared-project-inspector="v0.1"]');
        const text = root?.querySelector('[data-inspector-section="automation"]')?.textContent ?? '';
        return {
          exact: text.includes('Policy control revision') &&
            text.includes('Bounded CapabilityGrant') &&
            text.includes('Bounded automation cycle') &&
            text.includes('Bounded automation run') &&
            text.includes('Bounded RunReceipt') &&
            text.includes('Decision created') &&
            text.includes('Transition created') &&
            text.includes('false') &&
            text.includes('no automatic decision, gate, Transition, Evidence acceptance, or Perspective promotion'),
          read_only: root?.querySelectorAll('form, [data-vnext-transition-action]').length === 0
        };
      })()`);
      assert.deepEqual(inspectorShape, { exact: true, read_only: true });
      assert.equal(
        await lifecycle.evaluateString(
          `document.querySelector('[data-contextual-inspector-return="delegated_work"]')?.getAttribute('href') ?? ''`,
        ),
        `/workbench/semantic-review?project_id=${encodeURIComponent(fixture.manifest.automation_project_id)}#delegated-work`,
      );
      assert.deepEqual(
        readDatabaseSnapshot(fixture.writable_database_path),
        beforeBoundedReload,
      );
      result.bounded_automation_shared_inspector_complete = true;
      completeDetailedField("bounded_automation_shared_inspector_complete");
      await lifecycle.navigate(
        `${appOrigin}/projects/${encodeURIComponent(fixture.manifest.automation_project_id)}`,
      );
      await lifecycle.waitForCondition(
        `document.querySelector('[data-blank-state-automation-run="review_needed"]') !== null`,
        "returned bounded automation Project Home",
      );
      await openProjectOptions(lifecycle);
      const contextUseFeedbackHref = await lifecycle.evaluateString(`(() => {
        const link = Array.from(document.querySelectorAll('a')).find(
          (entry) => entry.textContent?.trim() === 'Share outcome' && entry.getBoundingClientRect().width > 0
        );
        return link?.getAttribute('href') ?? '';
      })()`);
      const boundedReviewProposalHref = await lifecycle.evaluateString(`(() => {
        const link = Array.from(document.querySelectorAll('a')).find(
          (entry) => entry.textContent?.trim() === 'Review suggested change' && entry.getBoundingClientRect().width > 0
        );
        return link?.getAttribute('href') ?? '';
      })()`);
      assert.match(
        new URL(contextUseFeedbackHref, appOrigin).pathname,
        /^\/workbench\/semantic-review\/episode-delta-proposal~[a-f0-9]{24}$/u,
      );
      assert.match(
        new URL(boundedReviewProposalHref, appOrigin).pathname,
        /^\/workbench\/semantic-review\/episode-delta-proposal~[a-f0-9]{24}$/u,
      );
      for (const href of [contextUseFeedbackHref, boundedReviewProposalHref]) {
        assert.equal(new URL(href, appOrigin).searchParams.get("project_id"), fixture.manifest.automation_project_id);
      }
      const boundedResultHref = `/workbench/results/${afterBoundedCycle.latest_receipt.receipt_id.replace(":", "~")}`;
      const beforeBoundedResultRead = readDatabaseSnapshot(
        fixture.writable_database_path,
      );
      const boundedResultRequestStart = lifecycle.requests.length;
      await lifecycle.navigate(new URL(boundedResultHref, appOrigin).toString());
      await lifecycle.waitForCondition(
        `document.querySelector('[data-run-result-review="v0.1"] [data-task-success-criteria="available"][data-task-success-status="satisfied"]') !== null`,
        "bounded exact criterion result readback",
      );
      const exactResultRelationReadback = await lifecycle.evaluateJson(`(() => {
        const review = document.querySelector('[data-run-result-review="v0.1"]');
        const assessment = review?.querySelector('[data-task-success-criteria="available"][data-task-success-status="satisfied"]');
        return {
          read_only: review?.getAttribute('data-result-review-read-only') === 'true',
          preparation_action: review?.querySelector('[data-result-work-action="open"]') !== null,
          semantic_mutation: review?.getAttribute('data-semantic-mutation') ?? null,
          form_field_count: review?.querySelectorAll('input, textarea, select, [contenteditable="true"]').length ?? -1,
          compact_criterion_summary: assessment?.querySelector('[data-result-criterion-summary="compact"]') !== null && assessment?.textContent?.includes('Satisfied4') === true,
          duplicate_criterion_details: assessment?.querySelectorAll('[data-criterion-status]').length ?? -1,
          shared_inspector_link: review?.querySelector('[data-result-to-shared-inspector="true"]') !== null
        };
      })()`);
      assert.deepEqual(exactResultRelationReadback, {
        read_only: false,
        preparation_action: true,
        semantic_mutation: "false",
        form_field_count: 0,
        compact_criterion_summary: true,
        duplicate_criterion_details: 0,
        shared_inspector_link: true,
      });
      assert.deepEqual(
        readDatabaseSnapshot(fixture.writable_database_path),
        beforeBoundedResultRead,
      );
      assert.equal(
        lifecycle.requests
          .slice(boundedResultRequestStart)
          .some((entry) => entry.method !== "GET"),
        false,
      );
      await clickSelector(lifecycle, '[data-result-to-shared-inspector="true"]');
      await lifecycle.waitForCondition(
        `document.querySelector('[data-shared-project-inspector="v0.1"][data-inspector-target-kind="run_receipt"] [data-inspector-section="criterion_basis"]') !== null`,
        "bounded receipt criterion Inspector",
      );
      const receiptCriterionShape = await lifecycle.evaluateJson(`(() => {
        const section = document.querySelector('[data-inspector-section="criterion_basis"]');
        for (const details of section?.querySelectorAll('details') ?? []) details.open = true;
        const criteria = Array.from(section?.querySelectorAll('[data-inspector-item-status]') ?? []);
        const text = section?.textContent ?? '';
        return {
          criterion_count: criteria.length,
          all_satisfied: criteria.every((entry) => entry.getAttribute('data-inspector-item-status') === 'satisfied'),
          observed_basis: criteria.every((entry) => entry.textContent?.includes('observed') === true),
          exact_support_refs: text.includes('criterion assessment') && text.includes(${JSON.stringify(afterBoundedCycle.latest_receipt.integrity.fingerprint)}),
          read_only: document.querySelector('[data-shared-project-inspector="v0.1"]')?.getAttribute('data-inspector-read-only')
        };
      })()`);
      assert.deepEqual(receiptCriterionShape, {
        criterion_count: 4,
        all_satisfied: true,
        observed_basis: true,
        exact_support_refs: true,
        read_only: "true",
      });
      assert.deepEqual(
        readDatabaseSnapshot(fixture.writable_database_path),
        beforeBoundedResultRead,
      );
      const beforeBoundedProposalRead = readDatabaseSnapshot(
        fixture.writable_database_path,
      );
      const boundedProposalRequestStart = lifecycle.requests.length;
      await lifecycle.navigate(new URL(boundedReviewProposalHref, appOrigin).toString());
      await lifecycle.waitForCondition(
        `document.querySelector('[data-vnext-semantic-review-detail="v0.1"] [data-vnext-decision-workbench="v0.1"]') !== null`,
        "bounded proposal detail",
      );
      const proposalInspectorHref = await lifecycle.evaluateString(`(() => {
        const detail = document.querySelector('[data-vnext-semantic-review-detail="v0.1"]');
        return detail?.querySelector('[data-proposal-to-shared-inspector="true"]')?.getAttribute('href') ?? '';
      })()`);
      const proposalInspectorTarget = new URL(proposalInspectorHref, appOrigin);
      assert.equal(proposalInspectorTarget.searchParams.get("project_id"), fixture.manifest.automation_project_id);
      proposalInspectorTarget.searchParams.delete("project_id");
      assert.match(
        proposalInspectorTarget.pathname + proposalInspectorTarget.search,
        /^\/workbench\/inspector\?target=episode_delta_proposal&record_id=[^&]+&fingerprint=sha256%3A[a-f0-9]{64}$/u,
      );
      await lifecycle.navigate(new URL(proposalInspectorHref, appOrigin).toString());
      await lifecycle.waitForCondition(
        `document.querySelector('[data-shared-project-inspector="v0.1"][data-inspector-target-kind="episode_delta_proposal"] [data-inspector-section="criterion_basis"]') !== null`,
        "bounded proposal criterion Inspector",
      );
      const proposalCriterionShape = await lifecycle.evaluateJson(`(() => {
        const section = document.querySelector('[data-inspector-section="criterion_basis"]');
        for (const details of section?.querySelectorAll('details') ?? []) details.open = true;
        const criteria = Array.from(section?.querySelectorAll('[data-inspector-item-status]') ?? []);
        const text = section?.textContent ?? '';
        return {
          present: Boolean(section),
          criterion_count: criteria.length,
          criteria_satisfied_observed: criteria.every((entry) => entry.getAttribute('data-inspector-item-status') === 'satisfied' && entry.textContent?.includes('observed') === true),
          exact_relation_refs: text.includes('criterion assessment') && text.includes(${JSON.stringify(afterBoundedCycle.latest_receipt.integrity.fingerprint)}),
          read_only: document.querySelector('[data-shared-project-inspector="v0.1"]')?.getAttribute('data-inspector-read-only')
        };
      })()`);
      assert.deepEqual(proposalCriterionShape, {
        present: true,
        criterion_count: 4,
        criteria_satisfied_observed: true,
        exact_relation_refs: true,
        read_only: "true",
      });
      assert.deepEqual(
        readDatabaseSnapshot(fixture.writable_database_path),
        beforeBoundedProposalRead,
      );
      assert.equal(
        lifecycle.requests
          .slice(boundedProposalRequestStart)
          .some((entry) => entry.method !== "GET"),
        false,
      );
      result.bounded_automation_exact_relation_readback = true;
      completeDetailedField("bounded_automation_exact_relation_readback");
      await lifecycle.navigate(new URL(contextUseFeedbackHref, appOrigin).toString());
      await lifecycle.waitForCondition(
        `document.querySelector('[data-vnext-context-use-feedback="available"] [data-vnext-context-use-review-form="v0.1"]') !== null`,
        "bounded context-use feedback form",
      );
      assert.equal(
        await lifecycle.evaluateBoolean(`(() => {
          const detail = document.querySelector('[data-vnext-semantic-review-detail="v0.1"]');
          const relationships = detail?.querySelector('[data-selected-work-relationships="selected_work_relationships.v0.1"]');
          return !['later_outcome_available', 'later_outcome_reviewed'].includes(detail?.getAttribute('data-selected-work-current-stage') ?? '') &&
            relationships?.querySelector('[data-selected-work-relationship-kind="used_by_later_work"], [data-selected-work-relationship-kind="reviewed_by_later_feedback"]') === null;
        })()`),
        true,
      );
      const beforeBoundedFeedback = directState(
        fixture.writable_database_path,
        fixture.manifest.automation_project_id,
      );
      assert.equal(
        await lifecycle.evaluateBoolean(`(() => {
          const form = document.querySelector('[data-vnext-context-use-review-form="v0.1"]');
          const selects = form?.querySelectorAll('select');
          if (!form || !selects || selects.length !== 2) return false;
          selects[0].value = 'yes';
          selects[0].dispatchEvent(new Event('change', { bubbles: true }));
          selects[1].value = 'helpful';
          selects[1].dispatchEvent(new Event('change', { bubbles: true }));
          return true;
        })()`),
        true,
      );
      await clickVisibleButton(lifecycle, "Save feedback");
      await lifecycle.waitForCondition(
        `document.querySelector('[data-context-use-review-actually-used-basis="user_declaration"][data-context-use-review-presentation-basis="direct_local_observation"]') !== null`,
        "bounded context-use provenance",
      );
      const afterBoundedFeedback = directState(
        fixture.writable_database_path,
        fixture.manifest.automation_project_id,
      );
      assert.deepEqual(afterBoundedFeedback.semantic_authority_counts, {
        ...beforeBoundedFeedback.semantic_authority_counts,
        context_use_reviews:
          beforeBoundedFeedback.semantic_authority_counts.context_use_reviews + 1,
      });
      result.bounded_automation_context_feedback_recorded = true;
      completeDetailedField("bounded_automation_context_feedback_recorded");
      record("bounded_policy_cycle_stops_at_one_pending_review_proposal");
      record("policy_triggered_exact_criterion_relations_render_and_reload_read_only");
      record("selected_work_relationship_suppresses_newer_packet_without_exact_transition_lineage");
      record("selected_work_relationship_keeps_mismatched_packet_feedback_out_of_selected_timeline");
      record("policy_triggered_later_receipt_uses_explicit_non_authoritative_feedback");
    });

    result.packet_root_run_result_proposal_decision_transition_identity = {
      first_work_project_id: firstWorkProjectId,
      execution_project_id: fixture.manifest.project_id,
      packet_id: fixture.manifest.packet_id,
      packet_fingerprint: fixture.manifest.packet_fingerprint,
      automation_project_id: fixture.manifest.automation_project_id,
      automation_packet_id: fixture.manifest.automation_packet_id,
      automation_packet_fingerprint:
        fixture.manifest.automation_packet_fingerprint,
      transition_receipt_id: fixture.manifest.transition_receipt_id,
    };
    result.credential_private_material_boundary = true;
  },
});

async function visibleButton(lifecycle, text) {
  return await lifecycle.evaluateBoolean(
    `Array.from(document.querySelectorAll('button')).some((entry) => entry.textContent?.trim() === ${JSON.stringify(text)} && entry.getBoundingClientRect().width > 0 && !entry.disabled)`,
  );
}

async function clickVisibleButton(lifecycle, text) {
  assert.equal(
    await lifecycle.evaluateBoolean(`(() => {
      const button = Array.from(document.querySelectorAll('button')).find((entry) => entry.textContent?.trim() === ${JSON.stringify(text)} && entry.getBoundingClientRect().width > 0);
      if (!(button instanceof HTMLButtonElement) || button.disabled) return false;
      button.click(); return true;
    })()`),
    true,
  );
}

function firstWorkDefinitionAtJsonBytes(targetBytes) {
  const goal = "g".repeat(2_000);
  const successCriteria = Array.from({ length: 12 }, (_, index) => {
    const prefix = `criterion-${String(index).padStart(2, "0")}:`;
    return `${prefix}${"c".repeat(500 - prefix.length)}`;
  });
  const nonGoals = [];
  const value = () => ({
    goal,
    success_criteria: successCriteria,
    non_goals: [...nonGoals],
  });
  while (Buffer.byteLength(JSON.stringify(value()), "utf8") < targetBytes) {
    const current = nonGoals.at(-1);
    if (current === undefined || [...current].length >= 500) {
      nonGoals.push(`non-goal-${String(nonGoals.length).padStart(2, "0")}:`);
    } else {
      nonGoals[nonGoals.length - 1] = `${current}n`;
    }
    const bytes = Buffer.byteLength(JSON.stringify(value()), "utf8");
    assert.equal(bytes <= targetBytes, true, "first_work_exact_bytes_overflow");
  }
  return value();
}

function readFirstWorkState(databasePath, projectId) {
  const database = new Database(databasePath, { readonly: true, fileMustExist: true });
  try {
    const core = (kind) =>
      Number(
        database
          .prepare("SELECT COUNT(*) AS count FROM vnext_core_records WHERE project_id = ? AND record_kind = ?")
          .get(projectId, kind).count,
      );
    return {
      packets: core("task_context_packet"),
      receipts: core("run_receipt"),
      proposals: core("episode_delta_proposal"),
      decisions: core("review_decision"),
      transitions: core("state_transition_receipt"),
      semantic_state: Number(
        database
          .prepare(
            "SELECT COUNT(*) AS count FROM vnext_semantic_state_entries WHERE project_id = ?",
          )
          .get(projectId).count,
      ),
      runs: Number(
        database
          .prepare("SELECT COUNT(*) AS count FROM autonomy_runs WHERE scope = ?")
          .get(projectId).count,
      ),
    };
  } finally {
    database.close();
  }
}

function selectFixtureActiveProject(databasePath, workspaceId, projectId) {
  const database = new Database(databasePath, { fileMustExist: true });
  try {
    database.pragma("foreign_keys = ON");
    const current = readActiveProjectSelectionV01(database, workspaceId);
    selectActiveProjectV01(database, {
      workspace_id: workspaceId,
      project_id: projectId,
      now: new Date().toISOString(),
      expected_project_id: current?.project_id ?? null,
      expected_revision: current?.selection_revision ?? null,
    });
  } finally {
    database.close();
  }
}

function readLatestLiveProjection(databasePath, projectId) {
  const database = new Database(databasePath, { readonly: true, fileMustExist: true });
  try {
    const row = database
      .prepare(
        `SELECT run_id, status, metadata_json
         FROM autonomy_runs
         WHERE scope = ?
           AND autonomy_contract_ref = 'direct_native_host_round_trip.v0.1'
           AND json_extract(metadata_json, '$.lifecycle_mode') = 'managed_live'
         ORDER BY created_at DESC, run_id DESC
         LIMIT 1`,
      )
      .get(projectId);
    assert(row);
    const metadata = JSON.parse(row.metadata_json);
    const pendingApproval =
      metadata.pending_approval &&
      typeof metadata.pending_approval === "object" &&
      !Array.isArray(metadata.pending_approval)
        ? metadata.pending_approval
        : null;
    return {
      run_ref: row.run_id,
      status: row.status,
      pending_approval: pendingApproval
        ? {
            approval_ref: String(pendingApproval.approval_id ?? ""),
            control_revision: Number(
              pendingApproval.control_revision ?? 0,
            ),
            decision_submitted:
              pendingApproval.decision_submitted === true,
          }
        : null,
      control_revision: metadata.control_revision ?? null,
      packet_lineage_kind: metadata.packet_lineage_kind ?? null,
      first_work_definition_id: metadata.first_work_definition_id ?? null,
      work_definition_revision_id:
        metadata.work_definition_revision_id ?? null,
      source_transition_receipt_id:
        metadata.source_transition_receipt_id ?? null,
    };
  } finally {
    database.close();
  }
}

async function waitForLiveState(databasePath, projectId, status, timeoutMs) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const state = readLatestLiveProjection(databasePath, projectId);
    if (state.status === status) return state;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`operator_live_state_timeout:${status}`);
}

async function waitForDistinctApproval(
  databasePath,
  projectId,
  priorApprovalRef,
  timeoutMs,
) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const state = readLatestLiveProjection(databasePath, projectId);
    if (
      state.status === "waiting_for_approval" &&
      state.pending_approval?.approval_ref &&
      state.pending_approval.approval_ref !== priorApprovalRef
    ) {
      return state;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error("operator_second_approval_timeout");
}

function readLatestRunStatus(databasePath, projectId) {
  return readLatestLiveProjection(databasePath, projectId).status;
}

function directState(databasePath, projectId) {
  const database = new Database(databasePath, { readonly: true, fileMustExist: true });
  try {
    const receipts = database
      .prepare(
        "SELECT payload_json FROM vnext_core_records WHERE project_id = ? AND record_kind = 'run_receipt' ORDER BY created_at, record_id",
      )
      .all(projectId)
      .map((entry) => JSON.parse(entry.payload_json))
      .filter((entry) =>
        entry.compatibility?.source_contracts?.includes(
          "direct_native_host_round_trip.v0.1",
        ),
      );
    const root = database
      .prepare(
        "SELECT normalized_root FROM vnext_project_root_bindings WHERE project_id = ?",
      )
      .get(projectId)?.normalized_root;
    const coreCount = (kind) =>
      Number(
        database
          .prepare(
            "SELECT COUNT(*) AS count FROM vnext_core_records WHERE project_id = ? AND record_kind = ?",
          )
          .get(projectId, kind).count,
      );
    const latestReceipt = receipts.at(-1) ?? null;
    const packetRow = latestReceipt?.task_context_packet_ref?.external_id
      ? database
          .prepare(
            "SELECT payload_json FROM vnext_core_records WHERE project_id = ? AND record_kind = 'task_context_packet' AND record_id = ?",
          )
          .get(
            projectId,
            latestReceipt.task_context_packet_ref.external_id,
          )
      : null;
    return {
      direct_receipts: receipts.length,
      runs: Number(
        database
          .prepare("SELECT COUNT(*) AS count FROM autonomy_runs WHERE scope = ?")
          .get(projectId).count,
      ),
      semantic_authority_counts: {
        semantic_state: Number(
          database
            .prepare(
              "SELECT COUNT(*) AS count FROM vnext_semantic_state_entries WHERE project_id = ?",
            )
            .get(projectId).count,
        ),
        proposals: coreCount("episode_delta_proposal"),
        decisions: coreCount("review_decision"),
        commit_gates: coreCount("semantic_commit_gate"),
        transitions: coreCount("state_transition_receipt"),
        packets: coreCount("task_context_packet"),
        context_use_reviews: coreCount("context_use_review"),
      },
      latest_receipt: latestReceipt,
      packet: packetRow ? JSON.parse(packetRow.payload_json) : null,
      normalized_root: String(root ?? ""),
    };
  } finally {
    database.close();
  }
}

function readLatestBoundedAutomationPacket(databasePath, projectId) {
  const database = new Database(databasePath, {
    readonly: true,
    fileMustExist: true,
  });
  try {
    for (const row of database
      .prepare(
        "SELECT payload_json FROM vnext_core_records WHERE project_id = ? AND record_kind = 'task_context_packet' ORDER BY created_at DESC, record_id DESC",
      )
      .all(projectId)) {
      const packet = JSON.parse(row.payload_json);
      if (
        packet.compatibility?.source_contracts?.includes(
          "vnext_bounded_automation_context_compiler.v0.1",
        )
      ) {
        return packet;
      }
    }
    return null;
  } finally {
    database.close();
  }
}

function readDatabaseSnapshot(databasePath) {
  const database = new Database(databasePath, {
    readonly: true,
    fileMustExist: true,
  });
  try {
    const tables = database
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
      )
      .all()
      .map((row) => row.name);
    const rows = Object.fromEntries(
      tables.map((table) => {
        const serialized = database
          .prepare(`SELECT * FROM ${quoteIdentifier(table)}`)
          .all()
          .map((row) => JSON.stringify(row))
          .sort();
        return [
          table,
          {
            count: serialized.length,
            row_hash: createHash("sha256")
              .update(JSON.stringify(serialized))
              .digest("hex"),
          },
        ];
      }),
    );
    return {
      integrity_check: database.pragma("integrity_check", { simple: true }),
      table_row_hash: createHash("sha256")
        .update(JSON.stringify(rows))
        .digest("hex"),
      rows,
    };
  } finally {
    database.close();
  }
}

function quoteIdentifier(value) {
  return `"${String(value).replaceAll('"', '""')}"`;
}

function traceEntries(tracePath) {
  if (!existsSync(tracePath)) return [];
  return readFileSync(tracePath, "utf8")
    .trim()
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

function traceMethodCount(tracePath, method) {
  return traceEntries(tracePath).filter(
    (entry) => entry.kind === "received" && entry.value?.method === method,
  ).length;
}

async function waitForTraceEntry(
  tracePath,
  predicate,
  label,
  timeoutMs,
) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const entries = traceEntries(tracePath);
    const handlerError = entries.find((entry) => entry.kind === "handler_error");
    assert.equal(
      handlerError,
      undefined,
      `${label}:${handlerError?.value?.code ?? "handler_error"}`,
    );
    if (entries.some(predicate)) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`operator_trace_timeout:${label.replaceAll(" ", "_")}`);
}

function readApprovalTiming(tracePath) {
  const entries = traceEntries(tracePath);
  const allowedKinds = new Set([
    "approval_emitted",
    "approval_decision_received",
    "browser_release_requested",
    "browser_release_observed",
    "terminal_state_emitted",
  ]);
  const fixtureStartedAt = Date.parse(
    entries.find((entry) => entry.kind === "fixture_started")?.at ?? "",
  );
  assert.equal(Number.isFinite(fixtureStartedAt), true);
  const publicEntries = entries
    .filter((entry) => allowedKinds.has(entry.kind))
    .map((entry) => ({
      event: entry.kind,
      elapsed_ms: Math.max(0, Date.parse(entry.at) - fixtureStartedAt),
      approval_index: Number.isSafeInteger(entry.value?.approval_index)
        ? entry.value.approval_index
        : null,
      label: ["browser_second_approval", "browser_terminal"].includes(
        entry.value?.label,
      )
        ? entry.value.label
        : null,
      observation: [
        "preexisting",
        "post_registration",
        "watcher",
        "poll_fallback",
      ].includes(entry.value?.observation)
        ? entry.value.observation
        : null,
    }));
  assert.equal(
    publicEntries.filter((entry) => entry.event === "approval_emitted").length,
    2,
  );
  assert.equal(
    publicEntries.filter(
      (entry) => entry.event === "approval_decision_received",
    ).length,
    2,
  );
  assert.equal(
    publicEntries.filter(
      (entry) => entry.event === "browser_release_observed",
    ).length,
    2,
  );
  assert.equal(
    publicEntries.filter(
      (entry) => entry.event === "terminal_state_emitted",
    ).length,
    1,
  );
  return {
    timing_version: "browser_approval_barriers.v0.1",
    events: publicEntries,
  };
}
