import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { PassThrough } from 'node:stream';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { Client as LegacyClient } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport as LegacyTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { comparison } from '../../../../scripts/fixtures/agentic-review-model.mjs';
import { startLocal } from '../../../../scripts/web-planning-local-runtime.mjs';
import { projectBindings, projectInput, projectOk, projectSession } from '../../../../scripts/web-planning-project-checks.mjs';
import { serveHostReview } from './server.mjs';

const entry = fileURLToPath(new URL('../host-review-stdio.mjs',import.meta.url));
const modern = '2026-07-28';
const canary = 'private-test-value-must-not-appear';

async function call(client,name,args,code) {
  const reply = await client.callTool({name,arguments:args});
  const data = reply.structuredContent;
  assert.deepEqual(JSON.parse(reply.content[0].text),data);
  assert.equal(Boolean(reply.isError),Boolean(code));
  if (code) assert.equal(data.code,code);
  assert(!JSON.stringify(reply).includes(canary));
  return data;
}

test('both stdio protocols return to the same private work and refuse a repointed setup', {timeout:60000}, async () => {
  const root = await mkdtemp(path.join(tmpdir(),'augnes-host-review-stdio-'));
  const clients = [];
  let worker;
  try {
    worker = await startLocal({root:path.join(root,'worker'),bindings:projectBindings()});
    const owner = await projectSession(worker,'A');
    const {project,saved} = await projectOk(owner,'/api/projects',projectInput('A'));
    const setup = {format:'augnes_web_file_task.v1',origin:worker.origin,workspace_id:project.workspace_id,
      project_id:project.project_id,work_id:saved.work_id};
    const setupFile = path.join(root,'selected.json');
    await writeFile(setupFile,JSON.stringify(setup),{mode:0o600});
    const auth = await fetch(worker.origin+'/_local/login',{method:'POST',headers:{origin:worker.origin},redirect:'manual'});
    assert.equal(auth.status,303);
    const env = {AUGNES_WEB_ORIGIN:worker.origin,AUGNES_WEB_FIXTURE_COOKIE:auth.headers.getSetCookie()[0].split(';')[0]};
    const bindings = [];
    const identity = {name:'reviewer-test',version:'1'};
    const legacy = new LegacyClient(identity);
    const current = new Client(identity,{versionNegotiation:{mode:{pin:modern}}});
    for (const [client,Transport] of [[legacy,LegacyTransport],[current,StdioClientTransport]]) {
      clients.push(client);
      await client.connect(new Transport({command:process.execPath,args:[entry,setupFile,'chatgpt'],env,stderr:'pipe'}));
      if (client === current) assert.equal(client.getNegotiatedProtocolVersion(),modern);
      else assert.equal(client.getServerVersion().name,'augnes-host-review');
      const {tools} = await client.listTools();
      assert.deepEqual(tools.map(tool=>tool.name),['prepare_palmer_review','return_palmer_review']);
      assert.deepEqual(tools.map(tool=>tool.annotations),[true,false].map(readOnlyHint =>
        ({readOnlyHint,destructiveHint:false,idempotentHint:true,openWorldHint:false})));
      const prepared = await call(client,'prepare_palmer_review',{});
      assert.equal(prepared.evidence.rows.length,8);
      assert.equal(prepared.evidence.claims.length,2);
      assert(!JSON.stringify(prepared).includes(saved.definition.goal));
      assert(!JSON.stringify(prepared).includes(setup.work_id));
      assert.equal(prepared.binding.fingerprint,saved.fingerprint);
      bindings.push(prepared.binding);
      await call(client,'prepare_palmer_review',{setup:canary},'invalid_arguments');
      await call(client,'return_palmer_review',{binding:prepared.binding,claims:comparison.claims,origin:canary},'invalid_arguments');
    }
    assert.deepEqual(bindings[0],bindings[1]);
    const answer = {binding:bindings[0],claims:comparison.claims};
    const receipt = await call(clients[0],'return_palmer_review',answer);
    assert.equal(receipt.outcome,'saved');
    assert.equal(receipt.revision,saved.revision+1);
    assert.equal(receipt.file.role,'source');
    assert.deepEqual(await call(clients[1],'return_palmer_review',answer),receipt);
    const scoped = await projectSession(worker,'A',project);
    const {revisions} = await projectOk(scoped,'/api/work/'+saved.work_id+'/history');
    assert.deepEqual(revisions.map(r=>r.fingerprint),[saved.fingerprint,receipt.fingerprint]);
    assert.equal(revisions[1].files[0].digest,receipt.file.digest);
    await writeFile(setupFile,JSON.stringify({...setup,work_id:randomUUID()}));
    await call(clients[0],'prepare_palmer_review',{},'setup_changed');
    await call(clients[1],'return_palmer_review',answer,'setup_changed');
  } finally {
    try { await Promise.all(clients.map(client=>client.close())); }
    finally { try { await worker?.close(); } finally { await rm(root,{recursive:true,force:true}); } }
  }
});

test('protocol claims precede tool access and errors omit untrusted data', {timeout:5000}, async () => {
  for (const era of ['legacy','modern']) {
    const input = new PassThrough(), output = new PassThrough();
    const lines = createInterface({input:output}), replies = lines[Symbol.asyncIterator]();
    let id = 0, opens = 0;
    const server = serveHostReview(() => { opens++; throw new Error(canary); },()=>undefined,new StdioServerTransport(input,output));
    async function rpc(method,params) {
      input.write(JSON.stringify({jsonrpc:'2.0',id:++id,method,params})+'\n');
      const reply = JSON.parse((await replies.next()).value);
      assert.equal(reply.id,id);
      assert(!JSON.stringify(reply).includes(canary));
      return reply;
    }
    try {
      const args = {name:'prepare_palmer_review',arguments:{}};
      if (era === 'legacy') {
        assert((await rpc('tools/call',args)).error);
        const init = await rpc('initialize',{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'fixture',version:'1'}});
        assert.equal(init.result.protocolVersion,'2025-11-25');
        assert.match((await rpc('tools/call',args)).error.message,/Initialize the MCP connection/);
        assert.equal(opens,0);
      } else {
        const meta = {'io.modelcontextprotocol/protocolVersion':modern,'io.modelcontextprotocol/clientCapabilities':{}};
        assert((await rpc('server/discover',{_meta:meta})).result.supportedVersions.includes(modern));
        assert.equal((await rpc('tools/list',{_meta:meta})).result.tools.length,2);
        assert.equal((await rpc('tools/call',args)).error.code,-32602);
        assert.equal((await rpc('tools/call',{...args,_meta:{...meta,'io.modelcontextprotocol/clientCapabilities':{extensions:42}}})).error.code,-32602);
        assert.equal(opens,0);
        assert.equal((await rpc('tools/call',{...args,_meta:meta})).result.structuredContent.code,'private_task_unavailable');
        assert.equal(opens,1);
      }
    } finally {
      await server.close();
      lines.close(); input.destroy(); output.destroy();
    }
  }
});
