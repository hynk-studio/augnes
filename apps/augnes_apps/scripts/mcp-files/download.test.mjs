import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import test from 'node:test';
import { downloadReturnFile } from './download.mjs';

const extension = 'io.modelcontextprotocol/files';
const filename = 'review.csv';
const bytes = Buffer.from('id,total\n1,3\n');
const digest = { algorithm: 'sha-256', value: createHash('sha256').update(bytes).digest('base64url') };
const target = { name: filename, mimeType: 'text/csv', size: bytes.length, digest, path: '/file', credentials: 'omit' };
const cache = { resultType: 'complete', ttlMs: 0, cacheScope: 'private' };
const discover = ['server/discover'];
const list = [...discover, 'tools/list'];
const call = [...list, 'tools/call'];
const get = [...call, 'GET /mcp/file'];

// This peer controls one response at a time so the wire trace identifies the exact refusal boundary.
async function startPeer(profile, trace, declarations) {
  const server = createServer(async (req, res) => {
    if (req.method === 'GET') {
      trace.push('GET ' + req.url);
      res.writeHead(profile.status ?? 200, { 'content-type': 'text/csv', ...profile.headers });
      res.end(bytes);
      return;
    }
    let body = '';
    for await (const chunk of req) body += chunk;
    const { id, method, params } = JSON.parse(body);
    trace.push(method);
    declarations.push([req.headers['mcp-protocol-version'], params?._meta?.['io.modelcontextprotocol/protocolVersion'],
      params?._meta?.['io.modelcontextprotocol/clientCapabilities']?.extensions]);
    let result;
    if (method === 'server/discover') {
      result = { ...cache, supportedVersions: ['2026-07-28'], capabilities: { tools: {}, extensions: profile.extensions ?? { [extension]: {} } },
        _meta: { 'io.modelcontextprotocol/serverInfo': { name: 'download-test-peer', version: '1' } } };
    } else if (method === 'tools/list') {
      result = { ...cache, tools: [{ name: 'export', inputSchema: { type: 'object', properties: profile.properties ?? {} } }] };
    } else if (method === 'tools/call') {
      if (profile.pending && trace.filter(item => item === method).length === 1) {
        result = { resultType: 'input_required', requestState: 'pending-export' };
      } else {
        result = { resultType: 'complete', content: [{ type: 'text', text: 'Export ready' }],
          _meta: { [extension]: { downloads: [{ ...target, ...profile.target }] } } };
      }
    } else {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ jsonrpc: '2.0', id, result }));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return server;
}

const cases = [
  ['missing capability', { extensions: {} }, /does not advertise/, discover],
  ['unknown draft revision', { extensions: { [extension]: { revision: 'future' } } }, /does not advertise/, discover],
  ['tool with a file input', { properties: { document: { type: 'object', 'x-mcp-file': {} } } }, /without file inputs/, list],
  ['pending export', { pending: true }, /[Ee]xport.*unconfirmed/, call],
  ['unsupported transfer credentials', { target: { credentials: 'include' } }, /omitted credentials/, call],
  ['absolute target outside this profile', { target: { url: 'https://example.invalid/file', path: null } }, /relative download path/, call],
  ['expired target', { target: { expiresAt: '2000-01-01T00:00:00Z' } }, /expired/, call],
  ['invalid calendar date', { target: { expiresAt: '2099-02-31T00:00:00Z' } }, /invalid or expired/, call],
  ['redirected transfer', { status: 302, headers: { location: '/other' } }, /transfer failed/, get],
  ['transfer denied', { status: 403 }, /refused or unavailable/, get],
  ['more bytes than declared', { target: { size: bytes.length - 1 } }, /exceeds the declared size/, get],
  ['fewer bytes than declared', { target: { size: bytes.length + 1 } }, /size or SHA-256 verification/, get],
  ['different digest', { target: { digest: { ...digest, value: createHash('sha256').update('other').digest('base64url') } } }, /SHA-256 verification/, get],
];

for (const [label, profile, expectedError, expectedTrace] of cases) {
  test(label, { timeout: 5000 }, async t => {
    const trace = [], declarations = [];
    const server = await startPeer(profile, trace, declarations);
    t.after(async () => {
      const closed = once(server, 'close');
      server.close();
      server.closeAllConnections();
      await closed;
    });
    const selection = { endpoint: 'http://127.0.0.1:' + server.address().port + '/mcp', tool: 'export', arguments: {}, filename };
    await assert.rejects(downloadReturnFile(selection, [{ name: filename, media_type: 'text/csv' }]), expectedError);
    assert.deepEqual(trace, expectedTrace);
    for (const declaration of declarations) assert.deepEqual(declaration, [
      '2026-07-28', '2026-07-28', { [extension]: { download: {} } },
    ]);
  });
}
