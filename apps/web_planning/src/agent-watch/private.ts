import { createHash } from "node:crypto";
import { authorize, editorIdentity, type Environment, type Principal } from "../access";
import { canonical, Refusal } from "../contract";
import { changes, index, load, reference, sources, type PrivateReview } from "./snapshot";
import shell from "./shell.txt?raw";
import style from "./style.txt?raw";
import sky from "./sky.txt?raw";
import reader from "./reader.txt?raw";

// Only the owner Worker imports this reader. There is no production binding,
// public directory registration, storage mutation or fetch to a publisher.
export interface PrivateEnvironment extends Environment { AGENT_WATCH_REVIEW?:PrivateReview }
const root = "/private/agent-watch";
const script = createHash("sha256").update(reader).digest("base64");
const policy = "default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; "+
  "connect-src 'self'; style-src 'unsafe-inline'; script-src 'sha256-"+script+"'";
const template = shell.replace("@@lang@@","en").replace("@@style@@",()=>style)
  .replace("@@sky@@",()=>sky).replace("@@script@@",()=>reader);
const guide = {
  visibility:"private", review:"Private register only. No live publisher checks.",
  html:root, index:root+".json", reference:"Use the full point.ref, including colons. A held comparison has no ref.",
  original:"point.citation and point.check describe the source archive. Use point.ref for this reader.",
  world:"Count returns after a gap with counts.returned over return_eligible. Consecutive choices use counts.reselected over counts.eligible. The chart shows counts.opened over counts.offered.",
  changes:root+"/changes/{source}.json", sources,
  comparison:"Periods are relative to the selected baseline. Backfill can reflect newly visible older records. Only explicit links are corrections. A missing row is not a withdrawal.",
  evidence:root+"/v/{ref}.json", status:root+"/check/{ref}.json",
  reuse:"Recheck before citing. A corrected reference requires an explicit new read. Never substitute a different record."
};

export async function privateWatch(request:Request, env:PrivateEnvironment, principal:Principal) {
  const url = new URL(request.url), path = url.pathname;
  if (path !== root && path !== root+".json" && !path.startsWith(root+"/")) return null;
  function send(status:number, body:string, html=false) {
    return new Response(request.method === "HEAD" ? null : body,{status,headers:{
      "Content-Type":(html ? "text/html" : "application/json")+"; charset=utf-8",
      "Cache-Control":"private, no-store", "Content-Security-Policy":policy,
      "Referrer-Policy":"no-referrer", "X-Robots-Tag":"noindex, nofollow, noarchive",
      "X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin",
      ...(status === 405 ? {Allow:"GET, HEAD"} : {}),
      ...(status === 200 ? {Link:'<'+root+'/guide.json>; rel="describedby", <'+root+'.json>; rel="alternate"; type="application/json"'} : {})
    }});
  }
  const error = (status:number) => send(status,canonical({error:"private_read_unavailable"}));
  if (!env.AGENT_WATCH_REVIEW) return error(404);
  if (!["GET","HEAD"].includes(request.method)) return error(405);
  if (principal.ingress !== "cloudflare-access" || principal.localFixture ||
      url.search || request.headers.has("x-web-planning-project")) return error(403);
  try {
    const access = await authorize(request,env,principal);
    editorIdentity(access);
    const review = env.AGENT_WATCH_REVIEW;
    if (review.visibility !== "private" || access.project_id !== env.PROJECT_ID ||
        review.workspace_id !== access.workspace_id || review.project_id !== access.project_id ||
        review.owner_hash !== access.principalHash) return error(403);
    if (path === root+"/guide.json") return send(200,canonical(guide));
    if (path === root || path === root+".json") {
      const {doc,updates} = await index(review,path === root);
      if (path !== root) return send(200,doc);
      return send(200,template.replace(/@@(doc|updates)@@/g,(_,name) =>
        (name === "doc" ? doc : updates).replaceAll("<","\\u003c")),true);
    }
    const selected = sources.find(s => path === root+"/changes/"+s+".json");
    if (selected) {
      const delta = await changes(review,selected,await load(review,selected));
      const status = delta.state === "compared" ? 200 : delta.state === "no_baseline" ? 404 :
        delta.state === "withdrawn" ? 410 : 503;
      return send(status,canonical(delta));
    }
    const route = /^\/(v|check)\/([^/]+)\.json$/.exec(path.slice(root.length));
    if (!route) return error(404);
    const [,action,ref] = route;
    const match = reference.exec(ref);
    const source = sources.find(s => s === match?.[1]);
    if (!source) return error(404);
    const record = await load(review,source);
    if (record.state !== "included")
      return send(record.state === "withdrawn" ? 410 : 503,canonical({ref,state:record.state}));
    const frame = record.frames.get(ref);
    if (frame) return send(200,canonical(action === "v" ? frame : {ref,state:"current"}));
    const replacement = record.corrections.get(ref);
    if (replacement) return send(action === "check" ? 200 : 409,canonical({ref,state:"corrected",replacement}));
    return send(404,canonical({ref,state:"unknown"}));
  } catch (cause) {
    return error(cause instanceof Refusal && cause.status === 403 ? 403 : 503);
  }
}
