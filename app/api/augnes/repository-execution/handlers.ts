import { createHash, timingSafeEqual } from "node:crypto";
import path from "node:path";

import { NextResponse } from "next/server";

import { openDatabase } from "@/lib/db";
import { resolveCodexRepositoryProjectV01 } from "@/lib/vnext/codex-repository-continuity/codex-repository-continuity";
import { normalizeLocalProjectRootRefV01 } from "@/lib/vnext/persistence/project-identity-registry";
import {
  adoptLegacyPhysicalRootBaselineV01,
  prepareRepositoryExecutionV01,
  previewRepositoryExecutionAttachmentRevocationV01,
  previewRepositoryExecutionRootRebindV01,
  projectPhysicalRootMutationResultV01,
  RepositoryExecutionErrorV01,
  rebindRepositoryExecutionRootV01,
  revokeRepositoryExecutionAttachmentV01,
  validateRepositoryExecutionAttachmentV01,
} from "@/lib/vnext/repository-execution/repository-execution";
import {
  cancelRepositoryManagedDelegationV01,
  prepareRepositoryManagedDelegationV01,
  RepositoryManagedDelegationErrorV01,
  RepositoryManagedStartExpiryV01,
  startRepositoryManagedDelegationV01,
} from "@/lib/vnext/repository-execution/repository-managed-delegation";
import {
  invokeManagedDelegationTaskV01,
  ManagedDelegationTaskErrorV01,
} from "@/lib/vnext/repository-execution/managed-delegation-task";
import {
  prepareRepositoryManagedResumeV01,
  RepositoryManagedResumeErrorV01,
  RepositoryManagedResumeExpiryV01,
  resumeRepositoryManagedDelegationV01,
} from "@/lib/vnext/repository-execution/repository-managed-resume";
import {
  beginLiveHostRequestV01,
  getLiveNativeHostRunServiceV01,
  isLiveHostRouteErrorV01,
} from "@/lib/vnext/runtime/live-native-host-run-service";
import { readVNextLocalOperatorPilotConfigV01 } from "@/lib/vnext/runtime/local-operator-session";

const ROUTE_MARKER = "repository-execution-attachment-v0.1";
const COMPANION_PROXY_HEADER = "x-augnes-companion-proxy";
const MAX_REQUEST_BYTES = 32 * 1024;
const TYPED_START_REFUSAL_STATUS_V01 = new Map<string, number>([
  ["repository_managed_delegation_platform_unsupported", 422],
  ["repository_managed_delegation_windows_architecture_unsupported", 422],
  ["repository_managed_delegation_windows_version_unsupported", 422],
  ["repository_managed_delegation_windows_source_runtime_required", 422],
  ["repository_delegation_attachment_not_prepared", 409],
]);

const TYPED_EXECUTION_REFUSALS_V01 = {
  start: new Map([
    ...TYPED_START_REFUSAL_STATUS_V01,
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

export async function POST(request: Request) {
  const incoming = beginLiveHostRequestV01();
  try { return await handlePostV01(request, incoming); }
  finally { incoming?.finish(); }
}

async function handlePostV01(request: Request, incoming: ReturnType<typeof beginLiveHostRequestV01>) {
  if (!localRequestV01(request)) return routeError("local_access_refused", 403);
  if (!constantTimeEqualV01(
    request.headers.get(COMPANION_PROXY_HEADER),
    process.env.AUGNES_COMPANION_PROXY_TOKEN,
  )) return routeError("companion_channel_refused", 403);
  if (!liveCompanionIdentityV01()) return routeError("companion_unavailable", 503);
  if ((request.headers.get("content-type") ?? "").split(";", 1)[0] !== "application/json") {
    return routeError("invalid_content_type", 415);
  }
  const text = await request.text();
  if (Buffer.byteLength(text, "utf8") > MAX_REQUEST_BYTES) return routeError("request_too_large", 413);
  let body: Record<string, unknown>;
  try {
    const parsed = JSON.parse(text) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error();
    body = parsed as Record<string, unknown>;
  } catch {
    return routeError("invalid_json", 400);
  }

  if (body.action === "managed_task" && Object.entries(runtimeIdentityHeadersV01()).some(
    ([header, expected]) => request.headers.get(header) !== expected,
  )) return managedTaskError("task_runtime_changed", 409);

  const db = openDatabase();
  try {
    if (body.action === "start" || body.action === "resume_run" ||
        (body.action === "managed_task" && body.task_action === "start")) incoming?.check();
    const result = await dispatchV01(db, body);
    return NextResponse.json(result, {
      status: 200,
      headers: {
        "cache-control": "no-store",
        "x-augnes-repository-execution": ROUTE_MARKER,
        ...runtimeIdentityHeadersV01(),
      },
    });
  } catch (error) {
    if (body.action === "managed_task") {
      if (error instanceof ManagedDelegationTaskErrorV01) return managedTaskError(error.code, error.status);
      if (error instanceof RepositoryExecutionErrorV01 && error.code === "repository_execution_request_invalid") {
        return managedTaskError("task_request_invalid", 400);
      }
      if (error instanceof RepositoryManagedDelegationErrorV01) {
        if (TYPED_START_REFUSAL_STATUS_V01.get(error.code) === error.status) {
          return managedTaskError(error.code, error.status);
        }
        // A conflict after admission can leave an existing run to reconcile.
        return managedTaskError("task_operation_unconfirmed", 409);
      }
      return managedTaskError("task_operation_unconfirmed", 503);
    }
    const typedRefusal = repositoryExecutionTypedRefusalResponseV01(
      body.action,
      error,
      text,
    );
    if (typedRefusal) return typedRefusal;
    if (
      error instanceof RepositoryExecutionErrorV01 ||
      error instanceof RepositoryManagedDelegationErrorV01 ||
      error instanceof RepositoryManagedResumeErrorV01 ||
      isLiveHostRouteErrorV01(error, "host")
    ) {
      return routeError(error.code, error.status);
    }
    return routeError("repository_execution_unavailable", 503);
  } finally {
    db.close();
  }
}

export function repositoryExecutionTypedRefusalResponseV01(
  action: unknown,
  error: unknown,
  requestText?: string,
): Response | null {
  if (!liveCompanionIdentityV01()) return null;
  if (error instanceof RepositoryManagedStartExpiryV01 || error instanceof RepositoryManagedResumeExpiryV01) {
    if (!requestText || error.status !== 409) return null;
    const startExpiry = action === "start" && error instanceof RepositoryManagedStartExpiryV01 &&
      (error.code === "repository_execution_decision_expired" || error.code === "repository_delegation_attachment_expired");
    const resumeExpiry = action === "resume_run" && error instanceof RepositoryManagedResumeExpiryV01 &&
      error.code === "repository_execution_decision_expired";
    if (!startExpiry && !resumeExpiry) return null;
    // Bind the expiry reason to the exact POST without returning the grant.
    const response = routeError(error.code, error.status, { runtime_identity: true });
    response.headers.set(
      startExpiry ? "x-augnes-start-request-binding" : "x-augnes-resume-run-request-binding",
      createHash("sha256").update(error.code).update("\n").update(requestText).digest("hex"),
    );
    return response;
  }
  // Only stamp typed refusals that precede admission. Later conflicts can
  // follow a committed run, control revision or resume attempt.
  if (!(
    (action === "resume_run" && error instanceof RepositoryManagedResumeErrorV01) ||
    ((action === "start" || action === "cancel_run") && error instanceof RepositoryManagedDelegationErrorV01)
  )) return null;
  const expectedStatus = TYPED_EXECUTION_REFUSALS_V01[action].get(error.code);
  if (expectedStatus === undefined || error.status !== expectedStatus) return null;
  return routeError(error.code, error.status, { runtime_identity: true });
}

async function dispatchV01(db: ReturnType<typeof openDatabase>, body: Record<string, unknown>) {
  if (body.action === "managed_task") {
    const kind = body.task_action;
    if (kind !== "start" && kind !== "recover" && kind !== "get" && kind !== "cancel" && kind !== "update") {
      throw new RepositoryExecutionErrorV01("repository_execution_request_invalid", 400);
    }
    exactKeys(body, [
      "action", "task_action", "workspace_id", "project_id", "attachment_id",
      "expected_attachment_binding_fingerprint", "expected_execution_envelope_fingerprint",
      "decision_request_fingerprint", "decision_grant_fingerprint", ...(kind === "start" || kind === "recover" ? [] : ["task_id"]),
    ]);
    const binding = {
      workspace_id: requiredString(body.workspace_id),
      project_id: requiredString(body.project_id),
      attachment_id: requiredString(body.attachment_id),
      expected_attachment_binding_fingerprint: requiredString(body.expected_attachment_binding_fingerprint),
      expected_execution_envelope_fingerprint: requiredString(body.expected_execution_envelope_fingerprint),
      decision_request_fingerprint: requiredString(body.decision_request_fingerprint),
      decision_grant_fingerprint: requiredString(body.decision_grant_fingerprint),
    };
    const config = readVNextLocalOperatorPilotConfigV01();
    // The local operator may work on multiple projects in the configured workspace.
    // The owner checks this exact project's current packet, attachment and grant.
    return invokeManagedDelegationTaskV01(db, { ...config, project_id: binding.project_id }, binding,
      kind === "start" || kind === "recover" ? { kind } : { kind, taskId: requiredString(body.task_id) }, getLiveNativeHostRunServiceV01());
  }
  if (body.action === "request_resume") {
    const byRoot = Object.hasOwn(body, "repository_root");
    exactKeys(body, byRoot
      ? ["action", "repository_root", "expected_resume_request_binding"]
      : ["action", "workspace_id", "project_id"]);
    const binding = byRoot ? requiredString(body.expected_resume_request_binding) : undefined;
    if (binding !== undefined && !/^sha256:[a-f0-9]{64}$/u.test(binding)) {
      throw new RepositoryExecutionErrorV01("repository_execution_request_invalid", 400);
    }
    const target = byRoot ? await resolveProject(db, body.repository_root) : {
      workspace_id: requiredString(body.workspace_id),
      project_id: requiredString(body.project_id),
    };
    const baseConfig = readVNextLocalOperatorPilotConfigV01();
    if (baseConfig.workspace_id !== target.workspace_id) {
      throw new RepositoryManagedResumeErrorV01(
        "repository_managed_resume_workspace_scope_mismatch",
      );
    }
    return prepareRepositoryManagedResumeV01(db, {
      config: { ...baseConfig, project_id: target.project_id },
      expected_resume_request_binding: binding,
    }, getLiveNativeHostRunServiceV01());
  }
  if (body.action === "resume_run") {
    exactKeys(body, [
      "action", "workspace_id", "project_id", "run_id", "attachment_id",
      "expected_attachment_binding_fingerprint", "expected_state_fingerprint",
      "expected_controller_generation", "expected_run_control_revision",
      "decision_request_fingerprint", "decision_grant_fingerprint",
    ]);
    const workspaceId = requiredString(body.workspace_id);
    const projectId = requiredString(body.project_id);
    const baseConfig = readVNextLocalOperatorPilotConfigV01();
    if (baseConfig.workspace_id !== workspaceId) {
      throw new RepositoryManagedResumeErrorV01(
        "repository_managed_resume_workspace_scope_mismatch",
      );
    }
    return resumeRepositoryManagedDelegationV01(db, {
      config: { ...baseConfig, workspace_id: workspaceId, project_id: projectId },
      run_id: requiredString(body.run_id),
      attachment_id: requiredString(body.attachment_id),
      expected_attachment_binding_fingerprint: requiredString(
        body.expected_attachment_binding_fingerprint,
      ),
      expected_state_fingerprint: requiredString(body.expected_state_fingerprint),
      expected_controller_generation: requiredInteger(
        body.expected_controller_generation,
      ),
      expected_run_control_revision: requiredInteger(
        body.expected_run_control_revision,
      ),
      decision_request_fingerprint: requiredString(
        body.decision_request_fingerprint,
      ),
      decision_grant_fingerprint: requiredString(body.decision_grant_fingerprint),
    }, getLiveNativeHostRunServiceV01(),
    process.env.AUGNES_CANONICAL_TEST_MODE === "1" &&
        process.env.AUGNES_CANONICAL_RESUME_FAIL_AFTER_ADMISSION === "1"
      ? {
          after_admission_commit: () => {
            throw new Error("canonical_resume_fail_after_admission");
          },
        }
      : {});
  }
  if (body.action === "cancel_run") {
    exactKeys(body, [
      "action", "workspace_id", "project_id", "attachment_id",
      "expected_attachment_binding_fingerprint", "run_id", "control_revision",
    ]);
    const workspaceId = requiredString(body.workspace_id);
    const projectId = requiredString(body.project_id);
    const baseConfig = readVNextLocalOperatorPilotConfigV01();
    if (baseConfig.workspace_id !== workspaceId) {
      throw new RepositoryManagedDelegationErrorV01(
        "repository_delegation_workspace_scope_mismatch",
      );
    }
    return cancelRepositoryManagedDelegationV01(db, {
      config: { ...baseConfig, workspace_id: workspaceId, project_id: projectId },
      attachment_id: requiredString(body.attachment_id),
      expected_attachment_binding_fingerprint: requiredString(
        body.expected_attachment_binding_fingerprint,
      ),
      run_id: requiredString(body.run_id),
      control_revision: requiredInteger(body.control_revision),
    }, getLiveNativeHostRunServiceV01());
  }
  if (body.action === "request_start") {
    exactKeys(body, ["action", "workspace_id", "project_id", "attachment_id"]);
    return prepareRepositoryManagedDelegationV01(db, {
      workspace_id: requiredString(body.workspace_id),
      project_id: requiredString(body.project_id),
      attachment_id: requiredString(body.attachment_id),
    }, getLiveNativeHostRunServiceV01());
  }
  if (body.action === "start") {
    exactKeys(body, [
      "action", "workspace_id", "project_id", "attachment_id",
      "expected_attachment_binding_fingerprint",
      "expected_execution_envelope_fingerprint",
      "decision_request_fingerprint", "decision_grant_fingerprint",
    ]);
    const workspaceId = requiredString(body.workspace_id);
    const projectId = requiredString(body.project_id);
    const baseConfig = readVNextLocalOperatorPilotConfigV01();
    if (baseConfig.workspace_id !== workspaceId) {
      throw new RepositoryManagedDelegationErrorV01(
        "repository_delegation_workspace_scope_mismatch",
        409,
      );
    }
    return startRepositoryManagedDelegationV01(db, {
      config: { ...baseConfig, workspace_id: workspaceId, project_id: projectId },
      workspace_id: workspaceId,
      project_id: projectId,
      attachment_id: requiredString(body.attachment_id),
      expected_attachment_binding_fingerprint: requiredString(
        body.expected_attachment_binding_fingerprint,
      ),
      expected_execution_envelope_fingerprint: requiredString(
        body.expected_execution_envelope_fingerprint,
      ),
      decision_request_fingerprint: requiredString(body.decision_request_fingerprint),
      decision_grant_fingerprint: requiredString(body.decision_grant_fingerprint),
    }, getLiveNativeHostRunServiceV01());
  }
  if (body.action === "prepare") {
    exactKeys(body, ["action", "repository_root"]);
    const resolution = await resolveProject(db, body.repository_root);
    return prepareRepositoryExecutionV01(db, resolution);
  }
  if (body.action === "adopt_legacy_baseline") {
    exactKeys(body, [
      "action", "repository_root", "expected_admission_fingerprint",
      "expected_observation_fingerprint", "decision_request_fingerprint",
      "decision_grant_fingerprint",
    ]);
    const resolution = await resolveProject(db, body.repository_root);
    const result = await adoptLegacyPhysicalRootBaselineV01(db, {
      ...resolution,
      expected_admission_fingerprint: requiredString(body.expected_admission_fingerprint),
      expected_observation_fingerprint: requiredString(body.expected_observation_fingerprint),
      decision_request_fingerprint: requiredString(body.decision_request_fingerprint),
      decision_grant_fingerprint: requiredString(body.decision_grant_fingerprint),
    });
    return projectPhysicalRootMutationResultV01(
      result,
      "This folder is now the project's trusted execution root.",
    );
  }
  if (body.action === "validate") {
    exactKeys(body, ["action", "attachment_id"]);
    return {
      status: "validated",
      attachment: await validateRepositoryExecutionAttachmentV01(
        db,
        requiredString(body.attachment_id),
      ),
    };
  }
  if (body.action === "revoke") {
    exactKeys(body, [
      "action", "attachment_id", "expected_binding_fingerprint",
      "decision_request_fingerprint", "decision_grant_fingerprint",
    ]);
    return {
      status: "revoked",
      attachment: revokeRepositoryExecutionAttachmentV01(db, {
        attachment_id: requiredString(body.attachment_id),
        expected_binding_fingerprint: requiredString(body.expected_binding_fingerprint),
        decision_request_fingerprint: requiredString(body.decision_request_fingerprint),
        decision_grant_fingerprint: requiredString(body.decision_grant_fingerprint),
      }),
    };
  }
  if (body.action === "preview_revoke") {
    exactKeys(body, ["action", "attachment_id", "expected_binding_fingerprint"]);
    return previewRepositoryExecutionAttachmentRevocationV01(db, {
      attachment_id: requiredString(body.attachment_id),
      expected_binding_fingerprint: requiredString(body.expected_binding_fingerprint),
    });
  }
  if (body.action === "rebind_root") {
    exactKeys(body, [
      "action", "workspace_id", "project_id", "new_repository_root",
      "expected_old_root_binding_fingerprint", "expected_old_baseline_fingerprint",
      "expected_new_observation_fingerprint", "decision_request_fingerprint",
      "decision_grant_fingerprint",
    ]);
    const newRoot = requiredString(body.new_repository_root);
    const result = await rebindRepositoryExecutionRootV01(db, {
      workspace_id: requiredString(body.workspace_id),
      project_id: requiredString(body.project_id),
      new_local_root: normalizeLocalProjectRootRefV01(newRoot, {
        base_path: path.parse(newRoot).root,
      }),
      expected_old_root_binding_fingerprint: requiredString(body.expected_old_root_binding_fingerprint),
      expected_old_baseline_fingerprint: requiredString(body.expected_old_baseline_fingerprint),
      expected_new_observation_fingerprint: requiredString(body.expected_new_observation_fingerprint),
      decision_request_fingerprint: requiredString(body.decision_request_fingerprint),
      decision_grant_fingerprint: requiredString(body.decision_grant_fingerprint),
    });
    return projectPhysicalRootMutationResultV01(
      result,
      "The project's trusted execution root has been updated.",
    );
  }
  if (body.action === "preview_rebind_root") {
    exactKeys(body, ["action", "workspace_id", "project_id", "new_repository_root"]);
    const newRoot = requiredString(body.new_repository_root);
    return previewRepositoryExecutionRootRebindV01(db, {
      workspace_id: requiredString(body.workspace_id),
      project_id: requiredString(body.project_id),
      new_local_root: normalizeLocalProjectRootRefV01(newRoot, {
        base_path: path.parse(newRoot).root,
      }),
    });
  }
  throw new RepositoryExecutionErrorV01("repository_execution_action_invalid", 400);
}

async function resolveProject(
  db: ReturnType<typeof openDatabase>,
  repositoryRoot: unknown,
): Promise<{ workspace_id: string; project_id: string }> {
  const resolution = await resolveCodexRepositoryProjectV01(db, {
    repository_root: requiredString(repositoryRoot),
  });
  if (resolution.status !== "resolved_exact" || !resolution.workspace_id || !resolution.project_id) {
    throw new RepositoryExecutionErrorV01(resolution.status, 409);
  }
  return { workspace_id: resolution.workspace_id, project_id: resolution.project_id };
}

function exactKeys(value: Record<string, unknown>, keys: string[]): void {
  if (JSON.stringify(Object.keys(value).sort()) !== JSON.stringify([...keys].sort())) {
    throw new RepositoryExecutionErrorV01("repository_execution_request_invalid", 400);
  }
}

function requiredString(value: unknown): string {
  if (typeof value !== "string" || value.length < 1 || value.includes("\0")) {
    throw new RepositoryExecutionErrorV01("repository_execution_request_invalid", 400);
  }
  return value;
}

function requiredInteger(value: unknown): number {
  if (!Number.isSafeInteger(value) || (value as number) < 0) {
    throw new RepositoryExecutionErrorV01("repository_execution_request_invalid", 400);
  }
  return value as number;
}

function localRequestV01(request: Request): boolean {
  try {
    const url = new URL(request.url);
    return request.method === "POST" &&
      ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) &&
      request.headers.get("x-augnes-repository-execution") === ROUTE_MARKER;
  } catch {
    return false;
  }
}

function liveCompanionIdentityV01(): boolean {
  return process.env.AUGNES_RECOVERY_MODE !== "1" &&
    process.env.AUGNES_RUNTIME_CHILD_ROLE === "ui" &&
    Boolean(process.env.AUGNES_RUNTIME_INSTANCE_ID) &&
    Boolean(process.env.AUGNES_RUNTIME_GENERATION_ID) &&
    Boolean(process.env.AUGNES_RUNTIME_REPOSITORY_FINGERPRINT);
}

function runtimeIdentityHeadersV01(): Record<string, string> {
  return {
    "x-augnes-runtime-instance": process.env.AUGNES_RUNTIME_INSTANCE_ID!,
    "x-augnes-runtime-generation": process.env.AUGNES_RUNTIME_GENERATION_ID!,
    "x-augnes-runtime-repository": process.env.AUGNES_RUNTIME_REPOSITORY_FINGERPRINT!,
  };
}

function managedTaskError(code: string, status: number) {
  return NextResponse.json({ error: { code } }, { status, headers: {
    "cache-control": "no-store", "x-augnes-repository-execution": ROUTE_MARKER, ...runtimeIdentityHeadersV01(),
  } });
}

function routeError(
  code: string,
  status: number,
  options: { runtime_identity?: boolean } = {},
) {
  return NextResponse.json({
    response_version: "repository_execution_route_response.v0.1",
    error: { code, status },
    authority: {
      project_files_written: false,
      project_commands_executed: false,
      managed_run_created: false,
      execution_started: false,
      provider_called: false,
      semantic_authority_granted: false,
      execution_authority_granted: false,
    },
  }, {
    status,
    headers: {
      "cache-control": "no-store",
      "x-augnes-repository-execution": ROUTE_MARKER,
      ...(options.runtime_identity ? runtimeIdentityHeadersV01() : {}),
    },
  });
}

function constantTimeEqualV01(left: string | null, right: string | undefined): boolean {
  if (!left || !right) return false;
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}
