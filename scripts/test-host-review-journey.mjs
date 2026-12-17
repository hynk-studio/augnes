import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { planningDraft } from '../apps/augnes_apps/scripts/planning-notes.mjs';
import { headBinding } from '../apps/web_planning/src/contract.ts';
import { readProjectReview } from '../apps/web_planning/src/evidence-review-contract.mjs';
import { runCanonicalChild } from './canonical-child-runner.mjs';
import { comparison, digest, expectedFits, sourceRows } from './fixtures/agentic-review-model.mjs';
import { click, readText, startBetaBrowser } from './web-planning-beta-browser-fixture.mjs';
import { startLocal } from './web-planning-local-runtime.mjs';
import { projectBindings, projectInput, projectOk, projectSession } from './web-planning-project-checks.mjs';

const sdk=createRequire(new URL('../apps/augnes_apps/package.json',import.meta.url));
const {Client}=sdk('@modelcontextprotocol/sdk/client/index.js');
const {StdioClientTransport}=sdk('@modelcontextprotocol/sdk/client/stdio.js');
const hostCli='apps/augnes_apps/scripts/host-review.mjs';
const mcpServer='apps/augnes_apps/scripts/host-review-stdio.mjs';
const fileCli='apps/augnes_apps/scripts/file-exchange.mjs';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');

// Only the documented Web project session is supplied to independently started clients.
async function cli(env,args,refusal) {
  let stdout='',stderr='';
  const result=await runCanonicalChild({suite:'host-review',label:'selected work CLI',command:process.execPath,
    args,env,cwd:process.cwd(),timeoutMs:15000,log:()=>{},
    stdout:{write:data=>{stdout+=data;}},stderr:{write:data=>{stderr+=data;}}});
  assert(result.streams_closed && result.cleanup_completed && !result.timed_out && !result.remaining_owned_processes);
  if(refusal) {
    assert.notEqual(result.exit_code,0);
    assert.match(stderr+stdout,refusal);
    return;
  }
  assert.equal(result.exit_code,0,stderr);
  return JSON.parse(stdout);
}

async function mcpSession(env,setup,host,run) {
  const transport=new StdioClientTransport({command:process.execPath,args:[mcpServer,setup,host],
    cwd:process.cwd(),env,stderr:'pipe'});
  const client=new Client({name:'simulated-host-review-client',version:'1.0.0'},{capabilities:{}});
  try {
    await client.connect(transport);
    return await run(client);
  } finally { await client.close(); }
}

async function tool(client,name,args,refusal) {
  const result=await client.callTool({name,arguments:args});
  if(refusal) {
    assert.equal(result.isError,true);
    assert.match(JSON.stringify(result),refusal);
    return;
  }
  assert(!result.isError,JSON.stringify(result.content));
  assert.deepEqual(JSON.parse(result.content[0].text),result.structuredContent);
  return result.structuredContent;
}

async function makeWork(client,root,origin,project,name) {
  const draft=await projectOk(client,'/api/drafts',{});
  const privateText='Private editorial note for '+name;
  const bytes=Buffer.from(privateText+'\n');
  const {saved}=await projectOk(client,'/api/work/'+draft.work_id+'/save',{
    ticket:draft.ticket,definition:{goal:name,success_criteria:['Review the exact public comparison'],non_goals:['Adopt wording automatically']},
    notes:[{source:'Desk note',text:privateText,observed_at:'2026-01-02T00:00:00.000Z',provenance:'user_declaration',label:'Open question'}],
    files:[{name:'desk-note.txt',role:'other',data:bytes.toString('base64')}],
  });
  const setup=path.join(root,name+'.json');
  await writeFile(setup,JSON.stringify({format:'augnes_web_file_task.v1',origin,workspace_id:project.workspace_id,
    project_id:project.project_id,work_id:saved.work_id}),{flag:'wx',mode:0o600});
  return {saved,setup,privateText,bytes,api:'/api/work/'+saved.work_id};
}

function checkPrepared(prepared,work,sessionCookie) {
  assert.deepEqual(Object.keys(prepared).sort(),['binding','evidence','instructions']);
  assert.equal(typeof prepared.instructions,'string');
  assert.deepEqual(Object.keys(prepared.binding).sort(),['challenge','fingerprint','revision']);
  assert.equal(prepared.binding.revision,work.saved.revision);
  assert.equal(prepared.binding.fingerprint,work.saved.fingerprint);
  assert.equal(typeof prepared.binding.challenge,'string');
  const evidence=prepared.evidence;
  assert.equal(evidence.study,'/research/palmer-penguins');
  assert.equal(evidence.source.sha256,digest);
  assert(evidence.source.revision && evidence.method_revision && evidence.next_question && evidence.recheck_when);
  assert.deepEqual(evidence.rows.map(row=>row.id),sourceRows);
  assert.deepEqual(evidence.rows.map(row=>[row.n,row.slope]),expectedFits);
  assert(evidence.rows.every(row=>row.unit==='g/mm'));
  assert.deepEqual(evidence.claims.map(claim=>claim.id),comparison.claims.map(claim=>claim.id));
  for(const claim of evidence.claims)assert.deepEqual(Object.keys(claim).sort(),['id','text']);
  for(const value of [work.privateText,work.saved.definition.goal,work.saved.work_id,work.saved.project_id,sessionCookie]) {
    assert(!JSON.stringify(prepared).includes(value),'host received private task material');
  }
}

async function writeResult(root,name,prepared,claims=comparison.claims) {
  const file=path.join(root,name+'.json');
  await writeFile(file,JSON.stringify({binding:prepared.binding,claims}),{flag:'wx',mode:0o600});
  return file;
}

async function readSavedSource(env,client,root,work,host,receipt) {
  const history=(await projectOk(client,work.api+'/history')).revisions;
  assert.equal(history.length,2);
  const current=history[1];
  assert.equal(receipt.outcome,'saved');
  assert.equal(receipt.revision,2);
  assert.equal(receipt.fingerprint,current.fingerprint);
  assert.deepEqual(receipt.file,current.files.find(file=>file.name===receipt.file.name));
  assert.equal(receipt.file.role,'source');
  assert.match(receipt.file.name,/^research-review-[a-f0-9]{64}\.txt$/);
  assert.deepEqual(current.definition,work.saved.definition);
  assert.deepEqual(current.sources,work.saved.sources);
  assert.deepEqual(current.files.filter(file=>file.name!==receipt.file.name),work.saved.files);
  const saved=await cli(env,[fileCli,work.setup,'list-saved','2']);
  assert.deepEqual(saved.files,current.files);
  const desk=path.join(root,host+'-desk.txt');
  await cli(env,[fileCli,work.setup,'get-saved','2','desk-note.txt',desk]);
  assert.deepEqual(await readFile(desk),work.bytes);
  const filename=path.join(root,host+'-saved.txt');
  await cli(env,[fileCli,work.setup,'get-saved','2',receipt.file.name,filename]);
  const bytes=await readFile(filename);
  assert.equal(bytes.length,receipt.file.bytes);
  assert.equal('sha256:'+hash(bytes),receipt.file.digest);
  const attachment=await readProjectReview(receipt.file.name,bytes.toString('utf8'));
  assert.deepEqual(attachment.basis,{workspace_id:work.saved.workspace_id,project_id:work.saved.project_id,
    work_id:work.saved.work_id,...headBinding(work.saved)});
  const review=attachment.review;
  assert.equal(review.format,'augnes_evidence_review.v2');
  assert.equal(review.method,'host_review');
  assert.equal(review.reviewer,null);
  assert.deepEqual(review.inference,{kind:'host',host});
  assert.equal(review.source.sha256,digest);
  assert.deepEqual(review.evidence.map(row=>[row.n,row.slope]),expectedFits);
  assert.deepEqual(review.claims.map(row=>({id:row.id,assessment:row.disposition,evidence:row.evidence_ids})),comparison.claims);
  assert(!JSON.stringify(review).includes(work.privateText));
  return review;
}

test('two independent host transports prepare, attach and reopen the same public evidence', {timeout:120000}, async()=>{
  const root=await mkdtemp(path.join(tmpdir(),'augnes-host-journey-'));
  let server,browser;
  try {
    server=await startLocal({root:path.join(root,'app'),seedMapping:false,bindings:projectBindings()});
    const entry=await projectSession(server,'A');
    const {project,saved:unrelated}=await projectOk(entry,'/api/projects',projectInput('A'));
    const client=await projectSession(server,'A',project);
    const login=await fetch(server.origin+'/_local/login',{method:'POST',headers:{origin:server.origin},redirect:'manual'});
    assert.equal(login.status,303);
    const cookie=login.headers.getSetCookie()[0].split(';')[0];
    const env={PATH:process.env.PATH,AUGNES_WEB_ORIGIN:server.origin,AUGNES_WEB_FIXTURE_COOKIE:cookie};
    const direct=await makeWork(client,root,server.origin,project,'CLI editorial work');
    const protocol=await makeWork(client,root,server.origin,project,'MCP editorial work');
    // Check local setup without a login. A pin must survive a fresh process
    // and refuse even another valid task on this very same origin.
    const offline={PATH:process.env.PATH,AUGNES_WEB_ORIGIN:server.origin};
    const checked=await cli(offline,[mcpServer,protocol.setup,'chatgpt','--check']);
    assert.deepEqual(checked,{outcome:'prepared',host:'chatgpt',setup_sha256:'sha256:'+hash(await readFile(protocol.setup)),
      web_access_checked:false,mcp_started:false});
    const pinned={...env,AUGNES_HOST_REVIEW_SETUP_SHA256:checked.setup_sha256};
    await cli(pinned,[mcpServer,direct.setup,'chatgpt'],/setup_changed/);
    await cli(pinned,[hostCli,'prepare',direct.setup,'codex'],/setup_changed/);
    await cli({...offline,AUGNES_HOST_REVIEW_SETUP_SHA256:''},[mcpServer,direct.setup,'codex','--check'],/invalid_setup/);
    const otherAccount={...env,AUGNES_WEB_FIXTURE_COOKIE:'web_planning_local='+server.env.LOCAL_PARTICIPANT_SESSION};
    await cli(otherAccount,[hostCli,'prepare',direct.setup,'codex'],/private_task_unavailable/);
    const prepared=await cli(env,[hostCli,'prepare',direct.setup,'codex']);
    checkPrepared(prepared,direct,cookie);
    const stalePrepared=await cli(env,[hostCli,'prepare',direct.setup,'pi']);
    assert.notEqual(stalePrepared.binding.challenge,prepared.binding.challenge);
    const correct=await writeResult(root,'correct',prepared);
    const wrongClaims=structuredClone(comparison.claims);
    wrongClaims[1].assessment='retain';
    const invalid=await writeResult(root,'invalid',prepared,wrongClaims);
    await cli(env,[hostCli,'return',direct.setup,'codex',invalid],/invalid_claims/);
    await cli(env,[hostCli,'return',protocol.setup,'codex',correct],/invalid_binding/);
    await cli(env,[hostCli,'return',direct.setup,'pi',correct],/invalid_binding/);
    assert.equal((await projectOk(client,direct.api+'/history')).revisions.length,1);
    assert.equal((await projectOk(client,protocol.api+'/history')).revisions.length,1);

    // Independent processes racing the same prior result must resolve the same one saved file.
    const saveArgs=[hostCli,'return',direct.setup,'codex',correct];
    const [receipt,replayed]=await Promise.all([cli(env,saveArgs),cli(env,saveArgs)]);
    assert.deepEqual(replayed,receipt);
    const stale=await writeResult(root,'stale',stalePrepared);
    await cli(env,[hostCli,'return',direct.setup,'pi',stale],/refresh_required/);

    const mcpPrepared=await mcpSession(env,protocol.setup,'chatgpt',async peer=>{
      const {tools}=await peer.listTools();
      assert.deepEqual(tools.map(item=>item.name).sort(),['prepare_palmer_review','return_palmer_review']);
      const read=await tool(peer,'prepare_palmer_review',{});
      checkPrepared(read,protocol,cookie);
      assert.deepEqual(read.evidence,prepared.evidence);
      await tool(peer,'return_palmer_review',{binding:prepared.binding,claims:comparison.claims},/invalid_binding/);
      await tool(peer,'return_palmer_review',{binding:read.binding,claims:wrongClaims},/invalid_claims/);
      return read;
    });
    const mcpResult={binding:mcpPrepared.binding,claims:comparison.claims};
    const mcpReceipt=await mcpSession(pinned,protocol.setup,'chatgpt',peer=>tool(peer,'return_palmer_review',mcpResult));
    const mcpReplay=await mcpSession(pinned,protocol.setup,'chatgpt',peer=>tool(peer,'return_palmer_review',mcpResult));
    assert.deepEqual(mcpReplay,mcpReceipt);
    const sameHostFile=await writeResult(root,'same-host-mcp-result',mcpPrepared);
    assert.deepEqual(await cli(pinned,[hostCli,'return',protocol.setup,'chatgpt',sameHostFile]),mcpReceipt);
    assert.notEqual(mcpReceipt.file.digest,receipt.file.digest);
    const codexReview=await readSavedSource(env,client,root,direct,'codex',receipt);
    const chatReview=await readSavedSource(env,client,root,protocol,'chatgpt',mcpReceipt);
    assert.deepEqual({...codexReview,inference:chatReview.inference},chatReview);

    browser=await startBetaBrowser(root,server.origin,null);
    const page=await browser.publicPage();
    const loginName=cookie.indexOf('=');
    await page.send('Network.setCookie',{url:server.origin,name:cookie.slice(0,loginName),value:cookie.slice(loginName+1),httpOnly:true});
    await page.send('Page.navigate',{url:server.origin+'/?project='+project.project_id+'#work='+protocol.saved.work_id});
    await click(page,'#file-selection [data-read-research-review]','Read saved research review');
    await click(page,'#file-selection details summary','Inspect cited evidence and identities');
    const visible=await readText(page,'#file-selection');
    assert.match(visible,/ChatGPT/i);
    for(const claim of chatReview.claims)assert(visible.includes(claim.after));
    for(const value of [digest,chatReview.next_question,chatReview.recheck_when])assert(visible.includes(value));
    assert.equal(await page.eval('saved.revision'),2);

    const second=(await projectOk(client,direct.api)).saved;
    const draft=planningDraft(second);
    draft.definition.success_criteria.push('Preserve this later independent edit');
    const ticket=await projectOk(client,direct.api+'/ticket',{expected:headBinding(second),...draft});
    const third=(await projectOk(client,direct.api+'/save',{ticket:ticket.ticket,...draft})).saved;
    assert.equal(third.revision,3);
    assert.deepEqual(await cli(env,saveArgs),receipt);
    assert.deepEqual((await projectOk(client,direct.api)).saved,third);
    assert.deepEqual((await projectOk(client,'/api/work/'+unrelated.work_id+'/history')).revisions,[unrelated]);
    assert.equal(server.externalRequests(),0);
    console.log(JSON.stringify({browser:browser.version,transports:['CLI with codex host label','stdio MCP with chatgpt host label'],
      fits:expectedFits.length,claims:comparison.claims.length,sourceAttachments:2,scriptedJudgments:true,hostedInference:false}));
  } finally {
    try { await browser?.close(); } finally {
      try { await server?.close(); } finally { await rm(root,{recursive:true,force:true}); }
    }
  }
});
