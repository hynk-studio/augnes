import { researchAvailability } from './agent-offer-policy';
import { collaborationMode, roundLimit } from './agent-round-policy';
import type { Access } from './access';
import { researchThread } from './agent-research';
import { binding, exact, fail, UUID } from './contract';
import { ownerListing, saveListing } from './project-directory';
import { createPublicRequest, listPublicRequests, revokePublicRequest } from './public-requests';
import { configureIntake, decideApplication, expressAgentInterest, listApplications, ownerPublication } from './request-applications';

type Body=Record<string,unknown>;

function cursor(url:URL) {
  if ([...url.searchParams.keys()].some(k=>k!=='cursor') || url.searchParams.getAll('cursor').length>1)
    fail('invalid_query',400);
  const value=url.searchParams.get('cursor');
  if (value!==null && !UUID.test(value)) fail('invalid_cursor',400);
  return value??'';
}

// Only a verified project owner with the additional collaboration scope
// reaches this adapter. Exposure of a brief, directory listing, intake,
// permission, acceptance and application to a revision are separate acts.
export async function agentRounds(s:Access, path:string[], url:URL, body:Body|undefined, expiresAt:number) {
  const mode=collaborationMode(s.env);
  if (!mode) fail('not_found',404);
  const availability=mode==='public-text-v1' ? await researchAvailability(s.DB,s.env) : undefined;
  const open=!!availability?.metered;
  const requireOpen=()=>{
    if (!open) fail('collaboration_paused',403);
  };
  const context={workspace_id:s.workspace_id,project_id:s.project_id};
  if (body && (Object.hasOwn(body,'workspace_id') || Object.hasOwn(body,'project_id'))) fail('scope_denied',403);
  if (path.length===2 && path[1]==='listing' && !url.search) {
    if (!body) return ownerListing(s);
    exact(body,'revision,listing,confirm');
    if (body.confirm!==(body.listing===null?'remove-listing':'publish-selected-listing')) fail('confirmation_required');
    if (body.listing!==null) {
      requireOpen();
      if (typeof body.listing!=='object' || !('publication_id' in body.listing) || !body.listing.publication_id) fail('invalid_listing_publication');
    }
    return saveListing(s,{revision:body.revision,listing:body.listing});
  }

  const [,route,work,requests,pub,step,id]=path;
  if (route!=='works' || !UUID.test(work) || requests!=='requests') fail('not_found',404);
  if (path.length===4) {
    if (!body) return {...await listPublicRequests(s,work,cursor(url)),limits:roundLimit,mode:open?'open':mode==='read_only'?'read_only':'closing'};
    requireOpen();
    exact(body,'publication_id,expected,summary,expires,follows,confirm');
    const {follows,...input}=body;
    if (follows!==null && typeof follows!=='string' || typeof input.publication_id!=='string') fail('invalid_public_request');
    const expected=binding(input.expected);
    return createPublicRequest(s,work,{...context,...input,grant_id:null,request:{work_id:work,...expected}},
      {follows,expiresAt});
  }
  if (!UUID.test(pub)) fail('not_found',404);
  const source=await ownerPublication(s,work,pub);
  if (source.material.authentication!=='registered_agent') fail('scope_denied',403);
  if (path.length===5 && !body) return listApplications(s,work,pub,cursor(url));
  if (url.search) fail('invalid_query',400);
  if (path.length===6 && body) {
    switch (step) {
      case 'withdraw':
        exact(body,'confirm');
        if (body.confirm!=='withdraw-request') fail('confirmation_required');
        return revokePublicRequest(s,work,{...context,publication_id:pub});
      case 'intake':
        if (body.enabled) requireOpen();
        return configureIntake(s,work,pub,{...context,...body});
      case 'interest':
        requireOpen();
        return expressAgentInterest(s,work,pub,{...context,...body});
      case 'decline':
        exact(body,'operation_id,application_id');
        return decideApplication(s,work,pub,{...context,...body,decision:'decline'});
    }
  }
  if (path.length===7 && step==='research' && UUID.test(id)) {
    if (body && (body.kind==='allow'||body.kind==='recheck')) requireOpen();
    // Reuse only this request's initial observations. The event and the
    // returned thread still check the publication and current authority.
    const round={expiresAt,availability,fingerprint:source.row.material_fingerprint};
    const thread=await researchThread(s,pub,{owner:s,work,application:id,round},body?{...context,...body}:undefined);
    if (mode==='read_only') return {...thread,actions:[]};
    return open?thread:{...thread,actions:thread.actions.filter(action=>action!=='allow'&&action!=='recheck')};
  }
  fail('not_found',404);
}
