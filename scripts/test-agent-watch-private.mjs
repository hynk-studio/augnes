import assert from "node:assert/strict";
import {test} from "node:test";
import {encode,fixture,root,sha} from "./agent-watch-private-fixture.mjs";

const schema = "augnes.agent-watch.private-index.v1";
function synthetic(title="A question") {
  const context = {scope:"invited_simulation",limitations:"limited",selection:"opened",unit:"invitation"};
  const question = {en:title,ko:"질문",title:"질문"};
  const point = {
    issue:1,period:"1",citation:"aw:world:X01:1:"+"d".repeat(64),interest_ended:null,
    source_sha256:{X01:"e".repeat(64)},answers:{down:0,equal:0,up:0},return_eligible:0,
    counts:{edited:0,eligible:0,evaluated:0,exact:0,from_list:1,held:0,inspected:1,
      new_direction:0,noted:0,offered:2,opened:1,pending:0,reselected:0,resolved:0,returned:0}
  };
  const ref = "aw19:world:X01:1:"+sha(schema+"\n"+encode(["world",context,"X01",question,point]));
  const observation = {...context,series:{X01:{...question,points:[{...point,ref}]}}};
  return {observation,ref};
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
  for (const suffix of ["",".json","/guide.json",check,evidence]) {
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
  const {visit,include} = await setup(t);
  include("world",updated.observation);
  assert.equal((await body(visit(check),404)).state,"unknown");
  include("world",updated.observation,{[base.ref]:updated.ref});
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
