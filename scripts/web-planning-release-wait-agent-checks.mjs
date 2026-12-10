import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { headBinding } from '../apps/web_planning/src/contract.ts';
import { planningDraft } from '../apps/augnes_apps/scripts/planning-notes.mjs';
import { openFileProject, openFileTask } from '../apps/augnes_apps/scripts/web-file-client.mjs';
import { canonicalChildAcceptanceFailure, runCanonicalChild } from './canonical-child-runner.mjs';
import { projectAgentSession, projectBindings, projectInput, projectOk, projectSession } from './web-planning-project-checks.mjs';

export async function checkReleaseWaitAgent({start, root, passed}) {
  const server = await start('release-wait-agent', {bindings:projectBindings()});
  const {project, saved:original} = await projectOk(await projectSession(server, 'A'), '/api/projects', projectInput('A'));
  const setup = path.join(root, 'release-owner.json'), conditionFile = path.join(root, 'release-condition.json');
  const journal = path.join(root, 'release-pending.json'), continuedSetup = path.join(root, 'release-continued.json');
  const condition = {package_name:'sample-project', after_version:'1.0', decision:'Keep the migration on hold.',
    next_check:'Review the compatibility notes before deciding on migration.'};
  await writeFile(conditionFile, JSON.stringify({...condition, expected:headBinding(original)}));
  let registry = 'waiting';
  const publicReads = [];
  await server.setOptions({outboundService:request => {
    publicReads.push(request.url);
    if (registry === 'unavailable') return new Response('', {status:503});
    if (request.url === 'https://pypi.org/simple/sample-project/') return Response.json({name:'sample-project',
      meta:{'api-version':'1.1'}, files:[], versions:registry === 'waiting' ? ['1.0'] : ['1.0', '1.1']});
    if (request.url === 'https://pypi.org/pypi/sample-project/1.1/json') return Response.json({
      info:{name:'sample-project', version:'1.1', yanked:false},
      urls:[{filename:'sample_project-1.1.tar.gz', yanked:false, upload_time_iso_8601:'2024-01-02T03:04:05Z'}]});
    return new Response('', {status:404});
  }});

  await projectAgentSession(server, 'A', async () => {
    const env = {...process.env, AUGNES_WEB_PROJECT_ID:project.project_id};
    async function cli(...args) {
      let stdout = '', stderr = '';
      const run = await runCanonicalChild({suite:'web-planning', label:'release-wait-agent', command:process.execPath,
        args:['apps/augnes_apps/scripts/file-exchange.mjs', ...args], cwd:path.resolve('.'), env, timeoutMs:10000,
        stdout:{write:chunk => {stdout += chunk;}}, stderr:{write:chunk => {stderr += chunk;}}});
      assert.equal(canonicalChildAcceptanceFailure(run, {requireNaturalExit:true}), null, stderr);
      return JSON.parse(stdout);
    }
    const projectClient = await openFileProject(server.origin, project.project_id);
    const plain = {definition:{goal:'Proofread the handbook', success_criteria:['Inspect the proof.'], non_goals:[]}, notes:[]};
    const other = await (await projectClient.request('/api/drafts', plain)).json();
    await projectClient.request('/api/work/'+other.work_id+'/save', {...plain, ticket:other.ticket});
    const rawList = await (await projectClient.request('/api/works')).json();
    assert.deepEqual(await cli('tasks'), {project:project.name, ...rawList});
    assert.deepEqual((await cli('continue-project', project.project_id, setup)).saved, original);
    assert.deepEqual(await cli(setup, 'context'), original);
    const opened=await cli(setup, 'resume');
    assert.deepEqual(opened.saved,original);
    assert.deepEqual(opened.resume.head,{work_id:original.work_id,...headBinding(original)});
    assert.equal(opened.resume.permission.can_record_owner_decision,true);
    assert(!('release_waits' in opened));
    const planning = (await openFileTask(setup)).planning;
    const participantPath = path.join(root, 'release-participant.json');
    await writeFile(participantPath, JSON.stringify({...JSON.parse(await readFile(setup, 'utf8')),
      format:'augnes_web_participation.v1', grant_id:randomUUID(), request:{work_id:original.work_id, ...headBinding(original)}}));
    const participant = (await openFileTask(participantPath)).planning;
    await assert.rejects(() => participant.resume(), /private owner task/);
    await assert.rejects(() => participant.prepareReleaseWait(condition), /private owner task/);
    const prepared = await cli(setup, 'prepare-release-wait', conditionFile, journal);
    assert.deepEqual(prepared.expected, headBinding(original));
    assert.match(prepared.next_action, /remove its note/);
    assert.deepEqual(await planning.current(), original);
    assert.equal((await cli(setup, 'check-release-wait', journal)).outcome, 'unknown');
    const {saved} = await cli(setup, 'commit-release-wait', journal);
    assert.equal(saved.revision, original.revision + 1);
    assert.deepEqual((await cli(setup, 'check-release-wait', journal)).saved, saved);
    assert.deepEqual((await cli(setup, 'commit-release-wait', journal)).saved, saved);
    assert.deepEqual(await cli(setup, 'context'), saved);
    assert.deepEqual(publicReads, [], 'registration, recovery and immutable context do not consult the registry');
    assert.deepEqual(saved.definition, original.definition);
    assert(original.sources.every(source => saved.sources.some(current => current.source_ref === source.source_ref)));
    await assert.rejects(() => planning.prepareReleaseWait({...condition, expected:headBinding(original)}), /refresh_required/);
    const selectedSetup = path.join(root, 'release-selected.json');
    await cli('select', saved.definition.goal, selectedSetup);
    assert.deepEqual(publicReads, [], 'selecting a setup needs no external metadata');
    const waiting = (await cli('tasks')).items.find(item => item.work_id === saved.work_id);
    assert.equal(waiting.release_waits[0].observation.status, 'waiting');
    assert.deepEqual(publicReads, ['https://pypi.org/simple/sample-project/']);
    registry = 'available';
    const continued = await cli('continue-project', project.project_id, continuedSetup);
    assert.deepEqual(continued.saved, saved);
    const [wait] = continued.release_waits;
    assert.deepEqual(wait.basis, {work_id:original.work_id, ...headBinding(original)});
    assert.equal(wait.decision, condition.decision);
    assert.equal(wait.next_check, condition.next_check);
    assert.equal(wait.observation.release.url, 'https://pypi.org/project/sample-project/1.1/');
    assert.equal(wait.observation.release.version, '1.1');
    assert.equal((await cli(continuedSetup, 'resume')).release_waits[0].observation.status, 'available');
    registry = 'unavailable';
    const unavailable = await cli('tasks');
    assert.equal(unavailable.items.find(item => item.work_id === saved.work_id).release_waits[0].observation.status, 'unavailable');
    assert.deepEqual(await planning.current(), saved);

    // Simulate an intervening head change and a revoked owner session at the
    // conditional endpoint, after the work list has returned successfully.
    const realFetch = globalThis.fetch, checkUrl = server.origin+'/api/work/'+saved.work_id+'/release-waits';
    let calls = 0, status = 409;
    globalThis.fetch = (url, options) => {
      if (url !== checkUrl) return realFetch(url, options);
      calls++;
      const body = status === 200 ? {work:{work_id:saved.work_id, ...headBinding(saved)}, release_waits:[]}
        : {error:status === 403 ? 'access_denied' : 'release_check_unavailable'};
      return Promise.resolve(Response.json(body,
        {status, headers:{'x-web-planning-response':'1'}}));
    };
    try {
      const page = await projectClient.tasks();
      const stale = page.items.find(item => item.work_id === saved.work_id);
      assert.deepEqual(stale.release_wait_check, {status:'unavailable', reason:'refresh_required'});
      assert(!('release_waits' in stale));
      assert(!('release_wait_check' in page.items.find(item => item.work_id === other.work_id)));
      status = 503;
      assert.deepEqual((await planning.resume()).release_wait_check, {status:'unavailable', reason:'check_failed'});
      status = 200;
      await assert.rejects(() => planning.resume(), /could not be confirmed/);
      status = 403;
      await assert.rejects(() => planning.resume(), /access_denied/);
      const draft = planningDraft(saved);
      const index = saved.sources.findIndex(source => source.source_ref === wait.note_ref);
      assert(index >= 0);
      draft.notes.splice(index, 1);
      draft.material_edits.splice(index, 1);
      const removed = (await planning.save(await planning.prepare(headBinding(saved), draft))).saved;
      const reopened=await planning.resume();
      assert.deepEqual(reopened.saved,removed);
      assert.deepEqual(reopened.resume.head,{work_id:removed.work_id,...headBinding(removed)});
      assert(!('release_waits' in reopened));
      assert(!('release_wait_check' in reopened));
      assert.deepEqual(await projectClient.continuation(),reopened);
      assert(!('release_wait_count' in (await projectClient.tasks()).items.find(item => item.work_id === removed.work_id)));
      assert.equal(calls, 4, 'ordinary work with no selected release condition never calls the release check');
    } finally { globalThis.fetch = realFetch; }
    assert.equal(JSON.parse(await readFile(journal, 'utf8')).pending.expected.revision, original.revision);
  });
  passed('owner file CLI registers, reconciles and resumes a saved release wait from tasks and project continuation, while preserving ordinary context, access failures and opt-out');
}
