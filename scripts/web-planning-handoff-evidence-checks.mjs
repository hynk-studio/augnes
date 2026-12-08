import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { headBinding, reference } from '../apps/web_planning/src/contract.ts';
import { selectWebExport } from '../lib/vnext/web-export-admission.ts';
import { planningDraft } from '../apps/augnes_apps/scripts/planning-notes.mjs';
import { projectInput, projectOk as ok, projectSession as session } from './web-planning-project-checks.mjs';

export async function checkHandoffEvidence(s, entry, passed) {
  const { project, saved } = await ok(entry, '/api/projects', { ...projectInput('A'), name: 'Handoff evidence fixture' });
  let head = saved;
  const owner = await session(s, 'A', project), work = '/api/work/' + saved.work_id;
  const draft = planningDraft(saved);
  draft.files = [{name:'agenda.txt', role:'source', data:Buffer.from('Workshop agenda').toString('base64')}];
  const ticket = await ok(owner, work + '/ticket', {...draft, expected:headBinding(saved)});
  const candidate = (await ok(owner, work + '/save', {...draft, ticket:ticket.ticket})).saved;
  head = candidate;
  async function grant(max_updates) {
    const g = await ok(owner, work + '/continuation/create', {
      grant_id:randomUUID(), expected:headBinding(head), recipient:s.env.LOCAL_PARTICIPANT_LOGIN,
      obligation:'Assess the venue revision and report back to the owner.', expires:Date.now()+3600_000,
      max_updates, confirm:'share-this-work-history',
    });
    return { reader:await session(s,'B',project,'/continue/'+g.id), api:'/api/continuation/'+g.id, g };
  }
  const main=await grant(5), other=await grant(2), readOnly=await grant(0);
  const body=extras=>({request_key:randomUUID(),expected:headBinding(head),report:'Reviewed venue evidence.',next_action:'Owner reviews the venue.',...extras});
  async function save(input) {
    head=(await ok(main.reader,main.api+'/save',input)).saved;
    return head;
  }
  async function refuse(target,input,status,code) {
    const result=await target.reader.request(target.api+'/save',input);
    assert.equal(result.status,status,JSON.stringify(result.data));assert.equal(result.data.error,code);
  }
  assert((await ok(main.reader,main.api)).history.every(r=>!r.continuation?.handoff));
  const report=await save(body({}));
  assert.equal(report.format,'web_planning_revision.v0.10');
  const event={kind:'accept',candidate:reference(candidate),changed_target:'Venue on the printed agenda',
    decision_authority:'The organizer chooses the venue. The recipient can report.',next_review:{event:'The venue replies.'},
    source:'Venue memo in the shared work',first_available_at:report.recorded_at,as_of:candidate.recorded_at};
  assert(report.recorded_at>candidate.recorded_at);
  await refuse(readOnly,body({handoff:event}),403,'continuation_read_only');
  await refuse(main,body({handoff:{...event,candidate:{...event.candidate,work_id:randomUUID()}}}),409,'handoff_reference_mismatch');
  await refuse(main,body({handoff:{...event,next_review:{at:event.as_of}}}),422,'invalid_handoff_review');
  await refuse(main,body({handoff:{...event,first_available_at:'9999-01-01T00:00:00.000Z'}}),422,'future_handoff_evidence');
  const original=body({handoff:event}), accepted=await save(original);
  assert.equal(accepted.format,'web_planning_revision.v0.12');
  assert.equal(accepted.continuation.obligation,main.g.obligation);
  assert.deepEqual((await ok(main.reader,main.api+'/save',original)).saved,accepted);
  assert.deepEqual((await ok(main.reader,main.api+'/resolve',{request_key:original.request_key})).saved,accepted);
  await refuse(main,body({handoff:event}),409,'handoff_already_accepted');

  const result={kind:'decision',acceptance:reference(accepted),decision_authority:'The organizer retains the venue decision.',outcome:'unknown',source:'Awaiting a signed return',
    as_of:accepted.recorded_at,first_available_at:null};
  await refuse(other,body({handoff:result}),409,'handoff_recipient_mismatch');
  await refuse(main,body({handoff:{...result,acceptance:reference(report)}}),409,'handoff_acceptance_mismatch');
  await refuse(main,body({handoff:{...result,as_of:candidate.recorded_at}}),409,'handoff_acceptance_mismatch');
  const pending=await save(body({handoff:result}));
  assert.equal(pending.continuation.handoff.outcome,'unknown');
  const outcome=await save(body({handoff:{...result,outcome:'maintained',as_of:pending.recorded_at,
    first_available_at:pending.recorded_at,source:'Signed venue decision, item 2'}}));
  const delivery={kind:'delivery',decision:reference(outcome),delivered_to:'Workshop organizer',
    as_of:outcome.recorded_at,first_available_at:outcome.recorded_at,source:'Receipt for decision item 2'};
  await refuse(main,body({handoff:{...delivery,decision:reference(accepted)}}),409,'handoff_decision_mismatch');
  await save(body({handoff:delivery}));
  assert.equal((await ok(main.reader,main.api)).remaining_updates,0);
  assert((await ok(owner,'/api/works')).items.some(i=>i.work_id===saved.work_id && i.latest_continuation.handoff.kind==='delivery'));
  const exported=await ok(owner,work+'/export');
  assert.equal(exported.format,'web_planning_export.v0.12');
  assert.deepEqual(exported.revisions.flatMap(r=>r.continuation?.handoff?.kind??[]),['accept','decision','decision','delivery']);
  const copy=(await owner.request(work+'/reading-export')).raw;
  assert.match(copy,/Source became available after the cutoff/);assert.match(copy,/First available time unknown/);
  assert.match(copy,/Source available by the cutoff/);
  const expected={export_fingerprint:exported.fingerprint,...reference(head)};
  assert.equal(selectWebExport(exported,expected,[head.files[0]]).files[0].base64,draft.files[0].data);
  assert.throws(()=>selectWebExport(exported,expected,[{...head.files[0],name:'unselected-decision.txt'}]),/web_export_selected_file_not_current/);

  // Reconstruct into this disposable project with all previous live grants present.
  await s.db.batch(['web_planning_revision','web_planning_file'].map(table=>
    s.db.prepare('DELETE FROM '+table+' WHERE workspace_id=? AND project_id=?').bind(project.workspace_id,project.project_id)));
  await ok(owner,'/api/reconstruct-exchange',{export:exported,confirm:'reconstruct-empty-store'});
  assert.deepEqual(await ok(owner,work+'/export'),exported);
  assert.equal((await main.reader.request(main.api)).status,403);
  passed('decision handoff: a signed-in recipient accepts one exact candidate and links later unknown, maintained and delivery evidence; late sources, cross-grant and out-of-order claims, duplicate saves, reconstruction and selected Native material are distinguished');
}
