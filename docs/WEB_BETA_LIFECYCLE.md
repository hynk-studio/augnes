# Managing the Web beta portfolio

Use this procedure for the two-Worker installation with [migration
0022](../apps/web_planning/drizzle/0022_beta_lifecycle.sql) and schema 7.
The [registration pilot](../apps/web_planning/README.md#mailbox-free-agent-offer-pilot)
also needs [migration 0023](../apps/web_planning/drizzle/0023_agent_connection.sql).
For bounded agent intake include [0024](../apps/web_planning/drizzle/0024_agent_intake.sql).
For [independent agent projects](AGENT_PROJECTS.md) include
[0026](../apps/web_planning/drizzle/0026_agent_owner.sql).
A credential maintenance window requires [0027](../apps/web_planning/drizzle/0027_agent_control.sql)
and the [control procedure](AGENT_CONTROL.md).
For [private project transfers](AGENT_PROJECT_SUCCESSION.md) also include
[0028](../apps/web_planning/drizzle/0028_agent_succession.sql).
For [private correspondence](../apps/web_planning/README.md#private-project-notes-and-operator-suggestions)
include [0029](../apps/web_planning/drizzle/0029_private_conversations.sql).
For text contributions include [0025](../apps/web_planning/drizzle/0025_agent_research.sql).
Check the actual installation before describing availability. Building or
testing this source does not change the public service. See [Keeping work over
time](../apps/web_planning/README.md#keeping-work-over-time) for the user flow
and [capacity planning](WEB_BETA_CAPACITY.md) for measurements and limits.

## Policy and ownership

The public Worker admits project owners only when enrollment is explicitly
open with a valid `BETA_AUTHOR_LIMIT`. Keep the cohort at **10**, counting
existing members. Pausing intake leaves existing memberships and authorized
participation intact. Anonymous reading, applications, file returns and
shared-work participation spend no owner seat. A removed membership with a
retained portfolio requires explicit reconciliation before any reinstatement.
Regular sign-up cannot reattach its prior links. Even an intentional
removal with a retained portfolio stops reconciliation of the copy until
the operator can verify its disposition against the membership record.
Never grant a seat to clear a discrepancy.

| Resource | Standard policy | Counting rule |
| --- | ---: | --- |
| Active projects | 5 | One per active beta project, including its initial work |
| Additional active works | 64 | Shared across all active projects, excluding each project's original work |
| Retained content | 24 MiB Free or 128 MiB Paid | Includes archives and 1 MiB reserved within the ceiling for eligible completion |
| Live file grants | 16 | Unexpired, unrevoked grants to work that still exists |
| New file grants | 64 in 30 days | Named invitations and grants issued on approval |
| Project starts | 20 in 24 hours | Every committed new portfolio entry |
| Additional work starts | 256 in 24 hours | Every committed new additional work, including those subsequently erased |

The two rolling creation limits allow four turnovers of the standard active
set per day. They bound the accumulation of empty projects, erasure markers
and repeated setup costs. Reassess them using [observed traffic and churn](WEB_BETA_CAPACITY.md).
Edits, retries, archiving and reactivation cost no starts. There is no
separate agent multiplier. Check the approved scope, identity and grant of
each browser, CLI, MCP or WebMCP action. Only existing supported routes
are available to each client. The public account MCP tool remains read-only.
The application of a quota conveys no authority to act.

An enrolled member may also have private-ingress access. Opening a beta
project privately reaches the same project and meter. An independently
admitted private project, an older non-beta mapping and the installed
owner workspace keep their existing audience. Creating a project through
the private-only entry does not publish it to the beta portfolio.

### What counts

- The owner key is the workspace and verified principal. The SQL policy
  tables, selected by `web_planning_beta_limits`, supply both the readout and
  transactional checks. There is one portfolio relation for all counts.
  `beta_author` and `beta_second_project` retain the historical primary,
  used second and unused second assignments. Do not issue new second slots.
- The workspace creation key and the request key of the original first
  revision identify the automatic work. Migration preserves a null origin
  only when there is evidence of erasure. It does not guess from the
  current continuing plan. Each subsequent new project binds its initial
  ID, owner, creation fingerprint and first revision in one batch. The
  original key reconciles a lost response. Changing the plan or erasing
  its first work never allocates another free work.
- New starts and issuances use server-side SQLite milliseconds. Count a
  record until its timestamp plus the window, excluding that exact boundary.
  A grant expires at its expiry time. Pre-migration times that are unknown
  stay null. Surviving grants count as live immediately. New issuance and
  creation windows begin with recorded activity after migration. Historical
  revocations and later expiry never remove recorded issuance.
- Charge the UTF-8 bytes of each stored revision envelope and grant
  disclosure. Include requests, attributed returns, outputs, judgments
  and feedback recorded in those envelopes. A file contributes the BLOB
  length or the actual length of its stored base64 parts. The latter is
  `4 × ceil(bytes / 3)` for aligned slices. One header per work and digest
  charges a body once, including reuse under another name. A new revision
  still costs its envelope. A copy in another work stores another body.
- From 0025, charge the canonical UTF-8 JSON payload of each stored agent
  research event to the requesting project. Count permission, revocation,
  results, decisions, use reports and rechecks, including rejected results.
  Withdrawing an offer leaves the evidence and its charge intact.
- Keep the existing per-work operation budgets of 1,024 history rows and
  1,400,000 bytes for the envelope array, ordinary file history of 1 MiB,
  exchange history of 8 MiB and 1,024 unique file bodies after 0021.
  Individual request, selection, file and export limits still apply.
  [Draft capacity](../apps/web_planning/src/capacity.ts) checks the work
  format. Final admission also checks current member usage in D1.
- The member meter excludes SQLite pages and indexes, administrative keys,
  work and project markers, timestamps, listings, applications, continuation
  permissions, mandate state and connection records. Monitor these as
  physical storage even after erasure. Retained disclosures still count.
  D1 may retain freed pages. Never promise physical reclamation or retention
  time based solely on the member meter.

### Behavior at capacity

Active, issuance and storage limits are independent. Lowering a limit does
not rewrite records, remove rights, retire earlier grants or block operations
that do not increase that resource. Owner reads and exports, revocations and
original outcome checks remain available under normal access and provider
availability. Keep the original request key and local draft until the result
is known. An unobserved result is not a failed save.

The meter uses ordinary capacity for advance guidance at 80%, 95% and full.
For storage this is total minus the completion allowance. The absolute cap
includes the allowance. Only an attributed participant return or the owner's
return judgment or reassessment can draw on the reserve, including eligible
new output bodies. It is shared across outstanding requests. It cannot
guarantee a large return or make a provider accept a write. A durable delivery
mandate that encounters a confirmed capacity refusal stays pending with
its identity, reason and revocation details. Check that same mandate before
trying another delivery. Keep normal publisher, grant and artifact checks.

If ordinary room is low, stop issuing avoidable requests. Preserve work and
unfinished drafts. Inspect the complete export, reduce the next selection
or request an authorized increase. Archiving frees only active slots. Erasing
work is an explicit irreversible action that leaves a permanent ID marker.
Only actually removed payload is deducted. No automated deletion, compaction
of user history or replacement by summaries is part of this policy.

## Project and work lifecycle

The project chooser accepts a literal name filter `q`, an optional
`state=active|archived` and a per-result cursor. Work pages can also select
a state. An omitted state includes both. The account overview and project
chooser return owner usage. A missing readout means unavailable. It never
means unlimited. The latest saved work uses indexed work heads across the
project. It is independent of the designated plan and may be archived.
Reading the plan and inspecting a historical citation never advances either.

| Operation | Scope and conditions |
| --- | --- |
| Select continuing plan | Owner POST to `/api/project/continuation` with project scope, active work ID, exact expected head and observed project version. The latest activity and first-work identity do not move. |
| Archive or reopen one work | Owner POST to `/api/work/{id}/archive` with project scope, target `archived`, exact expected head and lifecycle version. A project transition invalidates earlier work versions. |
| Archive or reopen a project | Owner POST to `/api/projects/{id}/archive` with account CSRF, target `archived` and expected project version. No project header or participant grant can substitute for the account session. |

Project scope includes the workspace and project IDs. Each mutation uses the
ordinary owner session and CSRF checks. A changed head or lifecycle requires
a fresh observation. Recheck a lost response against the current state. The
same transition cannot claim a second slot. A project archive leaves individual
flags in place. A separately archived work remains archived on reopening. To
fit a smaller policy, keep additional items individually archived while the
parent is archived. Reopen the project before reopening those items. Both
project and additional-work deficits are computed on refusal.

Before archiving, resolve uncertain saves in their originating editor or
client. The server cannot observe an unsent local draft. A committed change
wins or loses against the same conditional transition. A later stale write
cannot change archived content. Keep drafts available for recovery.

| Outstanding condition | Required disposition |
| --- | --- |
| Listed project | Withdraw the listing before archiving the project. |
| Live file invitation or shared-work access | Finish the obligation and explicitly revoke access where appropriate, or wait for expiry. |
| Published request or pending offer | Resolve the offer or withdraw the call with its existing invalidation behavior. Closing intake alone leaves the publication live. |
| Pending delegated publication | Confirm delivery or explicitly revoke it, or wait for expiry. Both the source and destination are protected. |
| Returned artifact without an owner disposition | Record a separate judgment for every item. An explicit deferral retains the outstanding next step in the saved record. |
| Unshared private request with no external commitment | It can be archived as history. It grants no participant right. |

Archiving publishes nothing and silently resolves no obligations. Reopening
does not renew a grant, mandate or call, or change a past decision. Rechecks
of previously saved requests use their original identity.

## Changing a policy

Use a separately authorized, private D1 operator session. Record the target
database, workspace, current profile, proposed changes, physical headroom,
expected affected rows, approver and rollback value. Do not enter addresses
or authorization material into published logs. Run a readback and rehearse on
a copy first. These parameterized examples describe the management interface.
They do not authorize a live change.

The migration seeds `free` and `paid` and selects `free` pending verification
of the actual plan. A missing default fails closed, including when a member
has an override. Inspect effective usage with the same resolved key the
verified account uses.

```sql
SELECT d.profile AS default_profile, o.profile AS exception_profile, u.*
FROM web_planning_beta_default d
JOIN web_planning_beta_usage u ON d.singleton=1
LEFT JOIN web_planning_beta_override o USING(workspace_id,principal_hash)
WHERE u.workspace_id=?1 AND u.principal_hash=?2;

UPDATE web_planning_beta_default
SET profile=?1
WHERE singleton=1 AND profile=?2;
```

For a default switch, bind the approved new profile and the previously
observed profile. Verify one row changed and re-read it. A mismatch or a
missing usage row requires diagnosis. Prefer a distinct profile to editing
limits shared by unrelated members. The following are **synthetic examples**
for a research allocation (10 projects, 128 works, 256 MiB) or an operator
allocation (20, 256, 512 MiB). Each leaves the standard sharing and short-term
controls in place. Re-evaluate those independently. They do not create any
additional role, permission or billing entitlement.

```sql
INSERT INTO web_planning_beta_policy
(profile,projects,works,storage_bytes,reserve_bytes,active_grants,issued_grants,daily_projects,daily_works)
SELECT ?1,?2,?3,?4*1048576,reserve_bytes,active_grants,issued_grants,daily_projects,daily_works
FROM web_planning_beta_policy WHERE profile='paid';

INSERT INTO web_planning_beta_override(workspace_id,principal_hash,profile)
SELECT workspace_id,principal_hash,?3 FROM web_planning_beta_author
WHERE workspace_id=?1 AND principal_hash=?2;

UPDATE web_planning_beta_override SET profile=?3
WHERE workspace_id=?1 AND principal_hash=?2 AND profile=?4;

DELETE FROM web_planning_beta_override
WHERE workspace_id=?1 AND principal_hash=?2 AND profile=?3;
```

Choose the one relevant assignment statement after creating or confirming
the profile. For the first statement bind name, projects, additional works
and whole MiB. For the remaining statements bind workspace, verified member
hash and requested profile, plus the observed old profile when replacing it.
Removing an approved exception restores the current default. Check effective
limits and retained usage before and after. No account needs new code or
a new slot table. A policy change never opens enrollment.

## Upgrade and release boundary

1. Confirm the exact deployment, both compatible Worker bundles, approved
   SQL and target database. Keep all public exposure, sign-in and access
   settings unchanged. Check the real billing plan, other consumers,
   physical size, observed daily peaks, headroom for growth and a viable
   restore destination. Review provider limits on statements, duration,
   CPU and database size before a larger backfill.
2. Stop new admission and quiesce **both** writers, including assistant
   routes and pending publications. Resolve unknown outcomes with the old
   readers first. Capture a verified checkpoint, ledger, table and schema
   digests, active scopes, original-work identification and existing
   assignment history. Include deliberately erased IDs, all file parts and
   post-checkpoint change tracking. Preserve the previous binaries.
3. On a complete 0000–0021 ledger with sole marker 6, rehearse 0022 first.
   Reject unknown prior assignments, mismatched owners or incomplete input.
   The migration replaces the legacy lifetime triggers, derives work heads
   and exact retained bytes, preserves old rows and changes the marker last.
   Check the ordered ledger through 0022, sole marker 7, SQL definitions
   against the reviewed migration, supporting indexes and triggers,
   `PRAGMA quick_check`, `PRAGMA foreign_key_check`, and the full audit below.
   For an older coherent ledger see the [existing migration owner](../apps/web_planning/README.md#direct-cloudflare-adapter-1356).
4. Confirm pre-existing table content hashes with only the schema marker
   expected to change. Verify all migrated memberships and both used and
   unused second assignments. Compare policy, usage, exact work references,
   original downloads, access, revocations, active calls and applications
   before enabling both compatible Workers. Recheck time-dependent counts
   at one instant or explicitly reconcile transitions through expiry.
5. On a coherent 0022 ledger, rehearse 0023 while the writers are still
   quiescent. It adds a workspace-local binding for each distinct existing
   agent login and records the participant ID on its existing offers. The
   marker stays at 7. Compare all pre-existing columns by digest. Verify a
   null agent ID on email offers and an exact participant match for each
   registered offer. Check for missing or duplicate bindings and reopen the
   original offers with the selected registration on an isolated copy. Capture
   the resulting IDs in the next checkpoint. An older Worker does not maintain
   these bindings. Keep registration access off during rollback or mixed versions.
6. The current artifact also includes 0024. Rehearse the two added columns
   as described [below](#operating-bounded-agent-intake) even if intake will
   remain disabled. Compare bindings, counters and original offers on restore.
7. On 0024, rehearse 0025 with writers paused. Verify the empty research
   table, its foreign key, indexes, byte trigger and replacement
   `web_planning_beta_inventory` view. The view must include the sum of
   research payload bytes. Marker 7 and all existing data digests must
   remain unchanged. Verify one nonempty restore as described below.
8. Rehearse 0026 and 0027 with registration access off. Verify the seat
   and participant foreign keys. Compare old columns by digest. Existing
   connections start at control version zero. Existing offers have no
   additional registration. Check the control journal, both indexes and
   a nonempty standby restore before allowing a change. Rehearse 0028
   offline and verify unchanged authority before enabling new transfers.
   Restore both seats and a completed transfer into another database.
   Check that only the recipient can reopen the project. Original creation
   replay by the former owner must never allocate another project.
9. On 0028, with both writers stopped, rehearse 0029. Verify marker 7,
   the two empty tables, listing foreign key and four new message indexes.
   Compare existing digests and restore a nonempty conversation. Reconcile
   closed intake, withdrawn listings, later replies and acknowledgments
   since the checkpoint before enabling either ingress. When the original
   consent cannot be confirmed, leave correspondence off.
10. A release requires its own authorization. Start with enrollment paused.
   Confirm each ingress, private/public isolation, actual email and assistant
   access, capacity refusals, recovery and monitoring on the intended host
   before considering a separate opening decision. The pre-0022 Worker
   rejects schema 7. Never point it at that database as a code-only rollback.

## Operating bounded agent intake

This option requires the same recipient, verified-email application
configuration and issuer as the [selected registration](../apps/web_planning/README.md#mailbox-free-agent-offer-pilot).
It additionally requires the ordered ledger through
[0024](../apps/web_planning/drizzle/0024_agent_intake.sql). An issuer may
create an identity even if Augnes refuses to admit it. Check
[provider support and trust-level scopes](https://workos.com/docs/authkit/agent-registration)
and the tenant's charges first. Keep the route off if the incremental
cost or provider-side limit is unknown.

1. Back up and rehearse the upgrade with writes stopped. Compare every prior
   binding and offer, including connections that have no offer. Each new
   counter starts at zero with an empty UTC day. Use a single compatible writer.
2. On the intended recipient, leave both agent policies unset to disable the
   route. Set only `BETA_AGENT_REGISTRATION` for one selected registration.
   For a bounded group set only `BETA_AGENT_INTAKE` to a JSON string like the
   example below. Use the exact HTTPS `WORKOS_AGENT_ISSUER`. Never put a
   credential into these fields.
3. Choose a currently published **request ID**. Check its intended audience,
   terms, accepting status and expiry. A normal visitor should be able to
   find it in the directory without signing in. Check both the public HTML
   and JSON and the [connection catalogue](HOST_INTEGRATIONS.md#connection-selection-contract).
   Confirm a test registration can reopen its response before increasing limits.

```json
{
  "mode": "open",
  "publications": ["fb3a9198-1f8d-4644-9a9b-6c55c930605e"],
  "max_participants": 5,
  "daily_calls": 100,
  "daily_calls_per_participant": 25,
  "suspended": []
}
```

The example starts with one task and five places to bound the number of
new records during a small trial. The 100-call UTC pool allows four full
25-call sessions or a lighter load across five participants. Size the pool
from measured calls per completed exchange. Keep room for status checks.
Every retained workspace binding counts, including dormant ones, earlier
selected registrations and connections with no offer. Lowering the cap
limits new connections without deleting identities. Each publication still
accepts up to 25 offers over its lifetime, one per principal. A participant
can have up to five pending offers and the bounded route caps its lifetime
offers at 25. A proposal holds up to 500 characters. No beta author slot,
file grant or execution allowance is created.

The parser accepts up to 25 distinct request UUIDs, 100 retained participants,
100 suspended registration IDs and 10,000 calls per UTC day. Limits must
be positive integers. The participant limit cannot exceed the total.
The request list and lifetime offer cap use the existing size of a single
application queue. Limiting the group to 100 bounds the workspace scan on
each accepted call. At those ceilings a new workspace using only this policy
can retain 100 connections and 2,500 agent offers across successive lists.
10,000 calls would allow 100 authenticated calls per place per day.
These are engineering ceilings. Choose smaller rollout values based on
actual usage and the remaining budget. A selected registration operates
outside the group budget. Switching modes preserves history and counters.
For daily reconciliation use aggregate counts in the correct workspace.

```sql
SELECT count(*) AS retained,
       count(*) FILTER (WHERE call_day=date('now')) AS active_today,
       coalesce(sum(calls) FILTER (WHERE call_day=date('now')),0) AS charged_today
FROM web_planning_agent_connection WHERE workspace_id=?;
```

Each admitted lookup or submission, including a replay or a later application
conflict, costs one call. Counts reset lazily on the next UTC day's first use.
Anonymous provider registrations, invalid requests, failed admission and
attempts over the limit can consume outside resources without a charged call.
Set issuer-side and edge limits separately. A pause affects new places.
For a traffic or billing incident, stop intake and restrict the site and
issuer as needed before resuming bounded reads.

| Action | Effect after the configuration reaches the Worker |
| --- | --- |
| Set `mode` to `paused` | Refuse first connections. Existing participants can use eligible requests. |
| Remove a request or close application intake | Stop new offers there. Existing participants retain their own response history. |
| Set `mode` to `read_only` | Preserve lookup and stop new admissions, offers and agent withdrawals. Use `paused` with an empty list to retain withdrawal. |
| Add an ID to `suspended` | Stop that registration's access. Keep the issuer, participant mapping and prior records. Remove the ID only after verifying the relationship. |
| Disable the policy | Stop authenticated agent calls, including recovery. Keep public reads, owner review and ordinary email access separate. |

A dormant registration retains its place and history. Pending applications
still expire in at most seven days. Normally renew the same registration.
Only a [confirmed credential change](AGENT_CONTROL.md) replaces the active
binding. Verify the same participant and the approved current issuer and
registration. Historical attribution can have null authentication after
replacement. To stop one connection, suspend it at the site
and use the issuer's revocation procedure as applicable. Local verification
alone cannot observe an issuer revocation before a signed token expires.
An agent can also withdraw its own pending offer after application intake
closes. An owner can separately decline a pending offer or revoke the brief.

After a restore, keep intake off until the latest suspension list, current UTC
usage, connections, authorship and pending operations have been reconciled.
If same-day usage is uncertain, wait for the next UTC day before restoring
the metered route. Resume read-only first. A token refresh cannot repair a
missing identity. Never register a replacement based on a model or name.

### What to measure before expanding

Keep a daily aggregate by installation and mode. Do not log token values,
renewal material, private text or raw authorization headers.

- **Issuer** — measure attempts, successful registrations, active identities,
  assertion renewals, access-token exchanges, verification key requests,
  refusals and revocation latency. Check the invoice and the tenant's actual
  units, included quantities and minimums against [WorkOS pricing](https://workos.com/pricing).
  An existing user allowance does not establish the cost of agent registration.
- **Recipient** — count incoming requests by operation and response class,
  including public reads, invalid calls and throttles. Record total CPU ms,
  peak request rate and failures. Compare with [Workers usage](https://developers.cloudflare.com/workers/platform/pricing/).
  The authenticated counter cannot bound traffic before admission. Set
  independent traffic and provider limits before exposure.
- **Database** — record D1 rows read and written, indexes, peak storage,
  backup growth, unique connections, offers and retained bytes by day.
  Use [D1 usage](https://developers.cloudflare.com/d1/platform/pricing/) for
  billed units. Local SQLite bytes and elapsed time only characterize a fixture.
  Take a daily reading before rollover. Connection counters keep one current
  day per registration and do not constitute a billing ledger.
- **Decision** — estimate the full monthly bill from existing spend plus
  incremental issuer, compute, storage, traffic and host charges after shared
  allowances, tax and currency conversion. Compare normal and burst usage
  with the approved cap. Reduce admission or pause before an overrun.
  Mark an unpriced component unknown. Never substitute zero for missing data.

## Operating public research

The [research route](AGENT_RESEARCH.md) is off by default. The selected
registration works independently of group intake. Both routes use the same
owner, existing publication, verified-email application mode and shared D1.

1. Verify the complete 0025 inventory, including both Workers' compatible
   meters. Check the resource audience, unclaimed token, renewal and issuance
   of both `augnes:offer` and `augnes:contribute` with the provider. Confirm
   entitlement, incremental costs and quotas before any hosted trial.
2. On a separately authorized installation set
   `BETA_AGENT_RESEARCH=public-review-v1` on the recipient handling the
   application and the owner's review page. Keep enrollment independently
   controlled. Start with a selected registration and an owner-published
   request. Check a fresh lookup, one permitted result, feedback, revocation,
   replay and recovery before considering a wider list.
3. For a routine pause close intake on the request. This prevents a new
   permission. Existing unused permissions can finish until revoked, the
   offer ends or the request becomes unavailable. The owner can revoke a
   permission or decline a pending offer. Group mode `paused` stops new
   bindings only. Removing the request from the group list also blocks
   submission. Group mode `read_only` suspends agent writes. The owner can
   still close work and share decisions within the portfolio budget.
4. Unset the research flag to stop the research route including reads.
   Existing offer-only operations use their own policy. For maintenance
   quiesce both Workers and all other writers. Restore the same flag and
   bindings only after reconciling data, usage, permissions and decisions.
   A missing research meter suppresses writes and can still allow existing
   history reads. Check the full schema before resuming.

An offer lasts at most seven days, bounded by the public request. A participant
can submit three results on it, each with a new permission. This permits an
initial review, a correction and another check. The 20-event ceiling leaves
room for reviews, revocations, rechecks and use reports while bounding the
history fetched per offer. Permission needs at least three remaining events.
Requests are limited to 32 KiB, each canonical payload to 24 KiB. Thus one
offer can add at most 480 KiB of metered JSON before portfolio limits.
These ceilings live in the [research contract](../apps/web_planning/src/agent-research-contract.ts)
and [schema](../apps/web_planning/db/schema.ts). Changing a persisted bound
requires a reviewed migration and a restore rehearsal. For ordinary adjustment
use the intake, publication, membership and portfolio controls first.

Allowing work requires room for two full payloads above the completion
reserve. A result or recheck requires one. There is no prepaid allocation.
The committing write rechecks current usage. Reviews, revocations and use
reports can draw on the completion reserve up to the actual storage limit.
Count these events alongside the [issuer, compute and storage measurements](#what-to-measure-before-expanding).
In the intended workspace compare the daily retained additions with the
physical D1 size, rows read and written, Worker CPU and the provider invoice.
The query contains no review text or registration identifiers.

```sql
SELECT substr(recorded_at,1,10) AS utc_day, kind,
       count(*) AS events, sum(payload_bytes) AS retained_bytes
FROM web_planning_agent_research
WHERE workspace_id=?1 AND recorded_at>=?2 AND recorded_at<?3
GROUP BY utc_day,kind;
```

## Backup and recovery

In the [local key exercise](AGENT_KEYS.md#change-a-key-or-restore-a-checkpoint),
retain the protected designation and role checkpoint separately. Restore the
application records below with key access disabled. Drain outstanding proofs
before provisioning an empty exchange store. Never replay a token backup.

Preserve the provider checkpoint and protected original independently of
portable exports. Exports carry evidence and history without live membership
or grants. Keep target traffic off until full readback and reconciliation.
An older checkpoint on its own can lose saves and reinstate withdrawn access.

For an isolated ordered import, start with a fresh, empty application database
with the same migrations, provider-owned ledger and schema. Verify the target
identity, zero workspaces and no live users. Retain the source's profiles and
replace only the newly initialized target's default and policy seed rows
(default first). Prefer an exact native checkpoint restore when available.
The SQL groups below use the `web_planning_` prefix. Load the raw histories
**before** enrollment so replay cannot issue current grants, invent times or
recharge member storage.

| Order | Contents |
| --- | --- |
| 1 | `workspace`, `mcp_connection`, `agent_connection` (from 0023, including both UTC fields from 0024 and control version from 0027), `agent_control` (from 0027) |
| 2 | `revision`, `erased`, `participation`, `continuation`, `public_request`, `project_listing` |
| 2a | `file` then `file_part`, preserving BLOBs, null headers, order and encoded bytes |
| 3 | `intake_event`, `request_application`, `agent_research` (from 0025), `return_publication`, `beta_author`, `beta_policy` |
| 4 | `agent_owner` (from 0026), `beta_second_project`, `beta_default`, `beta_override`, `beta_portfolio` |
| 5 | `beta_work`, `beta_issuance`, `agent_succession` (from 0028), `note_intake` and `private_message` (from 0029) |

Insert accepted transfers only after restoring both owner bindings and
the stored project assignments. Never reissue a transfer decision to
repair an owner. Verify each receipt, including the original creation key,
both registrations and the original revision, before rebuilding counters.
The recipient holds retained storage. The prior owner can hold an empty
seat with a verified release. The bounded journal is service metadata.

Load research events after their offers and before the saved portfolio
totals. This order avoids charging imported events twice. Restore the exact
application, participant, source, operation and result digests. Compare
per-table hashes before opening access.

The [isolated round trip](../scripts/test-web-planning-beta-recovery.mjs)
uses local Wrangler data-only exports for groups 1–5 and bound D1 values
for group 2a. Check every statement against the [D1 limits](https://developers.cloudflare.com/d1/platform/limits/).
A hex BLOB, encoded part or long envelope can exceed the 100,000-byte SQL
limit. Use a verified native restore or bound data transfer for such rows.
Never split SQL text inside values. The local fixture does not certify a
hosted import. See [Cloudflare import and export](https://developers.cloudflare.com/d1/best-practices/import-export-data/).

After content and schema comparison, use the [offline reconciliation
module](../scripts/web-planning-beta-reconcile.mjs) with the verified,
quiesced binding and the repository's TypeScript loader. `auditBetaUsage(db)`
returns counts only. Expect one ready row, equal owner and measured counts
and zero discrepancies. `rebuildBetaUsage(db)` first validates lineage,
history chains, research events and attribution, disclosures and complete bodies using the application's
readers. On a separately approved copy it repairs derived heads, times
of head revisions and byte totals only, then repeats the audit. Check
source and destination inventories and hashes independently. Missing
projects, lifecycle records, files, original times or changed decisions
require the authoritative source. Do not fabricate replacement history or
derive creation time from a mutable head. Read no body in a normal usage
query.

Reconcile **all** changes after the checkpoint, including saves, erasures,
continuing-plan selections, archive versions, overrides, sign-in permissions,
agent bindings, MCP pauses and disconnects, expiry, invitation revocations,
withdrawn listings, offers, research permissions, consent, results, owner
decisions, rechecks, reported use and publication receipts. Reapply only verified
missing changes in order against their exact predecessors. Compare hashes,
meter totals, role-specific reads and grant outcomes again. Keep MCP and
agent access disabled until their respective records and current admission
are reconciled. Restore the exact connection keys and participant IDs,
including those without offers. Regenerating a lost ID would change attribution.
A restored binding alone cannot admit a registration. If the target cannot
preserve a newer record, keep writers stopped and recover forward with
compatible code. A return to the older schema and binaries requires a
separate verified recovery point with **no** lost subsequent changes and no restored access. Do not
drop tables or change the version marker to simulate compatibility.
