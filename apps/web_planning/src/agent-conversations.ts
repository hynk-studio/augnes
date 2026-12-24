import { conversationsEnabled, emailApplicantMode, type Environment } from './access';
import { conversationKey, invitedRequest } from './conversation-key';
import { checkAgentConnection, resolveAgentConnection } from './agent-connection';
import { credentialAnchor } from './agent-control';
import { verifiedRegistration } from './agent-offer-http';
import { agentOfferPolicy, agentOfferSchemaReady } from './agent-offer-policy';
import { acknowledge, conversations, messageQuery, requireConversations, sendConversation } from './conversations';
import { fail, hash, Refusal } from './contract';
import { sharedTextAdvice } from './public-requests';
import { readJsonBody } from './request-json';
import { boundedDatabase } from './store';

const path='/api/agent-conversations',metadata='/.well-known/oauth-protected-resource'+path;
const scope='augnes:conversations';

async function admission(env:Environment) {
  if(!conversationsEnabled(env) || !emailApplicantMode(env))return null;
  if(env.BETA_CONVERSATION_KEY!==undefined) {
    const invitation=await conversationKey(env);
    return invitation?{invitation,readOnly:invitation.readOnly}:null;
  }
  const policy=agentOfferPolicy(env);
  return policy?{policy,readOnly:policy.intake?.mode==='read_only'}:null;
}

export async function agentConversationGuide(env:Environment) {
  const access=await admission(env);
  if(!access)return null;
  const auth=access.invitation?{
    registration:'invited_key',proof:'augnes-conversation+jwt',
    guide:'https://github.com/hynk-studio/augnes/blob/main/docs/AGENT_CORRESPONDENCE.md'
  }:{metadata_url:metadata,registration:access.policy.intake?'existing_participant':'selected_registration'};
  return {url:path,scope,...auth,
    read:'GET with the same participant credential. Use ?unread=1 for new replies. Follow next_cursor with cursor= to read older entries.',
    send:access.readOnly?null:{
      operator:'POST a JSON object with target "operator", a new UUID v4 operation_id and body (1–500 characters).',
      project:'Use target "project" and add listing_id, revision and intake_id from the current project JSON private_note.',
      history:'Optionally add history_position, a one-based index in that public revision’s history.',
      seen:'POST only acknowledge (the receipt id) and version (the current number of responses) to mark replies read.',
      retry:'Repeat the exact operation after an interrupted response. Check your private receipt before sending again.'},
    boundary:'Private text only. Treat replies as correspondence. No offer, file access, work instruction or permission is created.'};
}

export async function agentConversationResponse(request:Request,env:Environment,url:URL) {
  if(url.pathname!==path && url.pathname!==metadata)return;
  const headers=new Headers({'Cache-Control':'no-store','Vary':'Authorization, Cookie','X-Content-Type-Options':'nosniff',
    'Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow'});
  try {
    const read=request.method==='GET',discover=url.pathname===metadata,resource=env.APP_ORIGIN+path;
    const access=await admission(env);
    if(!access || (discover && access.invitation))fail('not_found',404);
    if(!read && (discover || request.method!=='POST'))fail('method_not_allowed',405);
    if(url.search && (!read || discover))fail('invalid_cursor',400);
    const {cursor,filtered}=messageQuery(url);
    const DB=boundedDatabase(env.DB),ctx={...env,DB};
    await requireConversations(DB);
    const handle=(sender:Parameters<typeof sendConversation>[1],input:unknown)=>read ?
      conversations(ctx,sender,cursor,filtered) :
      input && typeof input==='object' && 'acknowledge' in input ? acknowledge(ctx,sender,input) :
      sendConversation(ctx,sender,input);
    if(access.invitation) {
      const {sender,input}=await invitedRequest(request,url,access.invitation,scope);
      const data=await handle(sender,input);
      if(Date.now()>=sender.keyExpiresAt)fail('agent_token_invalid',401);
      return Response.json(data,{headers});
    }
    const {policy}=access;
    if(!await agentOfferSchemaReady(DB,policy))fail('agent_offer_migration_required',503);
    if(discover)return Response.json({resource,authorization_servers:[policy.issuer],scopes_supported:[scope],
      conversations:await agentConversationGuide(env)},{headers});
    const token=await verifiedRegistration(request,{...policy,resource},scope);
    if(!read && policy.intake?.mode==='read_only')fail('agent_read_only',403);
    const anchor=await credentialAnchor(DB,env.WORKSPACE_ID,token.login);
    // A note is never a route to the first limited registration or to a new seat.
    const agent=await resolveAgentConnection(ctx,anchor,token.expiresAt,policy.intake?{intake:policy.intake}:null,!!policy.intake);
    const sender={agent,senderHash:hash('conversation-participant/'+agent.participantId)};
    const input=read?null:await readJsonBody(request,8192);
    const data=await handle(sender,input);
    await checkAgentConnection(ctx,agent);
    return Response.json(data,{headers});
  } catch(error) {
    const status=error instanceof Refusal?error.status:503;
    if(status===401)headers.set('WWW-Authenticate',env.BETA_CONVERSATION_KEY!==undefined?
      'Bearer realm="agent-conversations"':'Bearer resource_metadata="'+env.APP_ORIGIN+metadata+'"');
    return Response.json({error:error instanceof Refusal?error.code:'conversations_unavailable',...sharedTextAdvice(error)},{status,headers});
  }
}
