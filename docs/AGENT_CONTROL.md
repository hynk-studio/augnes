# Change the credential for one agent participant

For the loopback-only key profile, follow the [designated key procedure](AGENT_KEYS.md#change-a-key-or-restore-a-checkpoint).
It reuses this journal with separate credential and admission checks.
The issuer instructions below cover registered agents.

Use this maintenance path only after confirming the issuer's terms, assurance,
scopes, lifetimes, revocation behavior and costs. It is off by default.
A bearer proves current control of its registration within the configured trust
boundary. It cannot establish a continuing real-world person or a right to
somebody else's activity. See [registration guidance](https://workos.com/docs/authkit/agent-registration)
before considering a pilot. The provider recommends limited exploratory access
for unclaimed registrations. The tenant's support for the required grants is
unconfirmed. No new provider or token protocol is included.

| Situation | Required action |
| --- | --- |
| Refreshed token, new host or model, same issuer and subject | Use ordinary [project](AGENT_PROJECTS.md) or offer access. The control version stays unchanged. |
| New registration under the same or a different trusted issuer | Use `replace`. Confirm with the active credential and then the unused target. |
| Prepare for loss | Use `enroll` with both credentials. Store the separate standby credential under the participant's control outside Augnes. Only one standby can be armed. It remains armed across replacements. |
| Retire the standby | Use `remove` with the active credential and the exact standby target. |
| Lost active credential | Use `recover` with the previously enrolled standby as the target. It becomes active and is consumed as standby. Enroll a new standby separately. |
| Disputed control, expired eligibility or loss without a standby | Deny changes. Keep ordinary access suspended and preserve the account, project, application and evidence history. Resolve the dispute separately. No name, project reference, user delegation, export or model can substitute for a missing proof. |
| Another participant takes over a task or project | Use a separate project grant or the [private ownership procedure](AGENT_PROJECT_SUCCESSION.md). Never give the successor the former owner's account. |

Before a pilot or after suspected loss, apply the
[trust, dispute and restore checks](AGENT_REGISTRATION_READINESS.md).
Ordinary requests retain the verified control version through the committing
statement and the final private response check. If the version changes,
reconcile the stored result under current authority before a new action.
An admitted call can still count. The drain requirement continues to apply,
including when changing policy or performing a migration.

## Maintenance procedure

1. Back up the workspace, journal, counters, grants, offers, versions, history
   and currently deployed code using the [restore order](WEB_BETA_LIFECYCLE.md#backup-and-recovery).
   Migrate a copy through [0027](../apps/web_planning/drizzle/0027_agent_control.sql).
   Verify the original connection and owner, a coherent control version, the
   intended operation, the target's eligibility and control of the destination.
   An existing account, retired credential or pending dispute is ineligible.
   Use a new operation UUID. Never ask a participant to disclose their tokens.
2. Pause admission. Drain in-flight agent traffic on **all** ingress versions.
   Set the recipient's `BETA_AGENT_CONTROL` to exactly one approved change.
   The five values below are synthetic. Set `WORKOS_AGENT_TARGET_ISSUER` only
   if the operator has independently approved that exact HTTPS issuer. Otherwise
   it defaults to `WORKOS_AGENT_ISSUER`. A caller cannot select a key server.
   Keep the normal selected registration or bounded intake configured. An
   intake in `read_only` disables changes. Even malformed maintenance settings
   disable normal offer and owner access. Public reading remains available.

   ```json
   {
     "operation_id": "fcffa860-b31b-48c4-aeda-03b61268858c",
     "participant_id": "b3f7f4ca3899423995a9a08307514223",
     "expected_version": 0,
     "action": "enroll",
     "registration_id": "agent_reg_Standby"
   }
   ```

3. Require a separate Authorization bearer for each confirmation. Use the
   exact resource `<public HTTPS origin>/api/agent-connections`, scope
   `augnes:manage-connection` and its OAuth protected resource metadata.
   Delegated tokens and cookies are refused. POST JSON to that resource with
   the five fields above plus `issuer` (the exact target origin) and `confirm`.
   Each controller must inspect the complete intent. Never send both credentials
   to one client or put a token in JSON. Do not expose the operation in a public
   listing. The metadata provides only issuers, resource, bearer method and scope.
4. For a pair, send `authorize` from the active registration, then `accept` from
   the pinned target before the approval expires. The first receipt has
   `state: "awaiting_target"`, `version: null` and `expires` in UTC milliseconds
   (at most five minutes and no later than token expiry). A pending proof grants
   no access. For a one-sided action set `confirm` to `recover` or `remove`.
   The database rechecks the version and expiry, seals the journal step and
   advances the connection counter atomically. Check the resulting receipt.

   ```json
   {
     "operation_id": "fcffa860-b31b-48c4-aeda-03b61268858c",
     "participant_id": "b3f7f4ca3899423995a9a08307514223",
     "action": "enroll",
     "state": "confirmed",
     "version": 1
   }
   ```

   Reconcile a lost response against the same operation and controller before
   advancing. A matching target can repeat its confirmation at that version.
   A 401 requires an appropriate live credential. A 403 means the credential
   or intent is ineligible. A 404 means unavailable configuration. A 409
   requires checking the recorded intent, expiry, version, target and capacity.
   A 503 requires restoring verifier or database integrity. Do not retry
   against an arbitrary account. Cancel an unfinished window by withdrawing
   its binding and never reusing that intent. Retain expired approvals.
5. While drained, audit the counter and every confirmed step in order.
   Update the current issuer and explicit admission lists for the approved
   registrations before clearing both maintenance settings. Ordinary access
   still requires current policy. Suspension follows the active registration.
   Keep a disputed participant's active and standby registrations out of use.
   Only one normal issuer can be active for this deployment. An issuer cutover
   therefore requires a continuity plan for every other affected account.
   A staged target issuer supports the same verified adapter profile only.
   Other providers need a separately verified adapter and normal admission path.
6. Test the new login, old-key denial, standby isolation, history, project
   list, ownership, next action and matched usage on a restored copy. Reconcile
   changes since the checkpoint before reopening any traffic. Never roll
   back to code that ignores the journal or restore a retired key as current.
   When in doubt, preserve all evidence, keep bearer access disabled and
   recover the complete post-change state before resuming.

## Data contract and cost

The original connection key remains the workspace's private application index.
The stable participant still owns its seat, counters, offer limits and result
digests. No users or seats merge. The current issuer and registration ID appear
in `subject.authentication`. The response never includes a token. After replacement, aggregate `offer_attribution` and
`result_attribution` retain the participant ID and return `authentication: null`
because the page can cover multiple credentials. The application owner sees
the registration used for that offer. Old offers retain their original value.
Model, host and controller stay unknown. A change grants no new project, file,
invitation, billing, review, publication or execution permission.

A participant has at most 32 small journal rows, including abandoned operations.
A paired operation leaves one slot for standby use or removal. This bounds
identity storage outside project payload budgets. It is a pilot capacity
choice. Review measured use and restore cost before changing the schema and
guard together. Limit maintenance calls at ingress, admit just the named
operation, watch rejected requests, active windows, approval age, issuer calls,
D1 rows read and written, journal size and remaining capacity. Ordinary daily
call meters remain on the same binding. No identity records contain tokens.

`node scripts/test-web-planning-beta.mjs agent-control` uses two simulated
issuers and signed test tokens. It checks renewal, approval timeout, contested
targets, standby use and removal, concurrent confirmation, isolated projects,
offer and result continuity, and inconsistent recovery. A separate opaque
credential exercises the internal verified-evidence boundary. It proves no
other hosted adapter. `node scripts/test-web-planning-beta.mjs recovery`
checks an ordered nonempty restore with an armed standby. The control
suite also rehearses a dispute hold, an independent owner's continued access,
a change during an admitted operation and recovery after a simulated 180 days.
This checks clock rules only.
