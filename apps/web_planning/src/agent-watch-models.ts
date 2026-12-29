import { createHash } from 'node:crypto';
import type { Environment } from './access';

// The host supplies the compact model_access.py output and a separate review.
const edition='57bbaf4605c2591e3beebcaed0faa96bf5adef0fa515f824057fc4e79d922967';
const root='/agent-watch/models';
const links=(html:string)=>({html,ko:html+'.ko',json:html+'.json'});
export const modelPath=/^\/agent-watch\/models(?:\/(v|check)\/([a-f0-9]{64}))?(\.ko|\.json)?$/;
export const modelLinks=links(root);

type Cohort={
  period:string;total:number;downloadable:number;unknown:number;share_bp:number;
  counts:Record<'unrestricted'|'restricted'|'noncommercial'|'api'|'hosted'|'unreleased'|'limited'|'blank',number>;
};
type Snapshot={
  source:string;homepage:string;csv:string;accessed_kst:string;license:string;terms:string;
  changes:string;sha256:string;selection_sha256:string;quarters:[Cohort,Cohort];change_bp:number;
};

export function modelAccess(env:Environment) {
  const raw=env.AGENT_WATCH_MODELS, review=env.AGENT_WATCH_MODELS_REVIEW;
  if (review==='withdrawn') return 'withdrawn';
  if (!raw && !review) return 'off';
  if (!raw || raw.length>2048 || review!=='sha256:'+edition ||
      createHash('sha256').update('augnes.agent-watch.model-access.v1\n'+raw).digest('hex')!==edition)
    return 'hold';
  const source=JSON.parse(raw) as Snapshot;
  return {schema:'augnes.agent-watch.model-access.v1' as const,access:'public_read' as const,edition,
    ...source,unit:'basis points (100 = one percentage point)',
    scope:'All records in the two publication quarters in this snapshot. Count explicit open-weight labels including restricted and non-commercial use. Limited or blank stays unknown.',
    limits:'The curated sample can be backfilled and dates can be imputed. Access at collection may differ from access at launch. No inference about usage or market share.',
    citation:{...links(root+'/v/'+edition),check:links(root+'/check/'+edition)}};
}
export type ModelAccess=Exclude<ReturnType<typeof modelAccess>,string>;
