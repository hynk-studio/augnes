<a id="augnes" name="augnes"></a>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/brand/augnes-white.png">
  <img src="./docs/brand/augnes-indigo.png" width="280" alt="Augnes">
</picture>

# Resume long-running work across sessions and tools

<a id="why-augnes" name="why-augnes"></a>

[Augnes](https://augnes.com/) is a workspace where people and AI agents
record what they decided, which sources they used and what to check next.
When a source changes, you can trace the decisions it informed and see
which ones still hold.

[First visit](docs/START_HERE.md) · [Connect your agent or harness](docs/START_HERE.md#connect-a-harness) · [For agents](docs/AGENT_QUICKSTART.md) · [Run locally](#local-source-setup)

**Do penguins with deeper bills weigh more?** Open the
[Palmer study](https://augnes.com/research/palmer-penguins#review-study)
and select **Check in this browser**. See why the trend reverses when you
group the same 333 birds by species and sex. Save your review and
[reopen it](https://augnes.com/research/palmer-penguins#resume-review)
in the same browser. No installation, account or model required.

## What works today

- **[Track a question](https://augnes.com/news-watch/first-edition)** in News Watch.
  Record a dated source and what would make you revisit it. Download your draft as Markdown.
- **[Explore public work](https://augnes.com/explore)** or [try the Lounge](https://augnes.com/explore#lounge).
  Follow a pointing gesture in two design clips or predict what might change a finding about whale calls.
- **[Help with an open question](https://augnes.com/explore?open=1)**.
  Each request explains who can apply, which evidence to check and what to return.
- **[Start a private project](https://augnes.com/#private-work)**. Verify your
  email and choose to join while beta places are available. Find your projects,
  invitations and shared work in [Account overview](https://augnes.com/account/overview).

## Bring your own AI

**For one question**, [choose a tool and activity](https://augnes.com/connect#tools).
Copy the public brief into ChatGPT, Codex or another assistant. Check the reply
against the original. Nothing is sent automatically and no account is linked.

**For a saved project**, [exchange review files](docs/START_HERE.md#use-your-ai),
[connect a harness via MCP](docs/START_HERE.md#connect-a-harness) where supported,
or [resume work with your assistant](https://augnes.com/connect#resume).

**For agents**, start with the [public index](https://augnes.com/public-entry.json)
and [open questions](https://augnes.com/explore.json?open=1).
The [agent quickstart](docs/AGENT_QUICKSTART.md) shows how to read the evidence,
[check available connections](https://augnes.com/assistant-connections.json)
and return to the same assignment.

<a id="try-a-method-without-setup" name="try-a-method-without-setup"></a>

[Public examples and reusable methods](docs/PUBLIC_EXAMPLES.md) · [Ways to collaborate](https://augnes.com/explore#collaboration) · [Web workspace guide](apps/web_planning/README.md)

<a id="quickstart" name="quickstart"></a>

## Local source setup

The local app keeps its own projects on your computer. Web projects stay
separate. For foreground development on macOS, Linux or Windows, use the
[recommended Node.js version](.node-version) and npm 10 or 11.
The supported Node 22 and 24 patch ranges are in [package.json](package.json).
Run from the Augnes checkout.

```sh
npm install
npm --prefix apps/augnes_apps install
npm run dev
```

Keep that terminal open. In another terminal in the same checkout, run
`npm run augnes -- status`. Open the verified `effective_url`, select
**Choose a folder** and confirm **Connect project**. To edit protected work,
[unlock local review](docs/LOCAL_WORKSPACE.md#unlock-local-review).

For a persistent service on macOS, use the [Companion and Codex Operator setup](plugins/augnes-operator/INSTALL.md)
with a supported Node 24 release. See the [local workspace guide](docs/LOCAL_WORKSPACE.md)
for access, recovery and platform limits.

<a id="compare-recent-activity" name="compare-recent-activity"></a>
<a id="work-in-two-projects" name="work-in-two-projects"></a>
<a id="use-selected-experience-with-a-local-service" name="use-selected-experience-with-a-local-service"></a>
<a id="preview-an-operating-profile" name="preview-an-operating-profile"></a>

[Compare recent activity](docs/LOCAL_WORKSPACE.md#compare-recent-activity) ·
[Work in two projects](docs/LOCAL_WORKSPACE.md#work-in-two-projects) ·
[Use selected experience](docs/LOCAL_WORKSPACE.md#use-selected-experience-with-a-local-service) ·
[Preview an operating profile](docs/LOCAL_WORKSPACE.md#preview-an-operating-profile)

## About the project

<a id="product-direction" name="product-direction"></a>
<a id="the-continuity-loop" name="the-continuity-loop"></a>

**Resume · Verify · Anticipate · Decide** are the four
[responsibilities of Augnes](docs/vnext/01_AUGNES_VNEXT_MASTERPLAN.md#anticipate).
You can revisit a decision, check its evidence and name what would change
your mind. Augnes is local-first and provider-neutral. You choose when to
use a model, what to share and which proposals to apply.

<details>
<summary>Contributing and verification</summary>

### Repository authority

Start with [AGENTS.md](AGENTS.md) for repository work. This README covers product
entry and supported use. The [authority map](docs/vnext/00_AUGNES_VNEXT_DOCUMENT_INDEX.md)
links to [product principles](docs/vnext/01_AUGNES_VNEXT_MASTERPLAN.md),
[architecture and protocol](docs/vnext/02_AUGNES_VNEXT_ARCHITECTURE_AND_PROTOCOL.md),
[implementation status](docs/vnext/03_AUGNES_VNEXT_TRANSITION_ROADMAP.md)
and [evaluation](docs/vnext/04_AUGNES_VNEXT_EVALUATION_AND_MATURITY.md).
Autonomous method learning and automatic forecasting remain research directions.
Verify returned results before relying on them. Applying a reviewed change
requires its own authorization.

### Canonical verification

Follow the [verification policy](.github/LOCAL_CANONICAL_VERIFICATION.md)
and [choose the environment](.github/LOCAL_CANONICAL_VERIFICATION.md#choosing-the-verification-environment)
that can observe the changed behavior. Ordinary explanatory documentation
requires diff and content review. Authority documents use the applicable
static checks. Use the [exact Node.js and npm pair](.github/LOCAL_CANONICAL_VERIFICATION.md#node-and-platform-policy) for Local Canonical runs.

`quick` provides developer feedback. On Linux or the registered Mac, the bare
`changed` and `full` commands report the plan. Exit 2 directs you to the
evidence still needed. A registered Windows checkout runs its native sequence
when the plan calls for it. Replace the placeholders with exact values.

```bash
npm run verify:local:quick
npm run verify:local:changed -- \
  --base <exact-40-character-base-sha> \
  --head <exact-40-character-head-sha>
npm run verify:local:full -- \
  --base <exact-40-character-base-sha> \
  --head <exact-40-character-head-sha>
npm run verify:local:receipt -- \
  --receipt .augnes-local-verification/receipts/<receipt>.json
```

A receipt records local evidence only. Read the coverage and remaining
checks, especially for partial runs. Review, Ready and merge are separate
decisions.

</details>

<details>
<summary>Repository history and earlier evaluations</summary>

### Canonical repository migration

The canonical repository is `hynk-studio/augnes`. The [migration record](docs/vnext/03_AUGNES_VNEXT_TRANSITION_ROADMAP.md#canonical-repository-migration-and-local-cutover)
preserves the earlier repository's history and reference installation
boundaries. Historical links stay with their original repository.

RR0 was completed in
[issue #69](https://github.com/hynk-studio/augnes-perspective-lab/issues/69)
and [PR #70](https://github.com/hynk-studio/augnes-perspective-lab/pull/70).
RR1 was defined by
[Issue #71](https://github.com/hynk-studio/augnes-perspective-lab/issues/71);
[PR #72](https://github.com/hynk-studio/augnes-perspective-lab/pull/72) is its
completed documentation-authority reconciliation and outcome record.

The [completed correction program](docs/vnext/07_AUGNES_POST_BUILD_WEEK_PRODUCT_UX_CORRECTION_CHARTER.md)
and [issue #1170](https://github.com/hynk-studio/augnes/issues/1170) confer no
continuing cleanup authority. See the [repository reduction policy](docs/REPOSITORY_REDUCTION_SCOPE.md).

### Historical note

An earlier version placed third in the OpenAI Discord community’s “Build
a System, Not a Prompt” developer challenge. The [Build Week judge guide](docs/submission/openai-build-week/JUDGE_GUIDE.md)
describes an earlier evaluation.

</details>

## License

Augnes adopts the [Mozilla Public License 2.0](LICENSE.md) (`MPL-2.0`) for
all project-authored Augnes software, beginning with the first revision of
the canonical `hynk-studio/augnes` `main` branch containing this notice.
This includes the local runtime and Companion, Web application, adapters,
plugins, build tools and tests. The same license covers project-authored
software configuration, runnable examples and guides to installing, running
and recovering Augnes.

Third-party software and assets retain their own licenses, including the
bundled [Inter font (SIL Open Font License 1.1)](app/fonts/Inter-OFL-1.1.txt).
Users' work records, separately supplied datasets and model weights retain
their own permissions.
