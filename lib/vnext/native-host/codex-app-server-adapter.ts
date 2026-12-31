import {
  spawn,
  spawnSync,
  type ChildProcessWithoutNullStreams,
} from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import {
  assertCodexScopedRuntimeArtifactV01, assertCodexScopedTaskCurrentV01, assertCodexScopedSnapshotCurrentV01, consumeScopedCodexTaskV01, prepareScopedCodexLaunchV01,
  projectScopedCodexLaunchV01,
  readCodexScopedRequestBindingV01, readCodexScopedSnapshotV01, settleCodexScopedTaskV01,
  SCOPED_CODEX_CONTRACT_V01, SCOPED_CODEX_MODEL_V01, SCOPED_CODEX_EFFORT_V01,
  type CodexScopedTaskV01, type ScopedCodexLaunchV01,
} from "@/lib/vnext/native-host/codex-scoped-task";
import {
  chmodSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
} from "node:fs";
import path from "node:path";

import {
  CodexAppServerUserAgentErrorV01,
  observeCodexAppServerUserAgentV01,
  observeReviewedCandidateCodexAppServerUserAgentV01,
} from "@/lib/vnext/native-host/codex-app-server-user-agent";
import {
  consumeCodexCandidateCanaryV01, isCodexNativeCandidateCanaryV01,
  type CodexCandidateCanaryBindingV01, type prepareCodexFirstNativeReviewV01, codexRollingFingerprintV01,
} from "./codex-rolling-stable-candidate";
import { FRESH_PERSONAL_SCOPE, pinBrowserAccount } from "./codex-first-native-login";
import {
  CODEX_REMOTE_STATUS_V01, type CodexProbeNotificationReviewV01, reviewCodexProbeNotificationV01,
  assertCodexChatGptLoginRequirementsV01, assertCodexFirstNativePolicyV01, CODEX_0180_SERVER_ARGS_V01,
  codexCredentialFreeServerArgsV01, observeCandidateConfigPolicyV01, usesCodexDedicatedLoginProbeV01,
} from "./codex-ordinary-runtime-candidate";
import {
  CODEX_SCOPED_CODE_MODE_HOST_V01,
  CodexManagedRuntimeStoreErrorV01,
  codexStoreArtifactFingerprintV01,
  assertCodexManagedRuntimeSelectionUnchangedV01,
  ensurePinnedCodexManagedRuntimeV01,
  managedRootFromEnvironmentV01,
  supportsManagedRuntimeTargetV01,
  recordCodexManagedRuntimeLastKnownGoodV01,
  type CodexManagedRuntimeSelectionV01,
} from "@/lib/vnext/native-host/codex-managed-runtime-store";
import {
  CodexProductionRuntimeErrorV01,
  assertCodexProductionRuntimeIdentityUnchangedV01,
  resolveCodexProductionRuntimeV01,
  type CodexProductionRuntimeIdentityV01,
} from "@/lib/vnext/native-host/codex-production-runtime";
import {
  assertCurrentCodexQualifiedRuntimeSelectionV01,
  selectPinnedCodexQualifiedRuntimeV01,
  type CodexQualifiedRuntimeSelectionV01,
} from "@/lib/vnext/native-host/codex-qualified-runtime-registry";
import {
  CODEX_APP_SERVER_IMPLEMENTED_COMPATIBILITY_PROFILE_FINGERPRINT_V01,
  codexOrdinaryStartupPolicyV01,
  codexRuntimeSelectionHasImplementedCompatibilityV01,
} from "@/lib/vnext/native-host/codex-runtime-implementation-binding";

export { CODEX_APP_SERVER_IMPLEMENTED_COMPATIBILITY_PROFILE_FINGERPRINT_V01 } from "@/lib/vnext/native-host/codex-runtime-implementation-binding";
import {
  NativeHostContractErrorV01,
  NATIVE_HOST_RESULT_FIELD_CATEGORIES_V01,
  NativeHostReconciliationRequiredErrorV01,
  assertNativeHostPublicTextV01,
  assertNativeHostResultV01,
  withNativeHostResultFieldV01,
  type NativeHostResultFieldV01,
  observedNativeHostTransportCoverageV01,
} from "@/lib/vnext/native-host/native-host-contract";
import {
  listOwnedDescendantProcessIdsV01,
  stopOwnedProcessTreeV01,
} from "@/lib/vnext/native-host/owned-process-tree";
import {
  canonicalizeProtocolValueV01,
  createProtocolSha256V01,
} from "@/lib/vnext/protocol-primitives";
import {
  RepositoryRelativePathErrorV01,
  canonicalizeRepositoryRelativePathV01,
} from "@/lib/vnext/repository-relative-path";
import {
  CODEX_0_152_1_QUALIFICATION_SEMANTIC_PROFILE_V01,
  CODEX_ISOLATED_AUTH_SEMANTIC_PROFILE_V01,
  CodexIsolatedAuthProjectionErrorV01,
  assertSourceOwnedCodexIsolatedExecutionOwnerV01,
  codexIsolatedAuthConfigOverrideArgsV01,
  observeCodex01521CredentialFreeSemanticProfileV01,
  observeCodexIsolatedAuthCredentialFreeSemanticProfileV01,
  type CodexIsolatedAuthenticatedExecutionOwnerV01,
} from "@/lib/vnext/native-host/codex-isolated-auth-projection";
import {
  CodexCredentialBrokerErrorV01,
  consumeCodexIsolatedAuthenticatedChildBindingV01,
  type CodexIsolatedAuthenticatedChildBindingV01,
} from "@/lib/vnext/native-host/codex-credential-broker";
import {
  NATIVE_HOST_APPROVAL_VERSION_V01,
  NATIVE_HOST_RESULT_VERSION_V01,
  type NativeHostAccountBindingV01,
  type NativeHostAdapterV01,
  type NativeHostApprovalDecisionV01,
  type NativeHostApprovalRequestV01,
  type NativeHostArtifactV01,
  type NativeHostChangedFileV01,
  type NativeHostInvocationControlV01,
  type NativeHostResumeBindingV01,
  type NativeHostInvocationV01,
  type NativeHostLifecycleEventV01,
  type NativeHostObservedCheckV01,
  type NativeHostObservedCommandV01,
  type NativeHostRequestV01,
  type NativeHostResultV01,
  type NativeHostSkippedCheckV01,
  type NativeHostStopRequestV01,
} from "@/types/vnext/native-host-adapter";
import type { ExternalRefV01 } from "@/types/vnext/external-ref";
import {
  CODEX_0_152_1_ARCHITECTURE_V01,
  CODEX_0_152_1_EXACT_QUALIFICATION_VERSION_V01,
  CODEX_0_152_1_EXECUTABLE_FINGERPRINT_V01,
  CODEX_0_152_1_PLATFORM_V01,
  CODEX_0_152_1_QUALIFICATION_CONFIG_OVERRIDE_ARGS_V01,
  CODEX_0_152_1_RELEASE_ARCHIVE_FINGERPRINT_V01,
  CODEX_0_152_1_RELEASE_ASSET_NAME_V01,
  CODEX_0_152_1_SEMANTIC_PROFILE_VERSION_V01,
  CODEX_0_152_1_SUPPORTED_CLI_VERSION_V01,
  CODEX_0_152_1_UPSTREAM_SOURCE_COMMIT_V01,
  CODEX_0_152_1_UPSTREAM_TAG_V01,
  CODEX_ISOLATED_AUTH_CREDENTIAL_FREE_PREFLIGHT_VERSION_V01,
  CODEX_ISOLATED_AUTH_HISTORICAL_0_150_1_SEMANTIC_PROFILE_FINGERPRINT_V01,
  CODEX_ISOLATED_AUTH_HISTORICAL_0_150_1_SEMANTIC_PROFILE_VERSION_V01,
  CODEX_APP_SERVER_CLIENT_VERSION_V01,
  CODEX_ISOLATED_AUTH_PINNED_PRODUCTION_EXECUTABLE_FINGERPRINT_V01,
  CODEX_ISOLATED_AUTH_PRODUCTION_MODEL_CONFIGURATION_VERSION_V01,
  CODEX_ISOLATED_AUTH_SUPPORTED_CLI_VERSION_V01,
  CODEX_ISOLATED_AUTH_TEST_EXECUTION_AUTHORIZATION_VERSION_V01,
  type Codex01521ExactQualificationResultV01,
  type Codex01521ExactQualificationStateV01,
  type CodexIsolatedAuthCredentialFreePreflightV01,
  type CodexIsolatedAuthObservationV01,
  type CodexIsolatedAuthProjectionV01,
  type CodexIsolatedAuthTestExecutionAuthorizationV01,
} from "@/types/vnext/codex-isolated-auth-projection";

export const CODEX_APP_SERVER_ADAPTER_VERSION_V01 =
  CODEX_APP_SERVER_CLIENT_VERSION_V01;
export const CODEX_APP_SERVER_CAPABILITY_VERSION_V01 =
  "codex_app_server_stable_stdio.v0.1" as const;
export const CODEX_HOST_STRUCTURED_RESULT_VERSION_V01 =
  "codex_host_structured_result.v0.1" as const;
export const CODEX_APP_SERVER_REQUEST_SOURCE_BINDING_VERSION_V01 =
  "codex_app_server_request_source_binding.v0.1" as const;
export const CODEX_ISOLATED_AUTH_PREFLIGHT_SESSION_VERSION_V01 =
  "codex_isolated_authenticated_preflight_session.v0.1" as const;
const SOURCE_OWNED_TEST_EXECUTION_AUTHORIZATIONS_V01 = new WeakMap<
  object,
  {
    owner: CodexIsolatedAuthenticatedExecutionOwnerV01;
    consumed: boolean;
  }
>();
const CODEX_ISOLATED_AUTH_TEST_MODEL_CONFIGURATION_V01 = {
  configuration_version: "codex_isolated_auth_test_model_configuration.v0.1",
  model: "fake-isolated-model",
  reasoning_effort: "low",
} as const;

export interface CodexAppServerRequestSourceBindingV01 {
  binding_version: typeof CODEX_APP_SERVER_REQUEST_SOURCE_BINDING_VERSION_V01;
  request_id: string;
  native_host_request_fingerprint: string;
  task_context_packet_ref_fingerprint: string;
  task_context_packet_fingerprint: string;
  root_scope_fingerprint: string;
  operation_request_shape_fingerprint: string;
}

export function createCodexAppServerRequestSourceBindingV01(
  request: NativeHostRequestV01,
): CodexAppServerRequestSourceBindingV01 {
  return {
    binding_version: CODEX_APP_SERVER_REQUEST_SOURCE_BINDING_VERSION_V01,
    request_id: request.request_id,
    native_host_request_fingerprint: createProtocolSha256V01(
      canonicalizeProtocolValueV01(request),
    ),
    task_context_packet_ref_fingerprint: createProtocolSha256V01(
      canonicalizeProtocolValueV01(request.task_context_packet_ref),
    ),
    task_context_packet_fingerprint: request.packet.integrity.fingerprint,
    root_scope_fingerprint: createProtocolSha256V01(
      canonicalizeProtocolValueV01(request.root_scope),
    ),
    operation_request_shape_fingerprint: createProtocolSha256V01(
      canonicalizeProtocolValueV01({
        request_version: request.request_version,
        mode: request.mode,
        requested_capability: request.requested_capability,
        allowed_operation_categories: request.allowed_operation_categories,
        forbidden_operation_categories: request.forbidden_operation_categories,
        packet_capability_grant: request.packet_capability_grant,
        execution_grant_ref: request.execution_grant_ref,
        automation_context: request.automation_context,
        repository_delegation_context:
          request.repository_delegation_context ?? null,
        policy: request.policy,
        result_return: request.result_return,
      }),
    ),
  };
}

export function requestSourceBindingMetadataForLifecycleEventV01(input: {
  event_kind: NativeHostLifecycleEventV01["event_kind"];
  request: NativeHostRequestV01;
  existing_metadata: NativeHostLifecycleEventV01["bounded_metadata"];
}): NativeHostLifecycleEventV01["bounded_metadata"] {
  if (input.event_kind !== "turn_started") return input.existing_metadata;
  const binding = createCodexAppServerRequestSourceBindingV01(input.request);
  const sourceBindingMetadata = {
    request_source_binding_version: binding.binding_version,
    request_id: binding.request_id,
    native_host_request_fingerprint: binding.native_host_request_fingerprint,
    task_context_packet_ref_fingerprint:
      binding.task_context_packet_ref_fingerprint,
    task_context_packet_fingerprint: binding.task_context_packet_fingerprint,
    root_scope_fingerprint: binding.root_scope_fingerprint,
    operation_request_shape_fingerprint:
      binding.operation_request_shape_fingerprint,
  };
  for (const [key, value] of Object.entries(sourceBindingMetadata)) {
    if (
      Object.hasOwn(input.existing_metadata, key) &&
      input.existing_metadata[key] !== value
    ) {
      throw new NativeHostContractErrorV01(
        "codex_lifecycle_request_source_binding_conflict",
      );
    }
  }
  return {
    ...input.existing_metadata,
    ...sourceBindingMetadata,
  };
}

const CURRENT_PINNED_ORDINARY_RUNTIME_V01 =
  selectPinnedCodexQualifiedRuntimeV01({ lane: "ordinary_chatgpt_auth" });
function assertCodexAppServerCompatibilityImplementedV01(
  selection: CodexQualifiedRuntimeSelectionV01,
): void {
  if (!codexRuntimeSelectionHasImplementedCompatibilityV01(selection)) {
    throw new CodexProductionRuntimeErrorV01(
      "codex_production_runtime_protocol_drift",
    );
  }
}

/** Test-only implementation-binding probe; it cannot select or launch a runtime. */
export function assertCodexAppServerCompatibilityImplementedForTestV01(
  selection: CodexQualifiedRuntimeSelectionV01,
): void {
  if (process.env.AUGNES_CODEX_PRODUCTION_RUNTIME_TEST_MODE !== "1") {
    throw new CodexProductionRuntimeErrorV01(
      "codex_production_runtime_test_override_refused",
    );
  }
  assertCodexAppServerCompatibilityImplementedV01(selection);
}

assertCodexAppServerCompatibilityImplementedV01(
  CURRENT_PINNED_ORDINARY_RUNTIME_V01,
);
const CURRENT_CODEX_COMPATIBILITY_SEMANTICS_V01 =
  CURRENT_PINNED_ORDINARY_RUNTIME_V01.compatibility_profile.semantics;
const CURRENT_THREAD_TURN_COMPATIBILITY_V01 =
  CURRENT_CODEX_COMPATIBILITY_SEMANTICS_V01.thread_turn_contract as Readonly<{
    terminal_statuses: readonly string[];
    nonterminal_status: string;
  }>;
const BOUND_ACCOUNT_STARTUP_V01 = codexOrdinaryStartupPolicyV01(CURRENT_PINNED_ORDINARY_RUNTIME_V01.artifact) === "bound_account";
const CURRENT_REQUIRED_APP_SERVER_METHODS_V01 = Object.freeze({
  initialize: requiredCompatibilityMethodV01(
    "initialize",
    BOUND_ACCOUNT_STARTUP_V01 ? "exact_client_info_with_permission_and_route_visibility" : "exact_client_info_with_null_capabilities",
    BOUND_ACCOUNT_STARTUP_V01 ? "exact_user_agent_platform_home_and_disabled_remote_control" : "object_with_exact_runtime_bound_user_agent",
  ),
  account_read: requiredCompatibilityMethodV01(
    "account/read",
    "refresh_token_false",
    BOUND_ACCOUNT_STARTUP_V01 ? "chatgpt_owner_and_workspace_route" : "account_object_or_truthful_auth_required",
  ),
  thread_start: requiredCompatibilityMethodV01(
    "thread/start",
    "exact_root_approval_sandbox_and_lane_options",
    "bound_thread_session_root_and_provider_identity",
  ),
  thread_read: requiredCompatibilityMethodV01(
    "thread/read",
    "exact_thread_identity_with_turns",
    "one_bound_turn_and_no_conflicting_active_turn",
  ),
  thread_resume: requiredCompatibilityMethodV01(
    "thread/resume",
    "exact_thread_root_approval_and_sandbox",
    "same_thread_session_root_and_bound_turn",
  ),
  turn_start: requiredCompatibilityMethodV01(
    "turn/start",
    "bound_thread_request_root_sandbox_and_exact_output_schema",
    "one_bound_turn_identity",
  ),
});
const MAX_JSONL_LINE_BYTES =
  CURRENT_CODEX_COMPATIBILITY_SEMANTICS_V01.lifecycle_cleanup_contract
    .max_jsonl_line_bytes;
const MAX_JSONL_BUFFER_BYTES =
  CURRENT_CODEX_COMPATIBILITY_SEMANTICS_V01.lifecycle_cleanup_contract
    .max_jsonl_buffer_bytes;
const MAX_PENDING_REQUESTS = 32;
const MAX_RECENT_RESPONSES = 64;
const MAX_SERVER_REQUESTS =
  CURRENT_CODEX_COMPATIBILITY_SEMANTICS_V01.server_requests
    .active_request_bound;
const MAX_RECENT_RESOLVED_SERVER_REQUESTS = 16;
const MAX_PROMPT_BYTES = 512 * 1024;
const RPC_TIMEOUT_MS =
  CURRENT_CODEX_COMPATIBILITY_SEMANTICS_V01.lifecycle_cleanup_contract
    .rpc_timeout_ms;
const APPROVAL_TTL_MS = 5 * 60 * 1_000;
const GRACEFUL_PROCESS_STOP_MS =
  CURRENT_CODEX_COMPATIBILITY_SEMANTICS_V01.lifecycle_cleanup_contract
    .graceful_stop_ms;
const FORCED_PROCESS_STOP_MS =
  CURRENT_CODEX_COMPATIBILITY_SEMANTICS_V01.lifecycle_cleanup_contract
    .forced_stop_ms;

function requiredCompatibilityMethodV01(
  method: string,
  requestContract: string,
  responseContract: string,
): string {
  const matches =
    CURRENT_CODEX_COMPATIBILITY_SEMANTICS_V01.required_app_server_methods.filter(
      (candidate) => candidate.method === method,
    );
  if (
    matches.length !== 1 ||
    matches[0]!.request_contract !== requestContract ||
    matches[0]!.response_contract !== responseContract
  )
    throw new CodexProductionRuntimeErrorV01(
      "codex_production_runtime_protocol_drift",
    );
  return matches[0]!.method;
}

export interface CodexAppServerLaunchV01 {
  command: string;
  prefix_args?: string[];
  environment?: NodeJS.ProcessEnv;
  production_runtime_identity?: CodexProductionRuntimeIdentityV01;
  qualified_runtime_selection?: CodexQualifiedRuntimeSelectionV01;
}

export interface CodexResultAdmissionDiagnosticV01 {
  gate: "structured_result_parsing" | "native_result_validation";
  field: NativeHostResultFieldV01;
  rule_family: "path_disclosure" | "raw_material" | "shape_or_bound" | "unclassified";
  code: keyof typeof RESULT_REJECTION_RULES | null;
}
const RESULT_REJECTION_RULES = {
  native_host_result_absolute_path_forbidden: "path_disclosure",
  native_host_result_file_scope_invalid: "path_disclosure",
  native_host_result_raw_material_forbidden: "raw_material",
  native_host_result_invalid: "shape_or_bound",
  native_host_result_shape_invalid: "shape_or_bound",
  native_host_result_binding_invalid: "shape_or_bound",
  native_host_result_timing_invalid: "shape_or_bound",
  native_host_result_bound_exceeded: "shape_or_bound",
  native_host_result_byte_bound_exceeded: "shape_or_bound",
  codex_structured_result_missing_or_oversized: "shape_or_bound",
  codex_structured_result_malformed: "shape_or_bound",
  codex_structured_result_invalid: "shape_or_bound",
  codex_structured_result_shape_invalid: "shape_or_bound",
  codex_structured_result_bound_exceeded: "shape_or_bound",
  codex_public_text_invalid: "shape_or_bound",
  codex_result_artifact_invalid: "shape_or_bound",
  codex_result_artifact_ref_invalid: "shape_or_bound",
  codex_result_artifact_summary_invalid: "shape_or_bound",
  codex_result_changed_file_invalid: "shape_or_bound",
  codex_result_changed_file_path_invalid: "shape_or_bound",
  codex_result_check_id_invalid: "shape_or_bound",
  codex_result_check_invalid: "shape_or_bound",
  codex_result_check_status_invalid: "shape_or_bound",
  codex_result_check_summary_invalid: "shape_or_bound",
  codex_result_command_id_invalid: "shape_or_bound",
  codex_result_command_invalid: "shape_or_bound",
  codex_result_command_status_invalid: "shape_or_bound",
  codex_result_command_summary_invalid: "shape_or_bound",
  codex_result_hash_invalid: "shape_or_bound",
  codex_result_skipped_check_id_invalid: "shape_or_bound",
  codex_result_skipped_check_invalid: "shape_or_bound",
  codex_result_skipped_check_reason_invalid: "shape_or_bound",
  codex_result_string_invalid: "shape_or_bound",
  codex_result_summary_invalid: "shape_or_bound",
  codex_result_text_invalid: "shape_or_bound",
} as const;

export function projectCodexResultAdmissionDiagnosticV01(
  error: unknown,
  gate: CodexResultAdmissionDiagnosticV01["gate"],
): CodexResultAdmissionDiagnosticV01 {
  // Do not copy an arbitrary Error.code/message/property into the recorder.
  const code = error instanceof NativeHostContractErrorV01 &&
    Object.hasOwn(RESULT_REJECTION_RULES, error.code) ? error.code as keyof typeof RESULT_REJECTION_RULES : null;
  return Object.freeze({ gate, field: error instanceof NativeHostContractErrorV01
    ? (NATIVE_HOST_RESULT_FIELD_CATEGORIES_V01.find(field => field === error.result_field) ?? "unknown") : "unknown", code,
    rule_family: code ? RESULT_REJECTION_RULES[code] : "unclassified" });
}

export interface CodexAppServerAdapterObservationV01 {
  kind:
    | "invocation_created"
    | "spawned"
    | "initialized"
    | "account_available"
    | "thread_started"
    | "thread_resumed"
    | "turn_started"
    | "mcp_tool_progress"
    | "provider_auth_recovery_started"
    | "provider_auth_recovery_completed"
    | "terminal_observed"
    | "result_admission_rejected"
    | "approval_requested"
    | "approval_resolved"
    | "server_request_state_cleared"
    | "interrupt_requested"
    | "settlement_failed"
    | "settled";
  run_id: string;
  process_id: number | null;
  thread_id: string | null;
  turn_id: string | null;
  timeout_ms: number;
  stop_settle_timeout_ms: number;
  observed_at_ms: number;
  active_server_request_count: number;
  recent_resolved_server_request_count: number;
  public_reason?: string;
  // Emitted once, on settled, only after the existing terminal owner accepts
  // a failed turn (including same-batch conflict checks). Not task authority
  // or proof that settlement succeeded; settlement_failed remains separate.
  failed_terminal_diagnostic?: CodexFailedTerminalDiagnosticV01;
  // Separate from native terminal status and incident messages. No rejected
  // value, arbitrary key, error message, or value-derived fingerprint.
  result_admission_diagnostic?: CodexResultAdmissionDiagnosticV01;
  failed_terminal_diagnostic_capture_failure?: "projection_failed";
  // Closed status only. Incident text never enters this general observer.
  incident_message_capture_status?: "delivered" | "projection_failed" | "hook_failed";
}

/** Trusted synchronous local incident consumer, not a worker/transport surface.
 * Detached, deeply frozen data; no request, terminal or arbitrary error fields.
 * The text is private and must never be logged or retained by a callback. */
export interface CodexIncidentMessageV01 {
  run_id: string;
  process_id: number | null;
  thread_id: string | null;
  turn_id: string | null;
  observed_at_ms: number;
  diagnostic: CodexFailedTerminalDiagnosticV01;
  message_disposition: "unavailable" | "absent" | "null" | "non_string" | "text";
  message: string | null;
  message_utf8_bytes: number | null;
  message_truncated: boolean;
}

function boundedIncidentMessageV01(turn: Record<string, unknown>): Pick<
  CodexIncidentMessageV01, "message_disposition" | "message" | "message_utf8_bytes" | "message_truncated"
> {
  const empty = { message: null, message_utf8_bytes: null, message_truncated: false };
  if (!isObjectV01(turn.error)) return { ...empty, message_disposition: "unavailable" };
  if (!Object.hasOwn(turn.error, "message")) return { ...empty, message_disposition: "absent" };
  if (turn.error.message === null) return { ...empty, message_disposition: "null" };
  if (typeof turn.error.message !== "string") return { ...empty, message_disposition: "non_string" };
  const text = turn.error.message;
  let end = 0, bytes = 0;
  // Inspect only a bounded prefix. Do not encode/copy/hash the full message or
  // split a surrogate pair/UTF-8 sequence at the inspection boundary.
  for (const character of text) {
    const size = Buffer.byteLength(character, "utf8");
    if (bytes + size > 8_192) break;
    bytes += size; end += character.length;
  }
  return { message_disposition: "text", message: text.slice(0, end),
    message_utf8_bytes: bytes, message_truncated: end < text.length };
}

// Pinned 5adb68a49933ae446bf11935662c83dba55a0804:
// app-server-protocol/schema/typescript/v2/{TurnError,CodexErrorInfo}.ts.
const CODEX_ERROR_STRINGS_V01 = [
  "contextWindowExceeded", "sessionBudgetExceeded", "usageLimitExceeded",
  "rateLimitExceeded", "serverOverloaded", "cyberPolicy",
  "misalignmentPolicyViolation", "internalServerError", "unauthorized",
  "badRequest", "threadRollbackFailed", "sandboxError", "other",
] as const;
const CODEX_HTTP_ERRORS_V01 = [
  "httpConnectionFailed", "responseStreamConnectionFailed",
  "responseStreamDisconnected", "responseTooManyFailedAttempts",
] as const;
type CodexTerminalSourceV01 = "turn/completed" | "thread/read" | "thread/resume";
export interface CodexFailedTerminalDiagnosticV01 {
  phase: "accepted_failed_terminal";
  source: CodexTerminalSourceV01;
  request_source_binding: CodexAppServerRequestSourceBindingV01;
  error_field: "absent" | "null" | "object" | "malformed";
  category_disposition: "unavailable" | "absent" | "null" | "recognized" | "unrecognized" | "malformed";
  category: typeof CODEX_ERROR_STRINGS_V01[number] | typeof CODEX_HTTP_ERRORS_V01[number] | "activeTurnNotSteerable" | null;
  http_status_disposition: "not_applicable" | "absent" | "null" | "valid" | "invalid";
  http_status: number | null;
}

// No error text, arbitrary names, coercion, serialization or payload hashes.
// Only this fixed projection can cross the optional observation boundary.
function projectFailedTerminalDiagnosticV01(
  turn: Record<string, unknown>, source: CodexTerminalSourceV01,
  request: NativeHostRequestV01,
): CodexFailedTerminalDiagnosticV01 {
  const diagnostic: CodexFailedTerminalDiagnosticV01 = {
    phase: "accepted_failed_terminal", source,
    request_source_binding: createCodexAppServerRequestSourceBindingV01(request),
    error_field: "absent", category_disposition: "unavailable", category: null,
    http_status_disposition: "not_applicable", http_status: null,
  };
  if (!Object.hasOwn(turn, "error")) return diagnostic;
  if (turn.error === null) { diagnostic.error_field = "null"; return diagnostic; }
  if (!isObjectV01(turn.error)) { diagnostic.error_field = "malformed"; return diagnostic; }
  diagnostic.error_field = "object";
  const error = turn.error;
  if (!Object.hasOwn(error, "codexErrorInfo")) { diagnostic.category_disposition = "absent"; return diagnostic; }
  const info = error.codexErrorInfo;
  if (info === null) { diagnostic.category_disposition = "null"; return diagnostic; }
  if (typeof info === "string") {
    const category = CODEX_ERROR_STRINGS_V01.find(value => value === info);
    diagnostic.category_disposition = category ? "recognized" :
      CODEX_HTTP_ERRORS_V01.some(value => value === info) || info === "activeTurnNotSteerable" ? "malformed" : "unrecognized";
    diagnostic.category = category ?? null;
    return diagnostic;
  }
  diagnostic.category_disposition = "malformed";
  if (!isObjectV01(info)) return diagnostic;
  // Count at most two keys. Never retain a key or inspect unknown/private data.
  let keys = 0;
  for (const key in info) if (Object.hasOwn(info, key) && ++keys > 1) return diagnostic;
  if (keys !== 1) return diagnostic;
  const category = CODEX_HTTP_ERRORS_V01.find(value => Object.hasOwn(info, value));
  if (category) {
    const value = info[category];
    if (!isObjectV01(value)) return diagnostic;
    diagnostic.category = category;
    diagnostic.category_disposition = "recognized";
    if (!Object.hasOwn(value, "httpStatusCode")) diagnostic.http_status_disposition = "absent";
    else if (value.httpStatusCode === null) diagnostic.http_status_disposition = "null";
    else if (typeof value.httpStatusCode === "number" && Number.isInteger(value.httpStatusCode) && value.httpStatusCode >= 100 && value.httpStatusCode <= 599) {
      diagnostic.http_status_disposition = "valid";
      diagnostic.http_status = value.httpStatusCode;
    } else diagnostic.http_status_disposition = "invalid";
  } else if (Object.hasOwn(info, "activeTurnNotSteerable")) {
    const value = info.activeTurnNotSteerable;
    if (isObjectV01(value) && (value.turnKind === "review" || value.turnKind === "compact")) {
      diagnostic.category_disposition = "recognized";
      diagnostic.category = "activeTurnNotSteerable";
    }
  } else if (!CODEX_ERROR_STRINGS_V01.some(value => Object.hasOwn(info, value))) {
    diagnostic.category_disposition = "unrecognized";
  }
  return diagnostic;
}

export interface CodexAppServerAdapterOptionsV01 {
  scoped_task?: CodexScopedTaskV01;
  candidate_canary?: CodexCandidateCanaryBindingV01;
  launch?: CodexAppServerLaunchV01;
  isolated_authenticated_execution?: CodexIsolatedAuthenticatedExecutionOwnerV01;
  isolated_authenticated_external_execution_authorization?: CodexIsolatedAuthTestExecutionAuthorizationV01;
  now?: () => string;
  observe?: (observation: CodexAppServerAdapterObservationV01) => void;
  // Default-off, per invocation. Must finish synchronously; not an untrusted
  // plugin or a preemptible callback. Exceptions are contained separately.
  incident_message?: (message: Readonly<CodexIncidentMessageV01>) => void;
  observe_isolated_auth?: (
    observation: CodexIsolatedAuthObservationV01,
  ) => void;
}

/**
 * The only public handle returned by an authenticated isolated launch before
 * external execution authorization. It exposes the closed selected Codex
 * 0.152.1
 * preflight method set and cleanup, but no child, stream, generic RPC, or
 * repository/provider-bearing operation.
 */
export interface CodexIsolatedAuthenticatedPreflightSessionV01 {
  readonly session_version: typeof CODEX_ISOLATED_AUTH_PREFLIGHT_SESSION_VERSION_V01;
  readonly projection_fingerprint: string;
  readonly child_identity_fingerprint: string;
  readonly process_id: number | null;
  initializeV01(): Promise<{
    cli_version: string;
  }>;
  observeAuthenticatedConfigurationV01(input: {
    observed_at: string;
  }): Promise<{
    observation: CodexIsolatedAuthObservationV01;
    model_configuration_fingerprint: string;
    model_id: string;
    reasoning_effort: string;
  }>;
  shutdownAndCleanupV01(): Promise<boolean>;
}

interface PrivateIsolatedPreflightSessionStateV01 {
  owner: CodexIsolatedAuthenticatedExecutionOwnerV01;
  transport: CodexStdioJsonRpcTransportV01;
  observeAuthenticatedConfiguration(input: {
    initialized: Record<string, unknown>;
    auth_status: Record<string, unknown>;
    account: Record<string, unknown>;
    config: Record<string, unknown>;
    mcp_status: Record<string, unknown>;
    observed_at: string;
  }): CodexIsolatedAuthObservationV01;
  settlePrivateAuthMaterial: (() => void) | null;
  initialized: Record<string, unknown> | null;
  state:
    | "preflight"
    | "initialized"
    | "preflight_complete"
    | "transferred"
    | "closed";
}

const PRIVATE_ISOLATED_PREFLIGHT_SESSIONS_V01 = new WeakMap<
  CodexIsolatedAuthenticatedPreflightSessionV01,
  PrivateIsolatedPreflightSessionStateV01
>();

export async function consumeCodexAuthenticatedChildBindingIntoPreflightV01(input: {
  owner: CodexIsolatedAuthenticatedExecutionOwnerV01;
  authenticated_child_binding: CodexIsolatedAuthenticatedChildBindingV01;
  repository_root: string;
  observe_authenticated_configuration(observationInput: {
    initialized: Record<string, unknown>;
    auth_status: Record<string, unknown>;
    account: Record<string, unknown>;
    config: Record<string, unknown>;
    mcp_status: Record<string, unknown>;
    observed_at: string;
  }): CodexIsolatedAuthObservationV01;
}): Promise<CodexIsolatedAuthenticatedPreflightSessionV01> {
  if (
    Object.keys(input).sort().join("\n") !==
    [
      "authenticated_child_binding",
      "observe_authenticated_configuration",
      "owner",
      "repository_root",
    ]
      .sort()
      .join("\n")
  )
    throw new CodexIsolatedAuthProjectionErrorV01(
      "codex_isolated_auth_preflight_factory_input_invalid",
    );
  assertSourceOwnedCodexIsolatedExecutionOwnerV01(input.owner);
  input.owner.assertRepositoryRootV01(input.repository_root);
  if (typeof input.observe_authenticated_configuration !== "function")
    throw new CodexIsolatedAuthProjectionErrorV01(
      "codex_isolated_auth_preflight_factory_input_invalid",
    );
  return await consumeCodexIsolatedAuthenticatedChildBindingV01({
    binding: input.authenticated_child_binding,
    owner: input.owner,
    repository_root: input.repository_root,
    consume_authenticated_child: async (spawnedChild) =>
      await createAuthenticatedPreflightFromBrokerChildV01({
        owner: input.owner,
        spawned_child: spawnedChild,
        repository_root: input.repository_root,
        observe_authenticated_configuration:
          input.observe_authenticated_configuration,
      }),
  });
}

async function createAuthenticatedPreflightFromBrokerChildV01(input: {
  owner: CodexIsolatedAuthenticatedExecutionOwnerV01;
  spawned_child: unknown;
  repository_root: string;
  observe_authenticated_configuration(observationInput: {
    initialized: Record<string, unknown>;
    auth_status: Record<string, unknown>;
    account: Record<string, unknown>;
    config: Record<string, unknown>;
    mcp_status: Record<string, unknown>;
    observed_at: string;
  }): CodexIsolatedAuthObservationV01;
}): Promise<CodexIsolatedAuthenticatedPreflightSessionV01> {
  const spawned = exactBrokerAuthenticatedChildV01(input.spawned_child);
  const transport = new CodexStdioJsonRpcTransportV01({
    spawned_child: spawned.child,
    onNotification: async () => {
      throw new CodexProtocolErrorV01(
        "codex_isolated_auth_preflight_handler_unbound",
      );
    },
    onServerRequest: async () => {
      throw new CodexProtocolErrorV01(
        "codex_isolated_auth_preflight_server_request_refused",
      );
    },
  });
  if (
    spawned.projection_fingerprint !==
      input.owner.projection.integrity.fingerprint ||
    !/^sha256:[a-f0-9]{64}$/u.test(spawned.child_identity_fingerprint)
  ) {
    await transport.shutdown();
    throw new CodexIsolatedAuthProjectionErrorV01(
      "codex_isolated_auth_spawn_binding_mismatch",
    );
  }
  let session!: CodexIsolatedAuthenticatedPreflightSessionV01;
  session = Object.freeze({
    session_version: CODEX_ISOLATED_AUTH_PREFLIGHT_SESSION_VERSION_V01,
    projection_fingerprint: spawned.projection_fingerprint,
    child_identity_fingerprint: spawned.child_identity_fingerprint,
    process_id: transport.processId,
    initializeV01: async () => {
      const binding = privatePreflightBindingV01(session, "preflight");
      const initialized = objectV01(
        await binding.transport.request("initialize", {
          clientInfo: {
            name: "augnes",
            title: "Augnes",
            version: CODEX_APP_SERVER_ADAPTER_VERSION_V01,
          },
          capabilities: null,
        }),
        "codex_initialize_response_invalid",
      );
      const userAgentObservation = observeIsolatedAuthUserAgentV01({
        raw_user_agent: initialized.userAgent,
        expected_client_name: "augnes",
        expected_client_version: CODEX_APP_SERVER_ADAPTER_VERSION_V01,
        expected_codex_cli_version:
          CODEX_ISOLATED_AUTH_SUPPORTED_CLI_VERSION_V01,
      });
      binding.transport.notify("initialized", {});
      binding.initialized = initialized;
      binding.state = "initialized";
      return Object.freeze({
        cli_version: userAgentObservation.codex_cli_version,
      });
    },
    observeAuthenticatedConfigurationV01: async (preflightInput: {
      observed_at: string;
    }) => {
      const binding = privatePreflightBindingV01(session, "initialized");
      const account = objectV01(
        await binding.transport.request("account/read", {
          refreshToken: false,
        }),
        "codex_account_response_invalid",
      );
      if (account.account === null && account.requiresOpenaiAuth === true)
        throw new CodexCapabilityErrorV01("codex_not_authenticated");
      if (account.account === null || typeof account.account !== "object")
        throw new CodexCapabilityErrorV01(
          "codex_account_state_unsupported",
        );
      const authStatus = objectV01(
        await binding.transport.request("getAuthStatus", {
          includeToken: false,
          refreshToken: false,
        }),
        "codex_auth_status_response_invalid",
      );
      const config = objectV01(
        await binding.transport.request("config/read", {
          includeLayers: true,
          cwd: input.repository_root,
        }),
        "codex_config_response_invalid",
      );
      const modelConfigurationFingerprint =
        observedModelConfigurationFingerprintV01(
          config,
          binding.owner.projection.config_policy.provider_route_fingerprint,
          binding.owner.projection.executable_identity_class,
        );
      if (modelConfigurationFingerprint === null)
        throw new CodexIsolatedAuthProjectionErrorV01(
          "codex_isolated_auth_model_configuration_missing",
        );
      const mcpStatus = objectV01(
        await binding.transport.request(
          "mcpServerStatus/list",
          { limit: 100 },
        ),
        "codex_mcp_status_response_invalid",
      );
      if (!binding.initialized)
        throw new CodexIsolatedAuthProjectionErrorV01(
          "codex_isolated_auth_preflight_initialization_missing",
        );
      await binding.transport.settleNotifications();
      const failure = binding.transport.failure;
      if (failure) throw failure;
      binding.settlePrivateAuthMaterial?.();
      binding.settlePrivateAuthMaterial = null;
      const observation = binding.observeAuthenticatedConfiguration({
        initialized: binding.initialized,
        auth_status: authStatus,
        account,
        config,
        mcp_status: mcpStatus,
        observed_at: preflightInput.observed_at,
      });
      binding.state = "preflight_complete";
      return deepFreezeAdapterValueV01({
        observation: structuredClone(observation),
        model_configuration_fingerprint: modelConfigurationFingerprint,
        model_id: requiredModelConfigurationValueV01(config, "model"),
        reasoning_effort: requiredModelConfigurationValueV01(
          config,
          "model_reasoning_effort",
        ),
      });
    },
    shutdownAndCleanupV01: async () => {
      const binding = PRIVATE_ISOLATED_PREFLIGHT_SESSIONS_V01.get(session);
      if (
        !binding ||
        !["preflight", "initialized", "preflight_complete"].includes(
          binding.state,
        )
      )
        throw new CodexIsolatedAuthProjectionErrorV01(
          "codex_isolated_auth_preflight_session_unavailable",
        );
      binding.state = "closed";
      try {
        const settled = await binding.transport.shutdown();
        binding.settlePrivateAuthMaterial?.();
        binding.settlePrivateAuthMaterial = null;
        return settled;
      } finally {
        binding.owner.cleanupV01();
      }
    },
  });
  PRIVATE_ISOLATED_PREFLIGHT_SESSIONS_V01.set(session, {
    owner: input.owner,
    transport,
    observeAuthenticatedConfiguration:
      input.observe_authenticated_configuration,
    settlePrivateAuthMaterial: spawned.settle_private_auth_material,
    initialized: null,
    state: "preflight",
  });
  return session;
}

function exactBrokerAuthenticatedChildV01(value: unknown): {
  child: ChildProcessWithoutNullStreams;
  child_identity_fingerprint: string;
  projection_fingerprint: string;
  settle_private_auth_material(): void;
} {
  const record = objectV01(value, "codex_isolated_auth_spawn_result_invalid");
  if (
    Object.keys(record).sort().join("\n") !==
      [
        "child",
        "child_identity_fingerprint",
        "projection_fingerprint",
        "settle_private_auth_material",
      ]
        .sort()
        .join("\n") ||
    !record.child ||
    typeof record.child !== "object" ||
    !("stdin" in record.child) ||
    !("stdout" in record.child) ||
    !("stderr" in record.child) ||
    typeof record.settle_private_auth_material !== "function" ||
    typeof record.child_identity_fingerprint !== "string" ||
    typeof record.projection_fingerprint !== "string"
  )
    throw new CodexIsolatedAuthProjectionErrorV01(
      "codex_isolated_auth_spawn_result_invalid",
    );
  return {
    child: record.child as ChildProcessWithoutNullStreams,
    child_identity_fingerprint: record.child_identity_fingerprint,
    projection_fingerprint: record.projection_fingerprint,
    settle_private_auth_material:
      record.settle_private_auth_material as () => void,
  };
}

function privatePreflightBindingV01(
  session: CodexIsolatedAuthenticatedPreflightSessionV01,
  expectedState:
    | "preflight"
    | "initialized"
    | "preflight_complete",
): PrivateIsolatedPreflightSessionStateV01 {
  const binding = PRIVATE_ISOLATED_PREFLIGHT_SESSIONS_V01.get(session);
  if (!binding || binding.state !== expectedState)
    throw new CodexIsolatedAuthProjectionErrorV01(
      "codex_isolated_auth_preflight_session_unavailable",
    );
  return binding;
}

// The handler waits for a decision. The transport commits it synchronously
// with the write, so a stop during that wait can still withdraw a grant.
// A null handler result closes locally without deciding an unbound request.
type CodexServerRequestHandlerV01 = (
  id: string | number,
  method: string,
  params: unknown,
) => Promise<(() => unknown) | null>;

function bindPrivatePreflightHandlersV01(input: {
  session: CodexIsolatedAuthenticatedPreflightSessionV01;
  owner: CodexIsolatedAuthenticatedExecutionOwnerV01;
  onNotification(method: string, params: unknown): Promise<void>;
  onServerRequest: CodexServerRequestHandlerV01;
}): void {
  const binding = PRIVATE_ISOLATED_PREFLIGHT_SESSIONS_V01.get(input.session);
  if (
    !binding ||
    binding.state !== "preflight" ||
    binding.owner !== input.owner
  )
    throw new CodexIsolatedAuthProjectionErrorV01(
      "codex_isolated_auth_preflight_session_unavailable",
    );
  binding.transport.replaceHandlersV01({
    onNotification: input.onNotification,
    onServerRequest: input.onServerRequest,
  });
}

function transferPrivatePreflightTransportForExecutionV01(input: {
  session: CodexIsolatedAuthenticatedPreflightSessionV01;
  owner: CodexIsolatedAuthenticatedExecutionOwnerV01;
  onNotification(method: string, params: unknown): Promise<void>;
  onServerRequest: CodexServerRequestHandlerV01;
}): CodexStdioJsonRpcTransportV01 {
  const binding = PRIVATE_ISOLATED_PREFLIGHT_SESSIONS_V01.get(input.session);
  if (
    !binding ||
    binding.state !== "preflight_complete" ||
    binding.owner !== input.owner
  )
    throw new CodexIsolatedAuthProjectionErrorV01(
      "codex_isolated_auth_execution_transfer_refused",
    );
  binding.transport.replaceHandlersV01({
    onNotification: input.onNotification,
    onServerRequest: input.onServerRequest,
  });
  binding.state = "transferred";
  return binding.transport;
}

export function createCodexIsolatedAuthTestExecutionAuthorizationV01(input: {
  owner: CodexIsolatedAuthenticatedExecutionOwnerV01;
  request: NativeHostRequestV01;
  external_authorization_ref: ExternalRefV01;
  expires_at: string;
}): CodexIsolatedAuthTestExecutionAuthorizationV01 {
  assertSourceOwnedCodexIsolatedExecutionOwnerV01(input.owner);
  if (
    process.env.AUGNES_CODEX_ISOLATED_AUTH_TEST_MODE !== "1" ||
    input.owner.projection.executable_identity_class !==
      "test_emulated_profile" ||
    input.external_authorization_ref.ref_type !==
      "codex_isolated_auth_test_execution_authorization" ||
    !Number.isFinite(Date.parse(input.expires_at))
  )
    throw new CodexIsolatedAuthProjectionErrorV01(
      "codex_isolated_auth_test_execution_authorization_refused",
    );
  input.owner.assertRepositoryRootV01(input.request.root_scope.canonical_root);
  const material = {
    authorization_version:
      CODEX_ISOLATED_AUTH_TEST_EXECUTION_AUTHORIZATION_VERSION_V01,
    authorization_kind: "test_only_external_execution",
    external_authorization_ref: structuredClone(
      input.external_authorization_ref,
    ),
    request_id: input.request.request_id,
    run_id: input.request.run_id,
    root_scope_fingerprint: createProtocolSha256V01(
      canonicalizeProtocolValueV01(input.request.root_scope),
    ),
    projection_fingerprint: input.owner.projection.integrity.fingerprint,
    execution_environment_fingerprint:
      input.owner.execution_environment_fingerprint,
    provider_ref: structuredClone(input.owner.projection.provider_ref),
    model_configuration_ref: testModelConfigurationRefV01(
      input.external_authorization_ref.observed_at ?? new Date().toISOString(),
      input.owner.projection.config_policy.provider_route_fingerprint,
    ),
    effective_route_fingerprint:
      input.owner.projection.config_policy.provider_route_fingerprint,
    invocation_ordinal: 1,
    provider_model_bearing_invocation_ceiling: 1,
    expires_at: input.expires_at,
    no_fallback: true,
    single_use: true,
    test_only: true,
  } as const;
  const authorization: CodexIsolatedAuthTestExecutionAuthorizationV01 =
    deepFreezeAdapterValueV01({
      ...material,
      integrity: {
        algorithm: "sha256",
        fingerprint: createProtocolSha256V01(
          canonicalizeProtocolValueV01(material),
        ),
      },
    });
  SOURCE_OWNED_TEST_EXECUTION_AUTHORIZATIONS_V01.set(authorization, {
    owner: input.owner,
    consumed: false,
  });
  return authorization;
}

const scopedAdaptersV01 = new WeakMap<NativeHostAdapterV01, CodexScopedTaskV01>();

export function assertCodexScopedAdapterV01(adapter: NativeHostAdapterV01, scope: CodexScopedTaskV01): void {
  if (scopedAdaptersV01.get(adapter) !== scope) throw new Error("codex_scoped_adapter_binding_missing");
}

export function createCodexAppServerAdapterV01(
  options: CodexAppServerAdapterOptionsV01 = {},
): NativeHostAdapterV01 {
  if (options.incident_message && ((options.candidate_canary && !isCodexNativeCandidateCanaryV01(options.candidate_canary)) || options.isolated_authenticated_execution ||
      options.isolated_authenticated_external_execution_authorization || options.observe_isolated_auth))
    throw new Error("codex_incident_message_lane_refused");
  if (options.scoped_task) {
    if (options.candidate_canary || options.isolated_authenticated_execution ||
        options.isolated_authenticated_external_execution_authorization || options.observe_isolated_auth)
      throw new Error("codex_scoped_parallel_lane_refused");
    options = Object.freeze({ ...options });
  }
  if (options.candidate_canary) {
    if (options.launch || options.isolated_authenticated_execution ||
        options.isolated_authenticated_external_execution_authorization || options.observe_isolated_auth)
      throw new Error("codex_candidate_canary_parallel_authority_refused");
    options = Object.freeze({ ...options });
  }
  if (options.launch && options.isolated_authenticated_execution) {
    throw new CodexIsolatedAuthProjectionErrorV01(
      "codex_isolated_auth_parallel_launch_refused",
    );
  }
  if (
    options.isolated_authenticated_external_execution_authorization &&
    !options.isolated_authenticated_execution
  )
    throw new CodexIsolatedAuthProjectionErrorV01(
      "codex_isolated_auth_external_execution_owner_missing",
    );
  const adapter: NativeHostAdapterV01 = {
    adapter_version: CODEX_APP_SERVER_ADAPTER_VERSION_V01,
    capability_version: CODEX_APP_SERVER_CAPABILITY_VERSION_V01,
    execution_profile: "native_host_managed_model",
    provider_egress: "native_host_managed",
    supports_repository_worker(platform, architecture) {
      if (options.candidate_canary || options.scoped_task) return false;
      const selected = selectPinnedCodexQualifiedRuntimeV01({ lane: "ordinary_chatgpt_auth" });
      return supportsManagedRuntimeTargetV01(selected, platform, architecture);
    },
    resume_capability: {
      binding_version: "native_host_resume_binding.v0.1",
      resumable_after_detach: !options.candidate_canary && !options.scoped_task,
    },
    invoke(request, control) {
      if (options.scoped_task) {
        if (control.resume_binding || request.repository_resume_context ||
            !Number.isInteger(control.timeout_ms) || control.timeout_ms <= 0 || control.timeout_ms > Math.min(180_000, request.policy.timeout_ms) ||
            !Number.isInteger(control.stop_settle_timeout_ms) || control.stop_settle_timeout_ms <= 0 || control.stop_settle_timeout_ms > Math.min(10_000, request.policy.stop_settle_timeout_ms))
          throw new Error("codex_scoped_invocation_refused");
        readCodexScopedRequestBindingV01(options.scoped_task, request);
        request = deepFreezeAdapterValueV01(structuredClone(request));
      }
      if (options.candidate_canary) {
        if (control.resume_binding || request.repository_resume_context)
          throw new Error("codex_candidate_canary_resume_refused");
        if (request.root_scope.canonical_root !== options.candidate_canary.execution_root ||
            request.root_scope.root_kind !== "plain_folder" || request.mode !== "interactive" ||
            request.automation_context || request.repository_delegation_context || request.packet_capability_grant ||
            request.execution_grant_ref || request.root_scope.repository_ref ||
            !Number.isFinite(control.timeout_ms) || control.timeout_ms <= 0 || control.timeout_ms > 60_000 ||
            request.policy.max_changed_files !== 0 || request.policy.max_commands !== 0 || request.policy.max_artifacts !== 0 ||
            request.policy.network !== "forbidden" || request.result_return.max_result_bytes > 16 * 1024 ||
            request.allowed_operation_categories.some((category) => !["read_validated_task_context", "return_bounded_structured_result"].includes(category)))
          throw new Error("codex_candidate_canary_request_scope_refused");
        // Caller-owned packets cannot become the candidate's prompt or change
        // its authority while callbacks from the shared lifecycle are running.
        request = structuredClone(request);
        control = Object.freeze({ ...control, resume_binding: null });
      }
      return new CodexAppServerInvocationV01(request, control, options).public;
    },
  };
  if (options.scoped_task) scopedAdaptersV01.set(adapter, options.scoped_task);
  return adapter;
}

export function observeOrdinaryCodexAppServerUserAgentV01(
  rawUserAgent: unknown,
  selectedRuntime: CodexQualifiedRuntimeSelectionV01 =
    selectPinnedCodexQualifiedRuntimeV01({ lane: "ordinary_chatgpt_auth" }),
): string {
  try {
    assertCurrentCodexQualifiedRuntimeSelectionV01(selectedRuntime);
    const rules =
      selectedRuntime.compatibility_profile.semantics
        .post_spawn_user_agent_validation;
    if (
      rules.cli_version_binding !== "selected_artifact_exact_version" ||
      rules.originator_binding !== "exact_initialize_client_info_name" ||
      rules.client_version_binding !== "exact_augnes_adapter_version" ||
      rules.platform_shape !== "macos_semver_supported_arch" ||
      rules.printable_ascii_only !== true ||
      rules.max_length !== 512 ||
      rules.unexpected_suffix !== "fail_closed"
    )
      throw new CodexProductionRuntimeErrorV01(
        "codex_production_runtime_protocol_drift",
      );
    // Qualification/currentness is established above. The generic parser binds
    // the selected version without returning Strict's frozen 0.152.1 label.
    return observeReviewedCandidateCodexAppServerUserAgentV01({
      raw_user_agent: rawUserAgent,
      expected_client_name: "augnes",
      expected_client_version: CODEX_APP_SERVER_ADAPTER_VERSION_V01,
      expected_codex_cli_version: selectedRuntime.artifact.version,
    }).codex_cli_version;
  } catch (error) {
    if (error instanceof CodexAppServerUserAgentErrorV01) {
      throw new CodexProductionRuntimeErrorV01(
        "codex_production_runtime_protocol_drift",
      );
    }
    throw error;
  }
}

export function resolveDefaultCodexAppServerLaunchV01(
  environment: NodeJS.ProcessEnv = process.env,
  testDependencies?: {
    resolve_production_runtime(): CodexProductionRuntimeIdentityV01;
  },
  scopedCodeMode = false,
): CodexAppServerLaunchV01 {
  if (environment.AUGNES_CANONICAL_TEST_MODE === "1") {
    const qualifiedRuntimeSelection = selectPinnedCodexQualifiedRuntimeV01({
      lane: "ordinary_chatgpt_auth",
    });
    return {
      command: process.execPath,
      prefix_args: [
        path.join(
          process.cwd(),
          "scripts",
          "fixtures",
          "fake-codex-app-server.mjs",
        ),
      ],
      environment: boundedCodexChildEnvironmentV01(environment, true),
      qualified_runtime_selection: qualifiedRuntimeSelection,
    };
  }
  if (
    testDependencies &&
    process.env.AUGNES_CODEX_PRODUCTION_RUNTIME_TEST_MODE !== "1"
  ) {
    throw new CodexProductionRuntimeErrorV01(
      "codex_production_runtime_test_override_refused",
    );
  }
  const productionRuntime = testDependencies
    ? testDependencies.resolve_production_runtime()
    : resolveCodexProductionRuntimeV01({ environment, scoped_code_mode: scopedCodeMode });
  assertCodexProductionRuntimeIdentityUnchangedV01(productionRuntime);
  return {
    command: productionRuntime.canonical_native_executable,
    prefix_args: [],
    environment: boundedCodexChildEnvironmentV01(environment, false),
    production_runtime_identity: productionRuntime,
    qualified_runtime_selection: productionRuntime.qualified_runtime_selection,
  };
}

export async function probeCodexIsolatedAuthCredentialFreeCompatibilityV01(
  input: {
    command: string;
    expected_executable_fingerprint: string;
    executable_identity_class:
      | "production_pinned_codex"
      | "test_emulated_profile";
    state_parent: string;
    repository_root: string;
    base_environment?: {
      PATH?: string;
      LANG?: string;
      LC_ALL?: string;
      LC_CTYPE?: string;
      TZ?: string;
      TERM?: string;
      NO_COLOR?: string;
    };
    test_prefix_args?: string[];
    test_environment?: Record<string, string | undefined>;
    observed_at?: string;
  },
): Promise<CodexIsolatedAuthCredentialFreePreflightV01> {
  const result = await probeCodexCredentialFreeExactProfileV01({
    ...input,
    accepted_exact_identity:
      input.executable_identity_class === "production_pinned_codex" &&
      input.expected_executable_fingerprint ===
        CODEX_ISOLATED_AUTH_PINNED_PRODUCTION_EXECUTABLE_FINGERPRINT_V01,
    expected_cli_version: CODEX_ISOLATED_AUTH_SUPPORTED_CLI_VERSION_V01,
    config_override_args: codexIsolatedAuthConfigOverrideArgsV01(),
    run_cli_version_probe: false,
    observe_semantic_profile: ({ initialized, config, sqlite_home }) =>
      observeCodexIsolatedAuthCredentialFreeSemanticProfileV01({
        initialized,
        config,
        codex_sqlite_home: sqlite_home,
        expected_client_name: "augnes-semantic-preflight",
      }),
  });
  return preflightResultV01({
    state: result.state,
    executable_fingerprint: input.expected_executable_fingerprint,
    executable_identity_class: input.executable_identity_class,
    observed_cli_version: result.observed_cli_version,
    observed_policy_fingerprint: result.observed_policy_fingerprint,
    cleanup_completed: result.cleanup_completed,
    observed_at: result.observed_at,
  });
}

/**
 * Qualify the one released 0.152.1 candidate without selecting it for
 * production. Test-emulated inputs can exercise admission but can only yield
 * HOLD.
 */
export async function qualifyCodex01521ExactCompatibilityV01(input: {
  command: string;
  release_archive_path?: string;
  upstream_tag: string;
  upstream_source_commit: string;
  semantic_profile_fingerprint: string;
  executable_identity_class:
    | "qualification_candidate_codex_0_152_1"
    | "test_emulated_profile";
  state_parent: string;
  repository_root: string;
  base_environment?: {
    PATH?: string;
    LANG?: string;
    LC_ALL?: string;
    LC_CTYPE?: string;
    TZ?: string;
    TERM?: string;
    NO_COLOR?: string;
  };
  test_prefix_args?: string[];
  test_environment?: Record<string, string | undefined>;
  test_release_archive_fingerprint?: string;
  test_expected_executable_fingerprint?: string;
  observed_at?: string;
}): Promise<Codex01521ExactQualificationResultV01> {
  const observedAt = input.observed_at ?? new Date().toISOString();
  const testExact =
    input.executable_identity_class === "test_emulated_profile" &&
    process.env.AUGNES_CODEX_ISOLATED_AUTH_TEST_MODE === "1";
  let releaseArchiveFingerprint =
    input.test_release_archive_fingerprint ?? "unavailable";
  if (
    input.executable_identity_class ===
    "qualification_candidate_codex_0_152_1"
  ) {
    try {
      const archive = realpathSync(input.release_archive_path ?? "");
      const archiveStat = lstatSync(archive);
      if (!archiveStat.isFile() || archiveStat.isSymbolicLink())
        throw new Error("codex_0_152_1_release_archive_invalid");
      releaseArchiveFingerprint = `sha256:${createHash("sha256")
        .update(readFileSync(archive))
        .digest("hex")}`;
    } catch {
      return codex01521QualificationResultV01({
        state: "release_identity_mismatch",
        release_archive_fingerprint: releaseArchiveFingerprint,
        executable_fingerprint: "unavailable",
        executable_identity_class: input.executable_identity_class,
        cli_reported_version: null,
        app_server_reported_cli_version: null,
        observed_policy_fingerprint: null,
        runtime_exercised_methods: [],
        private_environment_observed: false,
        cleanup_completed: true,
        observed_at: observedAt,
      });
    }
  }
  if (
    (!testExact &&
      input.executable_identity_class !==
        "qualification_candidate_codex_0_152_1") ||
    input.upstream_tag !== CODEX_0_152_1_UPSTREAM_TAG_V01 ||
    input.upstream_source_commit !==
      CODEX_0_152_1_UPSTREAM_SOURCE_COMMIT_V01 ||
    releaseArchiveFingerprint !==
      CODEX_0_152_1_RELEASE_ARCHIVE_FINGERPRINT_V01
  )
    return codex01521QualificationResultV01({
      state: "release_identity_mismatch",
      release_archive_fingerprint: releaseArchiveFingerprint,
      executable_fingerprint: "unavailable",
      executable_identity_class: input.executable_identity_class,
      cli_reported_version: null,
      app_server_reported_cli_version: null,
      observed_policy_fingerprint: null,
      runtime_exercised_methods: [],
      private_environment_observed: false,
      cleanup_completed: true,
      observed_at: observedAt,
    });
  if (
    input.semantic_profile_fingerprint !==
    CODEX_0_152_1_QUALIFICATION_SEMANTIC_PROFILE_V01.integrity.fingerprint
  )
    return codex01521QualificationResultV01({
      state: "semantic_profile_mismatch",
      release_archive_fingerprint: releaseArchiveFingerprint,
      executable_fingerprint: "unavailable",
      executable_identity_class: input.executable_identity_class,
      cli_reported_version: null,
      app_server_reported_cli_version: null,
      observed_policy_fingerprint: null,
      runtime_exercised_methods: [],
      private_environment_observed: false,
      cleanup_completed: true,
      observed_at: observedAt,
    });
  if (
    !testExact &&
    (process.platform !== CODEX_0_152_1_PLATFORM_V01 ||
      process.arch !== CODEX_0_152_1_ARCHITECTURE_V01)
  )
    return codex01521QualificationResultV01({
      state: "platform_mismatch",
      release_archive_fingerprint: releaseArchiveFingerprint,
      executable_fingerprint: "unavailable",
      executable_identity_class: input.executable_identity_class,
      cli_reported_version: null,
      app_server_reported_cli_version: null,
      observed_policy_fingerprint: null,
      runtime_exercised_methods: [],
      private_environment_observed: false,
      cleanup_completed: true,
      observed_at: observedAt,
    });
  const probe = await probeCodexCredentialFreeExactProfileV01({
    command: input.command,
    expected_executable_fingerprint:
      testExact
        ? input.test_expected_executable_fingerprint ??
          `sha256:${createHash("sha256")
            .update(readFileSync(realpathSync(input.command)))
            .digest("hex")}`
        : CODEX_0_152_1_EXECUTABLE_FINGERPRINT_V01,
    executable_identity_class: input.executable_identity_class,
    accepted_exact_identity:
      input.executable_identity_class ===
      "qualification_candidate_codex_0_152_1",
    expected_cli_version: CODEX_0_152_1_SUPPORTED_CLI_VERSION_V01,
    config_override_args:
      CODEX_0_152_1_QUALIFICATION_CONFIG_OVERRIDE_ARGS_V01,
    run_cli_version_probe: !testExact,
    observe_semantic_profile: ({ initialized, config, sqlite_home }) =>
      observeCodex01521CredentialFreeSemanticProfileV01({
        initialized,
        config,
        codex_sqlite_home: sqlite_home,
        expected_client_name: "augnes-semantic-preflight",
      }),
    state_parent: input.state_parent,
    repository_root: input.repository_root,
    base_environment: input.base_environment,
    test_prefix_args: input.test_prefix_args,
    test_environment: input.test_environment,
    observed_at: observedAt,
  });
  const stateParentEmptyAfterCleanup = (() => {
    try {
      const parent = realpathSync(input.state_parent);
      return readdirSync(parent).length === 0;
    } catch {
      return false;
    }
  })();
  const cleanupCompleted =
    probe.cleanup_completed && stateParentEmptyAfterCleanup;
  const mappedState: Codex01521ExactQualificationStateV01 =
    !cleanupCompleted && probe.state === "compatible_exact"
      ? "cleanup_incomplete"
      : probe.state === "compatible_exact"
        ? testExact
          ? "compatible_emulated"
          : "qualified_exact"
        : probe.state;
  return codex01521QualificationResultV01({
    state: mappedState,
    release_archive_fingerprint: releaseArchiveFingerprint,
    executable_fingerprint: probe.executable_fingerprint,
    executable_identity_class: input.executable_identity_class,
    cli_reported_version: probe.cli_reported_version,
    app_server_reported_cli_version: probe.observed_cli_version,
    observed_policy_fingerprint: probe.observed_policy_fingerprint,
    runtime_exercised_methods: probe.runtime_exercised_methods,
    private_environment_observed: probe.private_environment_observed,
    cleanup_completed: cleanupCompleted,
    observed_at: observedAt,
  });
}

type CredentialFreeExactProfileStateV01 =
  CodexIsolatedAuthCredentialFreePreflightV01["state"];
export type CredentialFreeExactProfileResultV01 = {
  state: CredentialFreeExactProfileStateV01;
  observed_cli_version: string | null;
  cli_reported_version: string | null;
  observed_policy_fingerprint: string | null;
  runtime_exercised_methods: string[];
  observed_notifications: string[];
  notification_review?: CodexProbeNotificationReviewV01;
  executable_fingerprint: string;
  private_environment_observed: boolean;
  account_disposition: "unauthenticated_empty_state" | null;
  process_settled: boolean;
  streams_closed: boolean;
  cleanup_completed: boolean;
  observed_at: string;
};

export async function probeCodexCredentialFreeExactProfileV01(input: {
  command: string;
  expected_executable_fingerprint: string;
  executable_identity_class:
    | "production_pinned_codex"
    | "qualification_candidate_codex_0_152_1"
    | "qualification_candidate_codex_0_153_2"
    | "qualification_candidate_rolling_stable"
    | "test_emulated_profile"
    | "test_emulated_candidate_0_153_2";
  accepted_exact_identity: boolean;
  expected_cli_version: string;
  config_override_args: readonly string[];
  run_cli_version_probe: boolean;
  require_unauthenticated_account?: boolean;
  allowed_notifications?: readonly string[];
  observe_semantic_profile: (input: {
    initialized: Record<string, unknown>;
    config: Record<string, unknown>;
    sqlite_home: string;
  }) => {
    observed_cli_version: string;
    observed_security_policy_fingerprint: string;
  };
  state_parent: string;
  repository_root: string;
  base_environment?: {
    PATH?: string;
    LANG?: string;
    LC_ALL?: string;
    LC_CTYPE?: string;
    TZ?: string;
    TERM?: string;
    NO_COLOR?: string;
  };
  test_prefix_args?: string[];
  test_environment?: Record<string, string | undefined>;
  observed_at?: string;
}): Promise<CredentialFreeExactProfileResultV01> {
  const observedAt = input.observed_at ?? new Date().toISOString();
  let observedCliVersion: string | null = null;
  let cliReportedVersion: string | null = null;
  let observedPolicyFingerprint: string | null = null;
  const runtimeExercisedMethods: string[] = [];
  const observedNotifications: string[] = [];
  let executableFingerprint = input.expected_executable_fingerprint;
  let privateEnvironmentObserved = false;
  let accountDisposition: "unauthenticated_empty_state" | null = null;
  let dedicated = false;
  let notificationReview: CodexProbeNotificationReviewV01 | undefined;
  let state: CredentialFreeExactProfileStateV01 = "unavailable";
  let cleanupCompleted = false;
  let processSettled = true;
  let streamsClosed = true;
  let root: string | null = null;
  let transport: CodexStdioJsonRpcTransportV01 | null = null;
  try {
    const command = realpathSync(input.command);
    const commandStat = lstatSync(command);
    const commandFingerprint = `sha256:${createHash("sha256")
      .update(readFileSync(command))
      .digest("hex")}`;
    executableFingerprint = commandFingerprint;
    const testExact =
      (input.executable_identity_class === "test_emulated_profile" &&
        process.env.AUGNES_CODEX_ISOLATED_AUTH_TEST_MODE === "1") ||
      (input.executable_identity_class === "test_emulated_candidate_0_153_2" &&
        process.env.AUGNES_CODEX_ORDINARY_CANDIDATE_TEST_MODE === "1");
    if (
      !commandStat.isFile() ||
      commandStat.isSymbolicLink() ||
      commandFingerprint !== input.expected_executable_fingerprint ||
      (!input.accepted_exact_identity && !testExact)
    ) {
      state = "executable_mismatch";
      return {
        state,
        observed_cli_version: observedCliVersion,
        cli_reported_version: cliReportedVersion,
        observed_policy_fingerprint: observedPolicyFingerprint,
        runtime_exercised_methods: runtimeExercisedMethods,
        observed_notifications: observedNotifications,
        executable_fingerprint: executableFingerprint,
        private_environment_observed: privateEnvironmentObserved,
        account_disposition: accountDisposition,
        process_settled: processSettled,
        streams_closed: streamsClosed,
        cleanup_completed: true,
        observed_at: observedAt,
      };
    }
    const parent = realpathSync(input.state_parent);
    const parentStat = lstatSync(parent);
    if (
      parent !== input.state_parent ||
      !parentStat.isDirectory() ||
      parentStat.isSymbolicLink() ||
      (parentStat.mode & 0o077) !== 0
    )
      throw new Error("preflight_state_parent_invalid");
    root = mkdtempSync(path.join(parent, "codex-semantic-preflight-"));
    chmodSync(root, 0o700);
    const home = path.join(root, "home");
    const codexHome = path.join(root, "codex-home");
    const sqliteHome = path.join(root, "sqlite-home");
    const tmp = path.join(root, "tmp");
    for (const directory of [home, codexHome, sqliteHome, tmp]) {
      mkdirSync(directory, { mode: 0o700 });
      chmodSync(directory, 0o700);
    }
    privateEnvironmentObserved = true;
    const testPrefixArgs = input.test_prefix_args ?? [];
    const testEnvironment = input.test_environment ?? {};
    if (
      (testPrefixArgs.length > 0 || Object.keys(testEnvironment).length > 0) &&
      !testExact
    )
      throw new Error("preflight_test_controls_refused");
    const environment: NodeJS.ProcessEnv = {
      NODE_ENV: testExact ? "test" : "production",
      HOME: home,
      CODEX_HOME: codexHome,
      CODEX_SQLITE_HOME: sqliteHome,
      TMPDIR: tmp,
      NO_COLOR: input.base_environment?.NO_COLOR ?? "1",
      ...(input.base_environment?.PATH
        ? { PATH: input.base_environment.PATH }
        : {}),
      ...(input.base_environment?.LANG
        ? { LANG: input.base_environment.LANG }
        : {}),
      ...(input.base_environment?.LC_ALL
        ? { LC_ALL: input.base_environment.LC_ALL }
        : {}),
      ...(input.base_environment?.LC_CTYPE
        ? { LC_CTYPE: input.base_environment.LC_CTYPE }
        : {}),
      ...(input.base_environment?.TZ ? { TZ: input.base_environment.TZ } : {}),
      ...(input.base_environment?.TERM
        ? { TERM: input.base_environment.TERM }
        : {}),
      ...(testExact ? testEnvironment : {}),
    };
    if (input.run_cli_version_probe) {
      const cliVersionProbe = spawnSync(command, ["--version"], {
        cwd: realpathSync(input.repository_root),
        env: environment,
        encoding: "utf8",
        maxBuffer: 64 * 1024,
        timeout: 10_000,
      });
      const match = /^codex-cli ([0-9]+\.[0-9]+\.[0-9]+)\s*$/u.exec(
        cliVersionProbe.stdout,
      );
      cliReportedVersion = match?.[1] ?? null;
      if (
        cliVersionProbe.status !== 0 ||
        cliVersionProbe.signal !== null ||
        cliVersionProbe.error ||
        cliReportedVersion !== input.expected_cli_version
      )
        throw new CodexProtocolErrorV01(
          "codex_isolated_auth_cli_version_mismatch",
        );
    }
    dedicated = input.executable_identity_class === "qualification_candidate_rolling_stable" &&
      usesCodexDedicatedLoginProbeV01(input.expected_cli_version);
    transport = new CodexStdioJsonRpcTransportV01({
      command,
      args: [...testPrefixArgs, ...codexCredentialFreeServerArgsV01(input)],
      cwd: realpathSync(input.repository_root),
      environment,
      onNotification: async (method, params) => {
        const allowed = input.allowed_notifications?.includes(method) ?? true;
        if (dedicated) {
          // The probe sends requests serially. Use dispatch order even when
          // the initialize or account/read response shares the same chunk.
          const responses = transport!.recentResponseCount;
          const phase = responses === 0 ? "before_initialize" : responses === 1 ? "startup" : "after_account";
          notificationReview = reviewCodexProbeNotificationV01(method, params, phase, notificationReview, allowed);
        }
        if (!allowed || (notificationReview && notificationReview.reason !== "accepted"))
          throw new CodexProtocolErrorV01("codex_candidate_unexpected_notification");
        observedNotifications.push(method);
      },
      onServerRequest: async () => {
        throw new CodexProtocolErrorV01(
          "codex_isolated_auth_preflight_server_request_refused",
        );
      },
    });
    streamsClosed = false;
    void transport.closed.then(() => {
      streamsClosed = true;
    });
    await transport.started;
    runtimeExercisedMethods.push("initialize");
    const initialized = objectV01(
      await transport.request("initialize", {
        clientInfo: {
          name: "augnes-semantic-preflight",
          title: "Augnes semantic preflight",
          version: CODEX_APP_SERVER_ADAPTER_VERSION_V01,
        },
        capabilities: null,
      }),
      "codex_initialize_response_invalid",
    );
    transport.notify("initialized", {});
    runtimeExercisedMethods.push("initialized");
    if (dedicated || input.require_unauthenticated_account) {
      runtimeExercisedMethods.push("account/read");
      const account = objectV01(
        await transport.request("account/read", { refreshToken: false }),
        "codex_account_response_invalid",
      );
      if (account.account !== null || account.requiresOpenaiAuth !== true ||
          (dedicated && (account.userId != null || account.workspaceRouting != null)))
        throw new CodexProtocolErrorV01(
          "codex_candidate_account_disposition_mismatch",
        );
      if (dedicated) {
        runtimeExercisedMethods.push("getAuthStatus");
        const status = objectV01(
          await transport.request("getAuthStatus", { includeToken: false, refreshToken: false }),
          "codex_auth_status_response_invalid",
        );
        if (status.authMethod !== null || status.authToken !== null || status.requiresOpenaiAuth !== true)
          throw new CodexProtocolErrorV01("codex_candidate_account_disposition_mismatch");
      }
      accountDisposition = "unauthenticated_empty_state";
    }
    runtimeExercisedMethods.push("config/read");
    const config = objectV01(
      await transport.request("config/read", {
        includeLayers: true,
        cwd: realpathSync(input.repository_root),
      }),
      "codex_config_response_invalid",
    );
    const profile = input.observe_semantic_profile({
      initialized,
      config,
      sqlite_home: sqliteHome,
    });
    if (dedicated) {
      runtimeExercisedMethods.push("configRequirements/read");
      // Upstream takes Option<()> here. Omit params entirely.
      assertCodexChatGptLoginRequirementsV01(await transport.request("configRequirements/read", undefined));
      await transport.settleNotifications();
      if (transport.failure) throw transport.failure;
    }
    observedCliVersion = profile.observed_cli_version;
    observedPolicyFingerprint =
      profile.observed_security_policy_fingerprint;
    state = "compatible_exact";
  } catch (error) {
    const code = error instanceof Error && "code" in error ? error.code : null;
    if (
      code === "codex_isolated_auth_cli_version_mismatch" ||
      code === "codex_app_server_user_agent_cli_version_mismatch" ||
      (observedCliVersion !== null &&
        observedCliVersion !== input.expected_cli_version) ||
      (cliReportedVersion !== null &&
        cliReportedVersion !== input.expected_cli_version)
    )
      state = "version_mismatch";
    else if (
      code === "codex_isolated_auth_semantic_profile_mismatch" ||
      code === "codex_isolated_auth_config_policy_mismatch" ||
      (dedicated && error instanceof Error && [
        "codex_candidate_login_methods_mismatch",
        "codex_candidate_0180_config_policy_mismatch",
        "codex_candidate_config_policy_mismatch",
      ].includes(error.message))
    )
      state = "semantic_profile_mismatch";
    else if (
      code === "codex_required_method_unavailable" ||
      code === "codex_initialize_response_invalid" ||
      code === "codex_account_response_invalid" ||
      code === "codex_auth_status_response_invalid" ||
      code === "codex_candidate_account_disposition_mismatch" ||
      code === "codex_config_response_invalid" ||
      (typeof code === "string" &&
        code.startsWith("codex_app_server_user_agent_"))
    )
      state = "method_shape_mismatch";
    else state = "unavailable";
  } finally {
    if (transport) {
      processSettled = await transport.shutdown().catch(() => false);
      // Shutdown drains late notifications and requests after the last RPC.
      if (input.executable_identity_class === "qualification_candidate_rolling_stable" &&
          state === "compatible_exact" && transport.failure)
        state = "unavailable";
    }
    if (root) {
      try {
        rmSync(root, { recursive: true, force: false });
        cleanupCompleted = processSettled && streamsClosed;
      } catch {
        cleanupCompleted = false;
      }
    } else cleanupCompleted = true;
  }
  return {
    state,
    observed_cli_version: observedCliVersion,
    cli_reported_version: cliReportedVersion,
    observed_policy_fingerprint: observedPolicyFingerprint,
    runtime_exercised_methods: runtimeExercisedMethods,
    observed_notifications: observedNotifications,
    ...(notificationReview ? { notification_review: notificationReview } : {}),
    executable_fingerprint: executableFingerprint,
    private_environment_observed: privateEnvironmentObserved,
    account_disposition: accountDisposition,
    process_settled: processSettled,
    streams_closed: streamsClosed,
    cleanup_completed: cleanupCompleted,
    observed_at: observedAt,
  };
}

const MCP_PROGRESS_METHOD_V01 = "item/mcpToolCall/progress";

// One observer per invocation. Progress is advisory. Never retain tool messages,
// arguments or results, and never manufacture a lifecycle or approval event.
export class CodexMcpProgressObserverV01 {
  private readonly active = new Map<string, boolean>();
  private emitted = 0;

  item(item: Record<string, unknown>, completed: boolean): void {
    const id = requiredOpaqueIdV01(item.id, "codex_item_id_invalid");
    if (completed) this.active.delete(id);
    else if (item.type === "mcpToolCall" && item.status === "inProgress" && !this.active.has(id))
      this.active.set(id, false);
  }

  progress(
    value: Record<string, unknown>,
    owner: { threadId: string | null; turnId: string | null; terminal: boolean },
    allowed: readonly string[],
  ): "mcp_tool_progress" | null {
    if (!allowed.includes(MCP_PROGRESS_METHOD_V01))
      throw new CodexProtocolErrorV01("codex_notification_method_unsupported");
    const id = requiredOpaqueIdV01(value.itemId, "codex_mcp_progress_invalid");
    if (!owner.threadId || !owner.turnId || owner.terminal ||
        value.threadId !== owner.threadId || value.turnId !== owner.turnId ||
        typeof value.message !== "string" || !this.active.has(id))
      throw new CodexProtocolErrorV01("codex_mcp_progress_invalid");
    // Keep room for terminal and approval events in the finite recorder.
    if (this.active.get(id) || this.emitted >= 8) return null;
    this.active.set(id, true);
    this.emitted++;
    return "mcp_tool_progress";
  }
}

function assertOrdinaryAccount(account: Record<string, unknown>): void {
  if (account.account === null && account.requiresOpenaiAuth === true)
    throw new CodexCapabilityErrorV01("codex_not_authenticated");
  if (account.account === null || typeof account.account !== "object")
    throw new CodexCapabilityErrorV01("codex_account_state_unsupported");
  if (account.requiresOpenaiAuth !== true ||
      objectV01(account.account, "codex_account_response_invalid").type !== "chatgpt")
    throw new CodexCapabilityErrorV01("codex_ordinary_chatgpt_account_required");
}

function assertOrdinaryAuthMethod(status: Record<string, unknown>): void {
  // Several credential kinds can project the same ChatGPT account.
  if (status.authMethod !== "chatgpt" || status.requiresOpenaiAuth !== true || status.authToken !== null)
    throw new CodexCapabilityErrorV01("codex_ordinary_chatgpt_auth_required");
}

// This gate only constrains an otherwise authorized ordinary launch. Keep
// the pre-existing startup contract explicit, never a fallback for new builds.
export function prepareCodexOrdinaryStartupV01(
  artifact: Parameters<typeof codexOrdinaryStartupPolicyV01>[0],
  environment: Readonly<Record<string, string | undefined>>,
  sandbox: CodexAppServerSandboxProjectionV01["thread_sandbox"],
) {
  const policy = codexOrdinaryStartupPolicyV01(artifact);
  if (policy === "legacy") return null;
  if (!policy) throw new CodexProtocolErrorV01("codex_ordinary_runtime_mismatch");
  const version = artifact.version;
  const drift = () => new CodexProtocolErrorV01("codex_ordinary_startup_policy_drift");
  const home = environment.CODEX_HOME ?? (environment.HOME && path.join(environment.HOME, ".codex"));
  if (!home || !path.isAbsolute(home) || path.normalize(home) !== home ||
      (environment.CODEX_SQLITE_HOME != null && environment.CODEX_SQLITE_HOME !== home)) throw drift();
  const write = sandbox === "workspace-write";
  let disabled = false;
  let routing = false;
  let sealed = false;
  let verified = false;

  function checkPolicy(config: Record<string, unknown>, requirements: Record<string, unknown>, workspace?: string) {
    const features = objectV01(config.features, "codex_features_invalid");
    const allowed = (list: unknown, value: string) => list == null || (Array.isArray(list) && list.includes(value));
    const empty = (value: unknown) => value == null || (isObjectV01(value) && !Object.keys(value).length);
    const base = (url: unknown) => url == null || url === "https://chatgpt.com/backend-api/" || url === "https://chatgpt.com/backend-api";
    // The reviewed macOS default is File. Never force a different backend
    // over an existing setting, including a managed override.
    if ((config.cli_auth_credentials_store ?? "file") !== "file" ||
        (requirements.cliAuthCredentialsStore ?? "file") !== "file" ||
        config.sqlite_home != null || requirements.sqliteHome != null ||
        config.forced_login_method !== "chatgpt" || config.model_provider !== "openai" ||
        (requirements.modelProvider ?? "openai") !== "openai" || !allowed(requirements.allowedModelProviders, "openai") ||
        !base(config.chatgpt_base_url) || !base(requirements.chatgptBaseUrl) || config.openai_base_url != null ||
        !empty(config.model_providers) || !empty(requirements.modelProviders) ||
        features.background_paginated_rollout_migration !== false || features.rollout_image_blobs !== false) throw drift();
    const restriction = config.forced_chatgpt_workspace_id;
    if (workspace && restriction != null && restriction !== workspace && !allowed(restriction, workspace)) throw drift();
    const required = requirements.featureRequirements == null ? {} : objectV01(requirements.featureRequirements, "codex_features_invalid");
    for (const key of ["use_agent_identity", "secret_auth_storage", "chatgpt_account_switching",
      "background_paginated_rollout_migration", "rollout_image_blobs"]) {
      if ((features[key] ?? false) !== false || (required[key] ?? false) !== false) throw drift();
    }
    if ((requirements.allowLocal ?? true) !== true ||
        !allowed(requirements.allowedApprovalPolicies, "on-request") || !allowed(requirements.allowedApprovalsReviewers, "user") ||
        !allowed(requirements.allowedSandboxModes, sandbox) || requirements.allowedPermissionProfiles != null ||
        (config.approval_policy ?? "on-request") !== "on-request" || (config.approvals_reviewer ?? "user") !== "user" ||
        config.default_permissions != null || requirements.defaultPermissions != null ||
        !empty(config.hooks) || requirements.hooks != null || requirements.network != null || requirements.autoReview != null ||
        (config.sandbox_mode != null && config.sandbox_mode !== sandbox && config.sandbox_mode !== "workspace-write")) throw drift();
    if (write) {
      const settings = objectV01(config.sandbox_workspace_write, "codex_workspace_settings_invalid");
      if (settings.network_access !== false || settings.exclude_tmpdir_env_var !== true || settings.exclude_slash_tmp !== true ||
          !Array.isArray(settings.writable_roots) || settings.writable_roots.length) throw drift();
    }
  }
  return {
    // The stable connection strips command additionalPermissions in this
    // build. Request the full envelope, with no session-wide grant.
    capabilities: { experimentalApi: true, optOutNotificationMethods: ["thread/readState/changed"] },
    // This child-only switch prevents restoration of a saved preference
    // after the initial disabled snapshot.
    environment: { CODEX_INTERNAL_APP_SERVER_REMOTE_CONTROL_DISABLED: "1" },
    args: [
      "-c", 'model_provider="openai"',
      "-c", "features.background_paginated_rollout_migration=false",
      "--disable", "rollout_image_blobs",
      ...(write ? ["-c", "sandbox_workspace_write.exclude_tmpdir_env_var=true",
        "-c", "sandbox_workspace_write.exclude_slash_tmp=true"] : []),
      ...CODEX_0180_SERVER_ARGS_V01,
    ],
    notify(method: string, params: unknown, responses: number) {
      if (sealed || responses < 1 || routing) throw drift();
      if (method === CODEX_REMOTE_STATUS_V01 && !disabled && responses === 1 &&
          reviewCodexProbeNotificationV01(method, params, "startup")?.reason === "accepted") {
        disabled = true;
      } else if (disabled && method === "account/updated" && isObjectV01(params) &&
                 params.authMode === "chatgpt" && params.reason === "workspaceRoutingReady") {
        routing = true;
      } else throw drift();
    },
    async verify(
      transport: Pick<CodexStdioJsonRpcTransportV01, "request" | "settleNotifications" | "failure">,
      cwd: string,
      runId: string,
      resume: Pick<NativeHostResumeBindingV01, "account_binding"> | null,
      initialized: Record<string, unknown>,
    ): Promise<NativeHostAccountBindingV01> {
      if (sealed || initialized.platformFamily !== "unix" || initialized.platformOs !== "macos" ||
          initialized.codexHome !== home) throw drift();
      const expected = resume?.account_binding;
      if (resume && !expected) throw new CodexProtocolErrorV01("codex_ordinary_account_binding_missing");
      let owner: string | undefined;
      let route: string | undefined;
      const readAccount = async () => {
        const account = objectV01(await transport.request("account/read", { refreshToken: false }), "codex_account_response_invalid");
        assertOrdinaryAccount(account);
        if (!disabled || transport.failure) throw drift();
        // Neither email nor plan identifies the owner. Bind the storage root
        // to this run without persisting its path or any account fields.
        const id = account.userId;
        if (typeof id !== "string" || !id.trim())
          throw new CodexProtocolErrorV01("codex_ordinary_account_unconfirmed");
        const identity = codexRollingFingerprintV01({ runId, userId: id, home });
        if (expected && identity !== expected.host_owner_fingerprint)
          throw new CodexProtocolErrorV01("codex_ordinary_account_mismatch");
        const observed = account.workspaceRouting;
        if (observed != null && (!isObjectV01(observed) || typeof observed.chatgptAccountId !== "string" ||
            !observed.chatgptAccountId.trim() || observed.backendOrigin !== "https://chatgpt.com" ||
            !["us", "us_cr", "NO_CONSTRAINT"].some(value => value === observed.accountRoutingOverride))) throw drift();
        const destination = observed == null ? undefined :
          codexRollingFingerprintV01({ runId, owner: identity, workspaceRouting: observed });
        if (expected && destination && destination !== expected.host_route_fingerprint)
          throw new CodexProtocolErrorV01("codex_ordinary_account_mismatch");
        if ((owner && identity !== owner) || (route && route !== destination)) throw drift();
        owner = identity;
        route = destination;
        return observed?.chatgptAccountId as string | undefined;
      };
      const check = async () => {
        const workspace = await readAccount();
        const response = objectV01(await transport.request("config/read", { cwd, includeLayers: false }), "codex_config_response_invalid");
        const rules = objectV01(await transport.request("configRequirements/read", undefined), "codex_requirements_invalid");
        assertCodexChatGptLoginRequirementsV01(rules);
        checkPolicy(objectV01(response.config, "codex_config_invalid"), objectV01(rules.requirements, "codex_requirements_invalid"), workspace);
        await transport.settleNotifications();
        if (transport.failure) throw transport.failure;
      };
      await check();
      sealed = true;
      if (routing) await check();
      if (!owner || !route) throw new CodexProtocolErrorV01("codex_ordinary_account_unconfirmed");
      // Even with both flags false, AuthManager can proactively refresh.
      // Recheck the same principal and route before any thread operation.
      assertOrdinaryAuthMethod(objectV01(await transport.request("getAuthStatus", {
        includeToken: false, refreshToken: false,
      }), "codex_auth_status_response_invalid"));
      await readAccount();
      await transport.settleNotifications();
      if (transport.failure) throw transport.failure;
      verified = true;
      return { host_owner_fingerprint: owner, host_route_fingerprint: route };
    },
    assertPersistentThread(thread: Record<string, unknown>, loaded: boolean) {
      if (!verified || thread.ephemeral !== false || thread.cliVersion !== version || !stringV01(thread.cwd) ||
          !stringV01(thread.sessionId)) throw drift();
      // A disk-only read can omit the environment. A loaded thread must
      // confirm the local environment, including its own workspace roots.
      const envs = thread.environments;
      if (!loaded && envs == null) return;
      if (!Array.isArray(envs) || envs.length !== 1 || !isObjectV01(envs[0]) ||
          envs[0].environmentId !== "local" || envs[0].cwd !== thread.cwd ||
          !Array.isArray(envs[0].runtimeWorkspaceRoots) || envs[0].runtimeWorkspaceRoots.length !== 1 ||
          envs[0].runtimeWorkspaceRoots[0] !== thread.cwd) throw drift();
    },
    approvalOptions(method: string, source: Record<string, unknown>): NativeHostApprovalRequestV01["available_decisions"] {
      // 0.180.0 accepts environment-specific paths. Only admit the native
      // absolute form here. The common adapter then checks physical containment.
      const local = (p: unknown) => typeof p === "string" && path.posix.isAbsolute(p);
      if (!verified || (source.environmentId != null && source.environmentId !== "local") ||
          source.additionalPermissions != null || source.networkApprovalContext != null || source.grantRoot != null)
        throw drift();
      if (method === "item/commandExecution/requestApproval") {
        const offered = source.availableDecisions;
        if (!local(source.cwd) || !stringV01(source.command) || !Array.isArray(offered) ||
            !offered.includes("accept") || !offered.includes("cancel")) throw drift();
        if (!offered.includes("decline")) return ["approve_once", "cancel_run"];
      } else if (method === "item/permissions/requestApproval") {
        const grants = objectV01(source.permissions, "codex_permission_profile_invalid");
        const fs = objectV01(grants.fileSystem, "codex_permission_profile_invalid");
        if (!local(source.cwd) || grants.network != null || fs.globScanMaxDepth != null) throw drift();
        // The existing turn-only response can represent literal read/write
        // lists. Refuse special, glob, deny or conflicting entry semantics.
        const paths = new Set<string>();
        for (const mode of ["read", "write"]) {
          const values = fs[mode] ?? [];
          if (!Array.isArray(values) || values.length > 128 || !values.every(local) ||
              (!write && mode === "write" && values.length)) throw drift();
          for (const value of values) paths.add(mode + ":" + value);
        }
        if (!paths.size || (fs.entries != null && (!Array.isArray(fs.entries) ||
            fs.entries.length !== paths.size || !fs.entries.every(entry =>
              isObjectV01(entry) && isObjectV01(entry.path) && entry.path.type === "path" &&
              typeof entry.access === "string" && typeof entry.path.path === "string" &&
              paths.delete(entry.access + ":" + entry.path.path))))) throw drift();
      } else if (!write || method !== "item/fileChange/requestApproval") throw drift();
      return ["approve_once", "decline", "cancel_run"];
    },
    assertPermissions(response: Record<string, unknown>, cwd: string) {
      const policy = objectV01(response.sandbox, "codex_ordinary_sandbox_mismatch");
      const profile = response.activePermissionProfile;
      const roots = response.runtimeWorkspaceRoots;
      if (!verified || response.cwd !== cwd || !Array.isArray(roots) || roots.length !== 1 || roots[0] !== cwd ||
          (profile != null && (!isObjectV01(profile) || profile.extends != null || profile.id !== (write ? ":workspace" : ":read-only"))) ||
          policy.type !== (write ? "workspaceWrite" : "readOnly") || policy.networkAccess !== false) throw drift();
      if (write && (policy.excludeTmpdirEnvVar !== true || policy.excludeSlashTmp !== true ||
          !Array.isArray(policy.writableRoots) || policy.writableRoots.some(root => root !== cwd))) throw drift();
      if (!write && policy.writableRoots != null) throw drift();
    },
  };
}

function assertCandidateConfigIsolation(effective: Record<string, unknown>) {
  if ((effective.model_providers != null && (!isObjectV01(effective.model_providers) || Object.keys(effective.model_providers).length !== 0)) ||
      effective.sqlite_home != null)
    throw new CodexProtocolErrorV01("codex_candidate_canary_config_policy_changed");
}

function matchesCandidateModel(response: Record<string, unknown>, thread: Record<string, unknown>, model: string, effort: string | null) {
  return response.model === model && response.reasoningEffort === effort &&
    (thread.model == null || thread.model === model) &&
    (thread.reasoningEffort == null || thread.reasoningEffort === effort);
}

type NativeReview = ReturnType<typeof prepareCodexFirstNativeReviewV01>;
type AccountObservation = { account: unknown; status: unknown; requirements: unknown; configuration: unknown };

function firstNativeDrift() {
  return new CodexProtocolErrorV01("codex_candidate_canary_runtime_policy_drift");
}

// Both the offline review and the adapter use the same ordered startup checks.
// Keep the fresh browser identity digest in this invocation only.
class FirstNativeStartup {
  private browserAccount?: string;
  private disabled = false;
  private routing = false;
  private sealed = false;
  constructor(readonly review: NativeReview) {
    const { review_fingerprint, ...material } = review;
    if (review.launch_authorized !== false || review.qualified !== false ||
        codexRollingFingerprintV01(material) !== review_fingerprint ||
        codexRollingFingerprintV01(review.profile) !== review.profile_fingerprint) throw firstNativeDrift();
  }

  notify(method: string, params: unknown, responses: number) {
    if (this.sealed || responses < 1 || this.routing) throw firstNativeDrift();
    if (method === CODEX_REMOTE_STATUS_V01 && !this.disabled && responses === 1 &&
        reviewCodexProbeNotificationV01(method, params, "startup")?.reason === "accepted") {
      this.disabled = true;
    } else if (method === "account/updated" && isObjectV01(params) && params.authMode === "chatgpt" &&
               params.reason === "workspaceRoutingReady") {
      this.routing = true;
    } else throw firstNativeDrift();
  }

  account(value: unknown) {
    const account = objectV01(value, "codex_account_response_invalid");
    assertOrdinaryAccount(account);
    const routing = objectV01(account.workspaceRouting, "codex_candidate_workspace_unknown");
    if (typeof account.userId !== "string" || !account.userId.trim() ||
        typeof routing.chatgptAccountId !== "string" || !routing.chatgptAccountId.trim() ||
        typeof routing.backendOrigin !== "string" || !URL.canParse(routing.backendOrigin) ||
        new URL(routing.backendOrigin).protocol !== "https:" || new URL(routing.backendOrigin).origin !== routing.backendOrigin ||
        !["us", "us_cr", "NO_CONSTRAINT"].some(v => v === routing.accountRoutingOverride))
      throw firstNativeDrift();
    const observed = codexRollingFingerprintV01({ userId: account.userId, workspaceRouting: routing });
    if (this.review.account_scope_fingerprint === FRESH_PERSONAL_SCOPE) {
      this.browserAccount = pinBrowserAccount(this.browserAccount, observed,
        objectV01(account.account, "codex_account_response_invalid").planType, routing.backendOrigin);
    } else if (observed !== this.review.account_scope_fingerprint) throw firstNativeDrift();
  }

  configuration(value: unknown) {
    const { model, effort } = this.review.profile;
    assertCodexFirstNativePolicyV01(objectV01(value, "codex_config_response_invalid"), model, effort);
  }

  policy(configuration: unknown, requirements: unknown) {
    assertCodexChatGptLoginRequirementsV01(requirements);
    return codexRollingFingerprintV01({ requirements, configuration });
  }

  // No await between ending the initial reads and deciding whether to read again.
  seal(): boolean {
    this.sealed = true;
    return this.routing;
  }

  thread(value: unknown) {
    const { profile, version } = this.review;
    const r = objectV01(value, "codex_thread_start_response_invalid");
    const thread = objectV01(r.thread, "codex_thread_start_binding_invalid");
    if (!this.sealed || !matchesCandidateModel(r, thread, profile.model, profile.effort) ||
        thread.cliVersion !== version || r.modelProvider !== "openai" || thread.modelProvider !== "openai" ||
        r.approvalPolicy !== "never" || r.approvalsReviewer !== "user" || !isObjectV01(r.sandbox) ||
        r.sandbox.type !== "readOnly" || r.sandbox.networkAccess !== false || r.activePermissionProfile != null ||
        !Array.isArray(r.instructionSources) || r.instructionSources.length !== 0 ||
        thread.ephemeral !== true || !Array.isArray(thread.turns) || thread.turns.length !== 0)
      throw new CodexProtocolErrorV01("codex_candidate_canary_thread_policy_changed");
  }
}

/** Evaluate observations only. Never issue a launch binding. */
export function rehearseCodexFirstNativeStartupV01(review: NativeReview, input: {
  initial: AccountObservation;
  notifications: readonly { method: string; params: unknown }[];
  after_routing?: AccountObservation;
  thread_start_response: unknown;
}): void {
  const startup = new FirstNativeStartup(review);
  for (const event of input.notifications) startup.notify(event.method, event.params, 1);
  function check(observed: AccountObservation) {
    startup.account(observed.account);
    assertOrdinaryAuthMethod(objectV01(observed.status, "codex_auth_status_response_invalid"));
    startup.configuration(observed.configuration);
    return startup.policy(observed.configuration, observed.requirements);
  }
  const policy = check(input.initial);
  if (startup.seal() !== Boolean(input.after_routing) ||
      (input.after_routing && check(input.after_routing) !== policy)) throw firstNativeDrift();
  startup.thread(input.thread_start_response);
}

class CodexAppServerInvocationV01 {
  private readonly mcpProgress = new CodexMcpProgressObserverV01();
  readonly public: NativeHostInvocationV01;
  private readonly resultDeferred = deferredV01<NativeHostResultV01>();
  private readonly settledDeferred = deferredV01<void>();
  private readonly terminalDeferred = deferredV01<CodexTurnTerminalV01>();
  private readonly stopSignal = deferredV01<void>();
  private resumeApprovals: DeferredV01<boolean> | null = null;
  private resumeApprovalObserved = false;
  // Persisted refs identify what to look up. Only a validated live resume
  // reply identifies a turn that this transport may interrupt.
  private resumedTurn: "active" | "terminal" | null = null;
  private readonly now: () => string;
  private readonly startedAt: string;
  private transport: CodexStdioJsonRpcTransportV01 | null = null;
  private isolatedPreflightSession: CodexIsolatedAuthenticatedPreflightSessionV01 | null =
    null;
  private stopPromise: Promise<void> | null = null;
  private stopRequest: NativeHostStopRequestV01 | null = null;
  private threadId: string | null = null;
  private sessionId: string | null = null;
  private turnId: string | null = null;
  private connectionRef: ExternalRefV01 | null = null;
  private threadRef: ExternalRefV01 | null = null;
  private sessionRef: ExternalRefV01 | null = null;
  private turnRef: ExternalRefV01 | null = null;
  private cliVersion = "unknown";
  private threadStartSent = false;
  private turnStartSent = false;
  private packetDeliveryInitiated = false;
  private terminalObserved: CodexTurnTerminalV01 | null = null;
  private resultAdmissionDiagnostic: CodexResultAdmissionDiagnosticV01 | undefined;
  private failedTerminalDiagnostic: CodexFailedTerminalDiagnosticV01 | undefined;
  private failedTerminalDiagnosticCaptureFailure: "projection_failed" | undefined;
  private incidentMessageCaptureStatus: CodexAppServerAdapterObservationV01["incident_message_capture_status"];
  private readonly incidentMessageHook: CodexAppServerAdapterOptionsV01["incident_message"];
  private cleanupSettled = false;
  private fatalError: Error | null = null;
  private isolatedAuthObservation: CodexIsolatedAuthObservationV01 | null =
    null;
  private isolatedObservedModelConfigurationFingerprint: string | null = null;
  private isolatedObservedModelId: string | null = null;
  private isolatedObservedReasoningEffort: string | null = null;
  private isolatedInstructionSourcesObservedEmpty = false;
  private qualifiedRuntimeSelection = CURRENT_PINNED_ORDINARY_RUNTIME_V01;
  private managedRuntimeSelection: CodexManagedRuntimeSelectionV01 | null = null;
  private managedRuntimeRoot: string | null = null;
  private firstStartup?: FirstNativeStartup;
  private ordinaryStartup?: ReturnType<typeof prepareCodexOrdinaryStartupV01>;
  private candidateCanary: ReturnType<typeof consumeCodexCandidateCanaryV01> | null = null;
  private scopedLaunch: ScopedCodexLaunchV01 | null = null;
  private readonly sandboxProjection: CodexAppServerSandboxProjectionV01;
  private readonly observedCommands: NativeHostObservedCommandV01[] = [];
  private readonly observedChangedFiles: NativeHostChangedFileV01[] = [];
  private readonly observedActions: string[] = [];
  private readonly completedMessageFingerprints = new Map<string, string>();
  private readonly reviewedCommandItems = new Set<string>();
  private readonly activeServerRequests = new Map<
    string,
    ActiveCodexServerRequestV01
  >();
  private readonly recentResolvedServerRequests = new Map<
    string,
    ResolvedCodexServerRequestV01
  >();

  constructor(
    private readonly request: NativeHostRequestV01,
    private readonly control: NativeHostInvocationControlV01,
    private readonly options: CodexAppServerAdapterOptionsV01,
  ) {
    this.incidentMessageHook = options.incident_message;
    this.sandboxProjection = options.isolated_authenticated_execution
      ? {
          thread_sandbox: "workspace-write",
          turn_sandbox_policy: {
            type: "workspaceWrite",
            writableRoots: [request.root_scope.canonical_root],
            networkAccess: false,
            excludeTmpdirEnvVar: true,
            excludeSlashTmp: true,
          },
        }
      : projectCodexAppServerSandboxV01(request);
    this.now = options.now ?? (() => new Date().toISOString());
    this.startedAt = this.now();
    this.public = {
      result: this.resultDeferred.promise,
      settled: this.settledDeferred.promise,
      request_stop: (stopRequest) => this.requestStop(stopRequest),
    };
    this.observe("invocation_created");
    void this.execute().catch((error: unknown) => {
      this.resultDeferred.reject(asErrorV01(error));
      this.settledDeferred.reject(asErrorV01(error));
    });
  }

  private get executionRoot(): string {
    return this.options.scoped_task ? readCodexScopedSnapshotV01(this.options.scoped_task).root : this.request.root_scope.canonical_root;
  }

  private async execute(): Promise<void> {
    let cleanupError: Error | null = null;
    // A failed local preflight cannot settle an earlier remote turn.
    const resume = this.options.isolated_authenticated_execution ? null : this.control.resume_binding;
    let resumePhase: "none" | "binding" | "bound" = resume ? "binding" : "none";
    const cancelCanary = () => { void this.requestStop({ reason: "cancellation_requested" }).catch(() => undefined); };
    if (this.options.candidate_canary) this.control.cancellation_signal.addEventListener("abort", cancelCanary, { once: true });
    const canaryTimeout = this.options.candidate_canary
      ? setTimeout(() => { void this.requestStop({ reason: "timeout" }).catch(() => undefined); }, this.control.timeout_ms)
      : null;
    try {
      this.assertResumeNotStopped();
      await this.startTransport();
      this.assertResumeNotStopped();
      await this.initializeAndCheckAccount();
      this.requireIsolatedExternalExecutionAuthorization();
      if (this.candidateCanary && (this.fatalError || this.stopRequest || this.control.cancellation_signal.aborted))
        throw this.fatalError ?? new CodexProtocolErrorV01("codex_candidate_canary_stopped_before_thread");
      if (this.control.resume_binding) {
        await this.resumeKnownTurn();
        resumePhase = "bound";
      } else await this.startNewThreadAndTurn();

      const terminalOrDisconnect = await Promise.race([
        this.terminalDeferred.promise.then((terminal) => ({
          kind: "terminal" as const,
          terminal,
        })),
        this.transport!.closed.then((closed) => ({
          kind: "disconnect" as const,
          closed,
        })),
      ]);
      // JSONL dispatch deliberately avoids blocking the stdout reader. Settle
      // every notification already admitted from the same stdout batch before
      // accepting its terminal message, so an earlier path or identity failure
      // cannot race a later turn/completed notification into a receipt.
      await this.transport!.settleNotifications();
      // Cancellation owns a stronger exact-request settlement boundary than
      // the transport's already-admitted notification set. A delayed
      // serverRequest/resolved notification may arrive after turn/completed;
      // keep terminal completion behind the stop owner until that exact
      // approval resolution reaches its durable lifecycle sink.
      if (this.stopPromise) await this.stopPromise;
      if (this.transport!.failure) throw this.transport!.failure;
      if (terminalOrDisconnect.kind === "disconnect") {
        if (this.terminalObserved) {
          await this.finishFromTerminal(this.terminalObserved);
          return;
        }
        throw this.reconciliationError("codex_transport_disconnected");
      }
      this.terminalObserved = terminalOrDisconnect.terminal;
      await this.finishFromTerminal(terminalOrDisconnect.terminal);
    } catch (error) {
      // A failed read or resume says nothing about the original turn's outcome.
      // Even a batched terminal notification needs a valid binding first.
      if (resume && resumePhase === "binding") {
        // Keep the saved refs even when account admission ended before read.
        // Do not install the wire IDs or confer interrupt authority here.
        this.threadRef = resume.host_thread_ref;
        this.sessionRef = resume.host_session_ref;
        this.turnRef = resume.host_turn_ref;
      }
      const cause = asErrorV01(error);
      const unconfirmedResume =
        resumePhase === "binding" || (resumePhase === "bound" && !this.terminalObserved);
      const normalized = unconfirmedResume
        ? this.reconciliationError(
            this.resumeStopUnconfirmed() ? "codex_resume_stop_unconfirmed" : publicErrorCodeV01(cause),
          )
        : cause;
      this.fatalError = normalized;
      if (normalized instanceof NativeHostReconciliationRequiredErrorV01) {
        await this.reportLifecycle({
          event_kind: "reconciliation_required",
          state: "paused",
          coverage: "observed",
          host_refs: this.currentHostRefs(),
          bounded_metadata: { reason: normalized.code },
        }).catch(() => undefined);
        this.resultDeferred.reject(normalized);
      } else if (
        isCapabilityUnavailableV01(normalized) &&
        !this.threadStartSent
      ) {
        this.resultDeferred.resolve(
          this.buildBoundaryResult(
            "unavailable",
            publicErrorCodeV01(normalized),
          ),
        );
      } else if (this.terminalObserved) {
        // The host turn is definitely terminal. A malformed or missing bounded
        // result is a truthful failed completion, not an indeterminate live run.
        this.resultDeferred.resolve(
          this.buildBoundaryResult("failed", publicErrorCodeV01(normalized)),
        );
      } else if (this.threadStartSent || this.turnStartSent) {
        const reconciliation = this.reconciliationError(
          publicErrorCodeV01(normalized),
        );
        await this.reportLifecycle({
          event_kind: "reconciliation_required",
          state: "paused",
          coverage: "observed",
          host_refs: this.currentHostRefs(),
          bounded_metadata: { reason: reconciliation.code },
        }).catch(() => undefined);
        this.resultDeferred.reject(reconciliation);
      } else {
        this.resultDeferred.resolve(
          this.buildBoundaryResult("failed", publicErrorCodeV01(normalized)),
        );
      }
    } finally {
      if (canaryTimeout) clearTimeout(canaryTimeout);
      if (this.options.candidate_canary) this.control.cancellation_signal.removeEventListener("abort", cancelCanary);
      try {
        await this.cleanupTransport();
      } catch (error) {
        cleanupError = asErrorV01(error);
        this.observe(
          "settlement_failed",
          publicCleanupDiagnosticCodeV01(cleanupError),
        );
      }
      try {
        this.options.isolated_authenticated_execution?.cleanupV01();
        if (!cleanupError) this.candidateCanary?.cleanup();
      } catch (error) {
        cleanupError ??= asErrorV01(error);
        this.observe(
          "settlement_failed",
          publicCleanupDiagnosticCodeV01(asErrorV01(error)),
        );
      }
      if (!cleanupError && this.options.scoped_task) settleCodexScopedTaskV01(this.options.scoped_task);
      this.cleanupSettled = cleanupError === null;
      // Observe only after finite cleanup. A general observer exception still
      // refuses settlement, but cannot replace the original result refusal or
      // prevent an attempt to report settled. Recorder I/O policy is unchanged.
      let admissionObserverError: Error | null = null;
      if (this.resultAdmissionDiagnostic) {
        try { this.observe("result_admission_rejected"); }
        catch (error) { admissionObserverError = asErrorV01(error); }
      }
      this.observe("settled");
      if (admissionObserverError) throw admissionObserverError;
      if (cleanupError) this.settledDeferred.reject(cleanupError);
      else this.settledDeferred.resolve();
    }
  }

  private async startTransport(): Promise<void> {
    const isolatedOwner = this.options.isolated_authenticated_execution;
    if (this.options.candidate_canary) {
      // Semantics come from the implemented qualified profile. The candidate
      // artifact never enters qualified selection, managed-store, or LKG state.
      assertCurrentCodexQualifiedRuntimeSelectionV01(this.qualifiedRuntimeSelection);
      assertCodexAppServerCompatibilityImplementedV01(this.qualifiedRuntimeSelection);
      this.candidateCanary = consumeCodexCandidateCanaryV01(this.options.candidate_canary);
      this.scopedLaunch = this.candidateCanary.native_auth ?? null;
      if (this.candidateCanary.first_review) {
        if (this.candidateCanary.synthetic === !!this.candidateCanary.assert_live || this.scopedLaunch ||
            (!this.candidateCanary.synthetic && this.candidateCanary.first_review.account_scope_fingerprint !== FRESH_PERSONAL_SCOPE))
          throw firstNativeDrift();
        this.firstStartup = new FirstNativeStartup(this.candidateCanary.first_review);
      }
      if (this.candidateCanary.profile_fingerprint !== this.qualifiedRuntimeSelection.compatibility_profile.fingerprint)
        throw new Error("codex_candidate_canary_profile_changed");
      this.transport = new CodexStdioJsonRpcTransportV01({
        ...this.candidateCanary, cwd: this.options.candidate_canary.execution_root,
        onNotification: (method, params) => this.onNotification(method, params),
        onServerRequest: (id, method, params) => this.onServerRequest(id, method, params),
      });
      await this.transport.started;
    } else if (isolatedOwner) {
      assertCodexAppServerCompatibilityImplementedV01(
        this.qualifiedRuntimeSelection,
      );
      assertSourceOwnedCodexIsolatedExecutionOwnerV01(isolatedOwner);
      if (this.control.resume_binding) {
        throw new CodexIsolatedAuthProjectionErrorV01(
          "codex_isolated_auth_resume_refused",
        );
      }
      isolatedOwner.assertRepositoryRootV01(
        this.request.root_scope.canonical_root,
      );
      const preflight = await isolatedOwner.startAuthenticatedPreflightV01();
      if (
        preflight.projection_fingerprint !==
          isolatedOwner.projection.integrity.fingerprint ||
        !/^sha256:[a-f0-9]{64}$/u.test(preflight.child_identity_fingerprint)
      )
        throw new CodexIsolatedAuthProjectionErrorV01(
          "codex_isolated_auth_spawn_binding_mismatch",
        );
      this.isolatedPreflightSession = preflight;
      bindPrivatePreflightHandlersV01({
        session: preflight,
        owner: isolatedOwner,
        onNotification: (method, params) => this.onNotification(method, params),
        onServerRequest: (id, method, params) =>
          this.onServerRequest(id, method, params),
      });
    } else {
      if (
        !this.options.launch && !this.options.scoped_task &&
        process.env.AUGNES_CANONICAL_TEST_MODE !== "1"
      ) {
        await ensurePinnedCodexManagedRuntimeV01({
          root: managedRootFromEnvironmentV01(process.env),
          environment: process.env,
        });
      }
      const launch =
        this.options.launch ?? resolveDefaultCodexAppServerLaunchV01(process.env, undefined,
          !!this.options.scoped_task && selectPinnedCodexQualifiedRuntimeV01().artifact.version === CODEX_SCOPED_CODE_MODE_HOST_V01.version);
      const selectedRuntime = launch.qualified_runtime_selection ??
        selectPinnedCodexQualifiedRuntimeV01({ lane: "ordinary_chatgpt_auth" });
      assertCurrentCodexQualifiedRuntimeSelectionV01(selectedRuntime);
      assertCodexAppServerCompatibilityImplementedV01(selectedRuntime);
      if (this.options.scoped_task) {
        // Custom transport is solely an existing credential-free fixture seam.
        const fixture = launch.command === process.execPath && launch.prefix_args?.length === 1 &&
          launch.prefix_args[0] === path.join(process.cwd(), "scripts/fixtures/fake-codex-app-server.mjs");
        if (this.options.launch && !(launch.environment?.NODE_ENV === "test" && fixture))
          throw new Error("codex_scoped_unmanaged_launch_refused");
        // An ordinary pin change must not consume a one-shot scope on an unsupported build.
        assertCodexScopedRuntimeArtifactV01(selectedRuntime.artifact);
        await consumeScopedCodexTaskV01(this.options.scoped_task, this.request);
        const prepare = fixture ? projectScopedCodexLaunchV01 : prepareScopedCodexLaunchV01;
        this.scopedLaunch = prepare(this.options.scoped_task,
          launch.environment ?? boundedCodexChildEnvironmentV01(process.env, false), selectedRuntime.artifact);
        if (this.control.cancellation_signal.aborted) throw new Error("codex_scoped_cancelled_before_spawn");
      }
      if (launch.production_runtime_identity) {
        assertCodexProductionRuntimeIdentityUnchangedV01(
          launch.production_runtime_identity,
        );
        if (
          launch.command !==
            launch.production_runtime_identity.canonical_native_executable ||
          canonicalizeProtocolValueV01(selectedRuntime) !==
            canonicalizeProtocolValueV01(
              launch.production_runtime_identity.qualified_runtime_selection,
            )
        ) {
          throw new CodexProductionRuntimeErrorV01(
            "codex_production_runtime_identity_changed",
          );
        }
      }
      this.qualifiedRuntimeSelection = selectedRuntime;
      this.managedRuntimeSelection =
        launch.production_runtime_identity?.managed_runtime_selection ?? null;
      this.managedRuntimeRoot =
        launch.production_runtime_identity?.managed_runtime_root ?? null;
      if (launch.production_runtime_identity && this.scopedLaunch?.code_mode_profile_fingerprint &&
          this.managedRuntimeSelection?.scoped_code_mode?.profile_fingerprint !== this.scopedLaunch.code_mode_profile_fingerprint)
        throw new Error("codex_scoped_code_mode_artifact_binding_mismatch");
      // The managed runtime may have finished preparing after a local stop.
      this.assertResumeNotStopped();
      const environment = launch.environment ?? boundedCodexChildEnvironmentV01(process.env, false);
      if (!this.scopedLaunch) this.ordinaryStartup = prepareCodexOrdinaryStartupV01(
        selectedRuntime.artifact, environment, this.sandboxProjection.thread_sandbox,
      );
      this.transport = new CodexStdioJsonRpcTransportV01({
        command: launch.command,
        args: [...(launch.prefix_args ?? []), ...(this.scopedLaunch?.args ?? []),
          ...(this.ordinaryStartup?.args ?? ["app-server", "--stdio"])],
        cwd: this.executionRoot,
        environment: this.ordinaryStartup ? { ...environment, ...this.ordinaryStartup.environment } : environment,
        onNotification: (method, params) => this.onNotification(method, params),
        onServerRequest: (id, method, params) =>
          this.onServerRequest(id, method, params),
      });
      await this.transport.started;
    }
    const observedAt = this.now();
    this.connectionRef = externalRefV01(
      "host_connection",
      `connection:${randomUUID()}`,
      observedAt,
      "direct_local_observation",
    );
    await this.reportLifecycle({
      event_kind: "process_started",
      state: "starting",
      coverage: "observed",
      host_refs: [this.connectionRef],
      bounded_metadata: { transport: "stdio_jsonl", experimental_api: Boolean(this.scopedLaunch || this.ordinaryStartup) },
    });
    this.observe("spawned");
  }

  private async initializeAndCheckAccount(): Promise<void> {
    let accountBinding: NativeHostAccountBindingV01 | undefined;
    const isolatedPreflight = this.isolatedPreflightSession;
    const isolatedOwner = this.options.isolated_authenticated_execution;
    if (isolatedOwner) {
      if (!isolatedPreflight)
        throw new CodexIsolatedAuthProjectionErrorV01(
          "codex_isolated_auth_preflight_session_missing",
        );
      const initialization = await isolatedPreflight.initializeV01();
      this.cliVersion = initialization.cli_version;
      this.observe("initialized");
      const preflight =
        await isolatedPreflight.observeAuthenticatedConfigurationV01({
          observed_at: this.now(),
        });
      this.isolatedObservedModelConfigurationFingerprint =
        preflight.model_configuration_fingerprint;
      this.isolatedObservedModelId = preflight.model_id;
      this.isolatedObservedReasoningEffort = preflight.reasoning_effort;
      this.isolatedAuthObservation = preflight.observation;
      this.options.observe_isolated_auth?.(this.isolatedAuthObservation);
    } else {
      const initialized = objectV01(
        await this.transport!.request(
          CURRENT_REQUIRED_APP_SERVER_METHODS_V01.initialize,
          {
            clientInfo: {
              name: "augnes",
              title: "Augnes",
              version: CODEX_APP_SERVER_ADAPTER_VERSION_V01,
            },
            capabilities: this.scopedLaunch ? { experimentalApi: true } : this.ordinaryStartup?.capabilities ?? null,
          },
        ),
        "codex_initialize_response_invalid",
      );
      const candidateUserAgent = this.candidateCanary ? observeReviewedCandidateCodexAppServerUserAgentV01({
        raw_user_agent: initialized.userAgent, expected_client_name: "augnes",
        expected_client_version: CODEX_APP_SERVER_ADAPTER_VERSION_V01,
        expected_codex_cli_version: this.candidateCanary.version,
      }) : null;
      if (candidateUserAgent && candidateUserAgent.architecture !== "arm64")
        throw new CodexProtocolErrorV01("codex_candidate_canary_user_agent_identity_mismatch");
      this.cliVersion = candidateUserAgent?.codex_cli_version ?? observeOrdinaryCodexAppServerUserAgentV01(
        initialized.userAgent,
        this.qualifiedRuntimeSelection,
      );
      this.transport!.notify("initialized", {});
      this.observe("initialized");
      if (this.scopedLaunch) {
        this.scopedLaunch.assert_configuration(await this.transport!.request("config/read", { includeLayers: true }));
        this.scopedLaunch.assert_mcp_catalog(await this.transport!.request("mcpServerStatus/list", {}));
        this.scopedLaunch.assert_command_environment(await this.transport!.request("command/exec", this.scopedLaunch.command_environment_check));
        await this.transport!.settleNotifications();
        if (this.transport!.failure) throw this.transport!.failure;
      }
      if (this.firstStartup) {
        const startup = this.firstStartup;
        const transport = this.transport!;
        const readPolicy = async () => {
          // Validate the owner before getAuthStatus, which may refresh credentials.
          startup.account(await transport.request("account/read", { refreshToken: false }));
          assertOrdinaryAuthMethod(objectV01(await transport.request("getAuthStatus", {
            includeToken: false, refreshToken: false,
          }), "codex_auth_status_response_invalid"));
          const configuration = await transport.request("config/read", { includeLayers: true, cwd: this.executionRoot });
          startup.configuration(configuration);
          const requirements = await transport.request("configRequirements/read", undefined);
          await transport.settleNotifications();
          if (transport.failure) throw transport.failure;
          return startup.policy(configuration, requirements);
        };
        const initial = await readPolicy();
        if (startup.seal() && await readPolicy() !== initial) throw firstNativeDrift();
      } else if (this.ordinaryStartup) {
        accountBinding = await this.ordinaryStartup.verify(
          this.transport!, this.executionRoot, this.request.run_id, this.control.resume_binding ?? null, initialized,
        );
      } else {
        const account = objectV01(
          await this.transport!.request(
            CURRENT_REQUIRED_APP_SERVER_METHODS_V01.account_read,
            { refreshToken: false },
          ),
          "codex_account_response_invalid",
        );
        assertOrdinaryAccount(account);
        const status = objectV01(
          await this.transport!.request("getAuthStatus", {
            includeToken: false,
            refreshToken: false,
          }),
          "codex_auth_status_response_invalid",
        );
        assertOrdinaryAuthMethod(status);
        if (this.candidateCanary && !this.candidateCanary.native_auth) {
          const config = objectV01(await this.transport!.request("config/read", { includeLayers: true }), "codex_candidate_config_invalid");
          // Ordinary AuthManager's home may contain ambient configuration. Apply
          // the existing built-in-provider/no-custom-route boundary as well as
          // the candidate policy; private SQLite must not be redirected by it.
          const effective = objectV01(config.config, "codex_candidate_config_invalid");
          assertCandidateConfigIsolation(effective);
          if (observeCandidateConfigPolicyV01(config) !== this.candidateCanary.policy_fingerprint)
            throw new Error("codex_candidate_canary_config_policy_changed");
        }
        await this.transport!.settleNotifications();
        if (this.transport!.failure) throw this.transport!.failure;
      }
      if (this.managedRuntimeSelection && this.managedRuntimeRoot && !this.scopedLaunch) {
        try {
          recordCodexManagedRuntimeLastKnownGoodV01({
            root: this.managedRuntimeRoot,
            selection: this.managedRuntimeSelection,
            observed_at: this.now(),
          });
        } catch {
          throw new CodexManagedRuntimeStoreErrorV01(
            "codex_managed_runtime_state_failed",
          );
        }
      }
    }
    await this.reportLifecycle({
      event_kind: "capability_confirmed",
      state: "starting",
      coverage: "observed",
      host_refs: this.connectionRef ? [this.connectionRef] : [],
      bounded_metadata: {
        adapter_version: CODEX_APP_SERVER_ADAPTER_VERSION_V01,
        capability_version: CODEX_APP_SERVER_CAPABILITY_VERSION_V01,
        cli_version: this.cliVersion,
        ...(!this.control.resume_binding && !this.candidateCanary && !this.scopedLaunch && !this.isolatedAuthObservation
          ? { ...accountBinding, host_runtime_fingerprint: codexStoreArtifactFingerprintV01(this.qualifiedRuntimeSelection.artifact) }
          : undefined),
        ...(this.isolatedAuthObservation
          ? {
              isolated_auth_projection_fingerprint:
                this.isolatedAuthObservation.projection_fingerprint,
              isolated_auth_observation_fingerprint:
                this.isolatedAuthObservation.integrity.fingerprint,
            }
          : {}),
      },
    });
    this.observe("account_available");
  }

  private async assertOrdinaryReady(): Promise<void> {
    await this.transport!.settleNotifications();
    if (this.transport!.failure || this.fatalError || this.stopRequest || this.control.cancellation_signal.aborted)
      throw this.reconciliationError("codex_ordinary_policy_unconfirmed");
  }

  private async startNewThreadAndTurn(): Promise<void> {
    if (this.ordinaryStartup) await this.assertOrdinaryReady();
    if (this.options.scoped_task) {
      this.assertScopedManagedArtifactsCurrent();
      await assertCodexScopedTaskCurrentV01(this.options.scoped_task, this.request);
      this.scopedLaunch!.assert_sources_current();
      if (this.control.cancellation_signal.aborted || this.stopRequest || this.fatalError) throw new Error("codex_scoped_stopped_before_thread");
    }
    this.scopedLaunch?.assert_sources_current();
    if (this.firstStartup) await this.assertFirstNativeReady();
    this.threadStartSent = true;
    const response = objectV01(
      await this.transport!.request(
        CURRENT_REQUIRED_APP_SERVER_METHODS_V01.thread_start,
        {
          cwd: this.executionRoot,
          ...(this.ordinaryStartup ? { runtimeWorkspaceRoots: [this.executionRoot],
            environments: [{ environmentId: "local", cwd: this.executionRoot, runtimeWorkspaceRoots: [this.executionRoot] }] } : {}),
          approvalPolicy: this.scopedLaunch || this.firstStartup ? "never" :
            this.qualifiedRuntimeSelection.compatibility_profile.semantics
              .server_requests.approval_policy,
          approvalsReviewer:
            this.qualifiedRuntimeSelection.compatibility_profile.semantics
              .server_requests.approvals_reviewer,
          ...(this.scopedLaunch ? { permissions: this.scopedLaunch.profile_name, model: SCOPED_CODEX_MODEL_V01, modelProvider: "openai" } : { sandbox: this.sandboxProjection.thread_sandbox }),
          ...(this.candidateCanary?.requested_model ? { model: this.candidateCanary.requested_model,
            modelProvider: "openai", config: { model_reasoning_effort: this.candidateCanary.requested_effort } } : {}),
          ephemeral: this.options.isolated_authenticated_execution || this.candidateCanary || this.scopedLaunch
            ? true
            : false,
          ...(this.options.isolated_authenticated_execution || this.candidateCanary || this.scopedLaunch
            ? { allowProviderModelFallback: false }
            : {}),
        },
      ),
      "codex_thread_start_response_invalid",
    );
    this.scopedLaunch?.assert_thread(response);
    if (this.firstStartup) {
      this.firstStartup.thread(response);
    } else if (this.candidateCanary) {
      const thread = objectV01(response.thread, "codex_thread_start_binding_invalid");
      if (response.modelProvider !== "openai" || thread.modelProvider !== "openai" ||
          (this.candidateCanary.requested_model && !matchesCandidateModel(response, thread,
            this.candidateCanary.requested_model, this.candidateCanary.requested_effort)) ||
          thread.ephemeral !== true || thread.cliVersion !== this.candidateCanary.version ||
          !Array.isArray(thread.turns) || thread.turns.length !== 0 ||
          (!this.candidateCanary.native_auth && (
            !Array.isArray(response.instructionSources) || response.instructionSources.length !== 0 ||
            response.approvalPolicy !== this.qualifiedRuntimeSelection.compatibility_profile.semantics.server_requests.approval_policy ||
            response.approvalsReviewer !== this.qualifiedRuntimeSelection.compatibility_profile.semantics.server_requests.approvals_reviewer ||
            canonicalizeProtocolValueV01(response.sandbox) !== canonicalizeProtocolValueV01(this.sandboxProjection.turn_sandbox_policy))))
        throw new Error("codex_candidate_canary_thread_policy_changed");
    }
    if (this.options.isolated_authenticated_execution) {
      this.options.isolated_authenticated_execution.assertFreshThreadResponseV01(
        response,
      );
      this.isolatedInstructionSourcesObservedEmpty = true;
      if (
        response.modelProvider !==
        this.options.isolated_authenticated_execution.projection.provider_ref
          .external_id
      ) {
        throw new CodexIsolatedAuthProjectionErrorV01(
          "codex_isolated_auth_provider_mismatch",
        );
      }
    }
    await this.bindThreadResponse(response, null);
    this.observe("thread_started");
    await this.startTurn();
  }

  private requireIsolatedExternalExecutionAuthorization(): void {
    const owner = this.options.isolated_authenticated_execution;
    if (!owner) return;
    const observation = this.isolatedAuthObservation;
    const preflight = this.isolatedPreflightSession;
    if (!observation)
      throw new CodexIsolatedAuthProjectionErrorV01(
        "codex_isolated_auth_observation_missing",
      );
    if (!preflight)
      throw new CodexIsolatedAuthProjectionErrorV01(
        "codex_isolated_auth_preflight_session_missing",
      );
    const authorization =
      this.options.isolated_authenticated_external_execution_authorization;
    if (!authorization)
      throw new CodexIsolatedAuthProjectionErrorV01(
        "codex_isolated_auth_external_execution_authorization_required",
      );
    const rootScopeFingerprint = createProtocolSha256V01(
      canonicalizeProtocolValueV01(this.request.root_scope),
    );
    const modelConfigurationFingerprint =
      this.isolatedObservedModelConfigurationFingerprint;
    const commonRefused =
      authorization.request_id !== this.request.request_id ||
      authorization.run_id !== this.request.run_id ||
      authorization.root_scope_fingerprint !== rootScopeFingerprint ||
      authorization.projection_fingerprint !==
        owner.projection.integrity.fingerprint ||
      authorization.execution_environment_fingerprint !==
        owner.execution_environment_fingerprint ||
      canonicalizeProtocolValueV01(authorization.provider_ref) !==
        canonicalizeProtocolValueV01(owner.projection.provider_ref) ||
      authorization.effective_route_fingerprint !==
        owner.projection.config_policy.provider_route_fingerprint ||
      modelConfigurationFingerprint === null ||
      authorization.model_configuration_ref.ref_type !==
        "model_configuration" ||
      authorization.model_configuration_ref.external_id !==
        modelConfigurationExternalIdV01(modelConfigurationFingerprint ?? "") ||
      !Number.isInteger(authorization.invocation_ordinal) ||
      authorization.invocation_ordinal < 1 ||
      !Number.isInteger(
        authorization.provider_model_bearing_invocation_ceiling,
      ) ||
      authorization.provider_model_bearing_invocation_ceiling < 1 ||
      authorization.no_fallback !== true ||
      authorization.single_use !== true ||
      Date.parse(authorization.expires_at) <= Date.parse(this.now()) ||
      observation.projection_fingerprint !==
        authorization.projection_fingerprint ||
      observation.semantic_profile_fingerprint !==
        owner.projection.semantic_profile_fingerprint ||
      observation.provider_route_fingerprint !==
        authorization.effective_route_fingerprint;
    if (commonRefused)
      throw new CodexIsolatedAuthProjectionErrorV01(
        "codex_isolated_auth_external_execution_authorization_refused",
      );
    const sourceState =
      SOURCE_OWNED_TEST_EXECUTION_AUTHORIZATIONS_V01.get(authorization);
    const { integrity, ...material } = authorization;
    if (
      process.env.AUGNES_CODEX_ISOLATED_AUTH_TEST_MODE !== "1" ||
      !sourceState ||
      sourceState.owner !== owner ||
      sourceState.consumed ||
      integrity.algorithm !== "sha256" ||
      integrity.fingerprint !==
        createProtocolSha256V01(canonicalizeProtocolValueV01(material)) ||
      authorization.authorization_version !==
        CODEX_ISOLATED_AUTH_TEST_EXECUTION_AUTHORIZATION_VERSION_V01 ||
      authorization.authorization_kind !== "test_only_external_execution" ||
      authorization.invocation_ordinal !== 1 ||
      authorization.provider_model_bearing_invocation_ceiling !== 1 ||
      authorization.test_only !== true
    )
      throw new CodexIsolatedAuthProjectionErrorV01(
        "codex_isolated_auth_external_execution_authorization_refused",
      );
    sourceState.consumed = true;
    this.transport = transferPrivatePreflightTransportForExecutionV01({
      session: preflight,
      owner,
      onNotification: (method, params) => this.onNotification(method, params),
      onServerRequest: (id, method, params) =>
        this.onServerRequest(id, method, params),
    });
  }

  private resumeStopUnconfirmed(): boolean {
    return !this.options.isolated_authenticated_execution && !!this.control.resume_binding && !this.resumedTurn &&
      (!!this.stopRequest || this.control.cancellation_signal.aborted);
  }

  private assertResumeNotStopped(): void {
    if (this.resumeStopUnconfirmed()) throw this.reconciliationError("codex_resume_stop_unconfirmed");
  }

  private async resumeKnownTurn(): Promise<void> {
    if (this.ordinaryStartup) await this.assertOrdinaryReady();
    this.assertResumeNotStopped();
    const resume = this.control.resume_binding!;
    if (this.ordinaryStartup && !resume.host_session_ref?.external_id)
      throw this.reconciliationError("codex_session_identity_missing");
    this.threadId = resume.host_thread_ref.external_id;
    this.turnId = resume.host_turn_ref.external_id;
    this.sessionId = resume.host_session_ref?.external_id ?? null;
    this.threadRef = resume.host_thread_ref;
    this.sessionRef = resume.host_session_ref;
    this.turnRef = resume.host_turn_ref;
    const read = objectV01(
      await this.transport!.request(
        CURRENT_REQUIRED_APP_SERVER_METHODS_V01.thread_read,
        {
          threadId: this.threadId,
          includeTurns: true,
        },
      ),
      "codex_thread_read_response_invalid",
    );
    this.assertResumeNotStopped();
    const readThread = this.assertKnownThread(read.thread, true, false);
    const readTurn = this.assertKnownTurnSet(readThread);
    const readStatus = stringV01(readTurn.status);
    // A fresh process can reconstruct an interrupted turn from history
    // while the original server is still waiting for approval. On this
    // already-authorized resume, require a normal, non-forced resume reply
    // before treating the interruption as a terminal observation.
    const confirmInterruption = readStatus === "interrupted";
    if (
      !confirmInterruption &&
      CURRENT_THREAD_TURN_COMPATIBILITY_V01.terminal_statuses.includes(
        readStatus ?? "",
      )
    ) {
      this.resumedTurn = "terminal";
      await this.reportLifecycle({
        event_kind: "thread_bound",
        // A status from the same read batch may already have advanced the ledger.
        state: "running",
        coverage: "observed",
        host_refs: this.currentHostRefs(),
        bounded_metadata: { resumed: true, terminal_read: true },
      });
      this.resolveTerminalFromTurn(readTurn, "thread/read");
      this.observe("thread_resumed");
      return;
    }
    if (
      !confirmInterruption &&
      readStatus !== CURRENT_THREAD_TURN_COMPATIBILITY_V01.nonterminal_status
    ) {
      throw this.reconciliationError("codex_resume_turn_state_unsupported");
    }
    // A legacy saved binding may lack a session. Still compare both replies.
    const readSession = confirmInterruption
      ? requiredOpaqueIdV01(readThread.sessionId, "codex_session_id_invalid")
      : null;
    if (confirmInterruption && this.resumeApprovalObserved)
      throw this.reconciliationError("codex_resume_interruption_unconfirmed");
    if (this.ordinaryStartup) await this.assertOrdinaryReady();
    this.resumeApprovals = deferredV01<boolean>();
    const response = objectV01(
      await this.transport!.request(
        CURRENT_REQUIRED_APP_SERVER_METHODS_V01.thread_resume,
        {
          threadId: this.threadId,
          cwd: this.executionRoot,
          ...(this.ordinaryStartup ? { runtimeWorkspaceRoots: [this.executionRoot] } : {}),
          approvalPolicy:
            this.qualifiedRuntimeSelection.compatibility_profile.semantics
              .server_requests.approval_policy,
          approvalsReviewer:
            this.qualifiedRuntimeSelection.compatibility_profile.semantics
              .server_requests.approvals_reviewer,
          sandbox: this.sandboxProjection.thread_sandbox,
        },
      ),
      "codex_thread_resume_response_invalid",
    );
    this.assertResumeNotStopped();
    const thread = objectV01(
      response.thread,
      "codex_thread_resume_binding_invalid",
    );
    const matchingTurn = this.assertKnownTurnSet(thread);
    const status = stringV01(matchingTurn.status);
    if (
      confirmInterruption &&
      (status !== "interrupted" ||
        !isObjectV01(thread.status) ||
        thread.status.type !== "idle" ||
        thread.sessionId !== readSession ||
        this.resumeApprovalObserved)
    ) {
      throw this.reconciliationError("codex_resume_interruption_unconfirmed");
    }
    const terminal = CURRENT_THREAD_TURN_COMPATIBILITY_V01.terminal_statuses.includes(status ?? "");
    if (!terminal && status !== CURRENT_THREAD_TURN_COMPATIBILITY_V01.nonterminal_status) {
      throw this.reconciliationError("codex_resume_turn_state_unsupported");
    }
    await this.bindThreadResponse(response, terminal ? "terminal" : "active");
    if (terminal) {
      // Publication may await the lifecycle sink while a request arrives.
      if (confirmInterruption && this.resumeApprovalObserved)
        throw this.reconciliationError("codex_resume_interruption_unconfirmed");
      this.resolveTerminalFromTurn(matchingTurn, "thread/resume");
    } else {
      await this.reportLifecycle({
        event_kind: "turn_started",
        state: "running",
        coverage: "observed",
        host_refs: this.currentHostRefs(),
        bounded_metadata: { resumed: true },
      });
    }
    this.resumeApprovals.resolve(!terminal);
    this.observe("thread_resumed");
  }

  private async bindThreadResponse(
    response: Record<string, unknown>,
    resumedTurn: "active" | "terminal" | null,
  ): Promise<void> {
    const existing = resumedTurn !== null;
    const thread = this.assertKnownThread(response.thread, existing);
    this.ordinaryStartup?.assertPermissions(response, this.executionRoot);
    if (!this.options.isolated_authenticated_execution && response.modelProvider !== "openai")
      throw this.reconciliationError("codex_ordinary_provider_mismatch");
    // Ordinary start and resume must confirm the requested approval settings
    // before binding the thread or accepting a completion from the same batch.
    if (!this.options.isolated_authenticated_execution && !this.scopedLaunch && !this.candidateCanary) {
      const expected = this.qualifiedRuntimeSelection.compatibility_profile.semantics.server_requests;
      if (response.approvalPolicy !== expected.approval_policy ||
          response.approvalsReviewer !== expected.approvals_reviewer)
        throw this.reconciliationError("codex_ordinary_approval_policy_mismatch");
      // Both ordinary replies must confirm the requested mode and disabled
      // network before binding. A named profile is not required in this lane.
      const sandbox = response.sandbox;
      if (
        !isObjectV01(sandbox) ||
        sandbox.type !== this.sandboxProjection.turn_sandbox_policy.type ||
        sandbox.networkAccess !== false
      ) {
        throw this.reconciliationError("codex_ordinary_sandbox_mismatch");
      }
    }
    const cwd = stringV01(response.cwd) ?? stringV01(thread.cwd);
    if (
      !cwd ||
      !sameCanonicalRootV01(this.executionRoot, cwd)
    ) {
      throw this.reconciliationError("codex_thread_root_mismatch");
    }
    const threadId = requiredOpaqueIdV01(thread.id, "codex_thread_id_invalid");
    const sessionId = requiredOpaqueIdV01(
      thread.sessionId,
      "codex_session_id_invalid",
    );
    if (this.threadId !== null && threadId !== this.threadId) {
      throw this.reconciliationError(
        existing
          ? "codex_thread_resume_identity_mismatch"
          : "codex_thread_identity_mismatch",
      );
    }
    if (existing && this.sessionId !== null && sessionId !== this.sessionId) {
      throw this.reconciliationError("codex_thread_resume_identity_mismatch");
    }
    this.threadId = threadId;
    this.sessionId = sessionId;
    const observedAt = this.now();
    // Approval requests in the same response batch already carry the saved
    // references. Their original observation time is part of receipt identity.
    if (!existing) this.threadRef = externalRefV01(
      "host_thread",
      threadId,
      observedAt,
      "direct_local_observation",
    );
    if (!existing || !this.sessionRef) this.sessionRef = externalRefV01(
      "host_session",
      sessionId,
      observedAt,
      "direct_local_observation",
    );
    // A stop may arrive while the lifecycle sink is publishing this binding.
    // Approval callbacks still wait for publication to complete.
    this.resumedTurn = resumedTurn;
    await this.reportLifecycle({
      event_kind: "thread_bound",
      // A successful resume response binds an already-active turn. Terminal
      // and status notifications may have arrived in the same stdout batch
      // before this response continuation runs, so never regress that valid
      // running projection back to starting. New-thread binding keeps its
      // existing starting semantics.
      state: existing ? "running" : "starting",
      coverage: "observed",
      host_refs: this.currentHostRefs(),
      bounded_metadata: { resumed: existing },
    });
  }

  private assertKnownThread(
    value: unknown,
    existing: boolean,
    loaded = true,
  ): Record<string, unknown> {
    const thread = objectV01(value, "codex_thread_binding_invalid");
    this.ordinaryStartup?.assertPersistentThread(thread, loaded);
    if (!this.options.isolated_authenticated_execution && thread.modelProvider !== "openai")
      throw this.reconciliationError("codex_ordinary_provider_mismatch");
    const threadId = requiredOpaqueIdV01(thread.id, "codex_thread_id_invalid");
    if (existing && this.threadId && threadId !== this.threadId) {
      throw this.reconciliationError("codex_thread_identity_mismatch");
    }
    if (existing && this.sessionId) {
      const sessionId = requiredOpaqueIdV01(
        thread.sessionId,
        "codex_session_id_invalid",
      );
      if (sessionId !== this.sessionId) {
        throw this.reconciliationError("codex_session_identity_mismatch");
      }
    }
    const cwd = stringV01(thread.cwd);
    if (
      cwd &&
      !sameCanonicalRootV01(this.executionRoot, cwd)
    ) {
      throw this.reconciliationError("codex_thread_root_mismatch");
    }
    return thread;
  }

  private assertKnownTurnSet(
    thread: Record<string, unknown>,
  ): Record<string, unknown> {
    const turns = Array.isArray(thread.turns) ? thread.turns : [];
    const matching = turns.filter(
      (turn) => isObjectV01(turn) && turn.id === this.turnId,
    );
    if (matching.length !== 1) {
      throw this.reconciliationError("codex_resume_turn_missing_or_duplicate");
    }
    const conflictingActive = turns.some(
      (turn) =>
        isObjectV01(turn) &&
        turn.id !== this.turnId &&
        turn.status === CURRENT_THREAD_TURN_COMPATIBILITY_V01.nonterminal_status,
    );
    if (conflictingActive) {
      throw this.reconciliationError("codex_resume_conflicting_active_turn");
    }
    return matching[0] as Record<string, unknown>;
  }

  private assertScopedManagedArtifactsCurrent(): void {
    if (this.managedRuntimeSelection && this.managedRuntimeRoot) {
      assertCodexManagedRuntimeSelectionUnchangedV01(this.managedRuntimeSelection, { root: this.managedRuntimeRoot });
    }
  }

  private async assertFirstNativeReady() {
    await this.transport!.settleNotifications();
    this.candidateCanary?.assert_live?.();
    if (this.transport!.failure || this.fatalError || this.stopRequest || this.control.cancellation_signal.aborted ||
        this.turnStartSent || this.sandboxProjection.thread_sandbox !== "read-only" ||
        this.sandboxProjection.turn_sandbox_policy.networkAccess !== false)
      throw firstNativeDrift();
  }

  private async startTurn(): Promise<void> {
    if (this.firstStartup) await this.assertFirstNativeReady();
    if (this.options.scoped_task) {
      this.assertScopedManagedArtifactsCurrent();
      await assertCodexScopedTaskCurrentV01(this.options.scoped_task, this.request);
      this.scopedLaunch!.assert_sources_current();
      if (this.control.cancellation_signal.aborted || this.stopRequest || this.fatalError) throw new Error("codex_scoped_stopped_before_turn");
    }
    if (this.ordinaryStartup) await this.assertOrdinaryReady();
    if (this.candidateCanary && (this.fatalError || this.stopRequest || this.control.cancellation_signal.aborted))
      throw this.fatalError ?? new CodexProtocolErrorV01("codex_candidate_canary_stopped_before_turn");
    this.scopedLaunch?.assert_sources_current();
    const renderedPacket = this.candidateCanary
      ? "This is one ordinary authentication canary. Do not use any tool, command, file, web, permission, or external effect. Return only JSON matching the supplied output schema, with summary AUGNES_CANARY_OK and all arrays empty."
      : renderPacketV01(this.request);
    this.packetDeliveryInitiated = true;
    this.turnStartSent = true;
    const response = objectV01(
      await this.transport!.request(
        CURRENT_REQUIRED_APP_SERVER_METHODS_V01.turn_start,
        {
          threadId: this.threadId,
          clientUserMessageId: this.request.request_id,
          input: [{ type: "text", text: renderedPacket, text_elements: [] }],
          cwd: this.executionRoot,
          approvalPolicy: this.firstStartup ? "never" :
            this.qualifiedRuntimeSelection.compatibility_profile.semantics
              .server_requests.approval_policy,
          approvalsReviewer:
            this.qualifiedRuntimeSelection.compatibility_profile.semantics
              .server_requests.approvals_reviewer,
          ...(this.scopedLaunch ? { permissions: this.scopedLaunch.profile_name, model: SCOPED_CODEX_MODEL_V01, effort: SCOPED_CODEX_EFFORT_V01, approvalPolicy: "never" } : { sandboxPolicy: this.sandboxProjection.turn_sandbox_policy }),
          ...(this.candidateCanary?.requested_model ? { model: this.candidateCanary.requested_model,
            effort: this.candidateCanary.requested_effort } : {}),
          outputSchema: CODEX_HOST_STRUCTURED_RESULT_SCHEMA_V01,
        },
      ),
      "codex_turn_start_response_invalid",
    );
    const turn = objectV01(response.turn, "codex_turn_start_binding_invalid");
    const turnId = requiredOpaqueIdV01(turn.id, "codex_turn_id_invalid");
    if (this.turnId && this.turnId !== turnId) {
      throw this.reconciliationError("codex_turn_identity_mismatch");
    }
    if (!this.turnId) {
      this.turnId = turnId;
      this.turnRef = externalRefV01(
        "host_turn",
        turnId,
        this.now(),
        "direct_local_observation",
      );
    }
    await this.reportLifecycle({
      event_kind: "turn_started",
      state: "running",
      coverage: "observed",
      host_refs: this.currentHostRefs(),
      bounded_metadata: {
        packet_delivery_initiated: !this.candidateCanary,
        ...this.candidateEvidenceMetadataV01(),
        structured_output_required: true,
      },
    });
    this.observe("turn_started");
  }

  private async onNotification(method: string, params: unknown): Promise<void> {
    const startup = this.firstStartup ?? this.ordinaryStartup;
    if (startup && (method === CODEX_REMOTE_STATUS_V01 || method === "account/updated")) {
      startup.notify(method, params, this.transport!.recentResponseCount);
      return;
    }
    if (this.ordinaryStartup && ["thread/settings/updated", "configWarning", "model/rerouted",
      "modelProvider/authRecoveryStarted", "modelProvider/authRecoveryCompleted"].includes(method))
      throw new CodexProtocolErrorV01("codex_ordinary_runtime_policy_drift");
    if (this.firstStartup) {
      if (!this.threadStartSent || method === "thread/settings/updated") throw firstNativeDrift();
    }
    if (this.scopedLaunch) {
      if (["account/updated", "configWarning", "mcpServer/startupStatus/updated", "model/rerouted", "modelProvider/authRecoveryStarted", "modelProvider/authRecoveryCompleted"].includes(method) ||
          /^(?:hook\/|item\/(?:fileChange|mcpToolCall|dynamicToolCall|webSearch|imageGeneration|collabAgentToolCall|autoApprovalReview)\/)/u.test(method))
        throw new Error("codex_scoped_runtime_policy_changed");
      if (method === "thread/settings/updated") {
        const value = objectV01(params, "codex_scoped_settings_invalid");
        if (value.threadId !== this.threadId) throw new Error("codex_scoped_settings_thread_mismatch");
        this.scopedLaunch.assert_settings(value.settings);
        return;
      }
    }
    if (this.candidateCanary && /^(?:hook\/|item\/(?:commandExecution|fileChange|mcpToolCall|dynamicToolCall|webSearch|imageGeneration|collabAgentToolCall|autoApprovalReview)\/)/u.test(method)) {
      this.fatalError = new CodexProtocolErrorV01("codex_candidate_canary_unexpected_effect");
      throw this.fatalError;
    }
    if (this.candidateCanary && ["account/updated", "configWarning", "mcpServer/startupStatus/updated", "model/rerouted",
      "modelProvider/authRecoveryStarted", "modelProvider/authRecoveryCompleted"].includes(method))
      throw new CodexProtocolErrorV01("codex_candidate_canary_runtime_policy_drift");
    if (
      this.options.isolated_authenticated_execution &&
      [
        "account/updated",
        "configWarning",
        "mcpServer/startupStatus/updated",
        "model/rerouted",
        "remoteControl/status/changed",
      ].includes(method)
    ) {
      throw new CodexIsolatedAuthProjectionErrorV01(
        "codex_isolated_auth_runtime_policy_drift",
      );
    }
    const value = objectV01(params, "codex_notification_params_invalid");
    if (method === "account/updated" && value.authMode !== "chatgpt")
      throw new CodexProtocolErrorV01("codex_ordinary_auth_mode_changed");
    if (this.scopedLaunch) {
      const items = method === "item/started" || method === "item/completed" ? [value.item] :
        method === "turn/completed" ? objectV01(value.turn, "codex_scoped_turn_invalid").items : [];
      if (!Array.isArray(items) || items.some(item => !["userMessage", "agentMessage", "reasoning", "plan", "commandExecution", "contextCompaction"].includes(
        String(objectV01(item, "codex_scoped_item_invalid").type)))) throw new Error("codex_scoped_unexpected_capability");
    }
    if (method === MCP_PROGRESS_METHOD_V01) {
      if (this.options.isolated_authenticated_execution)
        throw new CodexIsolatedAuthProjectionErrorV01("codex_isolated_auth_runtime_policy_drift");
      // A progress notification cannot establish thread or turn identity.
      const signal = this.mcpProgress.progress(value, {
        threadId: this.threadId, turnId: this.turnId, terminal: !!this.terminalObserved,
      }, this.qualifiedRuntimeSelection.compatibility_profile.semantics.notifications.bounded_observed_optional);
      if (signal) this.observe(signal, "An MCP tool is still working.");
      return;
    }
    this.assertNotificationBinding(value);
    if (
      this.qualifiedRuntimeSelection.compatibility_profile.semantics.notifications.bounded_observed_optional.includes(
        method,
      )
    ) {
      if (
        method !== "modelProvider/authRecoveryStarted" &&
        method !== "modelProvider/authRecoveryCompleted"
      )
        throw new CodexProtocolErrorV01(
          "codex_notification_method_unsupported",
        );
      if (this.options.isolated_authenticated_execution)
        throw new CodexIsolatedAuthProjectionErrorV01(
          "codex_isolated_auth_runtime_policy_drift",
        );
      const provider = publicTextV01(
        requiredStringV01(
          value.provider,
          "codex_auth_recovery_notification_invalid",
        ),
        128,
      );
      publicTextV01(
        requiredStringV01(
          value.message,
          "codex_auth_recovery_notification_invalid",
        ),
        512,
      );
      this.observe(
        method === "modelProvider/authRecoveryStarted"
          ? "provider_auth_recovery_started"
          : "provider_auth_recovery_completed",
        method === "modelProvider/authRecoveryStarted"
          ? `${provider}: authentication recovery started.`
          : `${provider}: authentication recovery completed.`,
      );
      return;
    }
    if (method === "turn/started") {
      const turn = objectV01(value.turn, "codex_turn_started_invalid");
      this.assertTurnIdentity(turn.id);
      await this.reportLifecycle({
        event_kind: "turn_started",
        state: "running",
        coverage: "observed",
        host_refs: this.currentHostRefs(),
        bounded_metadata: { host_notification: true },
      });
      return;
    }
    if (method === "turn/completed") {
      this.resolveTerminalFromTurn(value.turn, "turn/completed");
      return;
    }
    if (method === "thread/status/changed") {
      const status = objectV01(value.status, "codex_thread_status_invalid");
      const statusType = requiredStringV01(
        status.type,
        "codex_thread_status_invalid",
      );
      // App Server may project systemError before the exact turn's terminal
      // turn/completed notification. The turn remains the completion owner;
      // interrupting here would discard its truthful failed or retried result.
      const state = ["active", "idle", "systemError"].includes(statusType)
        ? "running"
        : "paused";
      await this.reportLifecycle({
        event_kind:
          state === "paused"
            ? "reconciliation_required"
            : "thread_status_changed",
        state,
        coverage: "host_attested",
        host_refs: this.currentHostRefs(),
        bounded_metadata: {
          thread_status: publicTextV01(statusType, 64),
          ...(state === "paused"
            ? { reason: "codex_thread_status_unsupported" }
            : {}),
        },
      });
      if (state === "paused") {
        throw this.reconciliationError("codex_thread_status_unsupported");
      }
      return;
    }
    if (method === "thread/started") {
      return;
    }
    if (method === "item/started" || method === "item/completed") {
      await this.observeItem(value.item, method === "item/completed", value);
      return;
    }
    if (
      method ===
      this.qualifiedRuntimeSelection.compatibility_profile.semantics
        .server_requests.resolution_notification
    ) {
      const requestId = requestIdStringV01(value.requestId);
      if (!requestId || value.threadId !== this.threadId) {
        throw this.reconciliationError(
          "codex_server_request_resolution_mismatch",
        );
      }
      const resolutionFingerprint = createProtocolSha256V01(
        canonicalizeProtocolValueV01({ method, params: value }),
      );
      const resolved = this.recentResolvedServerRequests.get(requestId);
      if (resolved) {
        throw this.reconciliationError(
          resolved.resolution_fingerprint === resolutionFingerprint
            ? "codex_server_request_resolution_duplicate"
            : "codex_server_request_resolution_conflict",
        );
      }
      const active = this.activeServerRequests.get(requestId);
      if (
        !active ||
        active.wire_id !== value.requestId ||
        !active.decision_fingerprint ||
        active.run_id !== this.request.run_id ||
        active.thread_id !== this.threadId ||
        active.turn_id !== this.turnId
      ) {
        throw this.reconciliationError(
          "codex_server_request_resolution_mismatch",
        );
      }
      await this.reportLifecycle({
        event_kind: "approval_resolved",
        state: "running",
        coverage: "observed",
        host_refs: this.currentHostRefs(),
        bounded_metadata: {
          approval_id: active.approval_id,
          approval_fingerprint: active.approval_fingerprint,
        },
      });
      this.activeServerRequests.delete(requestId);
      this.recentResolvedServerRequests.set(requestId, {
        request_fingerprint: active.request_fingerprint,
        resolution_fingerprint: resolutionFingerprint,
        approval_id: active.approval_id,
        approval_fingerprint: active.approval_fingerprint,
        decision_fingerprint: active.decision_fingerprint,
      });
      while (
        this.recentResolvedServerRequests.size >
        MAX_RECENT_RESOLVED_SERVER_REQUESTS
      ) {
        this.recentResolvedServerRequests.delete(
          this.recentResolvedServerRequests.keys().next().value!,
        );
      }
      this.observe("approval_resolved");
      active.resolution_settled.resolve({
        request_id: requestId,
        request_fingerprint: active.request_fingerprint,
        approval_id: active.approval_id,
        approval_fingerprint: active.approval_fingerprint,
      });
      return;
    }
    if (
      this.qualifiedRuntimeSelection.compatibility_profile.semantics.notifications.ignored_optional.includes(
        method,
      )
    )
      return;
    throw new CodexProtocolErrorV01("codex_notification_method_unsupported");
  }

  private async onServerRequest(
    id: string | number,
    method: string,
    params: unknown,
  ): Promise<(() => unknown) | null> {
    // The shared transport returns a bounded error and fails the invocation.
    // Neither the canary nor the read-only scoped task can escalate through
    // operation approval. Semantic result review remains a separate owner.
    if (this.scopedLaunch) {
      this.fatalError = new CodexProtocolErrorV01("codex_scoped_permission_escalation_refused");
      throw this.fatalError;
    }
    if (this.candidateCanary) {
      this.fatalError = new CodexProtocolErrorV01("codex_candidate_canary_unexpected_effect");
      throw this.fatalError;
    }
    if (
      !this.qualifiedRuntimeSelection.compatibility_profile.semantics.server_requests.approval_methods.includes(
        method,
      )
    ) {
      throw new CodexProtocolErrorV01(
        "codex_server_request_method_unsupported",
      );
    }
    const requestId = requestIdStringV01(id);
    if (!requestId)
      throw new CodexProtocolErrorV01("codex_server_request_id_invalid");
    const fingerprint = createProtocolSha256V01(
      canonicalizeProtocolValueV01({ method, params }),
    );
    const resolved = this.recentResolvedServerRequests.get(requestId);
    if (resolved) {
      throw new CodexProtocolErrorV01(
        resolved.request_fingerprint === fingerprint
          ? "codex_server_request_duplicate_resolved"
          : "codex_server_request_resolved_conflict",
      );
    }
    const existing = this.activeServerRequests.get(requestId);
    if (existing && existing.request_fingerprint !== fingerprint) {
      throw new CodexProtocolErrorV01("codex_server_request_conflict");
    }
    if (existing?.request_fingerprint === fingerprint) {
      throw new CodexProtocolErrorV01("codex_server_request_duplicate_active");
    }
    if (this.activeServerRequests.size >= MAX_SERVER_REQUESTS) {
      throw new CodexProtocolErrorV01("codex_server_request_bound_exceeded");
    }
    // A request before thread/resume cannot belong to a confirmed binding.
    // Even a negative wire decision can interrupt the original remote turn.
    if (this.control.resume_binding) {
      this.resumeApprovalObserved = true;
      if (!this.resumeApprovals) return null;
    }
    const approval = this.normalizeApproval(method, requestId, params);
    const active: ActiveCodexServerRequestV01 = {
      wire_id: id,
      request_fingerprint: fingerprint,
      approval_id: approval.approval_id,
      approval_fingerprint: approval.idempotency_fingerprint,
      decision_fingerprint: null,
      resolution_settled: deferredV01<CodexApprovalResolutionIdentityV01>(),
      run_id: this.request.run_id,
      thread_id: this.threadId!,
      turn_id: this.turnId!,
    };
    this.activeServerRequests.set(requestId, active);
    // Restored IDs alone do not confirm the resumed thread. Register the
    // request before waiting so a concurrent stop still tracks its resolution.
    const cancel = () => this.approvalResponse(
      active, method, params, approval, this.cancelledApprovalDecision(approval),
    );
    const stopping = () =>
      this.stopRequest || this.control.cancellation_signal.aborted || this.terminalObserved || this.fatalError;
    if (this.control.resume_binding) {
      const published = await this.resumeApprovals!.promise;
      if (this.terminalObserved || this.fatalError) return null;
      // A stop during publication may cancel a validated active request,
      // but cannot expose it for approval. Earlier stops only close locally.
      if (!published) return this.resumedTurn === "active" && this.stopRequest ? cancel : null;
    }
    // A server request can arrive in the same stdout chunk as turn/start's
    // response, before that response continuation has projected the turn into
    // the durable ledger. Admit the already adapter-validated turn binding
    // first so Core never accepts an approval against an unbound turn.
    await this.reportLifecycle({
      event_kind: "turn_started",
      state: "running",
      coverage: "observed",
      host_refs: this.currentHostRefs(),
      bounded_metadata: { approval_gate_observed: true },
    });
    // After the active binding is published, a request racing cancellation
    // still needs the sink's exact cancellation record. The write stays vetoed.
    if (this.control.resume_binding && (this.terminalObserved || this.fatalError)) return null;
    this.observe("approval_requested");
    const submitted = await this.awaitApprovalDecision(approval);
    return () => {
      // Promise.race can select an already queued approval even after stop.
      // Fingerprint and send only the decision still valid at the write.
      if (stopping()) return cancel();
      return this.approvalResponse(active, method, params, approval, submitted);
    };
  }

  private approvalResponse(
    active: ActiveCodexServerRequestV01,
    method: string,
    params: unknown,
    approval: NativeHostApprovalRequestV01,
    decision: NativeHostApprovalDecisionV01,
  ): unknown {
    active.decision_fingerprint = createProtocolSha256V01(
      canonicalizeProtocolValueV01({
        approval_id: decision.approval_id,
        idempotency_fingerprint: decision.idempotency_fingerprint,
        decision: decision.decision,
        decision_source: decision.decision_source,
        control_revision: decision.control_revision,
      }),
    );
    if (method === "item/permissions/requestApproval") {
      if (
        decision.decision === "approve_once" &&
        approval.available_decisions.includes("approve_once")
      ) {
        const source = objectV01(params, "codex_permission_request_invalid");
        return {
          permissions: normalizeGrantedPermissionsV01(
            this.request,
            source.permissions,
          ),
          scope: "turn",
          strictAutoReview: false,
        };
      }
      return { permissions: {}, scope: "turn", strictAutoReview: false };
    }
    return {
      decision:
        decision.decision === "approve_once"
          ? "accept"
          : decision.decision === "decline"
            ? "decline"
            : "cancel",
    };
  }

  private normalizeApproval(
    method: string,
    requestId: string,
    params: unknown,
  ): NativeHostApprovalRequestV01 {
    const source = objectV01(params, "codex_approval_request_invalid");
    this.assertThreadIdentity(source.threadId);
    this.assertTurnIdentity(source.turnId);
    const itemId = requiredOpaqueIdV01(
      source.itemId,
      "codex_approval_item_invalid",
    );
    const observedAt = this.now();
    const itemRef = externalRefV01(
      "host_item",
      itemId,
      observedAt,
      "direct_local_observation",
    );
    const requestRef = externalRefV01(
      "host_approval_request",
      requestId,
      observedAt,
      "direct_local_observation",
    );
    let operation: NativeHostApprovalRequestV01["operation_class"];
    let paths: string[] = [];
    let resources: string[] = [];
    let callbackFingerprint: string | null = null;
    let commandSummary: string | null = null;
    let commandFingerprint: string | null = null;
    let resourceSummary: string;
    let available: NativeHostApprovalRequestV01["available_decisions"] = this.ordinaryStartup?.approvalOptions(method, source) ?? [
      "approve_once",
      "decline",
      "cancel_run",
    ];
    let repositoryEnvelopeClassification: NativeHostApprovalRequestV01["repository_envelope_classification"] =
      null;

    if (method === "item/commandExecution/requestApproval") {
      // A non-null callback can mean retry, subcommand or terminal input.
      // None inherits a grant for the parent command. Older servers may
      // repeat an item without a callback ID. Never evict it back to first use.
      const kind = source.kind === undefined ? "command" : source.kind;
      if (kind !== "command" && kind !== "humanCommand" && kind !== "writeStdin")
        throw new CodexProtocolErrorV01("codex_approval_kind_invalid");
      const callback = source.approvalId == null ? null :
        requiredOpaqueIdV01(source.approvalId, "codex_approval_callback_invalid");
      const repeated = this.reviewedCommandItems.has(itemId);
      const atLimit = this.reviewedCommandItems.size >= this.request.policy.max_commands;
      if (!atLimit) this.reviewedCommandItems.add(itemId);
      if (callback !== null || repeated || atLimit || kind !== "command" || source.additionalPermissions != null) {
        callbackFingerprint = createProtocolSha256V01(canonicalizeProtocolValueV01({
          kind, callback, repeated, additional_permissions: source.additionalPermissions ?? null,
        }));
      }
      const cwd = stringV01(source.cwd);
      if (cwd) paths = relativeScopeForHostPathV01(this.request, cwd);
      const command = stringV01(source.command);
      commandSummary = command ? publicSafeCommandSummaryV01(command) : null;
      commandFingerprint = command ? createProtocolSha256V01(command) : null;
      const network = isObjectV01(source.networkApprovalContext)
        ? source.networkApprovalContext
        : null;
      if (network) {
        const host = canonicalNetworkHostV01(network.host);
        const protocol = canonicalNetworkProtocolV01(network.protocol);
        resources = [`${protocol}://${host}`];
        operation = "network_permission";
        repositoryEnvelopeClassification =
          this.request.mode === "repository_attachment" ? "refused" : null;
        resourceSummary = `Network access to ${resources[0]}.`;
      } else {
        operation = "command_execution";
        repositoryEnvelopeClassification =
          this.request.mode === "repository_attachment"
            ? classifyRepositoryEnvelopeCommandV01(command)
            : null;
        resourceSummary = paths.length
          ? `Command scoped to ${paths.join(", ")}.`
          : "Command scoped to the selected project root.";
      }
    } else if (method === "item/fileChange/requestApproval") {
      operation = "file_change";
      repositoryEnvelopeClassification =
        this.request.mode === "repository_attachment" ? "preauthorized" : null;
      const grantRoot = stringV01(source.grantRoot);
      if (grantRoot)
        paths = relativeScopeForHostPathV01(this.request, grantRoot);
      resourceSummary = paths.length
        ? `File change under ${paths.join(", ")}.`
        : "File change under the selected project root.";
    } else {
      const cwd = stringV01(source.cwd);
      if (!cwd) throw new CodexProtocolErrorV01("codex_permission_cwd_missing");
      paths = relativeScopeForHostPathV01(this.request, cwd);
      const permissions = objectV01(
        source.permissions,
        "codex_permission_profile_invalid",
      );
      const network = isObjectV01(permissions.network)
        ? permissions.network
        : null;
      if (network?.enabled === true) {
        operation = "network_permission";
        repositoryEnvelopeClassification =
          this.request.mode === "repository_attachment" ? "refused" : null;
        resourceSummary =
          "Network permission requested without an exact destination in the stable payload.";
        available = ["decline", "cancel_run"];
      } else {
        operation = "filesystem_permission";
        repositoryEnvelopeClassification =
          this.request.mode === "repository_attachment"
            ? "preauthorized"
            : null;
        paths = uniqueSortedV01([
          ...paths,
          ...repositoryPathsFromPermissionProfileV01(this.request, permissions),
        ]);
        resourceSummary = paths.length
          ? `Filesystem permission for ${paths.join(", ")}.`
          : "Filesystem permission for the selected project root.";
      }
    }

    if (callbackFingerprint && repositoryEnvelopeClassification === "preauthorized")
      repositoryEnvelopeClassification = "approval_required";
    const reason = publicTextV01(
      stringV01(source.reason) ??
        "The native host requested permission to continue.",
      512,
    );
    const material = {
      workspace_id: this.request.workspace_id,
      project_id: this.request.project_id,
      run_id: this.request.run_id,
      packet_id: this.request.packet.packet_id,
      packet_fingerprint: this.request.packet.integrity.fingerprint,
      thread_id: this.threadId,
      turn_id: this.turnId,
      item_id: itemId,
      request_id: requestId,
      ...(this.ordinaryStartup ? { permission_request: source.permissions ?? null, available } : {}),
      operation,
      paths,
      resources,
      command_fingerprint: commandFingerprint,
      ...(callbackFingerprint ? { callback_fingerprint: callbackFingerprint } : {}),
      repository_envelope_classification: repositoryEnvelopeClassification,
      public_reason: reason,
      resource_summary: resourceSummary,
    };
    const idempotencyFingerprint = createProtocolSha256V01(
      canonicalizeProtocolValueV01(material),
    );
    const approval: NativeHostApprovalRequestV01 = {
      approval_version: NATIVE_HOST_APPROVAL_VERSION_V01,
      approval_id: `native-host-approval:${idempotencyFingerprint.slice(-24)}`,
      idempotency_fingerprint: idempotencyFingerprint,
      workspace_id: this.request.workspace_id,
      project_id: this.request.project_id,
      run_id: this.request.run_id,
      packet_id: this.request.packet.packet_id,
      packet_fingerprint: this.request.packet.integrity.fingerprint,
      host_thread_ref: this.threadRef!,
      host_turn_ref: this.turnRef!,
      host_item_ref: itemRef,
      host_request_ref: requestRef,
      operation_class: operation,
      repository_relative_paths: paths,
      network_resources: resources,
      command_summary: commandSummary,
      command_fingerprint: commandFingerprint,
      resource_summary: publicTextV01(resourceSummary, 512),
      public_reason: reason,
      ...(callbackFingerprint ? { requires_explicit_approval: true as const } : {}),
      public_risk_summary: callbackFingerprint
        ? "This separate command request requires a fresh operator decision. Check its scope before approving."
        : riskSummaryV01(operation),
      budget_impact: null,
      available_decisions: available,
      issued_at: observedAt,
      expires_at: new Date(
        Date.parse(observedAt) + APPROVAL_TTL_MS,
      ).toISOString(),
      coverage: "observed",
      repository_envelope_classification: repositoryEnvelopeClassification,
    };
    return approval;
  }

  private cancelledApprovalDecision(
    approval: NativeHostApprovalRequestV01,
  ): NativeHostApprovalDecisionV01 {
    return {
      approval_id: approval.approval_id,
      idempotency_fingerprint: approval.idempotency_fingerprint,
      decision: "cancel_run",
      decision_source: "run_cancellation",
      decided_at: this.now(),
      control_revision: 0,
    };
  }

  private async awaitApprovalDecision(
    approval: NativeHostApprovalRequestV01,
  ): Promise<NativeHostApprovalDecisionV01> {
    const sink = this.control.lifecycle_sink;
    if (!sink) {
      return {
        approval_id: approval.approval_id,
        idempotency_fingerprint: approval.idempotency_fingerprint,
        decision: approval.available_decisions.includes("decline") ? "decline" : "cancel_run",
        decision_source: "run_cancellation",
        decided_at: this.now(),
        control_revision: 0,
      };
    }
    const cancelled = this.stopSignal.promise.then(() =>
      this.cancelledApprovalDecision(approval),
    );
    const explicit = approval.requires_explicit_approval;
    const decision = await Promise.race([
      sink.request_approval(approval),
      cancelled,
    ]);
    if (
      (explicit && decision.decision === "approve_once" && decision.decision_source !== "explicit_local_operator") ||
      decision.approval_id !== approval.approval_id ||
      decision.idempotency_fingerprint !== approval.idempotency_fingerprint ||
      !approval.available_decisions.includes(decision.decision)
    ) {
      throw new CodexProtocolErrorV01("codex_approval_decision_invalid");
    }
    return { ...decision };
  }

  private async observeItem(
    itemValue: unknown,
    completed: boolean,
    envelope: Record<string, unknown>,
  ): Promise<void> {
    const item = objectV01(itemValue, "codex_item_invalid");
    if (this.candidateCanary && !["userMessage", "agentMessage", "reasoning"].includes(String(item.type)))
      throw new CodexProtocolErrorV01("codex_candidate_canary_unexpected_effect");
    const itemId = requiredOpaqueIdV01(item.id, "codex_item_id_invalid");
    const fingerprint = createProtocolSha256V01(
      canonicalizeProtocolValueV01(minimizedItemFingerprintMaterialV01(item)),
    );
    const key = `${completed ? "completed" : "started"}:${itemId}`;
    const existing = this.completedMessageFingerprints.get(key);
    if (existing && existing !== fingerprint) {
      throw this.reconciliationError("codex_item_event_conflict");
    }
    if (existing === fingerprint) return;
    this.completedMessageFingerprints.set(key, fingerprint);
    if (this.qualifiedRuntimeSelection.compatibility_profile.semantics.notifications.bounded_observed_optional.includes(MCP_PROGRESS_METHOD_V01)
        && (completed || (item.type === "mcpToolCall" && this.threadId && this.turnId &&
          envelope.threadId === this.threadId && envelope.turnId === this.turnId &&
          !this.completedMessageFingerprints.has(`completed:${itemId}`))))
      this.mcpProgress.item(item, completed);
    if (item.type === "commandExecution" || item.type === "fileChange") {
      await this.reportCheckpointV01(item, completed);
    }
    if (!completed) return;

    if (item.type === "commandExecution") {
      const command = stringV01(item.command) ?? "";
      const cwd = stringV01(item.cwd);
      if (cwd) {
        if (this.options.scoped_task) {
          // Observation validation is not an access grant. Keep the original
          // request/source lineage; only the genuinely bound execution view
          // supplies this command's cwd boundary. Never accept their union.
          readCodexScopedRequestBindingV01(this.options.scoped_task, this.request);
          await assertCodexScopedSnapshotCurrentV01(this.options.scoped_task);
          relativeScopeForRootV01(this.executionRoot, this.request.root_scope.path_flavor, cwd);
        } else relativeScopeForHostPathV01(this.request, cwd);
      }
      this.observedCommands.push({
        command_id: itemId,
        summary: publicSafeCommandSummaryV01(command),
        command_fingerprint: createProtocolSha256V01(command),
        started_at: millisTimestampV01(envelope.startedAtMs),
        finished_at: millisTimestampV01(envelope.completedAtMs) ?? this.now(),
        exit_code: Number.isSafeInteger(item.exitCode)
          ? Number(item.exitCode)
          : null,
        status:
          item.status === "completed"
            ? "completed"
            : item.status === "failed"
              ? "failed"
              : item.status === "declined"
                ? "blocked"
                : "unknown",
      });
      this.observedActions.push("host_command_item_completed");
    }
    if (item.type === "fileChange" && Array.isArray(item.changes)) {
      for (const change of item.changes.slice(
        0,
        this.request.policy.max_changed_files,
      )) {
        if (!isObjectV01(change)) continue;
        let relative: string;
        try {
          relative = repositoryRelativeFileChangePathV01(
            this.request,
            requiredStringV01(change.path, "codex_file_change_path_invalid"),
          );
        } catch (error) {
          if (
            error instanceof CodexProtocolErrorV01 &&
            error.code === "codex_file_change_path_outside_root"
          ) {
            throw this.reconciliationError(error.code);
          }
          throw error;
        }
        this.observedChangedFiles.push({
          repository_relative_path: relative,
          change_kind: changeKindV01(change.kind),
          before_hash: null,
          after_hash: null,
        });
      }
      this.observedActions.push("host_file_change_item_completed");
    }
  }

  private async reportCheckpointV01(
    item: Record<string, unknown>,
    completed: boolean,
  ): Promise<void> {
    const checkpointKind =
      item.type === "commandExecution"
        ? "command_execution"
        : item.type === "fileChange"
          ? "file_change"
          : null;
    if (!checkpointKind) return;
    const itemId = requiredOpaqueIdV01(item.id, "codex_item_id_invalid");
    const operationRef = createProtocolSha256V01(
      canonicalizeProtocolValueV01({
        operation_identity_version: "native_host_operation_identity.v0.1",
        run_id: this.request.run_id,
        item_id: itemId,
        operation_class: checkpointKind,
      }),
    );
    const status = !completed
      ? "active"
      : item.status === "completed"
        ? "completed"
        : item.status === "failed"
          ? "failed"
          : item.status === "declined"
            ? "blocked"
            : "unknown";
    const changeCount =
      checkpointKind === "file_change" && Array.isArray(item.changes)
        ? Math.min(item.changes.length, this.request.policy.max_changed_files)
        : null;
    // The lifecycle sink contract exposes no closed transient-storage error
    // class. Until it does, every checkpoint refusal is fail-visible so a
    // malformed producer cannot yield an apparently complete result with a
    // missing durable timeline event.
    await this.reportLifecycle({
      event_kind: "work_checkpoint",
      state: "running",
      coverage: "observed",
      host_refs: this.currentHostRefs(),
      bounded_metadata: {
        checkpoint_kind: checkpointKind,
        phase: completed ? "completed" : "started",
        status,
        operation_ref: operationRef,
        certainty: !completed
          ? "started"
          : status === "completed"
            ? "completed"
            : status === "failed"
              ? "failed"
              : status === "blocked"
                ? "cancelled"
                : "started",
        change_count: changeCount,
      },
    });
  }

  private resolveTerminalFromTurn(value: unknown, source: CodexTerminalSourceV01): void {
    const turn = objectV01(value, "codex_turn_completed_invalid");
    if (this.candidateCanary && (!Array.isArray(turn.items) || turn.items.some((item) =>
      !isObjectV01(item) || !["userMessage", "agentMessage", "reasoning"].includes(String(item.type)))))
      throw new CodexProtocolErrorV01("codex_candidate_canary_unexpected_effect");
    this.assertTurnIdentity(turn.id);
    const status = stringV01(turn.status);
    if (
      !status ||
      !CURRENT_THREAD_TURN_COMPATIBILITY_V01.terminal_statuses.includes(status)
    ) {
      throw this.reconciliationError("codex_turn_terminal_status_invalid");
    }
    const fingerprint = createProtocolSha256V01(
      canonicalizeProtocolValueV01(minimizedTurnTerminalMaterialV01(turn)),
    );
    if (this.terminalObserved) {
      if (this.terminalObserved.fingerprint !== fingerprint) {
        throw this.reconciliationError("codex_turn_completion_conflict");
      }
      return;
    }
    const terminal = { turn, status, fingerprint, source } as CodexTurnTerminalV01;
    this.terminalObserved = terminal;
    this.observe("terminal_observed", status);
    this.terminalDeferred.resolve(terminal);
  }

  private async finishFromTerminal(
    terminal: CodexTurnTerminalV01,
  ): Promise<void> {
    if (terminal.status === "completed") {
      if (this.firstStartup) {
        // Drain events through EOF before accepting the canary result.
        await this.cleanupTransport();
        if (this.transport!.failure || this.fatalError || this.stopRequest || this.control.cancellation_signal.aborted)
          throw firstNativeDrift();
      }
      let payload: CodexHostStructuredResultV01;
      try {
        payload = parseStructuredResultFromTurnV01(terminal.turn, this.request.result_return.max_result_bytes);
      } catch (error) {
        this.resultAdmissionDiagnostic = projectCodexResultAdmissionDiagnosticV01(error, "structured_result_parsing");
        throw error;
      }
      if (this.scopedLaunch && (payload.changed_files.length || payload.artifacts.length || this.observedChangedFiles.length))
        throw new CodexProtocolErrorV01("codex_scoped_result_effect_refused");
      if (this.candidateCanary && (payload.commands.length || payload.changed_files.length || payload.artifacts.length || payload.observed_actions.length))
        throw new CodexProtocolErrorV01("codex_candidate_canary_unexpected_effect");
      if ((this.candidateCanary?.native_auth || this.firstStartup) && (payload.summary !== "AUGNES_CANARY_OK" || payload.checks.length ||
          payload.skipped_checks.length || payload.uncertainty.length || payload.gaps.length || payload.proposed_next_steps.length))
        throw new CodexProtocolErrorV01("codex_candidate_canary_expected_output_missing");
      // Apply the same final contract before handing off the result, while the
      // invocation's bounded recorder is still connected. The normal consumer
      // independently retains its final validation; no repaired answer is used.
      let result: NativeHostResultV01;
      try { result = assertNativeHostResultV01(this.request, this.buildCompletedResult(payload)); }
      catch (error) {
        this.resultAdmissionDiagnostic = projectCodexResultAdmissionDiagnosticV01(error, "native_result_validation");
        throw error;
      }
      this.resultDeferred.resolve(result);
      return;
    }
    if (terminal.status === "interrupted") {
      // A restarted server can report an interrupted turn without a stop
      // request from this invocation. Preserve the outcome and its provenance.
      const reason = this.control.resume_binding && !this.stopRequest
        ? "codex_turn_interrupted_on_resume"
        : this.stopRequest?.reason === "timeout"
          ? "native_host_timeout"
          : "native_host_cancelled";
      this.resultDeferred.resolve(this.buildBoundaryResult("cancelled", reason));
      return;
    }
    if (this.options.observe) {
      try {
        this.failedTerminalDiagnostic = projectFailedTerminalDiagnosticV01(
          terminal.turn, terminal.source, this.request,
        );
      } catch {
        // Optional extraction cannot change the accepted failure or its cleanup.
        this.failedTerminalDiagnosticCaptureFailure = "projection_failed";
      }
    }
    if (this.incidentMessageHook) {
      try {
        const incident = deepFreezeAdapterValueV01({
          run_id: this.request.run_id, process_id: this.transport?.processId ?? null,
          thread_id: this.threadId, turn_id: this.turnId, observed_at_ms: Date.now(),
          diagnostic: projectFailedTerminalDiagnosticV01(terminal.turn, terminal.source, this.request),
          ...boundedIncidentMessageV01(terminal.turn),
        });
        try {
          this.incidentMessageHook(incident);
          this.incidentMessageCaptureStatus = "delivered";
        } catch {
          this.incidentMessageCaptureStatus = "hook_failed";
        }
      } catch {
        this.incidentMessageCaptureStatus = "projection_failed";
      }
    }
    this.resultDeferred.resolve(this.buildBoundaryResult("failed", "codex_turn_failed"));
  }

  private buildCompletedResult(
    payload: CodexHostStructuredResultV01,
  ): NativeHostResultV01 {
    const finishedAt = this.now();
    const changedFiles = uniqueChangedFilesV01([
      ...this.observedChangedFiles,
      ...payload.changed_files,
    ]).slice(0, this.request.policy.max_changed_files);
    const checks = uniqueChecksV01([
      {
        check_id: this.candidateCanary ? "candidate_canary_prompt_delivery" : "validated_packet_delivery",
        required: true,
        status: "passed",
        summary:
          this.candidateCanary ? "The fixed canary prompt was delivered through the bounded App Server turn input." : "The exact admitted packet was delivered through the bounded App Server turn input.",
      },
      ...payload.checks,
    ]).slice(0, this.request.policy.max_checks);
    const returnedCheckIds = new Set([
      ...checks.map((check) => check.check_id),
      ...payload.skipped_checks.map((check) => check.check_id),
    ]);
    const skippedChecks = [
      ...payload.skipped_checks,
      ...this.request.packet.constraints.required_checks
        .filter((checkId) => !returnedCheckIds.has(checkId))
        .map((checkId) => ({
          check_id: checkId,
          required: true,
          reason:
            "The native host did not return a bounded status for this required check.",
        })),
    ].slice(0, this.request.policy.max_checks);
    return {
      result_version: NATIVE_HOST_RESULT_VERSION_V01,
      request_id: this.request.request_id,
      run_id: this.request.run_id,
      outcome: "completed",
      public_stop_reason: null,
      started_at: this.startedAt,
      finished_at: finishedAt,
      host_refs: this.currentHostRefs(),
      adapter_version: CODEX_APP_SERVER_ADAPTER_VERSION_V01,
      capability_version: CODEX_APP_SERVER_CAPABILITY_VERSION_V01,
      changed_files: changedFiles,
      artifacts: payload.artifacts,
      observed_actions: uniqueSortedV01([
        this.candidateCanary ? "candidate_canary_prompt_delivered" : "validated_packet_delivered_to_native_host",
        "structured_app_server_turn_completed",
        ...this.observedActions,
        ...payload.observed_actions,
      ]).slice(0, 64),
      commands: mergeCommandsV01(this.observedCommands, payload.commands).slice(
        0,
        this.request.policy.max_commands,
      ),
      checks,
      skipped_checks: skippedChecks,
      model_invocation_receipt_refs: [],
      summary: payload.summary,
      uncertainty: payload.uncertainty,
      gaps: payload.gaps,
      proposed_next_steps: payload.proposed_next_steps,
      capability_coverage: [
        observedNativeHostTransportCoverageV01(this.request.request_id, {
          capability: this.candidateCanary ? "candidate_canary_prompt_delivery" : "validated_packet_delivery",
          source_ref: this.request.task_context_packet_ref,
          notes: [
            this.candidateCanary ? "Augnes delivered the fixed canary prompt; no task packet was sent." : "Augnes rendered and delivered the exact admitted packet to the configured native host.",
          ],
        }),
        observedNativeHostTransportCoverageV01(this.request.request_id, {
          capability: "codex_thread_turn_lifecycle",
          source_ref: this.turnRef,
          notes: [
            "Stable App Server thread and turn identifiers were observed.",
          ],
        }),
        {
          capability: "repository_actions_and_checks",
          coverage: "host_attested",
          source_ref: this.turnRef,
          notes: [
            "Commands, changes, and checks are host-attested unless independently observed by Augnes.",
          ],
        },
        {
          capability: "native_host_internal_model_activity",
          coverage: "unsupported",
          source_ref: null,
          notes: [
            "Native-host-internal model activity is outside Augnes-owned R4 Model Gateway coverage.",
          ],
        },
      ],
      adapter_extension: {
        extension_version: "codex_app_server_result_extension.v0.1",
        adapter_kind: "codex_app_server",
        bounded_metadata: {
          execution_kind: "live_local_app_server",
          live_host_invoked: true,
          packet_delivery_initiated: !this.candidateCanary && this.packetDeliveryInitiated,
          ...this.candidateEvidenceMetadataV01(),
          ...this.snapshotEvidenceMetadataV01(),
          app_server_transport: "stdio_jsonl",
          experimental_api: Boolean(this.scopedLaunch),
          ...(this.scopedLaunch && this.options.scoped_task ? {
            scoped_task_contract: SCOPED_CODEX_CONTRACT_V01,
            scoped_task_fingerprint: this.options.scoped_task!.fingerprint,
            scoped_configuration_fingerprint: this.scopedLaunch.configuration_fingerprint,
            ...(this.managedRuntimeSelection?.scoped_code_mode ? {
              scoped_code_mode_profile_fingerprint: this.managedRuntimeSelection.scoped_code_mode.profile_fingerprint,
              scoped_managed_manifest_fingerprint: this.managedRuntimeSelection.store_manifest_fingerprint,
            } : {}),
            requested_model: SCOPED_CODEX_MODEL_V01, observed_model_selection: SCOPED_CODEX_MODEL_V01,
            requested_effort: SCOPED_CODEX_EFFORT_V01, observed_effort_selection: SCOPED_CODEX_EFFORT_V01,
            backend_serving_identity: "unknown", cold_isolation_claimed: false,
          } : {}),
          cli_version: this.cliVersion,
          raw_provider_payload_included: false,
          ...(this.isolatedAuthObservation
            ? {
                isolated_auth_projection_fingerprint:
                  this.isolatedAuthObservation.projection_fingerprint,
                isolated_auth_observation_fingerprint:
                  this.isolatedAuthObservation.integrity.fingerprint,
                isolated_state_root_fingerprint:
                  this.isolatedAuthObservation.state_root_fingerprint,
                ephemeral_thread: true,
                shared_state_observed: false,
                attempt_auth_material_persisted: false,
                auth_material_exposed_outside_app_server_launch_boundary: false,
                repository_command_auth_material_inherited: false,
                isolated_instruction_sources_empty:
                  this.isolatedInstructionSourcesObservedEmpty,
              }
            : {}),
        },
      },
    };
  }

  private snapshotEvidenceMetadataV01(): Record<string, string | boolean> {
    if (!this.options.scoped_task) return {};
    const snapshot = readCodexScopedSnapshotV01(this.options.scoped_task);
    return { input_profile: snapshot.profile, input_snapshot_fingerprint: snapshot.fingerprint,
      source_snapshot_request_binding: readCodexScopedRequestBindingV01(this.options.scoped_task, this.request),
      snapshot_describes_current_source: false };
  }

  private candidateEvidenceMetadataV01(): Record<string, string | boolean> {
    return this.candidateCanary ? {
      candidate_evidence_only: true, runtime_qualified: false, production_selected: false,
      synthetic_fixture: this.candidateCanary.synthetic,
      ...(this.firstStartup ? { first_native_review_fingerprint: this.firstStartup.review.review_fingerprint } : {}),
      canary_prompt_delivery_initiated: this.packetDeliveryInitiated,
      candidate_receipt_fingerprint: this.options.candidate_canary!.receipt_fingerprint,
      compatibility_profile_fingerprint: this.candidateCanary.profile_fingerprint,
      ...(this.options.candidate_canary!.native_auth ? {
        native_auth_profile_fingerprint: this.options.candidate_canary!.native_auth.profile_fingerprint,
        native_context_fingerprint: this.options.candidate_canary!.native_auth.context_fingerprint,
        candidate_configuration_fingerprint: this.options.candidate_canary!.native_auth.configuration_fingerprint,
        authentication_host_managed: true, credential_extraction: false, cold_isolation_claimed: false,
      } : {}),
    } : {};
  }

  private buildBoundaryResult(
    outcome: "failed" | "cancelled" | "unavailable",
    reason: string,
  ): NativeHostResultV01 {
    const finishedAt = this.now();
    return {
      result_version: NATIVE_HOST_RESULT_VERSION_V01,
      request_id: this.request.request_id,
      run_id: this.request.run_id,
      outcome,
      public_stop_reason: reason,
      started_at: this.startedAt,
      finished_at: finishedAt,
      host_refs: this.currentHostRefs(),
      adapter_version: CODEX_APP_SERVER_ADAPTER_VERSION_V01,
      capability_version: CODEX_APP_SERVER_CAPABILITY_VERSION_V01,
      changed_files: [],
      artifacts: [],
      observed_actions: ["codex_app_server_boundary_result"],
      commands: this.observedCommands.slice(
        0,
        this.request.policy.max_commands,
      ),
      checks: this.packetDeliveryInitiated
        ? [
            {
              check_id: this.candidateCanary ? "candidate_canary_prompt_delivery" : "validated_packet_delivery",
              required: true,
              status: "passed",
              summary:
                this.candidateCanary ? "The fixed canary prompt was delivered before the bounded terminal failure." : "The exact admitted packet was delivered before the bounded terminal failure.",
            },
          ]
        : [],
      skipped_checks: [
        ...(!this.packetDeliveryInitiated
          ? [
              {
                check_id: this.candidateCanary ? "candidate_canary_prompt_delivery" : "validated_packet_delivery",
                required: true,
                reason: `${this.candidateCanary ? "Canary prompt" : "Packet"} delivery did not complete because ${reason}.`,
              },
            ]
          : []),
        ...this.request.packet.constraints.required_checks.map((checkId) => ({
          check_id: checkId,
          required: true,
          reason: `Check was not completed because ${reason}.`,
        })),
      ],
      model_invocation_receipt_refs: [],
      summary:
        outcome === "unavailable"
          ? "The optional local Codex App Server capability was unavailable."
          : "The local Codex App Server run did not complete successfully.",
      uncertainty: [],
      gaps: ["No successful structured Codex result was admitted."],
      proposed_next_steps: ["Review the public status before retrying."],
      capability_coverage: [
        observedNativeHostTransportCoverageV01(this.request.request_id, {
          capability: "codex_app_server_lifecycle",
          source_ref: this.connectionRef,
          notes: [`Public-safe terminal reason: ${reason}.`],
        }),
      ],
      adapter_extension: {
        extension_version: "codex_app_server_result_extension.v0.1",
        adapter_kind: "codex_app_server",
        bounded_metadata: {
          execution_kind: "live_local_app_server",
          live_host_invoked:
            this.transport !== null || this.isolatedPreflightSession !== null,
          packet_delivery_initiated: !this.candidateCanary && this.packetDeliveryInitiated,
          ...this.candidateEvidenceMetadataV01(),
          ...this.snapshotEvidenceMetadataV01(),
          app_server_transport: "stdio_jsonl",
          experimental_api: false,
          cli_version: this.cliVersion,
          raw_provider_payload_included: false,
          ...(this.isolatedAuthObservation
            ? {
                isolated_auth_projection_fingerprint:
                  this.isolatedAuthObservation.projection_fingerprint,
                isolated_auth_observation_fingerprint:
                  this.isolatedAuthObservation.integrity.fingerprint,
                isolated_state_root_fingerprint:
                  this.isolatedAuthObservation.state_root_fingerprint,
                ephemeral_thread: true,
                shared_state_observed: false,
                attempt_auth_material_persisted: false,
                auth_material_exposed_outside_app_server_launch_boundary: false,
                repository_command_auth_material_inherited: false,
                isolated_instruction_sources_empty:
                  this.isolatedInstructionSourcesObservedEmpty,
              }
            : {}),
        },
      },
    };
  }

  private requestStop(request: NativeHostStopRequestV01): Promise<void> {
    if (this.stopPromise) return this.stopPromise;
    this.stopRequest = request;
    this.resumeApprovals?.resolve(false);
    this.stopSignal.resolve();
    this.stopPromise = this.stopInvocation(request);
    return this.stopPromise;
  }

  private async stopInvocation(
    request: NativeHostStopRequestV01,
  ): Promise<void> {
    await this.reportLifecycle({
      event_kind: "stop_requested",
      state: "cancelling",
      coverage: "enforced",
      host_refs: this.currentHostRefs(),
      bounded_metadata: { reason: request.reason },
    }).catch(() => undefined);
    if (this.control.resume_binding && !this.resumedTurn) {
      // Settle only the reconnect. execute() preserves the original refs for
      // reconciliation, even if shutdown rejects a pending read or resume.
      await this.cleanupTransport();
      return;
    }
    if (!this.transport || !this.threadId || !this.turnId) {
      await this.cleanupTransport();
      if (this.threadStartSent || this.turnStartSent) {
        throw this.reconciliationError("codex_interrupt_identity_unavailable");
      }
      return;
    }
    if (this.terminalObserved || this.resumedTurn === "terminal") {
      await this.awaitApprovalResolutionSettlements();
      await this.cleanupTransport();
      return;
    }
    this.observe("interrupt_requested", request.reason);
    try {
      await this.transport.request(
        "turn/interrupt",
        { threadId: this.threadId, turnId: this.turnId },
        Math.max(100, Math.floor(this.control.stop_settle_timeout_ms / 3)),
      );
    } catch {
      await this.cleanupTransport();
      throw this.reconciliationError("codex_turn_interrupt_unconfirmed");
    }
    const terminal = await withinV01(
      this.terminalDeferred.promise,
      Math.max(100, Math.floor(this.control.stop_settle_timeout_ms / 3)),
    );
    if (!terminal || terminal.status !== "interrupted") {
      await this.cleanupTransport();
      throw this.reconciliationError("codex_turn_interrupt_unconfirmed");
    }
    this.terminalObserved = terminal;
    await this.awaitApprovalResolutionSettlements();
    await this.cleanupTransport();
  }

  private async awaitApprovalResolutionSettlements(): Promise<void> {
    // Take the snapshot at terminal observation. Requests can arrive during
    // interrupt. Removal already requires the exact durable resolution.
    const settlements = [...this.activeServerRequests.entries()].map(([requestId, active]) => ({
      expected: {
        request_id: requestId,
        request_fingerprint: active.request_fingerprint,
        approval_id: active.approval_id,
        approval_fingerprint: active.approval_fingerprint,
      } satisfies CodexApprovalResolutionIdentityV01,
      settled: active.resolution_settled.promise,
    }));
    if (settlements.length === 0) return;
    const observed = await withinV01(
      Promise.all(settlements.map((settlement) => settlement.settled)),
      Math.max(100, Math.floor(this.control.stop_settle_timeout_ms / 3)),
    );
    if (
      !observed ||
      observed.some(
        (identity, index) =>
          canonicalizeProtocolValueV01(identity) !==
          canonicalizeProtocolValueV01(settlements[index]!.expected),
      )
    ) {
      throw this.reconciliationError(
        "codex_approval_resolution_settlement_unconfirmed",
      );
    }
  }

  private async cleanupTransport(): Promise<void> {
    if (this.cleanupSettled) return;
    // Abandon any adapter-owned approval wait before transport teardown so a
    // disconnect cannot leave shutdown waiting forever on a server request.
    this.resumeApprovals?.resolve(false);
    this.stopSignal.resolve();
    try {
      if (!this.transport) {
        if (this.isolatedPreflightSession) {
          const settled =
            await this.isolatedPreflightSession.shutdownAndCleanupV01();
          if (!settled)
            throw new CodexProtocolErrorV01(
              "codex_process_tree_unsettled",
            );
          this.isolatedPreflightSession = null;
        }
        this.cleanupSettled = true;
        return;
      }
      const settled = await this.transport.shutdown();
      if (!settled) {
        throw new CodexProtocolErrorV01("codex_process_tree_unsettled");
      }
      this.cleanupSettled = true;
    } finally {
      this.activeServerRequests.clear();
      this.recentResolvedServerRequests.clear();
      this.observe("server_request_state_cleared");
    }
  }

  private assertNotificationBinding(value: Record<string, unknown>): void {
    if (value.threadId !== undefined) this.assertThreadIdentity(value.threadId);
    if (value.turnId !== undefined) this.assertTurnIdentity(value.turnId);
  }

  private assertThreadIdentity(value: unknown): void {
    const observed = requiredOpaqueIdV01(value, "codex_thread_id_invalid");
    // App Server may emit a thread-bound notification in the same stdout
    // chunk as thread/start's response. The response continuation cannot bind
    // the new thread until the current JSONL dispatch returns, so bind the
    // first observed ID only after the exact start request was sent. The
    // response must still match this binding before turn/start can proceed.
    if (!this.threadId && this.threadStartSent) {
      this.threadId = observed;
      this.threadRef = externalRefV01(
        "host_thread",
        observed,
        this.now(),
        "direct_local_observation",
      );
      return;
    }
    if (!this.threadId || observed !== this.threadId) {
      throw this.reconciliationError("codex_thread_identity_mismatch");
    }
  }

  private assertTurnIdentity(value: unknown): void {
    const observed = requiredOpaqueIdV01(value, "codex_turn_id_invalid");
    // App Server may emit turn/started before the turn/start response is read.
    // Bind that first observed ID only after the exact turn/start request was
    // sent, and still reject every later mismatch.
    if (!this.turnId && this.turnStartSent) {
      this.turnId = observed;
      this.turnRef = externalRefV01(
        "host_turn",
        observed,
        this.now(),
        "direct_local_observation",
      );
      return;
    }
    if (!this.turnId || observed !== this.turnId) {
      throw this.reconciliationError("codex_turn_identity_mismatch");
    }
  }

  private async reportLifecycle(
    input: Omit<
      NativeHostLifecycleEventV01,
      "event_id" | "run_id" | "observed_at"
    >,
  ): Promise<void> {
    if (!this.control.lifecycle_sink) return;
    const observedAt = this.now();
    const boundedMetadata = requestSourceBindingMetadataForLifecycleEventV01({
      event_kind: input.event_kind,
      request: this.request,
      existing_metadata: input.bounded_metadata,
    });
    const eventMaterial = {
      run_id: this.request.run_id,
      event_kind: input.event_kind,
      state: input.state,
      host_refs: input.host_refs,
      bounded_metadata: boundedMetadata,
    };
    await this.control.lifecycle_sink.report_event({
      event_id: `native-host-event:${createHash("sha256")
        .update(canonicalizeProtocolValueV01(eventMaterial))
        .digest("hex")
        .slice(0, 24)}`,
      run_id: this.request.run_id,
      observed_at: observedAt,
      ...input,
      bounded_metadata: boundedMetadata,
    });
  }

  private currentHostRefs(): ExternalRefV01[] {
    return [
      this.connectionRef,
      this.threadRef,
      this.sessionRef,
      this.turnRef,
    ].filter((value): value is ExternalRefV01 => value !== null);
  }

  private reconciliationError(
    code: string,
  ): NativeHostReconciliationRequiredErrorV01 {
    return new NativeHostReconciliationRequiredErrorV01(code);
  }

  private observe(
    kind: CodexAppServerAdapterObservationV01["kind"],
    publicReason?: string,
  ): void {
    this.options.observe?.({
      kind,
      run_id: this.request.run_id,
      process_id:
        this.transport?.processId ??
        this.isolatedPreflightSession?.process_id ??
        null,
      thread_id: this.threadId,
      turn_id: this.turnId,
      timeout_ms: this.control.timeout_ms,
      stop_settle_timeout_ms: this.control.stop_settle_timeout_ms,
      observed_at_ms: Date.now(),
      active_server_request_count: this.activeServerRequests.size,
      recent_resolved_server_request_count:
        this.recentResolvedServerRequests.size,
      ...(publicReason ? { public_reason: publicReason } : {}),
      ...(kind === "result_admission_rejected" && this.resultAdmissionDiagnostic
        ? { result_admission_diagnostic: this.resultAdmissionDiagnostic } : {}),
      ...(kind === "settled" && this.failedTerminalDiagnostic
        ? { failed_terminal_diagnostic: this.failedTerminalDiagnostic } : {}),
      ...(kind === "settled" && this.failedTerminalDiagnosticCaptureFailure
        ? { failed_terminal_diagnostic_capture_failure: this.failedTerminalDiagnosticCaptureFailure } : {}),
      ...(kind === "settled" && this.incidentMessageCaptureStatus
        ? { incident_message_capture_status: this.incidentMessageCaptureStatus } : {}),
    });
  }
}

export function classifyRepositoryEnvelopeCommandV01(
  command: string | null,
): NativeHostApprovalRequestV01["repository_envelope_classification"] {
  if (!command) return "approval_required";
  const normalized = command.trim().toLowerCase();
  if (!normalized || /[\n\r]/u.test(normalized)) return "approval_required";
  if (
    /(^|[;&|()\s])(curl|wget|ssh|scp|sftp|nc|ncat|telnet|gh|hub|sudo|doas|launchctl|systemctl|service|security|keychain)(\s|$)/u.test(
      normalized,
    ) ||
    /(^|\s)git\s+(push|fetch|pull|clone|remote)(\s|$)/u.test(normalized) ||
    /(^|\s)(npm|pnpm|yarn|bun)\s+(install|add|remove|update|upgrade|publish|login|logout|whoami|ci)(\s|$)/u.test(
      normalized,
    ) ||
    /(^|\s)(docker|podman|kubectl|helm|terraform|ansible)(\s|$)/u.test(
      normalized,
    ) ||
    /(^|\s)(deploy|release|publish)(\s|$)/u.test(normalized)
  ) {
    return "refused";
  }
  if (/[;&|`]|\$\(|>|</u.test(normalized)) return "approval_required";
  if (
    /^(git\s+(status|diff|log|show|rev-parse|ls-files|branch|switch|checkout|add)\b|git\s+commit\b.*(?:--no-verify|-n)(?:\s|$)|(?:npm|pnpm|yarn|bun)\s+(?:test|run)\b|(?:npx\s+)?(?:tsc|eslint|prettier|vitest|jest|playwright)\b)/u.test(
      normalized,
    )
  ) {
    return "preauthorized";
  }
  return "approval_required";
}

class CodexStdioJsonRpcTransportV01 {
  readonly started: Promise<void>;
  readonly closed: Promise<{
    code: number | null;
    signal: NodeJS.Signals | null;
  }>;
  readonly processId: number | null;
  private readonly child: ChildProcessWithoutNullStreams;
  private readonly startedDeferred = deferredV01<void>();
  private readonly closedDeferred = deferredV01<{
    code: number | null;
    signal: NodeJS.Signals | null;
  }>();
  private readonly pending = new Map<string, PendingRpcV01>();
  private readonly recentResponses = new Map<string, string>();
  private readonly serverTasks = new Set<Promise<void>>();
  private readonly notificationTasks = new Set<Promise<void>>();
  // This is a transport-task guard. The invocation's activeServerRequests map
  // remains authoritative for the longer approval lifecycle through the
  // matching serverRequest/resolved notification.
  private inFlightServerRequestHandlerCount = 0;
  private stdoutBuffer = Buffer.alloc(0);
  private closing = false;
  private shutdownPromise: Promise<boolean> | null = null;
  private protocolFailure: Error | null = null;
  private readonly knownOwnedProcessIds = new Set<number>();
  private readonly processTreeObserver: ReturnType<typeof setInterval> | null;
  private handlers: {
    onNotification(method: string, params: unknown): Promise<void>;
    onServerRequest: CodexServerRequestHandlerV01;
  };

  get failure(): Error | null {
    return this.protocolFailure;
  }

  get recentResponseCount(): number {
    return this.recentResponses.size;
  }

  constructor(
    input: (
      | {
          spawned_child: ChildProcessWithoutNullStreams;
        }
      | {
          command: string;
          args: string[];
          cwd: string;
          environment: NodeJS.ProcessEnv;
          spawned_child?: never;
        }
    ) & {
      onNotification(method: string, params: unknown): Promise<void>;
      onServerRequest: CodexServerRequestHandlerV01;
    },
  ) {
    this.handlers = {
      onNotification: input.onNotification,
      onServerRequest: input.onServerRequest,
    };
    this.child =
      "spawned_child" in input
        ? input.spawned_child!
        : spawn(input.command, input.args, {
            cwd: input.cwd,
            env: input.environment,
            detached: false,
            shell: false,
            windowsHide: true,
            stdio: ["pipe", "pipe", "pipe"],
          });
    this.processId = this.child.pid ?? null;
    if (this.processId) this.knownOwnedProcessIds.add(this.processId);
    this.processTreeObserver = this.processId
      ? setInterval(() => this.captureOwnedProcessTree(), 250)
      : null;
    this.processTreeObserver?.unref();
    this.started = this.startedDeferred.promise;
    this.closed = this.closedDeferred.promise;
    if (this.child.pid !== undefined) this.startedDeferred.resolve();
    else this.child.once("spawn", () => this.startedDeferred.resolve());
    this.child.once("error", (error) => {
      const normalized =
        (error as NodeJS.ErrnoException).code === "ENOENT"
          ? new CodexCapabilityErrorV01("codex_executable_absent")
          : new CodexCapabilityErrorV01("codex_app_server_spawn_failed");
      this.startedDeferred.reject(normalized);
      this.fail(normalized);
    });
    this.child.once("close", (code, signal) => {
      this.captureOwnedProcessTree();
      this.closedDeferred.resolve({ code, signal });
      if (!this.closing && !this.protocolFailure) {
        this.rejectPending(
          new CodexProtocolErrorV01("codex_app_server_exited_unexpectedly"),
        );
      }
    });
    // Retain only the two bounded callbacks after spawn. In particular, the
    // launch environment is not captured by any transport listener.
    this.child.stdout.on("data", (chunk: Buffer) => this.onStdout(chunk));
    this.child.stdout.on("error", () => {
      if (!this.closing) {
        this.fail(new CodexProtocolErrorV01("codex_transport_read_failed"));
      }
    });
    this.child.stdin.on("error", () => {
      if (this.closing) return;
      this.fail(new CodexProtocolErrorV01("codex_transport_write_failed"));
    });
    this.child.stderr.setEncoding("utf8");
    // Drain diagnostics so the child cannot block, but retain or expose none
    // of the provider-owned stderr material.
    this.child.stderr.on("data", () => undefined);
    this.child.stderr.on("error", () => {
      if (!this.closing) {
        this.fail(
          new CodexProtocolErrorV01("codex_transport_diagnostic_read_failed"),
        );
      }
    });
    this.child.stdout.resume();
    this.child.stderr.resume();
  }

  request(
    method: string,
    params: unknown,
    timeoutMs = RPC_TIMEOUT_MS,
  ): Promise<unknown> {
    if (this.closing || this.protocolFailure) {
      return Promise.reject(
        this.protocolFailure ??
          new CodexProtocolErrorV01("codex_transport_closed"),
      );
    }
    if (this.pending.size >= MAX_PENDING_REQUESTS) {
      return Promise.reject(
        new CodexProtocolErrorV01("codex_pending_request_bound_exceeded"),
      );
    }
    const id = `augnes:${randomUUID()}`;
    const deferred = deferredV01<unknown>();
    const timer = setTimeout(() => {
      if (!this.pending.delete(id)) return;
      deferred.reject(new CodexProtocolErrorV01("codex_rpc_timeout"));
    }, timeoutMs);
    this.pending.set(id, { method, deferred, timer });
    try {
      this.write({ id, method, params });
    } catch (error) {
      clearTimeout(timer);
      this.pending.delete(id);
      deferred.reject(asErrorV01(error));
    }
    return deferred.promise;
  }

  notify(method: string, params: unknown): void {
    this.write({ method, params });
  }

  replaceHandlersV01(input: {
    onNotification(method: string, params: unknown): Promise<void>;
    onServerRequest: CodexServerRequestHandlerV01;
  }): void {
    if (
      this.closing ||
      this.protocolFailure ||
      this.pending.size !== 0 ||
      this.serverTasks.size !== 0 ||
      this.notificationTasks.size !== 0 ||
      this.inFlightServerRequestHandlerCount !== 0
    )
      throw new CodexProtocolErrorV01(
        "codex_isolated_auth_execution_transfer_unsettled",
      );
    this.handlers = {
      onNotification: input.onNotification,
      onServerRequest: input.onServerRequest,
    };
  }

  async settleNotifications(): Promise<void> {
    while (this.notificationTasks.size > 0) {
      await Promise.allSettled([...this.notificationTasks]);
    }
  }

  shutdown(): Promise<boolean> {
    this.shutdownPromise ??= this.performShutdown();
    return this.shutdownPromise;
  }

  private onStdout(chunk: Buffer): void {
    if (this.protocolFailure) return;
    this.stdoutBuffer = Buffer.concat([this.stdoutBuffer, chunk]);
    if (this.stdoutBuffer.byteLength > MAX_JSONL_BUFFER_BYTES) {
      this.fail(new CodexProtocolErrorV01("codex_jsonl_buffer_bound_exceeded"));
      return;
    }
    while (true) {
      const newline = this.stdoutBuffer.indexOf(0x0a);
      if (newline < 0) break;
      const line = this.stdoutBuffer.subarray(0, newline);
      this.stdoutBuffer = this.stdoutBuffer.subarray(newline + 1);
      if (line.byteLength === 0) continue;
      if (line.byteLength > MAX_JSONL_LINE_BYTES) {
        this.fail(new CodexProtocolErrorV01("codex_jsonl_line_bound_exceeded"));
        return;
      }
      let message: unknown;
      try {
        message = JSON.parse(line.toString("utf8"));
      } catch {
        this.fail(new CodexProtocolErrorV01("codex_jsonl_malformed"));
        return;
      }
      try {
        this.dispatch(message, this.handlers);
      } catch (error) {
        this.fail(asErrorV01(error));
        return;
      }
    }
  }

  private dispatch(
    value: unknown,
    handlers: {
      onNotification(method: string, params: unknown): Promise<void>;
      onServerRequest: CodexServerRequestHandlerV01;
    },
  ): void {
    const message = objectV01(value, "codex_rpc_envelope_invalid");
    const hasId =
      typeof message.id === "string" || typeof message.id === "number";
    const method = stringV01(message.method);
    if (
      hasId &&
      (Object.hasOwn(message, "result") || Object.hasOwn(message, "error"))
    ) {
      if (method) throw new CodexProtocolErrorV01("codex_rpc_response_invalid");
      this.handleResponse(message);
      return;
    }
    if (!method || !Object.hasOwn(message, "params")) {
      throw new CodexProtocolErrorV01("codex_rpc_envelope_invalid");
    }
    if (hasId) {
      if (this.inFlightServerRequestHandlerCount >= MAX_SERVER_REQUESTS) {
        throw new CodexProtocolErrorV01("codex_server_request_bound_exceeded");
      }
      this.inFlightServerRequestHandlerCount += 1;
      const task = handlers
        .onServerRequest(message.id as string | number, method, message.params)
        .then((commit) => {
          if (commit === null) {
            this.fail(new CodexProtocolErrorV01("codex_server_request_unbound"));
            return;
          }
          this.writeServerResponseSafely({ id: message.id, result: commit() });
        })
        .catch((error) => {
          this.writeServerResponseSafely({
            id: message.id,
            error: {
              code: -32000,
              message: publicErrorCodeV01(asErrorV01(error)),
            },
          });
          this.fail(asErrorV01(error));
        })
        .finally(() => {
          this.inFlightServerRequestHandlerCount -= 1;
          this.serverTasks.delete(task);
        });
      this.serverTasks.add(task);
      return;
    }
    const task = handlers
      .onNotification(method, message.params)
      .catch((error) => this.fail(asErrorV01(error)))
      .finally(() => {
        this.notificationTasks.delete(task);
        this.serverTasks.delete(task);
      });
    this.notificationTasks.add(task);
    this.serverTasks.add(task);
  }

  private handleResponse(message: Record<string, unknown>): void {
    const id = requestIdStringV01(message.id);
    if (!id) throw new CodexProtocolErrorV01("codex_rpc_response_id_invalid");
    const hasResult = Object.hasOwn(message, "result");
    const hasError = Object.hasOwn(message, "error");
    if (hasResult === hasError) {
      throw new CodexProtocolErrorV01("codex_rpc_response_invalid");
    }
    const fingerprint = createProtocolSha256V01(
      canonicalizeProtocolValueV01(message),
    );
    const pending = this.pending.get(id);
    if (!pending) {
      const prior = this.recentResponses.get(id);
      if (prior === fingerprint) return;
      throw new CodexProtocolErrorV01(
        prior ? "codex_rpc_response_conflict" : "codex_rpc_response_unknown_id",
      );
    }
    this.pending.delete(id);
    clearTimeout(pending.timer);
    this.recentResponses.set(id, fingerprint);
    while (this.recentResponses.size > MAX_RECENT_RESPONSES) {
      this.recentResponses.delete(this.recentResponses.keys().next().value!);
    }
    if (hasError) {
      const error = isObjectV01(message.error) ? message.error : {};
      const code = Number.isFinite(error.code) ? Number(error.code) : null;
      pending.deferred.reject(
        new CodexRpcErrorV01(
          code === -32601
            ? "codex_required_method_unavailable"
            : "codex_rpc_failed",
          pending.method,
        ),
      );
      return;
    }
    pending.deferred.resolve(message.result);
  }

  private write(value: unknown): void {
    if (this.closing || this.protocolFailure) {
      throw (
        this.protocolFailure ??
        new CodexProtocolErrorV01("codex_transport_closed")
      );
    }
    const line = `${JSON.stringify(value)}\n`;
    if (Buffer.byteLength(line, "utf8") > MAX_JSONL_LINE_BYTES) {
      throw new CodexProtocolErrorV01("codex_client_jsonl_line_bound_exceeded");
    }
    if (!this.child.stdin.write(line, "utf8")) {
      // Backpressure is bounded by the small pending-request map. Node resumes
      // writes itself; no unbounded user payload queue is retained here.
    }
  }

  private writeServerResponseSafely(value: unknown): void {
    if (this.closing || this.protocolFailure) return;
    try {
      this.write(value);
    } catch (error) {
      this.fail(asErrorV01(error));
    }
  }

  private fail(error: Error): void {
    if (this.protocolFailure) return;
    this.protocolFailure = error;
    this.rejectPending(error);
    void this.shutdown();
  }

  private rejectPending(error: Error): void {
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer);
      pending.deferred.reject(error);
    }
    this.pending.clear();
  }

  private async performShutdown(): Promise<boolean> {
    this.closing = true;
    try {
      this.rejectPending(
        this.protocolFailure ??
          new CodexProtocolErrorV01("codex_transport_closed"),
      );
      this.captureOwnedProcessTree();
      this.child.stdin.end();
      const alreadyClosed = await withinV01(
        this.closed,
        GRACEFUL_PROCESS_STOP_MS,
      );
      this.captureOwnedProcessTree();
      const stopped = await stopOwnedProcessTreeV01(this.child, {
        graceful_timeout_ms: alreadyClosed ? 100 : GRACEFUL_PROCESS_STOP_MS,
        forced_timeout_ms: FORCED_PROCESS_STOP_MS,
        additional_owned_pids: this.knownOwnedProcessIds,
      });
      if (!alreadyClosed) await withinV01(this.closed, FORCED_PROCESS_STOP_MS);
      await Promise.allSettled([...this.serverTasks]);
      return stopped.settled;
    } finally {
      if (this.processTreeObserver) clearInterval(this.processTreeObserver);
      this.child.stdout.removeAllListeners();
      this.child.stderr.removeAllListeners();
      this.child.stdin.removeAllListeners();
      this.stdoutBuffer = Buffer.alloc(0);
      this.pending.clear();
      this.recentResponses.clear();
      this.serverTasks.clear();
      this.notificationTasks.clear();
      this.inFlightServerRequestHandlerCount = 0;
    }
  }

  private captureOwnedProcessTree(): void {
    for (const pid of [...this.knownOwnedProcessIds]) {
      for (const descendant of listOwnedDescendantProcessIdsV01(pid)) {
        this.knownOwnedProcessIds.add(descendant);
      }
    }
  }
}

interface PendingRpcV01 {
  method: string;
  deferred: DeferredV01<unknown>;
  timer: ReturnType<typeof setTimeout>;
}

interface ActiveCodexServerRequestV01 {
  wire_id: string | number;
  request_fingerprint: string;
  approval_id: string;
  approval_fingerprint: string;
  decision_fingerprint: string | null;
  resolution_settled: DeferredV01<CodexApprovalResolutionIdentityV01>;
  run_id: string;
  thread_id: string;
  turn_id: string;
}

interface CodexApprovalResolutionIdentityV01 {
  request_id: string;
  request_fingerprint: string;
  approval_id: string;
  approval_fingerprint: string;
}

interface ResolvedCodexServerRequestV01 {
  request_fingerprint: string;
  resolution_fingerprint: string;
  approval_id: string;
  approval_fingerprint: string;
  decision_fingerprint: string;
}

interface DeferredV01<T> {
  promise: Promise<T>;
  resolve(value: T): void;
  reject(error: unknown): void;
}

interface CodexTurnTerminalV01 {
  source: CodexTerminalSourceV01;
  turn: Record<string, unknown>;
  status: "completed" | "failed" | "interrupted";
  fingerprint: string;
}

interface CodexHostStructuredResultV01 {
  result_version: typeof CODEX_HOST_STRUCTURED_RESULT_VERSION_V01;
  summary: string;
  changed_files: NativeHostChangedFileV01[];
  artifacts: NativeHostArtifactV01[];
  observed_actions: string[];
  commands: NativeHostObservedCommandV01[];
  checks: NativeHostObservedCheckV01[];
  skipped_checks: NativeHostSkippedCheckV01[];
  uncertainty: string[];
  gaps: string[];
  proposed_next_steps: string[];
}

class CodexCapabilityErrorV01 extends Error {
  constructor(readonly code: string) {
    super(code);
    this.name = "CodexCapabilityErrorV01";
  }
}

class CodexProtocolErrorV01 extends Error {
  constructor(readonly code: string) {
    super(code);
    this.name = "CodexProtocolErrorV01";
  }
}

class CodexRpcErrorV01 extends Error {
  constructor(
    readonly code: string,
    readonly method: string,
  ) {
    super(code);
    this.name = "CodexRpcErrorV01";
  }
}

export const CODEX_HOST_RESULT_PUBLIC_TEXT_GUIDANCE_V01 =
  "Use bounded descriptions and relative task filenames. Do not include absolute source, snapshot or home paths, file URIs, credentials, raw commands or output, transcripts, hidden reasoning or environment dumps.";

export const CODEX_HOST_STRUCTURED_RESULT_SCHEMA_V01 = {
  description: CODEX_HOST_RESULT_PUBLIC_TEXT_GUIDANCE_V01,
  type: "object",
  additionalProperties: false,
  required: [
    "result_version",
    "summary",
    "changed_files",
    "artifacts",
    "observed_actions",
    "commands",
    "checks",
    "skipped_checks",
    "uncertainty",
    "gaps",
    "proposed_next_steps",
  ],
  properties: {
    result_version: {
      type: "string",
      const: CODEX_HOST_STRUCTURED_RESULT_VERSION_V01,
    },
    summary: { type: "string", maxLength: 4096, description: CODEX_HOST_RESULT_PUBLIC_TEXT_GUIDANCE_V01 },
    changed_files: {
      type: "array",
      maxItems: 128,
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "repository_relative_path",
          "change_kind",
          "before_hash",
          "after_hash",
        ],
        properties: {
          repository_relative_path: {
            description: "Canonical relative task filename, never an absolute path, drive-qualified path or file URI.",
            type: "string",
            minLength: 1,
            maxLength: 4096,
          },
          change_kind: {
            type: "string",
            enum: ["added", "modified", "deleted", "renamed", "unknown"],
          },
          before_hash: {
            anyOf: [
              { type: "null" },
              { type: "string", pattern: "^sha256:[a-f0-9]{64}$" },
            ],
          },
          after_hash: {
            anyOf: [
              { type: "null" },
              { type: "string", pattern: "^sha256:[a-f0-9]{64}$" },
            ],
          },
        },
      },
    },
    artifacts: {
      type: "array",
      maxItems: 128,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["artifact_ref", "summary"],
        properties: {
          artifact_ref: {
            type: "object",
            additionalProperties: false,
            required: [
              "ref_version",
              "ref_type",
              "external_id",
              "observed_at",
              "trust_class",
            ],
            properties: {
              ref_version: {
                type: "string",
                const: "external_ref.v0.1",
              },
              ref_type: { type: "string", minLength: 1, maxLength: 512 },
              external_id: { type: "string", minLength: 1, maxLength: 4096 },
              observed_at: { type: "string", minLength: 1, maxLength: 64 },
              trust_class: {
                type: "string",
                const: "host_attestation",
              },
            },
          },
          summary: { type: "string", minLength: 1, maxLength: 1024, description: CODEX_HOST_RESULT_PUBLIC_TEXT_GUIDANCE_V01 },
        },
      },
    },
    observed_actions: {
      type: "array",
      maxItems: 64,
      items: { type: "string", minLength: 1, maxLength: 512 },
    },
    commands: {
      type: "array",
      maxItems: 128,
      items: {
        type: "object",
        additionalProperties: false,
        required: [
          "command_id",
          "summary",
          "command_fingerprint",
          "started_at",
          "finished_at",
          "exit_code",
          "status",
        ],
        properties: {
          command_id: { type: "string", minLength: 1, maxLength: 512 },
          summary: { type: "string", minLength: 1, maxLength: 1024, description: CODEX_HOST_RESULT_PUBLIC_TEXT_GUIDANCE_V01 },
          command_fingerprint: {
            anyOf: [
              { type: "null" },
              { type: "string", pattern: "^sha256:[a-f0-9]{64}$" },
            ],
          },
          started_at: {
            anyOf: [{ type: "null" }, { type: "string", maxLength: 64 }],
          },
          finished_at: {
            anyOf: [{ type: "null" }, { type: "string", maxLength: 64 }],
          },
          exit_code: { anyOf: [{ type: "null" }, { type: "integer" }] },
          status: {
            type: "string",
            enum: ["completed", "failed", "blocked", "unknown"],
          },
        },
      },
    },
    checks: {
      type: "array",
      maxItems: 128,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["check_id", "required", "status", "summary"],
        properties: {
          check_id: { type: "string", minLength: 1, maxLength: 512 },
          required: { type: "boolean" },
          status: {
            type: "string",
            enum: ["passed", "failed", "blocked", "unknown"],
          },
          summary: { type: "string", minLength: 1, maxLength: 1024, description: CODEX_HOST_RESULT_PUBLIC_TEXT_GUIDANCE_V01 },
        },
      },
    },
    skipped_checks: {
      type: "array",
      maxItems: 128,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["check_id", "required", "reason"],
        properties: {
          check_id: { type: "string", minLength: 1, maxLength: 512 },
          required: { type: "boolean" },
          reason: { type: "string", minLength: 1, maxLength: 1024, description: CODEX_HOST_RESULT_PUBLIC_TEXT_GUIDANCE_V01 },
        },
      },
    },
    uncertainty: {
      type: "array",
      maxItems: 64,
      items: { type: "string", minLength: 1, maxLength: 1024 },
    },
    gaps: {
      type: "array",
      maxItems: 64,
      items: { type: "string", minLength: 1, maxLength: 1024 },
    },
    proposed_next_steps: {
      type: "array",
      maxItems: 64,
      items: { type: "string", minLength: 1, maxLength: 1024 },
    },
  },
} as const;

function renderPacketV01(request: NativeHostRequestV01): string {
  const guide = request.guide_brief;
  const renderedGuide = guide
    ? canonicalizeProtocolValueV01(guide)
    : canonicalizeProtocolValueV01({
        projection_version: "guide_brief_codex_projection.v0.2",
        status: "unavailable",
        unavailable_reason: "current_project_guide_unavailable",
      });
  const rendered = [
    "## GuideBrief — non-authoritative task-start guidance",
    "This section explains current project context and attention. It is not the execution contract and does not override the TaskContextPacket. Unresolved judgment remains unresolved; suggestions are not commands; authority remains with the user and Core gates.",
    renderedGuide,
    "## TaskContextPacket — exact bounded execution contract",
    "Augnes native-host task. Treat this exact TaskContextPacket as selected working context, not project truth.",
    "Stay inside the supplied cwd and sandbox. Ask through the host approval protocol when required.",
    "Before editing, inspect the bounded repository enough to identify task-relevant repository instructions and existing local validation. Run relevant repository-provided validation when present; do not replace it with an ad hoc substitute. An empty required_checks list does not waive this discovery step or authorize inventing a check.",
    "Return only JSON matching the supplied output schema.",
    CODEX_HOST_RESULT_PUBLIC_TEXT_GUIDANCE_V01,
    `Request binding: ${request.request_id}`,
    `Packet fingerprint: ${request.packet.integrity.fingerprint}`,
    canonicalizeProtocolValueV01(request.packet),
    ...(request.mode === "repository_attachment"
      ? [
          "## Repository execution envelope — exact start authority",
          "This one-time Browser-confirmed start permits broad local reversible work only inside the exact repository root. Ordinary reads, edits, bounded checks/builds, and local Git inspection/branch/commit work are permitted through the host sandbox. Networked project commands, downloads, push, GitHub, release, deployment, publication, Browser/Companion/provider/database/runtime/OS credential access, outside-root secret material or writes, destructive changes to pre-existing untracked data, semantic approval, Decision, Transition, accepted-state mutation, and another run remain forbidden or require their separate existing approval boundary. Files already inside the exact repository remain within repository read scope; Augnes does not claim content-based secret unreadability for those files, and their contents must not be exposed through the bounded result surface.",
          canonicalizeProtocolValueV01({
            attachment_id: request.repository_delegation_context?.attachment_id,
            attachment_binding_fingerprint:
              request.repository_delegation_context
                ?.attachment_binding_fingerprint,
            execution_envelope_fingerprint:
              request.repository_delegation_context
                ?.execution_envelope_fingerprint,
            allowed_operation_categories: request.allowed_operation_categories,
            forbidden_operation_categories:
              request.forbidden_operation_categories,
            policy: request.policy,
          }),
        ]
      : []),
  ].join("\n\n");
  if (Buffer.byteLength(rendered, "utf8") > MAX_PROMPT_BYTES) {
    throw new NativeHostContractErrorV01(
      "codex_rendered_packet_bound_exceeded",
    );
  }
  return rendered;
}

function parseStructuredResultFromTurnV01(
  turn: Record<string, unknown>,
  maxBytes: number,
): CodexHostStructuredResultV01 {
  const items = Array.isArray(turn.items) ? turn.items : [];
  const messages = items.filter(
    (item) => isObjectV01(item) && item.type === "agentMessage",
  ) as Record<string, unknown>[];
  const text = stringV01(messages.at(-1)?.text);
  if (!text || Buffer.byteLength(text, "utf8") > maxBytes) {
    throw new NativeHostContractErrorV01(
      "codex_structured_result_missing_or_oversized",
    );
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new NativeHostContractErrorV01("codex_structured_result_malformed");
  }
  const value = objectV01(parsed, "codex_structured_result_invalid");
  const required = new Set([
    "result_version",
    "summary",
    "changed_files",
    "artifacts",
    "observed_actions",
    "commands",
    "checks",
    "skipped_checks",
    "uncertainty",
    "gaps",
    "proposed_next_steps",
  ]);
  if (
    Object.keys(value).length !== required.size ||
    Object.keys(value).some((key) => !required.has(key)) ||
    value.result_version !== CODEX_HOST_STRUCTURED_RESULT_VERSION_V01
  ) {
    throw new NativeHostContractErrorV01(
      "codex_structured_result_shape_invalid",
    );
  }
  return {
    result_version: CODEX_HOST_STRUCTURED_RESULT_VERSION_V01,
    summary: publicTextV01(
      requiredStringV01(value.summary, "codex_result_summary_invalid"),
      4096, "summary",
    ),
    changed_files: arrayV01(value.changed_files, 128).map((item) => {
      const changed = exactObjectV01(
        item,
        "codex_result_changed_file_invalid",
        [
          "repository_relative_path",
          "change_kind",
          "before_hash",
          "after_hash",
        ],
      );
      return {
        repository_relative_path: canonicalizeRepositoryRelativePathV01(
          requiredStringV01(
            changed.repository_relative_path,
            "codex_result_changed_file_path_invalid",
          ),
        ),
        change_kind: changeKindV01(changed.change_kind),
        before_hash: nullableHashV01(changed.before_hash),
        after_hash: nullableHashV01(changed.after_hash),
      };
    }),
    artifacts: arrayV01(value.artifacts, 128).map(normalizeArtifactV01),
    observed_actions: stringArrayV01(value.observed_actions, 64, 512, "observed_actions[]"),
    commands: arrayV01(value.commands, 128).map(normalizeCommandV01),
    checks: arrayV01(value.checks, 128).map(normalizeCheckV01),
    skipped_checks: arrayV01(value.skipped_checks, 128).map(
      normalizeSkippedCheckV01,
    ),
    uncertainty: stringArrayV01(value.uncertainty, 64, 1024, "uncertainty[]"),
    gaps: stringArrayV01(value.gaps, 64, 1024, "gaps[]"),
    proposed_next_steps: stringArrayV01(value.proposed_next_steps, 64, 1024, "proposed_next_steps[]"),
  };
}

function normalizeArtifactV01(value: unknown): NativeHostArtifactV01 {
  const artifact = exactObjectV01(value, "codex_result_artifact_invalid", [
    "artifact_ref",
    "summary",
  ]);
  const ref = exactObjectV01(
    artifact.artifact_ref,
    "codex_result_artifact_ref_invalid",
    ["ref_version", "ref_type", "external_id", "observed_at", "trust_class"],
  );
  if (
    ref.ref_version !== "external_ref.v0.1" ||
    ref.trust_class !== "host_attestation"
  ) {
    throw new NativeHostContractErrorV01("codex_result_artifact_ref_invalid");
  }
  const refType = requiredStringV01(
    ref.ref_type,
    "codex_result_artifact_ref_invalid",
  );
  let externalId = requiredStringV01(
    ref.external_id,
    "codex_result_artifact_ref_invalid",
  );
  if (refType === "repository_relative_artifact") {
    externalId = canonicalizeRepositoryRelativePathV01(externalId);
  }
  return {
    artifact_ref: {
      ref_version: "external_ref.v0.1",
      ref_type: refType,
      external_id: externalId,
      observed_at: requiredStringV01(
        ref.observed_at,
        "codex_result_artifact_ref_invalid",
      ),
      trust_class: "host_attestation",
      provider: "codex",
      host: "app_server",
      compatibility_namespace: CODEX_APP_SERVER_ADAPTER_VERSION_V01,
    },
    summary: publicTextV01(
      requiredStringV01(
        artifact.summary,
        "codex_result_artifact_summary_invalid",
      ),
      1024, "artifacts[].summary",
    ),
  };
}

function normalizeCommandV01(value: unknown): NativeHostObservedCommandV01 {
  const command = exactObjectV01(value, "codex_result_command_invalid", [
    "command_id",
    "summary",
    "command_fingerprint",
    "started_at",
    "finished_at",
    "exit_code",
    "status",
  ]);
  const status = stringV01(command.status);
  if (
    !status ||
    !["completed", "failed", "blocked", "unknown"].includes(status)
  ) {
    throw new NativeHostContractErrorV01("codex_result_command_status_invalid");
  }
  return {
    command_id: requiredOpaqueIdV01(
      command.command_id,
      "codex_result_command_id_invalid",
    ),
    summary: publicTextV01(
      requiredStringV01(
        command.summary,
        "codex_result_command_summary_invalid",
      ),
      1024, "commands[].summary",
    ),
    command_fingerprint: nullableHashV01(command.command_fingerprint),
    started_at: nullableStringV01(command.started_at),
    finished_at: nullableStringV01(command.finished_at),
    exit_code: Number.isSafeInteger(command.exit_code)
      ? Number(command.exit_code)
      : null,
    status: status as NativeHostObservedCommandV01["status"],
  };
}

function normalizeCheckV01(value: unknown): NativeHostObservedCheckV01 {
  const check = exactObjectV01(value, "codex_result_check_invalid", [
    "check_id",
    "required",
    "status",
    "summary",
  ]);
  const status = stringV01(check.status);
  if (!status || !["passed", "failed", "blocked", "unknown"].includes(status)) {
    throw new NativeHostContractErrorV01("codex_result_check_status_invalid");
  }
  return {
    check_id: requiredOpaqueIdV01(
      check.check_id,
      "codex_result_check_id_invalid",
    ),
    required: check.required === true,
    status: status as NativeHostObservedCheckV01["status"],
    summary: publicTextV01(
      requiredStringV01(check.summary, "codex_result_check_summary_invalid"),
      1024, "checks[].summary",
    ),
  };
}

function normalizeSkippedCheckV01(value: unknown): NativeHostSkippedCheckV01 {
  const check = exactObjectV01(value, "codex_result_skipped_check_invalid", [
    "check_id",
    "required",
    "reason",
  ]);
  return {
    check_id: requiredOpaqueIdV01(
      check.check_id,
      "codex_result_skipped_check_id_invalid",
    ),
    required: check.required === true,
    reason: publicTextV01(
      requiredStringV01(
        check.reason,
        "codex_result_skipped_check_reason_invalid",
      ),
      1024, "skipped_checks[].reason",
    ),
  };
}

function repositoryPathsFromPermissionProfileV01(
  request: NativeHostRequestV01,
  permissions: Record<string, unknown>,
): string[] {
  if (!isObjectV01(permissions.fileSystem)) return [];
  const fileSystem = permissions.fileSystem;
  const values = [
    ...(Array.isArray(fileSystem.read) ? fileSystem.read : []),
    ...(Array.isArray(fileSystem.write) ? fileSystem.write : []),
  ];
  if (Array.isArray(fileSystem.entries)) {
    for (const entry of fileSystem.entries) {
      if (!isObjectV01(entry)) continue;
      if (typeof entry.path === "string") values.push(entry.path);
      else if (isObjectV01(entry.path) && typeof entry.path.path === "string") {
        values.push(entry.path.path);
      }
    }
  }
  return uniqueSortedV01(
    values.flatMap((value) =>
      typeof value === "string"
        ? relativeScopeForHostPathV01(request, value)
        : [],
    ),
  );
}

export type CodexAppServerSandboxProjectionV01 =
  | {
      thread_sandbox: "read-only";
      turn_sandbox_policy: {
        type: "readOnly";
        networkAccess: false;
      };
    }
  | {
      thread_sandbox: "workspace-write";
      turn_sandbox_policy: {
        type: "workspaceWrite";
        writableRoots: [string];
        networkAccess: false;
        excludeTmpdirEnvVar: true;
        excludeSlashTmp: true;
      };
    };

const CODEX_PROJECT_SCOPED_WRITE_OPERATION_CATEGORIES_V01 = [
  "project_scoped_command_with_approval",
  "project_scoped_file_change_with_approval",
] as const;
const CODEX_REPOSITORY_WRITE_OPERATION_CATEGORIES_V01 = [
  "repository_file_change_inside_exact_root",
  "bounded_local_repository_command",
  "local_git_inspection_branch_and_commit",
  "bounded_correction_attempt",
] as const;

/**
 * Projects the minimum Codex filesystem sandbox from the already-admitted
 * native-host request. Prompt text and runtime/model intent are deliberately
 * absent: they cannot widen the structured Augnes authority envelope.
 */
export function projectCodexAppServerSandboxV01(
  request: Pick<
    NativeHostRequestV01,
    | "mode"
    | "root_scope"
    | "allowed_operation_categories"
    | "forbidden_operation_categories"
    | "packet_capability_grant"
    | "repository_delegation_context"
    | "policy"
  >,
): CodexAppServerSandboxProjectionV01 {
  const forbidden = new Set([
    ...request.forbidden_operation_categories,
    ...(request.packet_capability_grant?.forbidden_capabilities ?? []),
  ]);
  const allowed = new Set(request.allowed_operation_categories);
  const permits = (category: string) =>
    allowed.has(category) && !forbidden.has(category);
  const projectScopedWrite =
    request.mode !== "repository_attachment" &&
    CODEX_PROJECT_SCOPED_WRITE_OPERATION_CATEGORIES_V01.some(permits);
  const repositoryWrite =
    request.mode === "repository_attachment" &&
    request.repository_delegation_context != null &&
    request.root_scope.repository_ref != null &&
    request.root_scope.root_kind !== "plain_folder" &&
    CODEX_REPOSITORY_WRITE_OPERATION_CATEGORIES_V01.some(permits);
  if (
    request.policy.filesystem === "selected_project_root_only" &&
    request.policy.max_changed_files > 0 &&
    (projectScopedWrite || repositoryWrite)
  ) {
    return {
      thread_sandbox: "workspace-write",
      turn_sandbox_policy: {
        type: "workspaceWrite",
        writableRoots: [request.root_scope.canonical_root],
        networkAccess: false,
        excludeTmpdirEnvVar: true,
        excludeSlashTmp: true,
      },
    };
  }
  return {
    thread_sandbox: "read-only",
    turn_sandbox_policy: {
      type: "readOnly",
      networkAccess: false,
    },
  };
}

function normalizeGrantedPermissionsV01(
  request: NativeHostRequestV01,
  value: unknown,
): Record<string, unknown> {
  if (!isObjectV01(value)) return {};
  const result: Record<string, unknown> = {};
  if (isObjectV01(value.network) && value.network.enabled === false) {
    result.network = { enabled: false };
  }
  if (isObjectV01(value.fileSystem)) {
    const fileSystem: Record<string, string[]> = {};
    for (const key of ["read", "write"] as const) {
      const paths = value.fileSystem[key];
      if (!Array.isArray(paths) || paths.length > 128) continue;
      const accepted = paths.map((candidate) => {
        const pathValue = requiredStringV01(
          candidate,
          "codex_permission_path_invalid",
        );
        relativeScopeForHostPathV01(request, pathValue);
        return pathValue;
      });
      if (accepted.length > 0) fileSystem[key] = accepted;
    }
    if (Object.keys(fileSystem).length > 0) result.fileSystem = fileSystem;
  }
  return result;
}

function relativeScopeForHostPathV01(
  request: NativeHostRequestV01,
  candidate: string,
): string[] {
  return relativeScopeForRootV01(request.root_scope.canonical_root, request.root_scope.path_flavor, candidate);
}

function relativeScopeForRootV01(
  root: string,
  pathFlavor: NativeHostRequestV01["root_scope"]["path_flavor"],
  candidate: string,
): string[] {
  if (!candidate || candidate.includes("\0")) {
    throw new CodexProtocolErrorV01("codex_approval_path_invalid");
  }
  if (sameCanonicalRootV01(root, candidate)) return [];
  if (pathFlavor === "posix") {
    if (/^[a-zA-Z]:/u.test(candidate) || candidate.startsWith("\\")) {
      throw new CodexProtocolErrorV01("codex_approval_path_outside_root");
    }
    const absolute = path.posix.isAbsolute(candidate)
      ? path.posix.resolve(candidate)
      : path.posix.resolve(root, candidate);
    const relative = path.posix.relative(
      physicalizePosixPathV01(root),
      physicalizePosixPathV01(absolute),
    );
    if (
      relative === "" ||
      (!relative.startsWith("..") && !path.posix.isAbsolute(relative))
    ) {
      return relative === ""
        ? []
        : [canonicalizeRepositoryRelativePathV01(relative)];
    }
    throw new CodexProtocolErrorV01("codex_approval_path_outside_root");
  }
  if (
    path.posix.isAbsolute(candidate) ||
    (/^[a-zA-Z]:/u.test(candidate) && !path.win32.isAbsolute(candidate))
  ) {
    throw new CodexProtocolErrorV01("codex_approval_path_outside_root");
  }
  const absolute = path.win32.isAbsolute(candidate)
    ? path.win32.resolve(candidate)
    : path.win32.resolve(root, candidate);
  const relative = path.win32.relative(path.win32.resolve(root), absolute);
  if (
    relative === "" ||
    (!relative.startsWith("..") && !path.win32.isAbsolute(relative))
  ) {
    return relative === ""
      ? []
      : [canonicalizeRepositoryRelativePathV01(relative.replaceAll("\\", "/"))];
  }
  throw new CodexProtocolErrorV01("codex_approval_path_outside_root");
}

function repositoryRelativeFileChangePathV01(
  request: NativeHostRequestV01,
  candidate: string,
): string {
  try {
    const relative = relativeScopeForHostPathV01(request, candidate);
    if (relative.length !== 1) {
      throw new CodexProtocolErrorV01("codex_file_change_path_invalid");
    }
    return relative[0]!;
  } catch (error) {
    if (
      error instanceof CodexProtocolErrorV01 &&
      error.code === "codex_approval_path_outside_root"
    ) {
      throw new CodexProtocolErrorV01("codex_file_change_path_outside_root");
    }
    if (error instanceof RepositoryRelativePathErrorV01) {
      throw new CodexProtocolErrorV01("codex_file_change_path_invalid");
    }
    throw error;
  }
}

function physicalizePosixPathV01(candidate: string): string {
  let existing = path.posix.resolve(candidate);
  const suffix: string[] = [];
  while (true) {
    try {
      return path.posix.join(realpathSync.native(existing), ...suffix);
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== "ENOENT" && code !== "ENOTDIR") throw error;
      const parent = path.posix.dirname(existing);
      if (parent === existing) return path.posix.resolve(candidate);
      suffix.unshift(path.posix.basename(existing));
      existing = parent;
    }
  }
}

function sameCanonicalRootV01(left: string, right: string): boolean {
  if (left.includes("\0") || right.includes("\0")) return false;
  if (path.posix.isAbsolute(left)) {
    if (
      !path.posix.isAbsolute(right) ||
      /^[a-zA-Z]:/u.test(right) ||
      right.startsWith("\\")
    ) {
      return false;
    }
    if (path.posix.resolve(left) === path.posix.resolve(right)) return true;
    return samePhysicalRootV01(left, right, false);
  }
  if (path.win32.isAbsolute(left)) {
    if (!path.win32.isAbsolute(right) || path.posix.isAbsolute(right)) {
      return false;
    }
    if (
      path.win32.resolve(left).toLowerCase() ===
      path.win32.resolve(right).toLowerCase()
    ) {
      return true;
    }
    return samePhysicalRootV01(left, right, true);
  }
  return false;
}

function samePhysicalRootV01(
  left: string,
  right: string,
  caseInsensitive: boolean,
): boolean {
  try {
    const physicalLeft = realpathSync.native(left);
    const physicalRight = realpathSync.native(right);
    return caseInsensitive
      ? physicalLeft.toLowerCase() === physicalRight.toLowerCase()
      : physicalLeft === physicalRight;
  } catch {
    return false;
  }
}

export function publicSafeCommandSummaryV01(value: string): string {
  let summary = value
    .replace(/[\u0000-\u001f\u007f]+/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();

  summary = summary.replace(
    /(^|[\s;])((?:set\s+|\$env:|env\s+)?)([A-Za-z_][A-Za-z0-9_.-]*)(\s*=\s*)(?:"[^"]*"|'[^']*'|[^\s;]+)/giu,
    (match, boundary: string, prefix: string, key: string) =>
      isSensitiveCommandNameV01(key)
        ? `${boundary}${prefix}${key}=[redacted]`
        : match,
  );
  summary = summary.replace(
    /(^|\s)((?:--?|\/)[A-Za-z][A-Za-z0-9_-]*)(\s*=\s*|\s+)(?:"[^"]*"|'[^']*'|[^\s]+)/giu,
    (match, boundary: string, option: string, separator: string) =>
      isSensitiveCommandNameV01(option)
        ? `${boundary}${option}${separator.trim() === "=" ? "=" : " "}[redacted]`
        : match,
  );
  summary = summary.replace(
    /(^|\s)(-H|--header)(\s+)(["'])([^"']*)\4/giu,
    (
      match,
      boundary: string,
      option: string,
      whitespace: string,
      _quote: string,
      header: string,
    ) => {
      const parsed = /^\s*([A-Za-z][A-Za-z0-9-]*)\s*:\s*(.*)$/u.exec(header);
      if (!parsed || !isSensitiveHeaderNameV01(parsed[1]!)) return match;
      const scheme = /^(bearer|basic)\b/iu.exec(parsed[2] ?? "")?.[1];
      return `${boundary}${option}${whitespace}${parsed[1]}: ${
        scheme ? `${scheme} ` : ""
      }[redacted]`;
    },
  );
  summary = summary.replace(
    /\b(Authorization|Proxy-Authorization|X-Api-Key|API-Key|X-Auth-Token|Cookie|Set-Cookie)(\s*:\s*)(?:(Bearer|Basic)\s+)?[^\s"'`]+/giu,
    (_match, name: string, separator: string, scheme?: string) =>
      `${name}${separator}${scheme ? `${scheme} ` : ""}[redacted]`,
  );
  summary = summary.replace(
    /([A-Za-z][A-Za-z0-9+.-]*:\/\/)([^@\s/"']+)@/gu,
    "$1[redacted]@",
  );
  summary = summary.replace(
    /([?;&])([A-Za-z][A-Za-z0-9_.-]*)(=)([^&#\s"'`]+)/giu,
    (match, separator: string, key: string) =>
      isSensitiveCommandNameV01(key) ? `${separator}${key}=[redacted]` : match,
  );

  summary = summary.replace(
    /(["'])([^"']+)\1/gu,
    (match, _quote: string, candidate: string) =>
      isAbsoluteCommandPathV01(candidate) ? "[absolute-path]" : match,
  );
  summary = summary.replace(
    /(^|[\s=])([^\s"'`]+)/gu,
    (match, boundary: string, candidate: string) =>
      isAbsoluteCommandPathV01(candidate)
        ? `${boundary}[absolute-path]`
        : match,
  );

  summary = summary.replace(/\s+/gu, " ").trim();
  const bounded =
    summary.length <= 512 ? summary : `${summary.slice(0, 509).trimEnd()}...`;
  return publicTextV01(bounded || "Command details unavailable.", 512);
}

function isSensitiveCommandNameV01(value: string): boolean {
  const compact = value.toLowerCase().replace(/[^a-z0-9]/gu, "");
  return [
    "token",
    "secret",
    "password",
    "passphrase",
    "apikey",
    "accesskey",
    "credential",
    "authorization",
  ].some((marker) => compact.includes(marker));
}

function isSensitiveHeaderNameV01(value: string): boolean {
  return new Set([
    "authorization",
    "proxy-authorization",
    "x-api-key",
    "api-key",
    "x-auth-token",
    "cookie",
    "set-cookie",
  ]).has(value.toLowerCase());
}

function isAbsoluteCommandPathV01(value: string): boolean {
  const candidate = value.replace(/[),;]+$/gu, "");
  return (
    /^file:\/\//iu.test(candidate) ||
    path.posix.isAbsolute(candidate) ||
    path.win32.isAbsolute(candidate) ||
    /^[A-Za-z]:[\\/]/u.test(candidate) ||
    /^\\\\/u.test(candidate) ||
    /^\\(?!\\)/u.test(candidate)
  );
}

function canonicalNetworkHostV01(value: unknown): string {
  const host = requiredStringV01(value, "codex_network_host_invalid")
    .trim()
    .toLowerCase();
  if (
    host.length > 253 ||
    !/^(?:[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?|\[[0-9a-f:]+\])$/u.test(host)
  ) {
    throw new CodexProtocolErrorV01("codex_network_host_invalid");
  }
  return host;
}

function canonicalNetworkProtocolV01(value: unknown): string {
  const protocol = requiredStringV01(value, "codex_network_protocol_invalid");
  if (!new Set(["http", "https"]).has(protocol)) {
    throw new CodexProtocolErrorV01("codex_network_protocol_invalid");
  }
  return protocol;
}

function riskSummaryV01(
  operation: NativeHostApprovalRequestV01["operation_class"],
): string {
  if (operation === "network_permission") {
    return "The native host could send project-derived data to the listed destination.";
  }
  if (operation === "command_execution") {
    return "The command may read or modify files inside the selected project root.";
  }
  if (operation === "file_change") {
    return "The native host proposes a filesystem change inside the selected project root.";
  }
  return "The native host requests additional filesystem access inside the selected project root.";
}

function externalRefV01(
  refType: string,
  externalId: string,
  observedAt: string,
  trustClass: ExternalRefV01["trust_class"],
): ExternalRefV01 {
  return {
    ref_version: "external_ref.v0.1",
    ref_type: refType,
    external_id: externalId,
    provider: "codex",
    host: "app_server",
    observed_at: observedAt,
    trust_class: trustClass,
    compatibility_namespace: CODEX_APP_SERVER_ADAPTER_VERSION_V01,
  };
}

export function boundedCodexChildEnvironmentV01(
  source: NodeJS.ProcessEnv,
  canonicalTest: boolean,
): NodeJS.ProcessEnv {
  const allowed = [
    "PATH",
    "Path",
    "HOME",
    "USERPROFILE",
    "TMPDIR",
    "TMP",
    "TEMP",
    "SystemRoot",
    "WINDIR",
    "COMSPEC",
    "PATHEXT",
    "LANG",
    "LANGUAGE",
    "LC_ALL",
    "LC_CTYPE",
    "TZ",
    "TERM",
    "NO_COLOR",
    "CODEX_HOME",
    "CODEX_SQLITE_HOME",
  ];
  const environment: NodeJS.ProcessEnv = {
    NODE_ENV: source.NODE_ENV ?? "production",
  };
  for (const key of allowed) {
    if (typeof source[key] === "string" && source[key]!.length > 0) {
      environment[key] = source[key];
    }
  }
  if (canonicalTest) {
    environment.AUGNES_CANONICAL_TEST_MODE = "1";
    if (source.AUGNES_CANONICAL_TEMP_ROOT) {
      environment.AUGNES_CANONICAL_TEMP_ROOT =
        source.AUGNES_CANONICAL_TEMP_ROOT;
    }
  }
  return environment;
}

function minimizedItemFingerprintMaterialV01(
  item: Record<string, unknown>,
): Record<string, unknown> {
  if (item.type === "commandExecution") {
    return {
      type: item.type,
      id: item.id,
      command_fingerprint:
        typeof item.command === "string"
          ? createProtocolSha256V01(item.command)
          : null,
      cwd: item.cwd,
      status: item.status,
      exitCode: item.exitCode,
    };
  }
  if (item.type === "fileChange") {
    return {
      type: item.type,
      id: item.id,
      status: item.status,
      changes: Array.isArray(item.changes)
        ? item.changes.map((change) =>
            isObjectV01(change)
              ? { path: change.path, kind: change.kind }
              : null,
          )
        : [],
    };
  }
  return { type: item.type, id: item.id };
}

function minimizedTurnTerminalMaterialV01(
  turn: Record<string, unknown>,
): Record<string, unknown> {
  return {
    id: turn.id,
    status: turn.status,
    error_code: isObjectV01(turn.error)
      ? (stringV01(turn.error.codexErrorInfo) ?? "host_error")
      : null,
    agent_message_fingerprints: Array.isArray(turn.items)
      ? turn.items
          .filter((item) => isObjectV01(item) && item.type === "agentMessage")
          .map((item) =>
            createProtocolSha256V01(
              typeof item.text === "string" ? item.text : "",
            ),
          )
      : [],
  };
}

function uniqueChangedFilesV01(
  values: NativeHostChangedFileV01[],
): NativeHostChangedFileV01[] {
  const found = new Map<string, NativeHostChangedFileV01>();
  for (const value of values) {
    const normalized = canonicalizeRepositoryRelativePathV01(
      value.repository_relative_path,
    );
    const candidate = { ...value, repository_relative_path: normalized };
    const prior = found.get(normalized);
    if (!prior) {
      found.set(normalized, candidate);
      continue;
    }
    const changeKind = mergeCompatibleValueV01(
      prior.change_kind,
      candidate.change_kind,
      "unknown",
      "codex_changed_file_conflict",
    );
    const beforeHash = mergeCompatibleValueV01(
      prior.before_hash,
      candidate.before_hash,
      null,
      "codex_changed_file_conflict",
    );
    const afterHash = mergeCompatibleValueV01(
      prior.after_hash,
      candidate.after_hash,
      null,
      "codex_changed_file_conflict",
    );
    found.set(normalized, {
      repository_relative_path: normalized,
      change_kind: changeKind,
      before_hash: beforeHash,
      after_hash: afterHash,
    });
  }
  return [...found.values()].sort((left, right) =>
    left.repository_relative_path.localeCompare(right.repository_relative_path),
  );
}

function mergeCommandsV01(
  observed: NativeHostObservedCommandV01[],
  attested: NativeHostObservedCommandV01[],
): NativeHostObservedCommandV01[] {
  const values = new Map<string, NativeHostObservedCommandV01>();
  for (const command of [...attested, ...observed]) {
    const prior = values.get(command.command_id);
    if (!prior) {
      values.set(command.command_id, command);
      continue;
    }
    if (
      prior.summary !== command.summary ||
      prior.command_fingerprint !== command.command_fingerprint ||
      prior.status !== command.status
    ) {
      throw new CodexProtocolErrorV01("codex_command_item_conflict");
    }
    values.set(command.command_id, {
      ...prior,
      started_at: mergeCompatibleValueV01(
        prior.started_at,
        command.started_at,
        null,
        "codex_command_item_conflict",
      ),
      finished_at: mergeCompatibleValueV01(
        prior.finished_at,
        command.finished_at,
        null,
        "codex_command_item_conflict",
      ),
      exit_code: mergeCompatibleValueV01(
        prior.exit_code,
        command.exit_code,
        null,
        "codex_command_item_conflict",
      ),
    });
  }
  return [...values.values()].sort((left, right) =>
    left.command_id.localeCompare(right.command_id),
  );
}

function uniqueChecksV01(
  values: NativeHostObservedCheckV01[],
): NativeHostObservedCheckV01[] {
  const found = new Map<string, NativeHostObservedCheckV01>();
  for (const value of values) {
    const prior = found.get(value.check_id);
    if (
      prior &&
      canonicalizeProtocolValueV01(prior) !==
        canonicalizeProtocolValueV01(value)
    ) {
      throw new CodexProtocolErrorV01("codex_check_result_conflict");
    }
    if (!prior) found.set(value.check_id, value);
  }
  return [...found.values()].sort((left, right) =>
    left.check_id.localeCompare(right.check_id),
  );
}

function mergeCompatibleValueV01<T>(
  left: T,
  right: T,
  missing: T,
  conflictCode: string,
): T {
  if (left === missing) return right;
  if (right === missing || left === right) return left;
  throw new CodexProtocolErrorV01(conflictCode);
}

function changeKindV01(
  value: unknown,
): NativeHostChangedFileV01["change_kind"] {
  if (
    typeof value === "string" &&
    ["added", "modified", "deleted", "renamed", "unknown"].includes(value)
  ) {
    return value as NativeHostChangedFileV01["change_kind"];
  }
  if (value === "add") return "added";
  if (value === "delete") return "deleted";
  if (value === "update") return "modified";
  return "unknown";
}

function nullableHashV01(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const text = requiredStringV01(value, "codex_result_hash_invalid");
  if (!/^sha256:[a-f0-9]{64}$/u.test(text)) {
    throw new NativeHostContractErrorV01("codex_result_hash_invalid");
  }
  return text;
}

function nullableStringV01(value: unknown): string | null {
  return value === null || value === undefined
    ? null
    : requiredStringV01(value, "codex_result_string_invalid");
}

function millisTimestampV01(value: unknown): string | null {
  return typeof value === "number" && Number.isFinite(value)
    ? new Date(value).toISOString()
    : null;
}

function stringArrayV01(
  value: unknown,
  maxItems: number,
  maxLength: number,
  field: NativeHostResultFieldV01,
): string[] {
  return arrayV01(value, maxItems).map((entry) =>
    publicTextV01(
      requiredStringV01(entry, "codex_result_text_invalid"),
      maxLength, field,
    ),
  );
}

function arrayV01(value: unknown, maxItems: number): unknown[] {
  if (!Array.isArray(value) || value.length > maxItems) {
    throw new NativeHostContractErrorV01(
      "codex_structured_result_bound_exceeded",
    );
  }
  return value;
}

function publicTextV01(
  value: string,
  maxLength: number,
  field: NativeHostResultFieldV01 = "unknown",
): string {
  return withNativeHostResultFieldV01(field, () => {
    const normalized = value
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/gu, " ")
      .trim();
    if (!normalized || normalized.length > maxLength) {
      throw new NativeHostContractErrorV01("codex_public_text_invalid");
    }
    assertNativeHostPublicTextV01(normalized);
    return normalized;
  });
}

function boundedTextV01(
  value: unknown,
  maxLength: number,
  fallback: string,
): string {
  return typeof value === "string" && value.length > 0
    ? value.slice(0, maxLength)
    : fallback;
}

function observeIsolatedAuthUserAgentV01(
  input: Parameters<typeof observeCodexAppServerUserAgentV01>[0],
): ReturnType<typeof observeCodexAppServerUserAgentV01> {
  try {
    return observeCodexAppServerUserAgentV01(input);
  } catch (error) {
    if (error instanceof CodexAppServerUserAgentErrorV01)
      throw new CodexIsolatedAuthProjectionErrorV01(error.code);
    throw error;
  }
}

function observedModelConfigurationFingerprintV01(
  value: Record<string, unknown>,
  providerRouteFingerprint: string,
  executableIdentityClass: CodexIsolatedAuthProjectionV01["executable_identity_class"],
): string | null {
  const config = value.config;
  if (!config || typeof config !== "object" || Array.isArray(config)) return null;
  const record = config as Record<string, unknown>;
  const model = stringV01(record.model);
  const reasoningEffort = stringV01(record.model_reasoning_effort);
  if (!model || !reasoningEffort) return null;
  return createProtocolSha256V01(
    canonicalizeProtocolValueV01({
      configuration_version:
        executableIdentityClass === "production_pinned_codex"
          ? CODEX_ISOLATED_AUTH_PRODUCTION_MODEL_CONFIGURATION_VERSION_V01
          : CODEX_ISOLATED_AUTH_TEST_MODEL_CONFIGURATION_V01.configuration_version,
      model,
      reasoning_effort: reasoningEffort,
      provider_route_fingerprint: providerRouteFingerprint,
    }),
  );
}

function requiredModelConfigurationValueV01(
  value: Record<string, unknown>,
  key: "model" | "model_reasoning_effort",
): string {
  const config = value.config;
  const record =
    config && typeof config === "object" && !Array.isArray(config)
      ? (config as Record<string, unknown>)
      : null;
  const result = record ? stringV01(record[key]) : null;
  if (!result)
    throw new CodexIsolatedAuthProjectionErrorV01(
      "codex_isolated_auth_model_configuration_missing",
    );
  return result;
}

function testModelConfigurationRefV01(
  observedAt: string,
  providerRouteFingerprint: string,
): ExternalRefV01 {
  const fingerprint = createProtocolSha256V01(
    canonicalizeProtocolValueV01({
      ...CODEX_ISOLATED_AUTH_TEST_MODEL_CONFIGURATION_V01,
      provider_route_fingerprint: providerRouteFingerprint,
    }),
  );
  return {
    ref_version: "external_ref.v0.1",
    ref_type: "model_configuration",
    external_id: modelConfigurationExternalIdV01(fingerprint),
    provider: "codex",
    host: "local",
    observed_at: observedAt,
    compatibility_namespace:
      CODEX_ISOLATED_AUTH_TEST_EXECUTION_AUTHORIZATION_VERSION_V01,
    trust_class: "direct_local_observation",
  };
}

function modelConfigurationExternalIdV01(fingerprint: string): string {
  return `codex-isolated-auth-model-configuration:${fingerprint}`;
}

function preflightResultV01(input: {
  state: CodexIsolatedAuthCredentialFreePreflightV01["state"];
  executable_fingerprint: string;
  executable_identity_class:
    | "production_pinned_codex"
    | "test_emulated_profile";
  observed_cli_version: string | null;
  observed_policy_fingerprint: string | null;
  cleanup_completed: boolean;
  observed_at: string;
}): CodexIsolatedAuthCredentialFreePreflightV01 {
  const material = {
    preflight_version:
      CODEX_ISOLATED_AUTH_CREDENTIAL_FREE_PREFLIGHT_VERSION_V01,
    state: input.state,
    semantic_profile_version:
      CODEX_ISOLATED_AUTH_SEMANTIC_PROFILE_V01.semantic_profile_version,
    semantic_profile_fingerprint:
      CODEX_ISOLATED_AUTH_SEMANTIC_PROFILE_V01.integrity.fingerprint,
    codex_executable_fingerprint: input.executable_fingerprint,
    executable_identity_class: input.executable_identity_class,
    observed_cli_version: input.observed_cli_version,
    observed_security_policy_fingerprint:
      input.observed_policy_fingerprint,
    credential_access_attempted: false,
    provider_model_call_attempted: false,
    repository_turn_started: false,
    successful_external_network_egress_observed: false,
    cleanup_completed: input.cleanup_completed,
    observed_at: input.observed_at,
  } as const;
  return deepFreezeAdapterValueV01({
    ...material,
    integrity: {
      algorithm: "sha256",
      fingerprint: createProtocolSha256V01(
        canonicalizeProtocolValueV01(material),
      ),
    },
  });
}

function codex01521QualificationResultV01(input: {
  state: Codex01521ExactQualificationStateV01;
  release_archive_fingerprint: string;
  executable_fingerprint: string;
  executable_identity_class:
    | "qualification_candidate_codex_0_152_1"
    | "test_emulated_profile";
  cli_reported_version: string | null;
  app_server_reported_cli_version: string | null;
  observed_policy_fingerprint: string | null;
  runtime_exercised_methods: string[];
  private_environment_observed: boolean;
  cleanup_completed: boolean;
  observed_at: string;
}): Codex01521ExactQualificationResultV01 {
  const material = {
    qualification_version: CODEX_0_152_1_EXACT_QUALIFICATION_VERSION_V01,
    verdict:
      input.state === "qualified_exact" && input.cleanup_completed
        ? ("QUALIFIED_EXACT" as const)
        : ("HOLD / NOT_QUALIFIED" as const),
    state: input.state,
    upstream_tag: CODEX_0_152_1_UPSTREAM_TAG_V01,
    upstream_source_commit: CODEX_0_152_1_UPSTREAM_SOURCE_COMMIT_V01,
    release_asset_name: CODEX_0_152_1_RELEASE_ASSET_NAME_V01,
    release_archive_fingerprint: input.release_archive_fingerprint,
    executable_fingerprint: input.executable_fingerprint,
    platform: process.platform,
    architecture: process.arch,
    cli_reported_version: input.cli_reported_version,
    app_server_reported_cli_version: input.app_server_reported_cli_version,
    semantic_profile_version: CODEX_0_152_1_SEMANTIC_PROFILE_VERSION_V01,
    semantic_profile_fingerprint:
      CODEX_0_152_1_QUALIFICATION_SEMANTIC_PROFILE_V01.integrity.fingerprint,
    production_profile_version:
      CODEX_ISOLATED_AUTH_HISTORICAL_0_150_1_SEMANTIC_PROFILE_VERSION_V01,
    production_profile_fingerprint:
      CODEX_ISOLATED_AUTH_HISTORICAL_0_150_1_SEMANTIC_PROFILE_FINGERPRINT_V01,
    production_selected: false as const,
    production_compatibility_status:
      input.state === "qualified_exact" && input.cleanup_completed
        ? ("qualified_candidate_only" as const)
        : ("not_qualified" as const),
    production_cutover_authorized: false as const,
    executable_identity_class: input.executable_identity_class,
    runtime_exercised_methods: [...input.runtime_exercised_methods],
    source_compatible_runtime_unqualified_methods: [
      "account/read",
      "getAuthStatus",
      "mcpServerStatus/list",
      "thread/start",
      "thread/read",
      "thread/resume",
      "turn/start",
    ],
    source_and_fixture_qualified_notification_methods: [
      "modelProvider/authRecoveryStarted",
      "modelProvider/authRecoveryCompleted",
    ],
    observed_security_policy_fingerprint:
      input.observed_policy_fingerprint,
    private_environment_observed: input.private_environment_observed,
    private_environment_policy: {
      home: true as const,
      codex_home: true as const,
      codex_sqlite_home: true as const,
      tmpdir: true as const,
      shared_state_fallback: false as const,
      ordinary_config_copied: false as const,
      ordinary_history_copied: false as const,
      ordinary_memories_inherited: false as const,
      ordinary_skills_plugins_apps_mcp_inherited: false as const,
      repository_instructions_inherited: false as const,
      repository_command_auth_material_inherited: false as const,
    },
    credential_material_supplied: false as const,
    provider_model_call_count: 0 as const,
    repository_execution_count: 0 as const,
    repository_turn_started: false as const,
    successful_external_network_egress_observed: false as const,
    cleanup_completed: input.cleanup_completed,
    observed_at: input.observed_at,
  };
  return deepFreezeAdapterValueV01({
    ...material,
    integrity: {
      algorithm: "sha256" as const,
      fingerprint: createProtocolSha256V01(
        canonicalizeProtocolValueV01(material),
      ),
    },
  });
}

function deepFreezeAdapterValueV01<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    for (const entry of Object.values(value as Record<string, unknown>))
      deepFreezeAdapterValueV01(entry);
    Object.freeze(value);
  }
  return value;
}

function requiredOpaqueIdV01(value: unknown, code: string): string {
  const id = requiredStringV01(value, code);
  if (id.length > 512 || /[\u0000-\u001f]/u.test(id)) {
    throw new CodexProtocolErrorV01(code);
  }
  return id;
}

function requiredStringV01(value: unknown, code: string): string {
  if (typeof value !== "string" || value.length === 0) {
    throw new CodexProtocolErrorV01(code);
  }
  return value;
}

function stringV01(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function objectV01(value: unknown, code: string): Record<string, unknown> {
  if (!isObjectV01(value)) throw new CodexProtocolErrorV01(code);
  return value;
}

function exactObjectV01(
  value: unknown,
  code: string,
  keys: readonly string[],
): Record<string, unknown> {
  const object = objectV01(value, code);
  const expected = new Set(keys);
  if (
    Object.keys(object).length !== expected.size ||
    Object.keys(object).some((key) => !expected.has(key))
  ) {
    throw new NativeHostContractErrorV01(code);
  }
  return object;
}

function isObjectV01(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function requestIdStringV01(value: unknown): string | null {
  if (typeof value === "string" && value.length > 0 && value.length <= 512)
    return value;
  if (typeof value === "number" && Number.isSafeInteger(value))
    return String(value);
  return null;
}

function uniqueSortedV01(values: string[]): string[] {
  return [...new Set(values)].sort();
}

function isCapabilityUnavailableV01(error: Error): boolean {
  return (
    error instanceof CodexCapabilityErrorV01 ||
    error instanceof CodexManagedRuntimeStoreErrorV01 ||
    error instanceof CodexProductionRuntimeErrorV01 ||
    (error instanceof CodexIsolatedAuthProjectionErrorV01 &&
      error.code ===
        "codex_isolated_auth_external_execution_authorization_required") ||
    (error instanceof CodexRpcErrorV01 &&
      error.code === "codex_required_method_unavailable")
  );
}

function publicErrorCodeV01(error: Error): string {
  if (
    error instanceof CodexRpcErrorV01 &&
    error.code === "codex_rpc_failed" &&
    error.method === "initialize"
  ) {
    return "codex_initialization_failed";
  }
  if (
    error instanceof CodexCapabilityErrorV01 ||
    error instanceof CodexProtocolErrorV01 ||
    error instanceof CodexRpcErrorV01 ||
    error instanceof CodexCredentialBrokerErrorV01 ||
    error instanceof CodexIsolatedAuthProjectionErrorV01 ||
    error instanceof CodexManagedRuntimeStoreErrorV01 ||
    error instanceof CodexProductionRuntimeErrorV01 ||
    error instanceof NativeHostContractErrorV01 ||
    error instanceof NativeHostReconciliationRequiredErrorV01
  ) {
    return error.code;
  }
  return "codex_app_server_failed";
}

function publicCleanupDiagnosticCodeV01(error: Error): string {
  const publicCode = publicErrorCodeV01(error);
  const nodeCode = (error as NodeJS.ErrnoException).code;
  const safeName = /^[A-Za-z][A-Za-z0-9]*$/u.test(error.name)
    ? error.name
    : "Error";
  const safeNodeCode =
    typeof nodeCode === "string" && /^[A-Z0-9_]+$/u.test(nodeCode)
      ? nodeCode.toLowerCase()
      : "none";
  return `${publicCode}:${safeName}:${safeNodeCode}`;
}

function asErrorV01(error: unknown): Error {
  return error instanceof Error ? error : new Error("codex_app_server_failed");
}

function deferredV01<T>(): DeferredV01<T> {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

async function withinV01<T>(
  promise: Promise<T>,
  timeoutMs: number,
): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      promise,
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
