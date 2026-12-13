import assert from "node:assert/strict";
import { MockAugnesCoreAdapter } from "../src/adapters/mock-core.js";
import { sanitizeValue } from "../src/lib/sanitize.js";
import { createMcpAppServer, AUGNES_BRIDGE_TOOL_NAMES, AUGNES_WORK_READ_TOOL_NAMES, LEGACY_PUBLIC_TOOL_NAMES, PUBLIC_TOOL_NAMES } from "../src/server.js";
import { MockStateRuntimeBridgeAdapter } from "./mock-state-runtime.js";

const INTENDED_LEGACY_TOOL_NAMES = [
  "search",
  "fetch",
  "open_casefile",
  "get_working_view",
  "explain_strategy",
  "get_boundary_packet",
  "get_continuity_report",
  "navigate_repo",
  "get_governance_audit",
] as const;
const INTENDED_BRIDGE_TOOL_NAMES = [
  "augnes_resume_repository",
  "augnes_prepare_repository_execution",
  "augnes_adopt_repository_execution_root",
  "augnes_rebind_repository_execution_root",
  "augnes_preview_repository_execution_root_rebind",
  "augnes_validate_repository_execution_attachment",
  "augnes_preview_repository_execution_attachment_revocation",
  "augnes_revoke_repository_execution_attachment",
  "augnes_request_repository_delegation",
  "augnes_start_repository_delegation",
  "augnes_cancel_repository_delegation",
  "augnes_request_repository_resume",
  "augnes_resume_repository_delegation",
  "augnes_get_state_brief",
  "augnes_get_project_constellation_preview",
  "augnes_get_guide_brief",
  "augnes_get_autonomy_contract_preview",
  "augnes_get_autonomy_runner_preflight",
  "augnes_get_evidence_pack",
  "augnes_get_session_trace",
  "augnes_get_verification_evidence_records",
  "augnes_observe",
  "augnes_plan",
  "augnes_record_action_result",
  "augnes_list_pending_proposals",
  "augnes_record_work_event",
  "augnes_get_mailbox_summary",
  "augnes_get_publication_summary",
  "augnes_get_publication_decision_card",
] as const;
const INTENDED_WORK_READ_TOOL_NAMES = [
  "augnes_list_work_items",
  "augnes_get_work_brief",
] as const;
const INTENDED_PUBLIC_TOOL_NAMES = [
  ...INTENDED_LEGACY_TOOL_NAMES,
  ...INTENDED_WORK_READ_TOOL_NAMES,
] as const;

const READ_ONLY_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  openWorldHint: false,
} as const;
const BRIDGE_READ_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  openWorldHint: true,
} as const;
const LOCAL_ROUTE_READ_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;
const LOCAL_REPOSITORY_ATTACHMENT_ANNOTATIONS = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;
const EXPLICIT_REPOSITORY_IDENTITY_DECISION_ANNOTATIONS = {
  ...LOCAL_REPOSITORY_ATTACHMENT_ANNOTATIONS,
  destructiveHint: true,
} as const;
const BRIDGE_WRITE_ANNOTATIONS = {
  readOnlyHint: false,
  destructiveHint: false,
  openWorldHint: true,
} as const;

interface RegisteredTool {
  annotations?: {
    readOnlyHint?: boolean;
    destructiveHint?: boolean;
    idempotentHint?: boolean;
    openWorldHint?: boolean;
  };
  enabled?: boolean;
  execution?: {
    taskSupport?: string;
  };
}

function registeredTools(server: unknown): Record<string, RegisteredTool> {
  const candidate = server as { _registeredTools?: Record<string, RegisteredTool> };
  assert.ok(candidate._registeredTools, "MCP server registered tools should be inspectable");
  return candidate._registeredTools;
}

function assertNoDangerousTools(toolNames: string[], mode: string) {
  assert.ok(
    !toolNames.some((toolName) => /commit|reject|delete|destructive|promote|apply/i.test(toolName)),
    `${mode} tools must not include commit/reject/destructive names`
  );
}

function assertLegacyTools(tools: Record<string, RegisteredTool>) {
  for (const name of INTENDED_LEGACY_TOOL_NAMES) {
    const tool = tools[name];
    assert.ok(tool, `${name} should be registered`);
    assert.equal(tool.enabled, true, `${name} should be enabled`);
    assert.deepEqual(tool.annotations, READ_ONLY_ANNOTATIONS, `${name} must be read-only, non-destructive, and closed-world`);
    assert.equal(tool.execution?.taskSupport, "forbidden", `${name} must not expose task/job execution`);
  }
}

function assertBridgeTools(tools: Record<string, RegisteredTool>) {
  for (const name of [
    "augnes_prepare_repository_execution",
    "augnes_validate_repository_execution_attachment",
    "augnes_preview_repository_execution_root_rebind",
    "augnes_preview_repository_execution_attachment_revocation",
    "augnes_request_repository_delegation",
    "augnes_cancel_repository_delegation",
    "augnes_request_repository_resume",
  ] as const) {
    const tool = tools[name];
    assert.ok(tool, `${name} should be registered`);
    assert.equal(tool.enabled, true, `${name} should be enabled`);
    assert.deepEqual(
      tool.annotations,
      LOCAL_REPOSITORY_ATTACHMENT_ANNOTATIONS,
      `${name} must disclose its bounded canonical metadata write`,
    );
    assert.equal(tool.execution?.taskSupport, "forbidden", `${name} must not expose task/job execution`);
  }

  for (const name of [
    "augnes_adopt_repository_execution_root",
    "augnes_rebind_repository_execution_root",
    "augnes_revoke_repository_execution_attachment",
    "augnes_start_repository_delegation",
    "augnes_resume_repository_delegation",
  ] as const) {
    const tool = tools[name];
    assert.ok(tool, `${name} should be registered`);
    assert.equal(tool.enabled, true, `${name} should be enabled`);
    assert.deepEqual(
      tool.annotations,
      EXPLICIT_REPOSITORY_IDENTITY_DECISION_ANNOTATIONS,
      `${name} must remain destructive and decision-gated`,
    );
    assert.equal(tool.execution?.taskSupport, "forbidden", `${name} must not expose task/job execution`);
  }

  const repositoryTool = tools.augnes_resume_repository;
  assert.ok(repositoryTool, "augnes_resume_repository should be registered");
  assert.deepEqual(
    repositoryTool.annotations,
    LOCAL_ROUTE_READ_ANNOTATIONS,
    "augnes_resume_repository must be read-only, non-destructive, idempotent, and local-route bounded",
  );
  for (const name of [
    "augnes_get_state_brief",
    "augnes_get_evidence_pack",
    "augnes_get_session_trace",
    "augnes_get_verification_evidence_records",
    "augnes_plan",
    "augnes_list_pending_proposals",
    "augnes_get_mailbox_summary",
    "augnes_get_publication_summary",
    "augnes_get_publication_decision_card",
  ] as const) {
    const tool = tools[name];
    assert.ok(tool, `${name} should be registered`);
    assert.equal(tool.enabled, true, `${name} should be enabled`);
    assert.deepEqual(tool.annotations, BRIDGE_READ_ANNOTATIONS, `${name} must be read-only, non-destructive, and open-world`);
    assert.equal(tool.execution?.taskSupport, "forbidden", `${name} must not expose task/job execution`);
  }

  for (const name of [
    "augnes_get_project_constellation_preview",
    "augnes_get_guide_brief",
    "augnes_get_autonomy_contract_preview",
    "augnes_get_autonomy_runner_preflight",
  ] as const) {
    const tool = tools[name];
    assert.ok(tool, `${name} should be registered`);
    assert.equal(tool.enabled, true, `${name} should be enabled`);
    assert.deepEqual(tool.annotations, LOCAL_ROUTE_READ_ANNOTATIONS, `${name} must be read-only, non-destructive, idempotent, and local-route bounded`);
    assert.equal(tool.execution?.taskSupport, "forbidden", `${name} must not expose task/job execution`);
  }

  for (const name of [
    "augnes_observe",
    "augnes_record_action_result",
    "augnes_record_work_event",
  ] as const) {
    const tool = tools[name];
    assert.ok(tool, `${name} should be registered`);
    assert.equal(tool.enabled, true, `${name} should be enabled`);
    assert.deepEqual(tool.annotations, BRIDGE_WRITE_ANNOTATIONS, `${name} must be low-risk write, non-destructive, and open-world`);
    assert.equal(tool.execution?.taskSupport, "forbidden", `${name} must not expose task/job execution`);
  }
}

function assertWorkReadTools(tools: Record<string, RegisteredTool>) {
  for (const name of INTENDED_WORK_READ_TOOL_NAMES) {
    const tool = tools[name];
    assert.ok(tool, `${name} should be registered`);
    assert.equal(tool.enabled, true, `${name} should be enabled`);
    assert.deepEqual(tool.annotations, BRIDGE_READ_ANNOTATIONS, `${name} must be read-only, non-destructive, and open-world`);
    assert.equal(tool.execution?.taskSupport, "forbidden", `${name} must not expose task/job execution`);
  }
}

function assertPublicToolSurface() {
  assert.deepEqual(LEGACY_PUBLIC_TOOL_NAMES, INTENDED_LEGACY_TOOL_NAMES, "legacy public tools must remain the original nine");
  assert.deepEqual(AUGNES_WORK_READ_TOOL_NAMES, INTENDED_WORK_READ_TOOL_NAMES, "work read tools must remain read-first");
  assert.deepEqual(AUGNES_BRIDGE_TOOL_NAMES, INTENDED_BRIDGE_TOOL_NAMES, "bridge tools must remain the intended gated surface");
  assert.deepEqual(PUBLIC_TOOL_NAMES, INTENDED_PUBLIC_TOOL_NAMES, "PUBLIC_TOOL_NAMES must remain read-only");

  const defaultServer = createMcpAppServer(new MockAugnesCoreAdapter(), new MockStateRuntimeBridgeAdapter());
  try {
    const tools = registeredTools(defaultServer);
    const registeredNames = Object.keys(tools);
    assert.deepEqual(registeredNames, INTENDED_PUBLIC_TOOL_NAMES, "default registered tools must be exactly the read-only public surface");
    assertNoDangerousTools(registeredNames, "default");
    assertLegacyTools(tools);
    assertWorkReadTools(tools);
  } finally {
    defaultServer.close();
  }

  const bridgeServer = createMcpAppServer(new MockAugnesCoreAdapter(), new MockStateRuntimeBridgeAdapter(), {
    enableAgentBridge: true,
  });
  try {
    const tools = registeredTools(bridgeServer);
    const registeredNames = Object.keys(tools);
    assert.deepEqual(
      registeredNames,
      [...INTENDED_BRIDGE_TOOL_NAMES.slice(0, 13), ...INTENDED_PUBLIC_TOOL_NAMES, ...INTENDED_BRIDGE_TOOL_NAMES.slice(13)],
      "bridge-enabled registered tools must include public tools plus the Augnes bridge surface"
    );
    assertNoDangerousTools(registeredNames, "bridge-enabled");
    assertLegacyTools(tools);
    assertWorkReadTools(tools);
    assertBridgeTools(tools);
  } finally {
    bridgeServer.close();
  }
}

function assertSanitizerContract() {
  const sanitized = sanitizeValue({
    provider: "remove-me",
    providerName: "remove-me",
    providerSessionId: "remove-me",
    session: "remove-me",
    sessionId: "remove-me",
    auth: "remove-me",
    authContext: "remove-me",
    authorization: "remove-me",
    debug: "remove-me",
    debugInfo: "remove-me",
    token: "remove-me",
    secret: "remove-me",
    password: "remove-me",
    evidenceId: "ev-keep",
    claimId: "claim-keep",
    boundaryId: "boundary-keep",
    casefileId: "casefile-keep",
    snapshotId: "snapshot-keep",
    repoNodeId: "repo-keep",
    nested: {
      apiKey: "remove-me",
      rawPrompt: "remove-me",
      authority: {
        changes_operator_session: false,
        calls_provider: false,
        calls_provider_or_thread_resume: false,
      },
      runId: "remove-me",
      threadId: "remove-me",
      workspaceId: "remove-me",
      traceId: "remove-me",
      augnesId: "augnes-keep",
    },
    items: [
      {
        providerDebug: "remove-me",
        continuityId: "continuity-keep",
      },
    ],
  });

  assert.deepEqual(sanitized, {
    evidenceId: "ev-keep",
    claimId: "claim-keep",
    boundaryId: "boundary-keep",
    casefileId: "casefile-keep",
    snapshotId: "snapshot-keep",
    repoNodeId: "repo-keep",
    nested: {
      authority: {},
      augnesId: "augnes-keep",
    },
    items: [
      {
        continuityId: "continuity-keep",
      },
    ],
  });
}

assertPublicToolSurface();
assertSanitizerContract();

console.log("Invariant checks passed.");
