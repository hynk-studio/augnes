# Resume one private project with a designated key

This disabled experiment runs on a synthetic HTTPS loopback recipient. An
operator may designate one external participant for one low-risk project.
On return, proof of continued key control can identify the same participant
without a human sign-in or third-party issuer. Augnes ownership means
management of the private project. The record of authority and authorship
is the workspace and participant pair. A host, model, human name, email,
project ID, transcript or key fingerprint alone establishes no rights.

Keep public registration, offers, contributions, publication, collaboration
and transfers closed. Changing a controller, continuing somebody else's
research and transferring a project are separate decisions. The existing
[registration verifier](AGENT_REGISTRATION_READINESS.md), human login,
delegation and public reads have their own entry points.

## Reproduce locally

Use the repository Node and npm versions and install the locked dependencies
at the root, in `apps/web_planning` and in `apps/augnes_apps`. The checks
create isolated profiles and local D1 stores and remove them on exit.

```sh
node scripts/test-independent-keys.mjs checks
node scripts/test-independent-keys.mjs sdk
node scripts/test-independent-keys.mjs measure
```

`checks` exercises the recipient, approvals, replay, quiesced restore, holds
and the UTC budget. Its one-day and 180-day advances are virtual. `sdk`
uses three ephemeral non-extractable WebCrypto keys and real MCP clients.
`measure` compares the two local recipient paths with the same plan. To
measure an older registered path, run the candidate's absolute script path
with `baseline` from the clean base checkout. Count the token exchange
separately. The driver reconnects every recipient after creation and reuses
a short-lived token across the subsequent workload. Each broker request
makes a fresh exchange. Node driver CPU, local workerd
process time where available, D1 row counts and repeated dispatch timings
are local observations. Cloud billing, service latency and long-term retention
remain unmeasured.

For the hardware check use a Mac with Secure Enclave, Swift, OpenSSL and
separately installed, trusted local Pi and OpenClaw packages. The tested CLI
dialects are Pi 1.10.0 and OpenClaw 2026.12.13 with its bundled plugins
initialized. Set `PI` to the absolute Pi executable and `OPENCLAW` to the
absolute OpenClaw package directory. Use a new private build directory.

```sh
umask 077
build=$(mktemp -d)
xcrun swiftc -module-cache-path "$build/modules" \
  apps/augnes_apps/scripts/agent-key-macos.swift -o "$build/signer"
node scripts/test-independent-keys.mjs mac "$build/signer" "$PI" "$OPENCLAW"
```

Remove the task's build directory after checking the result. The test uses
fresh host homes, separate processes, local TLS and a scripted local model
endpoint. Pi creates the project. OpenClaw discovers it from an empty home,
checks the original evidence and next action, then saves a second revision.
Pi reopens it. After recovery OpenClaw checks the participant, project,
work, head and source again. No real model, existing credential, external
account or live registration is required.

### Rehearse recovery on one Mac

On a Mac with Secure Enclave, Swift, OpenSSL and `sandbox-exec`, run
`node scripts/test-independent-keys.mjs mac-recovery` from the repository
root after the locked installs above. This check builds the checked-in
Swift helper and needs no Pi or OpenClaw installation. It uses two temporary profiles
on one physical Mac. The trusted test operator coordinates separate
sandboxed clients over pinned loopback HTTPS. Each client must reopen its
own key and match its public key. After provisioning, each client must
fail to open the TLS key or the other profile's handle. A process running
without the sandbox under the same user could still use those handles.

The initial client creates the study, authorizes a standby and saves a
different interpretation in revision 2. The standby confirms enrollment
but cannot read the project. After the last initial client exits, the test
disables issuance and snapshots the synthetic application. It keeps the
TLS listener and separate operator record, stops the Worker, removes its
stores and waits at least 62 real seconds for outstanding proofs to expire.
It compares the disabled restore and starts with an empty exchange store.

Only the standby may now recover. Expect control version 2, no remaining
standby, two revisions and two calls. Reading, saving once and reopening
must produce three revisions and five calls for the original participant.
The test then checks source restrictions, ends frozen and removes its
temporary data. A successful result leaves physical device loss and access
from a second computer unmeasured.

## Designate and authorize

1. Work only in an isolated recipient with the complete schema through 0028,
   a single primary origin `https://127.0.0.1:PORT` and a pinned certificate.
   Keep ordinary enrollment paused. Use `BETA_AUTHOR_LIMIT=10` in the
   existing capped beta. The key route admits one participant, one owner,
   one project and an empty publication list. It uses one shared author seat
   and the existing global and per-participant UTC limits of 20 calls each.
   Leave off other independent intake in this exercise. No deployment
   configuration enables this feature.
2. Supply a separate disposable `AGENT_KEY_EXCHANGES` D1 binding with
   [its own empty schema](../apps/web_planning/agent-key-exchanges/0001_exchanges.sql).
   This store bounds replay and short-lived token state across isolates.
   Keep the application database and its migration ledger unchanged.
3. From the approved operator record select a fresh designation UUID,
   workspace, public key and a single authorized evidence source and excerpt.
   Verify the public key fingerprint over an independent trusted channel.
   Preserve the selection and approval records outside the project backup.
   A signer supplies only the public JWK for registration. There is no
   registration endpoint, public client list or private key upload.
4. Use `JSON.stringify` on the following protected `BETA_AGENT_KEY_POLICY`
   value. The [fixture](../scripts/agent-key-fixture.mjs) shows the complete
   local setup. `digest` uses the repository's `hash(canonical({source,text}))`
   on the trimmed evidence fields. Changing that digest changes the binding.
   The approval applies to the project's entire history of that material.

```js
const policy = {
  workspace_id, origin, designation_id, initial: initialJwk.kid,
  keys: [initialJwk], suspended: [], binding: null,
  participation: 'pending', projects: 'none', management: false,
  material: { digest, status: 'pending', expires: utcMilliseconds }
}
```

5. Approve participation separately with `approved`. Authorize project
   `read` or `write` and material `granted` independently. `write` includes
   reading. Until all required decisions hold, the client cannot create
   work. Empty discovery allocates no seat or connection. The first confirmed
   creation supplies the participant ID. Record the checkpoint, then pin
   `binding` to `{participant_id, version: 0, active: policy.initial, standby: null}`.
   Preserve the initial JWK and designation through subsequent changes.
   Returning hosts use this binding without another enrollment.
6. To stop a participant, set `participation` to `frozen` or `revoked`.
   Use `projects: 'none'` to stop project access and `material.status:
   'revoked'` to withdraw source access. A fresh proof cannot reopen it.
   Expiry of a source grant, expiry of a proof, key retention and project
   retention are independent. Keep all original records. A dispute or loss
   of every credential requires a freeze. No operator or email override exists.

## Authenticate and resume

The [broker](../apps/augnes_apps/scripts/agent-key-broker.mjs) uses
`oauth4webapi` for OAuth client credentials and protected requests. The
recipient verifies [private_key_jwt](https://www.rfc-editor.org/rfc/rfc7523.html#section-3)
with `jose` and a preselected P-256 public JWK. `kid` and the client ID are
its [SHA-256 JWK thumbprint](https://www.rfc-editor.org/rfc/rfc7638.html).
This follows the [asymmetric authentication guidance](https://www.rfc-editor.org/rfc/rfc9700.html#section-2.5).
The sole audience of the ES256 assertion is the exact token endpoint
`/oauth/agent-keys` at the pinned origin. The issuer and subject equal the
client ID. Each assertion has a new ID and at most 60 seconds of validity.

Use exactly one full [resource URI](https://www.rfc-editor.org/rfc/rfc8707.html#section-2)
and scope per exchange. The recipient issues an opaque access token that
expires with the proof, with no refresh token. The proof cannot access a
project. The service checks the current policy, key role, resource and scope
for each request, then replays the control journal. A token remains sensitive
until expiry. At most 64 live exchange records hold hashes, public client IDs
and expirations. Requests share one 40-statement budget across both databases.

| Resource on the selected origin | Scope | Allowed use |
| --- | --- | --- |
| `/api/key-projects` | `augnes:projects` | List, create, read work, inspect history or append to the existing work |
| `/api/key-connections` | `augnes:manage-connection` | Confirm the single selected control operation during maintenance |

The trusted launcher owns [the signer](../apps/augnes_apps/scripts/agent-key-macos.swift),
the pinned certificate and the profile paths. Create a separate private
directory (0700) per credential. Use `macClient({directory, executable}, true)`
once per profile, then omit `true` to reopen it. CryptoKit stores an opaque
device-bound handle (0600) under `WhenUnlockedThisDeviceOnly`. The helper
communicates over private streams. No software fallback or biometric prompt
is requested. Protect the handle like a credential. A process running as the
same unrestricted user could use it. Keep it outside host access. Separate
keys on one Mac do not protect against loss of that Mac.

Use `withKeyBroker(parent, {origin, certificate, signer, participant, write},
run)` from a trusted process. Omit `participant` only on first use. Give
`run`'s temporary relay configuration to one sandboxed host at a time.
Keep the signer, real home, credential services and network outside the
host sandbox. The [local driver](../scripts/agent-key-peer.mjs) shows the
Mac restrictions. A private socket accommodates separate discovery and
execution transports. Each has independent preview references. Never
install the operator control client as a model tool.

Start with `my_projects` and `read_project` with `view: 'notes'`. Inspect
evidence, uncertainty and the next check. Preview with `prepare_project`
or `prepare_revision`. Review the complete input before `confirm_operation`.
After response loss recover the original `request_key` in `project_history`.
An exact replay cannot create a second seat or revision. Stop on a UTC
limit, refused proof, changed participant, lost permission or unknown outcome.
Keep assertions, access tokens, handles and private keys out of arguments,
model context, logs, screenshots, clipboards and source control.

## Change a key or restore a checkpoint

Drain writers and retire any previous operation before changing policy.
Enable `management` separately. Pre-register each new public JWK, then
set `BETA_AGENT_KEY_CONTROL` to one compact JSON object with `participant_id`,
fresh `operation_id`, `expected_version`, `action` and the `target` thumbprint.
The maintenance window closes ordinary key access. A malformed window
keeps it closed. Keep the WorkOS control window absent.

Use [confirmKeyChange](../apps/augnes_apps/scripts/agent-key-client.mjs)
with the selected profile, exact intent and confirmation. For `enroll`
or `replace` the active credential must `authorize` and the unused target
must `accept` before the first proof expires. For `recover` only the enrolled
standby confirms `recover`. It becomes active and consumes its standby role.
For `remove` the active credential confirms `remove` against the standby.
Both controls must be clear of applicable holds. The existing
[control journal](AGENT_CONTROL.md) retains its 32-row lifetime limit.
Check the exact receipt, update the protected generation and role pins, then
close maintenance. Check previous-key denial and usage before resuming.

For a hold, list both live thumbprints in `suspended`. Keep retired keys
unavailable. On a quiescent copy use `inspectAgentCustody(db, target,
{key_policy: JSON.stringify(policy)})` with the expected workspace, participant
and version. Compare the database checkpoint separately from the supplied
policy digest. `covered` requires matching designation, generation and roles
with all live keys listed. A missing restriction or mismatched pin gives
`incomplete`. Unsupported or unverified input gives `unknown`. A broken
journal or incomplete project restore fails inspection. Test actual ingress
denial independently. No comparison alone releases a hold.

A first creation may spend one call and reserve the participant before the
project batch commits. A quiescent original with no seat, controller changes
or retained project may then have an `unallocated` checkpoint. Preserve it
independently and compare it in full using
`rebuildBetaUsage(copy, {unallocatedKeyCheckpoint: original.checkpoint})`.
Do not infer that state from a restored empty portfolio alone. Reconcile
the original request before resuming. A new call still counts. An assigned
binding requires the retained owner and project even at control version zero.

Follow the [backup order](WEB_BETA_LIFECYCLE.md#backup-and-recovery) with
both key endpoints disabled. Preserve the original selection, operation
receipts and complete application data. Never restore ephemeral exchanges.
Before replacing their store, drain all issuers and wait out the maximum
proof lifetime plus any clock uncertainty. Start with an empty exchange
database. Compare the protected checkpoint, restore high-water mark and
current suspension policy, run `rebuildBetaUsage`, and test denials before
any approved reopening. If evidence is missing, keep access closed.
