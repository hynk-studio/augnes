// Driver for the installed OpenClaw package. Let the host materialize and
// execute the same agent tools that are presented to a model.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const dir = process.argv[2];
const pkg = JSON.parse(await readFile(path.join(dir, 'package.json'), 'utf8'));
assert.equal(pkg.name, 'openclaw');
assert(['2026.12.8', '2026.12.13'].includes(pkg.version), 'Use a tested OpenClaw release.');
const {createBundleMcpToolRuntime} = await import(pathToFileURL(path.join(dir, 'dist/agents/agent-bundle-mcp-materialize.js')));
const {url, bearer, name, args, tools} = JSON.parse(await readFile('input.json', 'utf8'));
const server = {url, transport: 'streamable-http', headers: {Authorization: 'Bearer ' + bearer}};
const runtime = await createBundleMcpToolRuntime({
  workspaceDir: process.cwd(), cfg: {plugins: {enabled: false}, mcp: {servers: {augnes: server}}},
});
try {
  const exposed = runtime.tools.filter(tool => tool.name.includes('augnes_'));
  assert.equal(exposed.length, tools.length);
  for (const expected of tools) assert.equal(exposed.filter(tool => tool.name.endsWith(expected)).length, 1);
  const selected = exposed.find(tool => tool.name.endsWith(name));
  assert(selected);
  let output;
  try { output = await selected.execute(randomUUID(), args); }
  catch { output = {failed: true}; }
  await writeFile('output.json', JSON.stringify(output), {mode: 0o600});
} finally { await runtime.dispose(); }
