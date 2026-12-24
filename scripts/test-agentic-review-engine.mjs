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
const namedRead = {name:'website_read_fits',toolbox:'website_read_fits'};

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

function providerStream(deltas) {
  const frame=(delta,finish_reason=null)=>'data: '+JSON.stringify({
    id:'chatcmpl-controlled-stream', object:'chat.completion.chunk', created:1796688000, model:'me/selected-model',
    choices:[{index:0,delta,logprobs:null,finish_reason}],
  })+'\r\n\r\n';
  return frame({role:'assistant',content:''})+deltas.map(content=>frame({content})).join('')+
    frame({},'stop')+'data: [DONE]\r\n\r\n';
}

test('resolved browser review uses the caller for inference and only approved public capabilities', async t => {
  let top, peer, mode, logs, calls, approvals, personalCalls, siteRequests;
  function answer(res,q) {
    if (typeof mode === 'function' && mode(res,q)) return;
    if(mode==='provider-stream'){
      res.setHeader('Content-Type','text/event-stream');
      res.end(providerStream(Array(700).fill('x')));
      return;
    }
    const speaker=q.messages[0].content;
    const results=q.messages.filter(m=>m.role==='tool');
    if (mode==='json-fronts' && q.stream===false) {
      const content = speaker==='editor' ? JSON.stringify(review) : review;
      return sendJson(res,{choices:[{finish_reason:'stop',message:{role:'assistant',content}}]});
    }
    if(mode==='same-turn-peer' && speaker==='editor' && !results.length){
      const calls=['evidence_reader','scope_review'].map((name,i)=>({id:'call_'+i,type:'function',
        function:{name,arguments:JSON.stringify(i ? {input:'Check the evidence'} : {})}}));
      return sendJson(res,{choices:[{finish_reason:'tool_calls',message:{role:'assistant',content:null,tool_calls:calls}}]});
    }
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
  }
  const external = await listen(async (req,res) => {
    logs.push({path:req.url,headers:req.headers});
    if (req.url === '/methods/agent-manifest.json') {
      sendJson(res,{networks:[{name:mode === 'missing' ? 'some_other_review' : 'scope_review',front_man:'reviewer',hocon:'scope.json'}],
        llm_router:{base_url:peer + '/never-call'},...(mode === 'code' ? {coded_tools:{bundle:'tool.js'}} : {})});
    } else if (req.url === '/methods/scope.json') sendJson(res,{llm_config:{model_name:'ignored-peer-model'},
      tools:[agent('reviewer',mode === 'cycle' ? [top+'/agentic/augnes_review'] : [],{type:'object'}),
        ...(mode==='peer-toolbox' ? [namedRead] : [])]});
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
    siteRequests.push({path:req.url,headers:req.headers});
    if (req.url === '/fixture-measurements') return sendJson(res,evidence);
    if (req.url === '/agentic/agent-manifest.json') return sendJson(res,{
      networks:[{name:'augnes_review',front_man:'editor',hocon:'review.json'}],
      allowed_peers:[peer],peer_policy:{mode:'closed',deny_origins:mode==='blocked'?[peer]:[]},
      ...(mode==='no-router' ? {} : {llm_router:{base_url:top+'/agentic/inference/v1',mock:false,publisher_funded:mode!=='unfunded',
        ...(mode==='json-fronts' ? {response_formats:['json_object']} : {})}}),
      actions:{agentTools:['read_fits']}});
    if (req.url === '/agentic/links.json') return sendJson(res,{
      version:1,networks:{augnes_review:{peer_review:(mode==='model-as-peer' ? provider.origin : peer)+'/methods/scope_review'}}});
    if (req.url === '/agentic/review.json') return sendJson(res,{
      ...(mode==='unfunded' || mode==='no-router' ? {} : {llm_config:{model_name:'fixed-caller-model'}}),
      tools:[agent('editor', mode==='invalid' ? ['missing'] : mode==='mcp' ? [{url:peer+'/mcp',tools:['read']}] : ['evidence_reader','peer_review'],{type:'object'}),
        agent('evidence_reader',mode==='named-read' ? [namedRead.name] : [],mode?.readerInput),
        ...(mode==='named-read' ? [namedRead] : mode==='duplicate-read' ? [namedRead,namedRead] : [])]});
    if (req.url !== '/agentic/inference/v1/chat/completions') {res.statusCode=404;res.end();return;}
    let text='';for await (const part of req) text+=part;
    const q=JSON.parse(text);
    calls.push(q);
    answer(res,q);
  });
  top=home.origin;
  // A third loopback server is the user-selected model. Only the injected
  // transport knows the credential and the route below the public origin.
  const token='fixture-model-only-credential';
  const provider=await listen(async (req,res)=>{
    if (req.url!=='/private-model-route') {res.statusCode=404;res.end();return;}
    let text='';for await (const part of req) text+=part;
    const q=JSON.parse(text);
    personalCalls.push({body:q,headers:req.headers});
    answer(res,q);
  });
  const connection=(kind,complete)=>Object.freeze({kind,origin:provider.origin,model:'me/selected-model',
    complete:complete??((body,{signal})=>fetch(provider.origin+'/private-model-route',{
      method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body),signal}))});
  const original=Object.getOwnPropertyDescriptor(globalThis,'location');
  Object.defineProperty(globalThis,'location',{configurable:true,value:new URL(top)});
  t.after(async()=>{
    if(original)Object.defineProperty(globalThis,'location',original);else delete globalThis.location;
    await Promise.all([home.close(),external.close(),provider.close()]);
  });
  const run=async (scenario, action=()=>evidence, options={})=>{
    mode=scenario; logs=[]; calls=[]; approvals=[]; personalCalls=[]; siteRequests=[];
    return runReviewNetwork({networkUrl:'/agentic/augnes_review',input:{question:'Check scope, internal test marker.'},
      actions:{read_fits:{description:'Read the public data',parameters:schema,agents:['evidence_reader'],run:action}},
      peerInput:({actions})=>actions.read_fits,
      approveContact:details=>{approvals.push(details);return scenario!=='denied';},...options});
  };
  await t.test('public graph, internal delegation, streamed split tool arguments, action and exact peer',async()=>{
    const r=await run('ok',undefined,{modelConnection:null});
    assert.deepEqual(r.output,review);
    const graph={llm_config:{model_name:'ignored-peer-model'},tools:[agent('reviewer',[],{type:'object'})]};
    const sha256=createHash('sha256').update(JSON.stringify(graph)).digest('hex');
    assert.deepEqual(r.peerResults,[{origin:peer,network:'scope_review',url:peer+'/methods/scope_review',sha256,output:review}]);
    assert.match(r.methodRevision,/^[a-f0-9]{64}$/);
    assert.deepEqual(logs.map(l=>l.path),['/methods/agent-manifest.json','/methods/scope.json','/methods/links.json']);
    assert.equal(approvals.length,3);
    assert.ok(logs.every(l=>!l.headers.authorization&&!l.headers.cookie));
    assert.ok(calls.every(call=>call.model==='fixed-caller-model'&&call.stream));
    assert.ok(calls[0].tools.some(tool=>tool.function.name==='scope_review')); // Legacy caller with no prerequisites.
    const remote=calls.find(c=>c.messages[0].content==='reviewer');
    assert.deepEqual(JSON.parse(remote.messages[1].content),evidence);
    assert.equal(remote.messages.length,2);
    assert.deepEqual(r.events.filter(e=>e.type==='tool_call').map(e=>e.tool),['evidence_reader','website_read_fits','scope_review']);
    assert.ok(!JSON.stringify(r.events).includes('test marker'));
  });
  await t.test('a caller can withhold peers until its actual read has finished, then offer them on a new model turn',async()=>{
    let reads=0;
    const read=()=>{reads++;return evidence;};
    const options={peerRequiresActions:['read_fits']};
    const result=await run('ok',read,options);
    const editor=calls.filter(call=>call.messages[0].content==='editor');
    const names=call=>call.tools.map(tool=>tool.function.name);
    assert.deepEqual(names(editor[0]),['evidence_reader']);
    assert.deepEqual(names(editor[1]),['evidence_reader','scope_review']);
    assert.equal(reads,1);
    assert.deepEqual(result.peerResults[0].output,review);
    assert.deepEqual(approvals.map(approval=>approval.origin),[peer,peer,peer]);
    reads=0;
    await assert.rejects(run('same-turn-peer',read,options),/undeclared tool/);
    assert.equal(reads,1);
    assert.deepEqual(names(calls[0]),['evidence_reader']);
    assert.equal(logs.length,0);
    assert.equal(approvals.length,0);
    await assert.rejects(run('ok',read,{peerRequiresActions:['unknown_read']}),/required site action/);
    assert.equal(calls.length,0);
  });
  await t.test('a named site read narrows the host registration and cannot be supplied by a peer', async () => {
    let reads=0;
    const read=()=>{reads++;return evidence;};
    const actions={read_fits:{parameters:schema,run:read}};
    await run('named-read',read,{actions});
    assert.equal(reads,1);
    const offers=calls.filter(call=>call.tools?.some(tool=>tool.function.name===namedRead.name));
    assert(offers.length && offers.every(call=>call.messages[0].content==='evidence_reader'));
    await assert.rejects(run('named-read',read,{actions:{}}),/Unsupported site toolbox/);
    await assert.rejects(run('named-read',read,{actions:{read_fits:{agents:['editor'],run:read}}}),/cannot use the named action/);
    await assert.rejects(run('duplicate-read',read),/Unsupported site toolbox/);
    assert.equal(reads,1);
    await assert.rejects(run('peer-toolbox',read),/Unsupported site toolbox/);
  });
  await t.test('completed no-argument calls may omit the argument bytes and replay as valid JSON', async () => {
    function wireReply(name, fields, done = true) {
      return (res, request) => {
        if (request.messages.length !== 2 || !request.tools?.some(tool => tool.function.name === name)) return false;
        const call = {index:0,id:'wire_call',type:'function',function:{name,...fields}};
        const packet = {choices:[{delta:{tool_calls:[call]},finish_reason:'tool_calls'}]};
        res.setHeader('Content-Type','text/event-stream');
        res.end('data: ' + JSON.stringify(packet) + '\n\n' + (done ? 'data: [DONE]\n\n' : ''));
        return true;
      };
    }
    let reads = 0;
    const read = args => { assert.deepEqual(args,{}); reads++; return evidence; };
    for (const [name,fields] of [['evidence_reader',{}],['website_read_fits',{arguments:''}]]) {
      const result = await run(wireReply(name,fields),read,{peerRequiresActions:['read_fits']});
      assert.deepEqual(result.output,review);
      const replayed = calls.flatMap(request => request.messages.flatMap(message => message.tool_calls ?? []))
        .find(call => call.id === 'wire_call');
      assert.equal(replayed.function.arguments,'{}');
    }
    assert.equal(reads,2);
    const delegate=wireReply('evidence_reader',{});
    delegate.readerInput={...schema,properties:{request:{type:'string',maxLength:512}}};
    assert.deepEqual((await run(delegate)).output,review);
    delegate.readerInput={...delegate.readerInput,required:['request']};
    await assert.rejects(run(delegate),/invalid JSON/);
    for (const value of [' ', '{', 'null', '[]', '{"extra":1}', null, false, 0]) {
      await assert.rejects(run(wireReply('website_read_fits',{arguments:value}),read), /arguments|fragment/);
    }
    await assert.rejects(run(wireReply('website_read_fits',{},false),read), /without a complete response/);
    for (const parameters of [
      {type:'object',properties:{}},
      {type:'object',properties:{input:{type:'string'}},additionalProperties:false},
      {type:'object',properties:{input:{type:'string'}},required:['input'],additionalProperties:false},
    ]) {
      const actions = {read_fits:{agents:['evidence_reader'],parameters,run:read}};
      await assert.rejects(run(wireReply('website_read_fits',{}),read,{actions}), /invalid JSON/);
    }
    assert.equal(reads,2);
  });
  await t.test('a study can offer each completed measurement and peer only once per invocation', async () => {
    const options = {peerRequiresActions:['read_fits'],singleUseTools:['evidence_reader','website_read_fits','scope_review']};
    let reads = 0;
    const read = () => { reads++; return evidence; };
    const result = await run('ok',read,options);
    assert.deepEqual(result.output,review);
    const offers = role => calls.filter(call => call.messages[0].content === role)
      .map(call => (call.tools ?? []).map(tool => tool.function.name));
    assert.deepEqual(offers('editor'),[['evidence_reader'],['scope_review'],[]]);
    assert.deepEqual(offers('evidence_reader'),[['website_read_fits'],[]]);
    assert.equal(reads,1);
    const repeat = (res,request) => {
      if (request.messages[0].content !== 'evidence_reader') return false;
      const tool_calls = ['first','second'].map(id => ({id,type:'function',function:{name:'website_read_fits',arguments:'{}'}}));
      sendJson(res,{choices:[{finish_reason:'tool_calls',message:{content:null,tool_calls}}]});
      return true;
    };
    await assert.rejects(run(repeat,read,options), /undeclared tool/);
    assert.equal(reads,2);
    assert.equal(approvals.length,0);
  });
  await t.test('a terminal study read returns its measured rows to the caller exactly once', async () => {
    let reads = 0;
    const read = () => { reads++; return evidence; };
    const options = {peerRequiresActions:['read_fits'], singleUseTools:['evidence_reader','scope_review'],
      actions:{read_fits:{parameters:schema,agents:['evidence_reader'],returnDirect:true,run:read}}};
    const result = await run('ok',read,options);
    assert.deepEqual(result.output,review);
    assert.equal(calls.filter(call => call.messages[0].content === 'evidence_reader').length,1);
    const followUp = calls.filter(call => call.messages[0].content === 'editor')[1];
    assert.deepEqual(JSON.parse(followUp.messages.at(-1).content),evidence);
    const duplicate = (res,request) => {
      if (request.messages[0].content !== 'evidence_reader') return false;
      const tool_calls = ['one','two'].map(id => ({id,type:'function',function:{name:'website_read_fits',arguments:'{}'}}));
      sendJson(res,{choices:[{finish_reason:'tool_calls',message:{content:null,tool_calls}}]});
      return true;
    };
    await assert.rejects(run(duplicate,read,options), /only tool call/);
    assert.equal(reads,1);
  });
  await t.test('only tool-free front results negotiate the advertised funded JSON mode',async()=>{
    let selections=0;
    const options={jsonFrontResults:true,peerRequiresActions:['read_fits'],singleUseTools:['evidence_reader','website_read_fits','scope_review'],
      finalInput:({actions,peers})=>{selections++;return {measured:actions.read_fits,reviewed:peers[0].output};}};
    const result=await run('json-fronts',undefined,options);
    assert.deepEqual(result.output,review);
    assert.deepEqual(result.peerResults[0].output,review);
    assert.deepEqual(calls.filter(body=>!body.stream).map(body=>body.messages[0].content),['reviewer','editor']);
    for(const body of calls.filter(body=>!body.stream)){
      assert.deepEqual(body.response_format,{type:'json_object'});
      assert.equal(body.tools,undefined);
    }
    const final=calls.at(-1).messages;
    assert.equal(final.length,2);
    assert.deepEqual(JSON.parse(final[1].content),{measured:evidence,reviewed:review});
    await run('ok',undefined,options);
    assert.ok(calls.every(body=>body.stream && !body.response_format));
    await run('json-fronts',undefined,{...options,modelConnection:connection('direct')});
    assert.ok(personalCalls.every(({body})=>body.stream && !body.response_format));
    assert.equal(selections,1);
  });
  await t.test('personal inference is the sole payer for the editor, internal reader and independently hosted peer',async()=>{
    for(const [kind,scenario] of [['direct','unfunded'],['otari','ok'],['direct','no-router']]){
      const result=await run(scenario,undefined,{modelConnection:connection(kind)});
      assert.deepEqual(result.output,review);
      assert.deepEqual(result.peerResults[0].output,review);
      assert.equal(calls.length,0);
      assert.equal(personalCalls.length,6);
      for(const {body,headers} of personalCalls){
        assert.equal(headers.authorization,'Bearer '+token);
        assert.equal(body.model,'me/selected-model');
        assert.equal(body.stream,true);
        assert.equal(body.max_tokens,1024);
        assert.ok(!JSON.stringify(body).includes(token));
        assert.ok(!Object.hasOwn(body,'modelConnection'));
      }
      const remote=personalCalls.find(({body})=>body.messages[0].content==='reviewer').body;
      assert.deepEqual(remote.messages,[{role:'system',content:'reviewer'},{role:'user',content:JSON.stringify(evidence)}]);
      assert.ok(!remote.tools);
      assert.deepEqual(logs.map(request=>request.path),['/methods/agent-manifest.json','/methods/scope.json','/methods/links.json']);
      assert.ok([...siteRequests,...logs].every(({headers})=>!headers.authorization&&!headers.cookie));
      assert.deepEqual(approvals.map(({origin})=>origin),[peer,peer,peer]);
      const modelEvents=result.events.filter(event=>event.purpose==='Model inference');
      assert.equal(modelEvents.length,6);
      assert.ok(modelEvents.every(event=>event.origin===provider.origin));
      assert.ok(!JSON.stringify([result,approvals]).includes(token));
      assert.ok(!JSON.stringify([result,approvals]).includes('/private-model-route'));
    }
    await assert.rejects(run('unfunded'),/no default model/);
    assert.equal(calls.length,0);
    await assert.rejects(run('no-router'),/default inference router/);
    assert.equal(calls.length,0);
  });
  await t.test('numeric text deltas preserve their wire digits without coercing structured content', async () => {
    const serve = sse => res => {
      res.setHeader('Content-Type','text/event-stream');
      res.end(sse);
      return true;
    };
    const sse = providerStream(['row ',342,': ','wireDecimal','; id ','wireId'])
      .replace('"wireDecimal"','-0.0100e+2').replace('"wireId"','9007199254740993');
    assert.equal((await run(serve(sse))).output, 'row 342: -0.0100e+2; id 9007199254740993');
    for (const value of [true,[],{text:'unexpected'}]) {
      await assert.rejects(run(serve(providerStream([value]))), /Unsupported model content/);
    }
  });
  await t.test('a personal connection changes neither graph validation nor peer authorization',async()=>{
    const options={modelConnection:connection('direct')};
    await assert.rejects(run('invalid',undefined,options),/Unknown agent/);
    assert.equal(personalCalls.length,0);
    await assert.rejects(run('denied',undefined,options),/declined/);
    assert.equal(logs.length,0);
    assert.equal(approvals.length,1);
    await assert.rejects(run('model-as-peer',undefined,options),/not allowed/);
    assert.equal(logs.length,0);
    assert.equal(approvals.length,0);
    assert.equal(calls.length,0);
  });
  await t.test('personal failures and unavailable or malformed selections never switch to the funded site',async()=>{
    for(const complete of [()=>{throw new Error(token);},()=>new Response(token,{status:500}),
      ()=>new Response('data: '+JSON.stringify({error:{message:token}})+'\n\n',{headers:{'Content-Type':'text/event-stream'}})]){
      const events=[];
      await assert.rejects(run('ok',undefined,{modelConnection:connection('direct',complete),onEvent:event=>events.push(event)}),
        {message:'The selected personal model did not complete this request.'});
      assert.equal(calls.length,0);
      assert.equal(logs.length,0);
      assert.ok(!JSON.stringify(events).includes(token));
    }
    for(const status of [401,403]){
      for(const complete of [()=>new Response(token,{status}),()=>{throw Object.assign(new Error(token),{httpStatus:status});}]){
        await assert.rejects(run('ok',undefined,{modelConnection:connection('direct',complete)}),
          {message:'The selected provider declined the key (HTTP '+status+'). Reconnect with a key authorized for this model.'});
        assert.equal(calls.length,0);
      }
    }
    for(const override of [{kind:'unavailable'},{kind:'other'},{origin:provider.origin+'/private-model-route'},
      {origin:'https://user:password@fixture.invalid'},{model:'invalid\nmodel'},{model:'vendor/otk_fixture'},
      {model:'sk-fixture'},{model:'vendor/../model'},{model:'https://fixture.invalid'},{complete:null}]){
      await assert.rejects(run('ok',undefined,{modelConnection:{...connection('direct'),...override}}),/personal model/i);
      assert.equal(siteRequests.length,0);
      assert.equal(personalCalls.length,0);
    }
    Object.defineProperty(globalThis,'location',{configurable:true,value:new URL('https://app.example')});
    try {
      await assert.rejects(run('ok',undefined,{modelConnection:connection('direct')}),/personal model origin/);
    } finally {
      Object.defineProperty(globalThis,'location',{configurable:true,value:new URL(top)});
    }
  });
  await t.test('personal calls share both run budgets and cancel an in-flight model stream',async()=>{
    const options={modelConnection:connection('direct')};
    await assert.rejects(run('budget',undefined,options),/model call limit/);
    assert.equal(personalCalls.length,8);
    assert.equal(calls.length,0);
    let completed=0;
    await assert.rejects(run('ok',async(_input,{readSiteResource})=>{
      for(let i=0;i<24;i++){
        await (await readSiteResource('/fixture-measurements')).json();
        completed++;
      }
      return evidence;
    },options),/network request limit/);
    assert.equal(3+personalCalls.length+completed,24);
    assert.equal(calls.length,0);
    let start, cancel;
    const reading=new Promise(resolve=>{start=resolve;});
    const cancelled=new Promise(resolve=>{cancel=resolve;});
    const controller=new AbortController();
    const stalled=connection('otari',(_body,{signal})=>{
      assert.ok(signal instanceof AbortSignal);
      return new Response(new ReadableStream({pull:start,cancel},{highWaterMark:0}),{headers:{'Content-Type':'text/event-stream'}});
    });
    const runPromise=run('ok',undefined,{modelConnection:stalled,signal:controller.signal});
    await reading;
    controller.abort(new Error('Cancelled fixture review'));
    await assert.rejects(runPromise,/Cancelled fixture review/);
    await cancelled;
    assert.equal(calls.length,0);
  });
  await t.test('malformed tool arguments show a fixed error and never enter the review transcript or a tool',async()=>{
    const events=[];
    let actionReads=0;
    const malformed=connection('direct',()=>Response.json({choices:[{finish_reason:'tool_calls',
      message:{role:'assistant',content:null,tool_calls:[{id:'x',type:'function',
        function:{name:'evidence_reader',arguments:'unfinished fixture value'}}]}}]}));
    await assert.rejects(run('ok',()=>{actionReads++;return evidence;},{modelConnection:malformed,onEvent:e=>events.push(e)}),
      {message:'The model returned invalid JSON for a tool’s arguments.'});
    assert.equal(actionReads,0);
    assert.ok(!events.some(e=>e.type==='tool_call'));
    assert.equal(logs.length,0);
    assert.equal(calls.length,0);
  });
  await t.test('personal SSE makes room for per-token provider metadata while keeping event and output bounds',async()=>{
    const full=providerStream(Array(700).fill('x'));
    const small=providerStream(Array(240).fill('x'));
    assert.ok(Buffer.byteLength(full)>131072 && Buffer.byteLength(full)<1048576);
    assert.ok(Buffer.byteLength(small)<131072);
    const reply=text=>connection('otari',()=>new Response(text,{headers:{'Content-Type':'text/event-stream'}}));
    assert.equal((await run('ok',undefined,{modelConnection:reply(small)})).output,'x'.repeat(240));
    assert.equal((await run('ok',undefined,{modelConnection:reply(full)})).output,'x'.repeat(700));
    assert.equal(calls.length,0);
    await assert.rejects(run('provider-stream'),/Response (?:exceeds|too large)/);
    for(const text of [providerStream([' '.repeat(131072)]),providerStream(Array(40).fill('x'.repeat(4096))),
      (': wire overhead\n\n').repeat(65537)+small]){
      await assert.rejects(run('ok',undefined,{modelConnection:reply(text)}),
        {message:'The selected personal model did not complete this request.'});
      assert.equal(calls.length,0);
    }
  });
  await t.test('the ordinary run deadline cancels a personal completion before any result or site fallback',async t=>{
    const original=globalThis.setTimeout;
    let deadline, notify;
    const started=new Promise(resolve=>{notify=resolve;});
    t.mock.method(globalThis,'setTimeout',(callback,ms,...args)=>{
      if(ms===120000) deadline=callback;
      return original(callback,ms,...args);
    });
    const pending=run('ok',undefined,{modelConnection:connection('direct',(_body,{signal})=>{
      notify(signal);
      return new Promise((_resolve,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}));
    })});
    const signal=await started;
    deadline();
    await assert.rejects(pending,/review time limit/);
    assert.equal(signal.aborted,true);
    assert.equal(calls.length,0);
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
    for(const modelConnection of [null,connection('direct')]){
      assert.equal((await run('mcp',undefined,{modelConnection})).output,'done');
      assert.deepEqual(approvals.map(p=>p.purpose),[
        'MCP initialize','MCP notifications/initialized','MCP tools/list','MCP tools/call']);
      assert.deepEqual(approvals.at(-1).arguments,{name:'read',arguments:{}});
      assert.ok(logs.every(l=>l.path==='/mcp'&&!l.headers.cookie&&!l.headers.authorization));
      if(modelConnection) assert.equal(calls.length,0);
    }
  });
});
