import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { EVIDENCE_REVIEW_FORMAT, PERSONAL_EVIDENCE_REVIEW_FORMAT, MAX_EVIDENCE_REVIEW_BYTES,
  prepareProjectReview, readProjectReview, validateEvidenceReview } from '../apps/web_planning/src/evidence-review-contract.mjs';
import { headBinding, makeRevision, normalizePayload } from '../apps/web_planning/src/contract.ts';
import { exportFiles, selectedFiles } from '../apps/web_planning/src/files.ts';
import { selectWebExport } from '../lib/vnext/web-export-admission.ts';

const portable = {
  format:EVIDENCE_REVIEW_FORMAT, study:'/research/observation-example', method:'scope_review',
  source:{revision:'release-1',sha256:'a'.repeat(64)}, unit:'',
  evidence:[{id:'observed',result:'Observed on the first release only.'}],
  claims:[{id:'claim',before:'All releases agreed.',after:'The first release agreed.',disposition:'revise',evidence_ids:['observed']}],
  reviewer:null, next_question:'Does the second release agree?', recheck_when:'A second release becomes available.',
};
const raw=Buffer.from(JSON.stringify(portable,null,2).replaceAll('\n','\r\n')+'\r\n');
const hash=createHash('sha256').update(raw).digest('hex');

async function verifyPortableReview() {
  assert.equal(validateEvidenceReview(portable),portable);
  for(const change of [
    v=>{v.project_id=randomUUID();},
    v=>{v.claims[0].evidence_ids=['unreturned'];},
    v=>{v.evidence.push(v.evidence[0]);},
    v=>{v.claims[0].disposition='retain';},
    v=>{v.reviewer={network:'https://example.org/peer?token=secret'};},
    v=>{v.source.sha256='a'.repeat(63);},
  ]){
    const invalid=structuredClone(portable);change(invalid);
    assert.throws(()=>validateEvidenceReview(invalid),/Invalid research review/);
  }
  const fitted={...portable,unit:'g/mm',evidence:[{id:'observed',n:333,slope:-193.01}],
    reviewer:{network:'https://review.example/agentic/scope_review'}};
  assert.equal(validateEvidenceReview(fitted),fitted);
  assert.throws(()=>validateEvidenceReview({...fitted,unit:''}),/measurement unit/);

  const scope={workspace_id:randomUUID(),project_id:randomUUID(),author_ref:randomUUID()};
  const workId=randomUUID();
  const original=normalizePayload(scope,{goal:'Review measurements',success_criteria:['Check stated scope'],non_goals:[]},[]);
  const first=makeRevision(scope,workId,headBinding(),randomUUID(),original,'2026-01-01T01:00:00.000Z');
  const basis={workspace_id:scope.workspace_id,project_id:scope.project_id,work_id:workId,...headBinding(first)};
  const prepared=await prepareProjectReview(raw,basis);
  assert.equal(prepared.name,'research-review-'+hash+'.txt');
  assert(prepared.text.includes('Selected project revision: '+JSON.stringify(basis)));
  assert(prepared.text.includes('Original review SHA-256: '+hash));
  assert.deepEqual(Buffer.from(prepared.text).subarray(-raw.length),raw);
  assert.deepEqual(await readProjectReview(prepared.name,prepared.text),prepared);
  const personal={...fitted,format:PERSONAL_EVIDENCE_REVIEW_FORMAT,
    inference:{kind:'otari',model:'provider/model:2026',origin:'https://relay.example'}};
  const personalRaw=Buffer.from(JSON.stringify(personal,null,2));
  const attached=await prepareProjectReview(personalRaw,basis);
  const reopened=await readProjectReview(attached.name,attached.text);
  assert.deepEqual(reopened.review,personal);
  assert.deepEqual(Buffer.from(reopened.text).subarray(-personalRaw.length),personalRaw);
  await assert.rejects(readProjectReview(prepared.name,prepared.text.replace('awaiting project review','adopted')),/attachment identity/);
  await assert.rejects(readProjectReview(prepared.name,prepared.text.replace('All releases agreed.','All fixed releases agreed.')),/attachment identity/);
  await assert.rejects(readProjectReview('other.txt',prepared.text),/attachment identity/);
  await assert.rejects(prepareProjectReview(new Uint8Array([0xc3,0x28]),basis),/UTF-8 JSON/);
  await assert.rejects(prepareProjectReview(Buffer.alloc(MAX_EVIDENCE_REVIEW_BYTES+1,32),basis),/file size/);
  await assert.rejects(prepareProjectReview(raw,{...basis,revision:0}),/project revision/);

  // Exercise the actual Web export verifier and the selected-text admission used by
  // the local Codex consumer. Retaining the review adds a file; the goal stays as authored.
  const selection=selectedFiles(original,[{name:prepared.name,role:'source',data:Buffer.from(prepared.text).toString('base64')}],first);
  const second=makeRevision(scope,workId,headBinding(first),randomUUID(),selection.payload,'2026-01-01T02:00:00.000Z');
  assert.deepEqual(second.definition,first.definition);
  const complete=exportFiles([first,second],selection.bodies);
  const expected={export_fingerprint:complete.fingerprint,work_id:workId,...headBinding(second)};
  const native=selectWebExport(complete,expected,[second.files[0]]);
  assert.equal(native.files[0].media_type,'text/plain');
  assert.deepEqual(Buffer.from(native.files[0].base64,'base64'),Buffer.from(prepared.text));
  assert.throws(()=>selectWebExport(complete,{...expected,fingerprint:first.fingerprint},second.files),/basis_changed/);
  console.log('Portable review, exact source bytes, project revision binding and selected Web-to-native readback passed.');
}

// Use the same independently authorized, file-oriented client as a later
// agent session. Only the selected task setup is passed to this child.
async function readWorkbench(setupFile) {
  const { readFile } = await import('node:fs/promises');
  const { openFileTask, openFileProject } = await import('../apps/augnes_apps/scripts/web-file-client.mjs');
  const { origin, workspace_id, project_id, work_id } = JSON.parse(await readFile(setupFile, 'utf8'));
  assert.equal(new URL(origin).hostname, '127.0.0.1');
  const login = await fetch(origin + '/_local/login', {method:'POST', headers:{origin}, redirect:'manual'});
  assert.equal(login.status, 303);
  process.env.AUGNES_WEB_ORIGIN = origin;
  process.env.AUGNES_WEB_FIXTURE_COOKIE = login.headers.getSetCookie()[0].split(';')[0];
  const project = await openFileProject(origin, project_id);
  const task = await openFileTask(setupFile);
  const {saved} = await task.planning.resume();
  const {revisions} = await (await project.request('/api/work/' + work_id + '/history')).json();
  assert.equal(revisions.length, 3);
  const [first, reviewed, attached] = revisions;
  assert.deepEqual(saved, attached);
  assert.deepEqual(saved.definition, reviewed.definition);
  assert.deepEqual(saved.sources, first.sources);
  const [file] = (await task.listSavedFiles(saved.revision)).files;
  const opened = await task.savedFile(saved.revision, file.name);
  assert.deepEqual(opened.revision, {work_id, ...headBinding(saved)});
  assert.equal(opened.decision, null);
  assert.equal(file.role, 'source');
  const original = await readProjectReview(opened.file.name,opened.text);
  assert.deepEqual(original.basis,{workspace_id,project_id,work_id,...headBinding(reviewed)});
  assert.deepEqual(original.review,portable);
  assert.equal(original.name,'research-review-'+hash+'.txt');
  const complete = await (await project.request('/api/work/' + work_id + '/export')).json();
  const selected = selectWebExport(complete, {export_fingerprint:complete.fingerprint,work_id,...headBinding(saved)}, [file]);
  assert.deepEqual(Buffer.from(selected.files[0].base64,'base64'), Buffer.from(original.text));
  console.log('Fresh task client confirmed the original source, proposed edits, recheck and private basis at revision 2; revision 3 preserved the authored judgment.');
}

async function verifyWorkbench() {
  const { writeFile } = await import('node:fs/promises');
  const { join } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const { planningDraft } = await import('../apps/augnes_apps/scripts/planning-notes.mjs');
  const { createCanonicalTestResourceRoot, cleanupCanonicalTestResources } = await import('./canonical-test-environment.mjs');
  const { runCanonicalChild, canonicalChildAcceptanceFailure } = await import('./canonical-child-runner.mjs');
  const { startLocal } = await import('./web-planning-local-runtime.mjs');
  const { projectSession, projectOk, projectInput, projectBindings } = await import('./web-planning-project-checks.mjs');
  const owner = createCanonicalTestResourceRoot('ag-resource-test-');
  let server;
  try {
    server = await startLocal({root:join(owner.root,'workbench'), bindings:projectBindings()});
    const entry = await projectSession(server,'A');
    const created = await projectOk(entry,'/api/projects',projectInput('A'));
    const first = created.saved, project = created.project;
    const {workspace_id,project_id} = project, work_id = first.work_id;
    const client = await projectSession(server,'A',project);
    const workPath = '/api/work/' + work_id;
    const issueTicket = async (head,draft) => ({...draft,ticket:(await projectOk(client,workPath+'/ticket',
      {expected:headBinding(head),...draft})).ticket});
    async function reviewDraft(head) {
      const review = await prepareProjectReview(raw,{workspace_id,project_id,work_id,...headBinding(head)});
      const draft = planningDraft(head);
      draft.files.push({name:review.name,role:'source',data:Buffer.from(review.text).toString('base64')});
      return draft;
    }
    const firstDraft = await reviewDraft(first);
    const oldTicket = await issueTicket(first,firstDraft);
    const edit = planningDraft(first);
    edit.definition.success_criteria.push('Also confirm the next date.');
    const second = (await projectOk(client,workPath+'/save',await issueTicket(first,edit))).saved;
    assert.equal(second.revision,2);
    assert.deepEqual(second.sources,first.sources);
    const staleRead = await client.request(workPath+'/context',{expected:headBinding(first)});
    const staleTicket = await client.request(workPath+'/ticket',{expected:headBinding(first),...firstDraft});
    const staleSave = await client.request(workPath+'/save',oldTicket);
    for(const r of [staleRead,staleTicket])assert.deepEqual([r.status,r.data.error],[409,'refresh_required']);
    assert.deepEqual([staleSave.status,staleSave.data.error],[409,'conflict']);
    assert.equal((await projectOk(client,workPath+'/resolve',oldTicket)).outcome,'unknown');
    assert.equal((await projectOk(client,workPath+'/history')).revisions.length,2);
    assert.equal((second.files??[]).length,0);
    const freshTicket = await issueTicket(second,await reviewDraft(second));
    const third = (await projectOk(client,workPath+'/save',freshTicket)).saved;
    assert.equal(third.revision,3);
    assert.deepEqual((await projectOk(client,workPath+'/resolve',freshTicket)).saved,third);
    assert.deepEqual((await projectOk(client,workPath+'/save',freshTicket)).saved,third);
    const setupFile = join(owner.root,'task.json');
    await writeFile(setupFile,JSON.stringify({format:'augnes_web_file_task.v1',origin:server.origin,workspace_id,project_id,work_id}),
      {flag:'wx',mode:0o600});
    const result = await runCanonicalChild({resourceOwner:owner,suite:'web-planning',label:'independent review reader',
      command:process.execPath,args:['--import','tsx',fileURLToPath(import.meta.url),'--read-workbench',setupFile],
      cwd:process.cwd(),env:process.env,timeoutMs:30000});
    const failure = canonicalChildAcceptanceFailure(result,{suite:'web-planning',timeoutMs:30000,requireNaturalExit:true});
    if(failure)throw failure;
    assert.equal(server.externalRequests(),0);
    console.log('Authenticated Workbench refused stale staging / ticket (409 refresh_required) and stale save (409 conflict), then reconciled the deliberate recheck and save without duplicate revisions.');
  } finally {
    try {await server?.close();}
    finally {assert(cleanupCanonicalTestResources([owner]).every(r=>r.completed));}
  }
}

if (process.argv[2] === '--read-workbench') await readWorkbench(process.argv[3]);
else {
  await verifyPortableReview();
  if (process.argv[2] === '--workbench') await verifyWorkbench();
}
