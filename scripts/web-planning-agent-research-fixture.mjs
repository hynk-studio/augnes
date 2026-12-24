import assert from 'node:assert/strict';
import { randomUUID, createHash } from 'node:crypto';
import path from 'node:path';
import { bundleWebPlanning, webRoot } from './build-web-planning.mjs';
import { startLocal } from './web-planning-local-runtime.mjs';
import { projectBindings } from './web-planning-project-checks.mjs';
import { agentOfferFixture } from './web-planning-agent-offer-checks.mjs';
import { fixtureClientId, fixtureIssuer, fixtureProvider } from './web-planning-recipient-signin-checks.mjs';
import { createBetaOwner, ownerForm } from './test-web-planning-project-directory.mjs';
import { sessionAt } from './web-planning-first-contributor-checks.mjs';
import { headBinding } from '../apps/web_planning/src/contract.ts';

const issuer='https://agent-authkit.example.test';
export const scope='augnes:offer augnes:contribute';
export const collection='/api/agent-applications';
export const independent='agent_reg_PublicResearchA', successor='agent_reg_PublicResearchB';
export const op=(version,kind,fields)=>({operation_id:randomUUID(),expected_version:version,kind,...fields});
export const grant=(version,basis,predecessor=null)=>op(version,'allow',{
  message:'Review the public measurements. Explain what can be inferred.',basis,predecessor});
export const feedback=(version,digest,disposition,reason)=>op(version,'review',{
  result_digest:digest,disposition,reason,next_action:'Check the next source edition when available.'});

// A real Worker bundle and isolated D1. Issuers, participants and private
// owner material are synthetic. Never contact a live provider.
export async function researchFixture(root) {
  assert(root,'owned_test_root_required');
  // Keep the optional transport beside its owned root. The independent
  // request fixtures can still use a plain directory and default origin.
  const endpoint=typeof root==='string'?{directory:root}:root;
  const {directory,origin='https://recipient.example.test',onIssuer}=endpoint;
  assert(typeof directory==='string' && directory,'owned_test_root_required');
  const server=await startLocal({root:directory,bindings:{...projectBindings(),PUBLIC_SUCCESSION_MODE:'verified-email-home-v1',
    PUBLIC_REQUEST_MODE:'selected-public-request-v1',PUBLIC_PROJECT_DIRECTORY_MODE:'owner-listed-v1'}});
  try {
    const provider=fixtureProvider(), issuerFixture=agentOfferFixture(origin,provider);
    onIssuer?.(issuerFixture.token);
    const recipient=await bundleWebPlanning(path.join(webRoot,'src/recipient-worker.ts'),['workerd']);
    const initial={...server.env,APP_ORIGIN:origin,PUBLIC_PROJECT_REQUEST_ORIGIN:origin,
      PUBLIC_BETA_MODE:'capped-email-v1',BETA_AUTHOR_LIMIT:'1',BETA_ENROLLMENT:'paused',PROJECT_ADMITTED_EMAILS:'[]',
      PUBLIC_RECIPIENT_ORIGIN:origin,REQUEST_APPLICATION_MODE:'verified-email-applicant-v1',
      WORKOS_CLIENT_ID:fixtureClientId,WORKOS_ISSUER:fixtureIssuer,WORKOS_COOKIE_PASSWORD:randomUUID()+randomUUID(),
      WORKOS_AGENT_ISSUER:issuer,BETA_AGENT_RESEARCH:'public-review-v1'};
    const configure=(overrides,script=recipient.code)=>server.setOptions({script,outboundService:issuerFixture.fetch,
      bindings:Object.fromEntries(Object.entries({...initial,...overrides}).filter(([,value])=>value!==undefined))});
    await configure({BETA_ENROLLMENT:'open'});
    const owner=await createBetaOwner(server,provider,undefined,undefined,origin);
    const desk=await owner.createProject('Reporting desk');
    await configure({});
    const publications=[];
    const limited=(changes={})=>configure({BETA_AGENT_INTAKE:JSON.stringify({
      mode:'open',publications,max_participants:2,daily_calls:180,daily_calls_per_participant:120,suspended:[],...changes})});
    const selected=(id=independent,extra={})=>configure({BETA_AGENT_REGISTRATION:id,...extra});
    const bytes=Buffer.from('PRIVATE_AUTHOR_CONTEXT');
    async function publish(beta,name,question,evidence,result_url,named=false) {
      const {project,saved}=beta,work='/api/work/'+saved.work_id,id=randomUUID();
      const scope={workspace_id:project.workspace_id,project_id:project.project_id};
      const session=await sessionAt(server,origin+'/publications/'+project.project_id+'/'+saved.work_id,
        {cookie:beta.session.cookies},project);
      const api=(route,body,status)=>session.request(route,body===undefined?undefined:{...scope,...body},status);
      const source=await api(work+'/exchanges/save',{kind:'request',basis:null,expected:headBinding(saved),
        request_key:randomUUID(),message:'PRIVATE_OWNER_BRIEF',next_action:'Check published material only.',
        files:[{name:'owner-only.txt',media_type:'text/plain',bytes:bytes.length,
          digest:'sha256:'+createHash('sha256').update(bytes).digest('hex'),data:bytes.toString('base64')}]});
      const base=work+'/public-requests',management=base+'/'+id+'/applications';
      const grant=named ? await api(work+'/participation/create',{grant_id:randomUUID(),
        request:source.item.ref,expected:source.head,recipient:'reader@example.test',indices:[0],
        brief:'Check the named file.',next_action:'Return a correction.',expires:Date.now()+7_200_000}) : null;
      await api(base+'/create',{publication_id:id,request:source.item.ref,expected:source.head,grant_id:grant?.id??null,
        summary:{project:name,title:name,purpose:'Review a research claim.',need:question,
          evidence,reason:'We need an independent check.',expected_return:'Return a text review.',
          checking_use:'The project owner checks the result before using it.'},
        expires:Date.now()+3_600_000,confirm:'publish-selected-request'});
      const edit=await ownerForm(server,beta,'save',origin,'/request/'+saved.work_id+'/'+id);
      const posted=await edit.submit({name,purpose:question,keywords:'public methods',result_url,publication_id:id});
      assert.equal(posted.status,303,await posted.clone().text());
      const intake=(version,enabled)=>api(management+'/intake',{operation_id:randomUUID(),expected_version:version,enabled});
      await intake(0,true);
      publications.push(id);
      return {id,work,scope,api,management,intake,endpoint:collection+'/'+id,
        owner:(app,input,status)=>api(management+'/'+app+'/research',input,status)};
    }
    const palmer=await publish(owner,'Palmer penguins','Do the pooled and within-group slopes agree?',
      'Use the published Palmer measurements.','/research/palmer-penguins');
    const watch=await publish(desk,'News Watch','How did drought area change in CONUS?',
      'U.S. Drought Monitor area tables for December 1 and 8, 2026.','');
    const publishNamed=async()=>publish(await owner.createProject('Named recipient'),
      'Palmer replication','Do pooled estimates agree?', 'Check the published measurements.','',true);
    const exchanges=issuerFixture.emailSignIns;
    const visit=async(route,body,status=200,claims)=>{
      const url=new URL(route,origin);
      assert.equal(url.origin,origin);
      const headers=claims?{authorization:'Bearer '+issuerFixture.token(claims)}:{};
      const response=await server.mf.dispatchFetch(url.href,body===undefined?{headers}:
        {method:'POST',headers:{...headers,'content-type':'application/json'},body:JSON.stringify(body)});
      const text=await response.text();
      if(Array.isArray(status))assert(status.includes(response.status),route+' '+text.slice(0,160));
      else assert.equal(response.status,status,route+' '+text.slice(0,160));
      assert.equal(response.headers.get('set-cookie'),null);
      for(const value of ['PRIVATE_AUTHOR_CONTEXT','PRIVATE_OWNER_BRIEF','owner-only.txt',owner.email,bytes.toString('base64')])
        assert(!text.includes(value),'private material in '+route);
      if(claims)assert.equal(response.headers.get('cache-control'),'no-store');
      if(Array.isArray(status))return response.status;
      return response.headers.get('content-type')?.includes('application/json')?JSON.parse(text):text;
    };
    const agent=(sub=independent,overrides={})=>(route,body,status)=>visit(route,body,status,{sub,scope,...overrides});
    const emailApplication=id=>server.mf.dispatchFetch(origin+'/apply/'+id,{headers:{cookie:owner.session.cookies}});
    return {server,provider,owner,configure,limited,selected,palmer,watch,agent,visit,emailApplication,publishNamed,
      check:()=>{assert.equal(issuerFixture.emailSignIns,exchanges);assert.equal(server.externalRequests(),0);}};
  } catch(error) {
    await server.close();
    throw error;
  }
}
