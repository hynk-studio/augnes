import { agentWriteGate } from './agent-connection';
import { applicationMode, directoryEnabled, emailApplicantMode, openRequestEnabled, seal, unseal, workspaceConfigured, type Access, type Environment } from './access';
import { collaborationMode } from './agent-round-policy';
import { agentOfferPolicy, agentOfferSchemaReady, researchAvailability } from './agent-offer-policy';
import { betaProjectBindings, betaPublicationOwner, betaSchemaReady } from './beta-enrollment';
import { boundedText, canonical, exact, fail, hash, UUID } from './contract';
import { publicResearchPages } from './public-research';
import { isProjectSiteOrigin } from './recipient-origins';
import { publicQuestion, requirePublishableText, type Publication } from './public-requests';
import { publicationHasCapacity, publications, publicationScope, publicationScopeValues } from './request-applications';
import { boundedDatabase, type Database } from './store';

export interface ListingMaterial {
  name:string;
  purpose:string;
  keywords:string;
  result_url:string|null;
  publication_id:string|null;
}
interface ListingState { revision:number; listing:ListingMaterial|null }
interface StoredListing { revision:number; material:string|null }
interface Cursor { rank:number; listed_at:string; id:string }

const pageSize=20;
export { directoryEnabled };

function requireOwner(access:Access) {
  if(!directoryEnabled(access.env))fail('directory_unavailable',404);
  if(access.projectEntry || access.recipientHash || access.successorId || access.principalHash!==access.ownerHash)
    fail('scope_denied',403);
}

async function requireSchema(db:Database) {
  const row=await db.prepare(`SELECT version, EXISTS(SELECT 1 FROM sqlite_master
    WHERE type='table' AND name='web_planning_project_listing') AS installed FROM web_planning_schema`).first<{version:number;installed:number}>();
  if(!row || ![6,7].includes(row.version) || !row.installed)fail('directory_migration_required',503);
}

function publicDatabase(env:Environment) {
  if(!directoryEnabled(env))fail('directory_unavailable',404);
  if(!workspaceConfigured(env))fail('workspace_not_configured',503);
  return boundedDatabase(env.DB);
}

function searchable(text:string) {
  return text.normalize('NFKC').toLowerCase().trim().replace(/\s+/gu,' ');
}

function directoryText(field:'name'|'purpose'|'keywords',value:unknown,limit:number,required:boolean) {
  const text=boundedText(value,required);
  if([...text].length>limit)fail('invalid_listing_text');
  if(text)requirePublishableText(text,'listing.'+field);
  return text;
}

// A URL accepted by the writer may later become a private route on a paired
// ingress. Preserve the owner's saved value and omit only that link for readers.
type LinkPolicy={env:Environment; unavailable:'refuse'|'omit'};
function publicResult(value:unknown,policy?:LinkPolicy):string|null {
  if(value===null)return null;
  if(typeof value!=='string' || !value || value.length>1000 || /[\s\\\u0000-\u001f\u007f]/u.test(value))fail('invalid_public_result');
  if(publicResearchPages.has(value))return value;
  let url:URL;
  try {url=new URL(value);} catch {fail('invalid_public_result');}
  if(url.username || url.password)fail('invalid_public_result');
  url.hostname=url.hostname.replace(/\.$/,'');
  if(policy && isProjectSiteOrigin(policy.env,url.origin)){
    if(!url.search && !url.hash && publicResearchPages.has(url.pathname))return url.pathname;
    if(policy.unavailable==='omit')return null;
    fail('invalid_public_result');
  }
  // A directory link is navigated by its reader. The Worker never retrieves the URL.
  const host=url.hostname.toLowerCase().replace(/\.$/,'');
  if(url.protocol!=='https:' || !host.includes('.') || /\.(?:local|localhost|internal|lan|home\.arpa)$/.test(host) ||
    /^(?:0|10|127|169\.254|172\.(?:1[6-9]|2\d|3[01])|192\.168)\./.test(host))fail('invalid_public_result');
  let decoded:string;
  try {decoded=decodeURIComponent(url.href);} catch {fail('invalid_public_result');}
  if(/(?:^|[?&#])(?:[^=&]*[_-])?(?:token|signature|credential|secret|password|api[_-]?key|session|sig)(?:[_-][^=&]+)?=/iu.test(decoded))
    fail('invalid_public_result');
  requirePublishableText(decoded,'listing.result_url');
  if(url.href.length>1000)fail('invalid_public_result');
  return url.href;
}

function listingMaterial(value:unknown,policy?:LinkPolicy):ListingMaterial {
  exact(value,'name,purpose,keywords,result_url,publication_id');
  if(value.publication_id!==null && (typeof value.publication_id!=='string' || !UUID.test(value.publication_id)))
    fail('invalid_listing_publication');
  return {name:directoryText('name',value.name,120,true),purpose:directoryText('purpose',value.purpose,500,true),
    keywords:directoryText('keywords',value.keywords,240,false),result_url:publicResult(value.result_url,policy),publication_id:value.publication_id};
}

const ownerWhere='w.workspace_id=? AND w.project_id=? AND w.owner_login_hash=? AND w.author_ref=?';
function ownerValues(s:Access) {return [s.workspace_id,s.project_id,s.principalHash,s.author_ref];}

async function currentListing(s:Access):Promise<StoredListing> {
  const row=await s.DB.prepare(`SELECT d.revision,d.material,d.issuer_hash,d.issuer_ref FROM web_planning_workspace w
    LEFT JOIN web_planning_project_listing d USING (workspace_id,project_id) WHERE ${ownerWhere}`)
    .bind(...ownerValues(s)).first<{revision:number|null;material:string|null;issuer_hash:string|null;issuer_ref:string|null}>();
  if(!row || row.revision!==null && (row.issuer_hash!==s.principalHash || row.issuer_ref!==s.author_ref))fail('scope_denied',403);
  return {revision:row.revision??0,material:row.material};
}

function ownerState(row:StoredListing):ListingState {
  return {revision:row.revision,listing:row.material===null?null:listingMaterial(JSON.parse(row.material))};
}

export async function ownerListing(s:Access):Promise<ListingState> {
  requireOwner(s);
  await requireSchema(s.DB);
  return ownerState(await currentListing(s));
}

export async function saveListing(s:Access,input:unknown):Promise<ListingState> {
  requireOwner(s);
  exact(input,'revision,listing');
  const expected=input.revision;
  if(!Number.isSafeInteger(expected) || expected<0 || expected>=Number.MAX_SAFE_INTEGER)fail('invalid_listing_revision');
  const listing=input.listing===null?null:listingMaterial(input.listing,{env:s.env,unavailable:'refuse'});
  const material=listing===null?null:canonical(listing);
  await requireSchema(s.DB);
  const prior=await currentListing(s);
  if(prior.material===material && (prior.revision===expected || prior.revision===expected+1))return ownerState(prior);
  if(prior.revision!==expected)fail('listing_changed',409);
  const publication=listing?.publication_id;
  // Keep public-request ownership, project mapping, and the expected revision
  // in the same write. A lost response can be reconciled without republishing.
  const selected=publication ? `AND EXISTS(SELECT 1 FROM web_planning_public_request p
    WHERE p.workspace_id=w.workspace_id AND p.project_id=w.project_id AND p.issuer_hash=w.owner_login_hash
      AND p.publication_id=? AND json_extract(p.material,'$.issuer_ref')=w.author_ref)` : '';
  const actor=agentWriteGate(s.workspace_id,s.agentAuthority);
  const write=await s.DB.prepare(`INSERT INTO web_planning_project_listing
    (workspace_id,project_id,listing_id,issuer_hash,issuer_ref,revision,listed_at,material,search_name,search_text)
    SELECT w.workspace_id,w.project_id,?,w.owner_login_hash,w.author_ref,1,?,?,?,? FROM web_planning_workspace w
    WHERE ${ownerWhere} ${selected} AND (?=0 OR EXISTS(SELECT 1 FROM web_planning_project_listing d
      WHERE d.workspace_id=w.workspace_id AND d.project_id=w.project_id AND d.revision=?))${actor.sql}
    ON CONFLICT(workspace_id,project_id) DO UPDATE SET revision=revision+1,material=excluded.material,
      search_name=excluded.search_name,search_text=excluded.search_text
    WHERE revision=? AND issuer_hash=excluded.issuer_hash AND issuer_ref=excluded.issuer_ref`)
    .bind(crypto.randomUUID(),new Date().toISOString(),material,listing?searchable(listing.name):null,
      listing?searchable([listing.name,listing.purpose,listing.keywords].join(' ')):null,...ownerValues(s),
      ...(publication?[publication]:[]),expected,expected,...actor.args,expected).run();
  const result=await currentListing(s);
  if(result.revision===expected+1 && result.material===material)return ownerState(result);
  if(!write.meta.changes && publication && result.revision===expected)fail('invalid_listing_publication');
  fail('listing_changed',409);
}

// The current issuer binding is required for every public read. Attached intake
// uses the application's own live-source, grant, current-head and capacity rules.
const listedFrom=`FROM web_planning_project_listing d JOIN config c ON c.workspace=d.workspace_id
  JOIN web_planning_workspace w ON w.workspace_id=d.workspace_id AND w.project_id=d.project_id
    AND w.owner_login_hash=d.issuer_hash AND w.author_ref=d.issuer_ref
  WHERE d.material IS NOT NULL AND (c.multi=1 OR w.project_id=c.project)
    AND (w.singleton<>1 OR (w.project_id=c.project AND w.author_ref=c.author AND w.owner_login_hash=c.owner))`;
const selectedRequest="json_extract(d.material,'$.publication_id')";
async function openIntake(env:Environment,db:Database) {
  const owner=emailApplicantMode(env) ? `AND ${betaPublicationOwner(await betaProjectBindings(db))}` : '';
  const rounds=collaborationMode(env)==='public-text-v1' &&
    await agentOfferSchemaReady(db,agentOfferPolicy(env)).catch(()=>false) &&
    (await researchAvailability(db,env).catch(()=>null))?.metered;
  const intake=rounds?'':"AND json_extract(p.material,'$.authentication')<>'registered_agent'";
  return `EXISTS(SELECT 1 FROM accepting p WHERE p.publication_id=${selectedRequest} ${intake}
    AND p.workspace_id=d.workspace_id AND p.project_id=d.project_id ${owner} AND ${publicationHasCapacity})`;
}

async function findListedRequest(env:Environment,id?:string):Promise<boolean|null> {
  const db=publicDatabase(env);
  await requireSchema(db);
  if(emailApplicantMode(env) && !await betaSchemaReady(db))return null;
  const selected=id===undefined ? '' : `AND ${selectedRequest}=?`;
  const values=publicationScopeValues(env);
  if(id!==undefined)values.push(id);
  return !!await db.prepare(`${publications} SELECT 1 ${listedFrom} ${selected} AND ${await openIntake(env,db)} LIMIT 1`)
    .bind(...values).first();
}

export async function directoryHasRequest(env:Environment,id:string) {
  if(!directoryEnabled(env) || !applicationMode(env) || !UUID.test(id))return false;
  return (await findListedRequest(env,id))===true;
}

export async function listedRequestStatus(env:Environment) {
  if(!openRequestEnabled(env,true))return 'none_listed';
  try {
    const exists=await findListedRequest(env);
    if(exists===null)return 'unavailable';
    return exists ? 'open' : 'none_listed';
  } catch {
    // Public research and returning to private work remain usable if the directory read fails.
    return 'unavailable';
  }
}

export function directoryQuery(params:URLSearchParams) {
  for(const key of params.keys()){
    if(!['q','open','cursor'].includes(key) || params.getAll(key).length!==1)fail('invalid_directory_query',400);
  }
  const raw=params.get('q')??'';
  if([...raw].length>120 || /[\u0000-\u001f\u007f]/u.test(raw) || params.has('open') && params.get('open')!=='1')
    fail('invalid_directory_query',400);
  return {query:searchable(raw),open:params.has('open')};
}

function readCursor(env:Environment,token:string,filter:string):Cursor {
  try {
    const value=unseal({env},token);
    if(value.kind==='public_project_page' && value.filter===filter && [0,1,2].includes(value.rank) &&
      typeof value.listed_at==='string' && UUID.test(value.id))return {rank:value.rank,listed_at:value.listed_at,id:value.id};
  } catch { /* Public pagination uses a single refusal for invalid cursors. */ }
  return fail('invalid_directory_cursor',400);
}

export async function readDirectory(env:Environment,params:URLSearchParams) {
  const db=publicDatabase(env),{query,open}=directoryQuery(params);
  const filter=hash(canonical([env.WORKSPACE_ID,query,open]));
  const after=params.has('cursor')?readCursor(env,params.get('cursor')!,filter):null;
  await requireSchema(db);
  const configured=applicationMode(env);
  const apps=configured && (!emailApplicantMode(env) || await betaSchemaReady(db));
  if(open && configured && !apps)fail('beta_migration_required',503);
  const scoped=apps?publications:publicationScope;
  const request=apps?`CASE WHEN ${selectedRequest} IS NOT NULL AND ${await openIntake(env,db)} THEN ${selectedRequest} END`:'NULL';
  // Search terms only visit the normalized copy of the operator's disclosed
  // fields. Keyset pagination stays usable if the preceding row is withdrawn.
  const rank=query?`CASE WHEN d.search_name=? THEN 0 WHEN instr(d.search_name,?)>0 THEN 1 ELSE 2 END`:'0';
  const match=query?`AND NOT EXISTS(SELECT 1 FROM json_each(?) term WHERE instr(d.search_text,term.value)=0)`:'';
  const next=after?(query?'AND (rank>? OR (rank=? AND (listed_at,id)<(?,?)))':'AND (listed_at,id)<(?,?)'):'';
  const order=`ORDER BY ${query?'rank,':''}listed_at DESC,id DESC`;
  const rows=await db.prepare(`${scoped}, ranked AS (
    SELECT d.listing_id AS id,d.listed_at,d.material AS listing,${rank} AS rank,${request} AS request_id
    ${listedFrom} ${match}), page AS (
    SELECT * FROM ranked WHERE 1 ${open?'AND request_id IS NOT NULL':''} ${next} ${order} LIMIT ?)
    SELECT page.*${apps?',p.*':''} FROM page
      ${apps?'LEFT JOIN web_planning_public_request p ON p.publication_id=page.request_id':''} ${order}`)
    .bind(...publicationScopeValues(env),...(query?[query,query,JSON.stringify(query.split(' '))]:[]),
      ...(after?[...(query?[after.rank,after.rank]:[]),after.listed_at,after.id]:[]),pageSize+1)
    .all<Cursor & Publication & {listing:string;request_id:string|null}>();
  const page=rows.results.slice(0,pageSize);
  const projects=page.map(row=>{
    const {name,purpose,keywords,result_url}=listingMaterial(JSON.parse(row.listing),{env,unavailable:'omit'});
    return {id:row.id,name,purpose,keywords,result_url,listed_at:row.listed_at,
      ...(row.request_id ? {open_question:publicQuestion(row),request_json_url:'/public-requests/'+row.request_id+'.json'} : {}),
      request_url:row.request_id?'/public-requests/'+row.request_id:null};
  });
  const last=page.at(-1);
  return {projects,next:rows.results.length>pageSize && last?seal({env},{kind:'public_project_page',filter,
    rank:last.rank,listed_at:last.listed_at,id:last.id}):null};
}
