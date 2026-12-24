import type { Database } from './store';
import { fail, hash, UUID } from './contract';
import { requireCurrentToken } from './agent-connection';

// The adapter authenticates an issuer-qualified credential. A registration
// change never rewrites the stable offer index or a project principal.
export type Control = {
  participant_id:string;
  operation_id:string;
  expected_version:number;
  action:'replace'|'enroll'|'recover'|'remove';
  target_key:string;
};
type Step = Control & {source_key:string;version:number|null;approved_until:number;confirmed_at:number|null};
type Binding = {participant_id:string;connection_key:string;control_version:number};
const binding='workspace_id=? AND participant_id=?';
const now="CAST((julianday('now')-2440587.5)*86400000 AS INTEGER)";
const unavailable=()=>fail('agent_control_unavailable',503);

export async function controlSchema(db:Database) {
  const row=await db.prepare(`SELECT
    (SELECT count(*) FROM pragma_table_info('web_planning_agent_connection') WHERE name='control_version')+
    (SELECT count(*) FROM pragma_table_info('web_planning_request_application') WHERE name='agent_registration_at_offer')+
    (SELECT count(*) FROM sqlite_master WHERE type='table' AND name='web_planning_agent_control')+
    (SELECT count(*) FROM sqlite_master WHERE type='index' AND name IN
      ('web_planning_agent_control_lookup','web_planning_agent_control_version')) AS installed`).first<{installed:number}>();
  if (row?.installed===0) return false;
  if (row?.installed!==5) unavailable();
  return true;
}

// An independently designated key must stay in its original namespace.
// A mixed or malformed restore cannot change the authentication adapter.
export function keyNamespace(key:string) {
  return /^(augnes-key\/[a-f0-9]{64}\/)[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/.exec(key)?.[1]??null;
}
function compatible(source:string,target:string) {
  if (!source.startsWith('augnes-key/') && !target.startsWith('augnes-key/')) return true;
  const group=keyNamespace(source);
  return !!group && keyNamespace(target)===group;
}

export async function readControl(db:Database, workspace:string, owner:Binding) {
  let current=owner.connection_key;
  if (!compatible(current,current)) unavailable();
  // A partially restored key profile may also have an unconfirmed
  // authorization. Check its source against the generation that made it.
  const designated=!!keyNamespace(current);
  const {results:journal}=await db.prepare(`SELECT * FROM web_planning_agent_control WHERE ${binding}
      ${designated?'':'AND version IS NOT NULL'} ORDER BY version LIMIT 33`).bind(workspace,owner.participant_id).all<Step>();
  const results=designated?journal.filter(step=>step.version!==null):journal;
  if (owner.control_version!==results.length || journal.length>32) unavailable();
  const generations=[current];
  let recovery:string|null=null;
  const used=new Set([current]);
  for (const [i,step] of results.entries()) {
    const key=step.target_key;
    if (step.version!==i+1 || step.expected_version!==i || step.source_key!==current ||
        !UUID.test(step.operation_id) || !step.confirmed_at || step.confirmed_at>=step.approved_until || !key || !compatible(current,key)) unavailable();
    switch(step.action) {
      case 'replace':
      case 'enroll':
        if (used.has(key)) unavailable();
        used.add(key);
        if (step.action==='replace') current=key;
        else {
          if (recovery) unavailable();
          recovery=key;
        }
        break;
      case 'recover':
      case 'remove':
        if (key!==recovery) unavailable();
        if (step.action==='recover') current=key;
        recovery=null;
        break;
      default:unavailable();
    }
    generations.push(current);
  }
  if (designated) for (const step of journal) {
    if (step.version!==null) continue;
    if (step.source_key!==generations[step.expected_version] || !compatible(current,step.target_key) ||
        !['replace','enroll'].includes(step.action) || !UUID.test(step.operation_id) ||
        step.confirmed_at!==null || !Number.isSafeInteger(step.approved_until)) unavailable();
  }
  return {current,recovery};
}

// A standby or retired key is reserved. It cannot mint a fresh participant,
// fall back to the original binding or bypass the existing lifetime limits.
export async function credentialAnchor(db:Database, workspace:string, presented:string, expectedStandby?:string|null) {
  if (!await controlSchema(db)) return {login:presented,participantId:null,controlVersion:null};
  const {results}=await db.prepare(`SELECT participant_id,connection_key,control_version FROM web_planning_agent_connection
    WHERE workspace_id=? AND connection_key=?
    UNION SELECT c.participant_id,c.connection_key,c.control_version FROM web_planning_agent_control a
      JOIN web_planning_agent_connection c USING(workspace_id,participant_id)
      WHERE a.workspace_id=? AND a.target_key=? AND a.version IS NOT NULL LIMIT 2`)
    .bind(workspace,presented,workspace,presented).all<Binding>();
  if (!results.length) {
    // An incomplete restore must not turn a missing alias into a fresh
    // account. The workspace has at most 100 pilot participants in intake.
    const incomplete=await db.prepare(`SELECT 1 FROM web_planning_agent_connection c
        WHERE c.workspace_id=? AND c.control_version<>(SELECT count(*) FROM web_planning_agent_control a
          WHERE a.workspace_id=c.workspace_id AND a.participant_id=c.participant_id AND a.version IS NOT NULL)
      UNION ALL SELECT 1 FROM web_planning_agent_control WHERE workspace_id=? AND target_key=?
        AND version IS NOT NULL LIMIT 1`).bind(workspace,workspace,presented).first();
    if (incomplete) unavailable();
    return {login:presented,participantId:null,controlVersion:0};
  }
  if (results.length!==1) unavailable();
  const owner=results[0];
  const roles=await readControl(db,workspace,owner);
  if (roles.current!==presented) fail('agent_not_admitted',403);
  if (expectedStandby!==undefined && roles.recovery!==expectedStandby) unavailable();
  return {login:owner.connection_key,participantId:owner.participant_id,controlVersion:owner.control_version};
}

// Bind pending ownership choices to the verified generation. Never send
// an enrolled standby identifier to the project or a counterparty.
export async function recoveryReadiness(db:Database, workspace:string, participant:string) {
  const owner=await db.prepare(`SELECT participant_id,connection_key,control_version
    FROM web_planning_agent_connection WHERE ${binding}`).bind(workspace,participant).first<Binding>();
  if (!owner) return null;
  const {current,recovery}=await readControl(db,workspace,owner);
  return recovery ? {current,version:owner.control_version} : null;
}

// A caller that joined the exact connection in its own read can use that
// generation. Always replay the journal, including the zero-version case.
export async function credentialAtBinding(db:Database, workspace:string, owner:Binding) {
  return (await readControl(db,workspace,owner)).current;
}

export async function currentCredential(db:Database, workspace:string, participant:string, anchor:string) {
  if (!await controlSchema(db)) return anchor;
  const owner=await db.prepare(`SELECT participant_id,connection_key,control_version
    FROM web_planning_agent_connection WHERE ${binding} AND connection_key=?`)
    .bind(workspace,participant,anchor).first<Binding>();
  if (!owner) return unavailable();
  return credentialAtBinding(db,workspace,owner);
}

const unused=`NOT EXISTS (SELECT 1 FROM web_planning_agent_connection WHERE workspace_id=? AND connection_key=?)
  AND NOT EXISTS (SELECT 1 FROM web_planning_agent_control WHERE workspace_id=? AND target_key=? AND version IS NOT NULL)
  AND NOT EXISTS (SELECT 1 FROM web_planning_request_application a JOIN web_planning_public_request p USING(publication_id)
    WHERE p.workspace_id=? AND a.applicant_hash=?)`;

// Run under a drained, operator-pinned maintenance window. Approval is
// bound to the exact operation and expires with the first proof or sooner.
// No project ID, secret, bearer, renewal token or model is an input here.
export async function confirmControl(db:Database, workspace:string, change:Control,
    proof:{key:string;expiresAt:number}, confirm:'authorize'|'accept'|'recover'|'remove',
    restricted?:(key:string)=>boolean) {
  if (!await controlSchema(db)) return unavailable();
  requireCurrentToken(proof.expiresAt);
  const {participant_id:id,operation_id:op,expected_version:v,action,target_key:target}=change;
  const paired=action==='replace'||action==='enroll';
  if ((paired ? confirm!=='authorize'&&confirm!=='accept' : confirm!==action) ||
      !UUID.test(op) || !/^[0-9a-f]{32}$/.test(id) || !Number.isInteger(v) || v<0 || v>=32 || !target)
    fail('invalid_control');
  const owner=await db.prepare(`SELECT participant_id,connection_key,control_version FROM web_planning_agent_connection
    WHERE ${binding}`).bind(workspace,id).first<Binding>();
  if (!owner) fail('agent_not_admitted',403);
  const {current,recovery}=await readControl(db,workspace,owner);
  // Also check the source on a target confirmation. A prior authorization
  // cannot clear a subsequent operator hold.
  if (!compatible(current,target) || restricted?.(current)) fail('agent_not_admitted',403);
  const receipt=()=>db.prepare('SELECT * FROM web_planning_agent_control WHERE workspace_id=? AND operation_id=?')
    .bind(workspace,op).first<Step>();
  const prior=await receipt();
  if (prior && (prior.participant_id!==id || prior.action!==action || prior.target_key!==target ||
      prior.expected_version!==v)) fail('altered_replay',409);
  const byTarget=confirm==='accept'||confirm==='recover';
  if (proof.key!==(byTarget?target:current)) fail('agent_not_admitted',403);
  const response=(version:number|null)=>({operation_id:op,participant_id:id,action,version,
    state:version===null?'awaiting_target':'confirmed'});
  if (prior?.version && prior.version===owner.control_version) return response(prior.version);
  if (v!==owner.control_version || target===current || action==='enroll' && recovery ||
      !paired && recovery!==target) fail('control_unavailable',409);
  if (!['replace','enroll','recover','remove'].includes(action)) fail('invalid_control');
  const keys=paired?[workspace,target,workspace,target,workspace,hash(target)]:[];
  const until=Math.min(Date.now()+300_000,Math.floor(proof.expiresAt));
  // Paired approvals keep their bounded place even if abandoned. A
  // single-proof change consumes the final slot only at successful commit.
  const insert=()=>db.prepare(`INSERT INTO web_planning_agent_control
        (workspace_id,participant_id,operation_id,expected_version,action,source_key,target_key,approved_until,version,confirmed_at)
      SELECT workspace_id,participant_id,?,control_version,?,?,?,?,${paired?'NULL,NULL':'control_version+1,'+now}
        FROM web_planning_agent_connection WHERE ${binding} AND control_version=? AND ${now}<?
        AND (SELECT count(*) FROM web_planning_agent_control WHERE ${binding})<?
        ${paired?'AND '+unused:''} ON CONFLICT DO NOTHING`)
      .bind(op,action,current,target,until,workspace,id,v,until,workspace,id,paired?31:32,...keys);
  const match=(row:Step|null)=>row && row.participant_id===id && row.action===action &&
    row.source_key===current && row.target_key===target && row.expected_version===v;
  if (paired) {
    if (!prior && confirm==='authorize') await insert().run();
    const pending=prior??await receipt();
    if (!pending || !match(pending)) fail('control_unavailable',409);
    requireCurrentToken(proof.expiresAt);
    if (pending.version===v+1) return response(pending.version);
    if (pending.approved_until<=Date.now()) fail('control_expired',409);
    if (confirm==='authorize') return {...response(null),expires:pending.approved_until};
  }

  // Confirmation and the restore high-water mark commit together. Recheck
  // the live binding, unclaimed target and both proof deadlines at the write.
  const seal=paired ? db.prepare(`UPDATE web_planning_agent_control SET version=expected_version+1,confirmed_at=${now}
      WHERE ${binding} AND operation_id=? AND expected_version=? AND action=? AND source_key=? AND target_key=?
        AND version IS NULL AND ${now}<approved_until AND ${now}<?
        AND EXISTS(SELECT 1 FROM web_planning_agent_connection WHERE ${binding} AND control_version=?) AND ${unused}`)
    .bind(workspace,id,op,v,action,current,target,proof.expiresAt,workspace,id,v,...keys) : insert();
  await db.batch([seal,
    db.prepare(`UPDATE web_planning_agent_connection SET control_version=control_version+1
      WHERE ${binding} AND control_version=? AND EXISTS(SELECT 1 FROM web_planning_agent_control
        WHERE ${binding} AND operation_id=? AND version=? AND action=? AND source_key=? AND target_key=?)`)
      .bind(workspace,id,v,workspace,id,op,v+1,action,current,target),
  ]);
  requireCurrentToken(proof.expiresAt);
  const saved=await receipt();
  if (saved?.version!==v+1 || !match(saved)) fail('control_unavailable',409);
  return response(v+1);
}
