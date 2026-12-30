import assert from "node:assert/strict";
import {mkdtemp,readFile,rm,writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {test} from "node:test";
import {encode,fixture,sha} from "./agent-watch-private-fixture.mjs";
import {localReviewStore} from "./agent-watch-local-store.mjs";

function census(value) {
  const context = {source:"Census",conditions_as_of:"2026-02-01",denominator:"sample",interpretation:"test",
    measure:"adoption",use:"private",workbook:{calendar:"calendar",edition:"one",sha256:"a".repeat(64),url:"test"}};
  const question = {en:"A question",ko:"시험 질문"};
  const edition = "b".repeat(64), from = "2026-01-01", period = "2026-01-15";
  const point = {from,period,values:[10,value],change_pp:value-10,reason:null,edition,
    citation:"/agent-watch/business-ai/v/"+edition+".json",check:"/agent-watch/business-ai/check/"+edition+".json",
    observations:[from,period].map((start,i)=>({code:i,start,end:start,location:"test",published:start,
      method:"test",sample:1,wording:"test",percent:i?value:10,se_pp:1,standard_error_location:"test"}))};
  const ref = "aw19:census:q7:"+period+":"+sha("augnes.agent-watch.private-index.v1\n"+encode(["census",context,"q7",question,point]));
  const raw = encode({...context,series:{q7:{...question,points:[{...point,ref}]}}});
  const pin = sha(raw);
  return {raw,ref,key:"census-"+pin+".json",grant:{state:"include",sha256:pin}};
}

test("the register controls file reads, prior comparisons and re-admission independently",async t=>{
  const dir = await mkdtemp(join(tmpdir(),"watch-local-"));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  const {env,review,visit,close} = await fixture();
  t.after(close);
  const {workspace_id,project_id,owner_hash,visibility} = review;
  const register = {workspace_id,project_id,owner_hash,visibility,sources:{}};
  const storage = localReviewStore(dir), reads = [];
  const store = {async get(key,signal,maxBytes) {
    reads.push(key);
    assert.ok(signal instanceof AbortSignal);
    return storage.get(key,signal,maxBytes);
  }};
  const before = census(11), now = census(12);
  for (const row of [before,now]) await writeFile(join(dir,row.key),row.raw,{mode:0o400});
  const check = "/check/"+now.ref+".json";
  const evidence = "/v/"+now.ref+".json";
  const diff = "/changes/census.json";
  async function request(path,status,expected,options) {
    reads.length = 0;
    const response = await visit(path,options);
    assert.equal(response.status,status);
    assert.deepEqual(reads,expected);
    assert.equal(response.headers.get("X-Web-Planning-Response"),"1");
    return response.json();
  }
  delete env.AGENT_WATCH_REVIEW;
  await request(check,404,[]);
  env.AGENT_WATCH_REVIEW = {register,store};
  await request(check,503,[]);
  register.sources.census = now.grant;
  await request(check,403,[],{email:null});
  for (const field of ["workspace_id","project_id","owner_hash","visibility"]) {
    register[field] = "mismatch";
    await request(".json",403,[]);
    register[field] = review[field];
  }
  assert.equal((await request(evidence,200,[now.key])).point.ref,now.ref);
  const index = await request(".json",200,[now.key]);
  assert.equal(index.channels.census.state,"included");
  for (const [state,code] of [["hold",503],["withdrawn",410]]) {
    register.sources.census = {state};
    assert.equal((await request(check,code,[])).state,state);
    await request(diff,code,[]);
    register.sources.census = {...now.grant,previous:{state}};
    await request(diff,503,[now.key]);
    assert.deepEqual(await request(".json",200,[now.key]),index);
  }
  register.sources.census = {...now.grant,previous:before.grant,corrections:{[before.ref]:now.ref}};
  assert.equal((await request(diff,200,[now.key,before.key])).points[0].kind,"corrected");
  assert.equal((await request("/v/"+before.ref+".json",409,[now.key,before.key])).replacement,now.ref);
  assert.equal((await request(check,200,[now.key])).state,"current");
  assert.equal(await readFile(join(dir,now.key),"utf8"),now.raw);
  register.sources.census = {state:"include",sha256:"f".repeat(64)};
  await request(check,503,["census-"+"f".repeat(64)+".json"]);
  register.sources.census = now.grant;
  for (const bytes of [Buffer.from(before.raw),Buffer.concat([Buffer.from([239,187,191]),Buffer.from(now.raw)]),Buffer.from([255])]) {
    env.AGENT_WATCH_REVIEW = {register,store:{get:async()=>bytes}};
    assert.equal((await request(check,503,[])).state,"unavailable");
  }
  const signal = new AbortController().signal;
  assert.equal(await storage.get(now.key,signal,10),null);
  assert.equal(await storage.get("../"+now.key,signal,10000),null);
  await assert.rejects(storage.get(now.key,AbortSignal.abort(),10000),{name:"AbortError"});
});
