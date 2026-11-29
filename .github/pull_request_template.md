# Summary / outcome

Use the applicable prompts below; omit unrelated fields. Scale the description
to the change. A template field does not create a new test or approval gate.

- What changed, and what outcome does this PR produce?
- For material method changes or improvement claims only: target/opportunity → working hypothesis → observed behavioral/result change; burden/cost limits; next decision/uncertainty (including no-change). Distinguish development, correctness, and usefulness evidence.

## Scope / changed responsibilities

- Changed responsibilities and files:
- Responsibilities intentionally preserved or delegated:
- User, data, runtime, Core/protocol, and compatibility impact:

## Authority / non-goals

- Authority impact:
- Non-goals and actions not taken:

Call out semantic, execution, external-effect, publication and merge authority changes.
A shorter description must preserve meaningful authority, safety, data and compatibility effects.

## Verification

- Focused checks and results:
- For added checks or reruns: concrete uncertainty and the decision they inform;
  retain applicable prior results and identify invalidated coverage.
- Local Canonical planner result, when applicable. If you used
  [`--selection`](https://github.com/hynk-studio/augnes/blob/main/.github/LOCAL_CANONICAL_VERIFICATION.md#choosing-checks-for-a-reviewed-change),
  summarize or link the proposed checks and the risk they cover.
- Deciding exact-head command and result, when applicable:
- Receipt path/fingerprint; execution/coverage, validity, safety and current-main applicability:
- Attempt family and any substantiated infrastructure repair/recovery:

Use the [verification policy](https://github.com/hynk-studio/augnes/blob/main/.github/LOCAL_CANONICAL_VERIFICATION.md) for applicability.
Ordinary prose may state “not applicable”; no invented planner result or receipt.

Include exact environment, Browser/App/MCP/runtime, migration, security,
publication, or structured-evidence details only when the PR actually uses or
changes those surfaces. Local evidence is review material, not hosted
reproduction, approval, publication authority, or merge authority.

## Skipped checks / remaining risks

- Explain why any selected checks did not run. Report planner exclusions separately when relevant.
- Required blockers and their resolution conditions, if any:
- Optional improvements and remaining limitations, if any:

Follow-up review focuses on corrections and their effects. Do not turn optional
suggestions into completion conditions or automatic follow-up tasks. Use the
[repository review principles](https://github.com/hynk-studio/augnes/blob/main/AGENTS.md#practical-review-and-closure).
