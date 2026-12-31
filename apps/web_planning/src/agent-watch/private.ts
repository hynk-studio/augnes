import { createHash } from "node:crypto";
import { authorize, editorIdentity, type Access, type Environment, type Principal } from "../access";
import { grantProblem, supportReuse, type SupportGrant } from "./support-reuse";
import { paused } from "../news-watch-recheck";
import { canonical, Refusal } from "../contract";
import { changes, correction, index, load, reference, sources, type PrivateReview } from "./snapshot";
import shell from "./shell.txt?raw";
import style from "./style.txt?raw";
import sky from "./sky.txt?raw";
import reader from "./reader.txt?raw";

// Only the owner Worker imports this reader. There is no production binding,
// public directory registration, storage mutation or fetch to a publisher.
type OwnerReview = PrivateReview & { support_reuse?:SupportGrant };
type Register = Omit<OwnerReview,"read">;
interface StoredReview {
  register:Register;
  store:{get(key:string, signal:AbortSignal, maxBytes:number):Promise<Uint8Array|null>};
}
export interface PrivateEnvironment extends Environment {
  AGENT_WATCH_REVIEW?:OwnerReview | StoredReview;
}

// loadPin supplies a known source and an explicitly granted digest. No key,
// filename or previous-edition permission comes from the request.
function connect({register,store}:StoredReview):PrivateReview {
  return {...register,async read(source,pin,signal){
    // At most three UTF-8 bytes per UTF-16 code unit in the snapshot limit.
    const maxBytes=3_000_000;
    const bytes=await store.get(source+"-"+pin+".json",signal,maxBytes);
    if (!bytes || signal.aborted || bytes.byteLength>maxBytes) return null;
    // Retain any BOM so the original bytes, including an unexpected prefix,
    // must match both the reviewed digest and canonical JSON.
    return new TextDecoder("utf-8",{fatal:true,ignoreBOM:true}).decode(bytes);
  }};
}
// Optional, owner-only projection for one fixed comparison. An ordinary
// register grants no project linkage. Private routes keep their own guards.
export async function checkOwnerShares(env:PrivateEnvironment, principal:Principal, access:Access) {
  const closed = () => paused('unlinked');
  const config = env.AGENT_WATCH_REVIEW;
  if (!config || typeof config !== 'object' || principal.ingress !== 'cloudflare-access' ||
      principal.localFixture || access.local || access.project_id !== env.PROJECT_ID) return closed;
  editorIdentity(access);
  const register = 'register' in config ? config.register : config;
  const grant = register?.support_reuse;
  if (!grant) return closed;
  const allowed = () => env.AGENT_WATCH_REVIEW === config &&
    ('register' in config ? config.register : config) === register &&
    register.visibility === 'private' && register.workspace_id === access.workspace_id &&
    register.project_id === access.project_id && register.owner_hash === access.principalHash &&
    register.support_reuse === grant;
  if (!allowed()) return closed;
  try {
    const selection = () => canonical([grant, register.sources?.api ?? null]);
    const before = selection();
    const review = 'register' in config ? connect(config) : config;
    const stillAllowed = () => allowed() && selection() === before;
    const result = await supportReuse({...review,async read(source,pin,signal) {
      if (!stillAllowed() || grantProblem(grant)) return null;
      return review.read(source,pin,signal);
    }},grant);
    // The project head is checked after storage reads. Never return a
    // delayed projection after a disconnection, grant change or expiry.
    return () => {
      if (!stillAllowed()) return closed();
      const problem = grantProblem(grant);
      return problem ? paused(problem) : result;
    };
  } catch { return () => paused('unavailable'); }
}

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
  api:"For a given topic and period, both shares use the same sample. The denominators are the full sample (sample) and the total across published topics (topics). Changing the denominator can reverse the direction. Neither share reveals changes in request counts or autonomous choices.",
  world:"These are invited AI conversations in a simulated newsroom. Spontaneous visits and external behaviour were not measured. Count returns after a gap with counts.returned over return_eligible. Consecutive choices use counts.reselected over counts.eligible. The chart shows counts.opened over counts.offered.",
  changes:root+"/changes/{source}.json", sources,
  comparison:"Periods are relative to the selected baseline. Backfill can reflect newly visible older records. Corrections require an explicit link and a separately allowed prior observation with matching scope. A missing row is not a withdrawal.",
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
      "X-Web-Planning-Response":"1",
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
    const config = env.AGENT_WATCH_REVIEW;
    if (typeof config !== "object") return error(403);
    const register = "register" in config ? config.register : config;
    if (register?.visibility !== "private" || access.project_id !== env.PROJECT_ID ||
        register.workspace_id !== access.workspace_id || register.project_id !== access.project_id ||
        register.owner_hash !== access.principalHash) return error(403);
    const review = "register" in config ? connect(config) : config;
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
    const replacement = await correction(review,source,record,ref);
    if (replacement === undefined) return send(503,canonical({ref,state:"unavailable"}));
    if (replacement) return send(action === "check" ? 200 : 409,canonical({ref,state:"corrected",replacement}));
    return send(404,canonical({ref,state:"unknown"}));
  } catch (cause) {
    return error(cause instanceof Refusal && cause.status === 403 ? 403 : 503);
  }
}
