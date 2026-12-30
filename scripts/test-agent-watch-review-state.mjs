import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import {Script} from "node:vm";

const asset = name => readFileSync(new URL("../apps/web_planning/src/agent-watch/"+name,import.meta.url),"utf8");
const reader = new Script(asset("reader.txt"),{filename:"reader.txt"});
const shell = asset("shell.txt");
const first = "aw19:world:X01:1:"+"a".repeat(64);
const second = "aw19:world:X01:2:"+"b".repeat(64);
const other = "aw19:models:M01:2026-Q2:"+"c".repeat(64);
const old = "aw19:world:X01:1:"+"d".repeat(64);
const headers = {"X-Web-Planning-Response":"1"};
const current = ref => Response.json({ref,state:"current"},{headers});
const correction = () => Response.json({ref:old,state:"corrected",replacement:first},{headers});

// Run the whole reader with only the DOM operations used for hash navigation
// and review buttons. Keep the network deterministic, including response order.
function page() {
  const ids = new Map(), events = new Map(), requests = [];
  function element(id) {
    const children = [];
    return {
      id, textContent:"", focus(){}, querySelectorAll:()=>[],
      append(...nodes) {
        for (const child of nodes) {
          children.push(child);
          child.before = child.after = node => this.append(node);
          if (child.id) ids.set(child.id,child);
        }
      },
      replaceChildren(...nodes) {
        for (const child of children.splice(0)) {
          child.replaceChildren();
          ids.delete(child.id);
        }
        this.textContent = this.html = "";
        this.append(...nodes);
      },
      insertAdjacentHTML(_,html) {
        this.html += html;
        for (const [,name] of html.matchAll(/\bid="([^"]+)"/g)) this.append(element(name));
      },
      set innerHTML(html) { this.replaceChildren(); this.insertAdjacentHTML("beforeend",html); }
    };
  }
  const body = element(), get = id => ids.get(id);
  body.innerHTML = shell;
  const world = [first,second].map((ref,i)=>({ref,period:String(i+1),issue:i+1,counts:{opened:1,offered:2}}));
  const models = [{ref:other,from:"2026-Q1",period:"2026-Q2",values:[25,50],change_pp:25,
    observations:[1,2].map(i=>({period:"2026-Q"+i,downloadable:i,total:4,unknown:0}))}];
  const channel = (key,points) => ({state:"included",observation:{series:{[key]:{en:key,points}}}});
  get("data").textContent = JSON.stringify({channels:{world:channel("X01",world),models:channel("M01",models)}});
  get("updates").textContent = JSON.stringify({world:{state:"unavailable"}});
  const location = new URL("https://watch.invalid/private/agent-watch");
  function visit(ref) {
    const [,source,key,period,v] = ref.split(":");
    location.hash = new URLSearchParams({lang:"en",source,key,period,v});
    events.get("hashchange")?.();
  }
  visit(first);
  reader.runInNewContext({
    location,URLSearchParams,AbortSignal,
    window:{addEventListener:(name,fn)=>events.set(name,fn),scrollTo(){}},
    document:{body,documentElement:{lang:"en"},createElement:()=>element(),getElementById:get,querySelectorAll:()=>[]},
    fetch:(url,options)=>new Promise(resolve=>requests.push({url,options,resolve}))
  });
  function check(ref) {
    visit(ref);
    assert.equal(get("check").disabled ?? false,false);
    const done = get("check").onclick();
    const request = requests.shift();
    assert.equal(request.url,"/private/agent-watch/check/"+ref+".json");
    return response => {
      if (response.type==="opaqueredirect") assert.equal(request.options.redirect,"manual");
      request.resolve(response);
      return done;
    };
  }
  return {get,visit,check};
}

test("an old citation's status does not disable or substitute the current record",async()=>{
  const {get,check,visit} = page();
  for (const [state,status] of [["corrected",200],["unknown",404],["unavailable",503]]) {
    await check(old)(state==="corrected" ? correction() : Response.json({ref:old,state},{status,headers}));
    assert.equal(get("ref"),undefined);
    assert.equal(typeof get("replacement")?.onclick,state==="corrected"?"function":"undefined");
    visit(first);
    assert.ok(get("ref").value.includes(first));
    assert.equal(get("all").disabled,false);
  }
});

for (const [state,status] of [["hold",503],["withdrawn",410]]) {
  test(state+" supersedes cached checks and late corrections for the entire source",async()=>{
    const {get,check,visit} = page();
    await check(first)(current(first));
    assert.ok(get("ref").value.includes(first));
    const late = check(old);
    await check(second)(Response.json({ref:second,state},{status,headers}));
    await late(correction());
    for (const ref of [first,second,old]) {
      visit(ref);
      assert.equal(get("notice").hidden,false);
      assert.equal(get("ref"),undefined);
      assert.equal(get("replacement"),undefined);
      assert.ok(!get("check") || get("check").disabled);
    }
    assert.equal(get("all").disabled,true);
    await check(other)(current(other));
    assert.ok(get("ref").value.includes(other));
  });
}

test("session loss clears every source and survives a late success and navigation",async t=>{
  for (const [name,response] of [
    ["unauthorized",new Response(null,{status:401})],
    ["forbidden",Response.json({error:"private_read_unavailable"},{status:403,headers})],
    ["unbound reader",Response.json({error:"private_read_unavailable"},{status:404,headers})],
    ["sign-in redirect",{type:"opaqueredirect",status:0,ok:false}],
    ["unmarked success",Response.json({ref:other,state:"current"})]
  ]) await t.test(name,async()=>{
    const {get,check,visit} = page();
    const late = check(first);
    await check(other)(response);
    function cleared() {
      for (const id of ["data","updates"]) assert.equal(get(id).textContent,"");
      for (const id of ["check","ref","copy","slice"]) assert.equal(get(id),undefined);
      for (const id of ["all","brand","lang"]) assert.equal(get(id).disabled,true);
      assert.equal(get("notice").hidden,false);
    }
    cleared();
    await late(current(first));
    visit(first);
    cleared();
  });
});
