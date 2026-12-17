// Deterministic wire fixtures for the hosts' Chat Completions, Messages and Responses clients.
// The next action depends on the actual MCP reply in the next HTTP request.
import assert from 'node:assert/strict';
import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
function send(response, event, value) {
  if (event) response.write('event: ' + event + '\n');
  response.write('data: ' + JSON.stringify(value) + '\n\n');
}
function complete(response, body, action, id) {
  const choice = action.name
    ? {
        tool_calls: [
          {
            index: 0,
            id,
            type: 'function',
            function: { name: action.name, arguments: JSON.stringify(action.args) },
          },
        ],
      }
    : { content: action.text };
  const item = { id: 'chatcmpl-' + id, model: body.model, created: Math.floor(Date.now() / 1000) };
  const reason = action.name ? 'tool_calls' : 'stop';
  const usage = { prompt_tokens: 100, completion_tokens: 40, total_tokens: 140 };
  if (!body.stream) {
    response.setHeader('content-type', 'application/json');
    response.end(
      JSON.stringify({
        ...item,
        object: 'chat.completion',
        choices: [{ index: 0, finish_reason: reason, message: { role: 'assistant', ...choice } }],
        usage,
      }),
    );
    return;
  }
  response.writeHead(200, { 'content-type': 'text/event-stream' });
  const part = (delta, finish_reason = null) =>
    send(response, null, {
      ...item,
      object: 'chat.completion.chunk',
      choices: [{ index: 0, delta, finish_reason }],
      ...(finish_reason ? { usage } : {}),
    });
  part({ role: 'assistant' });
  part(choice);
  part({}, reason);
  response.end('data: [DONE]\n\n');
}
function anthropic(response, body, action, id) {
  const message = {
    id: 'msg_' + id,
    type: 'message',
    role: 'assistant',
    model: body.model,
    content: [],
    stop_reason: null,
    stop_sequence: null,
    usage: { input_tokens: 100, output_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
  };
  const content = action.name
    ? { type: 'tool_use', id, name: action.name, input: action.args }
    : { type: 'text', text: action.text };
  const stop_reason = action.name ? 'tool_use' : 'end_turn';
  if (!body.stream) {
    response.setHeader('content-type', 'application/json');
    response.end(JSON.stringify({ ...message, content: [content], stop_reason }));
    return;
  }
  response.writeHead(200, { 'content-type': 'text/event-stream' });
  const event = (type, props = {}) => send(response, type, { type, ...props });
  event('message_start', { message });
  event('content_block_start', {
    index: 0,
    content_block: action.name ? { ...content, input: {} } : { ...content, text: '' },
  });
  event('content_block_delta', {
    index: 0,
    delta: action.name
      ? { type: 'input_json_delta', partial_json: JSON.stringify(action.args) }
      : { type: 'text_delta', text: action.text },
  });
  event('content_block_stop', { index: 0 });
  event('message_delta', { delta: { stop_reason, stop_sequence: null }, usage: { output_tokens: 40 } });
  event('message_stop');
  response.end();
}
function responses(response, body, action, id) {
  const message = {
    id: 'resp_' + id,
    object: 'response',
    created_at: Math.floor(Date.now() / 1000),
    model: body.model,
    status: 'in_progress',
    output: [],
  };
  const item = action.name
    ? {
        type: 'function_call',
        id: 'fc_' + id,
        call_id: id,
        name: action.name,
        ...(action.namespace ? { namespace: action.namespace } : {}),
        arguments: JSON.stringify(action.args),
        status: 'completed',
      }
    : {
        type: 'message',
        id: 'msg_' + id,
        role: 'assistant',
        status: 'completed',
        content: [{ type: 'output_text', text: action.text, annotations: [] }],
      };
  response.writeHead(200, { 'content-type': 'text/event-stream' });
  let seq = 0;
  const event = (type, props) => send(response, type, { type, sequence_number: seq++, ...props });
  event('response.created', { response: message });
  event('response.output_item.added', {
    output_index: 0,
    item: { ...item, ...(action.name ? { arguments: '' } : { content: [] }), status: 'in_progress' },
  });
  if (action.name)
    event('response.function_call_arguments.delta', { item_id: item.id, output_index: 0, delta: item.arguments });
  else
    event('response.output_text.delta', { item_id: item.id, output_index: 0, content_index: 0, delta: action.text });
  event('response.output_item.done', { output_index: 0, item });
  event('response.completed', {
    response: {
      ...message,
      status: 'completed',
      output: [item],
      usage: { input_tokens: 100, output_tokens: 40, total_tokens: 140 },
    },
  });
  response.end();
}
export function inventory(body) {
  const tools = [];
  for (const entry of body.tools ?? []) {
    if (entry.type === 'namespace') {
      for (const tool of entry.tools) tools.push({ name: tool.name, namespace: entry.name });
    } else tools.push({ name: entry.function?.name ?? entry.name ?? entry.type });
  }
  return tools;
}
export function results(body) {
  const messages = body.messages ?? body.input;
  return (Array.isArray(messages) ? messages : []).flatMap((m) =>
    m.type === 'function_call_output'
      ? [m.output]
      : m.role === 'tool'
        ? [m.content]
        : Array.isArray(m.content)
          ? m.content.filter((c) => c.type === 'tool_result').map((c) => c.content)
          : [],
  );
}
export async function withProvider({ decide, run }) {
  let failure,
    calls = 0;
  const server = http.createServer(async (req, res) => {
    try {
      if (failure) {
        res.writeHead(400);
        res.end();
        return;
      }
      const endpoint = new URL(req.url, 'http://localhost').pathname;
      req.setEncoding('utf8');
      let bytes = '';
      for await (const c of req) {
        bytes += c;
        assert(bytes.length < 4e6);
      }
      if (endpoint.endsWith('/models')) {
        res.setHeader('content-type', 'application/json');
        res.end(
          JSON.stringify({ object: 'list', data: [{ id: 'test-local', object: 'model', owned_by: 'local' }] }),
        );
        return;
      }
      if (endpoint.endsWith('count_tokens')) {
        res.setHeader('content-type', 'application/json');
        res.end('{"input_tokens":100}');
        return;
      }
      if (!/\/(messages|chat\/completions|responses)$/.test(endpoint)) {
        res.writeHead(404);
        res.end();
        return;
      }
      const body = JSON.parse(bytes);
      const id = 'call_' + randomUUID().replaceAll('-', '');
      assert(++calls < 32, 'provider request bound');
      const action = decide(body, calls);
      if (endpoint.endsWith('/messages')) anthropic(res, body, action, id);
      else if (endpoint.endsWith('/responses')) responses(res, body, action, id);
      else complete(res, body, action, id);
    } catch (error) {
      failure = error;
      res.writeHead(400);
      res.end('{"error":"exercise_failed"}');
    }
  });
  server.requestTimeout = 10000;
  server.headersTimeout = 10000;
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    await run('http://127.0.0.1:' + server.address().port);
  } finally {
    await new Promise((resolve) => {
      server.close(resolve);
      server.closeAllConnections();
    });
    if (failure) throw failure;
  }
}
