import assert from "node:assert/strict";
import {test} from "node:test";
import {encode,fixture,root,sha} from "./agent-watch-private-fixture.mjs";

const schema = "augnes.agent-watch.private-index.v1";
function pin(source,context,key,question,point) {
  const digest = sha(schema+"\n"+encode([source,context,key,question,point]));
  return {...point,ref:["aw19",source,key,point.period,digest].join(":")};
}
function synthetic(title="A question",opened=1,original="질문") {
  const context = {scope:"invited_simulation",limitations:"limited",selection:"opened",unit:"invitation"};
  const question = {en:title,ko:"질문",title:original};
  const point = {
    issue:1,period:"1",citation:"aw:world:X01:1:"+"d".repeat(64),interest_ended:null,
    source_sha256:{X01:"e".repeat(64)},answers:{down:0,equal:0,up:0},return_eligible:0,
    counts:{edited:0,eligible:0,evaluated:0,exact:0,from_list:0,held:0,inspected:1,
      new_direction:0,noted:0,offered:2,opened,pending:0,reselected:0,resolved:0,returned:0}
  };
  const pinned = pin("world",context,"X01",question,point);
  const observation = {...context,series:{X01:{...question,points:[pinned]}}};
  return {observation,ref:pinned.ref};
}
const base = synthetic(), updated = synthetic("Revised title");
const check = "/check/"+base.ref+".json", evidence = "/v/"+base.ref+".json";
async function setup(t) {
  const f = await fixture();
  t.after(f.close);
  f.include("world",base.observation);
  return f;
}
async function body(response,status=200) {
  const r = await response;
  assert.equal(r.status,status);
  assert.equal(r.headers.get("cache-control"),"private, no-store");
  assert.equal(r.headers.get("access-control-allow-origin"),null);
  return r.json();
}
test("the configured owner must be verified for every representation, before loading",async t=>{
  const {env,visit,reads,review} = await setup(t);
  for (const suffix of ["",".json","/guide.json","/changes/world.json",check,evidence]) {
    for (const options of [
      {email:null,headers:{"oai-authenticated-user-email":env.OWNER_EMAIL}},
      {audience:"b".repeat(64)}, {email:"other@example.test"},
      {headers:{"x-web-planning-local-owner":"1"}}, {headers:{"sec-fetch-site":"cross-site"}},
      {headers:{"x-web-planning-project":env.PROJECT_ID}}, {host:"https://other.invalid"}
    ]) await body(visit(suffix,options),403);
    await body(visit(suffix+"?project="+env.PROJECT_ID),403);
    await body(visit(suffix,{method:"POST"}),405);
  }
  for (const key of ["workspace_id","project_id","owner_hash","visibility"]) {
    const saved = review[key];
    review[key] = "other";
    await body(visit(".json"),403);
    review[key] = saved;
  }
  env.AUTHOR_REF = env.PROJECT_ID;
  await body(visit(".json"),403);
  delete env.AGENT_WATCH_REVIEW;
  await body(visit(".json"),404);
  assert.deepEqual(reads,[]);
});
test("discovery, embedded data, download and exact point all agree",async t=>{
  const {visit,reads,include} = await setup(t);
  const tricky = synthetic("Label </script> $&");
  include("world",tricky.observation);
  const head = await visit("",{method:"HEAD"});
  assert.equal(head.status,200);
  assert.equal(await head.text(),"");
  assert.match(head.headers.get("link"),/\/guide.json/);
  const guide = await body(visit("/guide.json"));
  assert.equal(guide.index,root+".json");
  assert.match(guide.api,/same sample.*denominators.*reverse.*request counts/i);
  assert.match(guide.world,/invited.*simulated.*spontaneous visits/i);
  const response = await visit("");
  assert.match(response.headers.get("content-security-policy"),/script-src 'sha256-/);
  const html = await response.text();
  const embedded = JSON.parse(html.match(/id="data" type="application\/json">([^<]+)</)[1]);
  const index = await body(visit(".json"));
  assert.deepEqual(embedded,index);
  const {edition,...payload} = index;
  assert.equal(edition,sha(schema+"\n"+encode(payload)));
  const p = index.channels.world.observation.series.X01.points[0];
  const frame = await body(visit("/v/"+tricky.ref+".json"));
  assert.deepEqual(frame.point,p);
  assert.equal(frame.question.en,"Label </script> $&");
  assert.equal((await body(visit("/check/"+p.ref+".json"))).state,"current");
  assert.deepEqual(new Set(reads),new Set(["world"]));
});
test("no fallback, no implicit correction and no substitution for a prior pin",async t=>{
  const {visit,include,review} = await setup(t);
  const previous = review.sources.world;
  include("world",updated.observation);
  assert.equal((await body(visit(check),404)).state,"unknown");
  include("world",updated.observation,{[base.ref]:updated.ref});
  review.sources.world.previous = previous;
  const notice = {state:"corrected",ref:base.ref,replacement:updated.ref};
  assert.deepEqual(await body(visit(check)),notice);
  assert.deepEqual(await body(visit(evidence),409),notice);
  assert.equal((await body(visit("/v/"+updated.ref+".json"))).point.ref,updated.ref);
  assert.equal((await body(visit(check.replace("X01","X02")),404)).state,"unknown");
  for (const old of [base.ref.replace("world","api"),base.ref.replace("X01","X02"),base.ref.replace(":1:",":2:"),updated.ref]) {
    include("world",updated.observation,{[old]:updated.ref});
    assert.equal((await body(visit(".json"))).channels.world.state,"unavailable");
  }
});
test("a correction needs the exact granted past frame and does not gate current reads",async t=>{
  const {visit,include,review,reads} = await setup(t);
  const prior = review.sources.world;
  include("world",updated.observation,{[base.ref]:updated.ref});
  const current = review.sources.world;
  for (const previous of [undefined,{state:"hold",sha256:prior.sha256},{state:"withdrawn",sha256:prior.sha256},
    {state:"include",sha256:"invalid"},{state:"include",sha256:"0".repeat(64)},prior]) {
    current.previous = previous;
    reads.length = 0;
    assert.equal((await body(visit("/v/"+updated.ref+".json"))).point.ref,updated.ref);
    assert.equal((await body(visit("/check/"+updated.ref+".json"))).state,"current");
    assert.equal((await body(visit(check.replace("X01","X02")),404)).state,"unknown");
    assert.deepEqual(reads,["world","world","world"]);
    if (previous === prior) continue;
    for (const path of [check,evidence]) {
      reads.length = 0;
      assert.deepEqual(await body(visit(path),503),{ref:base.ref,state:"unavailable"});
      assert.deepEqual(reads,previous?.sha256 === "0".repeat(64) ? ["world","world"] : ["world"]);
    }
  }
  // The granted prior aggregate exists, but does not contain the claimed old pin.
  current.previous = {state:"include",sha256:current.sha256};
  assert.deepEqual(await body(visit(check),404),{ref:base.ref,state:"unknown"});
  assert.equal((await body(visit("/changes/world.json"))).points[0].kind,"unchanged");
});
test("hold, withdrawal and missing or invalid grants never call storage",async t=>{
  const {review,visit,reads} = await setup(t);
  for (const [spec,state,status] of [[{state:"hold"},"hold",503],[{state:"withdrawn"},"withdrawn",410],
      [undefined,"unavailable",503],[{state:"include",sha256:""},"unavailable",503]]) {
    review.sources.world = spec;
    assert.deepEqual((await body(visit(".json"))).channels.world,{state});
    for (const path of [check,evidence]) assert.deepEqual(await body(visit(path),status),{ref:base.ref,state});
  }
  assert.deepEqual(reads,[]);
});
test("missing input, bad pins, extra World material and storage errors are isolated",async t=>{
  const {review,include,visit} = await setup(t);
  for (const change of [o=>o.series.X01.ko="edited",o=>o.ledger=[],o=>o.series.X01.points.push(o.series.X01.points[0]),
      o=>o.series.X01.points[0].counts.opened=10]) {
    const obs = structuredClone(base.observation);
    change(obs);
    include("world",obs);
    assert.deepEqual((await body(visit(".json"))).channels.world,{state:"unavailable"});
  }
  include("world",base.observation);
  review.sources.api = {state:"include",sha256:"b".repeat(64)};
  const read = review.read;
  for (const fail of [()=>null,()=>"bad",()=>{throw Error("private store message") }]) {
    review.read = (source,pin) => source === "world" ? read(source,pin) : fail();
    const json = await body(visit(".json"));
    assert.deepEqual(json.channels.api,{state:"unavailable"});
    assert.equal(json.channels.world.state,"included");
  }
});
test("a stalled channel cannot indefinitely delay another source",async t=>{
  const {review,visit} = await setup(t);
  review.sources.api = {state:"include",sha256:"b".repeat(64)};
  const read = review.read;
  let signal;
  review.read = (source,pin,cancel) => {
    if (source === "world") return read(source,pin);
    signal = cancel;
    return new Promise(()=>{});
  };
  const json = await body(visit(".json"));
  assert.equal(signal.aborted,true);
  assert.deepEqual(json.channels.api,{state:"unavailable"});
  assert.equal(json.channels.world.state,"included");
});

test("a previous aggregate requires a second grant and never replaces a current read",async t=>{
  const {review,include,visit,reads} = await setup(t);
  const path = "/changes/world.json";
  const previous = review.sources.world;
  include("world",updated.observation);
  const current = review.sources.world;
  assert.equal((await body(visit(path),404)).state,"no_baseline");
  for (const state of ["hold","withdrawn"]) {
    reads.length = 0;
    current.previous = {state,sha256:previous.sha256};
    assert.equal((await body(visit(path),503)).state,"unavailable");
    assert.deepEqual(reads,["world"]);
    reads.length = 0;
    review.sources.world = {state,previous};
    await body(visit(path),state === "hold" ? 503 : 410);
    assert.deepEqual(reads,[]);
    review.sources.world = current;
  }
  current.previous = {state:"include",sha256:"0".repeat(64)};
  assert.equal((await body(visit(path),503)).state,"unavailable");
  assert.equal((await body(visit(".json"))).channels.world.state,"included");
  current.previous = previous;
  reads.length = 0;
  assert.equal((await body(visit("/v/"+updated.ref+".json"))).point.ref,updated.ref);
  assert.deepEqual(reads,["world"]);
});
test("metadata, changed measurements and an explicit correction have distinct meanings",async t=>{
  const {review,include,visit} = await setup(t);
  const previous = review.sources.world;
  const different = synthetic("A question",2);
  const other = synthetic("A question",1,"다른 질문");
  for (const [next,kind,links] of [[base,"unchanged"],[updated,"reissued"],[different,"revised"],
      [other,"scope_changed",{[base.ref]:other.ref}],
      [different,"corrected",{[base.ref]:different.ref}]]) {
    include("world",next.observation,links);
    review.sources.world.previous = previous;
    const changes = await body(visit("/changes/world.json"));
    assert.deepEqual(changes.points,[{key:"X01",period:"1",kind,ref:next.ref,reason:null}]);
    const html = await (await visit()).text();
    assert.deepEqual(JSON.parse(html.match(/id="updates" type="application\/json">([^<]+)</)[1]).world,changes);
    if (next !== base) assert(!html.includes(base.ref));
    assert.equal((await body(visit(check),kind === "corrected" || next===base ? 200 : 404)).state,
      next===base ? "current" : kind==="corrected" ? "corrected" : "unknown");
  }
});

test("the previous issue cutoff is numeric and spans every question",async t=>{
  const {review,include,visit} = await setup(t);
  function make(key,issues) {
    const {series,...context} = base.observation;
    const {points,...question} = series.X01;
    return {...question,points:issues.map(issue=>{
      const {ref,...p} = points[0];
      Object.assign(p,{issue,period:String(issue),citation:"aw:world:"+key+":"+issue+":"+"e".repeat(64)});
      return pin("world",context,key,question,p);
    })};
  }
  include("world",{...base.observation,series:{X01:make("X01",[9])}});
  const previous = review.sources.world;
  include("world",{...base.observation,series:{X01:make("X01",[9,10]),X02:make("X02",[8,10])}});
  review.sources.world.previous = previous;
  const d = await body(visit("/changes/world.json"));
  assert.equal(d.previous_through,"9");
  assert.equal(d.current_through,"10");
  assert.deepEqual(d.points.map(x=>x.kind),["unchanged","later","backfill","later"]);
  include("world",{...base.observation,series:{X01:make("X01",[10,9])}});
  assert.equal((await body(visit(".json"))).channels.world.state,"unavailable");
});

test("valid digests cannot make contradictory World counts readable",async t=>{
  const {visit,include} = await setup(t);
  const {series,...context} = base.observation, {points,...question} = series.X01;
  const {ref,...point} = points[0];
  for (const [counts,eligible,state] of [
    [{opened:0,inspected:0,returned:1},1,"unavailable"],
    [{reselected:1,eligible:1,returned:1},1,"unavailable"],
    [{eligible:2},1,"unavailable"],
    [{resolved:1,evaluated:1,edited:1},0,"unavailable"],
    [{edited:1,held:1},0,"unavailable"],
    [{opened:0,inspected:0,from_list:1,edited:1,resolved:1,evaluated:1},0,"included"]
  ]) {
    const p = {...point,return_eligible:eligible,counts:{...point.counts,...counts}};
    if (p.counts.from_list) p.answers = {down:0,up:1,equal:0};
    const row = pin("world",context,"X01",question,p);
    include("world",{...context,series:{X01:{...question,points:[row]}}});
    assert.equal((await body(visit(".json"))).channels.world.state,state);
  }
});

// Each alternative gets a valid independent pin. Changing an unpinned
// payload would only test rejection of a bad digest, not measurement scope.
function census({from="2030-01-01",denominator="employers",method="survey",end=3}={}) {
  const context = {denominator,measure:"use",source:"Census",use:"private",interpretation:"estimate",
    conditions_as_of:"2030-04-01",workbook:{calendar:"monthly",edition:"1",sha256:"a".repeat(64),url:"https://example.test"}};
  const question = {en:"Adoption",ko:"도입"}, period = "2030-03-01", edition = "b".repeat(64);
  const observations = [from,period].map((start,i)=>({start,end:start,published:start,code:"all",method,
    location:"estimates",standard_error_location:"errors",percent:i ? end : 1,se_pp:0.1,sample:"national",wording:"use"}));
  const point = pin("census",context,"q7",question,{from,period,observations,values:[1,end],change_pp:end-1,
    reason:null,edition,citation:"/agent-watch/business-ai/v/"+edition+".json",check:"/agent-watch/business-ai/check/"+edition+".json"});
  return {...context,series:{q7:{...question,points:[point]}}};
}

function api({sampling="hourly",unit="requests",topics=20,geo_id="world",held=false}={}) {
  const context = {source:"API",use:{attribution:"example",guide:"guide",license:"test",license_version:"1",scope:"private"}};
  const series = {}, edition = "c".repeat(64);
  for (const basis of ["sample","topics"]) {
    const question = {slug:"demo",en:"Demo",ko:"예시",basis,denominator:basis,limits:"test"};
    const key = "demo-"+basis, suffix = basis === "topics" ? "/topics.json" : ".json";
    const pair = {from:"2030-01",period:"2030-02",values:[1,2]};
    const point = held ? {...pair,reason:"coverage",change_pp:null} : pin("api",context,key,question,{
      ...pair,reason:null,change_pp:1,edition,citation:"/agent-watch/demo/v/"+edition+suffix,
      check:"/agent-watch/demo/check/"+edition+suffix,
      sample:{sampling,unit,topics,topic_bp:[100,200],published_total_bp:[10000,10000]},
      origin:{changes:"none",credit:"example",file:"demo",guide:"demo",homepage:"https://example.test",license:"test",
        release:"1",revision:"1",sha256:"d".repeat(64),title:"Demo",url:"https://example.test",version:"1",
        selector:{geo_id,geo_level:"area",category_name:"demo",hierarchy_level:"1",metric_id:"share",node_external_id:"demo"}}
    });
    series[key] = {...question,points:[point]};
  }
  return {...context,series};
}

test("scope changes override explicit corrections in status, evidence and edition comparisons",async t=>{
  const {include,review,visit} = await setup(t);
  for (const [source,build,variants] of [
    ["census",census,[{from:"2030-02-01"},{denominator:"firms"},{method:"administrative"}]],
    ["api",api,[{sampling:"daily"},{unit:"sessions"},{topics:10},{geo_id:"regional"}]]
  ]) {
    const first = build();
    const key = Object.keys(first.series)[0], ref = first.series[key].points[0].ref;
    include(source,first);
    const previous = review.sources[source];
    for (const variant of variants) {
      const next = build(variant), replacement = next.series[key].points[0].ref;
      include(source,next,{[ref]:replacement});
      review.sources[source].previous = previous;
      const delta = await body(visit("/changes/"+source+".json"));
      assert.deepEqual(delta.points.map(x=>x.kind),Object.keys(first.series).map(()=>"scope_changed"));
      for (const route of ["/check/","/v/"]) {
        assert.deepEqual(await body(visit(route+ref+".json"),404),{state:"unknown",ref});
      }
      assert.equal((await body(visit("/v/"+replacement+".json"))).point.ref,replacement);
    }
  }
});

test("an API hold has no sample and does not by itself change the measurement scope",async t=>{
  const {include,review,visit} = await setup(t);
  include("api",api());
  for (const [held,kind] of [[true,"paused"],[false,"released"]]) {
    const previous = review.sources.api;
    include("api",api({held}));
    review.sources.api.previous = previous;
    const delta = await body(visit("/changes/api.json"));
    assert.deepEqual(delta.points.map(x=>x.kind),[kind,kind]);
  }
});

test("both API bases must identify the same sample and origin, with usable measurement metadata",async t=>{
  const {include,visit} = await setup(t);
  for (const changes of [{sampling:"daily"},{geo_id:"regional"}]) {
    const mixed = api();
    mixed.series["demo-topics"] = api(changes).series["demo-topics"];
    include("api",mixed);
    assert.equal((await body(visit(".json"))).channels.api.state,"unavailable");
  }
  for (const changes of [{topics:0},{topics:1.5},{unit:""},{sampling:" "},{geo_id:1}]) {
    include("api",api(changes));
    assert.equal((await body(visit(".json"))).channels.api.state,"unavailable");
  }
});

test("each external observation must belong to the interval named by the citation",async t=>{
  const {include,visit} = await setup(t);
  const context = {accessed_kst:"2030-07-01",changes:"none",denominator:"all",homepage:"https://example.test",
    license:"test",limits:"test",scope:"all models",sha256:"a".repeat(64),source:"Models",terms:"example"};
  const question = {en:"Models",ko:"모델"}, edition = "b".repeat(64);
  const counts = {api:0,blank:0,hosted:0,limited:0,noncommercial:0,restricted:0,unreleased:0,unrestricted:1};
  const observations = ["2030-Q1","2030-Q2"].map(period=>({period,counts,downloadable:1,share_bp:10000,total:1,unknown:0}));
  const p = pin("models",context,"m",question,{observations,edition,from:"2030-Q1",period:"2030-Q2",reason:null,
    values:[100,100],change_pp:0,citation:"/agent-watch/models/v/"+edition+".json",check:"/agent-watch/models/check/"+edition+".json"});
  const models = {...context,series:{m:{...question,points:[p]}}};
  for (const [source,obs,key] of [["models",models,"m"],["census",census(),"q7"]]) {
    include(source,obs);
    assert.equal((await body(visit(".json"))).channels[source].state,"included");
    const {series,...ctx} = obs, {points,...q} = series[key], {ref,...payload} = points[0];
    const invalid = source === "models" ? [{unknown:-1},{downloadable:2}] : [{published:"2030-02-30"},{end:"2029-12-31"}];
    for (const change of [null,...invalid]) {
      const bad = structuredClone(payload);
      if (change) Object.assign(bad.observations[0],change);
      else bad.observations.reverse();
      points[0] = pin(source,ctx,key,q,bad);
      include(source,obs);
      assert.equal((await body(visit(".json"))).channels[source].state,"unavailable");
    }
  }
});
