import type { Environment } from './access';
import { fail, UUID } from './contract';
import { findingKinds, listingByteLimit, overviewLimit, resourceKinds, type ListingMaterial, type ProjectMilestone,
  type ProjectOverview, type ProjectResource, type ResourceKind } from './project-overview';
import { isProjectSiteOrigin } from './recipient-origins';

function publicationId(value:string,env:Environment):string|null {
  if(!value || UUID.test(value)) return value || null;
  try {
    const url=new URL(value,env.APP_ORIGIN);
    const match=url.pathname.match(/^\/public-requests\/([a-f0-9-]{36})(?:\.json)?$/);
    if(match && UUID.test(match[1]) && !url.username && !url.password && !url.search && !url.hash &&
      isProjectSiteOrigin(env,url.origin)) return match[1];
  } catch { /* Retain the input so the owner can correct the link. */ }
  return value;
}

// Consume each named control exactly once. Row numbers position the form,
// while a resource's public ID keeps links intact across removals and edits.
export function listingSubmission(form:URLSearchParams,env:Environment):{revision:number;listing:ListingMaterial|null} {
  const fields=new Map(form);
  if(fields.size!==form.size)fail('invalid_form');
  function take(key:string) {
    const value=fields.get(key);
    if(value===undefined)fail('invalid_form');
    fields.delete(key);
    return value.replace(/\r\n?/g,'\n');
  }
  function checked(key:string) {
    if(!fields.has(key))return false;
    if(take(key)!=='1')fail('invalid_form');
    return true;
  }
  take('csrf');
  const version=take('revision'), action=take('action');
  if(!/^(0|[1-9]\d{0,15})$/.test(version))fail('invalid_form');
  const revision=Number(version);
  if(action==='withdraw' && !fields.size)return {revision,listing:null};
  if(action!=='save' && action!=='preview')fail('invalid_form');
  const listing:ListingMaterial={
    name:take('name'),purpose:take('purpose'),keywords:take('keywords'),result_url:take('result_url').trim()||null,
    publication_id:publicationId(take('publication_id').trim(),env),
  };
  if(!fields.size)return {revision,listing}; // Original five-field form.

  const text={
    goal:take('goal'),background:take('background'),status:take('status'),highlight:take('highlight'),
    uncertainty:take('uncertainty'),next_question:take('next_question'),
  };
  const rows:ProjectResource[]=[], removed=new Set<string>();
  for(let i=1;i<=overviewLimit && fields.has('resource.'+i+'.id');i++){
    const key='resource.'+i+'.';
    const id=take(key+'id'),kind=take(key+'kind');
    if(!/^r[1-9][0-9]{0,3}$/.test(id) || rows.some(r=>r.id===id) || !Object.hasOwn(resourceKinds,kind))fail('invalid_form');
    rows.push({id,kind:kind as ResourceKind,label:take(key+'label'),url:take(key+'url').trim(),
      format:take(key+'format'),version:take(key+'version'),terms:take(key+'terms'),directions:take(key+'directions')});
    if(checked(key+'remove'))removed.add(id);
  }
  // Resolve the selected form row before removing blank or deleted entries.
  // A changed request must not inherit the previous selection without script.
  const focus=fields.has('request_history')?take('request_history'):'';
  const original=fields.has('history_request')?take('history_request'):'';
  if(focus && (!/^[1-9]\d?$/.test(focus) || !fields.has('history.'+focus+'.title')))fail('invalid_form');
  const history:ProjectMilestone[]=[];
  for(let i=1;i<=overviewLimit && fields.has('history.'+i+'.title');i++){
    const key='history.'+i+'.';
    const finding=fields.has(key+'finding') ? take(key+'finding') : '';
    if(finding && !Object.hasOwn(findingKinds,finding))fail('invalid_form');
    const entry={
      ...(finding?{finding:finding as keyof typeof findingKinds}:{}),
      title:take(key+'title'),date:take(key+'date'),question:take(key+'question'),work:take(key+'work'),
      observation:take(key+'observation'),decision:take(key+'decision'),limits:take(key+'limits'),next_question:take(key+'next_question'),
    };
    const resources=rows.map(r=>r.id).filter(id=>checked(key+'link.'+id) && !removed.has(id));
    if(checked(key+'remove'))continue;
    const selected=focus===String(i) && listing.publication_id && (!original || original===listing.publication_id);
    if(selected || resources.length || Object.values(entry).some(v=>v.trim()))
      history.push({...entry,resources,...(selected?{request_focus:true as const}:{})});
  }
  if(fields.size)fail('invalid_form');
  // An untouched spare row is empty. Keep partially written and referenced
  // rows for validation so that a missing link never silently disappears.
  const resources=rows.filter(({id,kind,...values})=>!removed.has(id) &&
    (Object.values(values).some(v=>v.trim()) || history.some(entry=>entry.resources.includes(id))));
  const overview:ProjectOverview={...text,history,resources};
  listing.overview=history.length || resources.length || Object.values(text).some(v=>v.trim()) ? overview : null;
  return {revision,listing};
}

export function listingErrorMessage(code:string):string {
  switch(code) {
    case 'listing_changed': return 'The listing changed since you opened it. Review the current version before saving again.';
    case 'invalid_public_result': return 'Use a public HTTPS link or a published Augnes research example for each result and source.';
    case 'invalid_listing_publication': return 'Choose a published request from this project, or leave the request field empty.';
    case 'invalid_request_focus': return 'Choose one history entry for a published request, or clear the selection.';
    case 'public_material_not_publishable': return 'Remove private contact details, local paths or credentials before publishing.';
    case 'invalid_project_date': return 'Use a calendar date for each dated entry, or leave the date blank.';
    case 'invalid_finding': return 'Enter the finding or choose Observation to leave it blank.';
    case 'missing_check_evidence': return 'For a checked result, describe the work and select at least one public source.';
    case 'invalid_project_resource': return 'Give every resource a name and a public link.';
    case 'invalid_resource_reference': return 'Check the resources selected for each history entry.';
    case 'invalid_project_overview': return 'Choose up to '+overviewLimit+' history entries and '+overviewLimit+' resources.';
    case 'listing_too_large': return 'Shorten the public selection. The listing, including links and formatting, can contain up to '+listingByteLimit+' bytes.';
    case 'invalid_relation_text': return 'Check the project name and purpose, resource names and history titles. Keep each text field within 500 characters.';
    default: return 'Review the public name, purpose, history and links before saving again.';
  }
}
