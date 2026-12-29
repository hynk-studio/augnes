import { createHash } from "node:crypto";
import type { ZodType } from "zod";
import {
  ActionRecordResultSchema,
  AutonomyContractPreviewResultSchema,
  AutonomyRunnerPreflightPreviewResultSchema,
  ConstellationPreviewResultSchema,
  ControlPacketSchema,
  CodexRepositoryContinuityResultSchema,
  RepositoryExecutionResultSchema,
  RepositoryExecutionRefusalSchema,
  isManagedExecutionAction,
  EvidencePackResultSchema,
  GuideBriefResultSchema,
  MailboxSummaryResultSchema,
  ObserveResultSchema,
  PendingProposalsResultSchema,
  PlanResultSchema,
  PublicationSummaryResultSchema,
  SessionTraceIdSchema,
  SessionTraceResultSchema,
  StateBriefSchema,
  StateRuntimeLimitSchema,
  StateRuntimeScopeSchema,
  VerificationEvidenceRecordsResultSchema,
  WorkBriefSchema,
  WorkEventResultSchema,
  WorkListResultSchema,
  WorkScopeSchema,
  WorkReadIdSchema,
  matchesWorkBrief,
  matchesWorkList,
  type ActionRecordResult,
  type AutonomyContractPreviewResult,
  type AutonomyRunnerPreflightPreviewResult,
  type ConstellationPreviewResult,
  type ControlPacket,
  type CodexRepositoryContinuityResult,
  type RepositoryExecutionResult,
  type EvidencePackResult,
  type GuideBriefResult,
  type MailboxSummaryResult,
  type ObserveResult,
  type PlanResult,
  type PublicationSummaryResult,
  type SessionTraceResult,
  type StateBrief,
  type StateRuntimeActionResultInput,
  type StateRuntimeAutonomyContractPreviewInput,
  type StateRuntimeAutonomyRunnerPreflightInput,
  type StateRuntimeBridgeAdapter,
  type StateRuntimeEvidencePackInput,
  type StateRuntimeLimit,
  type StateRuntimePlanInput,
  type StateRuntimeObserveInput,
  type StateRuntimeProposal,
  type StateRuntimeScope,
  type StateRuntimeSessionTraceInput,
  type StateRuntimeVerificationEvidenceRecordsInput,
  type StateRuntimeWorkEventInput,
  type VerificationEvidenceRecordsResult,
  type WorkBrief,
  type WorkEventResult,
  type WorkItem,
} from "../lib/state-runtime-types.js";

const DEFAULT_API_BASE_URL = "http://localhost:3000";
const CONSTELLATION_PREVIEW_LOCAL_READ_HEADER = "x-augnes-local-readonly";
const CONSTELLATION_PREVIEW_LOCAL_READ_MARKER = "constellation-preview-v0.1";
const GUIDE_BRIEF_LOCAL_READ_HEADER = "x-augnes-local-readonly";
const GUIDE_BRIEF_LOCAL_READ_MARKER = "guide-brief-v0.2";
const AUTONOMY_CONTRACT_LOCAL_READ_HEADER = "x-augnes-local-readonly";
const AUTONOMY_CONTRACT_LOCAL_READ_MARKER = "autonomy-contract-v0.1";
const AUTONOMY_RUNNER_PREFLIGHT_LOCAL_READ_HEADER = "x-augnes-local-readonly";
const AUTONOMY_RUNNER_PREFLIGHT_LOCAL_READ_MARKER = "autonomy-runner-preflight-v0.1";
const CODEX_REPOSITORY_CONTINUITY_LOCAL_READ_MARKER = "codex-repository-continuity-v0.1";
const REPOSITORY_EXECUTION_MARKER = "repository-execution-attachment-v0.1";

const endpointContract = {
  stateBrief: { method: "GET", path: "/api/state/brief" },
  constellationPreview: { method: "GET", path: "/api/augnes/read/constellation-preview" },
  guideBrief: { method: "GET", path: "/api/augnes/read/guide-brief" },
  autonomyContractPreview: { method: "GET", path: "/api/augnes/read/autonomy-contract" },
  autonomyRunnerPreflight: { method: "GET", path: "/api/augnes/read/autonomy-runner-preflight" },
  evidencePack: { method: "GET", path: "/api/evidence-pack" },
  sessionTrace: { method: "GET", path: "/api/sessions/trace" },
  sessionTraceById: { method: "GET", path: "/api/sessions" },
  verificationEvidenceRecords: { method: "GET", path: "/api/evidence/records" },
  observe: { method: "POST", path: "/api/observe" },
  plan: { method: "POST", path: "/api/plan" },
  recordActionResult: { method: "POST", path: "/api/actions/record" },
  pendingProposals: { method: "GET", path: "/api/proposals" },
  workItems: { method: "GET", path: "/api/work" },
  workBrief: { method: "GET", path: "/api/work" },
  recordWorkEvent: { method: "POST", path: "/api/work" },
  mailboxSummary: { method: "GET", path: "/api/mailbox/summary" },
  publicationSummary: { method: "GET", path: "/api/publications/summary" },
  controlPacket: { method: "GET", path: "/api/control/brief" },
  repositoryContinuity: { method: "POST", path: "/api/augnes/read/codex-repository-continuity" },
  repositoryExecution: { method: "POST", path: "/api/augnes/repository-execution" },
} as const;

export class AugnesStateRuntimeHttpError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AugnesStateRuntimeHttpError";
  }
}

export class RepositoryExecutionNotSentError extends AugnesStateRuntimeHttpError {}

const typedExecutionRefusals = {
  start: new Map([
    ["repository_managed_delegation_platform_unsupported", 422],
    ["repository_managed_delegation_windows_architecture_unsupported", 422],
    ["repository_managed_delegation_windows_version_unsupported", 422],
    ["repository_managed_delegation_windows_source_runtime_required", 422],
    ["repository_delegation_attachment_not_prepared", 409],
    ["repository_delegation_workspace_scope_mismatch", 409],
  ]),
  resume_run: new Map([
    ["repository_managed_resume_workspace_scope_mismatch", 409],
    ["repository_managed_resume_input_invalid", 422],
  ]),
  cancel_run: new Map([
    ["repository_delegation_workspace_scope_mismatch", 409],
    ["repository_delegation_cancel_binding_mismatch", 409],
  ]),
};

const expiryTextByAction = {
  start: new Map([
    ["repository_execution_decision_expired", "The Start approval expired. This request did not create a run."],
    ["repository_delegation_attachment_expired", "The repository attachment expired. This request did not create a run."],
  ]),
  resume_run: new Map([
    ["repository_execution_decision_expired", "The Resume approval expired. This request did not resume the run."],
  ]),
  cancel_run: new Map<string, string>(),
};

function parseExecutionRefusal(
  action: unknown, response: Response, requestText: string, value: unknown,
): RepositoryExecutionResult {
  const parsed = RepositoryExecutionRefusalSchema.safeParse(value);
  if (isManagedExecutionAction(action) && parsed.success) {
    const { error, authority } = parsed.data;
    const expiryText = expiryTextByAction[action].get(error.code);
    const expectedStatus = expiryText ? 409 : typedExecutionRefusals[action].get(error.code);
    const expectedBinding = expiryText
      ? createHash("sha256").update(error.code).update("\n").update(requestText).digest("hex")
      : null;
    if (
      error.status === response.status && expectedStatus === response.status &&
      response.headers.get("x-augnes-start-request-binding") === (action === "start" ? expectedBinding : null) &&
      response.headers.get("x-augnes-resume-run-request-binding") === (action === "resume_run" ? expectedBinding : null)
    ) {
      return {
        refusal_version: "repository_execution_proxy_refusal.v0.1",
        status: "blocked",
        action,
        reason: error.code,
        ordinary_text: expiryText ?? "Augnes refused this repository execution request before any execution effect.",
        authority,
      };
    }
  }
  throw new AugnesStateRuntimeHttpError("Augnes repository execution refusal could not be verified.");
}

interface StateRuntimeHttpAdapterConfig {
  apiBaseUrl?: string;
  runtimeInstanceId?: string;
  runtimeGenerationId?: string;
  runtimeRepositoryFingerprint?: string;
  companionProxyToken?: string;
}

function trimTrailingSlash(value: string): string {
  return value.replace(/\/+$/, "");
}

function resolveApiBaseUrl(configuredBaseUrl?: string): string {
  const rawBaseUrl = configuredBaseUrl ?? process.env.AUGNES_API_BASE_URL ?? DEFAULT_API_BASE_URL;
  const baseUrl = rawBaseUrl.trim() || DEFAULT_API_BASE_URL;

  return trimTrailingSlash(baseUrl);
}

function buildUrl(baseUrl: string, path: string, query?: Record<string, string | undefined>): URL {
  let url: URL;
  try {
    url = new URL(path, `${baseUrl}/`);
  } catch {
    throw new AugnesStateRuntimeHttpError("Invalid Augnes state runtime API base URL.");
  }

  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined) {
        url.searchParams.set(key, value);
      }
    }
  }

  return url;
}

function parseScope(scope: StateRuntimeScope): StateRuntimeScope {
  const parsed = StateRuntimeScopeSchema.safeParse(scope);
  if (!parsed.success) {
    throw new AugnesStateRuntimeHttpError("Augnes state runtime scope is required.");
  }

  return parsed.data;
}

function parseWorkScope(scope: StateRuntimeScope): string {
  const parsed = WorkScopeSchema.safeParse(scope);
  if (!parsed.success) {
    throw new AugnesStateRuntimeHttpError("Augnes work scope is required.");
  }
  return parsed.data;
}

function parseLimit(limit: StateRuntimeLimit | undefined): string | undefined {
  if (limit === undefined) return undefined;

  const parsed = StateRuntimeLimitSchema.safeParse(limit);
  if (!parsed.success) {
    throw new AugnesStateRuntimeHttpError("Augnes state runtime limit must be an integer between 1 and 50.");
  }

  return String(parsed.data);
}

async function readJson(response: Response, label: string): Promise<unknown> {
  const text = await response.text();
  if (!text) return null;

  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new AugnesStateRuntimeHttpError(`Augnes state runtime returned invalid JSON for ${label}.`);
  }
}

function parseResponse<T>(schema: ZodType<T>, data: unknown, label: string): T {
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    throw new AugnesStateRuntimeHttpError(`Augnes state runtime returned an invalid ${label} payload.`);
  }

  return parsed.data;
}

function normalizePendingProposals(data: unknown): StateRuntimeProposal[] {
  const parsed = PendingProposalsResultSchema.safeParse(data);
  if (!parsed.success) {
    throw new AugnesStateRuntimeHttpError("Augnes state runtime returned an invalid pending proposals payload.");
  }

  return Array.isArray(parsed.data) ? parsed.data : parsed.data.proposals;
}

export class StateRuntimeHttpAdapter implements StateRuntimeBridgeAdapter {
  private readonly apiBaseUrl: string;
  private readonly runtimeIdentity: {
    instance: string | undefined;
    generation: string | undefined;
    repository: string | undefined;
  };
  private readonly companionProxyToken: string | undefined;

  constructor(config: StateRuntimeHttpAdapterConfig = {}) {
    this.apiBaseUrl = resolveApiBaseUrl(config.apiBaseUrl);
    this.runtimeIdentity = {
      instance: config.runtimeInstanceId ?? process.env.AUGNES_RUNTIME_INSTANCE_ID,
      generation: config.runtimeGenerationId ?? process.env.AUGNES_RUNTIME_GENERATION_ID,
      repository: config.runtimeRepositoryFingerprint ?? process.env.AUGNES_RUNTIME_REPOSITORY_FINGERPRINT,
    };
    this.companionProxyToken = config.companionProxyToken ?? process.env.AUGNES_COMPANION_PROXY_TOKEN;
  }

  async getRepositoryContinuity(input: { repositoryRoot: string }): Promise<CodexRepositoryContinuityResult> {
    if (!input.repositoryRoot || !this.companionProxyToken || !this.runtimeIdentity.instance || !this.runtimeIdentity.generation || !this.runtimeIdentity.repository) {
      throw new AugnesStateRuntimeHttpError("Live supervised Augnes Companion identity is unavailable.");
    }
    const url = buildUrl(this.apiBaseUrl, endpointContract.repositoryContinuity.path, {
      scope: "repository:local",
    });
    let response: Response;
    try {
      response = await fetch(url, {
        method: endpointContract.repositoryContinuity.method,
        cache: "no-store",
        headers: {
          "content-type": "application/json",
          "x-augnes-local-readonly": CODEX_REPOSITORY_CONTINUITY_LOCAL_READ_MARKER,
          "x-augnes-resume-request-binding": "v0.1",
          "x-augnes-companion-proxy": this.companionProxyToken,
        },
        body: JSON.stringify({ repository_root: input.repositoryRoot }),
      });
    } catch {
      throw new AugnesStateRuntimeHttpError("Live supervised Augnes Companion is unavailable.");
    }
    if (!response.ok) {
      throw new AugnesStateRuntimeHttpError(`Augnes repository continuity request failed with status ${response.status}.`);
    }
    if (
      response.headers.get("x-augnes-local-readonly") !== CODEX_REPOSITORY_CONTINUITY_LOCAL_READ_MARKER ||
      response.headers.get("x-augnes-runtime-instance") !== this.runtimeIdentity.instance ||
      response.headers.get("x-augnes-runtime-generation") !== this.runtimeIdentity.generation ||
      response.headers.get("x-augnes-runtime-repository") !== this.runtimeIdentity.repository
    ) {
      throw new AugnesStateRuntimeHttpError("Augnes repository continuity runtime identity did not match the supervised Companion.");
    }
    return parseResponse(
      CodexRepositoryContinuityResultSchema,
      await readJson(response, "repository continuity"),
      "repository continuity",
    );
  }

  async callRepositoryExecution(input: Record<string, unknown>): Promise<RepositoryExecutionResult> {
    if (!this.companionProxyToken || !this.runtimeIdentity.instance || !this.runtimeIdentity.generation || !this.runtimeIdentity.repository) {
      throw new RepositoryExecutionNotSentError("Live supervised Augnes Companion identity is unavailable.");
    }
    const managed = isManagedExecutionAction(input.action);
    let url: URL;
    try {
      url = buildUrl(this.apiBaseUrl, endpointContract.repositoryExecution.path);
    } catch {
      throw new RepositoryExecutionNotSentError("Invalid Augnes state runtime API base URL.");
    }
    let requestText: string;
    let response: Response;
    try {
      requestText = JSON.stringify(input);
      response = await fetch(url, {
        method: endpointContract.repositoryExecution.method,
        cache: "no-store",
        ...(managed ? { redirect: "error" as const, signal: AbortSignal.timeout(10_000) } : {}),
        headers: {
          "content-type": "application/json",
          "x-augnes-repository-execution": REPOSITORY_EXECUTION_MARKER,
          "x-augnes-companion-proxy": this.companionProxyToken,
        },
        body: requestText,
      });
    } catch {
      throw new AugnesStateRuntimeHttpError("Live supervised Augnes Companion is unavailable.");
    }
    if (!managed && !response.ok) {
      throw new AugnesStateRuntimeHttpError(`Augnes repository execution request failed with status ${response.status}.`);
    }
    if (
      response.headers.get("x-augnes-repository-execution") !== REPOSITORY_EXECUTION_MARKER ||
      response.headers.get("x-augnes-runtime-instance") !== this.runtimeIdentity.instance ||
      response.headers.get("x-augnes-runtime-generation") !== this.runtimeIdentity.generation ||
      response.headers.get("x-augnes-runtime-repository") !== this.runtimeIdentity.repository
    ) {
      throw new AugnesStateRuntimeHttpError("Augnes repository execution runtime identity did not match the supervised Companion.");
    }
    const value = await readJson(response, "repository execution");
    if (!response.ok) return parseExecutionRefusal(input.action, response, requestText, value);
    const result = parseResponse(RepositoryExecutionResultSchema, value, "repository execution");
    if (managed && (
      !("run_id" in result && "projection" in result) ||
      result.attachment_id !== input.attachment_id ||
      (result.projection !== null && result.projection.run_ref !== result.run_id) ||
      (input.action === "start" && (
        !("start_version" in result) || !result.run_id ||
        result.attachment_binding_fingerprint !== input.expected_attachment_binding_fingerprint ||
        result.execution_envelope_fingerprint !== input.expected_execution_envelope_fingerprint
      )) ||
      (input.action === "resume_run" && (
        !("resume_version" in result) || result.run_id !== input.run_id ||
        result.controller_generation !== input.expected_controller_generation ||
        (result.projection === null && (result.status !== "blocked" || Object.values(result.authority).some(Boolean)))
      )) ||
      (input.action === "cancel_run" && (!("semantic_authority_granted" in result) || result.run_id !== input.run_id))
    )) throw new AugnesStateRuntimeHttpError("Augnes repository execution result did not match the request.");
    return result;
  }

  async getStateBrief(scope: StateRuntimeScope): Promise<StateBrief> {
    return this.requestJson(
      endpointContract.stateBrief.method,
      endpointContract.stateBrief.path,
      StateBriefSchema,
      "state brief",
      {
        query: { scope: parseScope(scope) },
      }
    );
  }

  async getConstellationPreview(scope: StateRuntimeScope): Promise<ConstellationPreviewResult> {
    return this.requestJson(
      endpointContract.constellationPreview.method,
      endpointContract.constellationPreview.path,
      ConstellationPreviewResultSchema,
      "constellation preview",
      {
        query: { scope: parseScope(scope) },
        headers: {
          [CONSTELLATION_PREVIEW_LOCAL_READ_HEADER]: CONSTELLATION_PREVIEW_LOCAL_READ_MARKER,
        },
      }
    );
  }

  async getGuideBrief(input: { scope: StateRuntimeScope; projectId?: string }): Promise<GuideBriefResult> {
    return this.requestJson(
      endpointContract.guideBrief.method,
      endpointContract.guideBrief.path,
      GuideBriefResultSchema,
      "guide brief",
      {
        query: {
          scope: parseScope(input.scope),
          ...(input.projectId ? { project_id: input.projectId } : {}),
        },
        headers: {
          [GUIDE_BRIEF_LOCAL_READ_HEADER]: GUIDE_BRIEF_LOCAL_READ_MARKER,
        },
      }
    );
  }

  async getAutonomyContractPreview(input: StateRuntimeAutonomyContractPreviewInput): Promise<AutonomyContractPreviewResult> {
    return this.requestJson(
      endpointContract.autonomyContractPreview.method,
      endpointContract.autonomyContractPreview.path,
      AutonomyContractPreviewResultSchema,
      "autonomy contract preview",
      {
        query: { scope: parseScope(input.scope) },
        headers: {
          [AUTONOMY_CONTRACT_LOCAL_READ_HEADER]: AUTONOMY_CONTRACT_LOCAL_READ_MARKER,
        },
      }
    );
  }

  async getAutonomyRunnerPreflight(input: StateRuntimeAutonomyRunnerPreflightInput): Promise<AutonomyRunnerPreflightPreviewResult> {
    return this.requestJson(
      endpointContract.autonomyRunnerPreflight.method,
      endpointContract.autonomyRunnerPreflight.path,
      AutonomyRunnerPreflightPreviewResultSchema,
      "autonomy runner preflight preview",
      {
        query: { scope: parseScope(input.scope) },
        headers: {
          [AUTONOMY_RUNNER_PREFLIGHT_LOCAL_READ_HEADER]: AUTONOMY_RUNNER_PREFLIGHT_LOCAL_READ_MARKER,
        },
      }
    );
  }

  async getEvidencePack(input: StateRuntimeEvidencePackInput): Promise<EvidencePackResult> {
    return this.requestJson(
      endpointContract.evidencePack.method,
      endpointContract.evidencePack.path,
      EvidencePackResultSchema,
      "evidence pack",
      {
        query: {
          scope: parseScope(input.scope),
          work_id: input.workId,
          publication_id: input.publicationId,
          delivery_id: input.deliveryId,
          target_ref: input.targetRef,
        },
      }
    );
  }

  async getSessionTrace(input: StateRuntimeSessionTraceInput): Promise<SessionTraceResult> {
    const scope = parseWorkScope(input.scope);
    const limit = parseLimit(input.limit);
    const sessionId = SessionTraceIdSchema.optional().safeParse(input.sessionId);
    if (!sessionId.success) {
      throw new AugnesStateRuntimeHttpError("Invalid Augnes session_id.");
    }

    if (sessionId.data !== undefined) {
      return this.requestJson(
        endpointContract.sessionTraceById.method,
        `${endpointContract.sessionTraceById.path}/${encodeURIComponent(sessionId.data)}/trace`,
        SessionTraceResultSchema,
        "session trace",
        {
          query: { scope, limit },
        }
      );
    }

    return this.requestJson(
      endpointContract.sessionTrace.method,
      endpointContract.sessionTrace.path,
      SessionTraceResultSchema,
      "session trace",
      {
        query: { scope, limit },
      }
    );
  }

  async getVerificationEvidenceRecords(
    input: StateRuntimeVerificationEvidenceRecordsInput
  ): Promise<VerificationEvidenceRecordsResult> {
    return this.requestJson(
      endpointContract.verificationEvidenceRecords.method,
      endpointContract.verificationEvidenceRecords.path,
      VerificationEvidenceRecordsResultSchema,
      "verification evidence records",
      {
        query: {
          scope: parseScope(input.scope),
          work_id: input.workId,
          publication_id: input.publicationId,
          delivery_id: input.deliveryId,
          target_surface: input.targetSurface,
          target_ref: input.targetRef,
          evidence_kind: input.evidenceKind,
          status: input.status,
          limit: parseLimit(input.limit),
        },
      }
    );
  }

  async observe(input: StateRuntimeObserveInput): Promise<ObserveResult> {
    return this.requestJson(endpointContract.observe.method, endpointContract.observe.path, ObserveResultSchema, "observe", {
      body: {
        workspace_id: input.workspaceId,
        project_id: input.projectId,
        expected_active_project_id: input.expectedActiveProjectId,
        expected_active_selection_revision: input.expectedActiveSelectionRevision,
        message: input.message,
        ...(input.projectRoot
          ? {
              project_root: {
                path_flavor: input.projectRoot.pathFlavor,
                normalized_path: input.projectRoot.normalizedPath,
              },
            }
          : {}),
        ...(input.executionMode
          ? { execution_mode: input.executionMode }
          : {}),
      },
    });
  }

  async plan(input: StateRuntimePlanInput): Promise<PlanResult> {
    return this.requestJson(endpointContract.plan.method, endpointContract.plan.path, PlanResultSchema, "plan", {
      body: {
        workspace_id: input.workspaceId,
        project_id: input.projectId,
        expected_active_project_id: input.expectedActiveProjectId,
        expected_active_selection_revision: input.expectedActiveSelectionRevision,
        message: input.message,
        ...(input.projectRoot
          ? {
              project_root: {
                path_flavor: input.projectRoot.pathFlavor,
                normalized_path: input.projectRoot.normalizedPath,
              },
            }
          : {}),
        ...(input.executionMode
          ? { execution_mode: input.executionMode }
          : {}),
      },
    });
  }

  async recordActionResult(input: StateRuntimeActionResultInput): Promise<ActionRecordResult> {
    const body: Record<string, unknown> = {
      scope: parseScope(input.scope),
      source_agent_id: input.sourceAgentId,
      action_name: input.actionName,
      result_summary: input.resultSummary,
      files_changed: input.filesChanged ?? [],
    };

    if (input.resultStatus) {
      body.result_status = input.resultStatus;
    }

    if (input.resultKind) {
      body.result_kind = input.resultKind;
    }

    return this.requestJson(
      endpointContract.recordActionResult.method,
      endpointContract.recordActionResult.path,
      ActionRecordResultSchema,
      "action record",
      { body }
    );
  }

  async listPendingProposals(scope: StateRuntimeScope): Promise<StateRuntimeProposal[]> {
    const url = buildUrl(this.apiBaseUrl, endpointContract.pendingProposals.path, {
      scope: parseScope(scope),
      status: "pending",
    });

    let response: Response;
    try {
      response = await fetch(url, { method: endpointContract.pendingProposals.method });
    } catch {
      throw new AugnesStateRuntimeHttpError(
        "Augnes state runtime pending proposals endpoint is unavailable. Check AUGNES_API_BASE_URL and server status."
      );
    }

    if (!response.ok) {
      throw new AugnesStateRuntimeHttpError(`Augnes state runtime pending proposals request failed with status ${response.status}.`);
    }

    return normalizePendingProposals(await readJson(response, "pending proposals"));
  }

  async listWorkItems(scope: StateRuntimeScope): Promise<WorkItem[]> {
    const normalizedScope = parseWorkScope(scope);
    const result = await this.requestJson(
      endpointContract.workItems.method,
      endpointContract.workItems.path,
      WorkListResultSchema.refine((list) =>
        list.scope === normalizedScope && matchesWorkList(list.work_items, normalizedScope)
      ),
      "work list",
      { query: { scope: normalizedScope } }
    );

    // The route deliberately labels startup fallback data. The array-only
    // adapter contract must not discard that label and claim a verified empty scope.
    if (result.empty_runtime === true) {
      throw new AugnesStateRuntimeHttpError(
        "Augnes state runtime work list is unavailable: missing_optional_runtime_table. No empty-work conclusion is available."
      );
    }

    return result.work_items;
  }

  async getWorkBrief(scope: StateRuntimeScope, workId: string): Promise<WorkBrief> {
    const normalizedScope = parseWorkScope(scope);
    const normalizedWorkId = WorkReadIdSchema.safeParse(workId);
    if (!normalizedWorkId.success) {
      throw new AugnesStateRuntimeHttpError("Augnes work_id is required.");
    }

    return this.requestJson(
      endpointContract.workBrief.method,
      `${endpointContract.workBrief.path}/${encodeURIComponent(normalizedWorkId.data)}/brief`,
      WorkBriefSchema.refine((brief) => matchesWorkBrief(brief, normalizedScope, normalizedWorkId.data)),
      "work brief",
      { query: { scope: normalizedScope } }
    );
  }

  async recordWorkEvent(input: StateRuntimeWorkEventInput): Promise<WorkEventResult> {
    const normalizedWorkId = input.workId.trim().toUpperCase();
    if (!normalizedWorkId) {
      throw new AugnesStateRuntimeHttpError("Augnes work_id is required.");
    }

    const body: Record<string, unknown> = {
      scope: parseWorkScope(input.scope),
      summary: input.summary,
    };

    if (input.actor) body.actor = input.actor;
    if (input.eventType) body.event_type = input.eventType;
    if (input.resultStatus) body.result_status = input.resultStatus;
    if (input.resultKind) body.result_kind = input.resultKind;
    if (input.relatedActionId) body.related_action_id = input.relatedActionId;
    if (input.relatedPr) body.related_pr = input.relatedPr;
    if (input.relatedStateKeys) body.related_state_keys = input.relatedStateKeys;

    return this.requestJson(
      endpointContract.recordWorkEvent.method,
      `${endpointContract.recordWorkEvent.path}/${encodeURIComponent(normalizedWorkId)}/events`,
      WorkEventResultSchema,
      "work event",
      { body }
    );
  }

  async getMailboxSummary(scope: StateRuntimeScope): Promise<MailboxSummaryResult> {
    return this.requestJson(
      endpointContract.mailboxSummary.method,
      endpointContract.mailboxSummary.path,
      MailboxSummaryResultSchema,
      "mailbox summary",
      {
        query: { scope: parseScope(scope) },
      }
    );
  }

  async getPublicationSummary(scope: StateRuntimeScope): Promise<PublicationSummaryResult> {
    return this.requestJson(
      endpointContract.publicationSummary.method,
      endpointContract.publicationSummary.path,
      PublicationSummaryResultSchema,
      "publication summary",
      {
        query: { scope: parseScope(scope) },
      }
    );
  }

  async getControlPacket(scope: StateRuntimeScope): Promise<ControlPacket> {
    return this.requestJson(
      endpointContract.controlPacket.method,
      endpointContract.controlPacket.path,
      ControlPacketSchema,
      "control packet",
      {
        query: { scope: parseWorkScope(scope) },
      }
    );
  }

  private async requestJson<T>(
    method: "GET" | "POST",
    path: string,
    schema: ZodType<T>,
    label: string,
    options?: {
      body?: Record<string, unknown>;
      query?: Record<string, string | undefined>;
      headers?: Record<string, string>;
    }
  ): Promise<T> {
    const url = buildUrl(this.apiBaseUrl, path, options?.query);
    const headers = {
      ...(options?.body ? { "content-type": "application/json" } : {}),
      ...(options?.headers ?? {}),
    };

    let response: Response;
    try {
      response = await fetch(url, {
        method,
        headers: Object.keys(headers).length ? headers : undefined,
        body: options?.body ? JSON.stringify(options.body) : undefined,
      });
    } catch {
      throw new AugnesStateRuntimeHttpError(
        `Augnes state runtime ${label} endpoint is unavailable. Check AUGNES_API_BASE_URL and server status.`
      );
    }

    if (!response.ok) {
      throw new AugnesStateRuntimeHttpError(`Augnes state runtime ${label} request failed with status ${response.status}.`);
    }

    return parseResponse(schema, await readJson(response, label), label);
  }
}
