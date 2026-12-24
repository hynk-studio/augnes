import { compareNoteContext, planningDraft, prepareReturnDraft } from './planning-notes.mjs';
import { decodeExchangeText, editableExchangeName } from './exchange-text.mjs';
import { createHash } from 'node:crypto';
import exchangeRecovery from './exchange-recovery.cjs';
import { execFile } from 'node:child_process';
import { promisify, isDeepStrictEqual } from 'node:util';
import { readFile } from 'node:fs/promises';

export const digest = bytes => 'sha256:' + createHash('sha256').update(bytes).digest('hex');
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
export const validWebId = value => typeof value === 'string' && uuid.test(value);
const fingerprint = /^sha256:[a-f0-9]{64}$/;
const { exchangeScopeMatches, exchangeItemMatches, exchangeRetryAllowed } = exchangeRecovery;
const accessToken = promisify(execFile);
const fail = message => { throw new Error(message); };

function receiptScope(setup, requestKey) {
  return { workspace_id: setup.workspace_id, project_id: setup.project_id, work_id: setup.work_id,
    grant_id: setup.grant_id ?? null, request_key: requestKey };
}

// A portable read reference. The local journal retains the private text and bytes for an authorized retry.
export function exchangeReceipt(setup, body) {
  return { format: 'augnes_web_exchange_check.v1', origin: setup.origin, ...receiptScope(setup, body.request_key),
    kind: body.kind, expected: body.expected, basis: body.basis,
    text_digest: digest(Buffer.from(JSON.stringify([body.message.trim(), body.next_action.trim()]))),
    files: body.files.map(({ name, bytes, digest, media_type }) => ({ name, bytes, digest, media_type })) };
}

function matchesReceipt(check, item) {
  if (item?.ref?.work_id !== check.work_id || !Number.isSafeInteger(check.expected?.revision) ||
      item.ref.revision !== check.expected.revision + 1 || !fingerprint.test(item.ref.fingerprint) ||
      typeof item.message !== 'string' || typeof item.next_action !== 'string' || !Array.isArray(item.files) ||
      !item.files.every(file => file && typeof file === 'object') ||
      (item.contributor && (!uuid.test(item.contributor.grant_id) || !fingerprint.test(item.contributor.principal_ref) || item.contributor.project))) return false;
  return isDeepStrictEqual(check, exchangeReceipt({ ...check, grant_id: item.contributor?.grant_id ?? null }, item));
}

function resumeFields({saved,resume,archived,project_archived,lifecycle_version}) {
  if (resume === undefined) return {};
  if (!isDeepStrictEqual(resume?.head,{work_id:saved.work_id,revision:saved.revision,fingerprint:saved.fingerprint}))
    fail('The resume information does not match the selected revision.');
  if(project_archived===undefined)return {resume};
  if(typeof project_archived!=='boolean'||typeof archived!=='boolean'||!Number.isSafeInteger(lifecycle_version))
    fail('The archive state could not be confirmed. Reopen the work before editing.');
  return {resume,archived,project_archived,lifecycle_version};
}

function confirmedReleaseWait(wait, work) {
  const basis = wait?.basis, observation = wait?.observation;
  if (!fingerprint.test(wait?.note_ref) || basis?.work_id !== work.work_id || !fingerprint.test(basis.fingerprint) ||
      !Number.isSafeInteger(basis.revision) || basis.revision < 1 || basis.revision >= work.revision ||
      !['package_name','after_version','decision','next_check'].every(key => typeof wait[key] === 'string' && wait[key]) ||
      !['available','waiting','unavailable'].includes(observation?.status)) return false;
  const source = 'https://pypi.org/project/'+wait.package_name+'/';
  if (observation.source_url !== source || !Number.isFinite(Date.parse(observation.checked_at))) return false;
  const release = observation.release;
  return observation.status === 'available'
    ? !!release?.version && typeof release.url === 'string' && release.url.startsWith(source) && Number.isFinite(Date.parse(release.published_at))
    : release === null;
}

async function releaseWaitFields(request, work, count) {
  if (count === undefined || count === 0) return {};
  if (!Number.isSafeInteger(count) || count < 1 || !uuid.test(work?.work_id) ||
      !Number.isSafeInteger(work.revision) || work.revision < 1 || !fingerprint.test(work.fingerprint))
    fail('Invalid release wait selection.');
  const expected = {revision:work.revision, fingerprint:work.fingerprint};
  let view;
  try {
    view = await (await request('/api/work/'+work.work_id+'/release-waits', {expected})).json();
  } catch (error) {
    const advanced = error.status === 409 || error.status === 404;
    if (!advanced && !(error.status >= 500) && error.name !== 'TimeoutError' && error.name !== 'TypeError') throw error;
    return {release_wait_count:count, release_wait_check:{status:'unavailable', reason:advanced?'refresh_required':'check_failed'}};
  }
  if (!isDeepStrictEqual(view?.work, {work_id:work.work_id, ...expected}) ||
      !Array.isArray(view.release_waits) || view.release_waits.length !== count ||
      !view.release_waits.every(wait => confirmedReleaseWait(wait, work)))
    fail('Release waits could not be confirmed for the selected revision.');
  return {release_wait_count:count, release_waits:view.release_waits};
}

export async function openFileProject(origin = process.env.AUGNES_WEB_ORIGIN,projectId=process.env.AUGNES_WEB_PROJECT_ID) {
  if(projectId&&!uuid.test(projectId))fail('Choose a listed project ID.');
  return openFileConnection(origin,projectId?'/?project='+projectId:'/',undefined,projectId);
}
export async function openFileProjects(origin=process.env.AUGNES_WEB_ORIGIN){
  const {request}=await openFileConnection(origin,'/projects',{},undefined,true);
  return {list:async cursor=>(await request('/api/projects'+(cursor?'?cursor='+encodeURIComponent(cursor):''))).json(),
    async overview(section, cursor) {
      const query = new URLSearchParams();
      if (section !== undefined) query.set('section', section);
      if (cursor !== undefined) query.set('cursor', cursor);
      return (await request('/api/account/overview' + (query.size ? '?' + query : ''))).json();
    },
    shared:async cursor=>(await request('/api/shared-work'+(cursor?'?cursor='+encodeURIComponent(cursor):''))).json(),
    async sharedSetup(grantId){
      if(!uuid.test(grantId))fail('Choose a listed delegation ID.');
      return (await request('/api/continuation/'+grantId+'/setup')).json();
    },
    create:async input=>(await request('/api/projects',input)).json(),
    open:projectId=>openFileProject(origin,projectId)};
}
async function openFileConnection(origin,entryPath='/',selectedScope,projectId,account=false) {
  const url = new URL(origin);
  const local = url.protocol === 'http:' && url.hostname === '127.0.0.1';
  if (url.origin !== origin || origin !== process.env.AUGNES_WEB_ORIGIN || (!local && url.protocol !== 'https:'))
    fail('Select the approved project origin and its downloaded task setup.');
  let cookie;
  if (local) cookie = process.env.AUGNES_WEB_FIXTURE_COOKIE;
  else {
    // Use the operator's existing Access session. Do not print tokens, follow redirects or start login.
    const { stdout } = await accessToken('cloudflared', ['access', 'token', '--app', origin], { timeout: 10000 })
      .catch(() => fail('An existing Cloudflare Access login is required for this project.'));
    const token = stdout.trim();
    if (!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)) fail('Private Access session unavailable.');
    cookie = 'CF_Authorization=' + token;
  }
  if (!cookie || /[\r\n]/.test(cookie)) fail('Private project session unavailable.');
  let csrf, project=selectedScope;
  async function request(path, body) {
    if (body !== undefined && !csrf) {
      const entry = await request(entryPath);
      const html = await entry.text();
      csrf = html.match(/<meta name="csrf-token" content="([^"]+)"/)?.[1];
      const part = entry.headers.getSetCookie()[0]?.split(';')[0];
      if (!csrf || !part) fail('Private write session unavailable.');
      cookie += '; ' + part;
    }
    const response = await fetch(origin + path, { redirect: 'manual', signal: AbortSignal.timeout(60000),
      method: body === undefined ? 'GET' : 'POST',
      headers: { cookie, ...(projectId?{'x-web-planning-project':projectId}:{}),...(body === undefined ? {} : { origin, 'content-type': 'application/json', 'x-csrf-token': csrf }) },
      ...(body === undefined ? {} : { body: JSON.stringify(account?body:{ ...body, workspace_id:project.workspace_id, project_id:project.project_id }) }) });
    if (response.headers.get('x-web-planning-response') !== '1') fail('Private project login or supported Web deployment required.');
    if (!response.ok) {
      const refusal = (await response.json().catch(() => ({}))).error;
      const error = new Error(typeof refusal === 'string' && /^[a-z_]+$/.test(refusal) ? refusal : 'file_exchange_unavailable');
      error.status = response.status;
      throw error;
    }
    return response;
  }
  project ??= await (await request('/api/project')).json();
  if (!account&&![project.workspace_id,project.project_id].every(id => typeof id === 'string' && uuid.test(id))) fail('Private project identity unavailable.');
  async function tasks(cursor, {observeReleases = true} = {}) {
    if (cursor && !uuid.test(cursor)) fail('Invalid task cursor.');
    const page = await (await request('/api/works'+(cursor?'?cursor='+cursor:''))).json();
    if (observeReleases) {
      for (const item of page.items)
        Object.assign(item, await releaseWaitFields(request, item, item.release_wait_count));
    }
    return page;
  }
  async function continuation() {
    const detail = await (await request('/api/project/continuation')).json();
    const {saved,release_wait_count}=detail;
    if (!saved || saved.workspace_id !== project.workspace_id || saved.project_id !== project.project_id)
      fail('Project continuation unavailable.');
    return {saved, ...resumeFields(detail), ...await releaseWaitFields(request, saved, release_wait_count)};
  }
  async function search(query,cursor) {
    if(typeof query!=='string' || !query.trim() || Buffer.byteLength(query)>256 || /[\u0000-\u001f\u007f]/u.test(query))
      fail('Use a literal phrase of 1–256 UTF-8 bytes without control characters.');
    query=query.trim();
    const page=await (await request('/api/works/search?q='+encodeURIComponent(query)+(cursor?'&cursor='+encodeURIComponent(cursor):''))).json();
    if(page.workspace_id!==project.workspace_id || page.project_id!==project.project_id || page.query!==query ||
      !Array.isArray(page.items) || page.items.length>10 || !Number.isSafeInteger(page.scanned) || page.scanned<0 ||
      (page.next!==null && typeof page.next!=='string') || page.status!==(page.next?'more':'exhausted') ||
      page.items.some(r=>!uuid.test(r.work_id)||!fingerprint.test(r.fingerprint)||!Number.isSafeInteger(r.revision)||r.revision<1||
        typeof r.selection!=='string'||!Array.isArray(r.matches)||!r.matches.length))fail('Search could not complete: invalid response.');
    return page;
  }
  async function inspectMatch(selection) {
    if(typeof selection!=='string'||selection.length>2500||!selection)fail('Choose a returned search selection.');
    const result=await (await request('/api/works/match?selection='+encodeURIComponent(selection))).json();
    if(result.observed?.workspace_id!==project.workspace_id || result.observed?.project_id!==project.project_id ||
      result.current?.work_id!==result.observed?.work_id || !['current','advanced'].includes(result.status))fail('Matched basis could not be confirmed.');
    return result;
  }
  return { project, request, tasks, search, inspectMatch, continuation };
}
export async function openFileTask(setupPath, expectedSetupDigest) {
  return openFileTaskBytes(await readFile(setupPath), expectedSetupDigest);
}
// Bound and inspect a local setup once, then authenticate using those very bytes.
export async function openFileTaskBytes(selected, expectedSetupDigest) {
  if (expectedSetupDigest && digest(selected) !== expectedSetupDigest) fail('Task setup changed. Reopen the intended connection.');
  const setup = JSON.parse(selected.toString('utf8'));
  const participant=setup.format==='augnes_web_participation.v1';
  if ((!participant && setup.format !== 'augnes_web_file_task.v1') || !validWebId(setup.work_id))
    fail('Choose the private Web task setup.');
  if(participant && (!uuid.test(setup.grant_id)||setup.request?.work_id!==setup.work_id||!fingerprint.test(setup.request?.fingerprint)))fail('Invalid participant setup.');
  const { project, request, tasks, search, inspectMatch } = participant?await openFileConnection(setup.origin,'/participate/'+setup.grant_id,{workspace_id:setup.workspace_id,project_id:setup.project_id,name:'Permitted file request'}):await openFileProject(setup.origin,setup.project_id);
  if (project.workspace_id !== setup.workspace_id || project.project_id !== setup.project_id) fail('Project selection changed.');
  const work_id = setup.work_id, root = participant?'/api/participation/'+setup.grant_id:'/api/work/'+work_id;
  const json = async (path, body) => (await request(root+path, body)).json();
  async function ownerWork() {
    if (participant) fail('Open the private owner task to review its release waits.');
    const detail = await json('');
    const {saved} = detail;
    if (saved?.work_id !== work_id || saved.workspace_id !== setup.workspace_id || saved.project_id !== setup.project_id)
      fail('Task selection changed.');
    return detail;
  }
  const planning = {
    async current() { return (await json('')).saved; },
    async resume() {
      const detail=await ownerWork();
      const {saved,release_wait_count}=detail;
      return {saved, ...resumeFields(detail), ...await releaseWaitFields(request, saved, release_wait_count)};
    },
    async prepareReleaseWait(condition) {
      const {saved} = await ownerWork();
      if (!condition || typeof condition !== 'object' || Array.isArray(condition)) fail('Choose a release wait condition file.');
      const expected = {revision:saved.revision, fingerprint:saved.fingerprint};
      const {package_name, after_version, decision, next_check} = condition;
      if (condition.expected !== undefined && !isDeepStrictEqual(condition.expected, expected)) fail('refresh_required');
      const {note} = await json('/release-wait-note', {expected, package_name, after_version, decision, next_check});
      const draft = planningDraft(saved);
      draft.notes.push(note);
      draft.material_edits.push({adapts:null, dependencies:[]});
      return {work_id, expected, body:await planning.prepare(expected, draft)};
    },
    async sendReleaseWait(pending, checkOnly) {
      if (participant || pending?.work_id !== work_id || !pending.body?.ticket) fail('Choose a release wait prepared for this task.');
      const state = await planning.resolve(pending.body);
      if (checkOnly || state.outcome === 'saved') return state;
      if (state.outcome !== 'unknown' || !isDeepStrictEqual(state.head, pending.expected)) fail('refresh_required');
      return planning.save(pending.body);
    },
    tasks,
    search, inspectMatch,
    async history(sourceWork=work_id) {
      if(typeof sourceWork!=='string' || !uuid.test(sourceWork))fail('Select a listed work.');
      return (await (await request('/api/work/'+sourceWork+'/history?view=notes')).json()).revisions;
    },
    async checkNoteSource(version, noteNumber) {
      if (participant) fail('Open the private project task to check a saved note.');
      if (!Number.isSafeInteger(version) || version < 1 || !Number.isSafeInteger(noteNumber) || noteNumber < 1)
        fail('Choose a saved revision and a one-based note number.');
      const history = await planning.history();
      const saved = history[version - 1], note = saved?.sources[noteNumber - 1];
      if (!note || saved.revision !== version || saved.work_id !== work_id ||
          saved.workspace_id !== project.workspace_id || saved.project_id !== project.project_id)
        fail('historical_note_unavailable');
      const selected = { work_id, revision: version, fingerprint: saved.fingerprint, source_ref: note.source_ref };
      const origin = saved.relations?.materials.find(material => material.source_ref === note.source_ref)?.from ?? selected;
      const sourceHistory = origin.work_id === work_id ? history : await planning.history(origin.work_id);
      return { selected, ...compareNoteContext(sourceHistory, origin) };
    },
    async retainedSource() {
      if(participant)fail('Open the destination task to read its retained material.');
      // The existing authenticated history reader validates the complete chain.
      // Read the immutable disclosure even when later notes have been revised.
      // This deliberately does not follow its locator or acquire source access.
      const first=(await planning.history())[0];
      const retained=first.contribution_request?{
        saved:{work_id:first.work_id,revision:first.revision,fingerprint:first.fingerprint},
        disclosure:first.contribution_request,
      }:null;
      return {retained,source_access:'not_checked'};
    },
    capacity(expected, draft) { const {definition,notes,material_edits}=draft;
      return json('/capacity',{expected,definition,notes,material_edits,check_id:crypto.randomUUID()}); },
    async prepare(expected, draft) {
      const input=structuredClone(draft);
      const {ticket}=await json('/ticket',{...input,expected});
      return {...input,ticket};
    },
    save(pending) { return json('/save',pending); },
    resolve(pending) { return json('/resolve',pending); },
  };
  async function publication(action, input) {
    if(participant || !['delegate','resume','revoke'].includes(action))fail('Owner task setup required.');
    return json('/publication-' + action, input);
  }
  async function list() {
    const state=await (await request(root + (participant?'':'/exchanges'))).json();
    if(participant && (state.work_id!==work_id||state.workspace_id!==setup.workspace_id||state.project_id!==setup.project_id||['work_id','revision','fingerprint'].some(k=>state.items?.[0]?.ref?.[k]!==setup.request[k])))fail('Participant request selection changed.');
    return state;
  }
  function locateFile(item, name) {
    const index = item?.files.findIndex(f => f.name === name) ?? -1;
    if (index < 0 || index > 7 || !fingerprint.test(item.ref.fingerprint)) fail('Select a listed file and version.');
    const version = item.ref.revision;
    const file = item.files[index];
    const path = participant?file.download:root + '/exchange-files/' + version + '/' + item.ref.fingerprint.slice(7) + '/' + index;
    if(participant && !new RegExp('^'+root+'/files/'+version+'/'+item.ref.fingerprint.slice(7)+'/[0-7]$').test(path))fail('Participant file selection changed.');
    return {path,item,file,index};
  }
  async function locate(version, name) {
    const { items } = await list();
    return locateFile(items.find(r => r.ref.revision === version), name);
  }
  async function inspectReturn(version,name,after=null) {
    const {item,file,index}=await locate(version,name);if(item.kind!=='return')fail('Choose a returned version.');
    const view=await json('/inspect-return',{returned:item.ref,index,after});
    if(view.returned?.ref?.fingerprint!==item.ref.fingerprint||view.request?.ref?.fingerprint!==item.basis?.fingerprint||
      view.selection?.index!==index||view.selection.original?.file?.digest!==file.digest||view.current?.ref?.work_id!==work_id)fail('Returned basis could not be confirmed.');
    return view;
  }
  async function returnReferences(version, name, after = null) {
    if (participant) fail('Owner task setup required.');
    const { item, file, index } = await locate(version, name);
    if (item.kind !== 'return') fail('Choose a returned version.');
    const page = await json('/inspect-return', { returned: item.ref, index, after, view: 'references' });
    const source = page.source;
    if (page.scope !== 'direct_recorded_references' || !isDeepStrictEqual(source?.ref, item.ref) ||
        source.index !== index || source.file?.name !== file.name || source.file.digest !== file.digest ||
        source.file.bytes !== file.bytes) fail('Returned basis could not be confirmed.');
    return page;
  }
  const projectJson=async(path,body)=>(await request(path,body)).json();
  async function prepareReturn(selection,judgment,destination){
    if(selection?.returned?.work_id!==work_id)fail('Return belongs to another selected task.');
    return prepareReturnDraft(projectJson,selection,judgment,destination);
  }
  async function sendReturn(pending,resolve=false){
    if(!uuid.test(pending?.work_id)||pending.body?.return_choice?.selection?.returned?.work_id!==work_id)fail('Pending return belongs to a different task.');
    return projectJson('/api/work/'+pending.work_id+(resolve?'/resolve':'/save'),pending.body);
  }
  async function recordedOrigin(version){
    const d=(await list()).decisions?.find(d=>d.destination.revision===version);
    if(!d)fail('Choose a listed decision revision.');
    const {returned,index}=d;
    const v=await projectJson('/api/work/'+returned.work_id+'/inspect-return',{returned,index,after:null});
    if(v.selection.returned.fingerprint!==returned.fingerprint||v.request.ref.fingerprint!==d.request.fingerprint||
       v.selection.original.file.digest!==d.original.file.digest||v.selection.original.file.name!==d.original.file.name)fail('Recorded origin mismatch.');
    return v;
  }
  async function readOrigin(version,offset=0,find=''){
    const v=await recordedOrigin(version),ref=v.selection.returned,f=v.returned.files[v.selection.index];
    const path='/api/work/'+ref.work_id+'/exchange-files/'+ref.revision+'/'+ref.fingerprint.slice(7)+'/'+v.selection.index;
    if(f.download!==path)fail('Recorded origin mismatch.');
    const page=await projectJson(path+'/text',{offset,find});
    if(page.ref?.fingerprint!==ref.fingerprint||page.file?.digest!==f.digest||page.total!==f.bytes)fail('Original content mismatch.');return page;
  }
  async function listSavedFiles(version, parentFingerprint) {
    if (participant) fail('Owner task setup required.');
    if (!Number.isSafeInteger(version) || version < 1) fail('Choose a listed saved revision.');
    const { revisions } = await json('/history');
    // The private history route returns a contiguous, validated, size-bounded chain.
    const saved = revisions[version - 1];
    if (parentFingerprint && (!saved || saved.predecessor !== parentFingerprint)) return null;
    if (!saved || saved.revision !== version || saved.work_id !== work_id || saved.project_id !== project.project_id ||
        saved.workspace_id !== project.workspace_id || !fingerprint.test(saved.fingerprint)) {
      fail('Choose a listed saved revision of this task.');
    }
    return { revision: { work_id, revision: version, fingerprint: saved.fingerprint }, files: saved.files ?? [] };
  }
  async function getSavedFile(version, name, expected) {
    const selection = await listSavedFiles(version, expected?.parentFingerprint);
    if (!selection) return null;
    const {revision, files} = selection;
    const index = files.findIndex(file => file.name === name);
    if (expected && !isDeepStrictEqual(files[index], expected.file)) return null;
    if (index < 0) fail('Choose a listed saved revision and file name.');
    const file = files[index];
    const response = await request(root + '/files/' + version + '/' + revision.fingerprint.slice(7) + '/' + index);
    let bytes;
    if (expected) {
      // A receipt expects one known attachment. Stop even a malformed response at its exact byte bound.
      const output = Buffer.alloc(expected.file.bytes);
      let used = 0;
      for await (const chunk of response.body) {
        if (chunk.length > output.length - used) fail('Saved output digest mismatch.');
        output.set(chunk, used); used += chunk.length;
      }
      bytes = output.subarray(0, used);
    } else bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length !== file.bytes || digest(bytes) !== file.digest) fail('Saved output digest mismatch.');
    return { revision, file, bytes };
  }
  async function savedFile(version,name){
    const {revision,file,bytes}=await getSavedFile(version,name);
    let text=null;try{text=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);}catch{};
    const decision=(await list()).decisions?.find(d=>d.destination.revision===version&&d.output?.name===name)??null;
    return {decision,revision,file,data:bytes.toString('base64'),text};
  }
  async function evidenceFile(version,name,kind='file'){
    if(participant)fail('Owner task setup required.');
    const history=await projectJson(root+'/history'),r=history.revisions.find(r=>r.revision===version);
    const files=kind==='return'&&r?.exchange?.kind==='return'?r.exchange.artifacts.map(a=>a.file):kind==='file'?r?.files:[];
    const index=files?.findIndex(f=>f.name===name)??-1;
    if(!r||index<0)fail('Choose an exact saved file from history or list.');
    return {ref:{work_id,revision:r.revision,fingerprint:r.fingerprint},kind,index};
  }
  async function inspectUse(version,evidence=null){
    if(participant)fail('Owner task setup required.');
    const d=(await list()).decisions?.find(d=>d.destination.revision===version&&d.output);
    if(!d)fail('Choose a listed existing use revision.');
    return json('/inspect-use',{use:d.destination,evidence});
  }
  async function prepareReassessment(selection,judgment){
    if(participant||selection?.use?.work_id!==work_id)fail('Choose this consuming work.');
    return json('/reassessment-preview',{intent:{selection,decision:judgment.decision,rationale:judgment.rationale,limits:judgment.limits??'',
      reported_check:judgment.reported_check??'',context:judgment.context,next_action:judgment.next_action,name:judgment.name??null,text:judgment.text??null}});
  }
  async function sendReassessment(pending,resolve=false){
    if(participant||pending?.work_id!==work_id||pending.intent?.selection?.use?.work_id!==work_id)fail('Pending reassessment belongs to a different task.');
    return json(resolve?'/reassessment-resolve':'/reassessment-save',resolve?{ticket:pending.ticket}:{ticket:pending.ticket,intent:pending.intent});
  }
  async function readPage(version,name,offset=0,find=''){
    const {path,item,file}=await locate(version,name);
    const page=await (await request(path+'/text',{offset,find})).json();
    if(page.workspace_id!==project.workspace_id || page.project_id!==project.project_id || page.ref?.work_id!==work_id || page.ref.fingerprint!==item.ref.fingerprint || page.ref.revision!==version ||
      page.file?.name!==name || page.file.digest!==file.digest || page.offset!==offset || page.total!==file.bytes ||
      !Number.isSafeInteger(page.start) || !Number.isSafeInteger(page.end) || page.start<offset || page.end<page.start ||
      page.end>file.bytes || page.end-page.start>8192 || Buffer.byteLength(page.text)!==page.end-page.start ||
      page.next!==(page.end===file.bytes?null:page.end))fail('Text page identity or extent mismatch.');
    return page;
  }
  async function get(version,name,checkFile) {
    const {path,item,file}=await locate(version,name);
    if (checkFile) checkFile(file);
    const bytes = await readVerifiedFile(path, file);
    return { item, file, bytes };
  }
  async function readVerifiedFile(path, file) {
    const response = await request(path);
    if (response.headers.get('content-length') !== String(file.bytes) || file.bytes > 6291456) fail('File size mismatch.');
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length !== file.bytes || digest(bytes) !== file.digest) fail('File digest mismatch.');
    return bytes;
  }
  async function checkReceipt(check) {
    if (check?.format !== 'augnes_web_exchange_check.v1' || !uuid.test(check.request_key) ||
        check.origin !== setup.origin || check.workspace_id !== setup.workspace_id || check.project_id !== setup.project_id ||
        check.work_id !== work_id || (check.grant_id !== null && !uuid.test(check.grant_id)) ||
        (participant && check.grant_id !== setup.grant_id)) fail('Choose the original work and permitted recipient for this receipt.');
    const operation = { work_id, request_key: check.request_key };
    try {
      const state = await list();
      if (state.work_id !== work_id || !Array.isArray(state.items)) fail('Exchange history unavailable.');
      const matches = state.items.filter(item => item.request_key === check.request_key);
      if (!matches.length) return { ...operation, outcome: 'unknown', reason: 'not_observed_in_scope' };
      if (matches.length !== 1 || !matchesReceipt(check, matches[0])) return { ...operation, outcome: 'unknown', reason: 'receipt_mismatch' };
      const item = matches[0];
      for (const [index, file] of item.files.entries()) {
        const path = root + (participant ? '/files/' : '/exchange-files/') + item.ref.revision + '/' + item.ref.fingerprint.slice(7) + '/' + index;
        await readVerifiedFile(path, file);
      }
      return { ...operation, outcome: 'saved', ref: item.ref, artifacts: check.files, verification: 'stored_bytes' };
    } catch {
      return { ...operation, outcome: 'unknown', reason: 'history_or_bytes_unavailable' };
    }
  }
  async function write(body, resolve = false) {
    const path = (participant ? '/' : '/exchanges/') + (resolve ? 'resolve' : 'save');
    const operation = { work_id, request_key: body.request_key };
    try {
      const result = await json(path, body);
      if (result?.outcome === 'saved') {
        if (!exchangeItemMatches(result.item, setup, body) || (result.receipt_scope && !exchangeScopeMatches(result, setup, body)))
          fail('Saved receipt does not match the original exchange. Keep the pending journal.');
        // Older deployments did not echo the full scope. Confirm from the authenticated work before clearing the journal.
        if (!result.receipt_scope && (await checkReceipt(exchangeReceipt(setup, body))).outcome !== 'saved')
          fail('The original exchange could not be confirmed. Keep the pending journal.');
        return { ...result, ...operation };
      }
      if (result?.outcome !== 'unknown' || !resolve) fail('Exchange acknowledgement unavailable.');
      const allowed = exchangeRetryAllowed(result, setup, body);
      if (allowed === null)
        return { ...operation, outcome: 'unknown', reason: 'replay_protection_unconfirmed',
          next_action: 'Keep the original journal. Check from an authorized work history before any further send.' };
      return { ...result, ...operation, retry_allowed: allowed };
    } catch (error) {
      if (!resolve && (!error.status || error.status === 408 || error.status >= 500)) {
        error.returnStatus = { outcome: 'unconfirmed', ...operation,
          next_action: 'Keep the original request key and journal. Check the original operation before retrying.' };
      }
      throw error;
    }
  }
  async function retryExchange(body) {
    const result = await write(body, true);
    return result.outcome === 'unknown' && result.retry_allowed === true ? write(body) : result;
  }
  const artifact = ({ name, bytes, digest, media_type }) => ({ name, bytes, digest, media_type });
  async function lookupReturn(requestKey) {
    if (typeof requestKey !== 'string' || !uuid.test(requestKey)) fail('Choose a return request key.');
    const result = await json(participant ? '/return-status' : '/exchanges/return-status', { request_key: requestKey });
    if (result?.work_id !== work_id || result.request_key !== requestKey) fail('Return status identity mismatch.');
    const operation = { outcome: result.outcome, work_id, request_key: requestKey };
    if (result.outcome === 'unknown') return operation;
    const { ref, artifacts } = result;
    if (result.outcome !== 'saved' || ref?.work_id !== work_id || !Number.isSafeInteger(ref.revision) || ref.revision < 1 ||
        typeof ref.fingerprint !== 'string' || !fingerprint.test(ref.fingerprint) || !Array.isArray(artifacts) || artifacts.length < 1 || artifacts.length > 8 ||
        !artifacts.every(file => typeof file?.name === 'string' && file.name && Number.isSafeInteger(file.bytes) && file.bytes >= 0 &&
          typeof file.digest === 'string' && fingerprint.test(file.digest) && (file.media_type === null || typeof file.media_type === 'string'))) {
      fail('Stored return metadata could not be confirmed.');
    }
    return { ...operation, ref: { work_id, revision: ref.revision, fingerprint: ref.fingerprint },
      artifacts: artifacts.map(artifact) };
  }
  // Key visibility belongs to the authenticated status reader. In particular an
  // owner's wider history cannot stand in for an unknown participant receipt.
  async function reopenReturn(requestKey, originalName, returnedName, version) {
    if (![originalName, returnedName].every(name => typeof name === 'string' && name.trim() && Buffer.byteLength(name) <= 160))
      fail('Choose the original and returned filenames.');
    const status = await lookupReturn(requestKey);
    if (status.outcome === 'unknown') return status;
    if (version !== undefined && version !== status.ref.revision) fail('Choose the returned version from this receipt.');
    const state = await list();
    if (state.work_id !== work_id || !Array.isArray(state.items)) fail('Exchange history unavailable.');
    const at = revision => {
      const matches = state.items.filter(item => item.ref?.revision === revision);
      if (matches.length !== 1) fail('Exchange revision unavailable.');
      return matches[0];
    };
    const returned = at(status.ref.revision);
    if (returned.kind !== 'return' || returned.request_key !== requestKey || !isDeepStrictEqual(returned.ref, status.ref) ||
        (participant ? returned.contributor?.grant_id !== setup.grant_id : returned.contributor !== undefined) ||
        !Array.isArray(returned.files) || !isDeepStrictEqual(returned.files.map(artifact), status.artifacts))
      fail('The returned revision does not match its receipt.');
    const basis = returned.basis;
    if (basis?.work_id !== work_id || !Number.isSafeInteger(basis.revision) || basis.revision < 1 ||
        basis.revision >= status.ref.revision || !fingerprint.test(basis.fingerprint) ||
        (participant && !isDeepStrictEqual(basis, setup.request))) fail('Invalid original request reference.');
    const original = at(basis.revision);
    if (original.kind !== 'request' || original.basis !== null || !isDeepStrictEqual(original.ref, basis))
      fail('The original request does not match the returned basis.');

    // Resolve both selections in this one history before downloading either.
    function select(side, item, name) {
      if (!Array.isArray(item.files) || item.files.filter(file => file?.name === name).length !== 1)
        fail('Choose a listed file on each side of the return.');
      const { path, file } = locateFile(item, name);
      if (!Number.isSafeInteger(file.bytes) || file.bytes < 0 || !fingerprint.test(file.digest) ||
          (file.media_type !== null && typeof file.media_type !== 'string'))
        fail('File identity unavailable.');
      return { side, item, file: artifact(file), path };
    }
    const selected = [select('request', original, originalName), select('returned', returned, returnedName)];
    const operation = { work_id, request_key: requestKey };
    const unsupported = ({ side, item, file }, reason) => ({ outcome: 'unsupported', ...operation, side, ref: item.ref, file, reason });
    const outside = selected.find(({ file }) => !editableExchangeName(file.name) || file.bytes > 32768);
    if (outside) return unsupported(outside, 'whole_text_unavailable');
    const pair = { outcome: 'reopened', ...operation };
    for (const selection of selected) {
      const { path, file, side, item } = selection;
      const bytes = await readVerifiedFile(path, file);
      let text;
      try { text = decodeExchangeText(bytes, file.name); }
      catch { return unsupported(selection, 'unsupported_text_encoding'); }
      pair[side] = { ref: item.ref, file, message: item.message, next_action: item.next_action, text };
    }
    return pair;
  }
  async function feedback(cursor){if(!participant)fail('Choose a participant setup.');return (await request(root+'/feedback'+(cursor?'?cursor='+encodeURIComponent(cursor):''))).json();}
  const cooperation={
    async projects(cursor){if(!participant)fail('Choose a participant setup.');await list();return json('/projects'+(cursor?'?cursor='+encodeURIComponent(cursor):''));},
    async works(destination_project_id,cursor=''){await list();return json('/project-works',{destination_project_id,cursor});},
    async retain(input,resolve=false){await list();return json(resolve?'/retain-resolve':'/retain',{...input,request:setup.request});},
    async returnSaved(input,resolve=false){await list();return json(resolve?'/project-return-resolve':'/project-return',{...input,request:setup.request});},
  };
  const participation={
    async list(cursor){
      if(participant)fail('Owner task setup required.');
      return json('/participation'+(cursor?'?cursor='+encodeURIComponent(cursor):''));
    },
    async create(input){
      if(participant)fail('Owner task setup required.');
      return json('/participation/create',input);
    },
    // A failed or incomplete read cannot be interpreted as absence. Resolve
    // every page before permitting the same, caller-retained operation again.
    async resolve(input){
      let cursor;
      do {
        const page=await this.list(cursor);
        const grant=page.grants.find(g=>g.id===input.grant_id);
        if(grant){
          const d=grant.disclosure;
          const same=isDeepStrictEqual;
          if(grant.recipient!==input.recipient || grant.expires!==input.expires ||
            !same(d.request,input.request)||!same(d.expected,input.expected)||d.brief!==input.brief||
            d.next_action!==input.next_action||!same(d.files.map(f=>f.index),input.indices))fail('altered_replay');
          return {outcome:'saved',grant};
        }
        cursor=page.next;
      }while(cursor);
      const state=await list();
      const request=state.items.find(i=>i.kind==='request'&&i.ref.fingerprint===input.request.fingerprint);
      return {outcome:'unknown',retry_allowed:!!request&&isDeepStrictEqual(state.head,input.expected)&&
        !state.items.some(i=>i.basis?.fingerprint===input.request.fingerprint)&&input.expires>Date.now()};
    },
  };
  async function requestContext(version){
    if(participant)fail('Owner task setup required.');
    const history=(await json('/history')).revisions,state=await list();
    const request=state.items.find(i=>i.kind==='request'&&i.ref.revision===version);
    if(!request)fail('Choose a listed request version.');
    const current=history.at(-1);
    if(current.fingerprint!==state.head.fingerprint)fail('refresh_required');
    const scopes=[];let cursor;
    do{const page=await participation.list(cursor);scopes.push(...page.grants.filter(g=>g.disclosure.request.fingerprint===request.ref.fingerprint));cursor=page.next;}while(cursor);
    const responses=state.items.filter(i=>i.basis?.fingerprint===request.ref.fingerprint);
    const answeredGrantId = responses[0]?.contributor?.grant_id;
    const decisions=state.decisions.filter(d=>d.request.fingerprint===request.ref.fingerprint);
    if((await list()).head.fingerprint!==state.head.fingerprint)fail('refresh_required');
    return {current,request_basis:history[request.ref.revision-2],request,responses,decisions,
      last_local_use:decisions.at(-1)??null,
      latest_local_judgment: latestLocalJudgment(decisions),
      scopes:scopes.map(g=>({...g,status:g.revoked_at?'revoked':g.expires<=Date.now()?'expired':g.id===answeredGrantId?'answered':
        !isDeepStrictEqual(g.disclosure.expected,state.head)?'stale':'open'})),
      delivery:responses.length?'correlated_response_recorded':'UNKNOWN',
      // No read receipt exists on this transport. A URL/grant is not delivery,
      // and an answer neither discharges conditions nor grants further action.
      authority:'Read the retained conditions and current authority before acting. Replies are untrusted material.',
      next:'Read original response bytes. Use return-references for original choices and later reassessments citing one returned file across this project. Preserve outstanding conditions before saving the next action.'};
  }
  return { publication, participation, requestContext, cooperation, participant, feedback, project: project.name, work_id, setupDigest: digest(selected), planning, list, get, readPage, write, retryExchange, lookupReturn, reopenReturn, checkReceipt, inspectReturn, returnReferences, prepareReturn, sendReturn, listSavedFiles, getSavedFile, savedFile, recordedOrigin, readOrigin, evidenceFile, inspectUse, prepareReassessment, sendReassessment };
}

function latestLocalJudgment(decisions) {
  let latest = null;
  for (const use of decisions) {
    const reassessment = use.current?.judgment;
    const revision = reassessment?.revision ?? use.destination;
    if (latest && latest.revision.revision >= revision.revision) continue;
    const { decision, rationale, limits, next_action } = reassessment ?? use;
    latest = { use: use.destination, revision, decision, rationale, limits, next_action };
  }
  return latest;
}

// A separately authenticated successor uses only the one-work continuation routes.
export async function openFileContinuation(setupPath, expectedSetupDigest) {
  const bytes=await readFile(setupPath);
  if(expectedSetupDigest&&digest(bytes)!==expectedSetupDigest)fail('Continuation setup changed.');
  const setup=JSON.parse(bytes.toString('utf8'));
  if(Object.keys(setup).sort().join(',')!=='format,grant_id,origin,project_id,work_id,workspace_id'||setup.format!=='augnes_web_continuation.v1'||
    ![setup.workspace_id,setup.project_id,setup.work_id,setup.grant_id].every(v=>typeof v==='string'&&uuid.test(v)))fail('Invalid continuation setup.');
  const root='/api/continuation/'+setup.grant_id;
  const {request}=await openFileConnection(setup.origin,'/continue/'+setup.grant_id,setup,setup.project_id);
  async function read(){
    const value=await (await request(root)).json();
    if(value.work_id!==setup.work_id||value.project_id!==setup.project_id||value.workspace_id!==setup.workspace_id||value.grant_id!==setup.grant_id)fail('Continuation selection changed.');
    return value;
  }
  async function readAttachment(ref, kind, index) {
    const { work_id, revision, fingerprint: revisionFingerprint } = ref ?? {};
    if (work_id !== setup.work_id || !Number.isSafeInteger(revision) || revision < 1 ||
        typeof revisionFingerprint !== 'string' || !fingerprint.test(revisionFingerprint) ||
        !['files', 'exchange-files'].includes(kind) || !Number.isInteger(index) || index < 0 || index > 7) {
      fail('Choose an attachment from a listed revision of this work.');
    }
    const { history } = await read();
    const saved = history.find(entry => entry.revision === revision && entry.fingerprint === revisionFingerprint);
    const file = kind === 'files' ? saved?.files?.[index] : saved?.exchange?.artifacts?.[index]?.file;
    if (!file) fail('Attachment is not present in the selected revision.');

    const response = await request([root, kind, revision, revisionFingerprint.slice(7), index].join('/'));
    if (response.headers.get('content-length') !== String(file.bytes) ||
        response.headers.get('x-content-sha256') !== file.digest) fail('Attachment metadata mismatch.');
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length !== file.bytes || digest(bytes) !== file.digest) fail('Attachment content mismatch.');
    return { ref: { work_id, revision, fingerprint: revisionFingerprint }, kind, index, file, bytes };
  }
  await read();
  return {read,readAttachment,save:async input=>(await request(root+'/save',input)).json(),resolve:async request_key=>(await request(root+'/resolve',{request_key})).json()};
}
