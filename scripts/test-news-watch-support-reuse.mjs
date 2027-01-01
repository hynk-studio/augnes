import assert from "node:assert/strict";
import { test } from "node:test";
import { encode, sha } from "./agent-watch-private-fixture.mjs";
import { supportReuse } from "../apps/web_planning/src/agent-watch/support-reuse.ts";

import { randomUUID } from "node:crypto";
import path from "node:path";
import { newsFixture } from "./web-planning-news-watch-fixture.mjs";
import { bundleWebPlanning, webRoot } from "./build-web-planning.mjs";
import { makeRevision, normalizePayload } from "../apps/web_planning/src/contract.ts";
import { selectedFiles } from "../apps/web_planning/src/files.ts";
import { append } from "../apps/web_planning/src/store.ts";
import { apiSamplePair } from "../apps/web_planning/src/news-watch-api-sample.ts";
import { reviewNewsWatchEditions } from "../apps/web_planning/src/news-watch-sentence-review.ts";

// Only the first pair uses the public CSV values. All register entries, later
// months and corrections are local fixtures, generated without a private index.
const slug = "customer-support";
const bases = ["sample", "topics"];
const context = { source:"fixture", use:{
  attribution:"Anthropic", guide:"fixture", license:"CC BY", license_version:"test",
  scope:"Edition checks cover reviewed readings only. They do not authorize redistribution."
} };
const sampling = "Fixed hourly sampling gives quieter hours more weight.";
const expires_at = "2099-01-01T00:00:00.000Z";

function edition({ total=9346, support=738, method=sampling, revised=false, later=false }={}) {
  const series = {}, refs = {};
  for (const basis of bases) {
    const key = slug+"-"+basis;
    const question = { slug, basis, en:"Test share", ko:"시험 비중", limits:"fixture",
      denominator:basis === "sample" ? "full sampled API traffic" : "sum of the 20 published topic shares" };
    function pair(next) {
      const changed = next || revised;
      const period = next ? "2026-11" : "2026-10";
      const revision = changed ? "b".repeat(40) : "031142af9fc9bc0bf3178a4e39fe02beaf93ff78";
      const origin = {
        changes:"test", credit:"Anthropic", guide:"fixture", homepage:"https://example.test",
        title:"Test observation", release:"release-"+period, revision, version:"v1.0", file:"1p_api.csv",
        license:"CC BY", url:"https://huggingface.co/datasets/Anthropic/EconomicIndex/resolve/"+revision+"/v1.0/1p_api.csv",
        sha256:changed ? "c".repeat(64) : "2896100089f7f78dd4f2f4ffc98fac3c3e8b4ea988aa30b4c559af4a1aa18ba8",
        selector:{ category_name:"request", geo_id:"GLOBAL", geo_level:"global", hierarchy_level:2,
          metric_id:"pct", node_external_id:"61600610-d9a1-5a50-bb9d-a036200a56d4" }
      };
      const sample = {
        published_total_bp:next ? [total,9600] : [9752,total], support_bp:next ? [support,820] : [749,support],
        topics:20, sampling:method,
        unit:"One sampled global first-party API request and response pair, excluding Claude Code."
      };
      const shares = sample.support_bp.map((v,i) => basis === "sample" ? v/100 : 100*v/sample.published_total_bp[i]);
      // The exporter rounds the change separately, before display rounding of each endpoint.
      const values = shares.map(value => Number(value.toFixed(3)));
      const edition = sha(encode([origin,sample,period]));
      const suffix = edition+(basis === "topics" ? "/topics.json" : ".json");
      const data = { from:next ? "2026-10" : "2026-09", period, values, reason:null, edition, sample, origin,
        change_pp:Number((shares[1]-shares[0]).toFixed(3)), citation:"/agent-watch/"+slug+"/v/"+suffix,
        check:"/agent-watch/"+slug+"/check/"+suffix };
      const digest = sha("augnes.agent-watch.private-index.v1\n"+encode(["api",context,key,question,data]));
      return {...data,ref:["aw19","api",key,period,digest].join(":")};
    }
    const points = [pair(false)];
    if (later) points.push(pair(true));
    series[key] = {...question,points};
    refs[basis] = points[0].ref;
  }
  return {raw:encode({...context,series}),refs};
}
const first = edition();
const grant = {...first.refs,expires_at};

function register(options={}, links=[]) {
  const latest = edition(options);
  const reads = [];
  const data = new Map([latest.raw,first.raw].map(raw => [sha(raw),raw]));
  const api = {state:"include",sha256:sha(latest.raw),
    corrections:Object.fromEntries(links.map(basis => [first.refs[basis],latest.refs[basis]])),
    previous:{state:"include",sha256:sha(first.raw)}};
  const review = { visibility:"private", workspace_id:"fixture", project_id:"fixture", owner_hash:"fixture",
    sources:{api}, async read(source,pin) {
      reads.push([source,pin]);
      return data.get(pin) ?? null;
    } };
  return {review,api,reads,data};
}

function expectBoth(result,state,action="pause",later=false) {
  for (const basis of bases) assert.deepEqual(result[basis],{state,action,later},basis);
}

test("keeping the cited comparison and adding another month preserves both historical claims",async()=>{
  for (const later of [false,true]) {
    const {review,reads,api} = register({later});
    expectBoth(await supportReuse(review,grant),"current","retain",later);
    assert.deepEqual(reads,[["api",api.sha256]]);
  }
});

test("a correction to the published denominator affects only the within-topics share",async()=>{
  const {review} = register({revised:true,total:9450},bases);
  const result = await supportReuse(review,grant);
  assert.deepEqual(result.sample,{state:"corrected",action:"update_citation",later:false});
  assert.deepEqual(result.topics,{state:"corrected",action:"review",later:false});
});

test("a corrected numerator affects both measures, even if direction is unchanged",async()=>{
  const {review} = register({revised:true,support:739},bases);
  expectBoth(await supportReuse(review,grant),"corrected","review");
});

test("an edition change alone or a different value without a registered correction is unknown",async()=>{
  for (const total of [9346,9450]) {
    const {review} = register({revised:true,total});
    expectBoth(await supportReuse(review,grant),"unknown");
  }
});

test("one approved replacement never substitutes for the other denominator",async()=>{
  const {review} = register({revised:true,total:9450},["topics"]);
  const result = await supportReuse(review,grant);
  assert.deepEqual(result.sample,{state:"unknown",action:"pause",later:false});
  assert.deepEqual(result.topics,{state:"corrected",action:"review",later:false});
});

test("a correctly sealed observation for a different edition cannot impersonate the cited edition",async()=>{
  const unchangedDigest = register({support:739},bases);
  expectBoth(await supportReuse(unchangedDigest.review,grant),"unavailable");
  const options = {revised:true};
  const {review} = register(options);
  expectBoth(await supportReuse(review,{...edition(options).refs,expires_at}),"unlinked");
});

test("correction links cannot override measurement scope or a missing baseline",async()=>{
  const changed = register({revised:true,method:"Daily sampling."},bases);
  expectBoth(await supportReuse(changed.review,grant),"scope_changed");
  const missing = register({revised:true,total:9500},bases);
  missing.data.delete(missing.api.previous.sha256);
  expectBoth(await supportReuse(missing.review,grant),"unavailable");
});

test("hold and withdrawal stop before storage, corrupted bytes cannot support a citation",async()=>{
  const {review,reads,api,data} = register();
  for (const state of ["hold","withdrawn"]) {
    review.sources.api = {state};
    expectBoth(await supportReuse(review,grant),state);
  }
  assert.deepEqual(reads,[]);
  review.sources.api = api;
  data.set(api.sha256,first.raw+" ");
  expectBoth(await supportReuse(review,grant),"unavailable");
});

test("expired, incomplete and malformed grants permit no storage read",async()=>{
  const {review,reads} = register();
  expectBoth(await supportReuse(review,{...grant,expires_at:"2000-01-01T00:00:00.000Z"}),"expired");
  expectBoth(await supportReuse(review,undefined),"unlinked");
  expectBoth(await supportReuse(review,{sample:grant.sample,expires_at}),"unlinked");
  for (const date of ["invalid","2099-02-30T00:00:00.000Z","2099-01-01T00:00:00"]) {
    expectBoth(await supportReuse(review,{...grant,expires_at:date}),"unlinked");
  }
  assert.deepEqual(reads,[]);
});

// Exercise the actual owner Worker against the existing SQLite fixture.
// The saved report comes from the same catalog and project writer as the editor.
async function ownerDesk(t) {
  const {env,sql,close} = await newsFixture();
  t.after(close);
  const {code} = await bundleWebPlanning(path.join(webRoot,"src/cloudflare-worker.ts"));
  const worker = (await import("data:text/javascript;base64,"+Buffer.from(code).toString("base64"))).default;
  env.ACCESS_AUDIENCE = "d".repeat(64);
  const owner = "sha256:"+sha(env.OWNER_EMAIL);
  const scope = {workspace_id:env.WORKSPACE_ID,project_id:env.PROJECT_ID,author_ref:env.AUTHOR_REF};
  sql.prepare("INSERT INTO web_planning_workspace(singleton,workspace_id,project_id,author_ref,owner_login_hash) VALUES(1,?,?,?,?)")
    .run(scope.workspace_id,scope.project_id,scope.author_ref,owner);
  const DB = {...env.DB,async batch(statements) {
    sql.exec("BEGIN");
    try {
      const results = [];
      for (const statement of statements) results.push(await statement.run());
      sql.exec("COMMIT");
      return results;
    } catch (error) { sql.exec("ROLLBACK"); throw error; }
  }};
  function connect(f) {
    env.AGENT_WATCH_REVIEW = {...f.review,...scope,owner_hash:owner,support_reuse:{...grant}};
    return env.AGENT_WATCH_REVIEW;
  }
  async function save(edit=()=>{}, changed=false, comparison=apiSamplePair.id) {
    const item = reviewNewsWatchEditions(comparison), work = randomUUID();
    const {id,label,provenance,claims} = item;
    const original = claims.map(c=>c.before).join(" ");
    const article = claims.map(c=>c.after ?? c.before).join(" ");
    const report = {
      format:"augnes_news_watch_sentence_review.v1",comparison:{id,label,provenance},
      article:{name:"article.md",work_id:null,base_revision:0,base_fingerprint:null,
        before_sha256:"sha256:"+sha(original),after_sha256:"sha256:"+sha(article)},
      decisions:claims.map(c=>({claim_id:c.id,match:"exact",line:1,original:c.before,
        earlier_statement:c.before,proposed:c.after,disposition:c.disposition,reason:c.reason,evidence:structuredClone(c.evidence)}))
    };
    edit(report);
    const json = JSON.stringify(report,null,2)+"\n";
    const draft = normalizePayload(scope,{goal:"Review the headline",success_criteria:["Check both shares"],non_goals:[]},[]);
    const file = (name,body)=>({name,role:"report",data:Buffer.from(body).toString("base64")});
    const {payload,bodies} = selectedFiles(draft,[file("article.md",changed?"An edited article.":article),
      file("news-watch-review-"+sha(json)+".json",json)]);
    const row = makeRevision(scope,work,{revision:0,fingerprint:null},randomUUID(),payload,new Date().toISOString());
    await append({...scope,DB},[],row,undefined,bodies);
    return "/api/work/"+work+"/news-watch-recheck/1/"+row.fingerprint.slice(7)+"/1";
  }
  async function read(url,status=200,email=env.OWNER_EMAIL,project=env.PROJECT_ID) {
    const req = new Request(env.APP_ORIGIN+url,{headers:{"X-Web-Planning-Project":project,"X-Requested-With":"XMLHttpRequest"}});
    const res = await worker.fetch(req,env,{access:{aud:env.ACCESS_AUDIENCE,getIdentity:async()=>({email})}});
    const body = await res.text();
    assert.equal(res.status,status,body.slice(0,180));
    assert.match(res.headers.get("cache-control"),/no-store/);
    assert.doesNotMatch(body,/aw19:|owner_hash|corrections|private-index|support_bp|before_sha256/);
    return JSON.parse(body);
  }
  return {save,read,connect,sql,env};
}

test("owner rechecks only verified saved claims, never a request-selected source or a held count",async t=>{
  const {save,read,connect,sql,env} = await ownerDesk(t);
  const url = await save(), other = await save(report=>{
    report.decisions[1].match="editor_linked";
    report.decisions[1].original="An editor's summary.";
  },true);
  const volume = await save(report=>report.decisions.splice(0,2));
  const forged = [];
  for (const edit of [
    r=>r.decisions[1].evidence[0].period="2026-08",
    r=>r.decisions[0].claim_id="support-volume",
    r=>r.decisions[0].proposed="Another text.",
    r=>r.article.base_revision=3,
  ]) forged.push(await save(edit));
  sql.exec("PRAGMA query_only=ON");
  const states = async path=>(await read(path)).claims.map(c=>c.state);
  const closed = ["unlinked","unlinked","counts_unknown"];
  assert.deepEqual(await states(url),closed);
  const f = register({revised:true,total:9450},bases);
  const config = connect(f);
  delete config.support_reuse;
  assert.deepEqual(await states(url),closed);
  connect(f).owner_hash="sha256:"+"0".repeat(64);
  assert.deepEqual(await states(url),closed);
  connect(f);
  await read(url,403,"other@example.test");
  await read(url,403,env.OWNER_EMAIL,randomUUID());
  await read(url.replace("/1/","/2/"),409);
  await read(url.slice(0,-1)+"0",422);
  for(const path of forged) await read(path,422);
  assert.deepEqual(await states(volume),["counts_unknown"]);
  assert.deepEqual(f.reads,[]);
  const result = await read(url);
  assert.equal(result.article_matches,true);
  assert.deepEqual(result.claims.map(c=>c.action),["update_citation","review","keep_open"]);
  assert.equal(f.reads.length,2);
  assert.equal((await read(other)).article_matches,false);
  connect(register({later:true}));
  assert.deepEqual((await read(url)).claims.map(c=>[c.action,c.later]),[["retain",true],["retain",true],["keep_open",false]]);
  const denied = connect(f);
  denied.support_reuse.expires_at="2000-01-01T00:00:00.000Z";
  assert.deepEqual(await states(url),["expired","expired","counts_unknown"]);
  const before=f.reads.length;
  const disconnected=connect(f);
  disconnected.read=async(...args)=>{
    delete env.AGENT_WATCH_REVIEW;
    return f.review.read(...args);
  };
  assert.deepEqual(await states(url),closed);
  assert.equal(f.reads.length,before+1);
});

test("one saved payroll decision yields only public catalog evidence at the selected editions",async t=>{
  const {save,read,connect,sql,env} = await ownerDesk(t);
  const f = register();
  connect(f);
  const correction = await save(r=>{
    r.decisions = r.decisions.filter(d=>d.claim_id!=="rounded");
    r.decisions[0].match="editor_linked";
    r.decisions[0].original="Private wording";
    r.decisions[0].note="Private memo";
  },false,"bls-correction");
  const routine = await save(undefined,false,"bls-routine");
  const changed = await save(undefined,true,"bls-correction");
  const sample = await save();
  const bad = [];
  for (const edit of [
    r=>r.decisions[0].evidence[1].column++,
    r=>r.decisions[0].evidence[0].value="0",
    r=>r.decisions[0].evidence[0].url="https://example.test/private",
    r=>r.decisions[1].claim_id="change",
    r=>Object.assign(r.comparison,{id:"bls-routine",label:reviewNewsWatchEditions("bls-routine").label}),
  ]) bad.push(await save(edit,false,"bls-correction"));

  sql.exec("PRAGMA query_only=ON");
  const url = (report,id="change")=>report.replace("news-watch-recheck","news-watch-evidence")+"/"+id;
  const result = await read(url(correction));
  assert.equal(result.article_matches,true);
  const {packet} = result;
  assert.deepEqual(Object.keys(packet).sort(),["claim_id","comparison_id","evidence","format","next_action","question","statement"]);
  assert.equal(packet.format,"augnes_news_watch_evidence.v1");
  assert.deepEqual([packet.comparison_id,packet.claim_id],["bls-correction","change"]);
  const amount = reviewNewsWatchEditions("bls-correction").claims[0];
  assert.equal(packet.statement,amount.before);
  assert.deepEqual(packet.evidence,amount.evidence);
  assert.doesNotMatch(JSON.stringify(packet),/Private|sha256:|article.md|20,537,000/);
  assert.equal((await read(url(changed))).article_matches,false);
  const original = await read(url(correction,"historical"));
  assert.deepEqual(original.packet.evidence.map(e=>e.publicationDate),["2020-05-08","2020-05-08"]);
  assert.equal((await read(url(routine))).packet.comparison_id,"bls-routine");
  const missing = (await read(url(routine,"level"))).packet.evidence.at(-1);
  assert.equal(missing.value,null);
  assert.match(missing.issue,/outside the months/);
  await read(url(correction,"rounded"),422);
  await read(url(sample,"support-volume"),422);
  await read(correction,422);
  for(const path of bad) await read(url(path),422);
  await read(url(correction),403,"other@example.test");
  await read(url(correction),403,env.OWNER_EMAIL,randomUUID());
  await read(url(correction).replace("/1/","/2/"),409);
  await read(url(correction).replace("/1/change","/0/change"),422);
  assert.deepEqual(f.reads,[]);
});
