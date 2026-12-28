import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  CLIENT_CAPABILITIES_META_KEY, CLIENT_INFO_META_KEY, INTERNAL_ERROR, INVALID_PARAMS,
  MissingRequiredClientCapabilityError, ProtocolError, PROTOCOL_VERSION_META_KEY, Server,
  SERVER_INFO_META_KEY, UnsupportedProtocolVersionError, isJSONRPCRequest, isSpecType,
} from "@modelcontextprotocol/server";
import { serveStdio, StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import {
  CallToolResultV2Schema, DetailedTaskV2Schema, hasTaskClientCapabilityV2, isCancelTaskRequestV2, isGetTaskRequestV2,
  isUpdateTaskRequestV2, TaskV2Schema, TASKS_EXTENSION_ID_V2,
} from "@modelcontextprotocol/ext-tasks/core/v2";

const revision = "2026-07-28";
const identity = { name: "augnes-managed-delegation-tasks", version: "0.1.0" };
const taskCapability = { extensions: { [TASKS_EXTENSION_ID_V2]: {} } };
const tool = {
  name: "augnes_start_managed_delegation",
  description: "Start or recover the task handle for the already granted repository run.",
  inputSchema: { type: "object", properties: {}, additionalProperties: false },
};
const taskRequests = {
  "tasks/get": isGetTaskRequestV2, "tasks/cancel": isCancelTaskRequestV2,
  "tasks/update": isUpdateTaskRequestV2,
};
const unavailable = new Set(["managed_task_unavailable", "managed_task_expired", "managed_task_grant_unattributed",
  "task_binding_unavailable", "task_runtime_changed", "task_control_not_enabled"]);
const unconfirmed = new Set(["task_operation_unconfirmed", "managed_task_cancellation_unconfirmed"]);
const startRefusals = new Set(["repository_managed_delegation_platform_unsupported",
  "repository_managed_delegation_windows_architecture_unsupported",
  "repository_managed_delegation_windows_version_unsupported",
  "repository_managed_delegation_windows_source_runtime_required", "repository_delegation_attachment_not_prepared"]);

function requireTaskCapability(params) {
  if (!hasTaskClientCapabilityV2(params)) {
    throw new MissingRequiredClientCapabilityError({ requiredCapabilities: taskCapability });
  }
}

function taskAction(request) {
  const { method, params } = request;
  if (method === "tools/call") {
    if (params.name !== tool.name) throw new ProtocolError(INVALID_PARAMS, "tool_not_exposed");
    requireTaskCapability(params);
    const args = params.arguments;
    if ((args !== undefined && (args === null || typeof args !== "object" ||
         Array.isArray(args) || Object.keys(args).length > 0)) ||
        Object.keys(params).some(key => !["name", "arguments", "_meta"].includes(key))) {
      throw new ProtocolError(INVALID_PARAMS, "invalid_arguments");
    }
    return { kind: "start" };
  }
  if (Object.hasOwn(taskRequests, method)) {
    requireTaskCapability(params);
    if (!taskRequests[method](request) || !params.taskId.trim()) {
      throw new ProtocolError(INVALID_PARAMS, "invalid_task_parameters");
    }
    return { kind: method.slice("tasks/".length), taskId: params.taskId };
  }
  if (method === "subscriptions/listen" && params.notifications?.taskIds !== undefined) {
    requireTaskCapability(params);
  }
}

async function taskResult(invoke, action) {
  let observed;
  try {
    observed = await invoke(action);
  } catch (cause) {
    const { code, message } = cause ?? {};
    if ((code === INVALID_PARAMS && unavailable.has(message)) ||
        (code === INTERNAL_ERROR && unconfirmed.has(message)) ||
        (action.kind === "start" && code === INVALID_PARAMS && startRefusals.has(message))) {
      throw new ProtocolError(code, message);
    }
    throw new ProtocolError(INTERNAL_ERROR, "task_service_unavailable");
  }
  if (observed == null) throw new ProtocolError(INVALID_PARAMS, "managed_task_unavailable");
  const parsed = DetailedTaskV2Schema.safeParse(observed);
  if (!parsed.success || parsed.data.status === "input_required" ||
      (action.taskId !== undefined && parsed.data.taskId !== action.taskId)) {
    throw new Error("Invalid companion task observation");
  }
  if (parsed.data.status === "completed" && (parsed.data.result.resultType !== "complete" ||
      !CallToolResultV2Schema.safeParse(parsed.data.result).success)) {
    throw new Error("Invalid completed tool result");
  }
  const meta = { _meta: { [SERVER_INFO_META_KEY]: identity } };
  if (action.kind === "start") return { ...TaskV2Schema.parse(parsed.data), resultType: "task", ...meta };
  if (action.kind === "get") return { ...parsed.data, resultType: "complete", ...meta };
  return { resultType: "complete", ...meta };
}

// The SDK handles discovery and stdio negotiation. Task replies use the
// extension's codecs because the core tools/call codec expects a tool result.
class ManagedTaskTransport extends StdioServerTransport {
  constructor(invoke, input, output) {
    super(input, output);
    this.invoke = invoke;
  }

  start() {
    const receive = this.onmessage;
    this.onmessage = (message, extra) => {
      this.route(message, extra, receive).catch(cause => this.onerror?.(cause));
    };
    return super.start();
  }

  async route(request, extra, receive) {
    if (!isJSONRPCRequest(request)) return receive(request, extra);
    const meta = request.params?._meta;
    const requested = meta?.[PROTOCOL_VERSION_META_KEY];
    if (request.method === "initialize" && requested === undefined) return receive(request, extra);
    let response;
    try {
      if (typeof requested !== "string" || !isSpecType.ClientCapabilities(meta?.[CLIENT_CAPABILITIES_META_KEY]) ||
          (meta[CLIENT_INFO_META_KEY] !== undefined && !isSpecType.Implementation(meta[CLIENT_INFO_META_KEY]))) {
        throw new ProtocolError(INVALID_PARAMS, "invalid_request_metadata");
      }
      if (requested !== revision) throw new UnsupportedProtocolVersionError({ supported: [revision], requested });
      const action = taskAction(request);
      if (!action) return receive(request, extra);
      response = { result: await taskResult(this.invoke, action) };
    } catch (cause) {
      const { code, message, data } = cause instanceof ProtocolError ? cause
        : new ProtocolError(INTERNAL_ERROR, "task_service_unavailable");
      response = { error: { code, message, data } };
    }
    await this.send({ jsonrpc: "2.0", id: request.id, ...response });
  }
}

// Some requesters cancel on timeout or when their local observer is dropped.
// The wire request has no trusted indication of user intent. Only launch
// configuration can change which operations reach the existing owner.
export function serveManagedDelegationTasks(invoke, input, output, mode = "control") {
  if (!["control", "detached", "observe"].includes(mode)) throw new Error("invalid_task_mode");
  const exposed = mode === "control" ? tool : {
    ...tool, description: mode === "observe"
      ? "Recover an already started run. This endpoint cannot start or stop work."
      : "Start or recover the granted run. Use Augnes to stop work.",
  };
  const dispatch = action => {
    if ((mode !== "control" && action.kind === "cancel") || (mode === "observe" && action.kind === "update")) {
      throw Object.assign(new Error("task_control_not_enabled"), { code: INVALID_PARAMS });
    }
    return invoke(mode === "observe" && action.kind === "start" ? { kind: "recover" } : action);
  };
  return serveStdio(() => {
    const server = new Server(identity, {
      capabilities: { tools: {}, ...taskCapability }, supportedProtocolVersions: [revision],
    });
    server.setRequestHandler("tools/list", () => ({ tools: [exposed] }));
    return server;
  }, { legacy: "reject", transport: new ManagedTaskTransport(dispatch, input, output) });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { createCompanionTaskInvoker } = await import("./companion.mjs");
  serveManagedDelegationTasks(createCompanionTaskInvoker(), process.stdin, process.stdout, process.env.AUGNES_MCP_TASK_MODE);
}
