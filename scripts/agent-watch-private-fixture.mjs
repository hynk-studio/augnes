// Local owner Worker test harness. No production binding or HTTP server.
import {createHash,randomUUID} from "node:crypto";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import path from "node:path";
import {bundleWebPlanning,webRoot} from "./build-web-planning.mjs";

export const sha = text => createHash("sha256").update(text).digest("hex");
export const encode = obj => JSON.stringify(obj,(_,v) =>
  v && typeof v === "object" && !Array.isArray(v) ?
    Object.fromEntries(Object.keys(v).sort().map(key => [key,v[key]])) : v);
export const root = "/private/agent-watch";
const origin = "https://watch.invalid";
let worker;
export async function fixture() {
  if (!worker) {
    const {code} = await bundleWebPlanning(path.join(webRoot,"src/cloudflare-worker.ts"));
    worker = (await import("data:text/javascript;base64,"+Buffer.from(code).toString("base64"))).default;
  }
  const sql = new DatabaseSync(":memory:");
  const owner = "owner@example.test", aud = "a".repeat(64);
  const reads = [], data = new Map(), workspace_id = randomUUID(), project_id = randomUUID();
  const review = {
    visibility:"private",workspace_id,project_id,owner_hash:"sha256:"+sha(owner),sources:{},
    async read(source,digest) {
      reads.push(source);
      return data.get(source+":"+digest) ?? null;
    }
  };
  const env = {
    ACCESS_AUDIENCE:aud,APP_ORIGIN:origin,OWNER_EMAIL:owner,WORKSPACE_ID:workspace_id,
    PROJECT_ID:project_id,AUTHOR_REF:randomUUID(),REQUEST_SECRET:randomUUID(),AGENT_WATCH_REVIEW:review,
    DB:{prepare:query => ({all:async()=>({results:sql.prepare(query).all()})})}
  };
  try {
    const read = file => readFileSync(path.join(webRoot,"drizzle",file),"utf8");
    for (const {tag} of JSON.parse(read("meta/_journal.json")).entries) sql.exec(read(tag+".sql"));
    sql.prepare("INSERT INTO web_planning_workspace(singleton,workspace_id,project_id,author_ref,owner_login_hash) VALUES(1,?,?,?,?)")
      .run(workspace_id,project_id,env.AUTHOR_REF,review.owner_hash);
    sql.exec("PRAGMA query_only=ON");
  } catch (err) { sql.close(); throw err; }

  function include(source,observation,corrections={}) {
    const text = encode(observation), sha256 = sha(text);
    data.set(source+":"+sha256,text);
    review.sources[source] = {state:"include",sha256,corrections};
  }
  function visit(suffix="",{email=owner,audience=aud,headers={},method="GET",host=origin}={}) {
    const ctx = email === null ? {} : {access:{aud:audience,getIdentity:async()=>({email})}};
    return worker.fetch(new Request(host+root+suffix,{method,headers}),env,ctx);
  }
  return {env,review,reads,include,visit,close:()=>sql.close()};
}
