import { sql } from 'drizzle-orm';
import { blob, check, foreignKey, index, integer, primaryKey, sqliteTable, sqliteView, text, unique } from 'drizzle-orm/sqlite-core';

// Hosted planning schema only. No installed native Augnes database imports.
export const schemaVersion=sqliteTable('web_planning_schema',{
  version:integer('version').primaryKey(),
},t=>[check('web_planning_schema_version',sql`${t.version} = 7`)]);

export const workspace=sqliteTable('web_planning_workspace',{
  singleton:integer('singleton').primaryKey(),
  workspace_id:text('workspace_id').notNull(),
  project_id:text('project_id').notNull(),
  author_ref:text('author_ref').notNull(),
  owner_login_hash:text('owner_login_hash').notNull(),
  name:text('name'),
  continuation_work_id:text('continuation_work_id'),
  creation_key:text('creation_key'),
  creation_fingerprint:text('creation_fingerprint'),
},t=>[
  check('web_planning_workspace_positive',sql`${t.singleton} >= 1`),
  unique('web_planning_workspace_scope').on(t.workspace_id,t.project_id),
  unique('web_planning_workspace_creation').on(t.owner_login_hash,t.creation_key),
  index('web_planning_workspace_owner').on(t.owner_login_hash,t.project_id),
]);

// Beta admission is operational state. The original seat keeps its first project.
export const betaAuthor=sqliteTable('web_planning_beta_author',{
  workspace_id:text('workspace_id').notNull(),
  principal_hash:text('principal_hash').notNull(),
  project_id:text('project_id'),
},t=>[
  primaryKey({columns:[t.workspace_id,t.principal_hash]}),
  unique('web_planning_beta_project').on(t.workspace_id,t.project_id),
  foreignKey({columns:[t.workspace_id,t.project_id],foreignColumns:[workspace.workspace_id,workspace.project_id]}),
]);

// A separate, operator-issued entitlement is pinned to the original binding.
// An unclaimed entitlement has a NULL project_id and grants no project access.
export const betaSecondProject=sqliteTable('web_planning_beta_second_project',{
  workspace_id:text('workspace_id').notNull(),
  principal_hash:text('principal_hash').notNull(),
  primary_project_id:text('primary_project_id').notNull(),
  project_id:text('project_id'),
},t=>[
  primaryKey({columns:[t.workspace_id,t.principal_hash]}),
  foreignKey({columns:[t.workspace_id,t.principal_hash],foreignColumns:[betaAuthor.workspace_id,betaAuthor.principal_hash]}).onDelete('cascade'),
  foreignKey({columns:[t.workspace_id,t.primary_project_id],foreignColumns:[workspace.workspace_id,workspace.project_id]}),
  foreignKey({columns:[t.workspace_id,t.project_id],foreignColumns:[workspace.workspace_id,workspace.project_id]}),
  unique('web_planning_beta_second_assigned').on(t.workspace_id,t.project_id),
  check('web_planning_beta_second_distinct',sql`${t.project_id} <> ${t.primary_project_id}`),
]);

export const betaProjectBindings=sqliteView('web_planning_beta_project_bindings',{
  workspace_id:text('workspace_id').notNull(),
  principal_hash:text('principal_hash').notNull(),
  project_id:text('project_id').notNull(),
}).as(sql`SELECT workspace_id, principal_hash, project_id FROM web_planning_beta_author WHERE project_id IS NOT NULL
UNION ALL
SELECT s.workspace_id, s.principal_hash, s.project_id FROM web_planning_beta_second_project s
JOIN web_planning_beta_author b ON b.workspace_id=s.workspace_id AND b.principal_hash=s.principal_hash AND b.project_id=s.primary_project_id
JOIN web_planning_workspace p ON p.workspace_id=s.workspace_id AND p.project_id=s.primary_project_id AND p.owner_login_hash=s.principal_hash AND p.singleton<>1
JOIN web_planning_workspace w ON w.workspace_id=s.workspace_id AND w.project_id=s.project_id AND w.owner_login_hash=s.principal_hash AND w.singleton<>1`);

export const revision=sqliteTable('web_planning_revision',{
  workspace_id:text('workspace_id').notNull(),
  project_id:text('project_id').notNull(),
  work_id:text('work_id').notNull(),
  revision:integer('revision').notNull(),
  fingerprint:text('fingerprint').notNull(),
  request_key:text('request_key').notNull(),
  request_fingerprint:text('request_fingerprint').notNull(),
  envelope:text('envelope').notNull(),
},t=>[
  primaryKey({columns:[t.workspace_id,t.project_id,t.work_id,t.revision]}),
  index('web_planning_return_destination').on(t.workspace_id,t.project_id,sql`envelope ->> '$.return_use.returned.fingerprint'`,sql`envelope ->> '$.return_use.index'`,t.work_id,t.revision)
    .where(sql`(envelope ->> '$.return_use.returned.fingerprint') IS NOT NULL`),
  index('web_planning_return_reassessment_evidence').on(t.workspace_id,t.project_id,sql`envelope ->> '$.return_reassessment.evidence.ref.fingerprint'`,sql`envelope ->> '$.return_reassessment.evidence.index'`,t.work_id,t.revision)
    .where(sql`(envelope ->> '$.return_reassessment.evidence.kind') = 'return'`),
  unique('web_planning_revision_request').on(t.workspace_id,t.project_id,t.request_key),
  foreignKey({columns:[t.workspace_id,t.project_id],foreignColumns:[workspace.workspace_id,workspace.project_id]}),
  check('web_planning_revision_positive',sql`typeof(${t.revision}) = 'integer' AND ${t.revision} BETWEEN 1 AND 9007199254740991`),
  check('web_planning_revision_json',sql`json_valid(${t.envelope})`),
]);

export const erased=sqliteTable('web_planning_erased',{
  workspace_id:text('workspace_id').notNull(),
  project_id:text('project_id').notNull(),
  work_id:text('work_id').notNull(),
},t=>[
  primaryKey({columns:[t.workspace_id,t.project_id,t.work_id]}),
  foreignKey({columns:[t.workspace_id,t.project_id],foreignColumns:[workspace.workspace_id,workspace.project_id]}),
]);

// Operational access grants are excluded from revision/export reconstruction.
export const participation=sqliteTable('web_planning_participation',{
  workspace_id:text('workspace_id').notNull(),project_id:text('project_id').notNull(),
  grant_id:text('grant_id').notNull(),work_id:text('work_id').notNull(),
  recipient_login:text('recipient_login').notNull(),recipient_hash:text('recipient_hash').notNull(),
  disclosure:text('disclosure').notNull(),disclosure_fingerprint:text('disclosure_fingerprint').notNull(),
  expires:integer('expires').notNull(),revoked_at:text('revoked_at'),
},t=>[
  primaryKey({columns:[t.workspace_id,t.project_id,t.grant_id]}),
  foreignKey({columns:[t.workspace_id,t.project_id],foreignColumns:[workspace.workspace_id,workspace.project_id]}),
  index('web_planning_live_invitations').on(t.workspace_id,t.project_id,t.expires,t.work_id).where(sql`${t.revoked_at} IS NULL`),
  index('web_planning_participation_request').on(t.workspace_id,t.project_id,t.work_id),
  index('web_planning_participation_recipient').on(t.workspace_id,t.recipient_hash,t.grant_id),
  unique('web_planning_participation_identity').on(t.grant_id),
  check('web_planning_participation_disclosure',sql`json_valid(${t.disclosure})`),
]);

// A revocable right to read one existing work and append up to the granted number of updates.
// These operational grants never travel in a portable work export.
export const continuation=sqliteTable('web_planning_continuation',{
  grant_id:text('grant_id').primaryKey(),
  workspace_id:text('workspace_id').notNull(),project_id:text('project_id').notNull(),work_id:text('work_id').notNull(),
  issuer_hash:text('issuer_hash').notNull(),recipient_login:text('recipient_login').notNull(),recipient_hash:text('recipient_hash').notNull(),
  obligation:text('obligation').notNull(),creation_fingerprint:text('creation_fingerprint').notNull(),
  expires:integer('expires').notNull(),max_updates:integer('max_updates').notNull(),revoked_at:text('revoked_at'),
},t=>[
  foreignKey({columns:[t.workspace_id,t.project_id],foreignColumns:[workspace.workspace_id,workspace.project_id]}),
  index('web_planning_continuation_work').on(t.workspace_id,t.project_id,t.work_id,t.grant_id),
  index('web_planning_continuation_recipient').on(t.workspace_id,t.recipient_hash,t.grant_id),
  check('web_planning_continuation_limit',sql`${t.max_updates} BETWEEN 0 AND 20`),
]);

// Explicitly selected public summaries are operational publication mappings.
// They neither modify work envelopes nor travel in portable work exports.
export const publicRequest=sqliteTable('web_planning_public_request',{
  publication_id:text('publication_id').primaryKey(),
  workspace_id:text('workspace_id').notNull(),project_id:text('project_id').notNull(),work_id:text('work_id').notNull(),
  issuer_hash:text('issuer_hash').notNull(),grant_id:text('grant_id'),grant_fingerprint:text('grant_fingerprint'),
  material:text('material').notNull(),material_fingerprint:text('material_fingerprint').notNull(),
  created_at:text('created_at').notNull(),expires:integer('expires').notNull(),revoked_at:text('revoked_at'),
},t=>[
  foreignKey({columns:[t.workspace_id,t.project_id],foreignColumns:[workspace.workspace_id,workspace.project_id]}),
  index('web_planning_public_request_work').on(t.workspace_id,t.project_id,t.work_id,t.publication_id),
  check('web_planning_public_request_material',sql`json_valid(${t.material})`),
  check('web_planning_public_request_grant_pair',sql`(${t.grant_id} IS NULL) = (${t.grant_fingerprint} IS NULL)`),
]);

// Only the independently authored directory entry is discoverable. A withdrawal
// clears its display and search material while retaining its concurrency version.
export const projectListing=sqliteTable('web_planning_project_listing',{
  workspace_id:text('workspace_id').notNull(),project_id:text('project_id').notNull(),
  listing_id:text('listing_id').notNull(),issuer_hash:text('issuer_hash').notNull(),issuer_ref:text('issuer_ref').notNull(),
  revision:integer('revision').notNull(),listed_at:text('listed_at').notNull(),
  material:text('material'),search_name:text('search_name'),search_text:text('search_text'),
},t=>[
  primaryKey({columns:[t.workspace_id,t.project_id]}),
  foreignKey({columns:[t.workspace_id,t.project_id],foreignColumns:[workspace.workspace_id,workspace.project_id]}).onDelete('cascade'),
  unique('web_planning_listing_identity').on(t.listing_id),
  index('web_planning_listing_recent').on(t.workspace_id,t.listed_at,t.listing_id).where(sql`${t.material} IS NOT NULL`),
  check('web_planning_listing_revision',sql`typeof(${t.revision}) = 'integer' AND ${t.revision} BETWEEN 1 AND 9007199254740991`),
  check('web_planning_listing_material',sql`(${t.material} IS NULL AND ${t.search_name} IS NULL AND ${t.search_text} IS NULL)
    OR (${t.material} IS NOT NULL AND json_valid(${t.material}) AND ${t.search_name} IS NOT NULL AND ${t.search_text} IS NOT NULL)`),
]);

// Publication intake has its own operational history. The publication's frozen
// material and the portable work envelope do not include these records.
export const intakeEvent=sqliteTable('web_planning_intake_event',{
  publication_id:text('publication_id').notNull().references(()=>publicRequest.publication_id),
  version:integer('version').notNull(),
  operation_id:text('operation_id').notNull(),
  enabled:integer('enabled').notNull(),
},t=>[
  primaryKey({columns:[t.publication_id,t.version]}),
  unique('web_planning_intake_operation').on(t.publication_id,t.operation_id),
  check('web_planning_intake_version',sql`typeof(${t.version}) = 'integer' AND ${t.version} BETWEEN 1 AND 9007199254740991`),
  check('web_planning_intake_enabled',sql`${t.enabled} IN (0, 1)`),
]);

export const agentConnection=sqliteTable('web_planning_agent_connection',{
  workspace_id:text('workspace_id').notNull(),
  connection_key:text('connection_key').notNull(),
  call_day:text('call_day').notNull().default(''),
  calls:integer('calls').notNull().default(0),
  participant_id:text('participant_id').notNull().default(sql`(lower(hex(randomblob(16))))`),
  control_version:integer('control_version').notNull().default(0),
},t=>[
  primaryKey({columns:[t.workspace_id,t.connection_key]}),
  unique('web_planning_agent_participant').on(t.workspace_id,t.participant_id),
]);

// Preserve the original connection key as the stable offer index. Only
// confirmed steps advance the version. Expired approvals confer no control.
export const agentControl=sqliteTable('web_planning_agent_control',{
  workspace_id:text('workspace_id').notNull(),
  participant_id:text('participant_id').notNull(),
  operation_id:text('operation_id').notNull(),
  expected_version:integer('expected_version').notNull(),
  version:integer('version'),
  action:text('action').notNull(),
  source_key:text('source_key').notNull(),
  target_key:text('target_key').notNull(),
  approved_until:integer('approved_until').notNull(),
  confirmed_at:integer('confirmed_at'),
},t=>[
  primaryKey({columns:[t.workspace_id,t.operation_id]}),
  unique('web_planning_agent_control_version').on(t.workspace_id,t.participant_id,t.version),
  index('web_planning_agent_control_lookup').on(t.workspace_id,t.target_key,t.version),
  foreignKey({columns:[t.workspace_id,t.participant_id],foreignColumns:[agentConnection.workspace_id,agentConnection.participant_id]}),
  check('web_planning_agent_control_step',sql`${t.action} IN ('replace','enroll','recover','remove') AND ${t.source_key}<>${t.target_key}
    AND ${t.expected_version} BETWEEN 0 AND 31 AND ((${t.version} IS NULL AND ${t.confirmed_at} IS NULL) OR
    (${t.version} IS NOT NULL AND ${t.confirmed_at} IS NOT NULL AND ${t.version}=${t.expected_version}+1 AND ${t.confirmed_at}<${t.approved_until}))`),
]);

// A seat uses the durable participant, never the current issuing registration.
// The nullable first project remains on the ordinary shared author record.
export const agentOwner=sqliteTable('web_planning_agent_owner',{
  workspace_id:text('workspace_id').notNull(),
  participant_id:text('participant_id').notNull(),
  principal_hash:text('principal_hash').notNull(),
},t=>[
  primaryKey({columns:[t.workspace_id,t.participant_id]}),
  unique('web_planning_agent_seat').on(t.workspace_id,t.principal_hash),
  foreignKey({columns:[t.workspace_id,t.participant_id],foreignColumns:[agentConnection.workspace_id,agentConnection.participant_id]}),
  foreignKey({columns:[t.workspace_id,t.principal_hash],foreignColumns:[betaAuthor.workspace_id,betaAuthor.principal_hash]}),
]);

// Two owner seats confirm one private portfolio move. Historical revisions,
// original authors and the first creation key remain independently bound.
export const agentSuccession=sqliteTable('web_planning_agent_succession',{
  workspace_id:text('workspace_id').notNull(),
  transfer_id:text('transfer_id').notNull(),
  project_id:text('project_id').notNull(),
  from_id:text('from_id').notNull(),
  to_id:text('to_id').notNull(),
  from_version:integer('from_version').notNull(),
  to_version:integer('to_version').notNull(),
  lifecycle_version:integer('lifecycle_version').notNull(),
  creation_key:text('creation_key').notNull(),
  terms:text('terms').notNull(),
  digest:text('digest').notNull(),
  expires:integer('expires').notNull(),
  offered_ms:integer('offered_ms').notNull(),
  state:text('state').notNull(),
  closed_ms:integer('closed_ms'),
},t=>[
  primaryKey({columns:[t.workspace_id,t.transfer_id]}),
  index('web_planning_agent_transfer_from').on(t.workspace_id,t.from_id,t.creation_key),
  index('web_planning_agent_transfer_to').on(t.workspace_id,t.to_id),
  index('web_planning_agent_transfer_project').on(t.workspace_id,t.project_id),
  foreignKey({columns:[t.workspace_id,t.project_id],foreignColumns:[workspace.workspace_id,workspace.project_id]}),
  foreignKey({columns:[t.workspace_id,t.from_id],foreignColumns:[agentOwner.workspace_id,agentOwner.participant_id]}),
  foreignKey({columns:[t.workspace_id,t.to_id],foreignColumns:[agentOwner.workspace_id,agentOwner.participant_id]}),
  check('web_planning_agent_transfer_bounds',sql`${t.from_id}<>${t.to_id} AND ${t.from_version}>0 AND ${t.to_version}>0
    AND ${t.lifecycle_version}>0 AND json_valid(${t.terms}) AND length(CAST(${t.terms} AS BLOB))<=4096
    AND ${t.expires}>${t.offered_ms} AND ${t.expires}<=${t.offered_ms}+604800000
    AND ((${t.state}='offered' AND ${t.closed_ms} IS NULL) OR
      (${t.state} IN ('accepted','declined','cancelled') AND ${t.closed_ms} IS NOT NULL
        AND ${t.closed_ms}>=${t.offered_ms} AND ${t.closed_ms}<${t.expires}))`),
]);

export const requestApplication=sqliteTable('web_planning_request_application',{
  publication_id:text('publication_id').notNull().references(()=>publicRequest.publication_id),
  application_id:text('application_id').notNull(),
  applicant_login:text('applicant_login').notNull(),
  applicant_hash:text('applicant_hash').notNull(),
  material_fingerprint:text('material_fingerprint').notNull(),
  offer:text('offer').notNull(),
  body_fingerprint:text('body_fingerprint').notNull(),
  created_at:text('created_at').notNull(),
  expires:integer('expires').notNull(),
  decision:text('decision'),
  decision_operation_id:text('decision_operation_id'),
  decision_fingerprint:text('decision_fingerprint'),
  grant_id:text('grant_id'),
  invalidated_at:text('invalidated_at'),
  owner_interested:integer('owner_interested').notNull().default(0),
  agent_participant_id:text('agent_participant_id'),
  agent_registration_at_offer:text('agent_registration_at_offer'),
},t=>[
  primaryKey({columns:[t.publication_id,t.application_id]}),
  unique('web_planning_request_application_principal').on(t.publication_id,t.applicant_hash),
  unique('web_planning_request_application_operation').on(t.publication_id,t.decision_operation_id),
  unique('web_planning_request_application_grant').on(t.grant_id),
  index('web_planning_application_history').on(t.applicant_hash,t.publication_id,t.agent_participant_id),
  index('web_planning_request_application_pending').on(t.applicant_hash,t.expires)
    .where(sql`${t.decision} IS NULL AND ${t.invalidated_at} IS NULL`),
  check('web_planning_request_application_offer',sql`length(${t.offer}) BETWEEN 1 AND 500`),
  check('web_planning_request_application_decision',sql`
    (${t.decision} IS NULL AND ${t.decision_operation_id} IS NULL AND ${t.decision_fingerprint} IS NULL AND ${t.grant_id} IS NULL)
    OR (${t.decision} IS NOT NULL AND ${t.invalidated_at} IS NULL AND ${t.decision_operation_id} IS NOT NULL AND ${t.decision_fingerprint} IS NOT NULL
      AND ((${t.decision} = 'approved' AND ${t.grant_id} IS NOT NULL) OR (${t.decision} = 'declined' AND ${t.grant_id} IS NULL)))`),
]);

// Quotas are also enforced by the migration's transaction-local INSERT trigger.
export const file=sqliteTable('web_planning_file',{
  workspace_id:text('workspace_id').notNull(),project_id:text('project_id').notNull(),
  work_id:text('work_id').notNull(),digest:text('digest').notNull(),
  bytes:integer('bytes').notNull(),body:blob('body',{mode:'buffer'}),
},t=>[
  primaryKey({columns:[t.workspace_id,t.project_id,t.work_id,t.digest]}),
  index('web_planning_file_inventory').on(t.workspace_id,t.project_id,t.work_id,t.digest,t.bytes),
  foreignKey({columns:[t.workspace_id,t.project_id],foreignColumns:[workspace.workspace_id,workspace.project_id]}),
  check('web_planning_file_size',sql`${t.bytes} BETWEEN 0 AND 6291456`),
  check('web_planning_file_body',sql`(${t.bytes} <= 262144 AND typeof(${t.body}) = 'blob' AND length(${t.body}) = ${t.bytes}) OR (${t.bytes} > 262144 AND ${t.body} IS NULL)`),
]);

// Large exchange bodies use aligned base64 slices: each D1 value stays below
// the row/binding limit. The manifest and every slice commit in the same batch.
export const filePart=sqliteTable('web_planning_file_part',{
  workspace_id:text('workspace_id').notNull(),project_id:text('project_id').notNull(),
  work_id:text('work_id').notNull(),digest:text('digest').notNull(),
  ordinal:integer('ordinal').notNull(),data:text('data').notNull(),
},t=>[
  primaryKey({columns:[t.workspace_id,t.project_id,t.work_id,t.digest,t.ordinal]}),
  foreignKey({columns:[t.workspace_id,t.project_id,t.work_id,t.digest],foreignColumns:[file.workspace_id,file.project_id,file.work_id,file.digest]}).onDelete('cascade'),
  check('web_planning_part_ordinal',sql`typeof(${t.ordinal}) = 'integer' AND ${t.ordinal} BETWEEN 0 AND 31`),
  check('web_planning_part_size',sql`typeof(${t.data}) = 'text' AND length(${t.data}) BETWEEN 4 AND 262144`),
]);

// Issued by the source owner. Portable work exports carry output artifacts, never this live authority.
export const returnPublication=sqliteTable('web_planning_return_publication',{
  workspace_id:text('workspace_id').notNull(), project_id:text('project_id').notNull(),
  source_work_id:text('source_work_id').notNull(), request_fingerprint:text('request_fingerprint').notNull(),
  mandate_id:text('mandate_id').notNull(), version:integer('version').notNull(),
  operation_id:text('operation_id').notNull(), operation_fingerprint:text('operation_fingerprint').notNull(),
  material:text('material').notNull(), material_fingerprint:text('material_fingerprint').notNull(),
  destination_work_id:text('destination_work_id').notNull(), grant_id:text('grant_id').notNull(),
  issuer_hash:text('issuer_hash').notNull(), recipient_hash:text('recipient_hash').notNull(),
  starts:integer('starts').notNull(), expires:integer('expires').notNull(), revoked_at:text('revoked_at'),
  released_revision:integer('released_revision'), released_fingerprint:text('released_fingerprint'),
},t=>[
  primaryKey({columns:[t.workspace_id,t.project_id,t.source_work_id,t.request_fingerprint]}),
  unique('web_planning_return_publication_identity').on(t.mandate_id),
  unique('web_planning_return_publication_operation').on(t.operation_id),
  foreignKey({columns:[t.workspace_id,t.project_id],foreignColumns:[workspace.workspace_id,workspace.project_id]}),
  check('web_planning_publication_result',sql`(${t.released_revision} IS NULL) = (${t.released_fingerprint} IS NULL)`),
]);

// Authentication state is independent of project membership and retained work.
// Identifiers are fingerprints. A disconnected consent must never be recreated.
export const mcpConnection = sqliteTable('web_planning_mcp_connection', {
  workspace_id: text('workspace_id').notNull(),
  user_hash: text('user_hash').notNull(),
  connection_id: text('connection_id').notNull(),
  client_hash: text('client_hash').notNull(),
  first_seen: integer('first_seen').notNull(),
  state: text('state').notNull(),
  version: integer('version').notNull(),
}, t => [
  primaryKey({columns: [t.workspace_id, t.user_hash, t.connection_id]}),
  check('web_planning_mcp_state', sql`${t.state} IN ('active','paused','disconnected')`),
  check('web_planning_mcp_version', sql`${t.version} BETWEEN 1 AND 9007199254740991`),
]);

// The deployment selects one finite default. Overrides are opt-in, tied to an
// enrolled principal and a named, validated policy in this same database.
export const betaPolicy=sqliteTable('web_planning_beta_policy',{
  profile:text('profile').primaryKey(),
  projects:integer('projects').notNull(), works:integer('works').notNull(),
  storage_bytes:integer('storage_bytes').notNull(), reserve_bytes:integer('reserve_bytes').notNull(),
  active_grants:integer('active_grants').notNull(), issued_grants:integer('issued_grants').notNull(),
  daily_projects:integer('daily_projects').notNull(), daily_works:integer('daily_works').notNull(),
},t=>[
  check('web_planning_beta_policy_bounds',sql`
    length(${t.profile}) BETWEEN 1 AND 64
    AND typeof(${t.projects})='integer' AND ${t.projects} BETWEEN 1 AND 100
    AND typeof(${t.works})='integer' AND ${t.works} BETWEEN 1 AND 4096
    AND typeof(${t.storage_bytes})='integer' AND ${t.storage_bytes} BETWEEN 1 AND 1073741824
    AND typeof(${t.reserve_bytes})='integer' AND ${t.reserve_bytes} BETWEEN 0 AND ${t.storage_bytes}-1
    AND typeof(${t.active_grants})='integer' AND ${t.active_grants} BETWEEN 1 AND 1024
    AND typeof(${t.issued_grants})='integer' AND ${t.issued_grants} BETWEEN 1 AND 16384
    AND typeof(${t.daily_projects})='integer' AND ${t.daily_projects} BETWEEN 1 AND 1024
    AND typeof(${t.daily_works})='integer' AND ${t.daily_works} BETWEEN 1 AND 16384`),
]);

export const betaDefault=sqliteTable('web_planning_beta_default',{
  singleton:integer('singleton').primaryKey(),
  profile:text('profile').notNull().references(()=>betaPolicy.profile),
},t=>[check('web_planning_beta_one_default',sql`${t.singleton}=1`)]);

export const betaOverride=sqliteTable('web_planning_beta_override',{
  workspace_id:text('workspace_id').notNull(), principal_hash:text('principal_hash').notNull(),
  profile:text('profile').notNull().references(()=>betaPolicy.profile),
},t=>[
  primaryKey({columns:[t.workspace_id,t.principal_hash]}),
  foreignKey({columns:[t.workspace_id,t.principal_hash],foreignColumns:[betaAuthor.workspace_id,betaAuthor.principal_hash]}),
]);

// Historical first/second assignments remain intact. An ownership or membership
// change must never silently transfer a portfolio or erase its archive flags.
export const betaPortfolio=sqliteTable('web_planning_beta_portfolio',{
  workspace_id:text('workspace_id').notNull(), project_id:text('project_id').notNull(),
  principal_hash:text('principal_hash').notNull(), initial_work_id:text('initial_work_id'),
  created_ms:integer('created_ms'), archived:integer('archived').notNull().default(0),
  lifecycle_version:integer('lifecycle_version').notNull().default(1),
  archive_epoch:integer('archive_epoch').notNull().default(0),
  stored_bytes:integer('stored_bytes').notNull().default(0),
},t=>[
  primaryKey({columns:[t.workspace_id,t.project_id]}),
  foreignKey({columns:[t.workspace_id,t.project_id],foreignColumns:[workspace.workspace_id,workspace.project_id]}),
  index('web_planning_portfolio_owner').on(t.workspace_id,t.principal_hash,t.project_id),
  check('web_planning_portfolio_values',sql`${t.archived} IN (0,1) AND ${t.lifecycle_version}>0 AND ${t.archive_epoch}>=0
    AND typeof(${t.stored_bytes})='integer' AND ${t.stored_bytes}>=0`),
]);

// A zero head retains the ID and creation clock after erasure. It carries no
// envelope, title, file content or recoverable copy of the deleted work.
export const betaWork=sqliteTable('web_planning_beta_work',{
  workspace_id:text('workspace_id').notNull(), project_id:text('project_id').notNull(),
  work_id:text('work_id').notNull(), created_ms:integer('created_ms'),
  archived:integer('archived').notNull().default(0),
  lifecycle_version:integer('lifecycle_version').notNull().default(1),
  head_revision:integer('head_revision').notNull(), recorded_at:text('recorded_at'),
  revision_bytes:integer('revision_bytes').notNull().default(0),
  file_bytes:integer('file_bytes').notNull().default(0),
},t=>[
  primaryKey({columns:[t.workspace_id,t.project_id,t.work_id]}),
  foreignKey({columns:[t.workspace_id,t.project_id],foreignColumns:[betaPortfolio.workspace_id,betaPortfolio.project_id]}),
  index('web_planning_beta_recent').on(t.workspace_id,t.project_id,sql`recorded_at DESC`,t.work_id)
    .where(sql`${t.head_revision}>0`),
  check('web_planning_beta_work_values',sql`${t.archived} IN (0,1) AND ${t.lifecycle_version}>0 AND ${t.head_revision}>=0
    AND typeof(${t.revision_bytes})='integer' AND ${t.revision_bytes}>=0
    AND typeof(${t.file_bytes})='integer' AND ${t.file_bytes}>=0`),
]);

export const betaIssuance=sqliteTable('web_planning_beta_issuance',{
  grant_id:text('grant_id').primaryKey().references(()=>participation.grant_id),
  workspace_id:text('workspace_id').notNull(), project_id:text('project_id').notNull(),
  issued_ms:integer('issued_ms'), disclosure_bytes:integer('disclosure_bytes').notNull(),
},t=>[
  foreignKey({columns:[t.workspace_id,t.project_id],foreignColumns:[betaPortfolio.workspace_id,betaPortfolio.project_id]}),
  index('web_planning_issuance_window').on(t.workspace_id,t.project_id,t.issued_ms),
  check('web_planning_disclosure_size',sql`typeof(${t.disclosure_bytes})='integer' AND ${t.disclosure_bytes}>0`),
]);

// Each event belongs to one exact application and retains its original
// participant + issuer-bound applicant hash even after eligibility changes.
export const agentResearch=sqliteTable('web_planning_agent_research',{
  workspace_id:text('workspace_id').notNull(),project_id:text('project_id').notNull(),
  publication_id:text('publication_id').notNull(),application_id:text('application_id').notNull(),
  version:integer('version').notNull(), operation_id:text('operation_id').notNull(),
  participant_id:text('participant_id').notNull(), applicant_hash:text('applicant_hash').notNull(),
  material_fingerprint:text('material_fingerprint').notNull(),
  kind:text('kind').notNull(), payload:text('payload').notNull(), payload_bytes:integer('payload_bytes').notNull(),
  operation_digest:text('operation_digest').notNull(), result_digest:text('result_digest'),
  recorded_at:text('recorded_at').notNull(),
},t=>[
  primaryKey({columns:[t.publication_id,t.application_id,t.version]}),
  foreignKey({columns:[t.publication_id,t.application_id],foreignColumns:[requestApplication.publication_id,requestApplication.application_id]}),
  unique('web_planning_agent_research_operation').on(t.publication_id,t.application_id,t.operation_id),
  unique('web_planning_agent_research_result').on(t.publication_id,t.result_digest),
  index('web_planning_agent_research_bytes').on(t.workspace_id,t.project_id,t.payload_bytes),
  check('web_planning_agent_research_event',sql`typeof(${t.version})='integer' AND ${t.version} BETWEEN 1 AND 20
    AND ${t.kind} IN ('allow','revoke','result','review','record_use','recheck')
    AND (${t.kind}='result')=(${t.result_digest} IS NOT NULL)
    AND json_valid(${t.payload}) AND json_extract(${t.payload},'$.kind') IS ${t.kind}
    AND ${t.payload_bytes}=length(CAST(${t.payload} AS BLOB)) AND ${t.payload_bytes} BETWEEN 1 AND 24576`),
]);

// Consent is tied to one public revision. Rotate the intake on every toggle,
// including close, so an old form cannot reopen it or send into a new intake.
export const noteIntake=sqliteTable('web_planning_note_intake',{
  workspace_id:text('workspace_id').notNull(), project_id:text('project_id').notNull(),
  listing_id:text('listing_id').notNull(),revision:integer('revision').notNull(),
  intake_id:text('intake_id').notNull(),enabled:integer('enabled').notNull(),
},t=>[
  primaryKey({columns:[t.workspace_id,t.project_id]}),
  foreignKey({columns:[t.workspace_id,t.project_id],foreignColumns:[projectListing.workspace_id,projectListing.project_id]}).onDelete('cascade'),
  check('web_planning_intake_consent',sql`${t.enabled} IN (0,1) AND ${t.revision}>0`),
]);

// Private correspondence is never a work revision, offer, grant or public event.
export const privateMessage=sqliteTable('web_planning_private_message',{
  workspace_id:text('workspace_id').notNull(),id:text('id').primaryKey(),
  sender_hash:text('sender_hash').notNull(),sender_kind:text('sender_kind').notNull(),operation_id:text('operation_id').notNull(),
  target:text('target').notNull(),reviewer_hash:text('reviewer_hash').notNull(),
  project_id:text('project_id'),listing_id:text('listing_id'),revision:integer('revision'),intake_id:text('intake_id'),
  listing_name:text('listing_name'),history_position:integer('history_position'),history_title:text('history_title'),
  body:text('body').notNull(),created_ms:integer('created_ms').notNull(),responses:text('responses').notNull().default('[]'),
  seen:integer('seen').notNull().default(0),
},t=>[
  unique('web_planning_private_operation').on(t.workspace_id,t.sender_hash,t.operation_id),
  index('web_planning_private_sent').on(t.workspace_id,t.sender_hash,t.created_ms,t.id),
  index('web_planning_private_inbox').on(t.workspace_id,t.target,t.reviewer_hash,t.project_id,t.created_ms,t.id),
  index('web_planning_private_window').on(t.workspace_id,t.created_ms),
  check('web_planning_private_route',sql`${t.sender_kind} IN ('email','agent') AND (
    (${t.target}='operator' AND ${t.project_id} IS NULL AND ${t.listing_id} IS NULL AND ${t.revision} IS NULL AND ${t.intake_id} IS NULL)
    OR (${t.target}='project' AND ${t.project_id} IS NOT NULL AND ${t.listing_id} IS NOT NULL AND ${t.revision} IS NOT NULL
      AND ${t.revision}>0 AND ${t.intake_id} IS NOT NULL))`),
  check('web_planning_private_anchor',sql`(${t.target}='project')=(${t.listing_name} IS NOT NULL)
    AND ((${t.history_position} IS NULL AND ${t.history_title} IS NULL) OR (${t.target}='project' AND ${t.history_position} IS NOT NULL
      AND ${t.history_position} BETWEEN 1 AND 16 AND ${t.history_title} IS NOT NULL))`),
  check('web_planning_private_text',sql`length(${t.body}) BETWEEN 1 AND 500 AND json_valid(${t.responses})
    AND json_type(${t.responses})='array' AND json_array_length(${t.responses})<=8 AND ${t.seen} BETWEEN 0 AND json_array_length(${t.responses})`),
]);

// Each decision appends the exact candidate it evaluated. An operation key
// belongs to its authenticated actor across proposals and archive snapshots.
export const newsLink=sqliteTable('web_planning_news_link',{
  workspace_id:text('workspace_id').notNull(),snapshot:text('snapshot').notNull(),
  id:text('id').notNull(),revision:integer('revision').notNull(),pair:text('pair').notNull(),
  proposer:text('proposer').notNull(),actor:text('actor').notNull(),
  operation_id:text('operation_id').notNull(),fingerprint:text('fingerprint').notNull(),
  action:text('action').notNull(),state:text('state').notNull(),
  candidate:text('candidate').notNull(),note:text('note').notNull(),created_ms:integer('created_ms').notNull(),
},t=>[
  primaryKey({columns:[t.workspace_id,t.id,t.revision]}),
  unique('web_planning_news_operation').on(t.workspace_id,t.actor,t.operation_id),
  index('web_planning_news_pair').on(t.workspace_id,t.snapshot,t.pair),
  index('web_planning_news_queue').on(t.workspace_id,t.snapshot,t.state,t.id),
  index('web_planning_news_sender').on(t.workspace_id,t.proposer,t.created_ms),
  index('web_planning_news_window').on(t.workspace_id,t.snapshot,t.created_ms),
  check('web_planning_news_event',sql`typeof(${t.revision})='integer' AND ${t.revision} BETWEEN 1 AND 24
    AND (${t.action}='submit')=(${t.revision}=1)
    AND ((${t.action} IN ('submit','revise') AND ${t.state}='pending')
      OR (${t.action}='recommend' AND ${t.state}='recommended')
      OR (${t.action}='reject' AND ${t.state}='rejected')
      OR (${t.action}='approve' AND ${t.state}='approved')
      OR (${t.action}='withdraw' AND ${t.state}='withdrawn'))`),
  check('web_planning_news_content',sql`json_valid(${t.candidate}) AND json_type(${t.candidate})='object'
    AND length(${t.note})<=800 AND typeof(${t.created_ms})='integer'`),
]);
