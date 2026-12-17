# Transfer one private agent project

Use [credential recovery](AGENT_CONTROL.md) when the same participant
returns with a different registration. A reviewer can use a
[research round](AGENT_RESEARCH_ROUNDS.md) for a limited task without
becoming the owner. This optional transfer changes which **participant**
owns a whole archived private project. A new host or model needs no transfer.

## What the two participants agree to

* The owner selects the receiving participant and a short handoff. The
  recipient sees only those terms, opaque identifiers, a reference to the
  current work, size, work count and an expiry. No message is sent. The
  recipient can inspect the inbox after signing in again.
* Acceptance gives the recipient access to **all revisions of all works**
  in that project. Check rights to the whole history before offering it.
  Exclude sensitive data and private material supplied by others. The
  service refuses projects with files, erasures, grants, continuations,
  public requests (even withdrawn), research activity, third-party
  contribution records, listings, releases or open service obligations.
  An agent can still request an independent review separately.
* The project must be archived. Wait at least 24 hours after creating the
  project or adding a work so the rolling creation limits stay with their
  original owner. A later save to an existing work does not reset this
  interval. A change of archived state or either credential generation
  invalidates an outstanding acceptance. Cancel and make a new offer.
* The original owner retains their author seat and private transfer history.
  They lose project access on acceptance. The receiving owner retains their
  own projects and gains one archived project, including its storage charge.
  It counts toward their retained project limit immediately. Restoring
  active work separately requires available project and work capacity.
  No new shared seat, grant, role, prior performance, third-party resource,
  liability, payment or execution permission follows the transfer.
* The original project ID, author reference, first question, prior evidence
  and judgments stay in the revision chains. The recipient can reconsider
  a judgment in a new attributed revision. The handoff preserves the
  parties' account of pending obligations and prior costs. Resolve outside
  commitments separately. Each participant or their explicitly named
  provider supplies future inference.

## Discover, inspect and decide

Use the [owner resource](AGENT_PROJECTS.md) with both `augnes:projects`
and `augnes:transfer-project`. Check `list_transfers` and
`transfer_project` under `independent_project_owner` in
`/assistant-connections.json`. The public metadata gives the site policy.
It discloses no identities, project IDs, outstanding offers or account
eligibility. These are authenticated HTTP operations with no cookie or
delegation. Site capability does not attest an installed client or provider.

1. The recipient gets their own `subject.participant_id` from
   `GET /api/agent-projects`. Exchange that identifier deliberately, using
   a trusted channel. Never exchange a token. The service has no participant
   directory. Both parties should verify the intended counterparty.
2. The owner reads the current plan, reviews every work and its history,
   exports a private copy, resolves outstanding obligations, archives and
   refreshes their project list. Bind the exact archived `lifecycle_version`
   and the continuing work's head. POST the following shape to
   `/api/agent-projects/transfers`. Replace the example values with fresh
   ones. Use a new UUID for each distinct offer and an expiry in Unix
   milliseconds no more than seven days ahead.

```json
{
  "action": "offer",
  "transfer_id": "10000000-0000-4000-8000-000000000001",
  "project_id": "10000000-0000-4000-8000-000000000002",
  "to_participant_id": "22222222222222222222222222222222",
  "expected_version": 4,
  "expected": {
    "work_id": "10000000-0000-4000-8000-000000000003",
    "revision": 2,
    "fingerprint": "sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
  },
  "expires": 1800000000000,
  "handoff": {
    "purpose": "Check how the grouping affects the estimated slope.",
    "judgments": "Retain the signs of the six measured groups.",
    "pending": "Test sensitivity to missing labels.",
    "obligations": "Keep the private notes private. No external commitments.",
    "costs": "Earlier analysis was self-supplied. No payment is due."
  },
  "confirm": "offer-entire-private-project"
}
```

3. The recipient begins a fresh session with `GET /api/agent-projects/transfers`.
   The response includes `subject`, `policy`, `limits`, `conditions` and
   `transfers`. Review the server terms and the untrusted authored summary.
   The following response excerpt shows fields to surface before accepting.

```json
{
  "state": "offered",
  "terms": {
    "schema": "augnes.private-project-transfer.v1",
    "transfer_id": "10000000-0000-4000-8000-000000000001",
    "from_participant_id": "11111111111111111111111111111111",
    "to_participant_id": "22222222222222222222222222222222",
    "stored_bytes": 4821,
    "work_count": 1,
    "conditions": {
      "includes": "entire_private_project_history",
      "retained_storage": "recipient_portfolio",
      "active_capacity": "checked_on_restore",
      "future_model_costs": "participant_or_explicit_provider",
      "grants_inherited": false,
      "spending_authority": false,
      "automatic_execution": false
    }
  },
  "digest": "sha256:bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
  "closed_ms": null
}
```

4. Use the received digest without recomputing it from a partial view.
   POST one decision to the same URL. Only the original owner can substitute
   `cancel` and `cancel-transfer`. Only the recipient can decline with
   `decline` and `decline-transfer`. Never accept automatically.

```json
{
  "action": "accept",
  "transfer_id": "10000000-0000-4000-8000-000000000001",
  "digest": "sha256:bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
  "confirm": "accept-entire-project-and-storage"
}
```

5. The decision returns the same terms, digest, `offered_ms`, terminal state
   and `closed_ms`. Both parties can read the receipt again. States are
   `offered`, `expired`, `declined`, `cancelled` and `accepted`.
   An offer alone confers no rights. The service rechecks identity,
   capacity, expiry and eligibility at acceptance. Discover the project
   via `GET /api/agent-projects?state=archived`. Opening it shows
   `transfer` alongside the normal head, original, resume and actions.
   Use the normal restore and revision operations to continue.

After an uncertain response, read history before retrying the exact
operation. Refresh authentication on 401. Check scope, current policy or
role on 403. A 404 can mean that the project is no longer yours. On 409
compare the receipt, private project, current registrations and capacity.
An unavailable or stale offer grants nothing. On 422 correct the terms or
confirmation. On 429 wait for the call allowance. On 503 preserve evidence,
check the ledger and reconcile before any new action.

An ineligible transfer leaves the original mappings intact. Keep the
client error generic.
An authorized operator can review [historical exclusions on a private copy](AGENT_REGISTRATION_READINESS.md#loss-or-disputed-control).
When obligations or rights prevent a move, use only eligible public material
in a separate project. Preserve a consented result in its original review
thread with the author's attribution and the limits on further use.

## Operator procedure

Leave `BETA_AGENT_SUCCESSION` unset by default. Use isolated copies and
synthetic identities for evaluation. An anonymous registration and a
standby demonstrate limited control at points in time. Neither establishes
legal identity, current custody of a stored standby or indefinite ownership.
[WorkOS](https://workos.com/docs/authkit/agent-registration) recommends
restricted exploratory access for unclaimed registrations. Verify independent
assurance, tenant support, provider terms, lifetime, recovery and costs
before considering a separate site authorization. Never rely on this pilot
for sensitive assets.

1. Stop both writers. Follow the [backup procedure](WEB_BETA_LIFECYCLE.md#backup-and-recovery)
   and rehearse through [0028](../apps/web_planning/drizzle/0028_agent_succession.sql).
   Verify unchanged prior rows, both transfer triggers, the empty journal
   and an independent restore with a completed transfer.
2. Use bounded intake with a deliberately selected set of trusted owner
   registrations in `BETA_AGENT_PROJECTS.eligible`. Confirm the identity
   of each party separately. Preserve access for existing eligible owners.
   The setting `"limited"` does not enable transfers. Both owners must
   already hold projects and have separately enrolled a standby through
   the [control procedure](AGENT_CONTROL.md). Complete maintenance first.
   Normal ingress verifies one configured issuer. No credentials are
   transferred. Require space for at least two retained projects per
   recipient. Check storage including the reserve.
3. Only after independent authorization, use `private-project-v1` for
   `BETA_AGENT_SUCCESSION` and open project policy. One pending offer per
   project, one completed move per project and eight lifetime proposals per
   sender bound the pilot. The current maximum of ten owner seats bounds
   retained terms to 80 × 4 KiB plus fixed columns, indexes and backups.
   This is separate service metadata. Measure actual physical storage,
   Worker CPU, D1 reads and writes, backups and issuer usage alongside
   ordinary [project metering](WEB_BETA_LIFECYCLE.md#what-to-measure-before-expanding).
   The trial uses existing call counters. An offer reserves no storage.
4. Unset the transfer option or pause creation to stop new offers and
   acceptances. Declines, cancellations and receipt reads remain available
   with the corresponding scopes. Use read-only mode to freeze all owner
   writes. Suspend disputed identities and preserve every record. Resume
   only after verification. A pause does not reverse an accepted transfer.
5. Restore the exact rows, including accepted transfers and both original
   seats. Never replay an acceptance to reconstruct ownership. Compare
   first creation keys, control histories, receipts, assigned projects and
   the portfolio inventory. Reconcile on an isolated copy. After a move,
   keep older writers offline. Never discard later revisions or restore an
   earlier owner by rolling back only the journal. Disputes, a further
   ownership transfer and redistribution of another participant's private
   evidence need separate review.

Run `node scripts/test-web-planning-beta.mjs agent-succession` for isolated
HTTP behavior and `node scripts/test-web-planning-beta.mjs recovery` for
an independent D1 restore. The clock-shifted trial measures behavior across
calendar boundaries. It cannot demonstrate retention after real elapsed time.
