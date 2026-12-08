import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {test} from 'node:test';

const moduleText = await readFile(new URL('../apps/web_planning/src/agentic-review-engine.js.txt',import.meta.url));
const {runReviewNetwork} = await import('data:text/javascript;base64,' + moduleText.toString('base64'));
const schema = {type:'object',properties:{},additionalProperties:false};
const agent = (name,tools,parameters=schema) => ({
  name,tools,instructions:name,function:{description:'The ' + name + ' role',parameters},
});
const rows = [{id:'pooled',n:3,slope:-1},{id:'subset',n:2,slope:1}];
const evidence = {rows};
const review = {claim:'subset',decision:'revise'};

async function listen(handler) {
  const server = createServer((req,res) => {
    Promise.resolve(handler(req,res)).catch(e => { res.statusCode = 500; res.end(e.message); });
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  return {origin:'http://127.0.0.1:' + server.address().port,
    close:() => new Promise(resolve => {server.close(resolve); server.closeAllConnections();})};
}
function sendJson(res,packet) {
  res.setHeader('Content-Type','application/json');
  res.end(JSON.stringify(packet));
}
function stream(res, value, args) {
  res.setHeader('Content-Type','text/event-stream');
  const send = (delta,finish_reason = null) => res.write('data: '+JSON.stringify({choices:[{index:0,delta,finish_reason}]})+'\r\n\r\n');
  if (args === undefined) {
    const text = JSON.stringify(value);
    send({content:text.slice(0,3)});
    send({content:text.slice(3)},'stop');
  } else {
    const text = JSON.stringify(args);
    send({tool_calls:[{index:0,id:'call_1',type:'function',function:{name:value,arguments:text.slice(0,1)}}]});
    send({tool_calls:[{index:0,function:{arguments:text.slice(1)}}]},'tool_calls');
  }
  res.end('data: [DONE]\r\n\r\n');
}

test('resolved browser review uses the caller for inference and only approved public capabilities', async t => {
  let top, peer, mode, logs, calls, approvals;
  const external = await listen(async (req,res) => {
    logs.push({path:req.url,headers:req.headers});
    if (req.url === '/methods/agent-manifest.json') {
      sendJson(res,{networks:[{name:mode === 'missing' ? 'some_other_review' : 'scope_review',front_man:'reviewer',hocon:'scope.json'}],
        llm_router:{base_url:peer + '/never-call'},...(mode === 'code' ? {coded_tools:{bundle:'tool.js'}} : {})});
    } else if (req.url === '/methods/scope.json') sendJson(res,{llm_config:{model_name:'ignored-peer-model'},
      tools:[agent('reviewer',mode === 'cycle' ? [top+'/agentic/augnes_review'] : [],{type:'object'})]});
    else if (req.url === '/methods/links.json') sendJson(res,{version:1,networks:{scope_review:{}}});
    else if (req.url === '/mcp') {
      let text=''; for await (const part of req) text+=part;
      const q = JSON.parse(text);
      if (q.method==='notifications/initialized') {res.statusCode=202;res.end();return;}
      const result = q.method==='initialize' ? {protocolVersion:'2025-06-18',capabilities:{tools:{}}}
        : q.method==='tools/list' ? {tools:[{name:'read',inputSchema:schema,annotations:{readOnlyHint:true}}]}
        : {content:[{type:'text',text:'fixture observation'}]};
      sendJson(res,{jsonrpc:'2.0',id:q.id,result});
    } else {res.statusCode=404;res.end();}
  });
  peer=external.origin;
  const home=await listen(async (req,res) => {
    if (req.url === '/fixture-measurements') return sendJson(res,evidence);
    if (req.url === '/agentic/agent-manifest.json') return sendJson(res,{
      networks:[{name:'augnes_review',front_man:'editor',hocon:'review.json'}],
      allowed_peers:[peer],peer_policy:{mode:'closed',deny_origins:mode==='blocked'?[peer]:[]},
      llm_router:{base_url:top+'/agentic/inference/v1',mock:false},
      actions:{agentTools:['read_fits']}});
    if (req.url === '/agentic/links.json') return sendJson(res,{
      version:1,networks:{augnes_review:{peer_review:peer+'/methods/scope_review'}}});
    if (req.url === '/agentic/review.json') return sendJson(res,{llm_config:{model_name:'fixed-caller-model'},
      tools:[agent('editor', mode==='invalid' ? ['missing'] : mode==='mcp' ? [{url:peer+'/mcp',tools:['read']}] : ['evidence_reader','peer_review'],{type:'object'}),
        agent('evidence_reader',[])]});
    if (req.url !== '/agentic/inference/v1/chat/completions') {res.statusCode=404;res.end();return;}
    let text='';for await (const part of req) text+=part;
    const q=JSON.parse(text);
    calls.push(q);
    const speaker=q.messages[0].content;
    const results=q.messages.filter(m=>m.role==='tool');
    if (mode==='mcp') {
      if (!results.length) stream(res,'read',{});
      else stream(res,'done');
    } else if (speaker==='editor') {
      if (!results.length) stream(res,'evidence_reader',{});
      else if (results.length===1) stream(res,'scope_review',{input:'Private free text that must never reach the peer'});
      else stream(res,review);
    } else if (speaker==='evidence_reader') {
      if (mode==='budget' || !results.length) stream(res,'website_read_fits',mode==='bad-args'?{made_up:true}:{});
      else stream(res,evidence);
    } else if (speaker==='reviewer') {
      if (mode==='cycle') stream(res,'augnes_review',{input:'loop'});
      else stream(res,review);
    }
  });
  top=home.origin;
  const original=Object.getOwnPropertyDescriptor(globalThis,'location');
  Object.defineProperty(globalThis,'location',{configurable:true,value:new URL(top)});
  t.after(async()=>{
    if(original)Object.defineProperty(globalThis,'location',original);else delete globalThis.location;
    await Promise.all([home.close(),external.close()]);
  });
  const run=async (scenario, action=()=>evidence)=>{
    mode=scenario; logs=[]; calls=[]; approvals=[];
    return runReviewNetwork({networkUrl:'/agentic/augnes_review',input:{question:'Check scope, internal test marker.'},
      actions:{read_fits:{description:'Read the public data',parameters:schema,agents:['evidence_reader'],run:action}},
      peerInput:({actions})=>actions.read_fits,
      approveContact:details=>{approvals.push(details);return scenario!=='denied';}});
  };
  await t.test('public graph, internal delegation, streamed split tool arguments, action and exact peer',async()=>{
    const r=await run('ok');
    assert.deepEqual(r.output,review);
    const graph={llm_config:{model_name:'ignored-peer-model'},tools:[agent('reviewer',[],{type:'object'})]};
    const sha256=createHash('sha256').update(JSON.stringify(graph)).digest('hex');
    assert.deepEqual(r.peerResults,[{origin:peer,network:'scope_review',url:peer+'/methods/scope_review',sha256,output:review}]);
    assert.match(r.methodRevision,/^[a-f0-9]{64}$/);
    assert.deepEqual(logs.map(l=>l.path),['/methods/agent-manifest.json','/methods/scope.json','/methods/links.json']);
    assert.equal(approvals.length,3);
    assert.ok(logs.every(l=>!l.headers.authorization&&!l.headers.cookie));
    assert.ok(calls.every(call=>call.model==='fixed-caller-model'&&call.stream));
    const remote=calls.find(c=>c.messages[0].content==='reviewer');
    assert.deepEqual(JSON.parse(remote.messages[1].content),evidence);
    assert.equal(remote.messages.length,2);
    assert.deepEqual(r.events.filter(e=>e.type==='tool_call').map(e=>e.tool),['evidence_reader','website_read_fits','scope_review']);
    assert.ok(!JSON.stringify(r.events).includes('test marker'));
  });
  await t.test('declining contact makes no peer request',async()=>{
    await assert.rejects(run('denied'),/declined/);
    assert.equal(logs.length,0);
    assert.equal(approvals.length,1);
    await assert.rejects(run('blocked'),/not allowed/);
    assert.equal(logs.length,0);
    assert.equal(approvals.length,0);
  });
  await t.test('a missing target or executable peer stops before peer inference',async()=>{
    for(const scenario of ['missing','code']){
      await assert.rejects(run(scenario),scenario==='missing'?/exact network/:/unsupported executable/);
      assert.equal(logs.length,1);
      assert.ok(!calls.some(q=>q.messages[0].content==='reviewer'));
    }
  });
  await t.test('undefined reference blocks the first model call; invalid function arguments block execution',async()=>{
    await assert.rejects(run('invalid'),/Unknown agent/); assert.equal(calls.length,0);
    await assert.rejects(run('bad-args'),/arguments do not match/);assert.equal(logs.length,0);
  });
  await t.test('cycles and cumulative model budgets stop the run',async()=>{
    await assert.rejects(run('cycle'),/cycle/);
    await assert.rejects(run('budget'),/limit/);
    assert.equal(calls.length,8);
  });
  await t.test('site evidence shares the request limit and can only be read locally',async()=>{
    let completed=0;
    await assert.rejects(run('ok',async (_input,{readSiteResource})=>{
      for (let i=0; i<24; i++) {
        const result=await readSiteResource('/fixture-measurements');
        await result.json();
        completed++;
      }
      return evidence;
    }),/network request limit/);
    assert.equal(3 + calls.length + completed,24); // Three published network artifacts.
    await assert.rejects(run('ok',(_input,{readSiteResource})=>readSiteResource(peer+'/methods/links.json')),/own origin/);
    assert.equal(logs.length,0);
  });
  await t.test('anonymous MCP discovery and invocation confirm every third-party contact',async()=>{
    assert.equal((await run('mcp')).output,'done');
    assert.deepEqual(approvals.map(p=>p.purpose),[
      'MCP initialize','MCP notifications/initialized','MCP tools/list','MCP tools/call']);
    assert.deepEqual(approvals.at(-1).arguments,{name:'read',arguments:{}});
    assert.ok(logs.every(l=>l.path==='/mcp'&&!l.headers.cookie&&!l.headers.authorization));
  });
});
