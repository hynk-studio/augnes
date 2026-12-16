import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixtureScope, startLocal } from './web-planning-local-runtime.mjs';
import { projectBindings, projectInput, projectAgentSession, projectOk, projectSession } from './web-planning-project-checks.mjs';
import { rebuildBetaUsage } from './web-planning-beta-reconcile.mjs';
import { participantClient } from './web-planning-participation-checks.mjs';
import { betaQuotaRefusal, enrollBetaAuthor } from '../apps/web_planning/src/beta-enrollment.ts';
import { changeArchive, memberUsage, quantity, workState } from '../apps/web_planning/src/beta-lifecycle.ts';
import { canonical, hash, headBinding, makeRevision, reference } from '../apps/web_planning/src/contract.ts';
import { createProject, listProjects, projectSummaries } from '../apps/web_planning/src/projects.ts';
import { append, eraseWork, erased, listWork, readWork } from '../apps/web_planning/src/store.ts';
import { openFileProjects } from '../apps/augnes_apps/scripts/web-file-client.mjs';
import { prepareReturnDraft } from '../apps/augnes_apps/scripts/planning-notes.mjs';

const root=process.env.AUGNES_CANONICAL_TEMP_ROOT;
if(!root)throw new Error('owned_test_root_required');
const day=86400000, MiB=1048576;
const server=await startLocal({root,bindings:{
  ...projectBindings(),PUBLIC_BETA_MODE:'capped-email-v1',BETA_AUTHOR_LIMIT:'10',BETA_ENROLLMENT:'open',
  PUBLIC_RECIPIENT_ORIGIN:'https://public.example.test',PUBLIC_SUCCESSION_MODE:'verified-email-home-v1',
}});
const {db,env}=server;
const member=email=>({...fixtureScope,env,DB:db,principalHash:hash(email),projectEntry:true,betaAuthor:true,lifecycle:true});
const main=member(env.OWNER_EMAIL), other=member(env.LOCAL_PARTICIPANT_LOGIN);
const inProject=(account,{project})=>{
  const {projectEntry,...scope}=account;
  return {...scope,...project,ownerHash:account.principalHash};
};
const idScope=s=>({workspace_id:s.workspace_id,project_id:s.project_id});
const usage=async (account=main)=>{
  const result=await memberUsage(account);
  assert(result,'meter unavailable');
  return result;
};
const reason=error=>error.code||betaQuotaRefusal(error);
const refused=code=>error=>reason(error)===code;
async function race(promises,denied) {
  const outcomes=await Promise.allSettled(promises);
  assert.equal(outcomes.filter(r=>r.status==='fulfilled').length,1,JSON.stringify(outcomes));
  assert.equal(reason(outcomes.find(r=>r.status==='rejected').reason),denied);
  return outcomes.find(r=>r.status==='fulfilled').value;
}
const body=(name,text)=>({name,media_type:'text/plain',bytes:Buffer.byteLength(text),digest:hash(text),data:Buffer.from(text).toString('base64')});
const route=(work,suffix='')=>'/api/work/'+work.work_id+(suffix?'/'+suffix:'');
function note(access,goal='Retained evidence',chain=[],id=chain.at(-1)?.work_id??randomUUID()) {
  return makeRevision(access,id,headBinding(chain.at(-1)),randomUUID(),{
    definition:{goal,success_criteria:['Reopen the original.'],non_goals:[]},sources:[],
  },new Date().toISOString());
}
async function save(access,goal,chain=[],id) {
  const revision=note(access,goal,chain,id);
  await append(access,chain,revision);
  return revision;
}
async function transition(access,work,archived,expected) {
  const observed=await workState(access,work?.work_id??'');
  const head=work ? (await readWork(access,work.work_id)).at(-1) : null;
  return changeArchive(work?access:{...access,projectEntry:true},access.project_id,work?.work_id??null,{
    ...(work?{...idScope(access),expected:headBinding(head)}:{}),archived,expected_version:expected??(work?observed.lifecycle_version:observed.project_version),
  });
}
async function configure(name,account,overrides={}) {
  const config=await db.prepare("SELECT * FROM web_planning_beta_policy WHERE profile='free'").first();
  assert(Object.keys(overrides).every(k=>Object.hasOwn(config,k)));
  const policy={...config,profile:name,...overrides};
  await db.batch([
    db.prepare('INSERT INTO web_planning_beta_policy ('+Object.keys(policy).join(',')+') VALUES (?,?,?,?,?,?,?,?,?)')
      .bind(...Object.values(policy)),
    db.prepare('INSERT OR REPLACE INTO web_planning_beta_override VALUES (?,?,?)')
      .bind(account.workspace_id,account.principalHash,name),
  ]);
}
async function truncatedPage(access) {
  for(const cut of [()=>[],rows=>rows.slice(0,-1)]) {
    const DB={prepare(sql){
      const statement=db.prepare(sql);
      if(!sql.includes('WITH selected AS MATERIALIZED'))return statement;
      return {bind(...values){return {async all(){
        const {results}=await statement.bind(...values).all();
        return {results:cut(results)};
      }}}};
    }};
    await assert.rejects(listWork({...access,DB},''),refused('history_observation_incomplete'));
  }
}

async function seats() {
  const enroll=person=>enrollBetaAuthor(env,db,person.principalHash);
  const repeated=await Promise.all([enroll(main),enroll(main),enroll(other)]);
  assert(repeated.every(r=>r.status==='enrolled'));
  const applicants=Array.from({length:9},(_,i)=>member('independent'+i+'@example.test'));
  const results=await Promise.all(applicants.map(enroll));
  assert.equal(results.filter(r=>r.status==='enrolled').length,8);
  assert.equal(results.filter(r=>r.status==='full').length,1);
  assert.equal(await db.prepare('SELECT count(*) AS n FROM web_planning_beta_author').first('n'),10);
  const paused={...env,BETA_ENROLLMENT:'paused'};
  assert.equal((await enrollBetaAuthor(paused,db,hash('late@example.test'))).status,'paused');
  assert.equal((await enrollBetaAuthor(paused,db,main.principalHash)).status,'enrolled');
  const first=projectInput('First');
  const [one,replay]=await Promise.all([createProject({...main,env:paused},first),createProject(main,first)]);
  assert.equal(one.project.project_id,replay.project.project_id);
  assert.equal(one.replayed,!replay.replayed);
  assert.equal((await createProject(main,first)).saved.fingerprint,one.saved.fingerprint);
  await assert.rejects(createProject(main,{...first,name:'Changed'}),refused('altered_replay'));
  const two=await createProject(main,projectInput('Second'));
  const distinct=await createProject(other,first);
  assert.notEqual(distinct.project.project_id,one.project.project_id);
  assert.equal((await usage(other)).projects.used,1);
  assert.equal((await listProjects(main)).projects.length,2);
  assert.deepEqual((await listProjects(main,'','','sEconD')).projects.map(p=>p.project_id),[two.project.project_id]);
  assert.equal((await usage()).works.used,0);
  assert.equal((await usage()).creations.projects.used,2);
  assert.equal((await usage()).storage.used,Buffer.byteLength(canonical(one.saved))+Buffer.byteLength(canonical(two.saved)));
  await assert.rejects(changeArchive(other,one.project.project_id,null,{archived:true,expected_version:one.project.lifecycle_version}),refused('scope_denied'));
  const admitted=applicants.filter((_,i)=>results[i].status==='enrolled');
  console.log('A: ten seats, concurrent last seat, paused admission, same-key concurrent replay, owner-only search and independent membership passed');
  return {one,two,distinct,admitted,first};
}

async function longHistory({one,two,distinct,first}) {
  const a=inProject(main,one), b=inProject(main,two);
  const owner=await projectSession(server,'A',one.project), stranger=await projectSession(server,'B',distinct.project);
  const records=[];
  for(let i=0;i<63;i++)records.push(await save(i%3?a:b,'Archived research '+i));
  assert.equal((await usage()).works.used,63);
  const last=await race([save(a),save(b)],'beta_work_limit');
  assert.equal((await usage()).works.used,64);
  await assert.rejects(save(a),refused('beta_work_limit'));
  const candidates=records.filter(r=>r.project_id===a.project_id).sort((x,y)=>x.work_id.localeCompare(y.work_id));
  const far=candidates.at(-1);
  const edit=await save(a,'Searchable 판단 17',[far]);
  const summaries=await projectSummaries(main,'');
  const row=summaries.items.find(p=>p.project_id===a.project_id);
  assert.deepEqual(row.latest_activity.ref,reference(edit));
  assert.deepEqual(row.ref,reference(one.saved));
  assert.equal((await projectOk(owner,'/api/project/continuation')).saved.work_id,one.saved.work_id);
  const denied=await stranger.request(route(edit,'history'),undefined,{'x-web-planning-project':a.project_id});
  assert.equal(denied.status,403);
  assert(!denied.raw.includes(edit.definition.goal));
  assert.equal((await usage()).works.used,64);
  const third=await createProject(main,projectInput('Third'));
  const fourth=await createProject(main,projectInput('Fourth'));
  assert.equal((await usage()).projects.remaining,1);
  const fifth=await race([createProject(main,projectInput('Fifth')),createProject(main,projectInput('Racer'))],'beta_project_limit');
  await assert.rejects(createProject(main,projectInput('Sixth')),refused('beta_project_limit'));
  assert.equal((await usage()).projects.used,5);
  assert.equal((await usage()).works.used,64);
  assert.equal(await db.prepare("SELECT count(*) AS n FROM web_planning_workspace WHERE owner_login_hash=? AND creation_key LIKE 'beta:%'").bind(main.principalHash).first('n'),5);

  const ticket=await projectOk(owner,'/api/drafts',{});
  const input={ticket:ticket.ticket,definition:edit.definition,notes:[]};
  assert.equal((await owner.request(route(ticket,'save'),input)).data.error,'beta_work_limit');
  const page=await projectOk(owner,'/api/works?current='+far.work_id);
  assert.equal(page.items.length,10);
  await truncatedPage(a);
  assert.equal(page.current.work_id,far.work_id);
  assert.equal(page.current.archived,false);
  const stale=await owner.request(route(edit,'archive'),{archived:true,expected_version:page.current.lifecycle_version,
    expected:headBinding(far)});
  assert.equal(stale.data.error,'refresh_required');
  assert.equal((await workState(a,edit.work_id)).archived,false);
  assert.equal(page.usage.works.used,64);
  assert.deepEqual((await projectOk(owner,'/api/works?current='+distinct.saved.work_id)).current,null);
  await projectAgentSession(server,'A',async()=>{
    const account=await openFileProjects(), selected=await account.open(a.project_id);
    assert.deepEqual((await account.list()).usage,page.usage);
    assert.deepEqual((await account.overview('owned')).sections.owned.usage,page.usage);
    const all=[];
    let next;
    do {
      const tasks=await selected.tasks(next);
      assert.deepEqual(tasks.usage,page.usage);
      all.push(...tasks.items.map(w=>w.work_id));
      next=tasks.next;
    } while(next);
    assert.equal(all.length,1+candidates.length+Number(last.project_id===a.project_id));
    assert.equal(new Set(all).size,all.length);
    const matches=[];
    do {
      const result=await selected.search(edit.definition.goal,next);
      matches.push(...result.items);
      next=result.next;
    } while(next);
    assert.equal(matches.length,1);
    const match=await selected.inspectMatch(matches[0].selection);
    assert.equal(match.observed.fingerprint,edit.fingerprint);
    assert.equal((await selected.continuation()).saved.work_id,one.saved.work_id);
    await assert.rejects(selected.request(route(ticket,'save'),input),/beta_work_limit/);
  });
  const pin='/api/project/continuation';
  const choice=(work,expected_version)=>({work_id:work.work_id,expected:headBinding(work),expected_version});
  const choose=choice(edit,page.project_version);
  const selected=await projectOk(owner,pin,choose);
  assert.equal(selected.continuation_work_id,edit.work_id);
  assert.equal(selected.project_version,page.project_version+1);
  assert.deepEqual(await projectOk(owner,pin,choose),selected,'lost designation response');
  assert.equal((await projectOk(owner,pin)).saved.fingerprint,edit.fingerprint);
  assert.equal((await owner.request(pin,choice(one.saved,page.project_version))).data.error,'refresh_required');
  assert.equal((await owner.request(pin,choice(two.saved,selected.project_version))).data.error,'refresh_required');
  assert.equal((await createProject(main,first)).saved.work_id,one.saved.work_id);
  assert.deepEqual(await usage(),page.usage);
  await projectOk(owner,pin,choice(one.saved,selected.project_version));
  assert.deepEqual(await usage(),page.usage);
  console.log('Continuing plan selection is bound to an existing head, independent of the original creation and exact on replay');
  console.log('B: shared 64/65, existing append, five projects at capacity, sixth refused, distinct latest beyond 16, explicit continuation, paged CLI list + inspected match and denied agent save passed');

  const source=candidates[0], prior=(await workState(a,source.work_id)).lifecycle_version;
  const before=await usage();
  const archived=await transition(a,source,true);
  assert.equal(archived.archived,true);
  const frozen=await workState(a,source.work_id);
  assert.equal((await owner.request(pin,choice(source,frozen.project_version))).data.error,'beta_work_archived');
  assert.deepEqual(await transition(a,source,true,prior),archived);
  const after=await usage();
  assert.equal(after.works.used,63);
  assert.equal(after.storage.used,before.storage.used);
  assert.equal((await projectOk(owner,route(source))).resume.permission.can_record_owner_decision,false);
  const history=await projectOk(owner,route(source,'history'));
  assert.deepEqual(history.revisions,[source]);
  assert.equal(history.archived,true);
  assert.equal(history.project_archived,false);
  const exported=await projectOk(owner,route(source,'export'));
  assert(JSON.stringify(exported).includes(source.fingerprint));
  await assert.rejects(save(a,'Rejected edit',[source]),refused('beta_work_archived'));
  const written=await projectOk(owner,route(ticket,'save'),input);
  assert.equal(written.outcome,'saved');
  assert.equal((await projectOk(owner,route(ticket,'resolve'),input)).saved.fingerprint,written.saved.fingerprint);
  assert.deepEqual(await transition(a,source,false),{error:'beta_restore_limit',projects:0,works:1});
  assert.deepEqual(await projectOk(owner,route(source,'export')),exported);
  const was=await usage(), activeCount=candidates.length+Number(last.project_id===a.project_id);
  const project=await transition(a,null,true);
  assert.equal(project.archived,true);
  assert.equal((await usage()).works.used,64-activeCount);
  assert.equal((await usage()).storage.used,was.storage.used);
  assert.equal((await projectOk(owner,'/api/works?state=active')).items.length,0);
  assert.equal((await projectOk(owner,route(source,'history'))).project_archived,true);
  await projectAgentSession(server,'A',async()=>{
    const account=await openFileProjects(), selected=await account.open(a.project_id);
    const plan=await selected.continuation();
    assert.equal(plan.project_archived,true);
    assert.equal(plan.resume.permission.can_record_owner_decision,false);
  });
  assert.equal((await listProjects(main,'','archived')).projects[0].project_id,a.project_id);
  assert.equal((await projectOk(owner,'/api/project/continuation')).resume.permission.can_record_owner_decision,false);
  await assert.rejects(save(a),refused('beta_project_archived'));
  await assert.rejects(transition(a,source,false),refused('beta_project_archived'));
  assert.equal((await projectOk(owner,route(ticket,'resolve'),input)).saved.fingerprint,written.saved.fingerprint);
  const sixth=await createProject(main,projectInput('After archive')), c=inProject(main,sixth);
  const extra=await save(b);
  assert.deepEqual(await transition(a,null,false),{error:'beta_restore_limit',projects:1,works:1});
  assert.equal((await transition(c,null,true)).archived,true);
  assert.deepEqual(await transition(a,null,false),{error:'beta_restore_limit',projects:0,works:1});
  await eraseWork(b,extra.work_id,headBinding(extra));
  assert(await erased(b,extra.work_id));
  assert.equal((await transition(a,null,false)).archived,false);
  assert.equal((await workState(a,source.work_id)).archived,true);
  assert.equal((await usage()).works.used,64);
  assert.deepEqual(await projectOk(owner,route(source,'export')),exported);
  await assert.rejects(transition(a,source,false,archived.lifecycle_version),refused('refresh_required'));
  await eraseWork(a,ticket.work_id,headBinding(written.saved));
  assert.equal((await owner.request(route(ticket,'save'),input)).data.error,'work_erased');
  assert.equal((await transition(a,source,false)).archived,false);
  assert.equal((await usage()).works.used,64);
  const initial=await transition(a,one.saved,true);
  assert.equal(initial.archived,true);
  assert.equal((await usage()).works.used,64);
  await transition(a,one.saved,false);
  assert.equal((await usage()).works.used,64);
  const limits=await usage();
  await configure('lowered',main,{projects:2,works:1});
  assert.equal((await usage()).works.remaining,0);
  await save(b,'Preserve existing work',[two.saved]);
  await assert.rejects(save(b),refused('beta_work_limit'));
  assert.equal((await usage()).projects.used,limits.projects.used);
  assert.equal((await listProjects(main)).projects.length,6);
  assert.equal((await transition(inProject(main,fifth),null,true)).archived,true);
  assert.equal((await usage()).projects.used,4);
  assert.equal((await transition(inProject(main,fourth),null,true)).archived,true);
  assert.equal((await transition(inProject(main,third),null,true)).archived,true);
  assert.equal((await usage()).projects.used,2);
  console.log('C: lost responses, archived history and export, mixed children, exact restore deficits, stale CAS, tombstone, no second charge, existing edits after policy cut passed');
}

async function storage({distinct,admitted}) {
  for(const [used,severity] of [[79,'normal'],[80,'notice'],[94,'notice'],[95,'near'],[100,'full'],[120,'full']])
    assert.equal(quantity(used,100).severity,severity);
  assert.equal(quantity(4,5).remaining,1);
  const access=inProject(other,distinct), owner=await projectSession(server,'B',distinct.project);
  const bytes=async()=> (await usage(other)).storage.used;
  assert.equal((await usage(other)).storage.limit,24*MiB);
  const same='공동 연구 근거 🟦',next='Updated version 一';
  const upload=(name,text)=>({name,role:'source',data:Buffer.from(text).toString('base64')});
  const draft=await projectOk(owner,'/api/drafts',{});
  const original={ticket:draft.ticket,definition:distinct.saved.definition,notes:[],
    files:[upload('first.txt',same),upload('duplicate.txt',same)]};
  const before=await bytes();
  const first=(await projectOk(owner,route(draft,'save'),original)).saved;
  assert.equal(await bytes()-before,Buffer.byteLength(canonical(first))+Buffer.byteLength(same));
  const update={definition:first.definition,notes:[],files:[first.files[0],upload('duplicate.txt',next)]};
  const {ticket}=await projectOk(owner,route(first,'ticket'),{expected:headBinding(first),...update});
  const previous=await bytes();
  const second=(await projectOk(owner,route(first,'save'),{...update,ticket})).saved;
  assert.equal(await bytes()-previous,Buffer.byteLength(canonical(second))+Buffer.byteLength(next));
  const large=body('report.txt','b'.repeat(262145));
  const event={kind:'request',basis:null,expected:headBinding(second),request_key:randomUUID(),
    message:'Verify the original.',next_action:'Reply with a comparison.',files:[large]};
  const base=await bytes();
  await configure('short',other,{storage_bytes:base+10000,reserve_bytes:0});
  assert.equal((await owner.request(route(second,'exchanges/save'),event)).data.error,'beta_storage_limit');
  assert.equal(await bytes(),base);
  assert.deepEqual((await projectOk(owner,route(first,'history'))).revisions,[first,second]);
  assert.equal(await db.prepare('SELECT count(*) AS n FROM web_planning_file_part WHERE project_id=?').bind(access.project_id).first('n'),0);
  await configure('extended',other,{projects:10,works:128,storage_bytes:256*MiB});
  const saved=await projectOk(owner,route(second,'exchanges/save'),event);
  const third=(await projectOk(owner,route(second))).saved;
  assert.equal(saved.item.ref.fingerprint,third.fingerprint);
  assert.equal(await bytes()-base,large.data.length+Buffer.byteLength(canonical(third)));
  const packed=await db.prepare('SELECT count(*) AS n,sum(length(data)) AS bytes FROM web_planning_file_part WHERE project_id=?')
    .bind(access.project_id).first();
  assert.deepEqual(packed,{n:2,bytes:large.data.length});
  assert.equal((await projectOk(owner,route(second,'exchanges/resolve'),event)).item.ref.fingerprint,third.fingerprint);
  const stable=await bytes();
  await transition(access,third,true);
  assert.equal(await bytes(),stable);
  const portable=await projectOk(owner,route(third,'export'));
  assert(portable.files.some(f=>f.data===large.data));
  await db.prepare("UPDATE web_planning_beta_work SET file_bytes=file_bytes+7 WHERE project_id=? AND work_id=?")
    .bind(access.project_id,third.work_id).run();
  assert.equal(await memberUsage(other),null);
  await assert.rejects(save(access),refused('beta_quota_unavailable'));
  assert.deepEqual(await projectOk(owner,route(third,'export')),portable);
  const unmetered=await projectOk(owner,'/api/works?state=archived');
  assert.equal(unmetered.usage,null);
  await truncatedPage(access);
  assert.equal(unmetered.items[0].work_id,third.work_id);
  const part=await db.prepare('SELECT * FROM web_planning_file_part WHERE work_id=? AND ordinal=1').bind(third.work_id).first();
  assert(part);
  await db.prepare('DELETE FROM web_planning_file_part WHERE work_id=? AND ordinal=1').bind(third.work_id).run();
  await assert.rejects(rebuildBetaUsage(db),error=>error.code==='file_content_integrity');
  assert.equal(await memberUsage(other),null);
  await db.prepare('INSERT INTO web_planning_file_part ('+Object.keys(part).join(',')+') VALUES (?,?,?,?,?,?)')
    .bind(...Object.values(part)).run();
  const repaired=await rebuildBetaUsage(db);
  assert.equal(repaired.before.work_totals,1);
  assert.equal(repaired.before.project_totals,1);
  assert.equal(repaired.after.work_totals,0);
  assert.equal(await bytes(),stable);
  await projectOk(owner,route(third,'erase'),{expected:headBinding(third),confirm:'erase-whole-work'});
  assert.equal(await bytes(),before);
  assert.equal((await owner.request(route(first,'save'),original)).data.error,'work_erased');

  const account=admitted[0], source=await createProject(account,projectInput('Race storage'));
  const target=inProject(account,source), pending=[note(target),note(target)];
  const cost=Buffer.byteLength(canonical(pending[0]));
  const boundary=(await usage(account)).storage.used+cost;
  await configure('boundary',account,{storage_bytes:boundary,reserve_bytes:0});
  await race(pending.map(async entry=>{await append(target,[],entry);return entry;}),'beta_storage_limit');
  assert.deepEqual((await usage(account)).storage,{used:boundary,limit:boundary,remaining:0,severity:'full',reserve:0});
  assert.equal((await usage(account)).works.used,1);
  await assert.rejects(createProject(account,projectInput('No partial project')),refused('beta_storage_limit'));
  assert.equal((await listProjects(account)).projects.length,1);
  await db.prepare("UPDATE web_planning_beta_policy SET storage_bytes=1 WHERE profile='boundary'").run();
  assert.equal((await usage(account)).storage.remaining,0);
  assert.deepEqual(await readWork(target,source.saved.work_id),[source.saved]);
  assert.equal((await transition(target,null,true)).archived,true);
  assert.equal((await transition(target,null,false)).archived,false);
  await assert.rejects(db.prepare("UPDATE web_planning_beta_policy SET works=1.5 WHERE profile='boundary'").run(),/policy_bounds/);
  await db.prepare('DELETE FROM web_planning_beta_default').run();
  assert.equal(await memberUsage(account),null);
  await assert.rejects(save(target),refused('beta_quota_unavailable'));
  assert.deepEqual(await readWork(target,source.saved.work_id),[source.saved]);
  await db.prepare("INSERT INTO web_planning_beta_default VALUES (1,'free')").run();
  assert.equal((await usage(account)).storage.limit,1);
  console.log('D: UTF-8, deduplicated and changed files, multipart rollback, byte-for-byte export, meter repair, erasure, 80/95/100%, contention and default loss passed',JSON.stringify({before,base,stable,packed,boundary,repaired}));
}

// Freeze the SQL clock only in this isolated runtime. No client or production
// binding can provide the issuance timestamp. Use a real current recipient for
// the final round trip after restoring SQLite's normal clock.
async function windows({one,admitted}) {
  const access=inProject(main,one),owner=await projectSession(server,'A',one.project);
  const work=one.saved, now=Date.now(), clock='web_planning_beta_clock';
  const real=await db.prepare("SELECT sql FROM sqlite_master WHERE name=?").bind(clock).first('sql');
  async function at(ms) {
    await db.batch([db.prepare('DROP VIEW '+clock),db.prepare(ms===null?real:'CREATE VIEW '+clock+' AS SELECT '+ms+' AS ms')]);
  }
  const original=body('notice.txt','Opening at 11 AM.\n');
  const event=await projectOk(owner,route(work,'exchanges/save'),{
    kind:'request',basis:null,expected:headBinding(work),request_key:randomUUID(),
    message:'Verify the opening time.',next_action:'Return a corrected notice.',files:[original]});
  const make=()=>({grant_id:randomUUID(),request:event.item.ref,expected:event.head,
    recipient:env.LOCAL_PARTICIPANT_LOGIN,brief:'Check the time.',next_action:'Reply with a file.',indices:[0],expires:now+day});
  const issue=input=>projectOk(owner,route(work,'participation/create'),input);
  const revoke=id=>projectOk(owner,route(work,'participation/revoke'),{grant_id:id});
  const tryIssue=()=>owner.request(route(work,'participation/create'),make());
  const grantIDs=[];
  try {
    await at(now);
    const initial=make(), start=await usage();
    const [first,same]=await Promise.all([issue(initial),issue(initial)]);
    assert.equal(first.id,same.id);
    assert.equal((await usage()).issued.used,1);
    assert.equal((await usage()).storage.used-start.storage.used,Buffer.byteLength(canonical(first.disclosure)));
    grantIDs.push(first.id);
    for(let i=1;i<15;i++)grantIDs.push((await issue(make())).id);
    const raced=await Promise.all([tryIssue(),tryIssue()]);
    assert.equal(raced.filter(r=>r.status===200).length,1);
    grantIDs.push(raced.find(r=>r.status===200).data.id);
    assert.equal(raced.find(r=>r.status===409).data.error,'beta_grant_limit');
    assert.equal((await usage()).grants.used,16);
    assert.equal((await usage()).issued.used,16);
    assert.equal((await issue(initial)).id,first.id);
    assert.equal((await usage()).issued.used,16);
    assert.deepEqual((await transition(access,work,true)).blockers,['grant']);
    assert.deepEqual((await transition(access,null,true)).blockers,['grant']);
    await revoke(first.id);
    assert.equal((await usage()).grants.used,15);
    assert.equal((await usage()).issued.used,16);
    grantIDs.push((await issue(make())).id);
    await at(now+day-1);
    assert.equal((await usage()).grants.used,16);
    await at(now+day);
    assert.equal((await usage()).grants.used,0);
    assert.equal((await usage()).issued.used,17);
    for(let i=17;i<64;i++) {
      const issued=await issue({...make(),expires:now+40*day});
      await revoke(issued.id);
    }
    const quota=await usage();
    assert.equal(quota.issued.used,64);
    assert.equal(quota.grants.used,0);
    assert.equal((await tryIssue()).data.error,'beta_issuance_limit');
    await at(now+30*day-1);
    assert.equal((await tryIssue()).data.error,'beta_issuance_limit');
    await at(now+30*day);
    assert.equal((await usage()).issued.used,47);
    const resumed=await issue({...make(),expires:now+40*day});
    assert.equal((await usage()).issued.used,48);
    await revoke(resumed.id);
    assert.equal((await usage()).storage.used>quota.storage.used,true);
    await at(now+31*day);
    assert.equal((await usage()).issued.used,1);
    const churn=admitted[1];
    await configure('daily',churn,{daily_projects:1,daily_works:1});
    const project=await createProject(churn,projectInput('Daily'));
    const local=inProject(churn,project), saved=await save(local);
    await eraseWork(local,saved.work_id,headBinding(saved));
    assert.equal((await usage(churn)).works.used,0);
    await assert.rejects(save(local),refused('beta_creation_limit'));
    await transition(local,null,true);
    await assert.rejects(createProject(churn,projectInput('Overflow')),refused('beta_creation_limit'));
    await at(now+32*day-1);
    assert.equal((await usage(churn)).creations.works.remaining,0);
    await at(now+32*day);
    assert.equal((await usage(churn)).creations.works.remaining,1);
    assert.equal((await usage(churn)).creations.projects.remaining,1);
    await createProject(churn,projectInput('New day'));
    await transition(local,null,false);
    const held=await save(local);
    await transition(local,null,true);
    assert.equal((await transition(local,held,true)).archived,true);
    assert.equal((await transition(local,null,false)).archived,false);
    assert.equal((await workState(local,held.work_id)).archived,true);
  } finally {await at(null);}
  for(const id of grantIDs.slice(1))await revoke(id);
  assert.equal((await usage()).grants.used,0);
  assert.equal((await usage()).issued.used,65);
  // Use an approved synthetic override to continue after advancing the SQL
  // clock. Preserve the history, including all 65 grants, in this database.
  await configure('operators',main,{projects:20,works:256,storage_bytes:512*MiB,issued_grants:128});
  const mock=await usage();
  assert.deepEqual([mock.projects.limit,mock.works.limit,mock.storage.limit],[20,256,512*MiB]);
  const invite=await issue(make());
  const guest=await participantClient(server,invite.id);
  const visible=await projectOk(guest,'');
  assert.equal(hash(await projectOk(guest,visible.items[0].files[0].download)),original.digest);
  const destination=await save(access,'Prepare a notice for the reading room');
  const proof=await projectOk(owner,'/api/drafts',{});
  const evidence=(await projectOk(owner,route(proof,'save'),{ticket:proof.ticket,definition:work.definition,notes:[],
    files:[{name:'hours.txt',role:'source',data:Buffer.from('Gate log opens at 10:30 AM.').toString('base64')}]})).saved;
  const before=await usage(), guestBefore=await usage(other);
  await configure('closing',main,{storage_bytes:before.storage.used+MiB,reserve_bytes:MiB,issued_grants:128});
  assert.equal((await usage()).storage.remaining,0);
  await assert.rejects(save(access,'Ordinary edit',await readWork(access,work.work_id)),refused('beta_storage_limit'));
  const answer=body('corrected.txt','Opening at 10 AM.\n');
  const reply={...idScope(access),kind:'return',basis:event.item.ref,expected:event.head,request_key:randomUUID(),
    message:'The original used the wrong time.',next_action:'Check the new notice.',files:[answer]};
  const returned=await projectOk(guest,'/save',reply);
  assert.equal((await projectOk(guest,'/resolve',reply)).item.ref.fingerprint,returned.item.ref.fingerprint);
  assert.equal((await projectOk(guest,'')).items.at(-1).ref.fingerprint,returned.item.ref.fingerprint);
  const present=await projectOk(owner,route(work));
  assert.equal((await usage()).storage.used-before.storage.used,Buffer.byteLength(canonical(present.saved))+answer.bytes);
  assert.deepEqual(await usage(other),guestBefore,'the delegated return belongs to the owner');
  assert((await transition(access,work,true)).blockers.includes('decision'));
  const selection=await projectOk(owner,route(work,'inspect-return'),{returned:returned.item.ref,index:0,after:null});
  const decision=await prepareReturnDraft((url,data)=>projectOk(owner,url,data),selection.selection,{
    decision:'declined',rationale:'The timing requires more evidence.',next_action:'Check the gate log.',
    participant_feedback:{explanation:'Waiting on the gate log.',next_action:'Keep your source.'},
  },{saved:present.saved});
  const recorded=await projectOk(owner,route(work,'save'),decision.body);
  assert.equal(recorded.saved.return_use.decision,'declined');
  assert.equal((await projectOk(guest,'/feedback')).feedback[0].disposition,'declined');
  // Use an existing destination and prior evidence. Both the original
  // judgment and its reassessment may add their own exact output body.
  const req=(path,data)=>projectOk(owner,path,data);
  const updated=await req(route(work,'inspect-return'),{returned:returned.item.ref,index:0,after:null});
  const adapted=await prepareReturnDraft(req,updated.selection,{decision:'adapted',name:'notice.md',
    text:'Opening at 10, pending confirmation.\n',rationale:'Draft a notice for the reading room only.',
    next_action:'Compare with the gate log.'},{saved:destination});
  const chosen=(await req(route(destination,'save'),adapted.body)).saved;
  const inspect=await req(route(chosen,'inspect-use'),{use:reference(chosen),
    evidence:{ref:reference(evidence),kind:'file',index:0}});
  const preview=await req(route(chosen,'reassessment-preview'),{intent:{selection:inspect.selection,
    decision:'updated',rationale:'Correct the draft using the recorded opening time.',limits:'No publication.',
    reported_check:'Read the gate log.',context:'Reading room only.',next_action:'Review the notice.',
    name:'notice.md',text:'Opening at 10:30 AM.\n'}});
  const closingBefore=await usage();
  const revise=()=>req(route(chosen,'reassessment-save'),{ticket:preview.ticket,intent:preview.intent});
  const final=(await revise()).saved;
  const size=Buffer.byteLength(preview.intent.text);
  assert.equal(final.return_reassessment.output.digest,hash(preview.intent.text));
  assert.equal((await revise()).saved.fingerprint,final.fingerprint);
  assert.equal((await usage()).storage.used-closingBefore.storage.used,Buffer.byteLength(canonical(final))+size);
  await assert.rejects(save(access,'Unrelated edit',await readWork(access,work.work_id)),refused('beta_storage_limit'));
  const consumption=await usage();
  assert(consumption.storage.used>before.storage.used && consumption.storage.used<consumption.storage.limit);
  assert.deepEqual((await transition(access,work,true)).blockers,['grant']);
  await revoke(invite.id);
  assert.equal((await transition(access,work,true)).archived,true);
  assert.equal((await guest.request()).status,403);
  assert.equal((await projectOk(owner,route(work))).saved.return_use.rationale,recorded.saved.return_use.rationale);
  assert.equal((await transition(access,work,false)).archived,false);
  assert.equal((await guest.request()).status,403);
  assert.equal((await usage()).storage.used,consumption.storage.used);
  console.log('E: live 16/17, issued 64/65, exact expiration + 24-hour and 30-day boundaries, retained issuances, attributed return, owner feedback and reassessed output inside reserve, durable revocation passed',JSON.stringify({closingBytes:consumption.storage.used-before.storage.used}));
}

async function retiredMember({admitted}) {
  const old=admitted[2], created=await createProject(old,projectInput('Historical'));
  const access=inProject(old,created);
  await db.prepare('DELETE FROM web_planning_beta_author WHERE workspace_id=? AND principal_hash=?')
    .bind(old.workspace_id,old.principalHash).run();
  assert.equal((await enrollBetaAuthor(env,db,old.principalHash)).status,'paused');
  assert.equal((await listProjects(old)).projects.length,0);
  assert.equal(await db.prepare('SELECT count(*) AS n FROM web_planning_beta_author').first('n'),9);
  assert.deepEqual(await readWork(access,created.saved.work_id),[created.saved]);
  await assert.rejects(save(access),refused('beta_quota_unavailable'));
  assert.equal((await enrollBetaAuthor(env,db,hash('new-seat@example.test'))).status,'enrolled');
  console.log('Removed membership retains its history without implicit reattachment on sign-up');
}

try {
  const state=await seats();
  await longHistory(state);
  await storage(state);
  await windows(state);
  await retiredMember(state);
  assert.equal(server.externalRequests(),0);
} finally {
  await server.close();
}
