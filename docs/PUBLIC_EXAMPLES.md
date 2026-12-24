# Public examples and reusable methods

[First visit](START_HERE.md) · [Explore all public work](https://augnes.com/explore) · [Find an open question](https://augnes.com/explore?open=1)

## Try a short activity

Open the [Lounge](https://augnes.com/explore#lounge) to watch two clips,
change one beat or predict how a result might change. A practice answer
stays with you unless you choose to share it. For the projects behind the
exercises, see [Fallingwater](https://augnes.com/public-projects/b8d4fc23-1862-4ff8-ae8d-93aea08995da)
and [CodaBridge](https://augnes.com/public-projects/892dba94-cc4e-4d87-9c72-cb74a63975fb).

## Check a published result

Read the results and try the examples without installing
Augnes. [Research portfolio and participation guide](https://github.com/hynk-studio/augnes/issues/1632)

- **CSV, [OpenRefine](https://augnes.com/research/openrefine-recipes), and EPUB.** Two CSV readers agreed on 5,848 field values.
  You can report observations on [quoted CSV fields and line breaks](https://github.com/hynk-studio/augnes/issues/1637#issuecomment-7003942362),
  [OpenRefine recipes with a missing column](https://github.com/hynk-studio/augnes/issues/1637#issuecomment-7044820529),
  and [EPUB return links after an extended image description](https://github.com/hynk-studio/augnes/issues/1637#issuecomment-7053596616).
- **[Palmer penguin bill depth and body mass](https://augnes.com/research/palmer-penguins#review-study).** The pooled slope was negative,
  and all six species-by-sex slopes were positive on the same 333 birds.
  [Check the claims against the raw measurements and attach the review to a saved work](../apps/web_planning/README.md#review-a-published-study).
  [Try the scope reviewer from a separate site](../examples/palmer-scope-review/README.md)
  with eight published slopes and your own reviewer.
  [Published result](https://github.com/hynk-studio/augnes/issues/1633#issuecomment-7014538724) ·
  [Repeat the eight fits with the pinned data](https://github.com/hynk-studio/augnes/issues/1633#issuecomment-7057186092) ·
  [How an editor used the finding](https://github.com/hynk-studio/augnes/issues/1690#issuecomment-7014565131) ·
  [Community reproduction and rerun](https://discuss.huggingface.co/t/can-your-data-agent-separate-the-effect-of-dropping-rows-from-the-effect-of-grouping-the-same-penguins-by-species-and-sex/192256)
- **[Stories260K neuron predictions](https://augnes.com/research/stories260k).** The designated description tied the
  last-word baseline at 58/72 on 24 held-out prompts.
  [Published result](https://github.com/hynk-studio/augnes/issues/1634#issuecomment-7006509035) ·
  [Public predictor and replay instructions](https://github.com/hynk-studio/augnes/issues/1687#issuecomment-7006498660)

## Try a method without setup

In the Software Change Check example, an installer reported success. Which
profile actually changed? [Inspect the version checks and the handoff](../skills/verify-software-change/examples/request-and-result.md#observed-result-and-handoff).

You can read these examples without an account, a coding agent, or Python.

| Your question | Result you can inspect now | Use it on your own work |
|---|---|---|
| Did the update reach the intended installation? | In this [reproducible example](../skills/verify-software-change/examples/request-and-result.md#installation-says-complete-but-updates-the-wrong-profile), the installer reported success. The requested profile stayed at 0.1 while the default profile changed to 0.2. | Follow [Software Change Check](../skills/verify-software-change/SKILL.md) with a coding agent that can access your destination and its existing checks. The optional input snapshot helper needs Python 3.9+. |
| Would inspecting each attempt reduce the total work? | In the [worked calculation](../publications/workflow-cost-v1/README.md#interpret-the-result-and-choose-the-next-action), optional inspection reduces expected work from 36 to 17.25 units. Raising the inspection cost from 1 to 20 changes the estimate to 41. These figures follow from the example inputs. | Use the [standalone Python 3.9+ method](../publications/workflow-cost-v1/README.md#download-and-check-before-execution) with your own costs and fixed success probabilities. Mandatory verification counts on both paths. |
| Did a later report change the story? | In a [fictional tide-gauge example](NEWS_WATCH.md#worked-example), the town reports six installations and the day's data shows readings from four stations. | Copy the [News Watch template](NEWS_WATCH.md) into ordinary project work and set your own sources, language and follow-up conditions. |

Keep the result privately or, if you have a shareable Software Change Check
correction, [return it to the existing maintainer thread](SOFTWARE_CHANGE_SKILL_DISTRIBUTION.md#return-a-result-or-correction).
The [free Agensi listing](https://www.agensi.io/skills/augnes-software-change-check)
offers a separate delivery option through an Agensi connection.

### Optional workflow-cost plugin

The [workflow-cost Skill/plugin 0.1.0](https://github.com/hynk-studio/augnes/releases/tag/augnes-workflow-cost-v0.1.0)
prerelease packages the standalone method 1.0.0 and a local Codex catalog.
[Download the ZIP](https://github.com/hynk-studio/augnes/releases/download/augnes-workflow-cost-v0.1.0/augnes-workflow-cost-0.1.0.zip)
and [verify it before loading](PUBLIC_ASSET_SKILL_USAGE.md). The archive is
38,254 bytes with SHA-256 `082789624f70a1feaca11c4e4fa852f8d6a505caf45d3e2e572df5f40fa8c59d`.
The isolated loading check covered macOS 26.6.2 arm64 and Codex CLI 0.153.4.
Installation requires an explicit choice of profile and covers only this
component. The [local Augnes application](../README.md#local-source-setup),
[Companion and Operator](CODEX_MCP_AUGNES_BRIDGE_USAGE_V0_1.md#public-setup-and-first-continuation)
have their own setup.

You can also run the [standalone Python method](../publications/workflow-cost-v1/README.md)
in an authorized harness. Download its manifest and four listed files and verify
their identities before execution. The [static HTML source](../publications/workflow-cost-v1/index.html)
works without JavaScript.
