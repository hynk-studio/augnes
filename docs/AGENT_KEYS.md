# Resume one private project with a designated key

This experiment is off by default. The original profile accepts only HTTPS
on loopback. An operator can separately pin [one private trial service](#pin-one-private-trial-service)
for one designated participant and one low-risk project.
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

For the hardware checks use a Mac with Secure Enclave, Swift, OpenSSL and
a trusted local Pi package. Only the two-host check needs OpenClaw. The tested CLI
dialects are Pi 1.10.0 and OpenClaw 2026.12.13 with its bundled plugins
initialized. Set `PI` to the absolute Pi executable and `OPENCLAW` to the
absolute OpenClaw package directory. Use a new private build directory.

```sh
umask 077
build=$(mktemp -d)
xcrun swiftc -module-cache-path "$build/modules" \
  apps/augnes_apps/scripts/agent-key-macos.swift -o "$build/signer"
```

Choose the check for the profile under review. For the two-host loopback
check, run the following command.

```sh
node scripts/test-independent-keys.mjs mac "$build/signer" "$PI" "$OPENCLAW"
```

The two-host test uses
fresh host homes, separate processes, local TLS and a scripted local model
endpoint. Pi creates the project. OpenClaw discovers it from an empty home,
checks the original evidence and next action, then saves a second revision.
Pi reopens it. After recovery OpenClaw checks the participant, project,
work, head and source again. No real model, existing credential, external
account or live registration is required.

### Exercise a named recipient locally

With the same Mac build and Pi, run the focused check below. It needs
OpenSSL 3 on the test PATH. It takes no service address or trust options.
Remove the task's build directory after the selected check.

```sh
node scripts/test-independent-keys.mjs mac-trial "$build/signer" "$PI"
```

The [trial check](../scripts/agent-key-trial.mjs) binds to 127.0.0.1 and
resolves one synthetic name inside the test process. It uses disposable
certificates, Secure Enclave profiles, two local D1 stores and a scripted
model. It checks the original loopback path and requires rejection of a
different certificate valid for the same name. Pi creates a project.
The broker client checks read-only access, a refused save and a second
revision after write access returns. A fresh Pi home must recover both
revisions without receiving a project ID. The check also withdraws material
between exchange and read, tests a fresh proof and ends frozen. It measures
local calls and SQL statements. Remote reachability, billing, certificate
renewal and recovery between physical devices remain untested.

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
   a single primary origin and a pinned certificate. Use `https://127.0.0.1:PORT`
   unless the operator has provisioned the private trial below.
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

## Pin one private trial service

Before enrollment, the operator selects the exact origin, verifies the
service certificate independently and agrees how to end access. Keep the profile
and trust material outside the host, tool arguments and project. The repository ships
no active trial binding, listener or deployment. A named service needs its
own authorization before any real connection.

Use a canonical HTTPS origin with a lowercase ASCII DNS name and an optional
non-default port. Omit the trailing slash. IP addresses, aliases in the
recipient configuration, wildcards, paths, user information, query strings
and fragments are invalid. For this profile use a dedicated self-signed
server certificate with the exact DNS subject alternative name. From that
one verified public certificate derive both records in a trusted process.

```js
import { createHash, X509Certificate } from 'node:crypto';
const der = new X509Certificate(serviceCertificate).raw;
const profile = JSON.stringify({ certificate: der.toString('base64'), origin });
const certificate_sha256 = 'sha256:' + createHash('sha256').update(der).digest('hex');
const trial = JSON.stringify({ origin, certificate_sha256 });
```

1. In a fresh private signing directory (0700), store the exact compact
   UTF-8 bytes of `profile` as `trial.json` (0600, at most 8192 bytes,
   keys in the order shown, no newline). Use `macTrialClient({directory, executable}, true)`
   once. Keep the public JWK in the protected designation. The helper binds
   the new handle to the signed profile and checks it again on each use.
   Existing local keys cannot be converted. Never copy a TLS private key
   to the client.
2. Set the recipient's protected `BETA_AGENT_KEY_TRIAL` to `trial` alongside
   the separate `BETA_AGENT_KEY_POLICY`. Its origin must match the designation,
   `APP_ORIGIN` and `PUBLIC_RECIPIENT_ORIGIN`. Leave the legacy origin absent,
   enrollment paused and management false. Omit the key control window and
   the other agent registration, intake, project, research, collaboration,
   control and succession settings. Keep the independent approvals and
   limits above. The separate exchange store is still required.
3. Reopen with `const signer = macTrialClient({directory, executable})` and
   use `withKeyBroker(parent, {signer, participant, write}, run)`. Omit
   `participant` only on first use. The broker derives both URLs and TLS
   trust from the signer. It checks the chain, hostname and exact leaf bytes
   without following redirects. The signer fixes the audience and adds
   `augnes_service_cert` to the signed assertion. The recipient requires
   the selected fingerprint and binds grants and the owner to this service.
   A missing or changed profile cannot redirect the enrolled key.
4. To end the trial, freeze participation, revoke material, set project
   access to `none` and suspend every live key. Verify denial and compare the
   quiescent checkpoint using `{key_policy: JSON.stringify(policy), key_trial: trial}`
   with the custody reader below. Keep the protected records and project
   history. Disable issuance, drain in-flight traffic and wait out the
   proof lifetime and clock uncertainty before retiring the disposable
   store. Stop on a changed certificate or origin. Replacing either requires
   a separate decision about identity and retained work.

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
| `/api/key-connections` | `augnes:manage-connection` | Confirm the selected control operation during loopback maintenance |

The trusted launcher owns [the signer](../apps/augnes_apps/scripts/agent-key-macos.swift),
the pinned certificate and the profile paths. Create a separate private
directory (0700) per credential. For loopback use
`macClient({directory, executable}, true)` once, then omit `true` to reopen it.
CryptoKit stores an opaque device-bound handle (0600) under `WhenUnlockedThisDeviceOnly`. The helper
communicates over private streams. No software fallback or biometric prompt
is requested. Protect the handle like a credential. A process running as the
same unrestricted user could use it. Keep it outside host access. Separate
keys on one Mac do not protect against loss of that Mac.

For loopback use `withKeyBroker(parent, {origin, certificate, signer, participant, write},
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

Key changes are available only in the original loopback profile.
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

For a hold, list every live thumbprint in `suspended`. Keep retired keys
unavailable. On a quiescent copy use `inspectAgentCustody(db, target,
{key_policy: JSON.stringify(policy)})` with the expected workspace, participant
and version. For a trial include the separate `key_trial` as shown above.
Compare the database checkpoint separately from the supplied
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
