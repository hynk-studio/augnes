import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {HostReviewError, openHostReviewTask} from '../apps/augnes_apps/scripts/host-review-task.mjs';
import {planningDraft} from '../apps/augnes_apps/scripts/planning-notes.mjs';
import {digest, openFileTask} from '../apps/augnes_apps/scripts/web-file-client.mjs';
import {readProjectReview} from '../apps/web_planning/src/evidence-review-contract.mjs';
import {createCanonicalTestResourceRoot, cleanupCanonicalTestResources} from './canonical-test-environment.mjs';
import {startLocal} from './web-planning-local-runtime.mjs';
import {projectBindings, projectInput, projectOk, projectSession, projectAgentSession} from './web-planning-project-checks.mjs';

const failure = code => error => error instanceof HostReviewError && error.code === code && !error.message.includes('PRIVATE');
const owner = createCanonicalTestResourceRoot('ag-resource-test-');
let server;
try {
  server = await startLocal({root:join(owner.root,'worker'), bindings:projectBindings()});
  const account = await projectSession(server,'A');
  const {project,saved:first} = await projectOk(account,'/api/projects',projectInput('A'));
  const {workspace_id, project_id} = project, work_id = first.work_id;
  const setup = {format:'augnes_web_file_task.v1',origin:server.origin,workspace_id,project_id,work_id};
  const path = join(owner.root,'task.json'), raw = JSON.stringify(setup);
  await writeFile(path,raw,{mode:0o600,flag:'wx'});
  await projectAgentSession(server,'A',async () => {
    const privateTask = await openFileTask(path);
    async function edit(change) {
      const head = await privateTask.planning.current(), draft = planningDraft(head);
      change(draft);
      return (await privateTask.planning.save(await privateTask.planning.prepare({revision:head.revision,fingerprint:head.fingerprint},draft))).saved;
    }
    const base = await edit(d => d.files.push({name:'PRIVATE-statement.txt',role:'source',data:Buffer.from('PRIVATE ordinary prior source').toString('base64')}));
    const codex = await openHostReviewTask(path,'codex');
    assert.equal(codex.setupDigest,digest(raw));
    const {evidence,binding,instructions} = await codex.prepare();
    assert.equal(binding.revision,base.revision); assert.equal(binding.fingerprint,base.fingerprint);
    assert.match(binding.challenge,/^sha256:[a-f0-9]{64}$/);
    assert.equal(evidence.rows.length,8); assert.equal(typeof instructions,'string');
    for (const privateValue of ['PRIVATE',project_id,workspace_id,work_id,base.definition.goal,base.files[0].digest])
      assert(!JSON.stringify({evidence,binding,instructions}).includes(privateValue));
    const claims = [{id:'pooled-trend',assessment:'retain',evidence:evidence.rows.slice(0,2).map(r=>r.id)},
      {id:'within-group-trend',assessment:'revise',evidence:evidence.rows.slice(2).map(r=>r.id)}];
    const result = {binding,claims};
    const pi = await openHostReviewTask(path,'pi',codex.setupDigest);
    await assert.rejects(pi.submit(result),failure('invalid_binding'));
    await assert.rejects(codex.submit({...result,claims:claims.slice(0,1)}),failure('invalid_claims'));
    await assert.rejects(codex.submit({...result,binding:{...binding,challenge:'sha256:'+'0'.repeat(64)}}),failure('invalid_binding'));
    const otherPath = join(owner.root,'other.json');
    await writeFile(otherPath,JSON.stringify({...setup,work_id:randomUUID()}));
    await assert.rejects((await openHostReviewTask(otherPath,'codex')).submit(result),failure('invalid_binding'));
    await writeFile(path,JSON.stringify({...setup,work_id:randomUUID()}));
    await assert.rejects(codex.prepare(),failure('setup_changed'));
    await assert.rejects(codex.submit(result),failure('setup_changed'));
    await assert.rejects(openHostReviewTask(path,'codex',pi.setupDigest),failure('setup_changed'));
    await writeFile(path,JSON.stringify({...setup,format:'augnes_web_participation.v1'}));
    await assert.rejects(openHostReviewTask(path,'codex'),failure('invalid_setup'));
    await writeFile(path,raw.padEnd(4097,' '));
    await assert.rejects(openHostReviewTask(path,'codex'),failure('invalid_setup'));
    await writeFile(path,raw);
    assert.equal((await privateTask.planning.current()).fingerprint,base.fingerprint);

    const secondSession = await openHostReviewTask(path,'codex',codex.setupDigest);
    const [firstReceipt,otherReceipt] = await Promise.all([codex.submit(result),secondSession.submit(result)]);
    assert.deepEqual(firstReceipt,otherReceipt);
    const retained = await privateTask.planning.current();
    assert.equal(retained.revision,base.revision+1); assert.equal(retained.fingerprint,firstReceipt.fingerprint);
    assert.deepEqual(retained.definition,base.definition); assert.deepEqual(retained.sources,base.sources);
    assert.deepEqual(retained.files,[...base.files,firstReceipt.file]);
    const read = await (await openFileTask(path)).savedFile(firstReceipt.revision,firstReceipt.file.name);
    assert.equal(read.decision,null);
    const reopened = await readProjectReview(read.file.name,read.text);
    assert.deepEqual(reopened.basis,{workspace_id,project_id,work_id,revision:base.revision,fingerprint:base.fingerprint});
    assert.deepEqual(reopened.review.inference,{kind:'host',host:'codex'});
    assert.equal(reopened.review.evidence.length,8);

    const edited = await edit(d => d.definition.success_criteria.push('PRIVATE owner requests another comparison'));
    assert.deepEqual(edited.files,retained.files);
    const nextBinding = (await secondSession.prepare()).binding;
    assert.equal(nextBinding.fingerprint,edited.fingerprint);
    const nextReceipt = await secondSession.submit({binding:nextBinding,claims});
    assert.equal(nextReceipt.revision,edited.revision+1);
    assert.notEqual(nextReceipt.file.name,firstReceipt.file.name);
    const pair = await privateTask.planning.current();
    assert.deepEqual(pair.files,[...base.files,firstReceipt.file,nextReceipt.file]);
    assert.deepEqual(pair.definition,edited.definition);
    const oldSource = await privateTask.savedFile(pair.revision,firstReceipt.file.name);
    assert.equal(oldSource.text,read.text);
    const newSource = await privateTask.savedFile(pair.revision,nextReceipt.file.name);
    const newReview = await readProjectReview(newSource.file.name,newSource.text);
    assert.deepEqual(newReview.review,reopened.review);
    assert.deepEqual(newReview.basis,{workspace_id,project_id,work_id,revision:edited.revision,fingerprint:edited.fingerprint});
    assert.deepEqual(await codex.submit(result),firstReceipt);
    assert.equal((await privateTask.planning.current()).fingerprint,pair.fingerprint);

    const advanced = await edit(d => {d.files=d.files.filter(f=>f.name!==firstReceipt.file.name); d.definition.success_criteria.push('PRIVATE revised criterion');});
    assert.deepEqual(await secondSession.submit(result),firstReceipt);
    assert.deepEqual((await privateTask.planning.current()).files,[...base.files,nextReceipt.file]);
    const stale = await pi.prepare();
    assert.equal(stale.binding.revision,advanced.revision);
    const changed = await edit(d => d.definition.success_criteria.push('PRIVATE subsequent decision'));
    await assert.rejects(pi.submit({binding:stale.binding,claims}),failure('refresh_required'));
    assert.equal((await privateTask.planning.current()).fingerprint,changed.fingerprint);

    // The Worker commits once; the sender loses both the acknowledgement and its first verification read.
    const next = {binding:(await pi.prepare()).binding,claims};
    let sends = 0, lost = false;
    const realFetch = globalThis.fetch;
    globalThis.fetch = async (url, options) => {
      const {pathname} = new URL(url);
      if (lost && pathname.endsWith('/history')) throw new Error('PRIVATE interrupted follow-up');
      const response = await realFetch(url, options);
      if (pathname.endsWith('/save') && options?.method === 'POST') {
        sends++;
        assert.equal((await response.json()).outcome,'saved');
        lost = true;
        throw new Error('PRIVATE lost response');
      }
      return response;
    };
    try { await assert.rejects(pi.submit(next),failure('save_unconfirmed')); }
    finally { globalThis.fetch = realFetch; }
    assert(lost); assert.equal(sends,1);
    const recovered = await (await openHostReviewTask(path,'pi',pi.setupDigest)).submit(next);
    assert.equal(recovered.outcome,'saved'); assert.equal(recovered.revision,changed.revision+1);
    const fresh = await openFileTask(path);
    const current = await fresh.planning.current();
    assert.equal(current.fingerprint,recovered.fingerprint); assert.deepEqual(current.definition,changed.definition);
    const source = await fresh.savedFile(recovered.revision,recovered.file.name);
    assert.deepEqual((await readProjectReview(source.file.name,source.text)).review.inference,{kind:'host',host:'pi'});
    assert.equal(server.externalRequests(),0);
    console.log('Private Worker/D1 passed scoped prepare, stale and cross-task refusal, concurrent exact return, same-host reviews across revisions, retained-work preservation and lost save acknowledgement recovery.');
  });
} finally {
  try { await server?.close(); }
  finally { assert(cleanupCanonicalTestResources([owner]).every(resource => resource.completed)); }
}
