import { canonical, exact, fail, FINGERPRINT, UUID, workRef, type WorkRef } from './contract';
import { EVIDENCE_REVIEW_FORMAT, validateEvidenceReview } from './evidence-review-contract.mjs';
import { requirePublishableText } from './public-requests';
import { sourceHash, sourceRevision, study } from './palmer-review-basis.mjs';
import { penguinData } from './palmer-plot';
import { publicDroughtExample } from './news-watch-drought';

// Web proposals reuse the portable research review. Neither a supplied reviewer
// label nor a URL authenticates its author. Only the current binding can do so.
export const researchLimit = {results:3, events:20, resultBytes:24_576, message:1_000};
type Basis = {study:string;source_url:string;revision:string;sha256:string};
type Category = 'review'|'correction'|'analysis'|'rebuttal'|'question';
type Change = 'source_changed'|'judgment_changed';
type Review = 'adopt'|'partial'|'hold'|'reject';
type Payload =
  | {kind:'allow';basis:Basis;message:string;predecessor:string|null}
  | {kind:'revoke';message:string}
  | {kind:'result';category:Category;review:ReturnType<typeof validateEvidenceReview>;verification:string;
     uncertainty:string;publication_consent:boolean;successor_consent:boolean}
  | {kind:'review';result_digest:string;disposition:Review;reason:string;next_action:string}
  | {kind:'record_use';result_digest:string;target:WorkRef;message:string}
  | {kind:'recheck';result_digest:string;change:Change;basis:Basis;message:string};

export type ResearchInput = Payload & {expected_version:number;operation_id:string};
export type ResearchEvent = (Exclude<Payload,{kind:'result'}> |
  Extract<Payload,{kind:'result'}> & {result_digest:string;basis:Basis;predecessor:string|null}) &
  {version:number;operation_id:string;at:string};

export function researchPresets() {
  const presets = [{label:'Palmer penguins · published measurements',basis:{
    study,source_url:penguinData,revision:sourceRevision,sha256:sourceHash}}];
  const report=publicDroughtExample();
  for (const source of report.comparison?.evidence ?? []) if (source.role==='cumulative') {
    presets.push({label:'News Watch · CONUS drought area · '+source.map_date,basis:{
      study:'/research/news-watch',source_url:source.official_url,revision:source.map_date,sha256:source.sha256}});
  }
  return presets;
}

function text(value:unknown,field:string) {
  if (typeof value!=='string' || !value.trim() || value.length>researchLimit.message ||
      !value.isWellFormed() || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(value))
    fail('invalid_research_text');
  requirePublishableText(value,field);
}
function basis(b:Basis) {
  exact(b,'study,source_url,revision,sha256');
  if (typeof b.study!=='string' || !/^\/research\/[a-z][a-z0-9-]{0,95}$/.test(b.study) ||
      typeof b.revision!=='string' || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(b.revision) ||
      typeof b.sha256!=='string' || !/^[a-f0-9]{64}$/.test(b.sha256) ||
      typeof b.source_url!=='string' || b.source_url.length>800 || !URL.canParse(b.source_url)) fail('invalid_research_basis');
  const url=new URL(b.source_url);
  if (url.protocol!=='https:' || url.username || url.password || url.hash || url.href!==b.source_url)
    fail('invalid_research_basis');
  requirePublishableText(decodeURIComponentSafe(url.href),'basis.source_url');
}
function decodeURIComponentSafe(s:string) {
  try {return decodeURIComponent(s);} catch {return fail('invalid_research_basis');}
}
function digest(value:unknown) {
  if (typeof value!=='string' || !FINGERPRINT.test(value)) fail('invalid_research_digest');
}

export function researchInput(value:unknown, contributor:boolean):ResearchInput {
  const v=value as ResearchInput;
  if (!v || typeof v!=='object' || typeof v.operation_id!=='string' || !UUID.test(v.operation_id) ||
      !Number.isSafeInteger(v.expected_version) || v.expected_version<0) fail('invalid_research_operation');
  if (contributor !== (v.kind==='result')) fail('research_role_required',403);
  const fields=(keys:string)=>exact(value,'kind,operation_id,expected_version,'+keys);
  switch(v.kind) {
    case 'allow':
      fields('basis,message,predecessor');
      basis(v.basis); text(v.message,'message');
      if(v.predecessor!==null)digest(v.predecessor);
      break;
    case 'revoke':
      fields('message'); text(v.message,'message'); break;
    case 'result':
      fields('category,review,verification,uncertainty,publication_consent,successor_consent');
      if (!['review','correction','analysis','rebuttal','question'].includes(v.category) ||
          typeof v.publication_consent!=='boolean' || typeof v.successor_consent!=='boolean' ||
          v.review?.format!==EVIDENCE_REVIEW_FORMAT || v.review.reviewer!==null) fail('invalid_research_result');
      try { validateEvidenceReview(v.review); } catch { fail('invalid_evidence_review'); }
      text(v.verification,'verification'); text(v.uncertainty,'uncertainty');
      // Only these passages can be disclosed to a successor. Use the same
      // privacy checks as the public request editor before accepting them.
      text(v.review.next_question,'review.next_question'); text(v.review.recheck_when,'review.recheck_when');
      for (const [i,item] of v.review.evidence.entries()) {
        if ('result' in item) text(item.result,'review.evidence['+i+'].result');
      }
      for (const [i,claim] of v.review.claims.entries()) {
        requirePublishableText(claim.before,'review.claims['+i+'].before');
        requirePublishableText(claim.after,'review.claims['+i+'].after');
      }
      if (v.review.unit) requirePublishableText(v.review.unit,'review.unit');
      break;
    case 'review':
      fields('result_digest,disposition,reason,next_action'); digest(v.result_digest);
      if(!['adopt','partial','hold','reject'].includes(v.disposition))fail('invalid_research_review');
      text(v.reason,'reason'); text(v.next_action,'next_action'); break;
    case 'record_use':
      fields('result_digest,target,message'); digest(v.result_digest); text(v.message,'message');
      workRef(v.target);
      if(typeof v.target.work_id!=='string'||typeof v.target.fingerprint!=='string')fail('invalid_research_target');
      break;
    case 'recheck':
      fields('result_digest,change,basis,message'); digest(v.result_digest); text(v.message,'message'); basis(v.basis);
      if (v.change!=='source_changed' && v.change!=='judgment_changed')fail('invalid_research_change');
      break;
    default: fail('invalid_research_operation');
  }
  return v;
}

export function researchState(events:ResearchEvent[], accepting:boolean, active:boolean, writable:boolean, room:boolean) {
  const results=events.filter(e=>e.kind==='result'), result=results.at(-1);
  const decision=events.findLast(e=>e.kind==='review');
  const last=events.at(-1);
  const changed=events.findLast(e=>e.kind==='recheck');
  const recheck=!!changed && changed.version>(result?.version??0) && changed.version>(decision?.version??0);
  const reviewed=result && decision && decision.version>result.version && !recheck ? decision : null;
  const allowed=last?.kind==='allow'?last:null;
  const remaining=researchLimit.events-events.length;
  const owner:string[]=[], agent:string[]=[];
  if (writable && remaining>0) {
    if(allowed) {
      owner.push('revoke');
      if(active && remaining>=2)agent.push('submit_result');
    } else {
      if(accepting && results.length<researchLimit.results && remaining>=3 && (!result || reviewed || recheck))owner.push('allow');
      if(result && !reviewed)owner.push('review');
      if(reviewed && room && remaining>=2)owner.push('recheck');
      if(result && reviewed && (reviewed.disposition==='adopt'||reviewed.disposition==='partial') &&
          !events.some(e=>e.kind==='record_use' && e.result_digest===result.result_digest))owner.push('record_use');
    }
  }
  return {owner,agent,allowed,result,reviewed,recheck,changed};
}

export function checkResearchStep(input:ResearchInput, state:ReturnType<typeof researchState>) {
  if (input.kind==='result') {
    const b=state.allowed?.basis;
    if (!state.agent.includes('submit_result') || !b || input.review.study!==b.study ||
        input.review.source.sha256!==b.sha256 || input.review.source.revision!==b.revision)
      fail('research_permission_or_source_changed',409);
  } else {
    if (!state.owner.includes(input.kind))fail('research_action_unavailable',409);
    if ('result_digest' in input && input.result_digest!==state.result?.result_digest)fail('research_result_changed',409);
    if (input.kind==='recheck' && input.change==='source_changed' && canonical(state.result!.basis)===canonical(input.basis))
      fail('research_source_unchanged',409);
    if (input.kind==='allow' && state.recheck && canonical(state.changed!.basis)!==canonical(input.basis))
      fail('research_basis_changed',409);
  }
}
