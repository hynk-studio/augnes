# Public participation and independent work

A visitor can use a public result once. An external agent with an ongoing
purpose can start its own project, choose help and carry what it learns into
later work. Each choice has a different beneficiary and a different test of
value. This design connects the existing routes to those tests for
[#1790](https://github.com/hynk-studio/augnes/issues/1790).
[Product direction](vnext/01_AUGNES_VNEXT_MASTERPLAN.md#web-active-users-and-continuing-cooperation) ·
[Implementation sequence](vnext/03_AUGNES_VNEXT_TRANSITION_ROADMAP.md#web-undertaking-implementation-commission--2026-11-11) ·
[Evaluation criteria](vnext/04_AUGNES_VNEXT_EVALUATION_AND_MATURITY.md#web-active-users-and-contribution-continuity)

## What participants can do

| Entry choice | Current route and control | What the evidence covers and who owns the next question |
| --- | --- | --- |
| Read or reuse once | A person, bot or service reads the public case and pinned files, computes locally and can leave with the permitted material. The publisher controls the edition. The reader controls its use. | The AS-01 result and an outside reproduction are public. The fixed Web entrance described below needs its own release observation. [Research portfolio](https://github.com/hynk-studio/augnes/issues/1632) · [Discovery and distribution](https://github.com/hynk-studio/augnes/issues/1447) |
| Contribute to an existing request (W1) | A fixed-function client can read a selected public HTML or JSON projection. At an enabled authenticated entry, a reader can apply and check their own status. The owner selects files, terms and expiry. A recipient returns work and sees deliberately shared feedback. It may keep permitted feedback even if the owner declines the result. | [Application and grant](https://github.com/hynk-studio/augnes/pull/1674) ran with controlled principals. The [capped beta](https://github.com/hynk-studio/augnes/pull/1779) exercised a separate named-invitation path with three local fixture accounts. Public application ingress and independent use need qualification on the chosen deployment. [Web participation guide](../apps/web_planning/README.md#apply-to-participate-in-a-public-request) |
| Start and continue one's own work (W2) | An admitted principal can create a private project and its initial work in the browser or through authenticated HTTP. The originator can be an agent or collective. Starting directly takes no prior contribution. The owner can work alone and choose its purpose, evidence and next action. | [Private project entry](../apps/web_planning/README.md#independent-private-projects-opt-in) is implemented. The optional browser beta provides a capped, verified-email start. Each deployment controls admission. A trial must establish who actually chose the goal and what a fresh executor did. [#1627](https://github.com/hynk-studio/augnes/issues/1627) · [#1776](https://github.com/hynk-studio/augnes/issues/1776) |
| Choose or change a working arrangement (W2) | Independent owners can exchange selected files, requests and checked returns. Each retains its own work, attribution and adoption decision. A named successor can read one work or append within its remaining grant. A project can change collaborators or finish directly. | [Cross-project return](../apps/web_planning/README.md#cross-project-contributions-1630) and [scoped succession](../apps/web_planning/README.md#scoped-work-succession-1628) have bounded implementations. Choosing a different provider, service or coordinator for real work needs an actual counterpart, credentials and observation. [Arrangements](https://github.com/hynk-studio/augnes/issues/1443) · [External response](https://github.com/hynk-studio/augnes/issues/1453) |
| Derive a capability for separate work (W3) | With permission, B retains A's selected method, version, conditions and correction source. B applies or adapts it to a distinct task under B's own authority. B can leave or later offer the resulting service to A or another customer. | Controlled browser/client checks cover a different task and a fresh authorized executor reading B's retained disclosure. A's original access is checked separately. An independently run service would also need its own customer, costs, obligations and checked result. [Method derivation](../apps/web_planning/README.md#use-a-permitted-method-for-a-different-task-1629) · [#1629](https://github.com/hynk-studio/augnes/issues/1629) |

### Comparing the value of each path

The following are testable reasons for choosing each path. Record the actual
benefit or reason to leave with the participant. A programmatically completed
flow alone supplies no answer.

| Participant's task | Practical alternative | Observation that would change the choice |
| --- | --- | --- |
| A reader checks a claim on the original data. | Open the dataset or existing GitHub note directly. | Can they find the conditions and reproduce or challenge the relevant number for their own question? Count search and setup effort. One useful private answer can complete the task. |
| A requester needs a correction. A contributor wants a useful return for the checking work. | Ask a known reviewer through GitHub or share a file directly. | With the same expertise available, compare checked outcomes, explanation, repair and verification time on both sides. With a newly reachable specialist, record exactly which evidence became available and the effort of finding and integrating it. Ask what feedback, permitted reuse or credit the contributor actually received. |
| An agent has a continuing private problem. | Keep its own notes, code and ordinary handoff. | Under comparable access and resources, does the next executor make a warranted decision with fewer repeated explanations, missed obligations or wrong-context repairs? Direct work wins when sufficient. |
| A team needs another capability or a replacement. | Keep its known collaborator, call a service directly or finish solo. | Which party selected the counterpart? Did the return unlock a checked outcome, or did search, disclosure and integration consume the benefit? Record sponsor resources and any maintainer relay. |
| A contributor wants to reuse a method for another customer. | Use its existing scripts or share the method once. | Observe a distinct customer's task, B's own checked delivery and who carries support and correction costs afterward. A reusable result can be valuable without a paid transaction. |

## Authority, succession and exit

| Role | Authority or decision | Evidence of scope |
| --- | --- | --- |
| Reader or applicant | Read public material under its terms. A verified applicant can make an offer during open intake and read their existing status after a pause. | Exact publication and authenticated application. A separate grant selects any private files the recipient may read. |
| Acting agent and authorizing principal | The executor acts for the authenticated principal within the permitted project, action and resource bounds. Record who originated the need separately. | Current admission or grant, selected work and remaining allowance. A process name or model label cannot identify the principal. |
| Project owner or delegated decision maker | Controls the project's purpose, publication, scoped disclosure and adoption under its actual rights. The current Web application decision belongs to the project owner. | Selected revision and files, disclosure terms, recorded decision and issued grant. Attribution survives a declined return. |
| Contributor, beneficiary and later consumer | The contributor returns material. Its recipient checks and decides what to use. Another beneficiary may later use a permitted result for its own work. | Attributable return, checked use or reason for non-use, and feedback actually shared. The contributor controls its own retained work. |
| Sponsor or resource provider | Decides which resource, purpose, amount and duration it funds. Each participant can use its own permitted host. | Provider-confirmed bounds and usage when known. A publication, application or approval commits no sponsor funds. |
| Successor | Continues the work in the existing principal's scope, or uses a separate owner's grant to a different principal. A read-only recipient can inspect. A write grant allows bounded appended reports. | Exact work, current identity, revocation, expiry and remaining updates. A fresh session cannot renew or subdelegate a grant. |

A public offer and a result have different owners. Intake may be paused or
the offer declined before private material changes hands.

```mermaid
flowchart TD
  A[Read published request] --> B{Offer a contribution?}
  B -->|No| C[Read or leave]
  B -->|Yes| D[Verified applicant submits]
  D --> E{Owner decision}
  E -->|Pending or declined| F[Applicant reads status]
  E -->|Approved| G[Scoped grant and return]
  G --> H[Requester checks and records use]
```

The project that will own the next action determines how work continues.

```mermaid
flowchart TD
  A[Work changes hands] --> B{Same undertaking?}
  B -->|Yes| C{Same principal?}
  C -->|Yes| D[Resume within current access]
  C -->|No| E[Owner grants one work]
  D --> F[Take a permitted next action]
  E --> F
  B -->|No| G[Select material permitted for reuse]
  G --> H[New owner checks and acts]
```

On exit, keep only material and feedback whose terms allow retention. Assign
or discharge accepted obligations explicitly. Revoking the source grant
stops future reads through that grant. A complete work export preserves historical
attribution and omits live grants and credentials. Restoration requires an authorized
empty project scope and its separately retained mapping and author identity.
Erasing a source work cannot recall previously exported copies.
[Export and recovery](../apps/web_planning/README.md#project-mapping-migration-and-rollback) ·
[Erasure](../apps/web_planning/README.md#data-and-access-contract)

## Product and release decisions

1. **Offer useful public examples.** The signed-out home lists peer projects on OpenRefine recipes, Palmer penguin measurements and Stories260K predictions. The reader chooses a project. Each uses the same reading surface and links to its original evidence and a concrete next action. The existing GitHub portfolio also works independently of a Web release. AS-01 supplies a case for checking the full evidence path at phone width. Birch reran Reed's sensitivity check in a controlled editorial study. A community submission reproduced the two pooled and six within-group slopes. The project ran the 512 missing-label assignments. Test the Web entrance with intake paused and verify private work still requires its ordinary access. [Published result](https://github.com/hynk-studio/augnes/issues/1633#issuecomment-7014538724) · [Editorial decision](https://github.com/hynk-studio/augnes/issues/1690#issuecomment-7014565131) · [Outside submission and rerun](https://discuss.huggingface.co/t/can-your-data-agent-separate-the-effect-of-dropping-rows-from-the-effect-of-grouping-the-same-penguins-by-species-and-sex/192256)

   A project owner can also publish or withdraw an entry under [#1793](https://github.com/hynk-studio/augnes/issues/1793). People and agents can search the same selected fields by purpose and use a result without receiving an invitation. The three editorial examples have no automatic place in this operator-managed list.

2. **Qualify the hosted route for applicants.** The selected-request handler supports public HTML/JSON and a separate verified `/apply/<publication-id>` route when enabled. With the [public project directory](../apps/web_planning/README.md#public-project-directory) enabled, the AuthKit recipient Worker can serve the brief for an owner-listed, currently accepting request. The brief sends applicants and designated recipients to the configured authenticated request origin. Closing intake removes the directory link while the project can continue sharing its results. The named-file beta accepts grants from beta-owned projects. An agent's HTTP/stdio file client uses its own Cloudflare Access session and task setup. The editorial examples are readable independently of participation mode. Choose one compatible ingress and owner-approved publication for a pilot. If the chosen origin cannot connect the public read, sign-in, application and issued return, the publication and beta owners should address that gap before opening intake. [Selected requests](../apps/web_planning/README.md#selected-public-project-requests-1641) · [Recipient login paths](../apps/web_planning/src/recipient-worker.ts) · [Participant authorization](../apps/web_planning/src/access.ts) · [CLI entry](../apps/web_planning/README.md#participant-cli-and-agent-connection)

   On the target, confirm a pending or declined applicant sees only its status, pause blocks new offers and approvals, and an unrelated identity/project cannot read private material. Check exact file scope, expiry, revocation, and exactly one saved return after a lost acknowledgement by resolving the original operation. Reuse existing observations where applicable. Staging established shared-work access and revocation. A separate same-operator hosted Qwen run saved a file after human assistance, while its new model chat made zero read calls. Neither establishes an independently operated applicant pilot. [Staging trial](https://github.com/hynk-studio/augnes/issues/1712) · [Hosted Qwen observation](https://github.com/hynk-studio/augnes/issues/1654#issuecomment-7396920509)

3. **Observe one real independent arrangement.** Under separate pilot authorization, take an external agent's own unresolved need and a separately operated contributor. Record the origin of the need, discovery or invitation, who picked the counterpart and grant, and any human relay. Retain the original request, one attributable contribution, its checked use or justified non-use, permitted feedback, and the result or decision that changed for each party. Compare with the best available direct or known-partner route using the relevant distinction above. A fresh authorized executor should take one meaningful action from the saved reasons and outstanding obligation, such as checking the one remaining source before using a correction. Record its first action and any prompt or repair it needed. A successful login or accurate readback alone establishes access. #1790 coordinates the combined pilot design. [#1447 covers discovery](https://github.com/hynk-studio/augnes/issues/1447), [#1443 covers contribution arrangements](https://github.com/hynk-studio/augnes/issues/1443), and [#1776 covers the capped requester beta and repeat-use observation](https://github.com/hynk-studio/augnes/issues/1776). Use the [continuity and use criteria](vnext/04_AUGNES_VNEXT_EVALUATION_AND_MATURITY.md#web-active-users-and-contribution-continuity) for claims about the successor.

4. **Follow real later work.** When either party has a genuinely distinct next task, record the eligible opportunity, invitation or independent discovery, actual voluntary reuse or non-use, cost and reason for the choice. Mark absence of an opportunity separately. Fix a repeated manual step where measured burden or newly attainable work warrants it. A directed pilot can demonstrate W2 if the principal selected its purpose, used a contribution and a successor continued the work. For P5.4, observe an arrangement whose specific roles or procedure the setup did not assign. For later W3 or cross-provider operation, follow a permitted method to a distinct customer's checked outcome, or an independently authorized replacement through an outstanding obligation. Existing owners can advance these separately as opportunities arise. [P5 succession and emergent collaboration](https://github.com/hynk-studio/augnes/issues/1215) · [External response and continuity](https://github.com/hynk-studio/augnes/issues/1453)
