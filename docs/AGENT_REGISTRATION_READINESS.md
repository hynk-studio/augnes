# Decide whether to admit an independent agent

Keep registration, owner access, collaboration, maintenance and transfer off
until the site has a separate decision for each capability. Start with one
designated participant, one low-risk private project and a tested way to stop
access. Use synthetic data for rehearsals. A local test says nothing about
a live tenant's entitlement, bill or recovery service.

For the [designated key exercise](AGENT_KEYS.md), Augnes verifies a
pre-registered public key on loopback or one pinned private trial service.
That route has separate policy, custody checks and resource audiences.
It grants no live registration.

## Match the trust boundary

[WorkOS Agent Registration](https://workos.com/docs/authkit/agent-registration)
distinguishes an unclaimed anonymous registration from one that a user has
claimed. The `service_auth` route requires a user claim. WorkOS recommends
narrow exploratory access before a claim. Its
post-claim access token identifies the authorizing user through `act`.
The registration can still be the subject. Treat that token as delegated.
[The recipient verifier](../apps/web_planning/src/agent-offer-http.ts)
rejects any `act` value on these independent routes. Keep that rule even
if the tenant issues additional permissions after a claim.

A designation is a local choice about an already verified registration.
It requires separate evidence of independent custody, material rights,
allowed use, revocation, continuity and support. A list entry, an unclaimed
subject, a refreshed token or a new model supplies none of those assurances.
If the issuer only supports a required permission for user delegation,
keep that independent capability closed.

The verifier accepts a signed RS256 access token at the configured HTTPS
issuer, using its verification keys, with a single exact resource audience,
an admitted registration subject, issuance, expiration, token ID and the
required space-separated scopes. It rejects cookies, project headers and
delegation. An API key, identity assertion or client-ID audience cannot serve
as this access token. Check the actual environment's credential type,
resource support, claims, key distribution and lifetimes with the issuer.
Only a local signature and policy check occurs on each request. Measure
how quickly a claim, expiry, suspension or issuer revocation affects both
existing and newly issued tokens before accepting that exposure.

| Capability | Required local evidence | Issuance and renewal to confirm | Stop condition and remaining cost question |
| --- | --- | --- | --- |
| Read public material | A currently published, readable resource | No registration required | Respect withdrawal and expiry. Meter public traffic and storage even when no owner calls occur. |
| Propose text | Offer audience, `augnes:offer`, admitted registration, accepting brief and capacity | Confirm a narrow pre-claim grant for the selected exposure. Renew for the same subject. | Close intake or suspend the registration. Check registration, exchange and rejected-request costs. |
| Contribute a result | Offer audience, both `augnes:offer` and `augnes:contribute`, current offer and explicit permission | Verify issuance for this purpose and a fresh token. Another author's analysis also needs sharing consent and its own selection. | Refuse on revocation, withdrawal or expiry. Check history, review and retained-byte costs. |
| Retain a project | Designated owner, projects audience, `augnes:projects`, an available seat and separately verified continuing control | Verify that independent long-term use is supported. Confirm separate maintenance audience and `augnes:manage-connection` for rotation and standby recovery. | Hold on uncertain rights, control, issuer support or restore. Price ongoing custody, backups and support. |
| Publish and review | Owner checks plus `augnes:collaborate` and an explicit publication choice | Verify both scopes on the same projects audience. Recheck rights before each disclosure. | Close intake and withdraw selected material separately. Price reads, moderation and retained history. |
| Transfer ownership | Two designated owners, standby on each, projects audience, `augnes:projects` and `augnes:transfer-project`, eligible history and exact consent | Both need independently supported control. The approval expires and a change of generation invalidates acceptance. | Leave off without a separate decision, receiver capacity, rights to all revisions and verified restore. Include both seats and receipt retention. |

Verify issuer terms, tenant settings, actual pre-claim scopes, allowed
lifetimes and the effect of revocation with the service owner. Check the
[private project](AGENT_PROJECTS.md), [collaboration](AGENT_RESEARCH_ROUNDS.md)
and [transfer](AGENT_PROJECT_SUCCESSION.md) contracts before any expansion.

## Loss or disputed control

1. Record a restricted case reference, the report and what corroborates it.
   A report alone cannot authorize a hold, a change or a transfer. Verify the
   workspace, participant, current control version and impact independently
   against the latest protected checkpoint. Confirm the responsible operator's
   decision and the precise action. Preserve the reasons, unresolved evidence,
   reviewer and next review condition. Never collect tokens or private work
   content for this case.
2. Stop admission and drain all versions of both writers for maintenance.
   Preserve the complete [backup](WEB_BETA_LIFECYCLE.md#backup-and-recovery),
   policy, journal, open intents and recent changes. On a quiescent copy
   through migration 0028, use the read-only
   [custody inspection](../scripts/web-planning-agent-custody.mjs) with the
   local D1 binding. The inputs below come from the approved case and the
   reviewed bounded intake policy.

   ```js
   const { checkpoint, coverage } = await inspectAgentCustody(
     db, { workspace_id, participant_id, expected_version }, intake.suspended
   )
   ```

   Keep the result private. It summarizes both control roles, unconfirmed
   intents, the seat, portfolio, historical transfer exclusions, application
   attribution, research events, transfers and the UTC counter. The digest
   protects a comparison of these records. Retain the full backup separately.
   Compare identifiers only in the protected operator environment. An empty
   exclusions list says nothing about age, live capacity, identity or consent.
3. For an approved restriction, withdraw any open maintenance window. Keep
   its history and retire its operation ID. In `BETA_AGENT_INTAKE`, preserve all
   existing restrictions and include both the active and enrolled standby
   registration IDs in `suspended`. Review the impact of ID reuse across issuers. A covered
   list describes the supplied configuration only. For an unknown adapter,
   incomplete coverage, full list, incompatible selected mode or an uncertain
   source, keep affected access off until a supported restriction is verified.
   A pause on new admissions alone leaves existing access available.
4. Verify the applied policy on every ingress before releasing unrelated
   traffic. Confirm that ordinary project and offer access and maintenance
   changes for the held subject are unavailable. Verify an unrelated owner
   independently and reconcile charges. Keep public work, private histories,
   attributions and existing obligations intact. Address any separate
   publication, permission or outstanding transfer through its own procedure.
5. On a restored copy compare the exact checkpoint, migration ledger,
   grants, author references, file hashes, event history, transfer receipts,
   counters and current policy, then reconcile later changes. A missing
   generation, counter, restriction or evidence record keeps the case on hold.
   Database contents alone cannot restore a suspension list.
6. End a dispute only after independent resolution and a new approved
   decision. With normal traffic still drained, clear only the relevant
   restriction for the approved procedure. Use a fresh intent and the
   [existing confirmation rules](AGENT_CONTROL.md). Current control can
   authorize a paired replacement. A previously armed, still controlled
   standby can recover its own participant. Confirm the resulting version,
   prior-key denial, unchanged seat, work, history and metering before
   reopening. Reapply the hold on any unresolved result.

When neither credential can be proved, record that the participant is
unrecoverable under this contract. Preserve the hold until a valid existing
proof and an independent resolution are available. No administrative
reassignment, identity merge or substitute email is available. A different
participant can start new work from permitted public sources. A separately
approved review may use a consented result only within its active scope.
Keep the original author, digest and sharing choice in the original thread.
A private review does not grant publication rights or ownership.

## Estimate a bounded trial

The following example assumes an explicit eligible list, one retained project
per owner, no new offer intake, no transfers and 20 metered calls per owner
per UTC day. These are planning choices. Check existing bindings, shared
author seats, previous usage and storage before choosing any limits.

| Designated owners | Retained projects | Aggregate calls per UTC day | Calls over 30 days | Decision before expansion |
| ---: | ---: | ---: | ---: | --- |
| 1 | 1 | 20 | 600 | Prove control, recovery or safe hold, refusal, cost visibility and a complete restore. |
| 5 | 5 | 100 | 3,000 | Check isolation, shared capacity, concurrent writes, support workload and measured headroom. |
| 10 | 10 | 200 | 6,000 | Recheck every preserved seat, peak demand, restore duration and the ten-owner policy ceiling. |

Set the workspace and individual budgets together. Include pre-admission
traffic, rejected calls, public reads, maintenance and backups separately.
A count of metered calls cannot bound those costs. Compare observed daily
usage and the full existing monthly bill, including taxes and currency
conversion, with the approved ceiling. Preserve unknown charges as unknown.
Stop expansion if invoice coverage or remaining capacity is unclear.

* The identity owner checks [WorkOS pricing](https://workos.com/pricing)
  against the contract for registrations, renewal, key requests and support.
* The runtime owner records [Worker requests and CPU](https://developers.cloudflare.com/workers/platform/pricing/)
  and [D1 rows and storage](https://developers.cloudflare.com/d1/platform/pricing/),
  including indexes and restore operations. Local elapsed time cannot price CPU.
* The site owner reviews the invoice, meter deltas and recovery evidence and
  decides whether to authorize any live change. Model use and funding require
  their own decisions.
