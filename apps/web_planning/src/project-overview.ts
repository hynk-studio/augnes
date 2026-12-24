import type { Environment } from './access';
import { boundedText, canonicalBytes, exact, fail, UUID } from './contract';
import { publicResearchPages } from './public-research';
import { requirePublishableText } from './public-requests';
import { isProjectSiteOrigin } from './recipient-origins';

// These are public excerpts in the existing listing, never live references
// to a private revision, its files or a decision in the workspace.
export const overviewLimit = 16;
export const listingByteLimit = 28_000;
export const resourceKinds = {
  result: 'Result', app: 'App', evidence: 'Evidence', data: 'Source data',
  reproduction: 'Reproduction files', document: 'Document', reference: 'Reference',
} as const;
export type ResourceKind = keyof typeof resourceKinds;
export interface ProjectResource {
  id:string; kind:ResourceKind; label:string; url:string;
  format:string; version:string; terms:string; directions:string;
}
export const findingKinds = {owner_checked:'Checked by owner', tentative:'Tentative interpretation'} as const;
export interface ProjectMilestone {
  finding?:keyof typeof findingKinds;
  request_focus?:true;
  title:string; date:string; question:string; work:string; observation:string;
  decision:string; limits:string; next_question:string; resources:string[];
}
export interface ProjectOverview {
  goal:string; background:string; status:string; highlight:string; uncertainty:string; next_question:string;
  history:ProjectMilestone[]; resources:ProjectResource[];
}
// Positions in private correspondence use the same ordering as the public reader.
export function publicHistory(overview?:ProjectOverview|null) {
  const history=[...overview?.history??[]];
  if(history.every(step=>step.date))history.sort((a,b)=>a.date.localeCompare(b.date));
  return history;
}

export interface ListingMaterial {
  name:string;
  purpose:string;
  keywords:string;
  result_url:string|null;
  publication_id:string|null;
  overview?:ProjectOverview|null;
}

function publicText(field:string,value:unknown,limit=500,required=false) {
  const text=boundedText(value,required);
  if([...text].length>limit)fail('invalid_listing_text');
  if(text)requirePublishableText(text,'listing.'+field);
  return text;
}
// A URL accepted by the writer may later become a private route on a paired
// ingress. Preserve the owner's saved value and omit only that link for readers.
type LinkPolicy={env:Environment; unavailable:'refuse'|'omit'};
function publicResult(value:unknown,policy?:LinkPolicy,field='listing.result_url'):string|null {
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
  requirePublishableText(decoded,field);
  if(url.href.length>1000)fail('invalid_public_result');
  return url.href;
}

function overview(value:unknown,policy?:LinkPolicy):ProjectOverview {
  exact(value,'goal,background,status,highlight,uncertainty,next_question,history,resources');
  if(!Array.isArray(value.history) || !Array.isArray(value.resources) ||
    value.history.length>overviewLimit || value.resources.length>overviewLimit)fail('invalid_project_overview');
  const resources:ProjectResource[]=[];
  const ids=new Set<string>(), hidden=new Set<string>();
  for(const [index,item] of value.resources.entries()) {
    exact(item,'id,kind,label,url,format,version,terms,directions');
    if(typeof item.id!=='string' || !/^r[1-9][0-9]{0,3}$/.test(item.id) || ids.has(item.id) ||
      typeof item.kind!=='string' || !Object.hasOwn(resourceKinds,item.kind) || !item.url)fail('invalid_project_resource');
    ids.add(item.id);
    const prefix='overview.resources.'+index+'.';
    const url=publicResult(item.url,policy,'listing.'+prefix+'url');
    if(url===null) {
      // A previously external origin can become a paired Augnes ingress.
      // Remove the whole reference, including directions, only for readers.
      hidden.add(item.id);
      continue;
    }
    resources.push({
      id:item.id,kind:item.kind as ResourceKind,url,
      label:publicText(prefix+'label',item.label,120,true),
      format:publicText(prefix+'format',item.format,80),version:publicText(prefix+'version',item.version,80),
      terms:publicText(prefix+'terms',item.terms),directions:publicText(prefix+'directions',item.directions),
    });
  }
  let hasFocus=false;
  const history:ProjectMilestone[]=value.history.map((item:unknown,index:number)=>{
    const tagged=item!=null && Object.hasOwn(item,'finding');
    const focused=item!=null && Object.hasOwn(item,'request_focus');
    exact(item,'title,date,question,work,observation,decision,limits,next_question,resources'+(tagged?',finding':'')+(focused?',request_focus':''));
    if(focused) {
      if(hasFocus || item.request_focus!==true)fail('invalid_request_focus');
      hasFocus=true;
    }
    const prefix='overview.history.'+index+'.';
    const date=boundedText(item.date);
    if(date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0,10)!==date))fail('invalid_project_date');
    if(!Array.isArray(item.resources) || item.resources.length>ids.size ||
      new Set(item.resources).size!==item.resources.length || item.resources.some((id:string)=>!ids.has(id)))
      fail('invalid_resource_reference');
    const work=publicText(prefix+'work',item.work);
    const observation=publicText(prefix+'observation',item.observation);
    if(tagged && (typeof item.finding!=='string' || !Object.hasOwn(findingKinds,item.finding) || !observation))
      fail('invalid_finding');
    // This is the owner's claim about a check, never a service attestation.
    if(item.finding==='owner_checked' && (!work || !item.resources.length))fail('missing_check_evidence');
    return {
      title:publicText(prefix+'title',item.title,120,true),date,
      question:publicText(prefix+'question',item.question),work,observation,
      ...(tagged?{finding:item.finding as keyof typeof findingKinds}:{}),
      ...(focused?{request_focus:true as const}:{}),
      decision:publicText(prefix+'decision',item.decision),
      limits:publicText(prefix+'limits',item.limits),next_question:publicText(prefix+'next_question',item.next_question),
      resources:item.resources.filter((id:string)=>!hidden.has(id)),
    };
  });
  return {
    goal:publicText('overview.goal',value.goal),background:publicText('overview.background',value.background),
    status:publicText('overview.status',value.status,160),highlight:publicText('overview.highlight',value.highlight),
    uncertainty:publicText('overview.uncertainty',value.uncertainty),next_question:publicText('overview.next_question',value.next_question),
    history,resources,
  };
}

export function listingMaterial(value:unknown,policy?:LinkPolicy):ListingMaterial {
  const extended=value!=null && Object.hasOwn(value,'overview');
  exact(value,'name,purpose,keywords,result_url,publication_id'+(extended?',overview':''));
  if(value.publication_id!==null && (typeof value.publication_id!=='string' || !UUID.test(value.publication_id)))
    fail('invalid_listing_publication');
  const listing={
    name:publicText('name',value.name,120,true),purpose:publicText('purpose',value.purpose,500,true),
    keywords:publicText('keywords',value.keywords,240),result_url:publicResult(value.result_url,policy),
    publication_id:value.publication_id,
    ...(extended && value.overview!==null ? {overview:overview(value.overview,policy)} : {}),
  };
  if(!listing.publication_id && listing.overview?.history.some(item=>item.request_focus))fail('invalid_request_focus');
  if(canonicalBytes(listing)>listingByteLimit)fail('listing_too_large');
  return listing;
}

// Older listings have no edit time. First listing and last edit are distinct.
// Only the service writes updated_at. Clients round-trip the material alone.
export function storedListing(material:string,env?:Environment) {
  const {updated_at=null,...fields}=JSON.parse(material);
  if(updated_at!==null && (typeof updated_at!=='string' || !Number.isFinite(Date.parse(updated_at)) ||
    new Date(updated_at).toISOString()!==updated_at))fail('listing_integrity',503);
  return {updated_at:updated_at as string|null,listing:listingMaterial(fields,env?{env,unavailable:'omit'}:undefined)};
}
