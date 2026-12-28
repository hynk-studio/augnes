import { closeSync, constants, fstatSync, openSync, readFileSync } from "node:fs";
import { isAbsolute } from "node:path";
import { discoverVerifiedCompanionV01, readBoundedCompanionResponseV01 } from "../companion-proxy.mjs";

const marker = "repository-execution-attachment-v0.1";
const identifiers = ["workspace_id", "project_id", "attachment_id"];
const fingerprints = ["expected_attachment_binding_fingerprint", "expected_execution_envelope_fingerprint",
  "decision_request_fingerprint", "decision_grant_fingerprint"];
const refusalStatus = new Map([
  ["managed_task_unavailable", 404], ["managed_task_grant_unattributed", 404],
  ["managed_task_expired", 410], ["task_runtime_changed", 409],
  ["managed_task_cancellation_unconfirmed", 409], ["task_request_invalid", 400],
  ["repository_managed_delegation_platform_unsupported", 422],
  ["repository_managed_delegation_windows_architecture_unsupported", 422],
  ["repository_managed_delegation_windows_version_unsupported", 422],
  ["repository_managed_delegation_windows_source_runtime_required", 422],
  ["repository_delegation_attachment_not_prepared", 409],
]);

function rpcError(message, code = -32602) {
  return Object.assign(new Error(message), { code });
}

function readBinding(file) {
  let fd;
  try {
    if (typeof file !== "string" || !isAbsolute(file)) throw new Error();
    fd = openSync(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
    const info = fstatSync(fd);
    if (!info.isFile() || info.size < 1 || info.size > 8192) throw new Error();
    const value = JSON.parse(readFileSync(fd, "utf8"));
    const fields = ["repository_fingerprint", ...identifiers, ...fingerprints];
    if (!value || !fields.every(key => typeof value[key] === "string") ||
        Object.keys(value).length !== fields.length || !/^[a-f0-9]{64}$/u.test(value.repository_fingerprint) ||
        !identifiers.every(key => value[key].length > 0 && value[key].length <= 256 && !value[key].includes("\0")) ||
        !fingerprints.every(key => /^sha256:[a-f0-9]{64}$/u.test(value[key]))) throw new Error();
    return Object.fromEntries(fields.map(key => [key, value[key]]));
  } catch {
    throw rpcError("task_binding_unavailable");
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}

export function createCompanionTaskInvoker(environment = process.env) {
  let selected;
  return async function invoke(action) {
    const binding = readBinding(environment.AUGNES_MCP_TASK_BINDING_FILE);
    selected ??= JSON.stringify(binding);
    if (JSON.stringify(binding) !== selected) throw rpcError("task_binding_unavailable");
    const { repository_fingerprint, ...operation } = binding;
    const { companion } = await discoverVerifiedCompanionV01(environment);
    if (!companion || companion.repository_fingerprint !== repository_fingerprint) {
      throw rpcError("task_runtime_changed");
    }
    const identity = {
      "x-augnes-runtime-instance": companion.instance_id, "x-augnes-runtime-generation": companion.generation_id,
      "x-augnes-runtime-repository": repository_fingerprint, "x-augnes-repository-execution": marker,
    };
    let response, data;
    try {
      response = await fetch(new URL("/api/augnes/repository-execution", companion.ui_url), {
        method: "POST", redirect: "error", signal: AbortSignal.timeout(10_000),
        headers: { ...identity, "content-type": "application/json", "x-augnes-companion-proxy": companion.proxy_token },
        body: JSON.stringify({ action: "managed_task", task_action: action.kind, ...operation,
          ...(action.kind === "start" || action.kind === "recover" ? {} : { task_id: action.taskId }) }),
      });
      if (!Object.entries(identity).every(([key, expected]) => response.headers.get(key) === expected)) {
        throw new Error();
      }
      data = await readBoundedCompanionResponseV01(response);
    } catch {
      // The original operation may already be durable. Never retry a start here.
      throw rpcError("task_operation_unconfirmed", -32603);
    }
    if (response.ok) return data;
    const reason = data?.error?.code;
    if (refusalStatus.get(reason) === response.status) {
      throw rpcError(reason, reason === "managed_task_cancellation_unconfirmed" ? -32603 : -32602);
    }
    throw rpcError("task_operation_unconfirmed", -32603);
  };
}
