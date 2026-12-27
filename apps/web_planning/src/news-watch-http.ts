import { publicStyle } from './public-style';
import { authorizeSharedHome, csrfCookie, csrfToken, emailApplicantMode, login, requireCsrf,
  type Environment, type Principal } from './access';
import { fail } from './contract';
import { requestText } from './request-json';
import { inboxPath, enabled, writable, queue, decide, type Reviewer } from './news-watch-queue';
import { inboxPage } from './news-watch-inbox';
import script from './news-watch-inbox.js.txt?raw';
import css from './news-watch-inbox.css.txt?raw';

// The allowlist contains verified account digests or stable participant IDs.
// A display name, client role or current registration name grants no access.
export function listed(env:Environment, id:string) {
  const list=env.NEWS_WATCH_REVIEWERS?.split(',') ?? [];
  return list.length<=32 && list.every(value=>/^(sha256:[0-9a-f]{64}|[0-9a-f]{32})$/.test(value)) && list.includes(id);
}

export async function readDecision(request:Request) {
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json') fail('json_required',415);
  const text=await requestText(request,16_384);
  let input:unknown;
  try { input=JSON.parse(text); } catch { fail('invalid_body',400); }
  // Count string tokens on either side of normalization so duplicate keys
  // cannot silently overwrite a sibling, including escaped member names.
  const strings=(s:string)=>s.match(/"(?:[^"\\]|\\.)*"/g)?.length;
  if (strings(text)!==strings(JSON.stringify(input))) fail('duplicate_field',400);
  return input;
}

export async function newsWatchInboxResponse(request:Request,env:Environment,principal:Principal,
  url:URL,base:Record<string,string>) {
  const path=url.pathname;
  const api=path===inboxPath+'.json';
  if (!api && ![inboxPath,inboxPath+'.css',inboxPath+'.js'].includes(path)) return;
  const owner=principal.ingress==='cloudflare-access';
  if (!enabled(env) || !owner && (principal.ingress!=='public-recipient'||!emailApplicantMode(env)))
    fail('not_found',404);
  if (owner && login(principal.login)!==login(env.OWNER_EMAIL)) fail('scope_denied',403);
  if (request.headers.has('authorization') || request.headers.has('x-web-planning-project')) fail('scope_denied',403);
  const read=request.method==='GET';
  if (!read && !(api && request.method==='POST')) fail('method_not_allowed',405);
  if (url.search && !(read && (api || path===inboxPath))) fail('invalid_queue_query',400);
  const {DB,principalHash}=authorizeSharedHome(request,env,principal);
  // The publisher's recipient login must not reserve a pair that only the
  // very same account can release, or act as its own independent reviewer.
  const reserved=!owner && login(principal.login)===login(env.OWNER_EMAIL);
  const role=owner?'publisher':!reserved && listed(env,principalHash)?'reviewer':'contributor';
  const user:Reviewer={DB,actor:principalHash,workspace:env.WORKSPACE_ID,role,write:writable(env) && !reserved};
  const binding={env,principalHash,operation:'news-watch' as const,local:false as const};
  if (!read) {
    requireCsrf(binding,request);
    return Response.json(await decide(user,await readDecision(request)),{headers:base});
  }
  const content=(body:string,type:string)=>new Response(body,{headers:{...base,'Content-Type':type+'; charset=utf-8'}});
  if (path===inboxPath+'.css') return content(publicStyle+css,'text/css');
  if (path===inboxPath+'.js') return content(script,'text/javascript');
  if (!api) return content(inboxPage(owner),'text/html');
  const csrf=csrfToken(binding,request);
  const view=await queue(user,url.searchParams);
  return Response.json({...view,csrf},{headers:{...base,'Set-Cookie':csrfCookie(binding,csrf)}});
}
