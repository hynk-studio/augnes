import { base64url, calculateJwkThumbprint, importJWK, jwtVerify } from 'jose';
import type { Environment } from './access';
import { canonical, exact, fail, hash, UUID } from './contract';
import { publicOrigin } from './recipient-origins';
import { readJsonBody } from './request-json';

const type = 'augnes-conversation+jwt';
const coordinate = (v:unknown) => typeof v==='string' && /^[\w-]{43}$/.test(v) && base64url.encode(base64url.decode(v))===v;

// One explicit, short invitation. It cannot add to a suspended registration
// policy, open a second ingress or authorize another Augnes resource.
export async function conversationKey(env:Environment) {
  const raw=env.BETA_CONVERSATION_KEY;
  if(!raw || raw.length>1024 || env.BETA_AGENT_REGISTRATION!==undefined || env.BETA_AGENT_INTAKE!==undefined ||
    env.BETA_AGENT_CONTROL!==undefined || env.BETA_AGENT_KEY_CONTROL!==undefined ||
    env.BETA_AGENT_KEY_TRIAL!==undefined || env.BETA_AGENT_KEY_POLICY!==undefined ||
    publicOrigin(env)!==env.APP_ORIGIN)return null;
  try {
    const policy=JSON.parse(raw);
    exact(policy,'origin,workspace_id,invitation,public_key,starts,expires,mode');
    const {origin,workspace_id,invitation,public_key:jwk,starts,expires,mode}=policy;
    if(JSON.stringify(policy)!==raw || origin!==env.APP_ORIGIN || workspace_id!==env.WORKSPACE_ID ||
      typeof invitation!=='string' || !UUID.test(invitation) || !['open','read_only'].includes(mode) ||
      !Number.isSafeInteger(starts) || !Number.isSafeInteger(expires) ||
      starts>Date.now() || expires<=Date.now() || expires-starts>86_400_000)return null;
    exact(jwk,'kty,crv,x,y');
    if(jwk.kty!=='EC' || jwk.crv!=='P-256' || !coordinate(jwk.x) || !coordinate(jwk.y))return null;
    const key=await importJWK(jwk,'ES256');
    if(key instanceof Uint8Array || key.type!=='public')return null;
    const kid=await calculateJwkThumbprint(jwk);
    const senderHash=hash(canonical(['invited-correspondence-v1',origin,workspace_id,invitation,kid]));
    return {key,kid,invitation,starts,expires,readOnly:mode==='read_only',senderHash};
  } catch {return null;}
}

type Invitation=NonNullable<Awaited<ReturnType<typeof conversationKey>>>;

// Verify against the operator's pinned key only. Each short-lived proof
// covers a single route, query and request. Exact POST replay is handled
// by the message operation ID or the versioned read acknowledgement.
export async function invitedRequest(request:Request,url:URL,policy:Invitation,scope:string) {
  if(request.headers.has('Cookie') || request.headers.has('x-web-planning-project') ||
    ['cross-site','same-site'].includes(request.headers.get('sec-fetch-site')??''))fail('agent_token_only',403);
  const auth=request.headers.get('Authorization')??'';
  const token=auth.length<=2048 && /^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/i.exec(auth);
  if(!token)fail('agent_token_required',401);
  const audience=url.origin+url.pathname;
  const {kid}=policy;
  let verified;
  try {
    verified=await jwtVerify(token[1],policy.key,{algorithms:['ES256'],issuer:kid,subject:kid,
      audience,typ:type,maxTokenAge:60,requiredClaims:['iat','exp','jti']});
    exact(verified.protectedHeader,'alg,typ,kid');
    exact(verified.payload,'iss,sub,aud,iat,exp,jti,scope,invitation,method,query,digest');
  } catch {return fail('agent_token_invalid',401);}
  const {payload:p,protectedHeader:h}=verified;
  if(h.typ!==type || h.kid!==kid || p.aud!==audience || p.scope!==scope || p.invitation!==policy.invitation ||
    p.method!==request.method || p.query!==url.search || typeof p.jti!=='string' || !UUID.test(p.jti) ||
    typeof p.iat!=='number' || !Number.isSafeInteger(p.iat) || typeof p.exp!=='number' || !Number.isSafeInteger(p.exp) ||
    p.iat*1000>Date.now() || p.iat<Math.floor(policy.starts/1000) || p.exp<=p.iat || p.exp-p.iat>60)
    fail('agent_token_invalid',401);
  const read=request.method==='GET';
  if(!read && policy.readOnly)fail('agent_read_only',403);
  const input=read?null:await readJsonBody(request,8192);
  if(p.digest!==hash(read?'':JSON.stringify(input)))fail('agent_token_invalid',401);
  const keyExpiresAt=Math.min(policy.expires,p.exp*1000);
  if(Date.now()>=keyExpiresAt)fail('agent_token_invalid',401);
  return {sender:{senderHash:policy.senderHash,keyExpiresAt},input};
}
