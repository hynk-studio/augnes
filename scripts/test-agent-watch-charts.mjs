// Exercise the reader with local projections. No Worker or external requests.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import {Script} from "node:vm";

const source = readFileSync(new URL("../apps/web_planning/src/agent-watch/reader.txt",import.meta.url),"utf8");
const reader = new Script(source+"\n;({chart,headline,method,basis,explain,group})",{filename:"reader.txt"});
const held = (from,period) => ({from,period,reason:"coverage",values:[null,null],change_pp:null});

function page(lang="en") {
  const series = {};
  for (const basis of ["sample","topics"]) {
    for (const [slug,point] of [["first",held("2025-05","2025-06")],["second",held("2025-01","2025-02")]]) {
      series[slug+"-"+basis] = {en:slug,ko:slug,slug,basis,points:[point]};
    }
  }
  const nodes = new Map(), picker = {};
  function get(id) {
    if (!nodes.has(id)) nodes.set(id,{focus(){},replaceChildren(){},querySelectorAll:()=>[]});
    return nodes.get(id);
  }
  get("data").textContent = JSON.stringify({channels:{api:{state:"included",observation:{series}}}});
  get("updates").textContent = "{}";
  const location = {hash:"#lang="+lang+"&source=api&key=first-topics&period=2025-06&v=gap-coverage"};
  const methods = reader.runInNewContext({
    location,URLSearchParams,window:{addEventListener(){}},
    document:{documentElement:{lang},getElementById:get,querySelectorAll:()=>[picker]}
  });
  return {...methods,location,get,picker};
}

const dots = svg => svg.match(/<circle\b[^>]+>/g) ?? [];
const lines = svg => svg.match(/<path\b[^>]+ L[^>]+>/g) ?? [];
const selected = svg => dots(svg).filter(x=>!x.includes('fill="white"')).map(x=>Number(x.match(/cy="([^"]+)"/)[1]));

test("API labels follow the selected population and sampling method",()=>{
  const {method,basis} = page();
  const p = {sample:{topics:10,unit:"sessions",sampling:"daily"},
    origin:{selector:{geo_id:"regional"},credit:"test",license:"test"}};
  assert.equal(basis("topics",p),"10 topics");
  assert.match(method("api",p),/regional.*sessions.*daily/);
  assert.doesNotMatch(method("api",p),/Worldwide/);
});

test("a reversal adds a denominator warning without losing the limit on API counts",()=>{
  for (const [lang,reversal,volume,hold] of [
    ["en",/reverses/,/number of requests/,/cannot be quoted/],
    ["ko",/방향이 바뀝니다/,/요청 건수/,/인용할 수 없습니다/]
  ]) {
    const {explain,group} = page(lang);
    const sample = group("api")["first-sample"], topics = group("api")["first-topics"];
    assert.match(explain("api",sample,sample.points[0]),hold);
    const period = sample.points[0].period;
    sample.points = [{period,change_pp:1}];
    for (const change_pp of [1,-1]) {
      topics.points = [{period,change_pp}];
      for (const q of [sample,topics]) {
        const note = explain("api",q,q.points[0]);
        assert.match(note,volume);
        assert.equal(reversal.test(note),change_pp < 0);
      }
    }
  }
});

test("a selected comparison owns both endpoints across a missing row or a revised boundary",()=>{
  const {chart} = page();
  const prior = {from:"2025-01",period:"2025-02",values:[10,20]};
  for (const from of ["2025-05","2025-02"]) {
    const last = {from,period:"2025-06",values:[80,30]};
    const q = {points:[prior,last]};
    for (const mini of [false,true]) {
      const svg = chart(q,last,mini);
      assert.equal(dots(svg).length,4);
      assert.equal(lines(svg).length,2);
      const y = selected(svg);
      assert.equal(y.length,2);
      assert.ok(y[0]<y[1],"the selected line must descend");
      if (!mini) assert.match(svg,/10–80%/);
    }
  }
});

test("equal readings on different dates stay separate, shared endpoints join, holds break the line",()=>{
  const {chart} = page();
  const a = {from:"2025-01",period:"2025-02",values:[10,20]};
  const b = {from:"2025-02",period:"2025-03",values:[20,30]};
  const pause = {...held("2025-04","2025-05"),values:[30,40]};
  const c = {from:"2025-05",period:"2025-06",values:[40,50]};
  const q = {points:[a,b,pause,c]};
  const svg = chart(q,c);
  assert.equal(dots(svg).length,6);
  assert.equal(lines(svg).length,3);
  assert.equal(selected(svg).length,2);
  assert.match(svg,/stroke-dasharray/);
  assert.equal(selected(chart(q,pause)).length,0);
});

test("an entirely missing series has an empty state and offers no citation",()=>{
  for (const lang of ["en","ko"]) {
    const {get,chart} = page(lang);
    const point = held("2025-01","2025-02");
    for (const mini of [false,true]) {
      const html = chart({points:[point]},point,mini);
      assert.doesNotMatch(html,/Infinity|NaN|<svg/);
      assert.match(html,lang==="en"?/No values/:/관측값 없음/);
    }
    assert.doesNotMatch(get("focus").innerHTML,/id="(?:copy|slice|ref)"/);
  }
});

test("a missing API month needs an explicit choice and retains the selected denominator",()=>{
  const {get,location,picker} = page();
  const old = location.hash;
  picker.value = "api:second-sample";
  picker.onchange({target:picker});
  assert.equal(picker.value,"api:first-sample");
  assert.equal(location.hash,old);
  assert.equal(get("missingMonth").hidden,false);
  assert.match(get("missingMonth").innerHTML,/second.*2025-06.*2025-02/);
  get("availablePeriod").onchange({target:{value:"2025-02"}});
  assert.equal(location.hash,"#lang=en&source=api&key=second-topics&period=2025-02&v=gap-coverage");
});

test("a World opening share does not bridge missing issues or count new evidence as a decision",()=>{
  const {chart,headline} = page();
  const points = [1,3,4].map(issue=>({issue,counts:{opened:1,offered:2,new_direction:1,resolved:0}}));
  const svg = chart({points},points[1]);
  assert.equal(lines(svg).length,1);
  assert.equal(selected(svg).length,1);
  assert.match(headline(points[1]),/newly decidable/);
  assert.match(page("ko").headline(points[1]),/판정할 수 있는/);
});
