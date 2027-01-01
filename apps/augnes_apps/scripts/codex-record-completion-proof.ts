import { pathToFileURL } from "node:url";
import { z } from "zod";
import {
  StateRuntimeActionResultKindSchema,
  StateRuntimeActionResultStatusSchema,
  WorkScopeSchema,
  type StateRuntimeActionResultKind,
  type StateRuntimeActionResultStatus,
} from "../src/lib/state-runtime-types.js";

const DEFAULT_API_BASE_URL = "http://localhost:3000";
const DEFAULT_SCOPE = "project:augnes";
const DEFAULT_SOURCE_AGENT_ID = "agent:codex";
const DEFAULT_ACTION_NAME = "codex_completion_proof";
const DEFAULT_ACTOR = "codex";

const WorkEventTypeSchema = z.enum([
  "note",
  "implementation",
  "verification",
  "review",
  "handoff",
  "blocked",
  "decision",
]);

const WorkEventResultSchema = z.record(z.string(), z.unknown());
const ActionProofResultSchema = z.record(z.string(), z.unknown());

type WorkEventType = z.infer<typeof WorkEventTypeSchema>;

type CompletionProofConfig = {
  apiBaseUrl: string;
  scope: string;
  workId: string;
  sourceAgentId: string;
  actionName: string;
  resultSummary: string;
  filesChanged: string[];
  resultStatus: StateRuntimeActionResultStatus;
  resultKind: StateRuntimeActionResultKind;
  relatedPr?: string;
  sessionId?: string;
  relatedStateKeys: string[];
  actor: string;
  eventType: WorkEventType;
};

function trimTrailingSlash(value: string): string {
  return value.replace(/\/+$/, "");
}

function readDefaultedEnv(names: string[], fallback: string): string {
  for (const name of names) {
    const value = process.env[name]?.trim();
    if (value) return value;
  }

  return fallback;
}

function readRequiredEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`${name} is required.`);
  }

  return value;
}

function readOptionalEnv(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value || undefined;
}

function uniqueStrings(values: string[]): string[] {
  return Array.from(new Set(values));
}

function parseStringListEnv(name: string, fallback: string[] = []): string[] {
  const raw = process.env[name];
  if (raw === undefined) return fallback;

  const value = raw.trim();
  if (!value) return [];

  if (value.startsWith("[")) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(value) as unknown;
    } catch {
      throw new Error(`${name} must be a comma-separated list or JSON string array.`);
    }

    if (!Array.isArray(parsed) || parsed.some((item) => typeof item !== "string")) {
      throw new Error(`${name} must be a JSON string array.`);
    }

    return uniqueStrings(parsed.map((item) => item.trim()).filter(Boolean));
  }

  return uniqueStrings(value.split(",").map((item) => item.trim()).filter(Boolean));
}

function parseEnumEnv<T extends string>(name: string, schema: z.ZodType<T>): T {
  const value = readRequiredEnv(name);
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    throw new Error(`Invalid ${name}: ${value}`);
  }

  return parsed.data;
}

function parseOptionalEnumEnv<T extends string>(name: string, schema: z.ZodType<T>): T | undefined {
  const value = readOptionalEnv(name);
  if (!value) return undefined;

  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    throw new Error(`Invalid ${name}: ${value}`);
  }

  return parsed.data;
}

function normalizeWorkId(workId: string): string {
  return workId.trim().toUpperCase();
}

function resolveEventType(
  resultStatus: StateRuntimeActionResultStatus,
  resultKind: StateRuntimeActionResultKind,
): WorkEventType {
  const explicit = parseOptionalEnumEnv("CODEX_WORK_EVENT_TYPE", WorkEventTypeSchema);
  if (explicit) return explicit;

  if (resultStatus === "blocked") return "blocked";
  if (
    resultKind === "implementation" ||
    resultKind === "verification" ||
    resultKind === "review" ||
    resultKind === "handoff"
  ) {
    return resultKind;
  }

  return "note";
}

export function resolveCompletionProofScope(env: NodeJS.ProcessEnv): string {
  const scope = WorkScopeSchema.safeParse(env.CODEX_SCOPE ?? env.AUGNES_SCOPE ?? DEFAULT_SCOPE);
  if (!scope.success) throw new Error("The selected CODEX_SCOPE or AUGNES_SCOPE must not be blank.");
  return scope.data;
}

function resolveCompletionProofConfig(): CompletionProofConfig {
  const apiBaseUrl = trimTrailingSlash(
    readDefaultedEnv(["AUGNES_API_BASE_URL"], DEFAULT_API_BASE_URL),
  );
  const scope = resolveCompletionProofScope(process.env);
  const workId = normalizeWorkId(readRequiredEnv("CODEX_WORK_ID"));
  const resultSummary = readRequiredEnv("CODEX_RESULT_SUMMARY");
  const filesChanged = parseStringListEnv("CODEX_FILES_CHANGED", []);
  const resultStatus = parseEnumEnv("CODEX_RESULT_STATUS", StateRuntimeActionResultStatusSchema);
  const resultKind = parseEnumEnv("CODEX_RESULT_KIND", StateRuntimeActionResultKindSchema);

  return {
    apiBaseUrl,
    scope,
    workId,
    sourceAgentId: readDefaultedEnv(["CODEX_SOURCE_AGENT_ID"], DEFAULT_SOURCE_AGENT_ID),
    actionName: readDefaultedEnv(["CODEX_ACTION_NAME"], DEFAULT_ACTION_NAME),
    resultSummary,
    filesChanged,
    resultStatus,
    resultKind,
    relatedPr: readOptionalEnv("CODEX_RELATED_PR"),
    sessionId: readOptionalEnv("CODEX_SESSION_ID"),
    relatedStateKeys: parseStringListEnv("CODEX_RELATED_STATE_KEYS", []),
    actor: readDefaultedEnv(["CODEX_WORK_ACTOR"], DEFAULT_ACTOR),
    eventType: resolveEventType(resultStatus, resultKind),
  };
}

function buildReviewUrl(
  apiBaseUrl: string,
  pathname: string,
  params: Record<string, string | undefined>,
): string {
  let url: URL;
  try {
    url = new URL(pathname, `${apiBaseUrl}/`);
  } catch {
    throw new Error("CODEX_RECORD_COMPLETION_PROOF_INVALID_BASE_URL");
  }

  for (const [key, value] of Object.entries(params)) {
    if (value) url.searchParams.set(key, value);
  }

  return url.toString();
}

function buildActionProofUrl(config: CompletionProofConfig): URL {
  try {
    return new URL("/api/actions/record-proof", `${config.apiBaseUrl}/`);
  } catch {
    throw new Error("CODEX_RECORD_COMPLETION_PROOF_INVALID_BASE_URL");
  }
}

function buildWorkEventUrl(config: CompletionProofConfig): URL {
  try {
    const url = new URL(
      `/api/work/${encodeURIComponent(config.workId)}/events`,
      `${config.apiBaseUrl}/`,
    );
    url.searchParams.set("scope", config.scope);
    return url;
  } catch {
    throw new Error("CODEX_RECORD_COMPLETION_PROOF_INVALID_BASE_URL");
  }
}

function buildWorkItemUrl(config: CompletionProofConfig): URL {
  try {
    const url = new URL(
      `/api/work/${encodeURIComponent(config.workId)}`,
      `${config.apiBaseUrl}/`,
    );
    url.searchParams.set("scope", config.scope);
    return url;
  } catch {
    throw new Error("CODEX_RECORD_COMPLETION_PROOF_INVALID_BASE_URL");
  }
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text.trim()) return {};

  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new Error("CODEX_RECORD_COMPLETION_PROOF_INVALID_JSON");
  }
}

function getPath(value: unknown, path: string[]): unknown {
  let current = value;
  for (const segment of path) {
    if (typeof current !== "object" || current === null || Array.isArray(current)) {
      return undefined;
    }

    current = (current as Record<string, unknown>)[segment];
  }

  return current;
}

function extractWorkEventId(workEventResult: Record<string, unknown>): string | undefined {
  const candidates = [
    getPath(workEventResult, ["event", "id"]),
    getPath(workEventResult, ["event", "event_id"]),
    getPath(workEventResult, ["work_event", "id"]),
    getPath(workEventResult, ["work_event", "event_id"]),
    workEventResult.work_event_id,
    workEventResult.id,
  ];

  return candidates.find((candidate): candidate is string => typeof candidate === "string" && candidate.trim().length > 0);
}

function extractActionId(actionProofResult: Record<string, unknown>): string | undefined {
  const candidates = [
    getPath(actionProofResult, ["result", "action_record", "id"]),
    getPath(actionProofResult, ["action_record", "id"]),
    getPath(actionProofResult, ["result", "action_id"]),
    actionProofResult.action_id,
    actionProofResult.id,
  ];

  return candidates.find((candidate): candidate is string => typeof candidate === "string" && candidate.trim().length > 0);
}

async function assertWorkItemExists(config: CompletionProofConfig): Promise<void> {
  let response: Response;
  try {
    response = await fetch(buildWorkItemUrl(config));
  } catch {
    throw new Error("CODEX_RECORD_COMPLETION_PROOF_RUNTIME_UNAVAILABLE");
  }

  if (response.ok) {
    return;
  }

  const parsedBody = await readJson(response);
  if (response.status === 404) {
    throw new Error(
      `CODEX_RECORD_COMPLETION_PROOF_UNKNOWN_WORK_ID work_id=${config.workId} scope=${config.scope} body=${JSON.stringify(parsedBody)}`,
    );
  }

  throw new Error(
    `CODEX_RECORD_COMPLETION_PROOF_WORK_PREFLIGHT_FAILED status=${response.status} body=${JSON.stringify(parsedBody)}`,
  );
}

async function recordActionProof(config: CompletionProofConfig): Promise<Record<string, unknown>> {
  const body: Record<string, unknown> = {
    scope: config.scope,
    source_agent_id: config.sourceAgentId,
    action_name: config.actionName,
    result_summary: config.resultSummary,
    files_changed: config.filesChanged,
    result_status: config.resultStatus,
    result_kind: config.resultKind,
    work_id: config.workId,
    related_state_keys: config.relatedStateKeys,
  };

  let response: Response;
  try {
    response = await fetch(buildActionProofUrl(config), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("CODEX_RECORD_COMPLETION_PROOF_RUNTIME_UNAVAILABLE");
  }

  const parsedBody = await readJson(response);
  if (!response.ok) {
    throw new Error(`CODEX_RECORD_COMPLETION_PROOF_ACTION_PROOF_FAILED status=${response.status} body=${JSON.stringify(parsedBody)}`);
  }

  const parsed = ActionProofResultSchema.safeParse(parsedBody);
  if (!parsed.success) {
    throw new Error("CODEX_RECORD_COMPLETION_PROOF_INVALID_ACTION_PROOF_RESPONSE");
  }

  return parsed.data;
}

async function recordWorkEvent(
  config: CompletionProofConfig,
  actionProofResult: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const actionId = extractActionId(actionProofResult);
  const body: Record<string, unknown> = {
    scope: config.scope,
    actor: config.actor,
    event_type: config.eventType,
    summary: config.resultSummary,
    result_status: config.resultStatus,
    result_kind: config.resultKind,
    related_state_keys: config.relatedStateKeys,
  };

  body.action_name = config.actionName;
  if (actionId) body.related_action_id = actionId;
  if (config.filesChanged.length) body.files_changed = config.filesChanged;
  if (config.relatedPr) body.related_pr = config.relatedPr;

  let response: Response;
  try {
    response = await fetch(buildWorkEventUrl(config), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("CODEX_RECORD_COMPLETION_PROOF_RUNTIME_UNAVAILABLE");
  }

  const parsedBody = await readJson(response);
  if (!response.ok) {
    throw new Error(`CODEX_RECORD_COMPLETION_PROOF_WORK_EVENT_FAILED status=${response.status} body=${JSON.stringify(parsedBody)}`);
  }

  const parsed = WorkEventResultSchema.safeParse(parsedBody);
  if (!parsed.success) {
    throw new Error("CODEX_RECORD_COMPLETION_PROOF_INVALID_WORK_EVENT_RESPONSE");
  }

  return parsed.data;
}

function printCompletionProofResult({
  config,
  actionProofResult,
  workEventResult,
}: {
  config: CompletionProofConfig;
  actionProofResult: Record<string, unknown>;
  workEventResult: Record<string, unknown>;
}) {
  const actionId = extractActionId(actionProofResult);
  const workEventId = extractWorkEventId(workEventResult);

  console.log("Augnes Codex completion proof recorded");
  console.log(`scope: ${config.scope}`);
  console.log(`work_id: ${config.workId}`);
  console.log(`action_name: ${config.actionName}`);
  console.log(`source_agent_id: ${config.sourceAgentId}`);
  console.log(`result_status: ${config.resultStatus}`);
  console.log(`result_kind: ${config.resultKind}`);
  console.log(`action_record_id: ${actionId ?? "(none returned)"}`);
  console.log(`event_type: ${config.eventType}`);
  console.log(`work_event_id: ${workEventId ?? "(none returned)"}`);
  console.log(`related_pr: ${config.relatedPr ?? "(none)"}`);
  console.log(`files_changed count: ${config.filesChanged.length}`);
  console.log(`related_state_keys count: ${config.relatedStateKeys.length}`);
  console.log(`action_proof_response: ${JSON.stringify(actionProofResult)}`);
  console.log(`work_event_response: ${JSON.stringify(workEventResult)}`);
  console.log("read_only_review_refs:");
  console.log(
    `work_brief_url: ${buildReviewUrl(
      config.apiBaseUrl,
      `/api/work/${encodeURIComponent(config.workId)}/brief`,
      { scope: config.scope },
    )}`,
  );
  console.log(
    `state_brief_url: ${buildReviewUrl(config.apiBaseUrl, "/api/state/brief", {
      scope: config.scope,
    })}`,
  );
  console.log(
    `evidence_pack_url: ${buildReviewUrl(config.apiBaseUrl, "/api/evidence-pack", {
      scope: config.scope,
      work_id: config.workId,
    })}`,
  );
  if (config.sessionId) {
    console.log(
      `session_trace_url: ${buildReviewUrl(
        config.apiBaseUrl,
        `/api/sessions/${encodeURIComponent(config.sessionId)}/trace`,
        { scope: config.scope },
      )}`,
    );
  } else {
    console.log("session_trace_url: (requires CODEX_SESSION_ID and explicit session binding)");
  }
  console.log("session_trace_note: this proof-only helper does not create, bind, or mutate native-host sessions.");
  console.log("This helper records proof-native action and work trace only; it does not use the legacy action-record state-marker path.");
}

async function main() {
  const config = resolveCompletionProofConfig();
  await assertWorkItemExists(config);
  const actionProofResult = await recordActionProof(config);
  const workEventResult = await recordWorkEvent(config, actionProofResult);

  printCompletionProofResult({ config, actionProofResult, workEventResult });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : "CODEX_RECORD_COMPLETION_PROOF_FAILED";
    console.error(message);
    process.exitCode = 1;
  });
}
