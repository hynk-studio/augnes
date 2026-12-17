import type { Environment } from './access';
import { fail } from './contract';
import type { Database } from './store';

export type BetaEnrollment = {
  status: 'available' | 'paused' | 'full' | 'enrolled';
  projectId: string | null;
  secondProjectId?: string;
  secondProjectAvailable?: true;
};

const betaRefusals = ['beta_work_limit','beta_grant_limit','beta_quota_unavailable','beta_project_limit',
  'beta_storage_limit','beta_issuance_limit','beta_creation_limit','beta_project_archived','beta_work_archived'] as const;
type BetaQuota = typeof betaRefusals[number];

export function betaQuotaRefusal(error:unknown):BetaQuota|null {
  // D1 can name the SQLite trigger in the error or in its nested cause.
  for (let depth=0; error instanceof Error && depth<3; depth++, error=error.cause) {
    const match=/^(?:D1_ERROR: )?(beta_[a-z_]+)(?:: SQLITE_CONSTRAINT.*)?$/.exec(error.message);
    if (match && betaRefusals.includes(match[1] as BetaQuota)) return match[1] as BetaQuota;
  }
  return null;
}

export function betaEnabled(env:Environment):boolean {
  return env.PUBLIC_BETA_MODE === 'capped-email-v1';
}

export type BetaBindings = 'web_planning_beta_author' | 'web_planning_beta_project_bindings' | 'web_planning_beta_projects';

export const betaSecondSchemaReady=`(SELECT count(*) FROM sqlite_master WHERE
    (type='table' AND name='web_planning_beta_second_project') OR
    (type='index' AND name='web_planning_beta_second_assigned' AND tbl_name='web_planning_beta_second_project') OR
    (type='view' AND name='web_planning_beta_project_bindings') OR
    (type='trigger' AND name='web_planning_beta_second_work_quota' AND tbl_name='web_planning_revision') OR
    (type='trigger' AND name='web_planning_beta_second_grant_quota' AND tbl_name='web_planning_participation') OR
    (type='trigger' AND name='web_planning_beta_second_work_guard' AND tbl_name='web_planning_revision') OR
    (type='trigger' AND name='web_planning_beta_second_grant_guard' AND tbl_name='web_planning_participation'))=7`;

// A Worker may run before the additive migration or against a restored database.
// Grant second-project access only when both shared limits can be enforced.
export async function betaProjectBindings(db:Database):Promise<BetaBindings> {
  const schema=await db.prepare(`SELECT version,CASE WHEN version=6 THEN ${betaSecondSchemaReady} ELSE 0 END AS paired
    FROM web_planning_schema`).first<{version:number;paired:number}>();
  if(schema?.version===7)return 'web_planning_beta_projects';
  return schema?.paired ? 'web_planning_beta_project_bindings' : 'web_planning_beta_author';
}

// For queries with a second-slot row named slot. The operator authorizes an
// existing primary project and owner together, including when enrollment is paused.
export const currentBetaPrimary=`EXISTS (SELECT 1 FROM web_planning_beta_author b
  JOIN web_planning_workspace w ON w.workspace_id=b.workspace_id AND w.project_id=b.project_id
    AND w.owner_login_hash=b.principal_hash AND w.singleton<>1
  WHERE b.workspace_id=slot.workspace_id AND b.principal_hash=slot.principal_hash AND b.project_id=slot.primary_project_id)`;

// For queries with a publication row named p. An email applicant can only
// receive a usable return grant for a project enrolled by its current owner.
export function betaPublicationOwner(bindings:BetaBindings){
  return `EXISTS(SELECT 1 FROM ${bindings} b
  JOIN web_planning_workspace w ON w.workspace_id=b.workspace_id AND w.project_id=b.project_id
    AND w.owner_login_hash=b.principal_hash AND w.singleton<>1
  WHERE b.workspace_id=p.workspace_id AND b.project_id=p.project_id AND b.principal_hash=p.issuer_hash
    AND w.author_ref=json_extract(p.material,'$.issuer_ref'))`;
}

export async function betaSchemaReady(db:Database):Promise<boolean> {
  // Metering failure must not remove access to a valid binding or invitation.
  const ready=await db.prepare(`SELECT 1 AS ready FROM web_planning_schema WHERE
    (version=7 AND (SELECT COUNT(*) FROM sqlite_master WHERE
    (type='view' AND name='web_planning_beta_projects') OR
    (type='index' AND name='web_planning_beta_project' AND tbl_name='web_planning_beta_author') OR
    (type='index' AND name='web_planning_participation_recipient' AND tbl_name='web_planning_participation'))=3)
    OR (version=6 AND (SELECT COUNT(*) FROM sqlite_master WHERE
    (type='table' AND name='web_planning_beta_author') OR
    (type='index' AND name='web_planning_beta_project' AND tbl_name='web_planning_beta_author') OR
    (type='index' AND name='web_planning_participation_recipient' AND tbl_name='web_planning_participation') OR
    (type='trigger' AND name='web_planning_beta_work_quota' AND tbl_name='web_planning_revision') OR
    (type='trigger' AND name='web_planning_beta_grant_quota' AND tbl_name='web_planning_participation'))=5)`).first();
  return ready!==null;
}

function enrollmentLimit(env:Environment):number {
  return env.BETA_ENROLLMENT==='open' ? authorLimit(env) : 0;
}

export function authorLimit(env:Environment):number {
  if (typeof env.BETA_AUTHOR_LIMIT !== 'string' ||
      !/^(?:[1-9][0-9]?|100)$/.test(env.BETA_AUTHOR_LIMIT)) return 0;
  return Number(env.BETA_AUTHOR_LIMIT);
}

// A removed membership can leave retained private work and historic grants.
// A fresh sign-up must never reattach them to a new public membership.
const noHistoricalBinding=`NOT EXISTS(SELECT 1 FROM web_planning_workspace
  WHERE workspace_id=? AND owner_login_hash=? AND creation_key GLOB 'beta:*')
  AND NOT EXISTS(SELECT 1 FROM web_planning_beta_portfolio WHERE workspace_id=? AND principal_hash=?)`;
export const configuredPolicy = `EXISTS(SELECT 1 FROM web_planning_beta_ready
    JOIN web_planning_beta_default d ON d.singleton=1 JOIN web_planning_beta_policy p ON d.profile=p.profile)`;

async function admissionReady(db:Database) {
  const schema=await db.prepare('SELECT version FROM web_planning_schema').first<{version:number}>();
  if(schema?.version!==7)return schema?.version===6;
  return !!await db.prepare(`SELECT 1 WHERE ${configuredPolicy}`).first();
}

export async function newRequesterStatus(env:Environment, db:Database):Promise<'available'|'paused'|'full'> {
  const limit=enrollmentLimit(env);
  if (!limit) return 'paused';
  if(!await admissionReady(db))return 'paused';
  const seats=await db.prepare('SELECT count(*) AS enrolled FROM web_planning_beta_author WHERE workspace_id=?')
    .bind(env.WORKSPACE_ID).first<{enrolled:number}>();
  if (!seats) fail('beta_enrollment_unavailable',503);
  return seats.enrolled < limit ? 'available' : 'full';
}

export async function betaEnrollment(env:Environment, db:Database, principalHash:string, bindings?:BetaBindings):Promise<BetaEnrollment> {
  if (!betaEnabled(env)) fail('not_found',404);
  const source=bindings ?? await betaProjectBindings(db);
  const hasSlots=source!=='web_planning_beta_author';
  const member=await db.prepare(`SELECT b.project_id${hasSlots ? `, (SELECT bound.project_id FROM ${source} bound WHERE bound.workspace_id=b.workspace_id
        AND bound.principal_hash=b.principal_hash AND bound.project_id=slot.project_id) AS second_id,
      (slot.primary_project_id IS NOT NULL AND slot.project_id IS NULL) AS can_create_second` : ''}
    FROM web_planning_beta_author b
    ${hasSlots ? `LEFT JOIN web_planning_beta_second_project slot ON slot.workspace_id=b.workspace_id
        AND slot.principal_hash=b.principal_hash AND ${currentBetaPrimary}` : ''}
    WHERE b.workspace_id=? AND b.principal_hash=?`).bind(env.WORKSPACE_ID,principalHash)
    .first<{project_id:string|null;second_id?:string|null;can_create_second?:number}>();
  if (!member) {
    if(source==='web_planning_beta_projects' && !await db.prepare('SELECT 1 WHERE '+noHistoricalBinding)
      .bind(env.WORKSPACE_ID,principalHash,env.WORKSPACE_ID,principalHash).first())return {status:'paused',projectId:null};
    return {status:await newRequesterStatus(env,db),projectId:null};
  }
  return {status:'enrolled',projectId:member.project_id,
    ...(member.second_id ? {secondProjectId:member.second_id} : {}),
    ...(source==='web_planning_beta_project_bindings' && member.can_create_second ? {secondProjectAvailable:true as const} : {})};
}

export async function enrollBetaAuthor(env:Environment, db:Database, principalHash:string):Promise<BetaEnrollment> {
  if (!betaEnabled(env)) fail('not_found',404);
  const limit=enrollmentLimit(env);
  const schema=limit ? await db.prepare('SELECT version FROM web_planning_schema').first<{version:number}>() : null;
  if (schema?.version===7 || schema?.version===6) {
    // Admission and the cap are one D1 statement, including for concurrent
    // visitors. Retrying an already admitted subject spends no second seat.
    await db.prepare(`INSERT INTO web_planning_beta_author (workspace_id,principal_hash)
      SELECT ?,? WHERE (SELECT count(*) FROM web_planning_beta_author WHERE workspace_id=?) < ?
        AND ${schema.version===7 ? configuredPolicy+' AND '+noHistoricalBinding : 'EXISTS(SELECT 1 FROM web_planning_schema WHERE version=6)'}
      ON CONFLICT(workspace_id,principal_hash) DO NOTHING`)
      .bind(env.WORKSPACE_ID,principalHash,env.WORKSPACE_ID,limit,
        ...(schema.version===7?[env.WORKSPACE_ID,principalHash,env.WORKSPACE_ID,principalHash]:[])).run();
  }
  return betaEnrollment(env,db,principalHash);
}
