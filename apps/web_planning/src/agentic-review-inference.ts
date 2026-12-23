import { createHash, createHmac } from 'node:crypto';
import { fail, Refusal } from './contract';
import { readJsonBody } from './request-json';
import { reviewBudgetOrigin } from './recipient-origins';
import type { Database } from './store';

export interface AgenticInferenceEnvironment {
  APP_ORIGIN: string;
  REQUEST_SECRET: string;
  AGENTIC_REVIEW_INFERENCE?: {fetch(request: Request): Promise<Response>};
  AGENTIC_REVIEW_CF_ACCOUNT_ID?: string;
  AGENTIC_REVIEW_CF_API_TOKEN?: string;
  AGENTIC_REVIEW_BUDGET?: Pick<Database, 'prepare'>;
  AGENTIC_REVIEW_MODEL?: string;
  AGENTIC_REVIEW_PEER_INSTRUCTIONS_SHA256?: string;
  AGENTIC_REVIEW_TOTAL_CALLS?: string;
  AGENTIC_REVIEW_VISITOR_CALLS?: string;
}

const route = '/agentic/inference/v1/chat/completions';
const gatewayUrl = 'https://review-inference.internal/v1/chat/completions';
const maxInputBytes = 48 * 1024;
const maxOutputTokens = 1024;
const maxStreamBytes = 128 * 1024;
const toolNames = new Set(['evidence_reader', 'website_read_fits', 'scope_review', 'website_check_scope']);
const headers = {'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff'};

function inferenceTransport(env: AgenticInferenceEnvironment) {
  const service = env.AGENTIC_REVIEW_INFERENCE;
  if (service !== undefined) {
    if (typeof service?.fetch !== 'function') return null;
    return {url: gatewayUrl, token: null, send: (req: Request) => service.fetch(req)};
  }
  const account = env.AGENTIC_REVIEW_CF_ACCOUNT_ID;
  const token = env.AGENTIC_REVIEW_CF_API_TOKEN;
  if (typeof account !== 'string' || !/^[a-f0-9]{32}$/i.test(account) ||
      typeof token !== 'string' || token.length > 1024 || !/^[A-Za-z0-9._~+/-]+=*$/.test(token)) return null;
  return {
    url: 'https://api.cloudflare.com/client/v4/accounts/' + account + '/ai/v1/chat/completions',
    token, send: (req: Request) => fetch(req),
  };
}

function callLimit(value: unknown): number {
  if (typeof value !== 'string' || !/^[1-9]\d{0,5}$/.test(value)) return 0;
  const number = Number(value);
  return number <= 100_000 ? number : 0;
}

function settings(env: AgenticInferenceEnvironment) {
  const total = callLimit(env.AGENTIC_REVIEW_TOTAL_CALLS);
  const visitor = callLimit(env.AGENTIC_REVIEW_VISITOR_CALLS);
  const model = env.AGENTIC_REVIEW_MODEL;
  const transport = inferenceTransport(env);
  const budget = env.AGENTIC_REVIEW_BUDGET;
  const peerDigest = env.AGENTIC_REVIEW_PEER_INSTRUCTIONS_SHA256;
  if (!total || !visitor || visitor > total || typeof model !== 'string' ||
      !/^[A-Za-z0-9@][A-Za-z0-9._:/@-]{0,127}$/.test(model) ||
      (peerDigest !== undefined && (typeof peerDigest !== 'string' || !/^[a-f0-9]{64}$/.test(peerDigest))) ||
      !transport || typeof budget?.prepare !== 'function' ||
      typeof env.REQUEST_SECRET !== 'string' || env.REQUEST_SECRET.length < 32) return null;
  const jsonMode = transport.token !== null && model === '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
  return {total, visitor, model, transport, budget, peerDigest, jsonMode};
}

export function agenticInferenceModel(env: AgenticInferenceEnvironment): string | null {
  return settings(env)?.model ?? null;
}

export function agenticInferenceJsonMode(env: AgenticInferenceEnvironment): boolean {
  return settings(env)?.jsonMode === true;
}

type Fields = Record<string, unknown>;

function fields(value: unknown, keys: readonly string[]): value is Fields {
  return typeof value === 'object' && value !== null && !Array.isArray(value) &&
    Object.keys(value).every(key => keys.includes(key));
}

function shortText(value: unknown, max = 8192): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= max;
}

function isCallId(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,160}$/.test(value);
}

function isFunctionCall(value: unknown): value is {id: string; function: {name: string}} {
  if (!fields(value, ['id', 'type', 'function']) || value.type !== 'function' || !isCallId(value.id)) return false;
  const fn = value.function;
  return fields(fn, ['name', 'arguments']) && typeof fn.name === 'string' &&
    toolNames.has(fn.name) && shortText(fn.arguments);
}

// A review invocation starts with its own published agent instructions and a
// single input. Subsequent messages are matched tool calls and their results.
function reviewHistory(messages: unknown, instructions: readonly string[], peerDigest?: string): messages is Fields[] {
  if (!Array.isArray(messages) || messages.length < 2 || messages.length > 24) return false;
  const [system, user, ...history] = messages;
  if (!fields(system, ['role', 'content']) || system.role !== 'system' || !shortText(system.content)) return false;
  if (!instructions.includes(system.content) &&
      (!peerDigest || createHash('sha256').update(system.content, 'utf8').digest('hex') !== peerDigest)) return false;
  if (!fields(user, ['role', 'content']) || user.role !== 'user' || !shortText(user.content, 16_384)) return false;
  const pending = new Set<string>();
  const used = new Set<string>();
  for (const message of history) {
    if (fields(message, ['role', 'content', 'tool_calls']) && message.role === 'assistant') {
      if (pending.size || !(message.content === null || typeof message.content === 'string' && message.content.length <= 8192) ||
          !Array.isArray(message.tool_calls) || !message.tool_calls.length || message.tool_calls.length > 4) return false;
      for (const call of message.tool_calls) {
        if (!isFunctionCall(call) || used.has(call.id)) return false;
        pending.add(call.id);
        used.add(call.id);
      }
    } else {
      if (!fields(message, ['role', 'content', 'tool_call_id']) || message.role !== 'tool' ||
          !shortText(message.content, 16_384) || !isCallId(message.tool_call_id) || !pending.delete(message.tool_call_id)) return false;
    }
  }
  return pending.size === 0;
}

function reviewTools(tools: unknown): boolean {
  if (tools === undefined) return true;
  if (!Array.isArray(tools) || tools.length > toolNames.size) return false;
  const seen = new Set<string>();
  for (const tool of tools) {
    if (!fields(tool, ['type', 'function']) || tool.type !== 'function') return false;
    const fn = tool.function;
    if (!fields(fn, ['name', 'description', 'parameters']) || typeof fn.name !== 'string' ||
        !toolNames.has(fn.name) || seen.has(fn.name) || !shortText(fn.description, 2048) ||
        !fields(fn.parameters, ['type', 'properties', 'required', 'additionalProperties', 'description']) ||
        fn.parameters.type !== 'object' || JSON.stringify(fn.parameters).length > 8192) return false;
    seen.add(fn.name);
  }
  // The successor has a single action and cannot combine it with the original graph.
  return !seen.has('website_check_scope') || seen.size === 1;
}

function rowIds(rows: unknown, limit: number): string[] | null {
  if (!Array.isArray(rows) || !rows.length || rows.length > limit) return null;
  const ids = rows.map(row => row?.id);
  if (!ids.every(id => typeof id === 'string' && /^[a-z][a-z0-9_-]{0,63}$/.test(id)) ||
      new Set(ids).size !== ids.length) return null;
  return ids;
}

function judgmentFormat(userContent: unknown) {
  let packet;
  try { packet = JSON.parse(String(userContent)); } catch { return {type:'json_object'}; }
  const claims = rowIds(packet?.claims, 8);
  const evidence = rowIds(packet?.rows, 32);
  if (!claims || !evidence) return {type:'json_object'};
  // Only the caller's public IDs and cardinality constrain generation.
  // Both verdicts and every supplied row remain available for every claim.
  return {type:'json_schema',json_schema:{
    type:'object',additionalProperties:false,required:['claims'],properties:{claims:{
      type:'array',minItems:claims.length,maxItems:claims.length,items:{
        type:'object',additionalProperties:false,required:['id','assessment','evidence'],properties:{
          id:{type:'string',enum:claims},assessment:{type:'string',enum:['retain','revise']},
          evidence:{type:'array',minItems:1,maxItems:evidence.length,items:{type:'string',enum:evidence}},
        },
      },
    }},
  }};
}

function completion(input: unknown, model: string, instructions: readonly string[], jsonMode: boolean, peerDigest?: string) {
  if (!fields(input, ['model', 'messages', 'stream', 'tools', 'tool_choice', 'parallel_tool_calls', 'max_tokens', 'response_format']))
    fail('invalid_review_completion', 422);
  const structured = jsonMode && input.stream === false && input.tools === undefined &&
    input.tool_choice === undefined && input.parallel_tool_calls === undefined &&
    fields(input.response_format, ['type']) && input.response_format.type === 'json_object';
  if (input.model !== model || (!structured && (input.stream !== true || input.response_format !== undefined)) ||
      !reviewHistory(input.messages, instructions, peerDigest) ||
      !reviewTools(input.tools) || (input.tool_choice !== undefined && input.tool_choice !== 'auto') ||
      (input.parallel_tool_calls !== undefined && input.parallel_tool_calls !== false)) fail('invalid_review_completion', 422);
  const limit = input.max_tokens ?? maxOutputTokens;
  if (typeof limit !== 'number' || !Number.isSafeInteger(limit) || limit < 1 || limit > maxOutputTokens)
    fail('invalid_review_completion', 422);
  return {model, stream: !structured, messages: input.messages, max_tokens: limit,
    ...(structured ? {response_format: judgmentFormat(input.messages[1].content)} : {}),
    ...(Array.isArray(input.tools) && input.tools.length ? {tools: input.tools, parallel_tool_calls: false} : {})};
}

// The SELECT and INSERT are a single primary write. Concurrent visitors and
// Worker isolates spend from the same finite allowance. There is no refund on
// disconnect, failed delivery or ambiguous provider completion.
const reserveSql = `INSERT INTO agentic_review_reservations (visitor)
  SELECT ? WHERE (SELECT count(*) FROM agentic_review_reservations) < ?
    AND (SELECT count(*) FROM agentic_review_reservations WHERE visitor = ?) < ?`;

export async function agenticInferenceResponse(request: Request, env: AgenticInferenceEnvironment,
  allowedInstructions: readonly string[]): Promise<Response> {
  try {
    const url = new URL(request.url);
    if (url.pathname !== route || url.search) fail('not_found', 404);
    if (request.method !== 'POST') return Response.json({error: 'method_not_allowed'}, {status: 405, headers: {...headers, Allow: 'POST'}});
    if (url.origin !== env.APP_ORIGIN || request.headers.get('origin') !== env.APP_ORIGIN ||
        (request.headers.has('sec-fetch-site') && request.headers.get('sec-fetch-site') !== 'same-origin') ||
        ['authorization', 'cookie', 'x-web-planning-project', 'x-csrf-token'].some(name => request.headers.has(name)))
      fail('same_origin_public_review_required', 403);
    const config = settings(env);
    if (!config || !allowedInstructions.length) fail('review_inference_unavailable', 503);
    const input = completion(await readJsonBody(request, maxInputBytes), config.model, allowedInstructions, config.jsonMode, config.peerDigest);
    if (request.signal.aborted) fail('review_request_cancelled', 408);
    const address = request.headers.get('cf-connecting-ip');
    const visitor = createHmac('sha256', env.REQUEST_SECRET).update(JSON.stringify([
      'public-review-budget.v1', reviewBudgetOrigin(env), address && address.length <= 64 ? address : 'unattributed',
    ])).digest('hex');
    const spent = await config.budget.prepare(reserveSql).bind(visitor, config.total, visitor, config.visitor).run();
    if (spent.meta.changes === 0) fail('review_inference_budget_exhausted', 429);
    if (spent.meta.changes !== 1) fail('review_inference_unavailable', 503);

    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(60_000)]);
    const mediaType = input.stream ? 'text/event-stream' : 'application/json';
    const upstreamHeaders = new Headers({'Content-Type': 'application/json', Accept: mediaType});
    if (config.transport.token) {
      upstreamHeaders.set('Authorization', 'Bearer ' + config.transport.token);
      // Workers AI model schemas can require text even on tool-only assistant turns.
      for (const message of input.messages) {
        if (message.role === 'assistant' && message.content === null) message.content = '';
      }
    }
    const response = await config.transport.send(new Request(config.transport.url, {
      method: 'POST', redirect: 'manual', signal, body: JSON.stringify(input),
      headers: upstreamHeaders,
    }));
    if (response.status !== 200 || response.redirected || !response.body ||
        response.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase() !== mediaType) {
      await response.body?.cancel();
      if (response.status === 429) fail('review_inference_temporarily_limited', 429);
      fail('review_inference_unavailable', 503);
    }
    let bytes = 0;
    const stream = response.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        bytes += chunk.byteLength;
        if (bytes > maxStreamBytes) throw new Error('review_stream_limit');
        controller.enqueue(chunk);
      },
    }), {signal});
    return new Response(stream, {headers: {...headers, 'Content-Type': mediaType + '; charset=utf-8'}});
  } catch (error) {
    if (error instanceof Refusal) return Response.json({error: error.code}, {status: error.status, headers});
    return Response.json({error: 'review_inference_unavailable'}, {status: 503, headers});
  }
}
