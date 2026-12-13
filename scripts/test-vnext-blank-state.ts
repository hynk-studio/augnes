#!/usr/bin/env node

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, renameSync, rmSync } from "node:fs";
import { createRequire, registerHooks } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import Database from "better-sqlite3";

import {
  blankStatePresentationModeV01,
  blankStateAttentionLabelV01,
  buildBlankStateViewV01,
  ordinaryActionLabel,
  publicBlankStateTextV01,
} from "../lib/vnext/blank-state/blank-state-view";
import {
  loadBlankStateSourceV01,
} from "../lib/vnext/blank-state/blank-state-source";
import {
  buildContinuitiesTemporalContextV01,
} from "../lib/vnext/blank-state/continuities-temporal-context";
import { createRunResultReviewHrefV01 } from "../lib/vnext/ai-workplane-review-href";
import { projectClientHref } from "../lib/vnext/project-client-href";
import { createRunResultWorkbenchEntryV01 } from "../lib/vnext/runtime/semantic-workbench-entry";
import { buildProjectGuideBriefV02 } from "../lib/vnext/guide-brief/project-guide-brief";
import {
  getOrCreateCanonicalProjectForLocalRootV01,
  getOrCreateDefaultWorkspaceIdentityV01,
} from "../lib/vnext/persistence/project-identity-registry";
import {
  selectActiveProjectV01,
  touchRecentProjectV01,
} from "../lib/vnext/persistence/project-lifecycle-registry";
import type { BlankStateSourceV01 } from "../types/vnext/blank-state";
import type {
  DelegatedWorkProjectionV01,
  DelegatedWorkStageV01,
} from "../types/vnext/delegated-work";
import type { ProjectHomeProjectionV01 } from "../types/vnext/project-home";
import type { RecentProjectEntryV01 } from "../types/vnext/project-onboarding";
import type { ProjectWorkInitializationV01 } from "../types/vnext/project-work-initialization";
import { applyCanonicalDatabaseMigrations } from "./canonical-database-migrations.mjs";

const root = mkdtempSync(path.join(tmpdir(), "augnes-blank-state-"));
const dbPath = path.join(root, "blank-state.db");
const projectARoot = path.join(root, "Project A");
const projectBRoot = path.join(root, "Project B");

function unavailableRevisionEligibilityV01(input: {
  workspace_id: string;
  project_id: string;
  active_selection_revision: number;
}) {
  return {
    eligibility_version: "project_work_revision_eligibility.v0.1" as const,
    workspace_id: input.workspace_id,
    project_id: input.project_id,
    active_project_id: input.project_id,
    active_selection_revision: input.active_selection_revision,
    current_packet_id: null,
    current_packet_fingerprint: null,
    current_lineage_kind: null,
    revision_count: 0,
    status: "unavailable" as const,
    reason: "source_unavailable" as const,
    eligible: false,
    projection_only: true as const,
    semantic_authority_granted: false as const,
    execution_authority_granted: false as const,
  };
}
mkdirSync(projectARoot);
mkdirSync(projectBRoot);

function openDatabase() {
  const db = new Database(dbPath);
  db.pragma("foreign_keys = ON");
  applyCanonicalDatabaseMigrations(db);
  return db;
}

function source(
  projection: ProjectHomeProjectionV01 | null,
  overrides: Partial<BlankStateSourceV01> = {},
): BlankStateSourceV01 {
  return {
    route_mode: "canonical",
    requested_project_id: null,
    active_project_id: projection?.project_summary.active_selection?.project_id ?? null,
    recent_projects: [],
    projection,
    project_resolution: projection ? "resolved" : "none",
    direct_host_round_trip_available: false,
    delegated_work: null,
    ...overrides,
  };
}

function projection(overrides: {
  active?: boolean;
  root?: ProjectHomeProjectionV01["project_summary"]["root_availability"];
  run?: ProjectHomeProjectionV01["run_results"]["current_run"];
  result?: ProjectHomeProjectionV01["run_results"]["latest_result"];
  entry?: ProjectHomeProjectionV01["run_results"]["workbench_entry"];
  attention?: ProjectHomeProjectionV01["attention"]["items"];
  attentionTotalCount?: number;
  attentionStateStatus?: ProjectHomeProjectionV01["attention"]["state"]["status"];
  recent?: ProjectHomeProjectionV01["recent_activity"]["items"];
  next?: ProjectHomeProjectionV01["next_moves"];
  goal?: string | null;
} = {}): ProjectHomeProjectionV01 {
  const active = overrides.active ?? true;
  const attentionItems = overrides.attention ?? [];
  return {
    workspace_id: "workspace:test",
    project_id: "project:test",
    project_summary: {
      project: { project_id: "project:test", display_name: "Test Project" },
      root_availability: overrides.root ?? "available",
      is_active: active,
      active_selection: active
        ? { project_id: "project:test", selection_revision: 3 }
        : { project_id: "project:other", selection_revision: 4 },
    },
    coordination: { task_frame: { goal: overrides.goal ?? null } },
    run_results: {
      current_run: overrides.run ?? null,
      latest_result: overrides.result ?? null,
      workbench_entry: overrides.entry ?? null,
    },
    attention: {
      state: {
        section_state_version: "project_home_section_state.v0.1",
        status:
          overrides.attentionStateStatus ??
          (attentionItems.length > 0 ? "action_required" : "empty"),
        message:
          attentionItems.length > 0
            ? "Consequential project attention is available."
            : "No project attention currently needs review.",
      },
      total_count: overrides.attentionTotalCount ?? attentionItems.length,
      decision_debt: {
        pending_candidate_count: 0,
        accepted_awaiting_transition_count: 0,
        deferred_candidate_count: 0,
      },
      items: attentionItems,
    },
    recent_activity: { items: overrides.recent ?? [] },
    next_moves: overrides.next ?? [],
  } as unknown as ProjectHomeProjectionV01;
}

function recentEntry(overrides: Partial<RecentProjectEntryV01> = {}): RecentProjectEntryV01 {
  return {
    organization: { state: "working", revision: "organization:" + "a".repeat(32) },
    recent_project_entry_version: "recent_project_entry.v0.1",
    project: {
      project_identity_version: "project_identity.v0.1",
      identity_kind: "canonical",
      identity_source: "canonical_registry",
      workspace_id: "workspace:test",
      project_id: "project:test",
      display_name: "Recent Project",
      created_at: "2026-07-23T00:00:00.000Z",
    },
    local_root: {
      local_root_ref_version: "local_project_root_ref.v0.1",
      ref_kind: "local_project_root",
      path_flavor: "posix",
      normalized_path: "/public-test-path",
    },
    root_availability: "available",
    created_at: "2026-07-23T00:00:00.000Z",
    last_opened_at: "2026-07-23T00:00:00.000Z",
    is_active: false,
    active_project_id: null,
    active_selection_revision: null,
    root_binding_fingerprint: "sha256:root-binding",
    physical_root_baseline_fingerprint: "sha256:physical-root-baseline",
    ...overrides,
    repository_execution_decision:
      overrides.repository_execution_decision ?? null,
  };
}

function delegatedWork(
  stage: DelegatedWorkStageV01,
): DelegatedWorkProjectionV01 {
  const resultReady = stage === "result_ready";
  return {
    projection_version: "delegated_work_projection.v0.1",
    workspace_id: "workspace:test",
    project_id: "project:test",
    run_ref: "autonomy-run:test",
    mode: "interactive",
    source_status: "available",
    stage,
    started_at: "2026-07-23T00:00:00.000Z",
    updated_at: "2026-07-23T00:01:00.000Z",
    finished_at: resultReady ? "2026-07-23T00:01:00.000Z" : null,
    current: {
      goal: "Finish the bounded work",
      stage_label:
        stage === "waiting_for_approval"
          ? "Waiting for your approval"
          : stage === "resume_required"
            ? "Interrupted"
            : resultReady
              ? "Result ready"
              : "Working",
      situation: "The current delegated work state is persisted.",
      latest_checkpoint: "Running a project command",
      material_blocker_or_request:
        stage === "waiting_for_approval"
          ? "A bounded project command needs review."
          : null,
      reconciliation_required: stage === "resume_required",
      last_observed_at: "2026-07-23T00:01:00.000Z",
      trusted_result_available: resultReady,
      needs_user:
        stage === "waiting_for_approval" ||
        stage === "resume_required" ||
        resultReady,
    },
    timeline: [],
    compacted_item_count: 0,
    gap_notes: [],
    next_action: {
      kind:
        stage === "waiting_for_approval"
          ? "review_requested_access"
          : stage === "resume_required"
            ? "resume_codex_work"
            : resultReady
              ? "review_result"
              : "open_ai_workplane",
      label: null,
      href: "/workbench/semantic-review#delegated-work",
      executes: false,
    },
    pending_approval: null,
    resume_eligibility: null,
    result: resultReady
      ? {
          receipt_ref: "run-receipt:test",
          outcome: "completed",
          review_href: "/workbench/results/run-receipt~test",
        }
      : null,
    exact_detail_href: null,
    start_eligible: false,
    start_blocker: "A delegated run is active.",
    control_revision: 2,
    can_cancel: stage === "working" || stage === "waiting_for_approval",
    authority: {
      writes_database: false,
      creates_run: false,
      starts_codex: false,
      approves_host_action: false,
      cancels_run: false,
      resumes_run: false,
      creates_result: false,
      establishes_task_success: false,
      creates_evidence: false,
      changes_project_state: false,
      calls_provider: false,
      calls_github: false,
      retries: false,
    },
  };
}

function view(sourceValue: BlankStateSourceV01) {
  const guide = buildProjectGuideBriefV02({
    source: sourceValue,
    generated_at: "2026-07-23T00:00:00.000Z",
  });
  return buildBlankStateViewV01(guide);
}

const { parse }: { parse(html: string): ParentNode } =
  createRequire(import.meta.url)("next/dist/compiled/node-html-parser");

async function loadMarkupComponent<T>(load: () => Promise<T>): Promise<T> {
  // Node renders the production components without Next's CSS-module loader.
  const styles = registerHooks({
    load(url, context, next) {
      if (url.endsWith(".module.css")) {
        return { format: "commonjs", source: "module.exports = {};", shortCircuit: true };
      }
      return next(url, context);
    },
  });
  try {
    return await load();
  } finally {
    styles.deregister();
  }
}

async function renderHomeMarkup(source: BlankStateSourceV01) {
  const { BlankStateSurface } = await loadMarkupComponent(() => import("../components/blank-state/blank-state-surface"));
  const guide = buildProjectGuideBriefV02({ source, generated_at: "2026-07-23T01:00:06.000Z" });
  const navigate = () => assert.fail("Rendering the home dispatched navigation");
  const router = {
    back: navigate, forward: navigate, push: navigate, replace: navigate,
    refresh: navigate, prefetch: navigate, bfcacheId: "guide-test",
  };
  const home = parse(renderToStaticMarkup(createElement(
    AppRouterContext.Provider, { value: router },
    createElement(BlankStateSurface, { source, guide }),
  )));
  return { home, guide };
}

async function assertGuideBriefMarkup(source: BlankStateSourceV01) {
  const { home, guide } = await renderHomeMarkup(source);
  const situation = home.querySelector(".continuities-current-situation");
  assert.equal(home.querySelectorAll("[data-blank-state-primary-action]").length, 1);
  assert.ok(situation);
  assert.ok(situation.querySelector("[data-blank-state-primary-action]"));
  const opener = situation.querySelector('[data-guide-brief-disclosure] button[aria-haspopup="dialog"][aria-controls]');
  assert.ok(opener);
  assert.equal(opener.getAttribute("aria-controls"), home.querySelector("dialog")?.getAttribute("id"));

  const { ProjectGuideBriefRail } = await loadMarkupComponent(() => import("../components/guide/project-guide-brief-rail"));
  for (const rule of ["Publish externally without approval.", "Do not disclose <private> files."]) {
    const rail = parse(renderToStaticMarkup(createElement(ProjectGuideBriefRail, {
      guide: { ...guide.projections.ai_workplane, important_constraints: [rule] },
    })));
    const value = rail.querySelector("dl > dt + dd[data-guide-brief-core-constraint]");
    assert.equal(value?.textContent, rule);
    assert.equal(value?.previousElementSibling?.textContent, "Forbidden action");
  }
}

async function assertCompletedCardMarkup(
  canonical: BlankStateSourceV01,
  result: NonNullable<ProjectHomeProjectionV01["run_results"]["latest_result"]>,
) {
  const project = canonical.projection;
  assert.ok(project && canonical.work_initialization);
  const delegated = {
    ...delegatedWork("result_ready"),
    run_ref: "autonomy-run:test",
    workspace_id: project.workspace_id,
    project_id: project.project_id,
  };
  const receiptId = "run-receipt:000000000000000000000001";
  const receiptHref = (id: string) => projectClientHref(createRunResultReviewHrefV01(id), project.project_id);
  const delegatedHref = receiptHref(receiptId);
  delegated.result = { receipt_ref: receiptId, outcome: "completed", review_href: delegatedHref };
  const definedWork: ProjectWorkInitializationV01 = {
    ...canonical.work_initialization,
    state: "defined_initial_work",
    reason: "current_initial_packet",
    current_work: { goal: "Finish the bounded work", success_criteria: ["Save the result"], non_goals: [] },
    current_packet: {
      packet_id: "task-context-packet:test", packet_fingerprint: "a".repeat(64),
      generated_at: "2026-07-23T00:00:00.000Z", lineage_kind: "initial_user_defined",
    },
    mutation_eligible: false,
  };

  const homeWith = (work: DelegatedWorkProjectionV01, latest: typeof result) => {
    return renderHomeMarkup({
      ...canonical,
      delegated_work: work,
      work_initialization: definedWork,
      projection: {
        ...project,
        run_results: {
          ...project.run_results,
          current_run: null,
          latest_result: latest,
          workbench_entry: createRunResultWorkbenchEntryV01({
            workspace_id: project.workspace_id,
            project_id: project.project_id,
            receipt_id: latest.receipt_ref,
            entry_state: "assessment",
            origin: "interactive",
            reason: "Review the completed result",
          }),
        },
      },
    });
  };
  const receipt = { ...result, run_ref: delegated.run_ref, receipt_ref: receiptId, review_href: delegatedHref };
  const primary = "[data-blank-state-primary-action]";
  const completed = '[data-latest-run-result="completed"]';
  const reviewLink = 'a[data-review-result-link="true"]';

  const { home } = await homeWith(delegated, receipt);
  const timestamps = home.querySelectorAll("time[datetime]");
  assert(timestamps.length > 0, "A saved result must have an observed time");
  for (const time of timestamps) {
    assert.equal(time.textContent.trim(), time.getAttribute("datetime"),
      "Server markup must preserve the recorded instant until browser hydration");
  }
  const card = home.querySelector(completed);
  assert.equal(card?.getAttribute("data-delegated-work-summary"), "result_ready");
  const link = card?.querySelector(reviewLink);
  assert.equal(link?.getAttribute("href"), delegatedHref, "Collapsed result card must open its exact project-scoped receipt");
  assert.equal(link?.closest("details"), null);
  assert.ok(card?.textContent?.includes(receipt.summary));
  const uncertainty = card?.querySelector("[data-blank-state-uncertain-checks]");
  assert.equal(uncertainty?.closest("details"), null);
  assert.match(uncertainty?.textContent ?? "", /1 blocked, 1 unknown/u);
  assert.match(card?.querySelector("[data-blank-state-verification]")?.textContent ?? "",
    /partial.*2 passed, 0 failed, 1 blocked, 1 unknown, 1 skipped/u);
  assert.equal(home.querySelector("[data-current-host-run]"), null);
  assert.equal(home.querySelectorAll(primary).length, 1);
  assert.equal(home.querySelector(`.continuities-current-situation ${primary}`)?.getAttribute("href"), delegatedHref);

  const waiting = delegatedWork("waiting_for_approval");
  const { home: waitingHome } = await homeWith({
    ...waiting, workspace_id: project.workspace_id, project_id: project.project_id,
  }, receipt);
  assert.equal(waitingHome.querySelectorAll(primary).length, 1);
  assert.equal(waitingHome.querySelector(primary)?.getAttribute("aria-label"), "Review requested access");
  assert.equal(waitingHome.querySelector(`${completed} ${reviewLink}`)?.getAttribute("href"), delegatedHref);

  const newerId = "run-receipt:000000000000000000000002";
  const newerHref = receiptHref(newerId);
  const { home: laterHome } = await homeWith(delegated, {
    ...receipt, receipt_ref: newerId, run_ref: "autonomy-run:later", review_href: newerHref,
    recorded_at: "2026-07-23T00:03:00.000Z", finished_at: "2026-07-23T00:03:00.000Z",
  });
  assert.equal(laterHome.querySelectorAll(completed).length, 1);
  assert.equal(laterHome.querySelector(`${completed} ${reviewLink}`)?.getAttribute("href"), newerHref);
  assert.equal(laterHome.querySelector(`[data-delegated-work-summary="result_ready"] ${reviewLink}`)?.getAttribute("href"), delegatedHref);
}

async function assertHomeResponsibility(active: BlankStateSourceV01, inactive: BlankStateSourceV01) {
  const cases = [
    { state: active, stage: "waiting_for_approval", kind: "judgment" },
    { state: active, stage: "resume_required", kind: "action" },
    { state: active, stage: "working", kind: null },
    { state: inactive, stage: "waiting_for_approval", kind: null },
  ] as const;
  for (const { state, stage, kind } of cases) {
    const project = state.projection!;
    const { home, guide } = await renderHomeMarkup({
      ...state, work_initialization: null,
      delegated_work: { ...delegatedWork(stage), workspace_id: project.workspace_id, project_id: project.project_id },
    });
    const heading = home.querySelector(".continuities-current-situation-copy [data-project-human-attention]");
    assert.equal(heading?.getAttribute("data-project-human-attention") ?? null, kind);
    if (!kind) continue;
    const agent = guide.projections.codex;
    const step = kind === "judgment" ? agent.unresolved_user_judgments[0] : agent.human_attention.recommended_next_step;
    assert.ok(heading && step && agent.project_name);
    assert.ok(heading.textContent.includes(agent.project_name) && heading.textContent.includes(step));
    assert.equal(home.querySelector("details [data-project-human-attention]"), null);
  }
}

async function main() {
  const noProjects = view(source(null));
  assert.equal(noProjects.focus, "no_projects");
  assert.equal(
    blankStatePresentationModeV01(noProjects),
    "local_project_onboarding",
  );
  assert.equal(noProjects.known_attention_count, 0);
  assert.equal(noProjects.highlighted_item.source_family, "project_lifecycle");
  assert.deepEqual(noProjects.primary_action, {
    kind: "choose_folder",
    label: "Choose a local project",
  });
  assert.equal(
    blankStateAttentionLabelV01(noProjects.highlighted_item),
    "Start by choosing a project",
  );
  const noProjectTemporal = buildContinuitiesTemporalContextV01({
    source: source(null),
    view: noProjects,
  });
  assert.equal(
    noProjectTemporal.temporal_context_version,
    "continuities_temporal_context.v0.1",
  );
  assert.deepEqual(noProjectTemporal.next_items, [{
    item_id: `next:${noProjects.highlighted_item.item_id}`,
    label: "Choose a local project",
    reason: "No local project is selected",
    href: null,
  }]);
  assert.equal(noProjectTemporal.current.label, "Local workspace");
  assert.deepEqual(noProjectTemporal.recent_items, []);
  assert.equal(noProjectTemporal.semantic_authority_granted, false);

  const recent = recentEntry();
  const projectChoice = view(source(null, {
    recent_projects: [recent],
  }));
  assert.equal(projectChoice.focus, "project_choice");
  assert.equal(
    blankStatePresentationModeV01(projectChoice),
    "project_choice",
  );
  assert.equal(projectChoice.primary_action?.kind, "open_recent");

  const unavailableActive = view(source(null, {
    active_project_id: recent.project.project_id,
    recent_projects: [{ ...recent, is_active: true, active_project_id: recent.project.project_id }],
    project_resolution: "unavailable",
  }));
  assert.equal(unavailableActive.focus, "project_choice");
  assert.equal(unavailableActive.primary_action?.kind, "open_recent");
  assert.equal(unavailableActive.known_attention_count, 1);
  assert.equal(unavailableActive.highlighted_item.attention_category, "project_recovery");
  assert.match(unavailableActive.situation, /record is safe/u);
  assert.equal(unavailableActive.semantic_authority_granted, false);

  const inactive = view(source(projection({ active: false })));
  assert.equal(inactive.focus, "viewed_project_inactive");
  assert.equal(
    blankStatePresentationModeV01(inactive),
    "viewed_project_inactive",
  );
  assert.equal(inactive.primary_action?.kind, "make_active");
  assert.equal(inactive.highlighted_item.attention_category, "project_activation");
  assert.match(inactive.material_note ?? "", /authenticate in its tab/u);
  assert.match(inactive.continuity_summary, /without changing the workspace default/u);

  const missingRoot = view(source(projection({ root: "missing" }), {
    recent_projects: [recentEntry({ root_availability: "missing", is_active: true })],
  }));
  assert.equal(missingRoot.focus, "project_root_unavailable");
  assert.equal(
    blankStatePresentationModeV01(missingRoot),
    "project_recovery",
  );
  assert.equal(missingRoot.primary_action?.kind, "locate_folder");
  assert.equal(missingRoot.known_attention_count, 1);

  const running = view(source(projection({
    goal: "Finish the bounded work",
    run: {
      run_ref: "run:test",
      status: "running",
      mode: "interactive",
      started_at: "2026-07-23T00:00:00.000Z",
      updated_at: "2026-07-23T00:01:00.000Z",
      public_reason: null,
      reconciliation_required: false,
      packet_ref: null,
      receipt_available: false,
    },
  })));
  assert.equal(running.focus, "work_in_progress");
  assert.equal(
    blankStatePresentationModeV01(running),
    "active_continuities",
  );
  assert.equal(running.primary_action, null);
  assert.equal(running.known_attention_count, 0);
  assert.equal(running.highlighted_item.secondary_action?.label, "View progress");

  const temporalSource = source(projection({
    goal: "Finish the bounded work",
    next: [{
      move_id: "open_workbench",
      label: "Continue in AI Workplane",
      reason: "The current project has bounded work ready to continue.",
      href: "/workbench/semantic-review",
      caused_by: ["project:test"],
    }],
    recent: [{
      activity_kind: "run_receipt",
      summary: "Saved result became available",
      occurred_at: "2026-07-23T00:04:00.000Z",
      outcome: "completed",
      workbench_entry: null,
      lineage: [],
    }],
  }));
  const temporalView = view(temporalSource);
  const temporal = buildContinuitiesTemporalContextV01({
    source: temporalSource,
    view: temporalView,
  });
  assert.deepEqual(temporal.next_items, [{
    item_id: "next:open_workbench",
    label: "Continue in AI Workplane",
    reason: "The current project has bounded work ready to continue.",
    href: "/workbench/semantic-review",
  }]);
  assert.equal("occurred_at" in temporal.next_items[0]!, false);
  assert.deepEqual(temporal.recent_items, [{
    item_id:
      "recent:run_receipt:2026-07-23T00:04:00.000Z:Saved result became available",
    summary: "Saved result became available",
    occurred_at: "2026-07-23T00:04:00.000Z",
    href: null,
  }]);
  assert.equal(temporal.current.label, "Test Project");
  assert.equal(temporal.projection_only, true);

  const tiedActivity = temporalSource.projection!.recent_activity;
  tiedActivity.items.push({ ...tiedActivity.items[0]! });
  tiedActivity.comparison = {
    scope: `sha256:${"a".repeat(64)}`,
    entry_keys: ["b", "c"].map(c => `sha256:${c.repeat(64)}`),
    has_older: false,
  };
  const tied = buildContinuitiesTemporalContextV01({ source: temporalSource, view: temporalView });
  assert.equal(tied.recent_items.length, 2);
  assert.notEqual(tied.recent_items[0]!.item_id, tied.recent_items[1]!.item_id);

  const delegatedWaiting = view(
    source(projection(), {
      delegated_work: delegatedWork("waiting_for_approval"),
    }),
  );
  assert.equal(delegatedWaiting.focus, "work_requires_attention");
  assert.equal(
    delegatedWaiting.primary_action?.label,
    "Review requested access",
  );
  assert.equal(
    delegatedWaiting.highlighted_item.attention_category,
    "access_judgment",
  );
  assert.equal(delegatedWaiting.known_attention_count, 1);
  const delegatedResume = view(
    source(projection(), {
      delegated_work: delegatedWork("resume_required"),
    }),
  );
  assert.equal(delegatedResume.primary_action?.label, "Resume in AI Workplane");
  assert.equal(delegatedResume.highlighted_item.attention_category, "explicit_resume");
  const delegatedWorking = view(
    source(projection(), { delegated_work: delegatedWork("working") }),
  );
  assert.equal(delegatedWorking.heading, "Codex is working");
  assert.equal(delegatedWorking.primary_action, null);
  assert.equal(delegatedWorking.known_attention_count, 0);

  const resultEntry = {
    entry_version: "semantic_workbench_entry.v0.1",
    workspace_id: "workspace:test",
    project_id: "project:test",
    origin: "interactive",
    href: "/workbench/semantic-review/results/result:test",
    action_label: "Review result",
    reason: "Review",
    review_required: true,
    server_scope_validation_required: true,
    projection_only: true,
    semantic_authority_granted: false,
    entry_state: "assessment",
    source: { record_kind: "run_receipt", record_id: "receipt:test" },
  } as const;
  const latestResult = {
    receipt_ref: "receipt:test",
    run_ref: "run:test",
    outcome: "completed",
    execution_status: "completed",
    verification_status: "partial",
    recorded_at: "2026-07-23T00:02:00.000Z",
    started_at: "2026-07-23T00:00:00.000Z",
    finished_at: "2026-07-23T00:02:00.000Z",
    summary: "The bounded work completed with one open question.",
    changed_file_count: 1,
    artifact_count: 1,
    command_count: 1,
    action_count: 1,
    check_counts: { passed: 2, failed: 0, blocked: 1, unknown: 1, skipped: 1 },
    blocker_count: 0,
    gap_count: 1,
    trust_label: "observed",
    review_attention: "verification_partial",
    review_href: resultEntry.href,
    inspector_href: "/workbench/inspector?target=result",
    mode: "interactive",
  } as const;
  const resultReady = view(source(projection({
    result: latestResult,
    entry: resultEntry,
  })));
  assert.equal(resultReady.focus, "result_ready");
  assert.equal(resultReady.primary_action?.kind, "link");
  assert.equal(resultReady.primary_action?.label, "Review result");
  assert.equal(resultReady.known_attention_count, 1);
  assert.equal(resultReady.highlighted_item.attention_category, "result_review");
  assert.equal(resultReady.situation.includes("RunReceipt"), false);
  assert.equal(resultReady.situation.includes("CriterionAssessment"), false);
  assert.deepEqual(resultReady.highlighted_item.verification, { status: "partial", ...latestResult.check_counts });
  const delegatedResult = delegatedWork("result_ready");
  const delegatedReviewHref = delegatedResult.result!.review_href;
  const combinedResult = view(source(projection({
    result: {
      ...latestResult, review_href: delegatedReviewHref,
      receipt_ref: delegatedResult.result!.receipt_ref,
      source_task: { packet_id: "task:A", packet_fingerprint: "fingerprint:A", goal: "Review English source" },
    },
    entry: { ...resultEntry, href: delegatedReviewHref },
  }), { delegated_work: delegatedResult }));
  assert.equal(combinedResult.known_continuity_item_count, 1);
  assert.equal(combinedResult.highlighted_item.work_name, "Review English source");
  assert.equal(
    combinedResult.highlighted_item.last_meaningful_change?.summary,
    latestResult.summary,
  );

  const attention = view(source(projection({
    attention: [{
      attention_id: "attention:test",
      summary: "ReviewDecision is waiting",
      reason: "Transition remains blocked",
      workbench_entry: null,
      action_href: "/workbench/semantic-review",
      action_label: "Continue",
    }] as ProjectHomeProjectionV01["attention"]["items"],
  })));
  assert.equal(attention.focus, "attention_required");
  assert.equal(attention.known_attention_count, 1);
  assert.equal(attention.highlighted_item.attention_category, "pending_review");
  assert.equal(attention.situation.includes("ReviewDecision"), false);
  assert.equal(attention.material_note?.includes("Transition"), false);

  const idle = view(source(projection()));
  assert.equal(idle.focus, "ready_to_continue");
  assert.equal(idle.primary_action?.kind, "link");
  assert.equal(idle.known_attention_count, 0);
  assert.equal(idle.projection_only, true);
  assert.equal(idle.semantic_authority_granted, false);
  assert.equal(
    blankStateAttentionLabelV01(idle.highlighted_item),
    "No intervention required",
  );

  const firstWork = view(source(projection(), {
    work_initialization: {
      initialization_version: "project_work_initialization.v0.1",
      workspace_id: "workspace:test",
      project_id: "project:test",
      state: "not_defined",
      reason: "zero_durable_work_history",
      active_project_id: "project:test",
      active_selection_revision: 3,
      current_work: null,
      current_packet: null,
      mutation_eligible: true,
      revision_eligibility: unavailableRevisionEligibilityV01({
        workspace_id: "workspace:test",
        project_id: "project:test",
        active_selection_revision: 3,
      }),
      projection_only: true,
      semantic_authority_granted: false,
      execution_authority_granted: false,
    },
  }));
  assert.equal(firstWork.focus, "first_work_not_defined");
  assert.equal(firstWork.heading, "No work has been defined for this project yet");
  assert.equal(firstWork.primary_action?.label, "Define first work");
  assert.equal(firstWork.primary_action?.kind, "link");
  assert.equal(
    firstWork.primary_action?.kind === "link"
      ? firstWork.primary_action.href
      : null,
    "/workbench/semantic-review#first-work",
  );
  assert.equal(firstWork.known_attention_count, 0);
  assert.equal(firstWork.highlighted_item.requires_human_attention, false);
  assert.equal(firstWork.situation.includes("ready for the next piece of work"), false);

  const historyWithoutPacket = view(source(projection(), {
    work_initialization: {
      initialization_version: "project_work_initialization.v0.1",
      workspace_id: "workspace:test",
      project_id: "project:test",
      state: "existing_history_without_current_packet",
      reason: "durable_history_without_current_packet",
      active_project_id: "project:test",
      active_selection_revision: 3,
      current_work: null,
      current_packet: null,
      mutation_eligible: false,
      revision_eligibility: unavailableRevisionEligibilityV01({
        workspace_id: "workspace:test",
        project_id: "project:test",
        active_selection_revision: 3,
      }),
      projection_only: true,
      semantic_authority_granted: false,
      execution_authority_granted: false,
    },
  }));
  assert.equal(historyWithoutPacket.focus, "work_instructions_unavailable");
  assert.notEqual(historyWithoutPacket.primary_action?.label, "Define first work");

  for (const initialization of [
    {
      initialization_version: "project_work_initialization.v0.1" as const,
      workspace_id: "workspace:test",
      project_id: "project:test",
      state: "existing_history_without_current_packet" as const,
      reason: "durable_history_without_current_packet" as const,
      active_project_id: "project:test",
      active_selection_revision: 3,
      current_work: null,
      current_packet: null,
      mutation_eligible: false,
      revision_eligibility: unavailableRevisionEligibilityV01({
        workspace_id: "workspace:test",
        project_id: "project:test",
        active_selection_revision: 3,
      }),
      projection_only: true as const,
      semantic_authority_granted: false as const,
      execution_authority_granted: false as const,
    },
    {
      initialization_version: "project_work_initialization.v0.1" as const,
      workspace_id: "workspace:test",
      project_id: "project:test",
      state: "existing_history_without_current_packet" as const,
      reason: "future_additive_recovery_reason",
      active_project_id: "project:test",
      active_selection_revision: 3,
      current_work: null,
      current_packet: null,
      mutation_eligible: false,
      revision_eligibility: unavailableRevisionEligibilityV01({
        workspace_id: "workspace:test",
        project_id: "project:test",
        active_selection_revision: 3,
      }),
      projection_only: true as const,
      semantic_authority_granted: false as const,
      execution_authority_granted: false as const,
    } as unknown as ProjectWorkInitializationV01,
    {
      initialization_version: "project_work_initialization.v0.1" as const,
      workspace_id: "workspace:test",
      project_id: "project:test",
      state: "unavailable" as const,
      reason: "source_unavailable" as const,
      active_project_id: "project:test",
      active_selection_revision: 3,
      current_work: null,
      current_packet: null,
      mutation_eligible: false,
      revision_eligibility: unavailableRevisionEligibilityV01({
        workspace_id: "workspace:test",
        project_id: "project:test",
        active_selection_revision: 3,
      }),
      projection_only: true as const,
      semantic_authority_granted: false as const,
      execution_authority_granted: false as const,
    },
  ]) {
    for (const [stage, expectedFocus] of [
      ["waiting_for_approval", "work_requires_attention"],
      ["working", "work_in_progress"],
      ["result_ready", "result_ready"],
    ] as const) {
      assert.equal(
        view(
          source(projection(), {
            delegated_work: delegatedWork(stage),
            work_initialization: initialization,
          }),
        ).focus,
        expectedFocus,
        `${initialization.state}:delegated:${stage}`,
      );
    }
    assert.equal(
      view(
        source(
          projection({
            run: {
              run_ref: "run:owned-current",
              status: "running",
              mode: "interactive",
              started_at: "2026-07-23T00:00:00.000Z",
              updated_at: "2026-07-23T00:01:00.000Z",
              public_reason: null,
              reconciliation_required: false,
              packet_ref: null,
              receipt_available: false,
            },
          }),
          { work_initialization: initialization },
        ),
      ).focus,
      "work_in_progress",
      `${initialization.state}:run`,
    );
    assert.equal(
      view(
        source(projection({ result: latestResult, entry: resultEntry }), {
          work_initialization: initialization,
        }),
      ).focus,
      "result_ready",
      `${initialization.state}:result`,
    );
    assert.equal(
      view(
        source(
          projection({
            attention: [
              {
                attention_id: "attention:owned-current",
                summary: "A saved decision needs review",
                reason: "The exact current decision remains pending.",
                workbench_entry: null,
                action_href: "/workbench/semantic-review",
                action_label: "Review decision",
              },
            ] as ProjectHomeProjectionV01["attention"]["items"],
          }),
          { work_initialization: initialization },
        ),
      ).focus,
      "attention_required",
      `${initialization.state}:attention`,
    );
  }

  for (const stage of ["preparing", "working", "cancelling"] as const) {
    const ordinary = view(
      source(projection(), { delegated_work: delegatedWork(stage) }),
    );
    assert.equal(ordinary.known_attention_count, 0, stage);
    assert.equal(ordinary.primary_action, null, stage);
    assert.equal(
      ordinary.highlighted_item.secondary_action?.label,
      "View progress",
      stage,
    );
  }

  const delegatedTrustedResult = view(
    source(projection(), { delegated_work: delegatedWork("result_ready") }),
  );
  assert.equal(delegatedTrustedResult.known_attention_count, 1);
  assert.equal(
    delegatedTrustedResult.highlighted_item.attention_category,
    "result_review",
  );
  assert.equal(
    delegatedTrustedResult.primary_action?.label,
    "Review result",
  );

  const reconciliation = view(source(projection({
    goal: "Reconcile the interrupted observation",
    run: {
      run_ref: "run:reconciliation",
      status: "paused",
      mode: "interactive",
      started_at: "2026-07-23T00:00:00.000Z",
      updated_at: "2026-07-23T00:03:00.000Z",
      public_reason: "Runtime ownership changed.",
      reconciliation_required: true,
      packet_ref: null,
      receipt_available: false,
    },
  })));
  assert.equal(reconciliation.known_attention_count, 1);
  assert.equal(
    reconciliation.highlighted_item.attention_category,
    "reconciliation",
  );
  assert.equal(reconciliation.primary_action?.label, "Review current work");

  const deferredBeforeDue = view(source(projection({
    goal: "Wait for the stated revisit condition",
    attention: [],
  })));
  assert.equal(deferredBeforeDue.known_attention_count, 0);
  assert.equal(deferredBeforeDue.focus, "ready_to_continue");

  const deferredNowDue = view(source(projection({
    attention: [{
      attention_id: "proposal:deferred-now-due",
      proposal_id: "proposal:deferred-now-due",
      summary: "A deferred decision is now due for review",
      created_at: "2026-07-23T00:04:00.000Z",
      pending_candidate_count: 1,
      priority: 40,
      signals: ["interactive"],
      reason: "Its exact revisit condition is now satisfied.",
      workbench_entry: null,
      action_href: "/workbench/semantic-review?proposal=deferred-now-due",
      action_label: "Review due decision",
      lineage: [],
    }],
  })));
  assert.equal(deferredNowDue.known_attention_count, 1);
  assert.equal(
    deferredNowDue.highlighted_item.attention_category,
    "pending_review",
  );

  const settledTransition = view(source(projection({
    attention: [{
      attention_id: "proposal:settled",
      proposal_id: "proposal:settled",
      summary: "A settled change remains in history",
      created_at: "2026-07-23T00:04:00.000Z",
      pending_candidate_count: 0,
      priority: 1,
      signals: ["interactive"],
      reason: "The change was already applied.",
      workbench_entry: {
        entry_version: "semantic_workbench_entry.v0.1",
        workspace_id: "workspace:test",
        project_id: "project:test",
        origin: "interactive",
        href: "/workbench/semantic-review?proposal=settled",
        action_label: "See what changed",
        reason: "The change was already applied.",
        review_required: false,
        server_scope_validation_required: true,
        projection_only: true,
        semantic_authority_granted: false,
        entry_state: "transition_applied",
        source: {
          record_kind: "episode_delta_proposal",
          record_id: "proposal:settled",
        },
      },
      action_href: null,
      action_label: "See what changed",
      lineage: [],
    }],
  })));
  assert.equal(settledTransition.known_attention_count, 0);
  assert.equal(settledTransition.focus, "ready_to_continue");
  assert.equal(
    settledTransition.continuity_items[0]?.requires_human_attention,
    false,
  );

  const recentChange = view(source(projection({
    goal: "Separate work",
    recent: [{
      activity_kind: "review_decision",
      summary: "The verification plan changed",
      occurred_at: "2026-07-23T00:05:00.000Z",
      outcome: "recorded",
      workbench_entry: null,
      lineage: [],
    }],
  })));
  assert.equal(recentChange.known_attention_count, 0);
  assert.equal(recentChange.highlighted_item.source_family, "continuation");
  assert.notEqual(recentChange.continuity_items[0]?.work_name, "Separate work");
  assert.doesNotMatch(recentChange.continuity_items[0]!.meaningful_state, /since/u);
  assert.equal(
    recentChange.continuity_items[0]?.source_family,
    "recent_change",
  );

  const duplicateIntervention = view(source(projection({
    attention: [
      {
        attention_id: "proposal:duplicate-a",
        proposal_id: "proposal:duplicate-a",
        summary: "Review the bounded intervention",
        created_at: "2026-07-23T00:06:00.000Z",
        pending_candidate_count: 1,
        priority: 10,
        signals: ["blocked"],
        reason: "Safe continuation is blocked.",
        workbench_entry: null,
        action_href: "/workbench/semantic-review?intervention=one",
        action_label: "Review intervention",
        lineage: [],
      },
      {
        attention_id: "proposal:duplicate-b",
        proposal_id: "proposal:duplicate-b",
        summary: "The same intervention appears from another source",
        created_at: "2026-07-23T00:06:01.000Z",
        pending_candidate_count: 1,
        priority: 20,
        signals: ["interactive"],
        reason: "It has the same bounded destination.",
        workbench_entry: null,
        action_href: "/workbench/semantic-review?intervention=one",
        action_label: "Review intervention",
        lineage: [],
      },
    ],
  })));
  assert.equal(duplicateIntervention.known_attention_count, 1);
  assert.equal(duplicateIntervention.known_continuity_item_count, 1);
  assert.equal(duplicateIntervention.continuity_items.length, 0);

  const equalClassInputs = [
    {
      attention_id: "proposal:equal-a",
      proposal_id: "proposal:equal-a",
      summary: "Equal review A",
      created_at: "2026-07-23T00:07:00.000Z",
      pending_candidate_count: 1,
      priority: 30,
      signals: ["interactive" as const],
      reason: "A consequential review is pending.",
      workbench_entry: null,
      action_href: "/workbench/semantic-review?equal=a",
      action_label: "Review A",
      lineage: [],
    },
    {
      attention_id: "proposal:equal-b",
      proposal_id: "proposal:equal-b",
      summary: "Equal review B",
      created_at: "2026-07-23T00:07:00.000Z",
      pending_candidate_count: 1,
      priority: 30,
      signals: ["interactive" as const],
      reason: "A consequential review is pending.",
      workbench_entry: null,
      action_href: "/workbench/semantic-review?equal=b",
      action_label: "Review B",
      lineage: [],
    },
  ];
  const deterministicA = view(source(projection({
    attention: equalClassInputs,
  })));
  const deterministicB = view(source(projection({
    attention: [...equalClassInputs].reverse(),
  })));
  assert.deepEqual(
    [
      deterministicA.highlighted_item.item_id,
      ...deterministicA.continuity_items.map((item) => item.item_id),
    ],
    [
      deterministicB.highlighted_item.item_id,
      ...deterministicB.continuity_items.map((item) => item.item_id),
    ],
  );

  const locallyBoundedInputs: ProjectHomeProjectionV01["attention"]["items"] =
    Array.from({ length: 7 }, (_, index) => ({
      attention_id: `proposal:bounded-${index}`,
      proposal_id: `proposal:bounded-${index}`,
      summary: `Bounded review ${index}`,
      created_at: `2026-07-23T00:0${index}:00.000Z`,
      pending_candidate_count: 1,
      priority: 50,
      signals: ["interactive"],
      reason: "A consequential review is pending.",
      workbench_entry: null,
      action_href: `/workbench/semantic-review?bounded=${index}`,
      action_label: `Review ${index}`,
      lineage: [],
    }));
  const bounded = view(source(projection({
    attention: locallyBoundedInputs,
  })));
  assert.equal(1 + bounded.continuity_items.length, 5);
  assert.equal(bounded.known_attention_count, 7);
  assert.equal(bounded.attention_count_status, "complete");
  assert.equal(bounded.known_continuity_item_count, 7);
  assert.equal(bounded.locally_omitted_item_count, 2);
  assert.equal(bounded.source_omitted_attention_count, 0);

  const upstreamBounded = view(source(projection({
    attention: locallyBoundedInputs.slice(0, 5),
    attentionTotalCount: 7,
  })));
  assert.equal(1 + upstreamBounded.continuity_items.length, 5);
  assert.equal(upstreamBounded.known_attention_count, 5);
  assert.equal(upstreamBounded.attention_count_status, "lower_bound");
  assert.equal(upstreamBounded.known_continuity_item_count, 5);
  assert.equal(upstreamBounded.locally_omitted_item_count, 0);
  assert.equal(upstreamBounded.source_omitted_attention_count, 2);
  assert.deepEqual(upstreamBounded.source_attention_destination, {
    label: "Review project attention",
    href: "/workbench/semantic-review",
  });
  assert.match(
    upstreamBounded.continuity_summary,
    /at least 5 known items genuinely need you/u,
  );
  assert.equal(
    [
      upstreamBounded.highlighted_item,
      ...upstreamBounded.continuity_items,
    ].some((item) => /Bounded review [56]/u.test(item.work_name)),
    false,
  );
  assert.equal(
    upstreamBounded.continuity_items.some(
      (item) => item.item_id === upstreamBounded.highlighted_item.item_id,
    ),
    false,
  );
  assert.equal((upstreamBounded.primary_action === null ? 0 : 1) <= 1, true);

  const inconsistentUpstream = view(source(projection({
    attention: locallyBoundedInputs.slice(0, 5),
    attentionTotalCount: 4,
  })));
  assert.equal(inconsistentUpstream.known_attention_count, 5);
  assert.equal(
    inconsistentUpstream.attention_count_status,
    "source_incomplete",
  );
  assert.equal(inconsistentUpstream.source_omitted_attention_count, null);
  assert.match(
    inconsistentUpstream.continuity_summary,
    /complete project attention count is unavailable/u,
  );

  const unavailableDelegated = view(source(projection(), {
    delegated_work: delegatedWork("unavailable"),
  }));
  assert.equal(unavailableDelegated.known_attention_count, 0);
  assert.equal(unavailableDelegated.primary_action, null);

  const terminalDelegated = view(source(projection(), {
    delegated_work: delegatedWork("failed"),
  }));
  assert.equal(terminalDelegated.known_attention_count, 0);
  assert.equal(terminalDelegated.primary_action, null);

  for (const composed of [
    noProjects,
    running,
    delegatedWaiting,
    delegatedTrustedResult,
    resultReady,
    bounded,
    upstreamBounded,
  ]) {
    assert.equal(
      composed.continuity_items.some(
        (item) => item.item_id === composed.highlighted_item.item_id,
      ),
      false,
    );
    assert.equal(composed.highlighted_item.projection_only, true);
    assert.equal(
      composed.highlighted_item.semantic_authority_granted,
      false,
    );
    assert.equal((composed.primary_action === null ? 0 : 1) <= 1, true);
  }

  const ordinaryPublicCopy = [
    resultReady.heading,
    resultReady.situation,
    resultReady.continuity_summary,
    resultReady.highlighted_item.work_name,
    resultReady.highlighted_item.meaningful_state,
    resultReady.highlighted_item.last_meaningful_change?.summary ?? "",
    resultReady.highlighted_item.consequential_detail ?? "",
  ].join(" ");
  assert.doesNotMatch(
    ordinaryPublicCopy,
    /TaskContextPacket|RunReceipt|CriterionAssessment|ReviewDecision|StateTransitionReceipt|packet fingerprint/u,
  );

  assert.equal(ordinaryActionLabel("pending_proposal"), "Review suggested change");
  assert.equal(ordinaryActionLabel("transition_applied"), "See what changed");
  assert.equal(
    publicBlankStateTextV01("TaskContextPacket, packet fingerprint, and lineage"),
    "work instructions, source check, and source history",
  );

  let successClosed = 0;
  const closableSuccess = { close: () => { successClosed += 1; } } as unknown as Database.Database;
  await loadBlankStateSourceV01(
    { route_mode: "canonical" },
    {
      open_database: () => closableSuccess,
      read_source: async () => source(null),
    },
  );
  assert.equal(successClosed, 1);

  let failureClosed = 0;
  const closableFailure = { close: () => { failureClosed += 1; } } as unknown as Database.Database;
  await assert.rejects(
    loadBlankStateSourceV01(
      { route_mode: "canonical" },
      {
        open_database: () => closableFailure,
        read_source: async () => { throw new Error("bounded source failure"); },
      },
    ),
    /bounded source failure/u,
  );
  assert.equal(failureClosed, 1);

  const emptyRoot = await loadBlankStateSourceV01(
    { route_mode: "canonical" },
    { open_database: openDatabase },
  );
  assert.equal(emptyRoot.project_resolution, "none");
  assert.equal(emptyRoot.recent_projects.length, 0);

  const db = openDatabase();
  const workspace = getOrCreateDefaultWorkspaceIdentityV01(db, {
    now: () => "2026-07-23T01:00:00.000Z",
    create_uuid: () => "00000000-0000-4000-8000-000000000001",
  });
  const projectA = getOrCreateCanonicalProjectForLocalRootV01(db, {
    workspace_id: workspace.workspace_id,
    local_root: {
      local_root_ref_version: "local_project_root_ref.v0.1",
      ref_kind: "local_project_root",
      path_flavor: process.platform === "win32" ? "win32" : "posix",
      normalized_path: projectARoot,
    },
    display_name: "Project A",
  }, {
    now: () => "2026-07-23T01:00:01.000Z",
    create_uuid: () => "00000000-0000-4000-8000-00000000000a",
  });
  const projectB = getOrCreateCanonicalProjectForLocalRootV01(db, {
    workspace_id: workspace.workspace_id,
    local_root: {
      local_root_ref_version: "local_project_root_ref.v0.1",
      ref_kind: "local_project_root",
      path_flavor: process.platform === "win32" ? "win32" : "posix",
      normalized_path: projectBRoot,
    },
    display_name: "Project B",
  }, {
    now: () => "2026-07-23T01:00:02.000Z",
    create_uuid: () => "00000000-0000-4000-8000-00000000000b",
  });
  touchRecentProjectV01(db, { workspace_id: workspace.workspace_id, project_id: projectA.project.project_id, now: "2026-07-23T01:00:03.000Z" });
  touchRecentProjectV01(db, { workspace_id: workspace.workspace_id, project_id: projectB.project.project_id, now: "2026-07-23T01:00:04.000Z" });
  selectActiveProjectV01(db, {
    workspace_id: workspace.workspace_id,
    project_id: projectA.project.project_id,
    now: "2026-07-23T01:00:05.000Z",
    expected_project_id: null,
    expected_revision: null,
  });
  db.close();

  const canonical = await loadBlankStateSourceV01({ route_mode: "canonical" }, { open_database: openDatabase });
  assert.equal(canonical.projection?.project_id, projectA.project.project_id);
  assert.equal(canonical.route_mode, "canonical");
  await assertGuideBriefMarkup(canonical);
  await assertCompletedCardMarkup(canonical, latestResult);

  const management = await loadBlankStateSourceV01({ route_mode: "project_management" }, { open_database: openDatabase });
  assert.equal(management.projection?.project_id, projectA.project.project_id);
  assert.equal(management.recent_projects.length, 2);

  const viewedActive = await loadBlankStateSourceV01({ route_mode: "viewed_project", requested_project_id: projectA.project.project_id }, { open_database: openDatabase });
  assert.equal(viewedActive.projection?.project_summary.is_active, true);
  const viewedInactive = await loadBlankStateSourceV01({ route_mode: "viewed_project", requested_project_id: projectB.project.project_id }, { open_database: openDatabase });
  assert.equal(viewedInactive.projection?.project_summary.is_active, false);
  await assertHomeResponsibility(canonical, viewedInactive);
  const invalid = await loadBlankStateSourceV01({ route_mode: "viewed_project", requested_project_id: "project:missing" }, { open_database: openDatabase });
  assert.equal(invalid.project_resolution, "not_found");

  renameSync(projectARoot, `${projectARoot}-moved`);
  const missing = await loadBlankStateSourceV01({ route_mode: "canonical" }, { open_database: openDatabase });
  assert.equal(missing.projection?.project_summary.root_availability, "missing");

  console.log(JSON.stringify({
    assertion_sites: 185,
    rendered_completed_result_cards: true,
    rendered_guide_brief: true,
    blank_state_focuses: [
      "no_projects",
      "project_choice",
      "viewed_project_inactive",
      "project_root_unavailable",
      "work_in_progress",
      "result_ready",
      "attention_required",
      "ready_to_continue",
    ],
    source_routes: ["canonical", "project_management", "viewed_project"],
    semantic_authority_granted: false,
  }));
}

main()
  .finally(() => rmSync(root, { recursive: true, force: true }))
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
