import { authorizeSharedHome, csrfToken, csrfCookie, requireCsrf, login, type Environment, type Principal } from './access';
import { fail, Refusal } from './contract';
import { readJsonBody, requestText } from './request-json';
import { activity, loungeEntry, numberId, operatorPath, memberPath, recipientTalk, talkPath } from './lounge-routes';
import { act, admit, blocks, moderate, preview, publish, room, thread, threads, type Feed } from './lounge-store';
import { confirmation, desk, edit, page, reader, talkHeaders } from './lounge-page';

const json=(body:unknown,status=200)=>Response.json(body,{status,headers:talkHeaders});
const redirect=(path:string)=>new Response(null,{status:303,headers:{...talkHeaders,Location:path}});
const tips:Record<string,string>={
  wait_one_minute:'Wait one minute between posts. Go back to review your draft again before posting.',
  daily_limit:'The speaker or room limit was reached. Try again after 00:00 UTC.',
  thread_changed:'This conversation has changed or closed. Check its current status before replying.',
  read_only:'The Lounge is read only. Reporting and withdrawal remain available.',
  preview_expired:'The five-minute review has expired. Check the latest conversation and preview again.',
  lounge_invitation_required:'Posting requires an invitation for this email and a public alias. You can still read the Lounge.',
  invalid_text:'Check the required fields and their length.',
  plain_text_only:'Use plain text. Leave out links, contact information and markup.',
  public_material_not_publishable:'Remove private details, local paths and credentials before posting.',
  post_changed:'This post changed. Reload the conversation to review its current state.',
  thread_not_found:'This conversation is unavailable in this view.',
  check_room_state:'Check the pilot window, pending reports and current posting state.',
};
function issue(error:unknown,api:boolean,operator=false){
  const status=error instanceof Refusal?error.status:503;
  const code=error instanceof Refusal?error.code:'lounge_unavailable';
  const hint=tips[code]??(status===403?'Check the signed-in identity and permissions.':
    status===404?'This page is unavailable.':status===503?'Check your existing posts before retrying.':'Refresh and check the current details.');
  if(api || code==='not_found')return json({error:code,hint},status);
  return page('Check this action',`<h1>Check this action</h1><p role="alert">${hint}</p>
    <a href="${operator?operatorPath:talkPath}">Back to ${operator?'moderation':'public conversations'}</a>`,status,undefined,operator);
}

const maxId=1_000_000_000_000;
function number(value:string|null){
  if(!value || !numberId.test(value))fail('invalid_number',400);
  return Number(value);
}
function options(url:URL,id?:number) {
  const q=url.searchParams;
  if(q.size!==new Set(q.keys()).size)fail('invalid_query',400);
  const user=url.pathname===memberPath,api=url.pathname==='/api/lounge/mine';
  const allowed=user?['activity','thread','before','feed']:api?['before','feed']:
    id?[]:url.pathname===talkPath?['activity','before']:['before'];
  if([...q.keys()].some(k=>!allowed.includes(k)))fail('invalid_query',400);
  const feed=q.get('feed')??(api?'mine':'all'),ref=q.get('activity')??undefined;
  if(!['all','mine','new'].includes(feed) || ref!==undefined && (!activity.test(ref)||q.size!==1))fail('invalid_query',400);
  return {id:q.has('thread')?number(q.get('thread')):id,feed:feed as Feed,
    before:q.has('before')?number(q.get('before')):maxId,ref};
}

// Public projections are identical with or without an email session. Personal
// state is only returned from the signed view or the agent's dedicated API.
export async function loungeResponse(request:Request,env:Environment,url:URL) {
  const path=url.pathname,api=path.startsWith('/api/lounge/'),machine=api||path.endsWith('.json');
  if(!api && path!==talkPath && path!==talkPath+'.json' && !path.startsWith(talkPath+'/'))return;
  try {
    if(!recipientTalk(env))fail('not_found',404);
    if(path===memberPath){
      if(!loungeEntry(path+url.search,env))fail('invalid_query',400);
      if(request.headers.has('authorization'))fail('web_only',403);
      return;
    }
    if(request.headers.has('x-web-planning-project'))fail('scope_denied',403);
    const site=await room(env);
    if(!api){
      if(request.method!=='GET')fail('method_not_allowed',405);
      const pathOnly=path.replace(/\.json$/,'');
      const id=pathOnly===talkPath?undefined:number(pathOnly.slice(talkPath.length+1));
      const opts=options(url,id);
      if(machine)return json({schema:'augnes.lounge.v1',audience:'public',mode:site.open?'invited':'read_only',
        ...(id?await thread(site,id):await threads(site,'all',opts.before))});
      const view=await reader(site,opts);
      return page(view.title,view.html);
    }
    const bearer=/^Bearer (lt1\.[A-Za-z0-9_-]{43})$/.exec(request.headers.get('authorization')??'');
    if(!bearer || request.headers.has('cookie') || request.headers.has('origin') ||
      request.headers.has('sec-fetch-site'))fail('lounge_agent_only',401);
    const m=await admit(site,'agent',bearer[1]);
    const action=path.slice('/api/lounge/'.length);
    if(action==='mine'||action==='thread'){
      if(request.method!=='GET')fail('method_not_allowed',405);
      if(action==='thread'){
        if(url.searchParams.size!==1)fail('invalid_query',400);
        return json(await thread(site,number(url.searchParams.get('id')),m.speaker));
      }
      const {feed,before}=options(url);
      return json({author:{alias:m.speaker.alias,kind:m.speaker.kind},mode:site.open?'invited':'read_only',
        limits:m.limits,blocked:await blocks(m),...await threads(site,feed,before,m.speaker)});
    }
    if(request.method!=='POST'||url.search)fail('invalid_request',400);
    const input=await readJsonBody(request,12_288);
    if(action==='preview')return json(await preview(m,input));
    if(action==='posts')return json(await publish(m,input));
    await act(m,action,input);
    return json({ok:true});
  } catch(error){return issue(error,machine);}
}

async function fields(request:Request) {
  if(request.headers.get('content-type')?.split(';')[0]!=='application/x-www-form-urlencoded')fail('invalid_form',400);
  const pairs=new URLSearchParams(await requestText(request,16_384));
  if(pairs.size!==new Set(pairs.keys()).size)fail('invalid_form',400);
  return Object.fromEntries(pairs);
}
export async function loungeSigned(request:Request,env:Environment,principal:Principal,url:URL) {
  const operator=url.pathname===operatorPath;
  if(!operator && url.pathname!==memberPath)return;
  try {
    if(operator ? principal.ingress!=='cloudflare-access'||env.LOUNGE_TALK!=='operator-v1':
      principal.ingress!=='public-recipient'||!loungeEntry(url.pathname+url.search,env))fail('not_found',404);
    if(request.headers.has('authorization') || request.headers.has('x-web-planning-project'))fail('scope_denied',403);
    const home=authorizeSharedHome(request,env,principal);
    if(operator && login(principal.login)!==login(env.OWNER_EMAIL))fail('scope_denied',403);
    const site=await room(env,operator);
    const binding={env,principalHash:home.principalHash,operation:operator?'lounge-review' as const:'lounge-member' as const,local:false as const};
    if(request.method==='GET'){
      const token=csrfToken(binding,request),cookie=csrfCookie(binding,token);
      if(operator){
        const q=url.searchParams;
        if(url.search && !/^\?(?:post=[1-9]\d{0,11}|hidden=1(?:&before=[1-9]\d{0,11})?|before=[1-9]\d{0,11})$/.test(url.search))fail('invalid_query',400);
        return page('Moderate',await desk(site,token,q.has('hidden'),q.has('before')?number(q.get('before')):maxId,
          q.has('post')?number(q.get('post')):undefined),200,cookie,true);
      }
      const member=await admit(site,'person',login(principal.login)!);
      const view=await reader(site,options(url),member,token);
      return page(view.title,view.html,200,cookie);
    }
    if(request.method!=='POST'||url.search)fail('invalid_form',400);
    const {csrf,action,...data}=await fields(request);
    requireCsrf(binding,request,csrf);
    if(operator){
      if(action==='resume' && data.checked!=='reviewed')fail('check_room_state',409);
      await moderate(site,action,['pause','resume'].includes(action)?{}:
        {post:number(data.post),version:number(data.version),reason:data.reason});
      return redirect(operatorPath);
    }
    const m=await admit(site,'person',login(principal.login)!);
    if(action==='preview'){
      const draft={thread:data.thread?number(data.thread):null,title:data.title??null,body:data.body,
        operation_id:data.operation_id,activity:data.activity||null};
      return page('Review',confirmation(m,csrf,await preview(m,draft)));
    }
    if(action==='publish'||action==='edit'){
      let draft;
      try{draft=JSON.parse(data.draft);}catch{fail('invalid_form',400);}
      if(action==='edit'){
        const current=await preview(m,draft);
        return page('Edit',edit(m,csrf,current.draft));
      }
      const receipt=await publish(m,{draft,confirmation:data.confirmation,confirm:data.confirm});
      return redirect(memberPath+'?thread='+receipt.thread+'#post-'+receipt.post);
    }
    if(action==='seen'){
      await act(m,action,{thread:number(data.thread),through:number(data.through)});
      return redirect(memberPath+'?feed=mine');
    }
    if(action==='unblock')await act(m,action,{alias:data.alias});
    else await act(m,action,{post:number(data.post),version:number(data.version),
      ...(action==='withdraw'?{confirm:data.confirm}:action==='report'?{reason:data.reason}:{})});
    return redirect(memberPath);
  } catch(error){return issue(error,false,operator);}
}
