import { authorize, authorizeSharedHome, conversationsEnabled, csrfCookie, csrfToken, emailApplicantMode,
  login, noteDestination, noteProject, operatorInboxEnabled, requireCsrf, signoutPath, type Environment, type Principal } from './access';
import { acknowledge, conversations, messageQuery, noteSource, noteSettings, privateNote, requireConversations, respond, sendConversation, setNoteIntake } from './conversations';
import { compose, conversationPage, inbox } from './conversation-page';
import { exact, fail, Refusal } from './contract';
import { requestText } from './request-json';

async function submission(request:Request) {
  if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/x-www-form-urlencoded')fail('invalid_form',415);
  const values=new URLSearchParams(await requestText(request,8192));
  if(values.size!==new Set(values.keys()).size)fail('invalid_form');
  return Object.fromEntries(values);
}

export async function conversationResponse(request:Request,env:Environment,principal:Principal,url:URL,base:Record<string,string>) {
  const path=url.pathname,projectId=noteProject(path),note=noteDestination(path);
  const operator=path==='/operator-inbox',suggest=path==='/conversations/suggest',sent=path==='/conversations';
  if(!operator && !projectId && !suggest && !note && !sent)return;
  const recipient=principal.ingress==='public-recipient',privateOwner=principal.ingress==='cloudflare-access';
  const enabled=operator?operatorInboxEnabled(env):conversationsEnabled(env);
  if(!enabled || (recipient && !emailApplicantMode(env)) ||
    (operator ? !privateOwner : projectId ? !privateOwner && !recipient : !recipient))fail('not_found',404);
  if(operator && login(principal.login)!==login(env.OWNER_EMAIL))fail('scope_denied',403);
  if(request.headers.has('authorization') || request.headers.has('x-web-planning-project'))fail('scope_denied',403);
  const read=request.method==='GET';
  if(url.search && (note || suggest))fail('invalid_cursor',400);
  const {cursor,filtered}=messageQuery(url,!sent);
  if(!read && request.method!=='POST')fail('method_not_allowed',405);
  const owner=projectId?await authorize(request,env,principal):null;
  if(owner && (owner.project_id!==projectId || owner.recipientHash || owner.projectEntry || owner.principalHash!==owner.ownerHash))fail('scope_denied',403);
  const {DB,principalHash}=owner??authorizeSharedHome(request,env,principal);
  const ctx={...env,DB},binding={env,principalHash,operation:'conversations' as const,local:false as const};
  const review=operator || projectId ? {reviewerHash:principalHash,projectId}:null;
  const sender={senderHash:principalHash};
  const headers={...base,'Referrer-Policy':'same-origin','Content-Type':'text/html; charset=utf-8'};
  const back=owner?'/project-listing/'+owner.project_id:'/';
  const render=(title:string,content:string)=>conversationPage(title,content,signoutPath(principal),back);
  const redirect=(Location:string)=>new Response(null,{status:303,headers:{...base,Location}});
  try {
    await requireConversations(DB);
    if(!read) {
      const fields=await submission(request);
      requireCsrf(binding,request,fields.csrf);
      if(review) {
        if(fields.action==='respond') {
          exact(fields,'action,csrf,id,status,body,version');
          if(!/^[0-7]$/.test(fields.version))fail('invalid_form');
          await respond(ctx,review,fields.id,Number(fields.version),fields.status,fields.body);
          return redirect(filtered?path+url.search:path+url.search+'#message-'+fields.id);
        }
        exact(fields,'action,csrf,listing_id,revision,previous');
        if(!owner || !['open-notes','close-notes'].includes(fields.action))fail('invalid_form');
        await setNoteIntake(owner,fields.action==='open-notes',fields.listing_id,Number(fields.revision),fields.previous);
        return redirect(path);
      }
      if(sent) {
        exact(fields,'action,csrf,id,version');
        if(fields.action!=='read' || !/^[1-8]$/.test(fields.version))fail('invalid_form');
        await acknowledge(ctx,sender,{acknowledge:fields.id,version:Number(fields.version)});
        return redirect(filtered?path+url.search:path+url.search+'#message-'+fields.id);
      }
      exact(fields,'action,csrf,operation_id,body'+(note?',intake_id':'')+(note && 'history_position' in fields?',history_position':''));
      if(fields.action!==(note?'send-note':'send-suggestion'))fail('invalid_form');
      const destination=note?{target:'project',...note,intake_id:fields.intake_id,
        ...(fields.history_position?{history_position:Number(fields.history_position)}:{})}:{target:'operator'};
      const item=await sendConversation(ctx,sender,{...destination,body:fields.body,operation_id:fields.operation_id});
      return redirect('/conversations#message-'+item.id);
    }
    const token=csrfToken(binding,request);
    let page:string;
    if(note) {
      const intake=await privateNote(ctx,note.listing_id,note.revision);
      if(!intake)fail('intake_changed',409);
      const source=await noteSource(ctx,note.listing_id,note.revision);
      page=render('Leave a note',compose(token,{...intake,...source}));
    } else if(suggest)page=render('Suggest to Augnes',compose(token));
    else {
      const settings=owner?await noteSettings(owner):undefined;
      const list=await conversations(ctx,review??sender,cursor,filtered);
      page=render(operator?'Operator inbox':owner?'Project notes':'My conversations',inbox(token,list,!!review,filtered,settings));
    }
    return new Response(page,{headers:{...headers,'Set-Cookie':csrfCookie(binding,token)}});
  } catch(error) {
    if(!(error instanceof Refusal) || ![409,422,429,503].includes(error.status))throw error;
    const message=error.status===409?'The listing, intake or conversation has changed. Check the latest version before trying again.':
      error.status===429?'The daily message limit has been reached. Try again after midnight UTC.':
      error.status===503?'Conversations are temporarily unavailable.':
      'Check the fields. Use 1–500 characters without contact details, local paths or credentials.';
    const destination=note?'/public-projects/'+note.listing_id:path;
    return new Response(render('Check this conversation',`<p role="alert">${message}</p><a href="${destination}">Check the latest page</a>`),
      {status:error.status,headers});
  }
}
