#!/usr/bin/env node
import { applyCanonicalDatabaseMigrations } from "./canonical-database-migrations.mjs";
import { withOwnedDatabase } from "../lib/db/connection-ownership.mjs";
import type { ProjectSelectionRevision } from "../lib/vnext/project-selection";
import { differentSelectionRevision } from "./test-selection-observation";
import assert from "node:assert/strict";
import { channel } from "node:diagnostics_channel";
import { Writable } from "node:stream";
import { canonicalChildAcceptanceFailure, runCanonicalChild } from "./canonical-child-runner.mjs";
import {
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import Database from "better-sqlite3";

import {
  RECOVERY_PRIVATE_LEGACY_OBSERVE_REASON,
  RECOVERY_PRIVATE_LEGACY_OBSERVE_SOURCE_AGENT_ID,
  RECOVERY_PRIVATE_LEGACY_OBSERVE_STATE_KEYS,
  RECOVERY_PRIVATE_MATERIAL_MARKER,
  RECOVERY_PRIVATE_OBSERVATION_STATE_KEY,
  RECOVERY_PRIVATE_STATE_VALUE_MARKER,
} from "../lib/db/recovery-private-material-contract.mjs";

import {
  listStateDeltaProposals,
  listStateEntries,
  listStateTransitions,
  openDatabase,
  type StateEntry,
} from "../lib/db";
import { collectAugnesDeltaProjectionInput } from "../lib/augnes-delta/source-collector";
import { buildMockProposals } from "../lib/observe/delta-compiler";
import { createObservePostHandlerV01 } from "../lib/observe/observe-route-handler";
import {
  buildCurrentWorkingPerspectiveRuntimeReadModel,
  collectCurrentWorkingPerspectiveInput,
} from "../lib/perspective/current-working-perspective-source";
import { buildMockRecommendations, validatePlanRequest } from "../lib/planner/planner";
import { projectPlannerModelMaterial } from "../lib/vnext/model-gateway/openai/planner-codec";
import { createPlannerPostHandlerV01 } from "../lib/planner/planner-route-handler";
import { buildStateBrief } from "../lib/state/brief";
import { buildTemporalPreviewContext } from "../lib/temporal-interpretation/context";
import { projectTemporalConditions } from "../lib/temporal-interpretation/conditions";
import { buildConditionPreviewContext } from "../lib/temporal-interpretation/condition-context";
import { buildMockTemporalPreview } from "../lib/temporal-interpretation/mock";
import { createTemporalPreviewPostHandlerV01 } from "../lib/temporal-interpretation/preview-route-handler";
import type { TemporalPreviewContext } from "../lib/temporal-interpretation/types";
import {
  invokeObserveModelGatewayV01,
  invokePlannerModelGatewayV01,
  invokeStrategicAdvantageTransferModelGatewayV01,
  invokeTemporalModelGatewayV01,
  type ObserveModelGatewayDependenciesV01,
  type PlannerModelGatewayDependenciesV01,
  type TemporalModelGatewayDependenciesV01,
} from "../lib/vnext/model-gateway/model-gateway";
import {
  MODEL_INVOCATION_ENVELOPE_VERSION_V01,
  OBSERVE_MODEL_GATEWAY_PURPOSE_V01,
  PLANNER_MODEL_GATEWAY_PURPOSE_V01,
  STRATEGIC_ADVANTAGE_TRANSFER_MODEL_GATEWAY_PURPOSE_V01,
  TEMPORAL_MODEL_GATEWAY_PURPOSE_V01,
  isModelGatewayInvocationErrorV01,
  type ModelAdapterSessionV01,
  type ModelAdapterV01,
  type ModelGatewayExecutionModeV01,
  type ModelGatewayPolicyAuthorizationV01,
  type ModelInvocationReceiptV02,
  type ObserveModelInvocationEnvelopeV01,
  type PlannerModelInvocationEnvelopeV01,
  type StrategicAdvantageTransferModelInvocationEnvelopeV01,
  type TemporalModelInvocationEnvelopeV01,
} from "../lib/vnext/model-gateway/contracts";
import {
  createOpenAIResponsesAdapterV01,
  type OpenAIResponsesTransportV01,
} from "../lib/vnext/model-gateway/openai/responses-adapter";
import { validateModelInvocationReceiptV02 } from "../lib/vnext/model-gateway/model-invocation-receipt";
import {
  buildModelGatewayCostAuthorityV01,
  buildModelGatewayCostBudgetV01,
} from "../lib/vnext/model-gateway/cost-authority";
import { projectModelInvocationReceiptToRunReceiptEntryV02 } from "../lib/vnext/model-gateway/run-receipt-projection";
import {
  canonicalizeProtocolValueV01,
  createProtocolSha256V01,
} from "../lib/vnext/protocol-primitives";
import {
  getOrCreateCanonicalProjectForLocalRootV01,
  getOrCreateDefaultWorkspaceIdentityV01,
  normalizeLocalProjectRootRefV01,
} from "../lib/vnext/persistence/project-identity-registry";
import {
  selectActiveProjectV01,
  touchRecentProjectV01,
} from "../lib/vnext/persistence/project-lifecycle-registry";
import {
  strategicModelInputFixtureV01,
  strategicModelOutputFixtureV01,
} from "./vnext-protocol-conformance/strategic-advantage-transfer";
import { runOperationalReentryMatchedCohortConformanceV02 } from "./vnext-protocol-conformance/operational-reentry-matched-cohort-v0-2";

const WORKSPACE_UUID = "11111111-1111-4111-8111-111111111111";
const PROJECT_A_UUID = "22222222-2222-4222-8222-222222222222";
const PROJECT_B_UUID = "33333333-3333-4333-8333-333333333333";
const UNKNOWN_PROJECT_ID = "project:44444444-4444-4444-8444-444444444444";
const UNKNOWN_WORKSPACE_ID = "workspace:55555555-5555-4555-8555-555555555555";
const HOSTILE_SENTINEL = "gateway-hostile-material-7dcf9c";
const CREDENTIAL_SENTINEL = "gateway-test-credential-must-not-escape";
const TRANSIENT_OBSERVE_SENTINEL =
  "opaque-observe-input-gateway-persistence-4d79bc2e";
const TOKEN_SHAPED_OBSERVE_SENTINEL =
  "sk-proj-gateway-persistence-refusal-95a32e6c";
const LEGACY_RECOVERY_READER_SCOPE = "project:augnes" as const;
const LEGACY_RECOVERY_READER_CONTROL_KEY = "product.reader_control";
const LEGACY_RECOVERY_READER_CONTROL_VALUE = "visible-reader-control";
const LEGACY_RECOVERY_SAFE_PREDECESSOR_KEY = "implementation.stack";
const LEGACY_RECOVERY_SAFE_PREDECESSOR_VALUE =
  "TypeScript and SQLite with explicit review boundaries.";
const LEGACY_RECOVERY_SAFE_PREDECESSOR_REASON =
  "Reviewed implementation stack predecessor.";
const TARGETED_LIFECYCLE_TIMEOUT_MS = 500;
const TEST_STAGE_OBSERVATION_TIMEOUT_MS = 2_000;
const root = mkdtempSync(path.join(tmpdir(), "augnes-model-gateway-"));
const databasePath = path.join(root, "gateway.db");
const projectARoot = path.join(root, "alpha", "same-name-repository");
const projectBRoot = path.join(root, "beta", "same-name-repository");
const originalDatabasePath = process.env.AUGNES_DB_PATH;
const undiciChannel = channel("undici:request:create");
let undiciRequests = 0;
const onUndiciRequest = () => {
  undiciRequests += 1;
};

async function assertGatewayIsolationAndParity() {
  const results: Array<Record<string, unknown>> = [];
  for (const entry of ["local_capability", "project_home", "pc5_capability", "review_material", "semantic_review", "codec_composition", "codec_parity"]) {
    const environment = { ...process.env, AUGNES_DB_PATH: path.join(root, "capability-unopened.db") };
    for (const key of ["OPENAI_API_KEY", "OPENAI_MODEL", "ANTHROPIC_API_KEY", "AZURE_OPENAI_API_KEY", "GOOGLE_API_KEY",
      "HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY", "NO_PROXY", "http_proxy", "https_proxy", "all_proxy", "no_proxy"]) {
      delete environment[key as keyof typeof environment];
    }
    const captured = { stdout: "", stderr: "", bytes: 0 };
    const sink = (name: "stdout" | "stderr") => new Writable({
      write(chunk: Buffer, _encoding, done) {
        captured.bytes += chunk.length;
        if (captured.bytes <= 65_536) captured[name] += chunk.toString("utf8");
        done();
      },
    });
    const stdout = sink("stdout"), stderr = sink("stderr");
    const timeoutMs = 20_000;
    const result = await runCanonicalChild({
      suite: "model-capability-isolation", label: entry, command: process.execPath,
      args: ["--import", "tsx", ...(entry === "codec_composition" ? ["scripts/fixtures/model-gateway-composition-child.cjs"] : entry === "codec_parity" ? ["scripts/test-model-gateway-codec-parity.ts"] : ["scripts/fixtures/model-capability-isolation-child.cjs", entry])],
      cwd: process.cwd(), env: environment, timeoutMs, heartbeatMs: 0,
      resourceOwner: undefined,
      // The JS runner only calls write(); its defaults infer the narrower TTY types.
      stdout: stdout as typeof process.stdout,
      stderr: stderr as typeof process.stderr,
      log: () => {},
    });
    stdout.end();
    stderr.end();
    const failure = canonicalChildAcceptanceFailure(result, {
      suite: "model-capability-isolation", timeoutMs, requireNaturalExit: true,
    });
    assert.equal(failure, null, `${failure?.message ?? ""}\n${captured.stderr}`);
    assert(captured.bytes <= 65_536, "bounded capability child output required");
    const summary = JSON.parse(captured.stdout) as Record<string, unknown>;
    assert.equal(summary.entry, entry);
    assert.equal(summary.status, "pass");
    results.push(summary);
  }
  return results;
}

void main().catch((error) => {
  console.error("model_gateway_test_failed");
  if (isModelGatewayInvocationErrorV01(error)) console.error(error.code);
  else if (error instanceof Error) console.error(error.message);
  process.exitCode = 1;
});

async function main() {
  mkdirSync(projectARoot, { recursive: true });
  mkdirSync(projectBRoot, { recursive: true });
  initializeDatabase();
  process.env.AUGNES_DB_PATH = databasePath;
  undiciChannel.subscribe(onUndiciRequest);

  try {
    const gatewayIsolationAndParity = await assertGatewayIsolationAndParity();
    const fixture = registerProjects();
    const metrics = {
      live_transport_calls: 0,
      zero_model_transport_calls: 0,
      blocked_transport_calls: 0,
      timeout_transport_calls: 0,
      cancellation_transport_calls: 0,
      hostile_body_reads: 0,
    };

    const capturedLiveRequests: Parameters<OpenAIResponsesTransportV01>[0][] = [];
    const liveAdapter = createOpenAIResponsesAdapterV01({
      environment: { OPENAI_API_KEY: CREDENTIAL_SENTINEL, OPENAI_MODEL: "test-model" },
      transport: async (request) => {
        metrics.live_transport_calls += 1;
        capturedLiveRequests.push(request);
        return providerSuccess();
      },
    });

    const liveHandler = createObservePostHandlerV01({
      gateway_dependencies: { adapter: liveAdapter },
    });
    const liveResponse = await liveHandler(
      observeRequest(fixture, {
        message: "Augnes should retain a review-only proposal.",
        execution_mode: "live",
      }),
    );
    assert.equal(liveResponse.status, 201);
    const live = await liveResponse.json();
    assert.equal(metrics.live_transport_calls, 1);
    assert.equal(live.compiler, "openai");
    assert.equal(live.proposals[0]?.state_key, "product.name");
    assert.equal(live.workspace_id, fixture.workspaceId);
    assert.equal(live.project_id, fixture.projectAId);
    assert.equal(live.model_invocation_receipt.workspace_id, fixture.workspaceId);
    assert.equal(live.model_invocation_receipt.project_id, fixture.projectAId);
    assert.equal(live.model_invocation_receipt.execution_mode, "live");
    assert.equal(live.model_invocation_receipt.egress_attempted, true);
    assert.deepEqual(live.model_invocation_receipt.usage, {
      basis: "provider_report",
      quality: "reported",
      source: "provider_response",
      input_tokens: 80,
      output_tokens: 24,
      total_tokens: 104,
    });
    const livePayload = JSON.parse(capturedLiveRequests[0]!.body);
    const dynamicInput = JSON.parse(livePayload.input[1].content[0].text);
    assert.equal(dynamicInput.project_id, fixture.projectAId);
    assert.equal(Object.hasOwn(dynamicInput, "workspace_id"), false);
    assert.equal(livePayload.store, false);
    assert.equal(livePayload.max_output_tokens, 2_048);
    assert.equal(JSON.stringify(livePayload).includes(CREDENTIAL_SENTINEL), false);
    assertNoPrivateMaterial(live.model_invocation_receipt);
    assertPersistedObserveMessageIsMarker(live.message_id);
    const semanticReceiptContradictions =
      assertModelInvocationReceiptSemanticMatrix(
        live.model_invocation_receipt,
      );

    const noCredentialAdapter = createOpenAIResponsesAdapterV01({
      environment: {},
      transport: async () => {
        metrics.zero_model_transport_calls += 1;
        return providerSuccess();
      },
    });
    const noCredentialHandler = createObservePostHandlerV01({
      gateway_dependencies: { adapter: noCredentialAdapter },
    });
    const noCredentialResponse = await noCredentialHandler(
      observeRequest(fixture, {
        message: "README remains required.",
        execution_mode: "live",
      }),
    );
    assert.equal(noCredentialResponse.status, 201);
    const noCredential = await noCredentialResponse.json();
    assert.equal(metrics.zero_model_transport_calls, 0);
    assert.equal(noCredential.compiler, "mock");
    assert.equal(noCredential.proposals[0]?.state_key, "submission.requires_readme");
    assert.equal(noCredential.model_invocation_receipt.execution_mode, "deterministic");
    assert.equal(noCredential.model_invocation_receipt.selection_reason, "provider_unavailable");
    assert.equal(noCredential.model_invocation_receipt.egress_attempted, false);
    assertPersistedObserveMessageIsMarker(noCredential.message_id);

    const beforeTransientObserve = openDatabase();
    const beforeTransientObserveCounts = rowCounts(beforeTransientObserve);
    beforeTransientObserve.close();
    const transientObserveResponse = await createObservePostHandlerV01()(
      observeRequest(fixture, {
        message: TRANSIENT_OBSERVE_SENTINEL,
        execution_mode: "deterministic",
      }),
    );
    assert.equal(transientObserveResponse.status, 201);
    const transientObserve = await transientObserveResponse.json();
    assert.deepEqual(transientObserve.proposals, []);
    assertPersistedObserveMessageIsMarker(transientObserve.message_id);
    const afterTransientObserve = openDatabase();
    assert.deepEqual(rowCounts(afterTransientObserve), {
      ...beforeTransientObserveCounts,
      messages: beforeTransientObserveCounts.messages + 1,
    });
    const persistedTransientProposalCount = afterTransientObserve
        .prepare(
          `SELECT COUNT(*) AS count
             FROM state_delta_proposals
            WHERE state_key = ?
               OR instr(COALESCE(before_value, ''), ?) > 0
               OR instr(after_value, ?) > 0`,
        )
        .get(
          RECOVERY_PRIVATE_OBSERVATION_STATE_KEY,
          TRANSIENT_OBSERVE_SENTINEL,
          TRANSIENT_OBSERVE_SENTINEL,
        ) as { count: number };
    assert.equal(
      persistedTransientProposalCount.count,
      0,
    );
    afterTransientObserve.close();
    assert.equal(readFileSync(databasePath).includes(TRANSIENT_OBSERVE_SENTINEL), false);

    const beforeTokenShapedObserve = openDatabase();
    const beforeTokenShapedObserveCounts = rowCounts(beforeTokenShapedObserve);
    beforeTokenShapedObserve.close();
    const tokenShapedObserveResponse = await createObservePostHandlerV01()(
      observeRequest(fixture, {
        message: TOKEN_SHAPED_OBSERVE_SENTINEL,
        execution_mode: "deterministic",
      }),
    );
    assert.equal(tokenShapedObserveResponse.status, 400);
    assert.equal(
      (await tokenShapedObserveResponse.text()).includes(
        TOKEN_SHAPED_OBSERVE_SENTINEL,
      ),
      false,
    );
    const afterTokenShapedObserve = openDatabase();
    assert.deepEqual(
      rowCounts(afterTokenShapedObserve),
      beforeTokenShapedObserveCounts,
    );
    afterTokenShapedObserve.close();
    assert.equal(
      readFileSync(databasePath).includes(TOKEN_SHAPED_OBSERVE_SENTINEL),
      false,
    );
    const legacyRecoveryReaderBoundary =
      assertSanitizedLegacyFallbackExcludedFromReaders();

    const explicitDeterministic = await invokeObserveModelGatewayV01(
      envelope(fixture, { mode: "deterministic", message: "README remains required." }),
      gatewayDependencies(liveAdapter),
    );
    assert.equal(metrics.live_transport_calls, 1);
    assert.equal(explicitDeterministic.compiler, "mock");
    assert.equal(
      explicitDeterministic.model_invocation_receipt.selection_reason,
      "explicit_deterministic",
    );
    assert.equal(explicitDeterministic.model_invocation_receipt.egress_attempted, false);

    const missingIdentity = await liveHandler(
      new Request("http://localhost/api/observe", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message: HOSTILE_SENTINEL }),
      }),
    );
    assert.equal(missingIdentity.status, 400);
    assert.equal(metrics.live_transport_calls, 1);
    assert.equal((await missingIdentity.text()).includes(HOSTILE_SENTINEL), false);

    await assertScopeRefusal(
      { ...envelope(fixture), project_id: UNKNOWN_PROJECT_ID },
      liveAdapter,
      metrics,
    );
    await assertScopeRefusal(
      { ...envelope(fixture), workspace_id: UNKNOWN_WORKSPACE_ID },
      liveAdapter,
      metrics,
    );
    await assertScopeRefusal(
      {
        ...envelope(fixture),
        policy: {
          invocation_origin: "interactive",
          expected_active_project_id: fixture.projectBId,
          expected_active_selection_revision: fixture.activeRevision,
        },
      },
      liveAdapter,
      metrics,
    );
    await assertScopeRefusal(
      {
        ...envelope(fixture),
        project_root: {
          path_flavor: fixture.projectBRoot.path_flavor,
          normalized_path: fixture.projectBRoot.normalized_path,
        },
      },
      liveAdapter,
      metrics,
    );

    const invalidVariants: unknown[] = [
      { ...envelope(fixture), purpose: "unsupported" },
      { ...envelope(fixture), data_classification: undefined },
      { ...envelope(fixture), provenance_refs: [] },
      { ...envelope(fixture), provenance_refs: [HOSTILE_SENTINEL] },
      {
        ...envelope(fixture),
        privacy: { provider_egress: "deny", retention_class: "none" },
      },
      { ...envelope(fixture), execution_mode: "unsupported" },
      { ...envelope(fixture), timeout_ms: 0 },
      {
        ...envelope(fixture),
        budget: {
          max_input_bytes: 98_304,
          max_output_tokens: 2_048,
          max_provider_calls: 0,
        },
      },
    ];
    for (const invalidEnvelope of invalidVariants) {
      const failure = await captureGatewayFailure(
        invalidEnvelope,
        gatewayDependencies(liveAdapter),
      );
      assert.equal(failure.code, "model_gateway_invalid_envelope");
      assert.equal(failure.receipt, null);
      assert.equal(JSON.stringify(failure).includes(HOSTILE_SENTINEL), false);
    }
    assert.equal(metrics.live_transport_calls, 1);

    const policyFailure = await captureGatewayFailure(
      {
        ...envelope(fixture, { mode: "deterministic" }),
        policy: {
          invocation_origin: "policy_triggered",
          automation_control_revision: 1,
          work_id: "work:test-policy-refusal",
          run_id: "run:test-policy-refusal",
          grant_id: "grant:test-policy-refusal",
          grant_fingerprint:
            "sha256:dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd",
        },
      },
      gatewayDependencies(liveAdapter),
    );
    assert.equal(policyFailure.code, "model_gateway_policy_refused");
    assert.equal(metrics.live_transport_calls, 1);
    const hostilePolicyFailure = await captureGatewayFailure(
      {
        ...envelope(fixture, { mode: "deterministic" }),
        policy: {
          invocation_origin: "policy_triggered",
          automation_control_revision: 1,
          work_id: "work:test-hostile-policy-refusal",
          run_id: "run:test-hostile-policy-refusal",
          grant_id: "grant:test-hostile-policy-refusal",
          grant_fingerprint:
            "sha256:eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee",
        },
      },
      {
        ...gatewayDependencies(liveAdapter),
        authorize_policy_invocation() {
          throw new Error(HOSTILE_SENTINEL);
        },
      },
    );
    assert.equal(hostilePolicyFailure.code, "model_gateway_policy_refused");
    assert.equal(JSON.stringify(hostilePolicyFailure).includes(HOSTILE_SENTINEL), false);
    assert.equal(metrics.live_transport_calls, 1);

    const deepState = stateEntry(fixture.projectAId, {
      nested: { deeper: { secret: HOSTILE_SENTINEL } },
    });
    const boundedLogs: string[] = [];
    const originalBoundedConsoleError = console.error;
    console.error = (...values: unknown[]) => {
      boundedLogs.push(values.map(String).join(" "));
    };
    const boundedFailure = await captureGatewayFailure(
      envelope(fixture, { currentState: [deepState] }),
      gatewayDependencies(
        createOpenAIResponsesAdapterV01({
          environment: { OPENAI_API_KEY: CREDENTIAL_SENTINEL },
          transport: async () => {
            metrics.blocked_transport_calls += 1;
            return providerSuccess();
          },
        }),
      ),
    ).finally(() => {
      console.error = originalBoundedConsoleError;
    });
    assert.equal(boundedFailure.code, "model_gateway_egress_refused");
    assert.equal(metrics.blocked_transport_calls, 0);
    assert.equal(JSON.stringify(boundedFailure).includes(HOSTILE_SENTINEL), false);
    assert.equal(boundedLogs.join("\n").includes(HOSTILE_SENTINEL), false);
    assertNoPrivateMaterial(boundedFailure.receipt);

    const tinyBudgetFailure = await captureGatewayFailure(
      {
        ...envelope(fixture),
        budget: {
          max_input_bytes: 1,
          max_output_tokens: 1,
          max_provider_calls: 1,
        },
      },
      gatewayDependencies(
        createOpenAIResponsesAdapterV01({
          environment: { OPENAI_API_KEY: CREDENTIAL_SENTINEL },
          transport: async () => {
            metrics.blocked_transport_calls += 1;
            return providerSuccess();
          },
        }),
      ),
    );
    assert.equal(tinyBudgetFailure.code, "model_gateway_egress_refused");
    assert.equal(metrics.blocked_transport_calls, 0);

    const preCancelled = new AbortController();
    preCancelled.abort();
    const preCancelledFailure = await captureGatewayFailure(
      envelope(fixture, { signal: preCancelled.signal }),
      gatewayDependencies(liveAdapter),
    );
    assert.equal(preCancelledFailure.code, "model_gateway_cancelled");
    assert.equal(preCancelledFailure.receipt?.status, "cancelled");
    assert.equal(preCancelledFailure.receipt?.egress_attempted, false);
    assert.equal(metrics.live_transport_calls, 1);

    const scopeCancellationStarted = deferred<void>();
    const scopeCancellationAvailability = deferred<"available">();
    const scopeCancellationController = new AbortController();
    const scopeCancellationResult = invokeObserveModelGatewayV01(
      envelope(fixture, { signal: scopeCancellationController.signal }),
      {
        ...gatewayDependencies(liveAdapter),
        read_root_availability() {
          scopeCancellationStarted.resolve(undefined);
          return scopeCancellationAvailability.promise;
        },
      },
    ).then(
      () => null,
      (error: unknown) => error,
    );
    await waitForTestStage(
      scopeCancellationStarted.promise,
      "Observe scope cancellation",
    );
    scopeCancellationController.abort();
    const scopeCancellationFailure = await scopeCancellationResult;
    assert.equal(isModelGatewayInvocationErrorV01(scopeCancellationFailure), true);
    if (!isModelGatewayInvocationErrorV01(scopeCancellationFailure)) {
      throw new Error("expected normalized scope cancellation failure");
    }
    assert.equal(scopeCancellationFailure.code, "model_gateway_cancelled");
    assert.equal(scopeCancellationFailure.receipt?.outcome, "cancelled");
    assert.equal(scopeCancellationFailure.receipt?.egress_attempted, false);
    assert.equal(scopeCancellationFailure.receipt?.budget.provider_calls_used, 0);
    assert.equal(metrics.live_transport_calls, 1);
    scopeCancellationAvailability.resolve("available");

    const scopeTimeoutStarted = deferred<void>();
    const scopeTimeoutAvailability = deferred<"available">();
    const scopeTimeoutResult = captureGatewayFailure(
      envelope(fixture, { timeoutMs: TARGETED_LIFECYCLE_TIMEOUT_MS }),
      {
        ...gatewayDependencies(liveAdapter),
        read_root_availability() {
          scopeTimeoutStarted.resolve(undefined);
          return scopeTimeoutAvailability.promise;
        },
      },
    );
    await waitForTestStage(scopeTimeoutStarted.promise, "Observe scope timeout");
    const scopeTimeoutFailure = await scopeTimeoutResult;
    assert.equal(scopeTimeoutFailure.code, "model_gateway_timeout");
    assert.equal(scopeTimeoutFailure.receipt?.outcome, "timeout");
    assert.equal(scopeTimeoutFailure.receipt?.egress_attempted, false);
    assert.equal(scopeTimeoutFailure.receipt?.budget.provider_calls_used, 0);
    assert.equal(metrics.live_transport_calls, 1);
    scopeTimeoutAvailability.resolve("available");

    let prepareCancellationInvokes = 0;
    let prepareCancellationTransports = 0;
    const prepareCancellationStarted = deferred<void>();
    const prepareCancellationSession = deferred<ModelAdapterSessionV01 | null>();
    const deferredCancellationAdapter: ModelAdapterV01 = {
      describe: () => ({
        implementation_id: "test.prepare_cancellation",
        implementation_version: "test_prepare_cancellation.v0.1",
      }),
      async prepare(_purpose, signal) {
        assert.equal(signal.aborted, false);
        prepareCancellationStarted.resolve(undefined);
        return prepareCancellationSession.promise;
      },
    };
    const prepareCancellationController = new AbortController();
    const prepareCancellationResult = invokeObserveModelGatewayV01(
      envelope(fixture, { signal: prepareCancellationController.signal }),
      gatewayDependencies(deferredCancellationAdapter),
    ).then(
      () => null,
      (error: unknown) => error,
    );
    await waitForTestStage(
      prepareCancellationStarted.promise,
      "Observe adapter preparation cancellation",
    );
    prepareCancellationController.abort();
    const prepareCancellationFailure = await prepareCancellationResult;
    assert.equal(isModelGatewayInvocationErrorV01(prepareCancellationFailure), true);
    if (!isModelGatewayInvocationErrorV01(prepareCancellationFailure)) {
      throw new Error("expected normalized prepare cancellation failure");
    }
    assert.equal(prepareCancellationFailure.code, "model_gateway_cancelled");
    assert.equal(prepareCancellationFailure.receipt?.outcome, "cancelled");
    assert.equal(prepareCancellationFailure.receipt?.egress_attempted, false);
    assert.equal(
      prepareCancellationFailure.receipt?.budget.provider_calls_used,
      0,
    );
    prepareCancellationSession.resolve(
      unreachableSession(() => {
        prepareCancellationInvokes += 1;
        prepareCancellationTransports += 1;
      }),
    );
    await Promise.resolve();
    assert.equal(prepareCancellationInvokes, 0);
    assert.equal(prepareCancellationTransports, 0);

    let prepareTimeoutInvokes = 0;
    let prepareTimeoutTransports = 0;
    const prepareTimeoutStarted = deferred<void>();
    const prepareTimeoutSession = deferred<ModelAdapterSessionV01 | null>();
    const deferredTimeoutAdapter: ModelAdapterV01 = {
      describe: () => ({
        implementation_id: "test.prepare_timeout",
        implementation_version: "test_prepare_timeout.v0.1",
      }),
      async prepare(_purpose, signal) {
        assert.equal(signal.aborted, false);
        prepareTimeoutStarted.resolve(undefined);
        return prepareTimeoutSession.promise;
      },
    };
    const prepareTimeoutResult = invokeObserveModelGatewayV01(
      envelope(fixture, { timeoutMs: TARGETED_LIFECYCLE_TIMEOUT_MS }),
      gatewayDependencies(deferredTimeoutAdapter),
    ).then(
      () => null,
      (error: unknown) => error,
    );
    await waitForTestStage(
      prepareTimeoutStarted.promise,
      "Observe adapter preparation timeout",
    );
    const prepareTimeoutFailure = await prepareTimeoutResult;
    assert.equal(isModelGatewayInvocationErrorV01(prepareTimeoutFailure), true);
    if (!isModelGatewayInvocationErrorV01(prepareTimeoutFailure)) {
      throw new Error("expected normalized prepare timeout failure");
    }
    assert.equal(prepareTimeoutFailure.code, "model_gateway_timeout");
    assert.equal(prepareTimeoutFailure.receipt?.outcome, "timeout");
    assert.equal(prepareTimeoutFailure.receipt?.egress_attempted, false);
    assert.equal(prepareTimeoutFailure.receipt?.budget.provider_calls_used, 0);
    prepareTimeoutSession.resolve(
      unreachableSession(() => {
        prepareTimeoutInvokes += 1;
        prepareTimeoutTransports += 1;
      }),
    );
    await Promise.resolve();
    assert.equal(prepareTimeoutInvokes, 0);
    assert.equal(prepareTimeoutTransports, 0);

    const deterministicCancellationController = new AbortController();
    const deterministicCancellationStarted = deferred<void>();
    const deterministicCancellationOutput = deferred<
      ReturnType<typeof buildMockProposals>
    >();
    let deterministicCancellationObservedAbort = false;
    const deterministicCancellationResult = invokeObserveModelGatewayV01(
      envelope(fixture, {
        mode: "deterministic",
        signal: deterministicCancellationController.signal,
      }),
      {
        adapter: liveAdapter,
        deterministic_execute(_input, lifecycle) {
          lifecycle.signal.addEventListener(
            "abort",
            () => {
              deterministicCancellationObservedAbort = true;
            },
            { once: true },
          );
          deterministicCancellationStarted.resolve(undefined);
          return deterministicCancellationOutput.promise;
        },
      },
    ).then(
      () => null,
      (error: unknown) => error,
    );
    await waitForTestStage(
      deterministicCancellationStarted.promise,
      "Observe deterministic cancellation",
    );
    deterministicCancellationController.abort();
    const deterministicCancellationFailure =
      await deterministicCancellationResult;
    assert.equal(
      isModelGatewayInvocationErrorV01(deterministicCancellationFailure),
      true,
    );
    if (!isModelGatewayInvocationErrorV01(deterministicCancellationFailure)) {
      throw new Error("expected normalized deterministic cancellation failure");
    }
    assert.equal(
      deterministicCancellationFailure.code,
      "model_gateway_cancelled",
    );
    assert.equal(deterministicCancellationFailure.receipt?.outcome, "cancelled");
    assert.equal(
      deterministicCancellationFailure.receipt?.selection_reason,
      "explicit_deterministic",
    );
    assert.equal(deterministicCancellationFailure.receipt?.egress_attempted, false);
    assert.equal(
      deterministicCancellationFailure.receipt?.budget.provider_calls_used,
      0,
    );
    assert.equal(deterministicCancellationObservedAbort, true);
    deterministicCancellationOutput.resolve([]);

    const deterministicTimeoutStarted = deferred<void>();
    const deterministicTimeoutOutput = deferred<
      ReturnType<typeof buildMockProposals>
    >();
    let deterministicTimeoutObservedAbort = false;
    const deterministicTimeoutResult = captureGatewayFailure(
      envelope(fixture, {
        mode: "deterministic",
        timeoutMs: TARGETED_LIFECYCLE_TIMEOUT_MS,
      }),
      {
        adapter: liveAdapter,
        deterministic_execute(_input, lifecycle) {
          lifecycle.signal.addEventListener(
            "abort",
            () => {
              deterministicTimeoutObservedAbort = true;
            },
            { once: true },
          );
          deterministicTimeoutStarted.resolve(undefined);
          return deterministicTimeoutOutput.promise;
        },
      },
    );
    await waitForTestStage(
      deterministicTimeoutStarted.promise,
      "Observe deterministic timeout",
    );
    const deterministicTimeoutFailure = await deterministicTimeoutResult;
    assert.equal(deterministicTimeoutFailure.code, "model_gateway_timeout");
    assert.equal(deterministicTimeoutFailure.receipt?.outcome, "timeout");
    assert.equal(deterministicTimeoutFailure.receipt?.egress_attempted, false);
    assert.equal(deterministicTimeoutFailure.receipt?.budget.provider_calls_used, 0);
    assert.equal(deterministicTimeoutObservedAbort, true);
    deterministicTimeoutOutput.resolve([]);

    const timeoutTransportStarted = deferred<void>();
    const timeoutAdapter = createOpenAIResponsesAdapterV01({
      environment: { OPENAI_API_KEY: CREDENTIAL_SENTINEL },
      transport: (request) => {
        metrics.timeout_transport_calls += 1;
        timeoutTransportStarted.resolve(undefined);
        return rejectWhenAborted(request.signal);
      },
    });
    const timeoutResult = captureGatewayFailure(
      envelope(fixture, { timeoutMs: TARGETED_LIFECYCLE_TIMEOUT_MS }),
      gatewayDependencies(timeoutAdapter),
    );
    await waitForTestStage(
      timeoutTransportStarted.promise,
      "Observe provider transport timeout",
    );
    const timeoutFailure = await timeoutResult;
    assert.equal(timeoutFailure.code, "model_gateway_timeout");
    assert.equal(timeoutFailure.receipt?.outcome, "timeout");
    assert.equal(metrics.timeout_transport_calls, 1);

    let transportStarted!: () => void;
    const started = new Promise<void>((resolve) => {
      transportStarted = resolve;
    });
    const cancellationAdapter = createOpenAIResponsesAdapterV01({
      environment: { OPENAI_API_KEY: CREDENTIAL_SENTINEL },
      transport: (request) => {
        metrics.cancellation_transport_calls += 1;
        transportStarted();
        return rejectWhenAborted(request.signal);
      },
    });
    const externalCancellation = new AbortController();
    const cancellationResult = invokeObserveModelGatewayV01(
      envelope(fixture, { signal: externalCancellation.signal }),
      gatewayDependencies(cancellationAdapter),
    ).then(
      () => null,
      (error: unknown) => error,
    );
    await waitForTestStage(started, "Observe provider transport cancellation");
    externalCancellation.abort();
    const cancellationFailure = await cancellationResult;
    assert.equal(isModelGatewayInvocationErrorV01(cancellationFailure), true);
    if (!isModelGatewayInvocationErrorV01(cancellationFailure)) {
      throw new Error("expected normalized cancellation failure");
    }
    assert.equal(cancellationFailure.code, "model_gateway_cancelled");
    assert.equal(cancellationFailure.receipt?.outcome, "cancelled");
    assert.equal(metrics.cancellation_transport_calls, 1);

    const deterministicDatabase = openDatabase();
    const beforeDeterministicHostile = rowCounts(deterministicDatabase);
    deterministicDatabase.close();
    const deterministicLogs: string[] = [];
    const originalDeterministicConsoleError = console.error;
    console.error = (...values: unknown[]) => {
      deterministicLogs.push(values.map(String).join(" "));
    };
    let deterministicHostileResponse: Response;
    try {
      const deterministicHostileDependencies: ObserveModelGatewayDependenciesV01 = {
        adapter: liveAdapter,
        deterministic_execute() {
          throw new Error(HOSTILE_SENTINEL);
        },
      };
      const deterministicHostileFailure = await captureGatewayFailure(
        envelope(fixture, {
          mode: "deterministic",
          message: `Deterministic hostile input ${HOSTILE_SENTINEL}`,
        }),
        deterministicHostileDependencies,
      );
      assert.equal(
        deterministicHostileFailure.code,
        "model_gateway_deterministic_failed",
      );
      assert.equal(
        deterministicHostileFailure.receipt?.outcome,
        "deterministic_failure",
      );
      assert.equal(deterministicHostileFailure.receipt?.egress_attempted, false);
      assert.equal(
        deterministicHostileFailure.receipt?.budget.provider_calls_used,
        0,
      );
      assert.equal(
        JSON.stringify(deterministicHostileFailure).includes(HOSTILE_SENTINEL),
        false,
      );
      deterministicHostileResponse = await createObservePostHandlerV01({
        gateway_dependencies: deterministicHostileDependencies,
      })(
        observeRequest(fixture, {
          message: `Deterministic hostile route ${HOSTILE_SENTINEL}`,
          execution_mode: "deterministic",
        }),
      );
    } finally {
      console.error = originalDeterministicConsoleError;
    }
    assert.equal(deterministicHostileResponse!.status, 500);
    const deterministicHostileBody = await deterministicHostileResponse!.json();
    assert.equal(
      JSON.stringify(deterministicHostileBody).includes(HOSTILE_SENTINEL),
      false,
    );
    assert.equal(Object.hasOwn(deterministicHostileBody, "compiler"), false);
    assert.equal(Object.hasOwn(deterministicHostileBody, "proposals"), false);
    assert.equal(deterministicLogs.join("\n").includes(HOSTILE_SENTINEL), false);
    const databaseAfterDeterministicHostile = openDatabase();
    assert.deepEqual(
      rowCounts(databaseAfterDeterministicHostile),
      beforeDeterministicHostile,
    );
    databaseAfterDeterministicHostile.close();

    const database = openDatabase();
    const beforeHostile = rowCounts(database);
    database.close();
    const capturedLogs: string[] = [];
    const originalConsoleError = console.error;
    console.error = (...values: unknown[]) => {
      capturedLogs.push(values.map(String).join(" "));
    };
    let hostileResponse: Response;
    try {
      const hostileAdapter = createOpenAIResponsesAdapterV01({
        environment: { OPENAI_API_KEY: CREDENTIAL_SENTINEL },
        transport: async () => ({
          ok: false,
          status: 429,
          async json() {
            metrics.hostile_body_reads += 1;
            return {
              secret: CREDENTIAL_SENTINEL,
              body: HOSTILE_SENTINEL,
            };
          },
        }),
      });
      hostileResponse = await createObservePostHandlerV01({
        gateway_dependencies: { adapter: hostileAdapter },
      })(
        observeRequest(fixture, {
          message: `Provider rejection input ${HOSTILE_SENTINEL}`,
          execution_mode: "live",
        }),
      );
    } finally {
      console.error = originalConsoleError;
    }
    assert.equal(hostileResponse!.status, 502);
    const hostileText = await hostileResponse!.text();
    assert.equal(metrics.hostile_body_reads, 0);
    assert.equal(hostileText.includes(HOSTILE_SENTINEL), false);
    assert.equal(hostileText.includes(CREDENTIAL_SENTINEL), false);
    assert.equal(capturedLogs.join("\n").includes(HOSTILE_SENTINEL), false);
    const databaseAfterHostile = openDatabase();
    assert.deepEqual(rowCounts(databaseAfterHostile), beforeHostile);
    databaseAfterHostile.close();

    const remainingCallerMetrics = await runRemainingCallerCases(fixture);
    const strategicGatewayMetrics = await runStrategicGatewayCases(fixture);

    const db = openDatabase();
    const projectBSelection = selectActiveProjectV01(db, {
      workspace_id: fixture.workspaceId,
      project_id: fixture.projectBId,
      now: "2026-07-15T00:01:00.000Z",
      expected_project_id: fixture.projectAId,
      expected_revision: fixture.activeRevision,
    });
    db.close();
    const projectBResult = await invokeObserveModelGatewayV01(
      envelope(fixture, {
        mode: "deterministic",
        projectId: fixture.projectBId,
        projectRoot: fixture.projectBRoot,
        activeRevision: projectBSelection.selection_revision,
        currentState: [stateEntry(fixture.projectBId, "project-b")],
      }),
      gatewayDependencies(liveAdapter),
    );
    assert.equal(projectBResult.model_invocation_receipt.project_id, fixture.projectBId);
    assert.notEqual(
      projectBResult.model_invocation_receipt.project_id,
      live.model_invocation_receipt.project_id,
    );
    const mixedProjectStateFailure = await captureGatewayFailure(
      envelope(fixture, {
        mode: "deterministic",
        projectId: fixture.projectBId,
        projectRoot: fixture.projectBRoot,
        activeRevision: projectBSelection.selection_revision,
        currentState: [stateEntry(fixture.projectAId, "project-a")],
      }),
      gatewayDependencies(liveAdapter),
    );
    assert.equal(mixedProjectStateFailure.code, "model_gateway_invalid_envelope");
    const staleProjectAFailure = await captureGatewayFailure(
      envelope(fixture),
      gatewayDependencies(liveAdapter),
    );
    assert.equal(staleProjectAFailure.code, "model_gateway_scope_refused");
    assert.equal(metrics.live_transport_calls, 1);

    const cleanControlMatchedCohortV02 =
      runOperationalReentryMatchedCohortConformanceV02();
    assert.equal(cleanControlMatchedCohortV02.provider_calls, 0);
    assert.equal(
      cleanControlMatchedCohortV02.issue_193_establishes_v02_compatibility,
      false,
    );
    assert.equal(undiciRequests, 0);
    assert.equal(
      JSON.stringify({
        live,
        noCredential,
        explicitDeterministic,
        transientObserve,
        boundedFailure,
        tinyBudgetFailure,
        preCancelledFailure,
        timeoutFailure,
        cancellationFailure,
        projectBResult,
        capturedLogs,
      }).includes(HOSTILE_SENTINEL),
      false,
    );
    assert.equal(
      JSON.stringify({
        live,
        noCredential,
        explicitDeterministic,
        boundedFailure,
        preCancelledFailure,
        timeoutFailure,
        cancellationFailure,
        projectBResult,
      }).includes(CREDENTIAL_SENTINEL),
      false,
    );

    process.stdout.write(
      `${JSON.stringify(
        {
          test: "model_gateway",
          status: "pass",
          local_capability_isolation: gatewayIsolationAndParity.filter(row => !String(row.entry).startsWith("codec_")),
          codec_composition_and_parity: gatewayIsolationAndParity.filter(row => String(row.entry).startsWith("codec_")),
          real_provider_calls: 0,
          production_entry_paths: [
            "POST /api/observe",
            "POST /api/plan",
            "POST /api/temporal-interpretation/preview",
            "strategic advantage transfer production gateway",
          ],
          live_transport_calls: metrics.live_transport_calls,
          deterministic_transport_calls: metrics.zero_model_transport_calls,
          raw_observe_rows_persisted: 0,
          token_shaped_observe_rows_persisted: 0,
          unclassified_observe_proposals_persisted: 0,
          sanitized_legacy_fallback_rows_persisted:
            legacyRecoveryReaderBoundary.persisted_rows,
          sanitized_legacy_fallback_rows_admitted_by_readers: 0,
          sanitized_legacy_fallback_product_readers_checked:
            legacyRecoveryReaderBoundary.readers_checked,
          sanitized_legacy_safe_predecessor_projected: true,
          sanitized_legacy_no_predecessor_rows_admitted: 0,
          reader_projection_semantic_rows_created: 0,
          blocked_transport_calls: metrics.blocked_transport_calls,
          timeout_transport_calls: metrics.timeout_transport_calls,
          cancellation_transport_calls: metrics.cancellation_transport_calls,
          hostile_provider_body_reads: metrics.hostile_body_reads,
          planner_live_transport_calls:
            remainingCallerMetrics.planner_live_transport_calls,
          temporal_live_transport_calls:
            remainingCallerMetrics.temporal_live_transport_calls,
          strategic_live_transport_calls:
            strategicGatewayMetrics.live_transport_calls,
          remaining_caller_blocked_transports:
            remainingCallerMetrics.blocked_transport_calls,
          undici_requests: undiciRequests,
          canonical_projects_checked: 2,
          semantic_receipt_contradictions_rejected:
            semanticReceiptContradictions,
          clean_control_matched_cohort_v02:
            cleanControlMatchedCohortV02,
        },
        null,
        2,
      )}\n`,
    );
  } finally {
    undiciChannel.unsubscribe(onUndiciRequest);
    if (originalDatabasePath === undefined) delete process.env.AUGNES_DB_PATH;
    else process.env.AUGNES_DB_PATH = originalDatabasePath;
    rmSync(root, { recursive: true, force: true });
  }
}

async function runStrategicGatewayCases(fixture: Fixture) {
  const input = strategicModelInputFixtureV01();
  const output = strategicModelOutputFixtureV01(input);
  const requests: Parameters<OpenAIResponsesTransportV01>[0][] = [];
  let liveTransportCalls = 0;
  const adapter = createOpenAIResponsesAdapterV01({
    environment: {
      OPENAI_API_KEY: CREDENTIAL_SENTINEL,
      OPENAI_MODEL: "strategic-test-model",
    },
    transport: async (request) => {
      liveTransportCalls += 1;
      requests.push(request);
      return providerJsonSuccess(output, {
        input_tokens: 120,
        output_tokens: 80,
        total_tokens: 200,
      });
    },
  });
  const hostileInput = structuredClone(input) as unknown as Record<
    string,
    unknown
  >;
  const hostileWorkingFrame = hostileInput.working_frame as Record<
    string,
    unknown
  >;
  hostileWorkingFrame.provider = "client-selected-provider";
  const hostileFailure = await captureAnyGatewayFailure(() =>
    invokeStrategicAdvantageTransferModelGatewayV01(
      strategicEnvelope(
        fixture,
        hostileInput as unknown as StrategicAdvantageTransferModelInvocationEnvelopeV01["input"],
      ),
      { adapter },
    ),
  );
  assert.equal(hostileFailure.code, "model_gateway_invalid_envelope");
  assert.equal(liveTransportCalls, 0);
  const policyTriggeredStrategic = strategicEnvelope(fixture, input);
  policyTriggeredStrategic.policy = {
    invocation_origin: "policy_triggered",
    automation_control_revision: 1,
    work_id: "work:strategic-policy-refused",
    run_id: "run:strategic-policy-refused",
    grant_id: "grant:strategic-policy-refused",
    grant_fingerprint:
      "sha256:dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd",
  };
  const policyTriggeredFailure = await captureAnyGatewayFailure(() =>
    invokeStrategicAdvantageTransferModelGatewayV01(
      policyTriggeredStrategic,
      { adapter },
    ),
  );
  assert.equal(
    policyTriggeredFailure.code,
    "model_gateway_invalid_envelope",
  );
  assert.equal(
    liveTransportCalls,
    0,
    "R6-D refuses unattended strategic invocation before provider egress",
  );
  const preCancelled = new AbortController();
  preCancelled.abort();
  const cancelledEnvelope = strategicEnvelope(fixture, input);
  cancelledEnvelope.cancellation = { signal: preCancelled.signal };
  const cancelledFailure = await captureAnyGatewayFailure(() =>
    invokeStrategicAdvantageTransferModelGatewayV01(cancelledEnvelope, {
      adapter,
    }),
  );
  assert.equal(cancelledFailure.code, "model_gateway_cancelled");
  assert.equal(cancelledFailure.receipt?.outcome, "cancelled");
  assert.equal(cancelledFailure.received_result, null);
  assert.equal(liveTransportCalls, 0);

  let strategicBudgetTransportCalls = 0;
  const overBudgetAdapter = createOpenAIResponsesAdapterV01({
    environment: {
      OPENAI_API_KEY: CREDENTIAL_SENTINEL,
      OPENAI_MODEL: "strategic-test-model",
    },
    transport: async () => {
      strategicBudgetTransportCalls += 1;
      return providerJsonSuccess(output, {
        input_tokens: 120,
        output_tokens: input.budget.model.max_output_tokens + 1,
        total_tokens: input.budget.model.max_output_tokens + 121,
      });
    },
  });
  const budgetFailure = await captureAnyGatewayFailure(() =>
    invokeStrategicAdvantageTransferModelGatewayV01(
      strategicEnvelope(fixture, input),
      { adapter: overBudgetAdapter },
    ),
  );
  assert.equal(budgetFailure.code, "model_gateway_budget_refused");
  assert.equal(budgetFailure.receipt?.budget.decision, "refused");
  assert.deepEqual(budgetFailure.received_result?.usage, {
    basis: "provider_report", quality: "reported", source: "provider_response",
    input_tokens: 120, output_tokens: input.budget.model.max_output_tokens + 1,
    total_tokens: input.budget.model.max_output_tokens + 121,
  });
  assert.equal(budgetFailure.receipt?.cost.amount, null);
  assert.equal(strategicBudgetTransportCalls, 1);

  let malformedTransportCalls = 0;
  const malformedAdapter = createOpenAIResponsesAdapterV01({
    environment: {
      OPENAI_API_KEY: CREDENTIAL_SENTINEL,
      OPENAI_MODEL: "strategic-test-model",
    },
    transport: async () => {
      malformedTransportCalls += 1;
      return providerJsonSuccess({ ...output, confidence: 0.99 }, {
        input_tokens: 120,
        output_tokens: 80,
        total_tokens: 200,
      });
    },
  });
  const malformedFailure = await captureAnyGatewayFailure(() =>
    invokeStrategicAdvantageTransferModelGatewayV01(
      strategicEnvelope(fixture, input),
      { adapter: malformedAdapter },
    ),
  );
  assert.equal(
    malformedFailure.code,
    "model_gateway_provider_response_invalid",
  );
  assert.equal(malformedTransportCalls, 1);

  assert.throws(
    () =>
      strategicCostBudgetFixture(fixture, input, {
        maximum_permitted_cost: 98_303,
      }),
    /model_gateway_cost_budget_exceeded/,
    "one cost microunit over the ceiling is refused before transport",
  );
  assert.throws(
    () =>
      strategicCostBudgetFixture(fixture, input, {
        pricing_expires_at: "2026-07-01T00:00:00.000Z",
      }),
    /model_gateway_pricing_stale/,
    "stale pricing is refused before transport",
  );
  const wrongRouteEnvelope = strategicEnvelope(fixture, input);
  const wrongRouteBudget = strategicCostBudgetFixture(fixture, input, {
    model_id: "different-strategic-model",
  });
  wrongRouteEnvelope.budget.cost_budget = wrongRouteBudget;
  wrongRouteEnvelope.input.budget.model.cost = {
    status: "available",
    budget: wrongRouteBudget,
  };
  const wrongRouteCallsBefore = liveTransportCalls;
  const wrongRouteFailure = await captureAnyGatewayFailure(() =>
    invokeStrategicAdvantageTransferModelGatewayV01(wrongRouteEnvelope, {
      adapter,
    }),
  );
  assert.equal(wrongRouteFailure.code, "model_gateway_budget_refused");
  assert.equal(liveTransportCalls, wrongRouteCallsBefore);

  const changedPricingEnvelope = strategicEnvelope(fixture, input);
  changedPricingEnvelope.budget.cost_budget!.authority.pricing_fingerprint =
    "sha256:ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff";
  changedPricingEnvelope.input.budget.model.cost = {
    status: "available",
    budget: changedPricingEnvelope.budget.cost_budget!,
  };
  const changedPricingCallsBefore = liveTransportCalls;
  const changedPricingFailure = await captureAnyGatewayFailure(() =>
    invokeStrategicAdvantageTransferModelGatewayV01(
      changedPricingEnvelope,
      { adapter },
    ),
  );
  assert.equal(changedPricingFailure.code, "model_gateway_invalid_envelope");
  assert.equal(liveTransportCalls, changedPricingCallsBefore);

  const result = await invokeStrategicAdvantageTransferModelGatewayV01(
    strategicEnvelope(fixture, input),
    { adapter },
  );
  assert.equal(liveTransportCalls, 1, "the bounded profile uses one provider call");
  assert.equal(requests.length, 1);
  assert.equal(result.generator, "openai");
  assert.deepEqual(result.output, output);
  assert.equal(
    result.model_invocation_receipt.purpose,
    STRATEGIC_ADVANTAGE_TRANSFER_MODEL_GATEWAY_PURPOSE_V01,
  );
  assert.equal(result.model_invocation_receipt.status, "completed");
  assert.equal(result.model_invocation_receipt.outcome, "live_success");
  assert.equal(result.model_invocation_receipt.execution_mode, "live");
  assert.equal(result.model_invocation_receipt.egress_attempted, true);
  assert.equal(result.model_invocation_receipt.budget.provider_call_limit, 1);
  assert.equal(result.model_invocation_receipt.budget.provider_calls_used, 1);
  assert.equal(
    result.model_invocation_receipt.budget.cost_budget
      ?.maximum_permitted_cost,
    98_304,
  );
  assert.equal(
    result.model_invocation_receipt.budget.cost_budget
      ?.calculated_worst_case_cost,
    98_304,
  );
  assert.equal(
    result.model_invocation_receipt.budget.cost_budget?.authority.cost_unit,
    "model_gateway_test_credit_microunit",
  );
  assert.deepEqual(result.model_invocation_receipt.cost, {
    basis: "unavailable",
    amount: null,
    currency: null,
    source: "provider_cost_not_reported",
  });
  assert.equal(result.model_invocation_receipt.raw_prompt_persisted, false);
  assert.equal(result.model_invocation_receipt.raw_response_persisted, false);
  assert.equal(result.model_invocation_receipt.hidden_reasoning_persisted, false);
  assert.equal(
    result.model_invocation_receipt.normalized_output_fingerprint,
    createProtocolSha256V01(canonicalizeProtocolValueV01(result.output)),
    "the Gateway receipt exact-binds the normalized strategic output",
  );
  assert.equal(
    validateModelInvocationReceiptV02(result.model_invocation_receipt).purpose,
    STRATEGIC_ADVANTAGE_TRANSFER_MODEL_GATEWAY_PURPOSE_V01,
  );
  const providerPayload = JSON.parse(requests[0]!.body);
  assert.equal(providerPayload.store, false);
  assert.equal(providerPayload.max_output_tokens, 2_048);
  assert.equal(providerPayload.text.format.name, "strategic_advantage_transfer");
  assert.equal(providerPayload.text.format.strict, true);
  assert.equal(
    providerPayload.text.format.schema.additionalProperties,
    false,
  );
  assert.equal(
    JSON.stringify(providerPayload.text.format.schema).includes(
      '"uniqueItems"',
    ),
    false,
    "the strict provider schema uses only the supported bounded-array subset; duplicate refusal remains server-owned",
  );
  assertStrategicProviderSchemaUsesSupportedSubset(
    providerPayload.text.format.schema,
  );
  const dynamicMaterial = JSON.parse(
    providerPayload.input[1].content[0].text,
  );
  assert.deepEqual(dynamicMaterial.lenses, input.lenses);
  assert.equal(
    dynamicMaterial.working_frame.working_frame_fingerprint,
    input.working_frame.working_frame_fingerprint,
  );
  assert.equal(
    dynamicMaterial.source_catalog.source_catalog_fingerprint,
    input.source_catalog.source_catalog_fingerprint,
  );
  assert.equal(Object.hasOwn(dynamicMaterial, "workspace_id"), false);
  assert.equal(Object.hasOwn(dynamicMaterial, "project_id"), false);
  assert.equal(JSON.stringify(providerPayload).includes(CREDENTIAL_SENTINEL), false);
  assertNoPrivateMaterial(result.model_invocation_receipt);

  return { live_transport_calls: liveTransportCalls };
}

function assertStrategicProviderSchemaUsesSupportedSubset(
  schema: unknown,
): void {
  const supportedKeywords = new Set([
    "type",
    "additionalProperties",
    "required",
    "properties",
    "enum",
    "minItems",
    "maxItems",
    "items",
    "anyOf",
    "minLength",
    "maxLength",
    "pattern",
  ]);
  const walk = (value: unknown, path: string): void => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return;
    const record = value as Record<string, unknown>;
    for (const key of Object.keys(record)) {
      assert(
        supportedKeywords.has(key),
        `unsupported strategic provider schema keyword ${path}.${key}`,
      );
    }
    if (record.properties && typeof record.properties === "object") {
      for (const [name, child] of Object.entries(
        record.properties as Record<string, unknown>,
      )) {
        walk(child, `${path}.properties.${name}`);
      }
    }
    if (record.items) walk(record.items, `${path}.items`);
    if (Array.isArray(record.anyOf)) {
      record.anyOf.forEach((child, index) =>
        walk(child, `${path}.anyOf[${index}]`),
      );
    }
  };
  walk(schema, "$schema");
}

async function runRemainingCallerCases(fixture: Fixture) {
  const metrics = {
    planner_live_transport_calls: 0,
    temporal_live_transport_calls: 0,
    deterministic_transport_calls: 0,
    blocked_transport_calls: 0,
    planner_hostile_body_reads: 0,
    temporal_hostile_body_reads: 0,
  };
  const plannerRequests: Parameters<OpenAIResponsesTransportV01>[0][] = [];
  const plannerAdapter = createOpenAIResponsesAdapterV01({
    environment: {
      OPENAI_API_KEY: CREDENTIAL_SENTINEL,
      OPENAI_MODEL: "planner-test-model",
    },
    transport: async (request) => {
      metrics.planner_live_transport_calls += 1;
      plannerRequests.push(request);
      return providerJsonSuccess(plannerProviderOutput(), {
        input_tokens: 44,
        output_tokens: 12,
        total_tokens: 56,
      });
    },
  });
  const plannerHandler = createPlannerPostHandlerV01({
    gateway_dependencies: { adapter: plannerAdapter },
    create_uuid: () => "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  });
  // Measure the original UTF-8 sequence. No normalization, truncation or provider calls.
  const composed = "가".repeat(2_730);
  for (const message of ["가".repeat(2_731), composed + "abc", composed.normalize("NFD"), "a".repeat(8_001)]) {
    assert.throws(() => validatePlanRequest(plannerRequestBody(fixture, { message })));
    const refused = await plannerHandler(plannerRequest(fixture, { message, execution_mode: "live" }));
    assert.equal(refused.status, 400);
    const body = await refused.json();
    assert.equal(body.error_code, "planner_message_limit_exceeded");
    assert.equal(body.message_budget.used_bytes, Buffer.byteLength(message));
    assert.equal(body.message_budget.remaining_bytes, Math.max(0, 8_192 - Buffer.byteLength(message)));
    assert.equal(body.message_budget.remaining_code_units, Math.max(0, 8_000 - message.length));
    assert.equal(JSON.stringify(body).includes(message), false);
    if (Buffer.byteLength(message) > 8_192) {
      assert.throws(() => projectPlannerModelMaterial({
        canonical_project_id: fixture.projectAId, input_kind: PLANNER_MODEL_GATEWAY_PURPOSE_V01,
        message, brief: buildStateBrief(fixture.projectAId),
      }));
    }
  }
  const validateBounded = createPlannerPostHandlerV01({ gateway_dependencies: { adapter: plannerAdapter } });
  for (const message of [composed + "ab", "a".repeat(8_000), " 가 ", "가".normalize("NFD"), "🙂".repeat(2_048)]) {
    const accepted = validatePlanRequest(plannerRequestBody(fixture, { message }));
    assert.equal(accepted.message, message);
    assert.equal(projectPlannerModelMaterial({
      canonical_project_id: fixture.projectAId, input_kind: PLANNER_MODEL_GATEWAY_PURPOSE_V01,
      message, brief: buildStateBrief(fixture.projectAId),
    }).message, message);
    const response = await validateBounded(plannerRequest(fixture, { message, execution_mode: "deterministic" }));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("x-augnes-planner-remaining-bytes"), String(8_192 - Buffer.byteLength(message)));
    assert.equal(response.headers.get("x-augnes-planner-remaining-code-units"), String(8_000 - message.length));
    assert.equal((await response.json()).message, message);
  }
  assert.equal(metrics.planner_live_transport_calls, 0);

  const plannerResponse = await plannerHandler(
    plannerRequest(fixture, {
      message: "Plan a bounded next step.",
      execution_mode: "live",
    }),
  );
  assert.equal(plannerResponse.status, 200);
  const plannerLive = await plannerResponse.json();
  assert.equal(metrics.planner_live_transport_calls, 1);
  assert.equal(plannerLive.planner, "openai");
  assert.equal(plannerLive.workspace_id, fixture.workspaceId);
  assert.equal(plannerLive.project_id, fixture.projectAId);
  assert.equal(plannerLive.recommendations[0]?.priority, "next");
  assert.equal(
    plannerLive.model_invocation_receipt.purpose,
    PLANNER_MODEL_GATEWAY_PURPOSE_V01,
  );
  assert.equal(plannerLive.model_invocation_receipt.project_id, fixture.projectAId);
  assert.deepEqual(plannerLive.model_invocation_receipt.usage, {
    basis: "provider_report",
    quality: "reported",
    source: "provider_response",
    input_tokens: 44,
    output_tokens: 12,
    total_tokens: 56,
  });
  assertReceiptHasNoPurposeContent(
    plannerLive.model_invocation_receipt,
    "Plan a bounded next step.",
  );
  const plannerProviderRequest = JSON.parse(plannerRequests[0]!.body);
  const plannerDynamic = JSON.parse(
    plannerProviderRequest.input[1].content[0].text,
  );
  assert.equal(plannerDynamic.project_id, fixture.projectAId);
  assert.equal(plannerDynamic.brief.scope, fixture.projectAId);
  assert.equal(Object.hasOwn(plannerDynamic, "workspace_id"), false);

  const noCredentialAdapter = createOpenAIResponsesAdapterV01({
    environment: {},
    transport: async () => {
      metrics.deterministic_transport_calls += 1;
      return providerJsonSuccess(plannerProviderOutput());
    },
  });
  const plannerNoCredential = await createPlannerPostHandlerV01({
    gateway_dependencies: { adapter: noCredentialAdapter },
  })(
    plannerRequest(fixture, {
      message: "Plan without credentials.",
      execution_mode: "live",
    }),
  );
  assert.equal(plannerNoCredential.status, 200);
  const plannerNoCredentialBody = await plannerNoCredential.json();
  assert.equal(plannerNoCredentialBody.planner, "mock");
  assert.equal(
    plannerNoCredentialBody.model_invocation_receipt.selection_reason,
    "provider_unavailable",
  );
  assert.equal(plannerNoCredentialBody.model_invocation_receipt.egress_attempted, false);

  const plannerDeterministic = await createPlannerPostHandlerV01({
    gateway_dependencies: { adapter: plannerAdapter },
  })(
    plannerRequest(fixture, {
      message: "Plan deterministically.",
      execution_mode: "deterministic",
    }),
  );
  assert.equal(plannerDeterministic.status, 200);
  const plannerDeterministicBody = await plannerDeterministic.json();
  assert.equal(plannerDeterministicBody.planner, "mock");
  assert.equal(
    plannerDeterministicBody.model_invocation_receipt.selection_reason,
    "explicit_deterministic",
  );
  assert.equal(metrics.planner_live_transport_calls, 1);
  assert.equal(metrics.deterministic_transport_calls, 0);

  const plannerMissingIdentity = await plannerHandler(
    jsonRequest("http://localhost/api/plan", {
      message: HOSTILE_SENTINEL,
      execution_mode: "live",
    }),
  );
  assert.equal(plannerMissingIdentity.status, 400);
  assert.equal((await plannerMissingIdentity.text()).includes(HOSTILE_SENTINEL), false);

  for (const body of [
    plannerRequestBody(fixture, { project_id: UNKNOWN_PROJECT_ID }),
    plannerRequestBody(fixture, { workspace_id: UNKNOWN_WORKSPACE_ID }),
    plannerRequestBody(fixture, {
      expected_active_selection_revision: differentSelectionRevision(fixture.activeRevision),
    }),
    plannerRequestBody(fixture, {
      project_id: fixture.projectBId,
      expected_active_project_id: fixture.projectBId,
      project_root: fixture.projectBRoot,
    }),
  ]) {
    const callsBeforeRefusal: number = metrics.planner_live_transport_calls;
    const response = await plannerHandler(jsonRequest("http://localhost/api/plan", body));
    assert.equal(response.status, 409);
    assert.equal(metrics.planner_live_transport_calls, callsBeforeRefusal);
    assert.equal((await response.text()).includes(HOSTILE_SENTINEL), false);
  }

  const plannerBrief = buildStateBrief(fixture.projectAId);
  const plannerDependencies = plannerGatewayDependencies(plannerAdapter);
  const briefMismatch = await captureAnyGatewayFailure(() =>
    invokePlannerModelGatewayV01(
      plannerEnvelope(fixture, {
        brief: { ...plannerBrief, scope: fixture.projectBId },
      }),
      plannerDependencies,
    ),
  );
  assert.equal(briefMismatch.code, "model_gateway_invalid_envelope");
  assert.equal(metrics.planner_live_transport_calls, 1);

  const plannerBudgetFailure = await captureAnyGatewayFailure(() =>
    invokePlannerModelGatewayV01(
      plannerEnvelope(fixture, {
        budget: {
          max_input_bytes: 1,
          max_output_tokens: 1,
          max_provider_calls: 1,
        },
      }),
      plannerDependencies,
    ),
  );
  assert.equal(plannerBudgetFailure.code, "model_gateway_egress_refused");
  assert.equal(metrics.planner_live_transport_calls, 1);

  const plannerPreCancelledController = new AbortController();
  plannerPreCancelledController.abort();
  const plannerPreCancelled = await captureAnyGatewayFailure(() =>
    invokePlannerModelGatewayV01(
      plannerEnvelope(fixture, { signal: plannerPreCancelledController.signal }),
      plannerDependencies,
    ),
  );
  assert.equal(plannerPreCancelled.code, "model_gateway_cancelled");
  assert.equal(plannerPreCancelled.receipt?.egress_attempted, false);

  const prepareStarted = deferred<void>();
  const prepareSession = deferred<ModelAdapterSessionV01 | null>();
  let plannerPreparedInvokes = 0;
  const prepareAdapter: ModelAdapterV01 = {
    describe: () => ({
      implementation_id: "test.planner_prepare",
      implementation_version: "test_planner_prepare.v0.1",
    }),
    async prepare(_purpose, signal) {
      assert.equal(signal.aborted, false);
      prepareStarted.resolve(undefined);
      return prepareSession.promise;
    },
  };
  const prepareController = new AbortController();
  const plannerPrepareResult = invokePlannerModelGatewayV01(
    plannerEnvelope(fixture, { signal: prepareController.signal }),
    plannerGatewayDependencies(prepareAdapter),
  ).then(
    () => null,
    (error: unknown) => error,
  );
  await waitForTestStage(
    prepareStarted.promise,
    "Planner adapter preparation cancellation",
  );
  prepareController.abort();
  const plannerPrepareFailure = await plannerPrepareResult;
  assert.equal(isModelGatewayInvocationErrorV01(plannerPrepareFailure), true);
  if (!isModelGatewayInvocationErrorV01(plannerPrepareFailure)) {
    throw new Error("expected planner prepare cancellation");
  }
  assert.equal(plannerPrepareFailure.code, "model_gateway_cancelled");
  assert.equal(plannerPrepareFailure.receipt?.egress_attempted, false);
  prepareSession.resolve(
    unreachablePurposeSession(PLANNER_MODEL_GATEWAY_PURPOSE_V01, () => {
      plannerPreparedInvokes += 1;
    }),
  );
  await Promise.resolve();
  assert.equal(plannerPreparedInvokes, 0);

  const plannerPrepareTimeoutStarted = deferred<void>();
  const plannerPrepareTimeoutSession = deferred<ModelAdapterSessionV01 | null>();
  let plannerTimeoutPreparedInvokes = 0;
  const plannerPrepareTimeoutAdapter: ModelAdapterV01 = {
    describe: () => ({
      implementation_id: "test.planner_prepare_timeout",
      implementation_version: "test_planner_prepare_timeout.v0.1",
    }),
    async prepare() {
      plannerPrepareTimeoutStarted.resolve(undefined);
      return plannerPrepareTimeoutSession.promise;
    },
  };
  const plannerPrepareTimeoutResult = invokePlannerModelGatewayV01(
    plannerEnvelope(fixture, { timeoutMs: TARGETED_LIFECYCLE_TIMEOUT_MS }),
    plannerGatewayDependencies(plannerPrepareTimeoutAdapter),
  ).then(
    () => null,
    (error: unknown) => error,
  );
  await waitForTestStage(
    plannerPrepareTimeoutStarted.promise,
    "Planner adapter preparation timeout",
  );
  const plannerPrepareTimeoutFailure = await plannerPrepareTimeoutResult;
  assert.equal(isModelGatewayInvocationErrorV01(plannerPrepareTimeoutFailure), true);
  if (!isModelGatewayInvocationErrorV01(plannerPrepareTimeoutFailure)) {
    throw new Error("expected planner prepare timeout");
  }
  assert.equal(plannerPrepareTimeoutFailure.code, "model_gateway_timeout");
  assert.equal(plannerPrepareTimeoutFailure.receipt?.egress_attempted, false);
  plannerPrepareTimeoutSession.resolve(
    unreachablePurposeSession(PLANNER_MODEL_GATEWAY_PURPOSE_V01, () => {
      plannerTimeoutPreparedInvokes += 1;
    }),
  );
  await Promise.resolve();
  assert.equal(plannerTimeoutPreparedInvokes, 0);

  let plannerTransportStarted!: () => void;
  const plannerTransportReady = new Promise<void>((resolve) => {
    plannerTransportStarted = resolve;
  });
  const plannerTransportAdapter = createOpenAIResponsesAdapterV01({
    environment: { OPENAI_API_KEY: CREDENTIAL_SENTINEL },
    transport(request) {
      plannerTransportStarted();
      return rejectWhenAborted(request.signal);
    },
  });
  const plannerTransportController = new AbortController();
  const plannerTransportResult = invokePlannerModelGatewayV01(
    plannerEnvelope(fixture, { signal: plannerTransportController.signal }),
    plannerGatewayDependencies(plannerTransportAdapter),
  ).then(
    () => null,
    (error: unknown) => error,
  );
  await waitForTestStage(
    plannerTransportReady,
    "Planner provider transport cancellation",
  );
  plannerTransportController.abort();
  const plannerTransportFailure = await plannerTransportResult;
  assert.equal(isModelGatewayInvocationErrorV01(plannerTransportFailure), true);
  if (!isModelGatewayInvocationErrorV01(plannerTransportFailure)) {
    throw new Error("expected planner transport cancellation");
  }
  assert.equal(plannerTransportFailure.code, "model_gateway_cancelled");
  assert.equal(plannerTransportFailure.receipt?.egress_attempted, true);

  const plannerTimeoutTransportStarted = deferred<void>();
  const plannerTransportTimeoutResult = captureAnyGatewayFailure(() =>
    invokePlannerModelGatewayV01(
      plannerEnvelope(fixture, {
        timeoutMs: TARGETED_LIFECYCLE_TIMEOUT_MS,
      }),
      plannerGatewayDependencies(
        createOpenAIResponsesAdapterV01({
          environment: { OPENAI_API_KEY: CREDENTIAL_SENTINEL },
          transport: (request) => {
            plannerTimeoutTransportStarted.resolve(undefined);
            return rejectWhenAborted(request.signal);
          },
        }),
      ),
    ),
  );
  await waitForTestStage(
    plannerTimeoutTransportStarted.promise,
    "Planner provider transport timeout",
  );
  const plannerTransportTimeout = await plannerTransportTimeoutResult;
  assert.equal(plannerTransportTimeout.code, "model_gateway_timeout");
  assert.equal(plannerTransportTimeout.receipt?.egress_attempted, true);

  const plannerHostileAdapter = createOpenAIResponsesAdapterV01({
    environment: { OPENAI_API_KEY: CREDENTIAL_SENTINEL },
    transport: async () => ({
      ok: false,
      status: 429,
      async json() {
        metrics.planner_hostile_body_reads += 1;
        return { body: HOSTILE_SENTINEL, credential: CREDENTIAL_SENTINEL };
      },
    }),
  });
  const plannerHostile = await createPlannerPostHandlerV01({
    gateway_dependencies: { adapter: plannerHostileAdapter },
  })(
    plannerRequest(fixture, {
      message: `Hostile Planner input ${HOSTILE_SENTINEL}`,
      execution_mode: "live",
    }),
  );
  assert.equal(plannerHostile.status, 502);
  const plannerHostileText = await plannerHostile.text();
  assert.equal(metrics.planner_hostile_body_reads, 0);
  assert.equal(plannerHostileText.includes(HOSTILE_SENTINEL), false);
  assert.equal(plannerHostileText.includes(CREDENTIAL_SENTINEL), false);

  const context = buildTemporalPreviewContext(fixture.projectAId);
  const temporalRequests: Parameters<OpenAIResponsesTransportV01>[0][] = [];
  const temporalAdapter = createOpenAIResponsesAdapterV01({
    environment: {
      OPENAI_API_KEY: CREDENTIAL_SENTINEL,
      OPENAI_MODEL: "temporal-test-model",
    },
    transport: async (request) => {
      metrics.temporal_live_transport_calls += 1;
      temporalRequests.push(request);
      return providerJsonSuccess(buildMockTemporalPreview(context), {
        input_tokens: 72,
        output_tokens: 28,
        total_tokens: 100,
      });
    },
  });
  const temporalHandler = createTemporalPreviewPostHandlerV01({
    gateway_dependencies: { adapter: temporalAdapter },
  });
  const temporalLiveResponse = await temporalHandler(
    temporalRequest(fixture, context, "live"),
  );
  assert.equal(temporalLiveResponse.status, 200);
  const temporalLive = await temporalLiveResponse.json();
  assert.equal(metrics.temporal_live_transport_calls, 1);
  assert.equal(temporalLive.generator, "openai");
  assert.equal(temporalLive.model, "temporal-test-model");
  assert.equal(temporalLive.project_id, fixture.projectAId);
  assert.equal(
    temporalLive.model_invocation_receipt.purpose,
    TEMPORAL_MODEL_GATEWAY_PURPOSE_V01,
  );
  assert.equal(temporalLive.model_invocation_receipt.receipt_is_semantic_authority, false);
  assert.equal(temporalLive.preview.non_authority_boundary.length > 0, true);
  assertReceiptHasNoPurposeContent(
    temporalLive.model_invocation_receipt,
    context.current_interpretation,
  );
  const temporalProviderRequest = JSON.parse(temporalRequests[0]!.body);
  const temporalDynamic = JSON.parse(
    temporalProviderRequest.input[1].content[0].text,
  );
  assert.equal(temporalDynamic.project_id, fixture.projectAId);
  assert.equal(temporalDynamic.context.scope, fixture.projectAId);
  await verifySelectedTemporalPreview(fixture);

  const temporalNoCredential = await createTemporalPreviewPostHandlerV01({
    gateway_dependencies: { adapter: noCredentialAdapter },
  })(temporalRequest(fixture, context, "live"));
  assert.equal(temporalNoCredential.status, 200);
  const temporalNoCredentialBody = await temporalNoCredential.json();
  assert.equal(temporalNoCredentialBody.generator, "mock");
  assert.equal(
    temporalNoCredentialBody.model_invocation_receipt.selection_reason,
    "provider_unavailable",
  );
  assert.equal(temporalNoCredentialBody.model_invocation_receipt.egress_attempted, false);

  const temporalDeterministic = await temporalHandler(
    temporalRequest(fixture, context, "deterministic"),
  );
  assert.equal(temporalDeterministic.status, 200);
  const temporalDeterministicBody = await temporalDeterministic.json();
  assert.equal(temporalDeterministicBody.generator, "mock");
  assert.equal(
    temporalDeterministicBody.model_invocation_receipt.selection_reason,
    "explicit_deterministic",
  );
  assert.equal(metrics.temporal_live_transport_calls, 1);

  const temporalDependencies = temporalGatewayDependencies(temporalAdapter);
  const temporalPrepareStarted = deferred<void>();
  const temporalPrepareSession = deferred<ModelAdapterSessionV01 | null>();
  let temporalPreparedInvokes = 0;
  const temporalPrepareAdapter: ModelAdapterV01 = {
    describe: () => ({
      implementation_id: "test.temporal_prepare",
      implementation_version: "test_temporal_prepare.v0.1",
    }),
    async prepare() {
      temporalPrepareStarted.resolve(undefined);
      return temporalPrepareSession.promise;
    },
  };
  const temporalPrepareController = new AbortController();
  const temporalPrepareResult = invokeTemporalModelGatewayV01(
    temporalEnvelope(fixture, { signal: temporalPrepareController.signal }),
    temporalGatewayDependencies(temporalPrepareAdapter),
  ).then(
    () => null,
    (error: unknown) => error,
  );
  await waitForTestStage(
    temporalPrepareStarted.promise,
    "Temporal adapter preparation cancellation",
  );
  temporalPrepareController.abort();
  const temporalPrepareFailure = await temporalPrepareResult;
  assert.equal(isModelGatewayInvocationErrorV01(temporalPrepareFailure), true);
  if (!isModelGatewayInvocationErrorV01(temporalPrepareFailure)) {
    throw new Error("expected temporal prepare cancellation");
  }
  assert.equal(temporalPrepareFailure.code, "model_gateway_cancelled");
  assert.equal(temporalPrepareFailure.receipt?.egress_attempted, false);
  temporalPrepareSession.resolve(
    unreachablePurposeSession(TEMPORAL_MODEL_GATEWAY_PURPOSE_V01, () => {
      temporalPreparedInvokes += 1;
    }),
  );
  await Promise.resolve();
  assert.equal(temporalPreparedInvokes, 0);

  const mismatchContext = { ...context, scope: fixture.projectBId };
  const temporalScopeMismatch = await captureAnyGatewayFailure(() =>
    invokeTemporalModelGatewayV01(
      temporalEnvelope(fixture, { context: mismatchContext }),
      temporalDependencies,
    ),
  );
  assert.equal(temporalScopeMismatch.code, "model_gateway_invalid_envelope");
  assert.equal(metrics.temporal_live_transport_calls, 1);

  const foreignContext = structuredClone(context);
  foreignContext.summary_refs = [
    {
      ref: `summary:${fixture.projectBId}`,
      summary: "Foreign project material must not cross the boundary.",
    },
  ];
  const temporalForeignFailure = await captureAnyGatewayFailure(() =>
    invokeTemporalModelGatewayV01(
      temporalEnvelope(fixture, { context: foreignContext }),
      temporalDependencies,
    ),
  );
  assert.equal(temporalForeignFailure.code, "model_gateway_egress_refused");
  assert.equal(metrics.temporal_live_transport_calls, 1);

  const injectedContext = {
    ...context,
    system_prompt: HOSTILE_SENTINEL,
  } as unknown as TemporalPreviewContext;
  const temporalInjectionFailure = await captureAnyGatewayFailure(() =>
    invokeTemporalModelGatewayV01(
      temporalEnvelope(fixture, { context: injectedContext }),
      temporalDependencies,
    ),
  );
  assert.equal(temporalInjectionFailure.code, "model_gateway_invalid_envelope");
  assert.equal(JSON.stringify(temporalInjectionFailure).includes(HOSTILE_SENTINEL), false);

  const accessorContext = structuredClone(context) as unknown as Record<string, unknown>;
  Object.defineProperty(accessorContext, "current_interpretation", {
    enumerable: true,
    get() {
      return HOSTILE_SENTINEL;
    },
  });
  const cyclicValue: Record<string, unknown> = {};
  cyclicValue.self = cyclicValue;
  const adversarialTemporalContexts: unknown[] = [
    accessorContext,
    { ...context, current_interpretation: cyclicValue },
    { ...context, current_interpretation: new Date(0) },
    { ...context, current_interpretation: `OPENAI_API_KEY=${HOSTILE_SENTINEL}` },
    { ...context, role: "system" },
    { ...context, model: "unapproved-model" },
    { ...context, endpoint: "https://example.invalid/model" },
    (() => {
      const { safe_next_step: _removed, ...incomplete } = context;
      return incomplete;
    })(),
  ];
  for (const adversarialContext of adversarialTemporalContexts) {
    const failure = await captureAnyGatewayFailure(() =>
      invokeTemporalModelGatewayV01(
        temporalEnvelope(fixture, {
          context: adversarialContext as TemporalPreviewContext,
        }),
        temporalDependencies,
      ),
    );
    assert.equal(failure.code, "model_gateway_invalid_envelope");
    assert.equal(JSON.stringify(failure).includes(HOSTILE_SENTINEL), false);
    assert.equal(metrics.temporal_live_transport_calls, 1);
  }
  const oversizedTemporalFailure = await captureAnyGatewayFailure(() =>
    invokeTemporalModelGatewayV01(
      temporalEnvelope(fixture, {
        context: { ...context, current_interpretation: "x".repeat(4_097) },
      }),
      temporalDependencies,
    ),
  );
  assert.equal(oversizedTemporalFailure.code, "model_gateway_egress_refused");
  assert.equal(metrics.temporal_live_transport_calls, 1);

  const temporalDeterministicController = new AbortController();
  const temporalDeterministicStarted = deferred<void>();
  const temporalDeterministicOutput = deferred<
    ReturnType<typeof buildMockTemporalPreview>
  >();
  const temporalDeterministicResult = invokeTemporalModelGatewayV01(
    temporalEnvelope(fixture, {
      mode: "deterministic",
      signal: temporalDeterministicController.signal,
    }),
    {
      adapter: temporalAdapter,
      deterministic_execute(_input, lifecycle) {
        assert.equal(lifecycle.signal.aborted, false);
        temporalDeterministicStarted.resolve(undefined);
        return temporalDeterministicOutput.promise;
      },
    },
  ).then(
    () => null,
    (error: unknown) => error,
  );
  await waitForTestStage(
    temporalDeterministicStarted.promise,
    "Temporal deterministic cancellation",
  );
  temporalDeterministicController.abort();
  const temporalDeterministicFailure = await temporalDeterministicResult;
  assert.equal(isModelGatewayInvocationErrorV01(temporalDeterministicFailure), true);
  if (!isModelGatewayInvocationErrorV01(temporalDeterministicFailure)) {
    throw new Error("expected temporal deterministic cancellation");
  }
  assert.equal(temporalDeterministicFailure.code, "model_gateway_cancelled");
  assert.equal(temporalDeterministicFailure.receipt?.egress_attempted, false);
  temporalDeterministicOutput.resolve(buildMockTemporalPreview(context));

  const temporalTimeoutStarted = deferred<void>();
  const temporalTimeoutOutput = deferred<ReturnType<typeof buildMockTemporalPreview>>();
  const temporalTimeoutResult = captureAnyGatewayFailure(() =>
    invokeTemporalModelGatewayV01(
      temporalEnvelope(fixture, {
        mode: "deterministic",
        timeoutMs: TARGETED_LIFECYCLE_TIMEOUT_MS,
      }),
      {
        adapter: temporalAdapter,
        deterministic_execute(_input, lifecycle) {
          assert.equal(lifecycle.signal.aborted, false);
          temporalTimeoutStarted.resolve(undefined);
          return temporalTimeoutOutput.promise;
        },
      },
    ),
  );
  await waitForTestStage(
    temporalTimeoutStarted.promise,
    "Temporal deterministic timeout",
  );
  const temporalTimeout = await temporalTimeoutResult;
  assert.equal(temporalTimeout.code, "model_gateway_timeout");
  assert.equal(temporalTimeout.receipt?.egress_attempted, false);
  temporalTimeoutOutput.resolve(buildMockTemporalPreview(context));

  let temporalTransportStarted!: () => void;
  const temporalTransportReady = new Promise<void>((resolve) => {
    temporalTransportStarted = resolve;
  });
  const temporalCancellationAdapter = createOpenAIResponsesAdapterV01({
    environment: { OPENAI_API_KEY: CREDENTIAL_SENTINEL },
    transport: (request) => {
      temporalTransportStarted();
      return rejectWhenAborted(request.signal);
    },
  });
  const temporalCancellationController = new AbortController();
  const temporalCancellationResult = invokeTemporalModelGatewayV01(
    temporalEnvelope(fixture, { signal: temporalCancellationController.signal }),
    temporalGatewayDependencies(temporalCancellationAdapter),
  ).then(
    () => null,
    (error: unknown) => error,
  );
  await waitForTestStage(
    temporalTransportReady,
    "Temporal provider transport cancellation",
  );
  temporalCancellationController.abort();
  const temporalCancellationFailure = await temporalCancellationResult;
  assert.equal(isModelGatewayInvocationErrorV01(temporalCancellationFailure), true);
  if (!isModelGatewayInvocationErrorV01(temporalCancellationFailure)) {
    throw new Error("expected temporal transport cancellation");
  }
  assert.equal(temporalCancellationFailure.code, "model_gateway_cancelled");
  assert.equal(temporalCancellationFailure.receipt?.egress_attempted, true);

  const databaseBeforeHostile = openDatabase();
  const hostileCounts = rowCounts(databaseBeforeHostile);
  databaseBeforeHostile.close();
  const temporalHostileAdapter = createOpenAIResponsesAdapterV01({
    environment: { OPENAI_API_KEY: CREDENTIAL_SENTINEL },
    transport: async () => ({
      ok: false,
      status: 503,
      async json() {
        metrics.temporal_hostile_body_reads += 1;
        return { body: HOSTILE_SENTINEL, credential: CREDENTIAL_SENTINEL };
      },
    }),
  });
  const temporalHostileResponse = await createTemporalPreviewPostHandlerV01({
    gateway_dependencies: { adapter: temporalHostileAdapter },
  })(
    temporalRequest(fixture, context, "live"),
  );
  assert.equal(temporalHostileResponse.status, 200);
  const temporalHostile = await temporalHostileResponse.json();
  assert.equal(temporalHostile.generator, "mock_fallback");
  assert.equal(
    temporalHostile.model_invocation_receipt.selection_reason,
    "provider_failure_fallback",
  );
  assert.equal(temporalHostile.model_invocation_receipt.egress_attempted, true);
  assert.equal(temporalHostile.model_invocation_receipt.budget.provider_calls_used, 1);
  assert.equal(metrics.temporal_hostile_body_reads, 0);
  assert.equal(JSON.stringify(temporalHostile).includes(HOSTILE_SENTINEL), false);
  assert.equal(JSON.stringify(temporalHostile).includes(CREDENTIAL_SENTINEL), false);
  const databaseAfterHostile = openDatabase();
  assert.deepEqual(rowCounts(databaseAfterHostile), hostileCounts);
  databaseAfterHostile.close();

  const observePolicy = policyAuthorizationFixture(fixture, "observe");
  const policyObserve = await invokeObserveModelGatewayV01(
    {
      ...envelope(fixture, { mode: "deterministic" }),
      policy: observePolicy.policy,
    },
    {
      ...gatewayDependencies(temporalAdapter),
      authorize_policy_invocation: () => observePolicy.authorization,
    },
  );
  assert.equal(policyObserve.model_invocation_receipt.invocation_origin, "policy_triggered");
  assert.equal(policyObserve.model_invocation_receipt.egress_attempted, false);

  const plannerPolicy = policyAuthorizationFixture(fixture, "planner");
  const policyPlanner = await invokePlannerModelGatewayV01(
    {
      ...plannerEnvelope(fixture, { mode: "deterministic" }),
      policy: plannerPolicy.policy,
    },
    {
      ...plannerGatewayDependencies(temporalAdapter),
      authorize_policy_invocation: () => plannerPolicy.authorization,
    },
  );
  assert.equal(policyPlanner.model_invocation_receipt.invocation_origin, "policy_triggered");
  assert.equal(policyPlanner.model_invocation_receipt.egress_attempted, false);

  let policyFallbackTransportCalls = 0;
  let policyFallbackBodyReads = 0;
  const policyFallbackAdapter = createOpenAIResponsesAdapterV01({
    environment: {
      OPENAI_API_KEY: CREDENTIAL_SENTINEL,
      OPENAI_MODEL: "temporal-fallback-test-model",
    },
    transport: async () => {
      policyFallbackTransportCalls += 1;
      return {
        ok: false,
        status: 503,
        async json() {
          policyFallbackBodyReads += 1;
          return { body: HOSTILE_SENTINEL };
        },
      };
    },
  });
  const temporalPolicy = policyAuthorizationFixture(fixture, "temporal");
  const policyTemporalFallback = await invokeTemporalModelGatewayV01(
    {
      ...temporalEnvelope(fixture),
      policy: temporalPolicy.policy,
    },
    {
      ...temporalGatewayDependencies(policyFallbackAdapter),
      authorize_policy_invocation: () => temporalPolicy.authorization,
    },
  );
  const fallbackReceipt = policyTemporalFallback.model_invocation_receipt;
  assert.equal(policyFallbackTransportCalls, 1);
  assert.equal(policyFallbackBodyReads, 0);
  assert.equal(fallbackReceipt.invocation_origin, "policy_triggered");
  assert.equal(fallbackReceipt.selection_reason, "provider_failure_fallback");
  assert.equal(fallbackReceipt.outcome, "deterministic_fallback_success");
  assert.equal(fallbackReceipt.fallback_used, true);
  assert.equal(fallbackReceipt.attempted_provider_ref?.external_id, "openai");
  assert.equal(
    fallbackReceipt.attempted_model_ref?.external_id,
    "temporal-fallback-test-model",
  );
  assert.equal(fallbackReceipt.final_implementation_id, "deterministic.temporal");
  assert.equal(fallbackReceipt.budget.provider_calls_used, 1);
  assert.equal(fallbackReceipt.egress_status, "occurred");
  assert.equal(fallbackReceipt.failure_code, "model_gateway_provider_rejected");
  const fallbackEntry = projectModelInvocationReceiptToRunReceiptEntryV02({
    receipt: fallbackReceipt,
    workspace_id: fixture.workspaceId,
    project_id: fixture.projectAId,
    work_id: temporalPolicy.policy.work_id,
    run_id: temporalPolicy.policy.run_id,
  });
  assert.equal(fallbackEntry.invocation_receipt.fallback_used, true);
  assert.equal(fallbackEntry.invocation_receipt.budget.provider_calls_used, 1);
  assert.equal(JSON.stringify(fallbackEntry).includes(HOSTILE_SENTINEL), false);

  assert.equal(metrics.deterministic_transport_calls, 0);
  assert.equal(metrics.blocked_transport_calls, 0);
  return metrics;
}

function plannerGatewayDependencies(
  adapter: ModelAdapterV01,
): PlannerModelGatewayDependenciesV01 {
  return {
    adapter,
    deterministic_execute(input) {
      return buildMockRecommendations(input.brief);
    },
  };
}

function temporalGatewayDependencies(
  adapter: ModelAdapterV01,
): TemporalModelGatewayDependenciesV01 {
  return {
    adapter,
    deterministic_execute(input) {
      return buildMockTemporalPreview(input.context);
    },
  };
}

function policyAuthorizationFixture(
  fixture: Fixture,
  label: "observe" | "planner" | "temporal",
) {
  const revision = 1;
  const workId = `work:gateway-policy-${label}`;
  const runId = `run:gateway-policy-${label}`;
  const grantId = `grant:gateway-policy-${label}`;
  const grantFingerprint =
    "sha256:dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd";
  const policy = {
    invocation_origin: "policy_triggered" as const,
    automation_control_revision: revision,
    work_id: workId,
    run_id: runId,
    grant_id: grantId,
    grant_fingerprint: grantFingerprint,
  };
  const authorization: ModelGatewayPolicyAuthorizationV01 = {
    workspace_id: fixture.workspaceId,
    project_id: fixture.projectAId,
    work_id: workId,
    run_id: runId,
    automation_control_revision: revision,
    grant_lineage_ref: {
      ref_version: "external_ref.v0.1",
      ref_type: "model_invocation_capability_grant",
      external_id: grantId,
      source_ref: grantFingerprint,
      trust_class: "direct_local_observation",
    },
    automation_control_lineage_ref: {
      ref_version: "external_ref.v0.1",
      ref_type: "project_automation_control",
      external_id: `${fixture.projectAId}:automation-control:${revision}`,
      source_ref: `control-revision:${revision}`,
      trust_class: "direct_local_observation",
    },
  };
  return { policy, authorization };
}

function plannerEnvelope(
  fixture: Fixture,
  options: {
    brief?: ReturnType<typeof buildStateBrief>;
    mode?: ModelGatewayExecutionModeV01;
    signal?: AbortSignal;
    timeoutMs?: number;
    budget?: PlannerModelInvocationEnvelopeV01["budget"];
  } = {},
): PlannerModelInvocationEnvelopeV01 {
  const mode = options.mode ?? "live";
  return {
    envelope_version: MODEL_INVOCATION_ENVELOPE_VERSION_V01,
    invocation_id: "model-invocation:planner-test",
    workspace_id: fixture.workspaceId,
    project_id: fixture.projectAId,
    purpose: PLANNER_MODEL_GATEWAY_PURPOSE_V01,
    data_classification: "private",
    provenance_refs: [
      "sha256:bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    ],
    privacy: {
      provider_egress: mode === "live" ? "allow" : "deny",
      retention_class: "none",
    },
    budget:
      options.budget ??
      ({
        max_input_bytes: 98_304,
        max_output_tokens: 2_048,
        max_provider_calls: mode === "live" ? 1 : 0,
      } as PlannerModelInvocationEnvelopeV01["budget"]),
    timeout_ms: options.timeoutMs ?? 1_000,
    cancellation: { signal: options.signal ?? new AbortController().signal },
    execution_mode: mode,
    policy: {
      invocation_origin: "interactive",
      expected_active_project_id: fixture.projectAId,
      expected_active_selection_revision: fixture.activeRevision,
    },
    project_root: {
      path_flavor: fixture.projectARoot.path_flavor,
      normalized_path: fixture.projectARoot.normalized_path,
    },
    input: {
      input_kind: PLANNER_MODEL_GATEWAY_PURPOSE_V01,
      message: "Plan the canonical project.",
      brief: options.brief ?? buildStateBrief(fixture.projectAId),
    },
  };
}

function temporalEnvelope(
  fixture: Fixture,
  options: {
    context?: TemporalPreviewContext;
    mode?: ModelGatewayExecutionModeV01;
    signal?: AbortSignal;
    timeoutMs?: number;
  } = {},
): TemporalModelInvocationEnvelopeV01 {
  const mode = options.mode ?? "live";
  return {
    envelope_version: MODEL_INVOCATION_ENVELOPE_VERSION_V01,
    invocation_id: "model-invocation:temporal-test",
    workspace_id: fixture.workspaceId,
    project_id: fixture.projectAId,
    purpose: TEMPORAL_MODEL_GATEWAY_PURPOSE_V01,
    data_classification: "private",
    provenance_refs: [
      "sha256:cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc",
    ],
    privacy: {
      provider_egress: mode === "live" ? "allow" : "deny",
      retention_class: "none",
    },
    budget: {
      max_input_bytes: 65_536,
      max_output_tokens: 4_096,
      max_provider_calls: mode === "live" ? 1 : 0,
    },
    timeout_ms: options.timeoutMs ?? 1_000,
    cancellation: { signal: options.signal ?? new AbortController().signal },
    execution_mode: mode,
    policy: {
      invocation_origin: "interactive",
      expected_active_project_id: fixture.projectAId,
      expected_active_selection_revision: fixture.activeRevision,
    },
    project_root: {
      path_flavor: fixture.projectARoot.path_flavor,
      normalized_path: fixture.projectARoot.normalized_path,
    },
    input: {
      input_kind: TEMPORAL_MODEL_GATEWAY_PURPOSE_V01,
      context: options.context ?? buildTemporalPreviewContext(fixture.projectAId),
    },
  };
}

function plannerRequest(
  fixture: Fixture,
  input: { message: string; execution_mode: ModelGatewayExecutionModeV01 },
) {
  return jsonRequest(
    "http://localhost/api/plan",
    plannerRequestBody(fixture, input),
  );
}

function plannerRequestBody(
  fixture: Fixture,
  overrides: Record<string, unknown> = {},
) {
  return {
    workspace_id: fixture.workspaceId,
    project_id: fixture.projectAId,
    expected_active_project_id: fixture.projectAId,
    expected_active_selection_revision: fixture.activeRevision,
    project_root: fixture.projectARoot,
    message: "Plan the canonical project.",
    execution_mode: "live",
    ...overrides,
  };
}

async function verifySelectedTemporalPreview(fixture: Fixture) {
  const cutoff = "2026-01-01T00:00:00Z";
  const due = "2026-01-01T10:00:00+09:00";
  const hidden = "future_source";
  const selector = { ref: "agenda", field: "deadline_at", direction: "remaining", op: "gt", threshold_s: 0 };
  const snapshot = {
    decision_at: due, information_cutoff: cutoff,
    records: [
      { ref: "agenda", recorded_at: cutoff, deadline_at: due, change_at: due, occurred_at: due,
        modality: "forecast", next_action: "UNTRUSTED_ACTION" },
      { ref: "duration", recorded_at: cutoff, duration_s: 5 },
      { ref: hidden, recorded_at: due, duration_s: 7654321 },
    ],
    conditions: [
      selector, ...["gte", "lt", "lte"].map(op => ({ ...selector, op })),
      { ...selector, field: "occurred_at" },
      { ...selector, field: "change_at", threshold_ref: "duration", threshold_field: "duration_s" },
      { ...selector, threshold_s: 7654321, threshold_ref: hidden, threshold_field: "duration_s" },
      { ...selector, ref: hidden },
    ],
  };
  const facts = projectTemporalConditions(snapshot);
  assert.deepEqual(facts.conditions.map(row => [row.seconds, row.status]), [
    [0, "not_met"], [0, "met"], [0, "not_met"], [0, "met"], [null, "unknown"], [0, "not_met"], [0, "unknown"],
  ]);
  assert.equal(facts.conditions[5]!.threshold_ref, "duration");
  assert.equal(facts.conditions[6]!.threshold_s, null);
  assert(!JSON.stringify(facts).includes(hidden));
  const interval = projectTemporalConditions({
    decision_at: due, information_cutoff: cutoff,
    records: [
      { ref: "r", recorded_at: cutoff, occurrence_earliest: "2025-12-31T23:00:00Z", occurrence_latest: cutoff },
      { ref: "u", recorded_at: cutoff, occurred_at: cutoff, modality: "unknown" },
      { ref: "late_observation", recorded_at: cutoff, observed_at: due },
      { ref: "late_occurrence", recorded_at: cutoff, occurred_at: due },
    ],
    conditions: [
      { ...selector, ref: "r", field: "occurrence_earliest", direction: "elapsed" },
      { ...selector, ref: "r", field: "occurrence_latest" },
      { ...selector, ref: "u", field: "occurred_at" },
      { ...selector, ref: "r", field: "recorded_at", threshold_ref: "u", threshold_field: "duration_s" },
      { ...selector, ref: "late_occurrence", field: "occurred_at" },
      { ...selector, ref: "late_observation", field: "observed_at" },
    ],
  });
  assert.deepEqual(interval.conditions.map(row => [row.seconds, row.status]),
    [[7200, "met"], [-3600, "not_met"], [null, "unknown"], [-3600, "unknown"]]);
  const context = buildConditionPreviewContext(fixture.projectAId, facts);
  const firstRequest = temporalRequest(fixture, context, "deterministic");
  const { context: _context, ...scope } = await firstRequest.json();
  const request = (payload: object) => jsonRequest(firstRequest.url, { ...scope, condition_snapshot: snapshot, ...payload });
  const calls: string[] = [];
  const handler = createTemporalPreviewPostHandlerV01({ gateway_dependencies: { adapter: createOpenAIResponsesAdapterV01({
    environment: { OPENAI_API_KEY: CREDENTIAL_SENTINEL, OPENAI_MODEL: "fixture" },
    transport: async input => {
      calls.push(input.body);
      return providerJsonSuccess(buildMockTemporalPreview(context));
    },
  }) } });
  for (const mode of ["deterministic", "live"]) {
    const response = await handler(request({ execution_mode: mode }));
    const body = await response.json();
    assert.equal(response.status, 200, `condition preview (${mode}): ${JSON.stringify(body)}`);
    assert.equal(body.as_of, "2026-01-01T01:00:00.000Z");
    assert.deepEqual(body.temporal_conditions, facts);
    assert.equal(body.guardrails.passed, true);
    assert.equal(body.generator, mode === "deterministic" ? "mock" : "openai");
  }
  assert.equal(calls.length, 1);
  const providerBody = JSON.parse(calls[0]!);
  const material = JSON.parse(providerBody.input[1].content[0].text);
  assert.equal(material.context.context_kind, "condition_snapshot");
  assert.deepEqual(JSON.parse(material.context.evidence_anchors[0].claim), facts.conditions);
  assert.match(providerBody.input[0].content[0].text, /fixed information cutoff/i);
  for (const omitted of [hidden, "7654321", "UNTRUSTED_ACTION", "challenge demo", "Cockpit screenshot"]) {
    assert(!calls[0]!.includes(omitted), omitted);
  }
  for (const payload of [{ context }, { temporal_conditions: facts },
    { condition_snapshot: { ...snapshot, conditions: [{ ...selector, op: ["gte"] }] } },
    { condition_snapshot: { ...snapshot, decision_at: "2026-02-30T00:00:00Z" } },
    { condition_snapshot: { ...snapshot, information_cutoff: "2026-01-01T02:00:00Z" } },
  ]) assert.equal((await handler(request(payload))).status, 400);
  assert.equal(calls.length, 1);
}

function temporalRequest(
  fixture: Fixture,
  context: TemporalPreviewContext,
  executionMode: ModelGatewayExecutionModeV01,
) {
  return jsonRequest("http://localhost/api/temporal-interpretation/preview", {
    workspace_id: fixture.workspaceId,
    project_id: fixture.projectAId,
    expected_active_project_id: fixture.projectAId,
    expected_active_selection_revision: fixture.activeRevision,
    project_root: fixture.projectARoot,
    context,
    execution_mode: executionMode,
  });
}

function jsonRequest(url: string, body: unknown) {
  return new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function captureAnyGatewayFailure(invoke: () => Promise<unknown>) {
  try {
    await invoke();
  } catch (error) {
    assert.equal(isModelGatewayInvocationErrorV01(error), true);
    if (isModelGatewayInvocationErrorV01(error)) return error;
  }
  throw new Error("expected model gateway failure");
}

function providerJsonSuccess(
  output: unknown,
  usage?: { input_tokens: number; output_tokens: number; total_tokens: number },
) {
  return {
    ok: true,
    status: 200,
    async json() {
      return {
        status: "completed",
        output_text: JSON.stringify(output),
        ...(usage ? { usage } : {}),
      };
    },
  };
}

function plannerProviderOutput() {
  return {
    recommendations: [
      {
        title: "Review the canonical project result",
        rationale: "The fake provider result remains bounded and reviewable.",
        tool_name: null,
        priority: "next",
        grounded_state_keys: ["product.name"],
      },
    ],
  };
}

function unreachablePurposeSession(
  purpose:
    | typeof PLANNER_MODEL_GATEWAY_PURPOSE_V01
    | typeof TEMPORAL_MODEL_GATEWAY_PURPOSE_V01,
  onInvoke: () => void,
): ModelAdapterSessionV01 {
  return {
    implementation_id: "test.unreachable_purpose_session",
    implementation_version: "test_unreachable_purpose_session.v0.1",
    purpose,
    provider_ref: testProviderRef(),
    model_ref: testModelRef(),
    async invoke() {
      onInvoke();
      throw new Error("unreachable adapter session invoked");
    },
  };
}

function assertReceiptHasNoPurposeContent(receipt: unknown, content: string) {
  const serialized = JSON.stringify(receipt);
  assert.equal(serialized.includes(content), false);
  assert.equal(serialized.includes(CREDENTIAL_SENTINEL), false);
  assert.equal(serialized.includes(projectARoot), false);
  assert.equal(serialized.includes(projectBRoot), false);
}

function assertModelInvocationReceiptSemanticMatrix(input: unknown) {
  const liveSuccess = validateModelInvocationReceiptV02(input);
  const deterministicSuccess = structuredClone(liveSuccess);
  Object.assign(deterministicSuccess, {
    attempted_implementation_id: null,
    attempted_implementation_version: null,
    attempted_provider_ref: null,
    attempted_model_ref: null,
    final_implementation_id: "deterministic.observe",
    final_implementation_version: "deterministic_observe.v0.1",
    requested_mode: "deterministic",
    execution_mode: "deterministic",
    selection_reason: "explicit_deterministic",
    status: "completed",
    outcome: "deterministic_success",
    egress_attempted: false,
    egress_status: "did_not_occur",
    usage: null,
    failure_code: null,
    privacy_decision: "provider_egress_not_used",
    fallback_used: false,
    trust_class: "direct_local_observation",
  });
  Object.assign(deterministicSuccess.budget, {
    decision: "not_used",
    input_bytes_used: null,
    output_tokens_used: null,
    provider_call_limit: 0,
    provider_calls_used: 0,
    timeout_disposition: "completed_within_deadline",
  });

  const providerUnavailable = structuredClone(deterministicSuccess);
  Object.assign(providerUnavailable, {
    attempted_implementation_id: liveSuccess.attempted_implementation_id,
    attempted_implementation_version:
      liveSuccess.attempted_implementation_version,
    requested_mode: "live",
    selection_reason: "provider_unavailable",
  });
  providerUnavailable.budget.provider_call_limit = 1;

  const fallbackSuccess = structuredClone(liveSuccess);
  Object.assign(fallbackSuccess, {
    final_implementation_id: "deterministic.temporal",
    final_implementation_version: "deterministic_temporal.v0.1",
    execution_mode: "deterministic",
    selection_reason: "provider_failure_fallback",
    outcome: "deterministic_fallback_success",
    usage: null,
    failure_code: "model_gateway_provider_rejected",
    fallback_used: true,
    trust_class: "mixed",
  });
  fallbackSuccess.budget.output_tokens_used = null;

  const blockedRefusal = structuredClone(liveSuccess);
  Object.assign(blockedRefusal, {
    status: "blocked",
    outcome: "refused",
    egress_attempted: false,
    egress_status: "blocked",
    usage: null,
    failure_code: "model_gateway_budget_refused",
    privacy_decision: "provider_egress_blocked",
    trust_class: "direct_local_observation",
  });
  Object.assign(blockedRefusal.budget, {
    decision: "refused",
    output_tokens_used: null,
    provider_calls_used: 0,
  });

  const providerFailure = structuredClone(liveSuccess);
  Object.assign(providerFailure, {
    status: "failed",
    outcome: "provider_failure",
    usage: null,
    failure_code: "model_gateway_provider_rejected",
    trust_class: "direct_local_observation",
  });
  providerFailure.budget.output_tokens_used = null;

  const deterministicFailure = structuredClone(deterministicSuccess);
  Object.assign(deterministicFailure, {
    status: "failed",
    outcome: "deterministic_failure",
    failure_code: "model_gateway_deterministic_failed",
  });

  const timeout = structuredClone(liveSuccess);
  Object.assign(timeout, {
    attempted_provider_ref: null,
    attempted_model_ref: null,
    status: "timed_out",
    outcome: "timeout",
    egress_attempted: false,
    egress_status: "did_not_occur",
    usage: null,
    failure_code: "model_gateway_timeout",
    privacy_decision: "provider_egress_not_used",
    trust_class: "direct_local_observation",
  });
  Object.assign(timeout.budget, {
    decision: "not_used",
    input_bytes_used: null,
    output_tokens_used: null,
    provider_calls_used: 0,
    timeout_disposition: "timed_out",
  });

  const cancelled = structuredClone(timeout);
  Object.assign(cancelled, {
    status: "cancelled",
    outcome: "cancelled",
    failure_code: "model_gateway_cancelled",
    cancellation_disposition: "cancelled",
  });
  cancelled.budget.timeout_disposition = "cancelled";

  const fixtures = {
    live_success: liveSuccess,
    deterministic_success: deterministicSuccess,
    provider_unavailable: providerUnavailable,
    fallback_success: fallbackSuccess,
    blocked_refusal: blockedRefusal,
    provider_failure: providerFailure,
    deterministic_failure: deterministicFailure,
    timeout,
    cancelled,
  } satisfies Record<string, ModelInvocationReceiptV02>;
  for (const [name, receipt] of Object.entries(fixtures)) {
    assert.deepEqual(
      validateModelInvocationReceiptV02(receipt),
      receipt,
      `${name} should be a valid semantic receipt baseline`,
    );
  }

  const providerFailureBeforeEgress = structuredClone(providerFailure);
  Object.assign(providerFailureBeforeEgress, {
    attempted_provider_ref: null,
    attempted_model_ref: null,
    egress_attempted: false,
    egress_status: "did_not_occur",
    privacy_decision: "provider_egress_not_used",
  });
  Object.assign(providerFailureBeforeEgress.budget, {
    decision: "not_used",
    input_bytes_used: null,
    provider_calls_used: 0,
  });
  validateModelInvocationReceiptV02(providerFailureBeforeEgress);

  const refusalAfterEgress = structuredClone(blockedRefusal);
  Object.assign(refusalAfterEgress, {
    egress_attempted: true,
    egress_status: "occurred",
    privacy_decision: "provider_egress_approved",
  });
  refusalAfterEgress.budget.provider_calls_used = 1;
  validateModelInvocationReceiptV02(refusalAfterEgress);

  const fallbackDeterministicFailure = structuredClone(fallbackSuccess);
  Object.assign(fallbackDeterministicFailure, {
    status: "failed",
    outcome: "deterministic_failure",
    failure_code: "model_gateway_deterministic_failed",
  });
  validateModelInvocationReceiptV02(fallbackDeterministicFailure);

  const liveWithoutUsage = structuredClone(liveSuccess);
  liveWithoutUsage.usage = null;
  liveWithoutUsage.budget.output_tokens_used = null;
  validateModelInvocationReceiptV02(liveWithoutUsage);

  type FixtureName = keyof typeof fixtures;
  const cases: Array<{
    name: string;
    fixture: FixtureName;
    mutate(receipt: ModelInvocationReceiptV02): void;
  }> = [
    { name: "completed provider failure outcome", fixture: "live_success", mutate: (r) => { r.outcome = "provider_failure"; } },
    { name: "failed live success outcome", fixture: "provider_failure", mutate: (r) => { r.outcome = "live_success"; } },
    { name: "completed nonfallback failure code", fixture: "live_success", mutate: (r) => { r.failure_code = "model_gateway_transport_failed"; } },
    { name: "blocked missing failure code", fixture: "blocked_refusal", mutate: (r) => { r.failure_code = null; } },
    { name: "failed missing failure code", fixture: "provider_failure", mutate: (r) => { r.failure_code = null; } },
    { name: "timeout missing failure code", fixture: "timeout", mutate: (r) => { r.failure_code = null; } },
    { name: "cancelled missing failure code", fixture: "cancelled", mutate: (r) => { r.failure_code = null; } },
    { name: "live success deterministic request", fixture: "live_success", mutate: (r) => { r.requested_mode = "deterministic"; } },
    { name: "live success deterministic execution", fixture: "live_success", mutate: (r) => { r.execution_mode = "deterministic"; } },
    { name: "live success provider unavailable selection", fixture: "live_success", mutate: (r) => { r.selection_reason = "provider_unavailable"; } },
    { name: "live success fallback flag", fixture: "live_success", mutate: (r) => { r.fallback_used = true; } },
    { name: "live success no attempted implementation", fixture: "live_success", mutate: (r) => { r.attempted_implementation_id = null; } },
    { name: "live success no provider ref", fixture: "live_success", mutate: (r) => { r.attempted_provider_ref = null; } },
    { name: "live success no egress attempt", fixture: "live_success", mutate: (r) => { r.egress_attempted = false; } },
    { name: "live success zero provider calls", fixture: "live_success", mutate: (r) => { r.budget.provider_calls_used = 0; } },
    { name: "live success local trust", fixture: "live_success", mutate: (r) => { r.trust_class = "direct_local_observation"; } },
    { name: "explicit deterministic attempted implementation", fixture: "deterministic_success", mutate: (r) => { r.attempted_implementation_id = "openai_responses.adapter"; } },
    { name: "explicit deterministic provider ref", fixture: "deterministic_success", mutate: (r) => { r.attempted_provider_ref = liveSuccess.attempted_provider_ref; } },
    { name: "explicit deterministic egress", fixture: "deterministic_success", mutate: (r) => { r.egress_attempted = true; } },
    { name: "explicit deterministic provider usage", fixture: "deterministic_success", mutate: (r) => { r.usage = structuredClone(liveSuccess.usage); } },
    { name: "explicit deterministic provider trust", fixture: "deterministic_success", mutate: (r) => { r.trust_class = "provider_report"; } },
    { name: "provider unavailable deterministic request", fixture: "provider_unavailable", mutate: (r) => { r.requested_mode = "deterministic"; } },
    { name: "provider unavailable missing adapter", fixture: "provider_unavailable", mutate: (r) => { r.attempted_implementation_id = null; } },
    { name: "provider unavailable provider ref", fixture: "provider_unavailable", mutate: (r) => { r.attempted_provider_ref = liveSuccess.attempted_provider_ref; } },
    { name: "provider unavailable occurred egress", fixture: "provider_unavailable", mutate: (r) => { r.egress_status = "occurred"; } },
    { name: "fallback flag absent", fixture: "fallback_success", mutate: (r) => { r.fallback_used = false; } },
    { name: "fallback wrong selection", fixture: "fallback_success", mutate: (r) => { r.selection_reason = "requested_live"; } },
    { name: "fallback deterministic request", fixture: "fallback_success", mutate: (r) => { r.requested_mode = "deterministic"; } },
    { name: "fallback live execution", fixture: "fallback_success", mutate: (r) => { r.execution_mode = "live"; } },
    { name: "fallback zero calls", fixture: "fallback_success", mutate: (r) => { r.budget.provider_calls_used = 0; } },
    { name: "fallback no occurred egress", fixture: "fallback_success", mutate: (r) => { r.egress_status = "did_not_occur"; } },
    { name: "fallback ineligible failure", fixture: "fallback_success", mutate: (r) => { r.failure_code = "model_gateway_budget_refused"; } },
    { name: "fallback local trust", fixture: "fallback_success", mutate: (r) => { r.trust_class = "direct_local_observation"; } },
    { name: "provider failure completed", fixture: "provider_failure", mutate: (r) => { r.status = "completed"; } },
    { name: "provider failure wrong selection", fixture: "provider_failure", mutate: (r) => { r.selection_reason = "provider_unavailable"; } },
    { name: "provider failure refusal code", fixture: "provider_failure", mutate: (r) => { r.failure_code = "model_gateway_budget_refused"; } },
    { name: "provider failure usage", fixture: "provider_failure", mutate: (r) => { r.usage = structuredClone(liveSuccess.usage); } },
    { name: "deterministic failure completed", fixture: "deterministic_failure", mutate: (r) => { r.status = "completed"; } },
    { name: "deterministic failure provider code", fixture: "deterministic_failure", mutate: (r) => { r.failure_code = "model_gateway_transport_failed"; } },
    { name: "refusal failed status", fixture: "blocked_refusal", mutate: (r) => { r.status = "failed"; } },
    { name: "refusal provider failure code", fixture: "blocked_refusal", mutate: (r) => { r.failure_code = "model_gateway_transport_failed"; } },
    { name: "refusal nonrefused budget", fixture: "blocked_refusal", mutate: (r) => { r.budget.decision = "not_used"; } },
    { name: "refusal did not occur egress", fixture: "blocked_refusal", mutate: (r) => { r.egress_status = "did_not_occur"; } },
    { name: "timeout failed status", fixture: "timeout", mutate: (r) => { r.status = "failed"; } },
    { name: "timeout transport failure code", fixture: "timeout", mutate: (r) => { r.failure_code = "model_gateway_transport_failed"; } },
    { name: "timeout completed disposition", fixture: "timeout", mutate: (r) => { r.budget.timeout_disposition = "completed_within_deadline"; } },
    { name: "timeout cancellation disposition", fixture: "timeout", mutate: (r) => { r.cancellation_disposition = "cancelled"; } },
    { name: "cancelled failed status", fixture: "cancelled", mutate: (r) => { r.status = "failed"; } },
    { name: "cancelled timeout failure code", fixture: "cancelled", mutate: (r) => { r.failure_code = "model_gateway_timeout"; } },
    { name: "cancelled timed out disposition", fixture: "cancelled", mutate: (r) => { r.budget.timeout_disposition = "timed_out"; } },
    { name: "cancelled not cancelled", fixture: "cancelled", mutate: (r) => { r.cancellation_disposition = "not_cancelled"; } },
    { name: "occurred egress wrong privacy", fixture: "live_success", mutate: (r) => { r.privacy_decision = "provider_egress_not_used"; } },
    { name: "blocked egress wrong privacy", fixture: "blocked_refusal", mutate: (r) => { r.privacy_decision = "provider_egress_not_used"; } },
    { name: "unused egress wrong privacy", fixture: "deterministic_success", mutate: (r) => { r.privacy_decision = "provider_egress_approved"; } },
    { name: "usage output mismatch", fixture: "live_success", mutate: (r) => { r.budget.output_tokens_used = 1; } },
    { name: "success refused budget", fixture: "live_success", mutate: (r) => { r.budget.decision = "refused"; } },
  ];

  for (const testCase of cases) {
    const contradictory = structuredClone(fixtures[testCase.fixture]);
    testCase.mutate(contradictory);
    assert.throws(
      () => validateModelInvocationReceiptV02(contradictory),
      `${testCase.name} should be rejected by the root receipt validator`,
    );
  }
  return cases.length;
}

function assertSanitizedLegacyFallbackExcludedFromReaders() {
  const createdAt = "2026-07-15T00:00:00.000Z";
  const sourceSessionId = "session:recovery-private:reader-boundary";
  const controlAgentId = "agent:reader-control";
  const controlSessionId = "session:reader-control";
  const controlProposalId = "proposal:reader-control";
  const controlTransitionId = "transition:reader-control";
  const controlEntryId = "entry:reader-control";
  const safeAgentId = "agent:reader-safe-predecessor";
  const safeSessionId = "session:reader-safe-predecessor";
  const safeProposalId = "proposal:reader-safe-predecessor";
  const safeTransitionId = "transition:reader-safe-predecessor";
  const proposalIds: string[] = [];
  const transitionIds: string[] = [];
  const entryIds: string[] = [];
  let projectedPrivateEntryId = "";
  const database = openDatabase();
  try {
    database.transaction(() => {
      database
        .prepare(
          `INSERT OR IGNORE INTO agents (id, name, kind, created_at)
           VALUES (?, 'Temporal Delta Compiler', 'compiler', ?)`,
        )
        .run(RECOVERY_PRIVATE_LEGACY_OBSERVE_SOURCE_AGENT_ID, createdAt);
      database
        .prepare(
          `INSERT INTO sessions (
             id, agent_id, scope, title, started_at, surface, actor, summary
           ) VALUES (?, ?, ?, 'Legacy Observe reader boundary', ?,
                     'local_runtime', 'operator:reader-boundary',
                     'Legacy lineage retained without raw input.')`,
        )
        .run(
          sourceSessionId,
          RECOVERY_PRIVATE_LEGACY_OBSERVE_SOURCE_AGENT_ID,
          LEGACY_RECOVERY_READER_SCOPE,
          createdAt,
        );
      database
        .prepare(
          `INSERT INTO messages (
             id, session_id, role, content, created_at
           ) VALUES ('message:recovery-private:reader-boundary', ?, 'user', ?, ?)`,
        )
        .run(sourceSessionId, RECOVERY_PRIVATE_MATERIAL_MARKER, createdAt);

      const insertProposal = database.prepare(
        `INSERT INTO state_delta_proposals (
           id, scope, state_key, before_value, after_value, operation,
           temporal_scope, stability, change_type, source_agent_id,
           source_session_id, reason, status, proposed_at, decided_at,
           consolidation_status
         ) VALUES (
           ?, ?, ?, ?, ?, 'update', 'current_task', 'tentative', 'refinement',
           ?, ?, ?, 'committed', ?, ?, 'committed'
         )`,
      );
      const insertTransition = database.prepare(
        `INSERT INTO state_transitions (
           id, scope, state_key, before_value, after_value, temporal_scope,
           stability, change_type, source_agent_id, source_session_id,
           source_proposal_id, reason, committed_at
         ) VALUES (
           ?, ?, ?, ?, ?, 'current_task', 'tentative', 'refinement',
           ?, ?, ?, ?, ?
         )`,
      );
      const insertEntry = database.prepare(
        `INSERT OR REPLACE INTO state_entries (
           id, scope, state_key, value, temporal_scope, stability, change_type,
           source_agent_id, source_session_id, source_transition_id,
           created_at, updated_at
         ) VALUES (
           ?, ?, ?, ?, 'current_task', 'tentative', 'refinement',
           ?, ?, ?, ?, ?
         )`,
      );

      database
        .prepare(
          `INSERT INTO agents (id, name, kind, created_at)
           VALUES (?, 'Reader Safe Predecessor', 'runtime', ?)`,
        )
        .run(safeAgentId, createdAt);
      database
        .prepare(
          `INSERT INTO sessions (
             id, agent_id, scope, title, started_at, surface, actor
           ) VALUES (?, ?, ?, 'Reader safe predecessor', ?, 'local_runtime',
                     'operator:reader-safe-predecessor')`,
        )
        .run(
          safeSessionId,
          safeAgentId,
          LEGACY_RECOVERY_READER_SCOPE,
          createdAt,
        );
      insertProposal.run(
        safeProposalId,
        LEGACY_RECOVERY_READER_SCOPE,
        LEGACY_RECOVERY_SAFE_PREDECESSOR_KEY,
        null,
        JSON.stringify(LEGACY_RECOVERY_SAFE_PREDECESSOR_VALUE),
        safeAgentId,
        safeSessionId,
        LEGACY_RECOVERY_SAFE_PREDECESSOR_REASON,
        "2026-07-14T23:59:00.000Z",
        "2026-07-14T23:59:01.000Z",
      );
      insertTransition.run(
        safeTransitionId,
        LEGACY_RECOVERY_READER_SCOPE,
        LEGACY_RECOVERY_SAFE_PREDECESSOR_KEY,
        null,
        JSON.stringify(LEGACY_RECOVERY_SAFE_PREDECESSOR_VALUE),
        safeAgentId,
        safeSessionId,
        safeProposalId,
        LEGACY_RECOVERY_SAFE_PREDECESSOR_REASON,
        "2026-07-14T23:59:02.000Z",
      );
      insertEntry.run(
        "entry:reader-safe-predecessor",
        LEGACY_RECOVERY_READER_SCOPE,
        LEGACY_RECOVERY_SAFE_PREDECESSOR_KEY,
        JSON.stringify(LEGACY_RECOVERY_SAFE_PREDECESSOR_VALUE),
        safeAgentId,
        safeSessionId,
        safeTransitionId,
        "2026-07-14T23:59:02.000Z",
        "2026-07-14T23:59:03.000Z",
      );

      for (const [index, stateKey] of RECOVERY_PRIVATE_LEGACY_OBSERVE_STATE_KEYS.entries()) {
        const suffix = stateKey.replaceAll(".", "-");
        const proposalId = `proposal:recovery-private:reader-boundary:${suffix}`;
        const transitionId = `transition:recovery-private:reader-boundary:${suffix}`;
        const entryId = `entry:recovery-private:reader-boundary:${suffix}`;
        proposalIds.push(proposalId);
        transitionIds.push(transitionId);
        entryIds.push(entryId);
        if (stateKey === LEGACY_RECOVERY_SAFE_PREDECESSOR_KEY) {
          projectedPrivateEntryId = entryId;
        }
        insertProposal.run(
          proposalId,
          LEGACY_RECOVERY_READER_SCOPE,
          stateKey,
          stateKey === LEGACY_RECOVERY_SAFE_PREDECESSOR_KEY
            ? JSON.stringify(LEGACY_RECOVERY_SAFE_PREDECESSOR_VALUE)
            : RECOVERY_PRIVATE_STATE_VALUE_MARKER,
          RECOVERY_PRIVATE_STATE_VALUE_MARKER,
          RECOVERY_PRIVATE_LEGACY_OBSERVE_SOURCE_AGENT_ID,
          sourceSessionId,
          RECOVERY_PRIVATE_LEGACY_OBSERVE_REASON,
          createdAt,
          `2026-07-15T00:00:0${index + 1}.000Z`,
        );
        insertTransition.run(
          transitionId,
          LEGACY_RECOVERY_READER_SCOPE,
          stateKey,
          stateKey === LEGACY_RECOVERY_SAFE_PREDECESSOR_KEY
            ? JSON.stringify(LEGACY_RECOVERY_SAFE_PREDECESSOR_VALUE)
            : RECOVERY_PRIVATE_STATE_VALUE_MARKER,
          RECOVERY_PRIVATE_STATE_VALUE_MARKER,
          RECOVERY_PRIVATE_LEGACY_OBSERVE_SOURCE_AGENT_ID,
          sourceSessionId,
          proposalId,
          RECOVERY_PRIVATE_LEGACY_OBSERVE_REASON,
          `2026-07-15T00:00:1${index}.000Z`,
        );
        insertEntry.run(
          entryId,
          LEGACY_RECOVERY_READER_SCOPE,
          stateKey,
          RECOVERY_PRIVATE_STATE_VALUE_MARKER,
          RECOVERY_PRIVATE_LEGACY_OBSERVE_SOURCE_AGENT_ID,
          sourceSessionId,
          transitionId,
          `2026-07-15T00:00:1${index}.000Z`,
          `2026-07-15T00:00:2${index}.000Z`,
        );
      }

      database
        .prepare(
          `INSERT INTO agents (id, name, kind, created_at)
           VALUES (?, 'Reader Control', 'runtime', ?)`,
        )
        .run(controlAgentId, createdAt);
      database
        .prepare(
          `INSERT INTO sessions (
             id, agent_id, scope, title, started_at, surface, actor
           ) VALUES (?, ?, ?, 'Reader control', ?, 'local_runtime',
                     'operator:reader-control')`,
        )
        .run(
          controlSessionId,
          controlAgentId,
          LEGACY_RECOVERY_READER_SCOPE,
          createdAt,
        );
      insertProposal.run(
        controlProposalId,
        LEGACY_RECOVERY_READER_SCOPE,
        LEGACY_RECOVERY_READER_CONTROL_KEY,
        null,
        JSON.stringify(LEGACY_RECOVERY_READER_CONTROL_VALUE),
        controlAgentId,
        controlSessionId,
        "Deterministic reader control.",
        createdAt,
        "2026-07-15T00:00:30.000Z",
      );
      insertTransition.run(
        controlTransitionId,
        LEGACY_RECOVERY_READER_SCOPE,
        LEGACY_RECOVERY_READER_CONTROL_KEY,
        null,
        JSON.stringify(LEGACY_RECOVERY_READER_CONTROL_VALUE),
        controlAgentId,
        controlSessionId,
        controlProposalId,
        "Deterministic reader control.",
        "2026-07-15T00:00:31.000Z",
      );
      insertEntry.run(
        controlEntryId,
        LEGACY_RECOVERY_READER_SCOPE,
        LEGACY_RECOVERY_READER_CONTROL_KEY,
        JSON.stringify(LEGACY_RECOVERY_READER_CONTROL_VALUE),
        controlAgentId,
        controlSessionId,
        controlTransitionId,
        "2026-07-15T00:00:31.000Z",
        "2026-07-15T00:00:32.000Z",
      );
    })();

    const placeholders = RECOVERY_PRIVATE_LEGACY_OBSERVE_STATE_KEYS.map(
      () => "?",
    ).join(", ");
    const rawProposals = database
      .prepare(
        `SELECT id, state_key, before_value, after_value, source_agent_id,
                source_session_id, reason, status, consolidation_status
           FROM state_delta_proposals
          WHERE scope = ? AND source_session_id = ?
            AND state_key IN (${placeholders})`,
      )
      .all(
        LEGACY_RECOVERY_READER_SCOPE,
        sourceSessionId,
        ...RECOVERY_PRIVATE_LEGACY_OBSERVE_STATE_KEYS,
      ) as Array<Record<string, unknown>>;
    const rawTransitions = database
      .prepare(
        `SELECT id, state_key, before_value, after_value, source_agent_id,
                source_session_id, source_proposal_id, reason
           FROM state_transitions
          WHERE scope = ? AND source_session_id = ?
            AND state_key IN (${placeholders})`,
      )
      .all(
        LEGACY_RECOVERY_READER_SCOPE,
        sourceSessionId,
        ...RECOVERY_PRIVATE_LEGACY_OBSERVE_STATE_KEYS,
      ) as Array<Record<string, unknown>>;
    const rawEntries = database
      .prepare(
        `SELECT id, state_key, value, source_agent_id, source_session_id,
                source_transition_id
           FROM state_entries
          WHERE scope = ? AND source_session_id = ?
            AND state_key IN (${placeholders})`,
      )
      .all(
        LEGACY_RECOVERY_READER_SCOPE,
        sourceSessionId,
        ...RECOVERY_PRIVATE_LEGACY_OBSERVE_STATE_KEYS,
      ) as Array<Record<string, unknown>>;
    assert.equal(rawProposals.length, 3);
    assert.equal(rawTransitions.length, 3);
    assert.equal(rawEntries.length, 3);
    assert.equal(
      rawProposals.every(
        (row) =>
          row.before_value ===
            (row.state_key === LEGACY_RECOVERY_SAFE_PREDECESSOR_KEY
              ? JSON.stringify(LEGACY_RECOVERY_SAFE_PREDECESSOR_VALUE)
              : RECOVERY_PRIVATE_STATE_VALUE_MARKER) &&
          row.after_value === RECOVERY_PRIVATE_STATE_VALUE_MARKER &&
          row.source_agent_id ===
            RECOVERY_PRIVATE_LEGACY_OBSERVE_SOURCE_AGENT_ID &&
          row.source_session_id === sourceSessionId &&
          row.reason === RECOVERY_PRIVATE_LEGACY_OBSERVE_REASON &&
          row.status === "committed" &&
          row.consolidation_status === "committed",
      ),
      true,
    );
    assert.equal(
      rawTransitions.every(
        (row) =>
          row.before_value ===
            (row.state_key === LEGACY_RECOVERY_SAFE_PREDECESSOR_KEY
              ? JSON.stringify(LEGACY_RECOVERY_SAFE_PREDECESSOR_VALUE)
              : RECOVERY_PRIVATE_STATE_VALUE_MARKER) &&
          row.after_value === RECOVERY_PRIVATE_STATE_VALUE_MARKER &&
          row.source_agent_id ===
            RECOVERY_PRIVATE_LEGACY_OBSERVE_SOURCE_AGENT_ID &&
          row.source_session_id === sourceSessionId &&
          row.reason === RECOVERY_PRIVATE_LEGACY_OBSERVE_REASON &&
          proposalIds.includes(String(row.source_proposal_id)),
      ),
      true,
    );
    assert.equal(
      rawEntries.every(
        (row) =>
          row.value === RECOVERY_PRIVATE_STATE_VALUE_MARKER &&
          row.source_agent_id ===
            RECOVERY_PRIVATE_LEGACY_OBSERVE_SOURCE_AGENT_ID &&
          row.source_session_id === sourceSessionId &&
          transitionIds.includes(String(row.source_transition_id)),
      ),
      true,
    );
    assert.deepEqual(
      database
        .prepare(
          `SELECT id, state_key, before_value, after_value,
                  source_proposal_id, reason
             FROM state_transitions
            WHERE id = ?`,
        )
        .get(safeTransitionId),
      {
        id: safeTransitionId,
        state_key: LEGACY_RECOVERY_SAFE_PREDECESSOR_KEY,
        before_value: null,
        after_value: JSON.stringify(LEGACY_RECOVERY_SAFE_PREDECESSOR_VALUE),
        source_proposal_id: safeProposalId,
        reason: LEGACY_RECOVERY_SAFE_PREDECESSOR_REASON,
      },
    );
    assert.deepEqual(
      database
        .prepare(
          `SELECT
             (SELECT COUNT(*) FROM state_delta_proposals WHERE scope = ?) AS proposals,
             (SELECT COUNT(*) FROM state_transitions WHERE scope = ?) AS transitions,
             (SELECT COUNT(*) FROM state_entries WHERE scope = ?) AS entries`,
        )
        .get(
          LEGACY_RECOVERY_READER_SCOPE,
          LEGACY_RECOVERY_READER_SCOPE,
          LEGACY_RECOVERY_READER_SCOPE,
        ),
      { proposals: 5, transitions: 5, entries: 4 },
      "reader projection must not create a new transition, decision, or state row",
    );
  } finally {
    database.close();
  }

  const stateEntries = listStateEntries(LEGACY_RECOVERY_READER_SCOPE);
  const proposals = listStateDeltaProposals({
    scope: LEGACY_RECOVERY_READER_SCOPE,
    include_expired: true,
  });
  const transitions = listStateTransitions(LEGACY_RECOVERY_READER_SCOPE);
  assert.equal(stateEntries.some((row) => row.id === controlEntryId), true);
  assert.equal(proposals.some((row) => row.id === controlProposalId), true);
  assert.equal(
    transitions.some((row) => row.id === controlTransitionId),
    true,
  );
  const projectedSafeEntry = stateEntries.find(
    (row) => row.state_key === LEGACY_RECOVERY_SAFE_PREDECESSOR_KEY,
  );
  assert(projectedSafeEntry);
  assert.equal(
    projectedSafeEntry.value,
    LEGACY_RECOVERY_SAFE_PREDECESSOR_VALUE,
  );
  assert.equal(projectedSafeEntry.id, projectedPrivateEntryId);
  assert.equal(projectedSafeEntry.source_transition_id, safeTransitionId);
  assert.equal(projectedSafeEntry.source_agent_id, safeAgentId);
  assert.equal(proposals.some((row) => row.id === safeProposalId), true);
  assert.equal(transitions.some((row) => row.id === safeTransitionId), true);
  assertReaderExcludesLegacyFallback(
    "listStateEntries",
    stateEntries,
    entryIds.filter((id) => id !== projectedPrivateEntryId),
    [LEGACY_RECOVERY_SAFE_PREDECESSOR_KEY],
  );
  assertReaderExcludesLegacyFallback(
    "listStateDeltaProposals",
    proposals,
    proposalIds,
    [LEGACY_RECOVERY_SAFE_PREDECESSOR_KEY],
  );
  assertReaderExcludesLegacyFallback(
    "listStateTransitions",
    transitions,
    transitionIds,
    [LEGACY_RECOVERY_SAFE_PREDECESSOR_KEY],
  );

  const stateBrief = buildStateBrief(LEGACY_RECOVERY_READER_SCOPE);
  const temporalContext = buildTemporalPreviewContext(
    LEGACY_RECOVERY_READER_SCOPE,
  );
  const deltaProjection = collectAugnesDeltaProjectionInput({
    scope: LEGACY_RECOVERY_READER_SCOPE,
    asOf: "2026-07-15T00:01:00.000Z",
  });
  const perspectiveInput = collectCurrentWorkingPerspectiveInput({
    scope: LEGACY_RECOVERY_READER_SCOPE,
    asOf: "2026-07-15T00:01:00.000Z",
  });
  const perspectiveReadModel = buildCurrentWorkingPerspectiveRuntimeReadModel({
    scope: LEGACY_RECOVERY_READER_SCOPE,
  });
  assert.equal(
    JSON.stringify(stateBrief).includes(LEGACY_RECOVERY_READER_CONTROL_KEY),
    true,
  );
  assert.equal(
    JSON.stringify(temporalContext).includes(LEGACY_RECOVERY_READER_CONTROL_KEY),
    true,
  );
  assert.equal(
    JSON.stringify(deltaProjection).includes(controlProposalId),
    true,
  );
  assert.equal(
    JSON.stringify(perspectiveInput).includes(LEGACY_RECOVERY_READER_CONTROL_KEY),
    true,
  );
  assert.equal(
    JSON.stringify(stateBrief).includes(
      LEGACY_RECOVERY_SAFE_PREDECESSOR_VALUE,
    ),
    true,
  );
  assert.equal(
    JSON.stringify(temporalContext).includes(
      LEGACY_RECOVERY_SAFE_PREDECESSOR_KEY,
    ),
    true,
  );
  assert.equal(JSON.stringify(deltaProjection).includes(safeProposalId), true);
  assert.equal(
    JSON.stringify(perspectiveInput).includes(
      LEGACY_RECOVERY_SAFE_PREDECESSOR_KEY,
    ),
    true,
  );
  assert.equal(
    JSON.stringify(perspectiveInput).includes(projectedPrivateEntryId),
    true,
  );
  assert.equal(
    JSON.stringify(perspectiveReadModel).includes(
      LEGACY_RECOVERY_SAFE_PREDECESSOR_KEY,
    ),
    true,
  );
  for (const [name, value] of [
    ["buildStateBrief", stateBrief],
    ["buildTemporalPreviewContext", temporalContext],
    ["collectAugnesDeltaProjectionInput", deltaProjection],
    ["collectCurrentWorkingPerspectiveInput", perspectiveInput],
    ["buildCurrentWorkingPerspectiveRuntimeReadModel", perspectiveReadModel],
  ] as const) {
    assertReaderExcludesLegacyFallback(
      name,
      value,
      [
        ...proposalIds,
        ...transitionIds,
        ...entryIds.filter((id) => id !== projectedPrivateEntryId),
      ],
      [LEGACY_RECOVERY_SAFE_PREDECESSOR_KEY],
    );
  }

  return {
    persisted_rows: proposalIds.length + transitionIds.length + entryIds.length,
    readers_checked: 8,
  };
}

function assertReaderExcludesLegacyFallback(
  readerName: string,
  value: unknown,
  lineageIds: string[],
  allowedStateKeys: readonly string[] = [],
) {
  const serialized = JSON.stringify(value);
  assert.equal(
    serialized.includes(RECOVERY_PRIVATE_MATERIAL_MARKER),
    false,
    `${readerName} must not admit the private-material marker`,
  );
  assert.equal(
    serialized.includes(RECOVERY_PRIVATE_LEGACY_OBSERVE_REASON),
    false,
    `${readerName} must not admit the legacy fallback reason`,
  );
  for (const stateKey of RECOVERY_PRIVATE_LEGACY_OBSERVE_STATE_KEYS) {
    if (allowedStateKeys.includes(stateKey)) continue;
    assert.equal(
      serialized.includes(stateKey),
      false,
      `${readerName} must not admit legacy fallback state key ${stateKey}`,
    );
  }
  for (const lineageId of lineageIds) {
    assert.equal(
      serialized.includes(lineageId),
      false,
      `${readerName} must not admit legacy fallback lineage ${lineageId}`,
    );
  }
}

function initializeDatabase() {
  withOwnedDatabase(new Database(databasePath), applyCanonicalDatabaseMigrations);
}

function registerProjects() {
  const db = openDatabase();
  const workspace = getOrCreateDefaultWorkspaceIdentityV01(db, {
    create_uuid: () => WORKSPACE_UUID,
    now: () => "2026-07-15T00:00:00.000Z",
  });
  const rootA = normalizeLocalProjectRootRefV01(projectARoot, {
    base_path: path.parse(projectARoot).root,
  });
  const rootB = normalizeLocalProjectRootRefV01(projectBRoot, {
    base_path: path.parse(projectBRoot).root,
  });
  const projectA = getOrCreateCanonicalProjectForLocalRootV01(
    db,
    {
      workspace_id: workspace.workspace_id,
      local_root: rootA,
      display_name: "same-name-repository",
    },
    {
      create_uuid: () => PROJECT_A_UUID,
      now: () => "2026-07-15T00:00:01.000Z",
    },
  );
  const projectB = getOrCreateCanonicalProjectForLocalRootV01(
    db,
    {
      workspace_id: workspace.workspace_id,
      local_root: rootB,
      display_name: "same-name-repository",
    },
    {
      create_uuid: () => PROJECT_B_UUID,
      now: () => "2026-07-15T00:00:02.000Z",
    },
  );
  touchRecentProjectV01(db, {
    workspace_id: workspace.workspace_id,
    project_id: projectA.project.project_id,
    now: "2026-07-15T00:00:03.000Z",
  });
  touchRecentProjectV01(db, {
    workspace_id: workspace.workspace_id,
    project_id: projectB.project.project_id,
    now: "2026-07-15T00:00:04.000Z",
  });
  const active = selectActiveProjectV01(db, {
    workspace_id: workspace.workspace_id,
    project_id: projectA.project.project_id,
    now: "2026-07-15T00:00:05.000Z",
    expected_project_id: null,
    expected_revision: null,
  });
  db.close();
  return {
    workspaceId: workspace.workspace_id,
    projectAId: projectA.project.project_id,
    projectBId: projectB.project.project_id,
    projectARoot: rootA,
    projectBRoot: rootB,
    activeRevision: active.selection_revision,
  };
}

type Fixture = ReturnType<typeof registerProjects>;

function observeRequest(
  fixture: Fixture,
  input: { message: string; execution_mode: ModelGatewayExecutionModeV01 },
) {
  return new Request("http://localhost/api/observe", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      workspace_id: fixture.workspaceId,
      project_id: fixture.projectAId,
      expected_active_project_id: fixture.projectAId,
      expected_active_selection_revision: fixture.activeRevision,
      project_root: {
        path_flavor: fixture.projectARoot.path_flavor,
        normalized_path: fixture.projectARoot.normalized_path,
      },
      message: input.message,
      execution_mode: input.execution_mode,
    }),
  });
}

function envelope(
  fixture: Fixture,
  options: {
    mode?: ModelGatewayExecutionModeV01;
    message?: string;
    projectId?: string;
    projectRoot?: Fixture["projectARoot"];
    activeRevision?: ProjectSelectionRevision;
    currentState?: StateEntry[];
    signal?: AbortSignal;
    timeoutMs?: number;
  } = {},
): ObserveModelInvocationEnvelopeV01 {
  const mode = options.mode ?? "live";
  const projectId = options.projectId ?? fixture.projectAId;
  const projectRoot = options.projectRoot ?? fixture.projectARoot;
  return {
    envelope_version: MODEL_INVOCATION_ENVELOPE_VERSION_V01,
    invocation_id: "model-invocation:test",
    workspace_id: fixture.workspaceId,
    project_id: projectId,
    purpose: OBSERVE_MODEL_GATEWAY_PURPOSE_V01,
    data_classification: "private",
    provenance_refs: [
      "sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    ],
    privacy: {
      provider_egress: mode === "live" ? "allow" : "deny",
      retention_class: "none",
    },
    budget: {
      max_input_bytes: 98_304,
      max_output_tokens: 2_048,
      max_provider_calls: mode === "live" ? 1 : 0,
    },
    timeout_ms: options.timeoutMs ?? 1_000,
    cancellation: { signal: options.signal ?? new AbortController().signal },
    execution_mode: mode,
    policy: {
      invocation_origin: "interactive",
      expected_active_project_id: projectId,
      expected_active_selection_revision:
        options.activeRevision ?? fixture.activeRevision,
    },
    project_root: {
      path_flavor: projectRoot.path_flavor,
      normalized_path: projectRoot.normalized_path,
    },
    input: {
      input_kind: OBSERVE_MODEL_GATEWAY_PURPOSE_V01,
      message: options.message ?? "Observe the bounded project state.",
      current_state: options.currentState ?? [],
    },
  };
}

function strategicEnvelope(
  fixture: Fixture,
  input = strategicModelInputFixtureV01(),
): StrategicAdvantageTransferModelInvocationEnvelopeV01 {
  const costBudget = strategicCostBudgetFixture(fixture, input);
  const boundInput = structuredClone(input);
  boundInput.budget.model.cost = {
    status: "available",
    budget: costBudget,
  };
  return {
    envelope_version: MODEL_INVOCATION_ENVELOPE_VERSION_V01,
    invocation_id: "model-invocation:strategic-advantage-transfer-test",
    workspace_id: fixture.workspaceId,
    project_id: fixture.projectAId,
    purpose: STRATEGIC_ADVANTAGE_TRANSFER_MODEL_GATEWAY_PURPOSE_V01,
    data_classification: "private",
    provenance_refs: [
      input.working_frame.working_frame_fingerprint,
      input.source_catalog.source_catalog_fingerprint,
    ],
    privacy: {
      provider_egress: "allow",
      retention_class: "none",
    },
    budget: {
      max_input_bytes: boundInput.budget.model.max_input_bytes,
      max_output_tokens: boundInput.budget.model.max_output_tokens,
      max_provider_calls: 1,
      cost_budget: costBudget,
    },
    timeout_ms: boundInput.budget.model.timeout_ms,
    cancellation: { signal: new AbortController().signal },
    execution_mode: "live",
    policy: {
      invocation_origin: "interactive",
      expected_active_project_id: fixture.projectAId,
      expected_active_selection_revision: fixture.activeRevision,
    },
    project_root: {
      path_flavor: fixture.projectARoot.path_flavor,
      normalized_path: fixture.projectARoot.normalized_path,
    },
    input: boundInput,
  };
}

function strategicCostBudgetFixture(
  fixture: Fixture,
  input = strategicModelInputFixtureV01(),
  options: {
    model_id?: string;
    maximum_permitted_cost?: number;
    pricing_expires_at?: string | null;
    evaluated_at?: string;
  } = {},
) {
  const providerRef = {
    ref_version: "external_ref.v0.1" as const,
    ref_type: "model_provider",
    external_id: "openai",
    provider: "openai",
    trust_class: "direct_local_observation" as const,
  };
  const modelRef = {
    ref_version: "external_ref.v0.1" as const,
    ref_type: "provider_model",
    external_id: options.model_id ?? "strategic-test-model",
    provider: "openai",
    trust_class: "direct_local_observation" as const,
  };
  return buildModelGatewayCostBudgetV01({
    authority: buildModelGatewayCostAuthorityV01({
      authority_kind: "provider_model_pricing_snapshot",
      workspace_id: fixture.workspaceId,
      project_id: fixture.projectAId,
      purpose: "strategic_advantage_transfer",
      provider_ref: providerRef,
      model_ref: modelRef,
      cost_unit: "model_gateway_test_credit_microunit",
      input_rate: { unit: "utf8_byte", cost_per_unit: 1 },
      output_rate: { unit: "token", cost_per_unit: 16 },
      pricing_source_version: "model_gateway_test_pricing.v0.1",
      pricing_effective_at: "2026-01-01T00:00:00.000Z",
      pricing_expires_at: options.pricing_expires_at ?? null,
      project_model_policy_fingerprint: createProtocolSha256V01(
        canonicalizeProtocolValueV01({
          policy: "model_gateway_test_policy.v0.1",
          workspace_id: fixture.workspaceId,
          project_id: fixture.projectAId,
          model_id: modelRef.external_id,
        }),
      ),
    }),
    workspace_id: fixture.workspaceId,
    project_id: fixture.projectAId,
    purpose: "strategic_advantage_transfer",
    provider_ref: providerRef,
    model_ref: modelRef,
    maximum_input_units: input.budget.model.max_input_bytes,
    maximum_output_units: input.budget.model.max_output_tokens,
    timeout_ms: input.budget.model.timeout_ms,
    maximum_permitted_cost: options.maximum_permitted_cost ?? 98_304,
    evaluated_at: options.evaluated_at ?? "2026-07-15T00:00:00.000Z",
  });
}

function gatewayDependencies(
  adapter: ReturnType<typeof createOpenAIResponsesAdapterV01>,
): ObserveModelGatewayDependenciesV01 {
  return {
    adapter,
    deterministic_execute(input) {
      return buildMockProposals(input.message, input.current_state);
    },
  };
}

async function captureGatewayFailure(
  invocation: unknown,
  dependencies: ObserveModelGatewayDependenciesV01,
) {
  try {
    await invokeObserveModelGatewayV01(invocation, dependencies);
  } catch (error) {
    assert.equal(isModelGatewayInvocationErrorV01(error), true);
    if (isModelGatewayInvocationErrorV01(error)) return error;
  }
  throw new Error("expected model gateway failure");
}

async function assertScopeRefusal(
  invocation: unknown,
  adapter: ReturnType<typeof createOpenAIResponsesAdapterV01>,
  metrics: { live_transport_calls: number },
) {
  const calls = metrics.live_transport_calls;
  const failure = await captureGatewayFailure(invocation, gatewayDependencies(adapter));
  assert.equal(failure.code, "model_gateway_scope_refused");
  assert.equal(failure.receipt, null);
  assert.equal(metrics.live_transport_calls, calls);
  assert.equal(JSON.stringify(failure).includes(HOSTILE_SENTINEL), false);
}

function providerSuccess() {
  return {
    ok: true,
    status: 200,
    async json() {
      return {
        status: "completed",
        output: [
          {
            type: "message",
            content: [
              {
                type: "output_text",
                text: JSON.stringify({
                  proposals: [
                    {
                      state_key: "product.name",
                      before_value: null,
                      after_value: "Augnes",
                      operation: "set",
                      temporal_scope: "current_project",
                      valid_from: null,
                      valid_until: null,
                      stability: "active",
                      change_type: "new_state",
                      reason: "Synthetic provider response for Gateway tests.",
                    },
                  ],
                }),
              },
            ],
          },
        ],
        usage: {
          input_tokens: 80,
          output_tokens: 24,
          total_tokens: 104,
        },
      };
    },
  };
}

function rejectWhenAborted(signal: AbortSignal): ReturnType<OpenAIResponsesTransportV01> {
  return new Promise((_, reject) => {
    if (signal.aborted) {
      reject(new Error(HOSTILE_SENTINEL));
      return;
    }
    signal.addEventListener(
      "abort",
      () => reject(new Error(HOSTILE_SENTINEL)),
      { once: true },
    );
  });
}

function deferred<T>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

async function waitForTestStage(stage: Promise<void>, label: string) {
  let timeout: ReturnType<typeof setTimeout> | null = null;
  try {
    await Promise.race([
      stage,
      new Promise<never>((_, reject) => {
        timeout = setTimeout(
          () => reject(new Error(`${label} did not reach the intended stage.`)),
          TEST_STAGE_OBSERVATION_TIMEOUT_MS,
        );
      }),
    ]);
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}

function unreachableSession(
  onInvoke: () => void,
): ModelAdapterSessionV01 {
  return {
    implementation_id: "test.unreachable_session",
    implementation_version: "test_unreachable_session.v0.1",
    purpose: OBSERVE_MODEL_GATEWAY_PURPOSE_V01,
    provider_ref: testProviderRef(),
    model_ref: testModelRef(),
    async invoke() {
      onInvoke();
      throw new Error("unreachable adapter session invoked");
    },
  };
}

function testProviderRef() {
  return {
    ref_version: "external_ref.v0.1" as const,
    ref_type: "model_provider",
    external_id: "test-provider",
    provider: "test-provider",
    trust_class: "direct_local_observation" as const,
  };
}

function testModelRef() {
  return {
    ref_version: "external_ref.v0.1" as const,
    ref_type: "provider_model",
    external_id: "test-model",
    provider: "test-provider",
    trust_class: "direct_local_observation" as const,
  };
}

function stateEntry(scope: string, value: unknown): StateEntry {
  return {
    id: "state:test",
    scope,
    state_key: "project.test_value",
    value: value as StateEntry["value"],
    temporal_scope: "current_project",
    valid_from: null,
    valid_until: null,
    stability: "active",
    change_type: "new_state",
    source_agent_id: null,
    source_session_id: null,
    source_transition_id: null,
    created_at: "2026-07-15T00:00:00.000Z",
    updated_at: "2026-07-15T00:00:00.000Z",
  };
}

function rowCounts(db: Database.Database) {
  const count = (table: string) =>
    (db.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get() as { count: number }).count;
  return {
    messages: count("messages"),
    proposals: count("state_delta_proposals"),
  };
}

function assertPersistedObserveMessageIsMarker(messageId: unknown) {
  assert.equal(typeof messageId, "string");
  const database = openDatabase();
  try {
    const row = database
      .prepare("SELECT id, session_id, agent_id, role, content, created_at FROM messages WHERE id = ?")
      .get(messageId) as
      | {
          id: string;
          session_id: string;
          agent_id: string | null;
          role: string;
          content: string;
          created_at: string;
        }
      | undefined;
    assert(row, "successful Observe must retain its bounded message metadata");
    assert.equal(row.id, messageId);
    assert.equal(row.role, "user");
    assert.equal(row.agent_id, null);
    assert.equal(row.content, RECOVERY_PRIVATE_MATERIAL_MARKER);
    assert.equal(typeof row.session_id, "string");
    assert.equal(typeof row.created_at, "string");
  } finally {
    database.close();
  }
}

function assertNoPrivateMaterial(value: unknown) {
  const serialized = JSON.stringify(value);
  assert.equal(serialized.includes(HOSTILE_SENTINEL), false);
  assert.equal(serialized.includes(CREDENTIAL_SENTINEL), false);
  assert.equal(serialized.includes(projectARoot), false);
  assert.equal(serialized.includes(projectBRoot), false);
}
