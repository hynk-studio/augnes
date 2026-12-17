import { randomBytes, randomUUID } from 'node:crypto';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { researchReceipt } from './agent-host-research-receipt.mjs';
import { HostError, openAgentConnection } from './agent-host-connection.mjs';
import { projectReceipt, projectTools } from './agent-host-projects.mjs';
import { researchTools } from './agent-host-research.mjs';
import { withdrawalTools } from './agent-host-withdrawal.mjs';

// Private child process, separate from the public App and the file reviewer.
if (import.meta.main) {
  const connection = await openAgentConnection().catch(() => {
    console.error('Check --origin, --issuer, --registration, the access token audience and scopes, profile options and evidence files.');
    process.exit(1);
  });
  await serveAgentHost(connection, new StdioServerTransport());
}

// Each private session owns its previews and confirmation references.
export async function serveAgentHost(connection, transport) {
  const server = new McpServer({ name: 'augnes-independent-agent', version: '1.0.0' });
  const text = data => ({ content: [{ type: 'text', text: JSON.stringify(data) }] });
  function tool(name, description, fields, handle, writes = false, destructive = false) {
    server.registerTool(name, {
      description, inputSchema: z.object(fields).strict(),
      annotations: { readOnlyHint: !writes, destructiveHint: destructive, idempotentHint: true, openWorldHint: true },
    }, async args => {
      try { return text(await handle(args)); }
      catch (error) {
        const failure = error instanceof HostError ? error.info :
          { code: 'invalid_response', next: 'Check the original resource and operation before continuing.' };
        return { isError: true, ...text(failure) };
      }
    });
  }

  // Short handles name immutable inputs only inside this process. Receipts use
  // the full Web operation ID. No caller supplies a write URL, identity or body.
  const references = new Map();
  const reference = z.string().regex(/^[a-f0-9]{16}$/,
    'Copy the exact 16 lowercase hexadecimal characters from the matching tool response in this session.');
  function remember(kind, value) {
    let ref;
    do { ref = randomBytes(8).toString('hex'); } while (references.has(ref));
    references.set(ref, { kind, value });
    if (references.size > 32) references.delete(references.keys().next().value);
    return ref;
  }
  function lookup(kind, ref, recovery) {
    const entry = references.get(ref);
    if (entry?.kind !== kind) {
      const failure = new HostError('unknown_reference', recovery?.next ??
        'Check the original full operation ID in history before preparing another operation.');
      if (recovery) Object.assign(failure.info, { field: recovery.field, read_tool: recovery.read_tool });
      throw failure;
    }
    return entry.value;
  }
  function prepare(kind, path, body, matches) {
    const key = randomUUID();
    const input = { ...body, [connection.values.projects ? 'request_key' : 'operation_id']: key };
    const confirmation = remember('operation', { path, input, matches, key });
    return { outcome: 'preview', kind, target: connection.resource + path, confirmation, input };
  }
  const closing = connection.values['withdraw-application'];
  const register = closing ? withdrawalTools : connection.values.projects ? projectTools : researchTools;
  register({ ...connection, tool, remember, lookup, reference, prepare });
  if (connection.values.write && !closing) tool('confirm_operation',
    'Save only a reviewed preview. Copy its confirmation exactly. Keep the full input and operation ID. After response loss, reopen history before any retry.',
    { confirmation: reference, view: z.enum(['full', 'receipt']).optional().describe(connection.values.projects
      ? 'Choose receipt for a short acknowledgement without revision content.'
      : 'Choose receipt for a short research result acknowledgement without the thread. Offers always return their usual response.'),
    }, async ({ confirmation, view }) => {
      const { path, input, matches, key } = lookup('operation', confirmation);
      try {
        const result = await connection.request(path, input);
        if (!matches(result, key))
          throw new HostError('receipt_mismatch', 'Reopen history by the original key. Do not prepare another operation.');
        if (view === 'receipt') {
          if (connection.values.projects) return { outcome: 'saved', key, result: projectReceipt(result) };
          if (input.kind === 'result') return { outcome: 'saved', key, result: researchReceipt(result, input) };
        }
        return { outcome: 'saved', key, result };
      } catch (error) {
        const failure = error instanceof HostError ? error : new HostError('unconfirmed', 'Reopen history by the original key.');
        Object.assign(failure.info, { outcome: 'unconfirmed', key });
        throw failure;
      }
    }, true);
  await server.connect(transport);
  return server;
}
