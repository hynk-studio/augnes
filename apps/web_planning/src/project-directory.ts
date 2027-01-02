import { agentWriteGate } from './agent-connection';
import { applicationMode, directoryEnabled, emailApplicantMode, openRequestEnabled, seal, unseal, workspaceConfigured, type Access, type Environment } from './access';
import { collaborationMode } from './agent-round-policy';
import { agentOfferPolicy, agentOfferSchemaReady, researchAvailability } from './agent-offer-policy';
import { betaProjectBindings, betaPublicationOwner, betaSchemaReady } from './beta-enrollment';
import { canonical, exact, fail, hash, UUID } from './contract';
import { listingMaterial, storedListing, type ListingMaterial } from './project-overview';
import { publicQuestion, type Publication } from './public-requests';
import { publicationHasCapacity, publications, publicationScope, publicationScopeValues } from './request-applications';
import { boundedDatabase, type Database } from './store';

export type { ListingMaterial } from './project-overview';
interface ListingState { revision:number; listing:ListingMaterial|null }
interface StoredListing { revision:number; material:string|null; id:string|null }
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

const ownerWhere='w.workspace_id=? AND w.project_id=? AND w.owner_login_hash=? AND w.author_ref=?';
function ownerValues(s:Access) {return [s.workspace_id,s.project_id,s.principalHash,s.author_ref];}

async function currentListing(s:Access):Promise<StoredListing> {
  const row=await s.DB.prepare(`SELECT d.revision,d.material,d.issuer_hash,d.issuer_ref,d.listing_id AS id FROM web_planning_workspace w
    LEFT JOIN web_planning_project_listing d USING (workspace_id,project_id) WHERE ${ownerWhere}`)
    .bind(...ownerValues(s)).first<StoredListing & {issuer_hash:string|null;issuer_ref:string|null}>();
  if(!row || row.revision!==null && (row.issuer_hash!==s.principalHash || row.issuer_ref!==s.author_ref))fail('scope_denied',403);
  return {revision:row.revision??0,material:row.material,id:row.id};
}

function ownerState(row:StoredListing):ListingState {
  return {revision:row.revision,listing:row.material===null?null:storedListing(row.material).listing};
}

export async function ownerListingDetails(s:Access) {
  requireOwner(s);
  await requireSchema(s.DB);
  const row=await currentListing(s);
  return {state:ownerState(row),id:row.material ? row.id : null};
}

export async function ownerListing(s:Access):Promise<ListingState> {
  return (await ownerListingDetails(s)).state;
}

async function prepareListing(s:Access,input:unknown) {
  requireOwner(s);
  exact(input,'revision,listing');
  const expected=input.revision;
  if(!Number.isSafeInteger(expected) || expected<0 || expected>=Number.MAX_SAFE_INTEGER)fail('invalid_listing_revision');
  let listing=input.listing===null?null:listingMaterial(input.listing,{env:s.env,unavailable:'refuse'});
  await requireSchema(s.DB);
  const prior=await currentListing(s);
  // A legacy client editing the five original fields cannot accidentally
  // delete an owner's history. Clearing it requires explicit overview: null.
  if(listing && !Object.hasOwn(input.listing,'overview') && prior.material) {
    const {overview,publication_id}=storedListing(prior.material).listing;
    // A five-field edit cannot select a step for a different request.
    if(overview && publication_id!==listing.publication_id)
      for(const entry of overview.history)delete entry.request_focus;
    if(overview)listing=listingMaterial({...listing,overview},{env:s.env,unavailable:'refuse'});
  }
  return {expected,listing,prior};
}

export async function previewListing(s:Access,input:unknown) {
  const {expected,listing,prior}=await prepareListing(s,input);
  if(!listing)fail('invalid_form');
  if(prior.revision!==expected)fail('listing_changed',409);
  if(listing.publication_id && !await s.DB.prepare(`SELECT 1 FROM web_planning_public_request
    WHERE workspace_id=? AND project_id=? AND issuer_hash=? AND json_extract(material,'$.issuer_ref')=? AND publication_id=?`)
    .bind(...ownerValues(s),listing.publication_id).first())fail('invalid_listing_publication');
  return {listing,state:ownerState(prior)};
}

export async function saveListing(s:Access,input:unknown):Promise<ListingState> {
  const {expected,listing,prior}=await prepareListing(s,input);
  // Compare the selected fields, never a fresh timestamp, on a lost response.
  if((prior.revision===expected || prior.revision===expected+1) &&
    (listing===null ? prior.material===null : canonical(ownerState(prior).listing)===canonical(listing)))
    return ownerState(prior);
  if(prior.revision!==expected)fail('listing_changed',409);
  const now=new Date().toISOString();
  const material=listing===null?null:canonical({...listing,updated_at:now});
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
    .bind(crypto.randomUUID(),now,material,listing?searchable(listing.name):null,
      listing?searchable([listing.name,listing.purpose,listing.keywords].join(' ')):null,...ownerValues(s),
      ...(publication?[publication]:[]),expected,expected,...actor.args,expected).run();
  const result=await currentListing(s);
  if(result.revision===expected+1 && canonical(ownerState(result).listing)===canonical(listing))return ownerState(result);
  if(!write.meta.changes && publication && result.revision===expected)fail('invalid_listing_publication');
  fail('listing_changed',409);
}

// The current issuer binding is required for every public read. Attached intake
// uses the application's own live-source, grant, current-head and capacity rules.
export const listedFrom=`FROM web_planning_project_listing d JOIN config c ON c.workspace=d.workspace_id
  JOIN web_planning_workspace w ON w.workspace_id=d.workspace_id AND w.project_id=d.project_id
    AND w.owner_login_hash=d.issuer_hash AND w.author_ref=d.issuer_ref
  WHERE d.material IS NOT NULL AND (c.multi=1 OR w.project_id=c.project)
    AND (w.singleton<>1 OR (w.project_id=c.project AND w.author_ref=c.author AND w.owner_login_hash=c.owner))`;
// Keep approved listings plus one counterexample, even if none of the
// grants are on the first directory page. Do not load any project text.
export async function listedSearchRevisions(env:Environment,ids:string[]) {
  const db=publicDatabase(env);
  await requireSchema(db);
  const rows=await db.prepare(`${publicationScope} SELECT d.listing_id AS id,d.revision
    ${listedFrom} ORDER BY d.listing_id IN (SELECT value FROM json_each(?)) DESC,d.listing_id LIMIT ?`)
    .bind(...publicationScopeValues(env),JSON.stringify(ids),ids.length+1).all<{id:string;revision:number}>();
  return rows.results;
}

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

const listingColumns='d.listing_id AS id,d.listed_at,d.revision AS listing_revision,d.material AS listing';
interface ListedRow {id:string;listed_at:string;listing_revision:number;listing:string}

export function projectLinks(id:string) {
  if(!UUID.test(id))fail('listing_integrity',503);
  const project_url='/public-projects/'+id;
  return {project_url,project_json_url:project_url+'.json'};
}

function publicListing(row:ListedRow,env:Environment) {
  const {listing,updated_at}=storedListing(row.listing,env);
  // publication_id is a private selection until the intake query admits it.
  const {name,purpose,keywords,result_url,overview}=listing;
  return {id:row.id,...projectLinks(row.id),name,purpose,keywords,result_url,
    listed_at:row.listed_at,updated_at,revision:row.listing_revision,overview};
}

async function directoryScope(env:Environment,db:Database) {
  await requireSchema(db);
  const configured=applicationMode(env);
  const apps=configured && (!emailApplicantMode(env) || await betaSchemaReady(db));
  const scoped=apps?publications:publicationScope;
  const request=apps?`CASE WHEN ${selectedRequest} IS NOT NULL AND ${await openIntake(env,db)} THEN ${selectedRequest} END`:'NULL';
  return {scoped,request,apps,configured};
}

// The direct URL uses the same scope and intake predicate as search, without
// paging through other projects. Reuse this statement after reading a brief.
export async function projectLookup(env:Environment,id:string) {
  if(!UUID.test(id))fail('not_found',404);
  const db=publicDatabase(env);
  const {scoped,request,apps,configured}=await directoryScope(env,db);
  const statement=db.prepare(`${scoped} SELECT ${listingColumns},${request} AS request_id
    ${listedFrom} AND d.listing_id=?`).bind(...publicationScopeValues(env),id);
  return async () => {
    const row=await statement.first<ListedRow & {request_id:string|null}>();
    if(!row)fail('not_found',404);
    return {project:publicListing(row,env),requestId:row.request_id,unavailable:configured && !apps};
  };
}

async function findListedRequest(env:Environment,id?:string) {
  const db=publicDatabase(env);
  await requireSchema(db);
  if(emailApplicantMode(env) && !await betaSchemaReady(db))return null;
  const selected=id===undefined ? '' : `AND ${selectedRequest}=?`;
  const values=publicationScopeValues(env);
  if(id!==undefined)values.push(id);
  const match=await db.prepare(`${publications} SELECT ${listingColumns} ${listedFrom} ${selected} AND ${await openIntake(env,db)} LIMIT 1`)
    .bind(...values).first<ListedRow>();
  return match??false;
}

export async function directoryHasRequest(env:Environment,id:string) {
  if(!directoryEnabled(env) || !applicationMode(env) || !UUID.test(id))return false;
  return !!await findListedRequest(env,id);
}

export async function listingForRequest(env:Environment,id:string) {
  if(!directoryEnabled(env) || !applicationMode(env) || !UUID.test(id))return null;
  const row=await findListedRequest(env,id);
  return row ? publicListing(row,env) : null;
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

// SQLite lower() only folds ASCII. Normalize the question displayed on the
// card in the same way as listing text. Never persist it in the listing.
// Short ASCII terms are common acronyms. Bound them before paging, both
// here and in SQLite. Only literal letters can enter a GLOB pattern.
const shortWord=/^[a-z]{2,4}$/;
export function directoryTerm(text:string,term:string) {
  if(!shortWord.test(term))return text.includes(term);
  return new RegExp('(^|[^a-z0-9])'+term+'([^a-z0-9]|$)').test(text);
}

async function questionMatches(db:Database,env:Environment,request:string,terms:string[]) {
  const {results}=await db.prepare(`${publications}, cards AS (
    SELECT d.revision,d.search_text,json_extract(d.material,'$.name') AS name,${request} AS request_id
    ${listedFrom})
    SELECT c.request_id,c.revision,c.search_text,
      CASE WHEN json_extract(p.material,'$.summary.title')=c.name
        THEN json_extract(p.material,'$.summary.need') ELSE json_extract(p.material,'$.summary.title') END AS question
    FROM cards c JOIN web_planning_public_request p ON p.publication_id=c.request_id`)
    .bind(...publicationScopeValues(env)).all<{request_id:string;revision:number;search_text:string;question:string}>();
  return results.flatMap(row=>{
    const question=searchable(row.question);
    return terms.every(term=>directoryTerm(row.search_text,term) || directoryTerm(question,term))
      ? [[row.request_id,row.revision]] : [];
  });
}

export async function readDirectory(env:Environment,params:URLSearchParams,showApps=false) {
  const {projects,next}=await readDirectoryPage(env,params,showApps);
  return {projects,next};
}

// Keep a readable page usable when only the intake migration is missing.
export async function readDirectoryPage(env:Environment,params:URLSearchParams,showApps=false) {
  const db=publicDatabase(env),{query,open}=directoryQuery(params);
  const filter=hash(canonical([env.WORKSPACE_ID,query,open]));
  const after=params.has('cursor')?readCursor(env,params.get('cursor')!,filter):null;
  const {scoped,request,apps,configured}=await directoryScope(env,db);
  if(open && configured && !apps)fail('beta_migration_required',503);
  // Recheck the accepting publication and the listing revision in the page
  // query so a concurrent closure or edit cannot preserve an old match.
  const rank=query?`CASE WHEN d.search_name=? THEN 0 WHEN instr(d.search_name,?)>0 THEN 1 ELSE 2 END`:'0';
  const terms=query.split(' ');
  const questions=query && apps?await questionMatches(db,env,request,terms):[];
  // Only the projected request_id is public. A private publication selection
  // or a closed request must never become discoverable through an ID lookup.
  const byId=UUID.test(query);
  const words=terms.filter(term=>shortWord.test(term)).map(term=>'*[^a-z0-9]'+term+'[^a-z0-9]*');
  const match=query?`AND (${byId?'ranked.id=? OR ranked.request_id=? OR ':''}
    (NOT EXISTS(SELECT 1 FROM json_each(?) term WHERE instr(ranked.search_text,term.value)=0)
      AND NOT EXISTS(SELECT 1 FROM json_each(?) word WHERE (' '||ranked.search_text||' ') NOT GLOB word.value))
    OR (request_id,listing_revision) IN (SELECT json_extract(value,'$[0]'),json_extract(value,'$[1]') FROM json_each(?)))`:'';
  const next=after?(query?'AND (rank>? OR (rank=? AND (listed_at,id)<(?,?)))':'AND (listed_at,id)<(?,?)'):'';
  const order=`ORDER BY ${query?'rank,':''}listed_at DESC,id DESC`;
  const rows=await db.prepare(`${scoped}, ranked AS (
    SELECT ${listingColumns},d.search_text,${rank} AS rank,${request} AS request_id
    ${listedFrom}), page AS (
    SELECT ranked.* FROM ranked
    WHERE 1 ${open?'AND request_id IS NOT NULL':''} ${match} ${next} ${order} LIMIT ?)
    SELECT page.*${apps?',p.*':''} FROM page
      ${apps?'LEFT JOIN web_planning_public_request p ON p.publication_id=page.request_id':''} ${order}`)
    .bind(...publicationScopeValues(env),...(query?[query,query,...(byId?[query,query]:[]),
      JSON.stringify(terms),JSON.stringify(words),JSON.stringify(questions)]:[]),
      ...(after?[...(query?[after.rank,after.rank]:[]),after.listed_at,after.id]:[]),pageSize+1)
    .all<Cursor & Publication & ListedRow & {request_id:string|null}>();
  const page=rows.results.slice(0,pageSize);
  const projects=page.map(row=>{
    const {overview,...entry}=publicListing(row,env);
    // Only the public app published as this card's result can be its primary action.
    const app=showApps && overview?.resources.find(r=>r.kind==='app' && r.url===entry.result_url);
    return {...entry,
      ...(app ? {appAction:{label:app.label,history:Boolean(overview?.history.length)}} : {}),
      ...(overview?.status ? {status:overview.status} : {}),
      ...(overview?.highlight ? {highlight:overview.highlight} : {}),
      ...(row.request_id ? {...publicQuestion(row),request_json_url:'/public-requests/'+row.request_id+'.json'} : {}),
      request_url:row.request_id?'/public-requests/'+row.request_id:null};
  });
  const last=page.at(-1);
  return {projects,intakeUnavailable:configured && !apps,next:rows.results.length>pageSize && last?seal({env},{kind:'public_project_page',filter,
    rank:last.rank,listed_at:last.listed_at,id:last.id}):null};
}
