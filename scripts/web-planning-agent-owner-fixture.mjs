import { randomUUID } from 'node:crypto';
import { researchFixture, independent } from './web-planning-agent-research-fixture.mjs';
import { researchPresets } from '../apps/web_planning/src/agent-research-contract.ts';
import { calculateFits, compareClaims, nextQuestion, recheckWhen } from '../apps/web_planning/src/agentic-review-data.mjs';

export const origin='https://recipient.example.test', issuer='https://agent-authkit.example.test';
export const projects='/api/agent-projects';
export const plan={
  purpose:'Check a claim about the Palmer sample.',question:'Do pooled and group slopes agree?',
  evidence:{source:'/agentic/penguins.csv',text:'The pooled body mass comparison is negative.'},
  judgment:'Treat the pooled sign as provisional.',uncertainty:'Some sex labels are missing.',
  success_criterion:'Check the group signs against the table.',next_action:'Fit the six groups.'};
export const openProject=name=>({...plan,name,request_key:randomUUID(),confirm:'create-private-project'});
export const basis=researchPresets()[0].basis;
export const offerFor=(brief,offer)=>({operation_id:randomUUID(),publication_fingerprint:brief.source.publication_fingerprint,offer});

export async function palmerResult(visit,version) {
  const {rows}=await calculateFits(Buffer.from(await visit('/agentic/penguins.csv')));
  const review={format:'augnes_evidence_review.v1',study:basis.study,method:'slope_comparison',
    source:{revision:basis.revision,sha256:basis.sha256},unit:'g/mm',reviewer:null,claims:compareClaims({rows}),
    evidence:rows.map(({id,n,slope})=>({id,n,slope})),next_question:nextQuestion,recheck_when:recheckWhen};
  return {operation_id:randomUUID(),expected_version:version,kind:'result',category:'analysis',review,
    verification:'Computed the pooled and within-group slopes from the CSV.',
    uncertainty:'Missing labels may affect the comparison.',publication_consent:false,successor_consent:false};
}

export async function ownerFixture(root) {
  const fixture=await researchFixture(root);
  const {agent,configure,palmer,watch}=fixture;
  const intake={mode:'open',publications:[palmer.id,watch.id],max_participants:4,
    daily_calls:420,daily_calls_per_participant:210,suspended:[]};
  const owners={mode:'open',eligible:'limited',max_owners:3,max_projects:2};
  const enable=(options={},overrides={},limits={},script)=>configure({BETA_AUTHOR_LIMIT:'4',
    BETA_AGENT_INTAKE:JSON.stringify({...intake,...overrides}),
    BETA_AGENT_PROJECTS:JSON.stringify({...owners,...limits}),...options},script);
  const owner=(sub=independent,options={})=>agent(sub,{aud:origin+projects,scope:'augnes:projects',...options});
  return {...fixture,enable,owner};
}
