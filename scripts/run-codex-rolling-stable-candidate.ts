import { parseArgs } from "node:util";
import { inspectCodexRollingStableV01, reviewCodexRollingReceiptV01, runCodexRollingStableCandidateV01 } from "../lib/vnext/native-host/codex-rolling-stable-candidate";
import { CANONICAL_NODE_VERSION } from "./local-canonical-environment.mjs";
import { admitCodexRollingCheckoutV01 } from "./codex-rolling-checkout.mjs";

async function main(): Promise<void> {
  const { values, tokens } = parseArgs({ tokens: true, options: {
    "review-receipt": { type: "string" }, "inspect-stable": { type: "boolean" }, "inspect-release": { type: "string" },
    "follow-stable": { type: "boolean" }, "probe-release": { type: "string" },
    base: { type: "string" }, "expect-candidate": { type: "string" },
    "checkout-context": { type: "string" }, supplement: { type: "string" }, review: { type: "string" },
  } });
  const modes = ["review-receipt", "inspect-stable", "inspect-release", "follow-stable", "probe-release"];
  if (modes.filter(name => Object.hasOwn(values, name)).length !== 1 || tokens.length !== Object.keys(values).length)
    throw new Error("codex_rolling_single_command_required");
  if (values["inspect-stable"] || values["inspect-release"] !== undefined) {
    if (tokens.length !== 1) throw new Error("codex_rolling_inspection_metadata_only");
    console.log(JSON.stringify(await inspectCodexRollingStableV01(undefined, values["inspect-release"]), null, 2));
    return;
  }

  const { base, supplement, review } = values;
  const tag = values["probe-release"], expected = values["expect-candidate"];
  const kind = values["checkout-context"] ?? "canonical";
  const digest = /^sha256:[a-f0-9]{64}$/u;
  if (values["review-receipt"] !== undefined) {
    if (tokens.length !== 2 || !expected || !digest.test(expected))
      throw new Error("codex_rolling_receipt_and_candidate_required");
    console.log(JSON.stringify(reviewCodexRollingReceiptV01(values["review-receipt"], expected), null, 2));
    return;
  }
  if (!base || !/^[a-f0-9]{40}$/u.test(base) || !["canonical", "isolated-worktree"].includes(kind) ||
      ((tag !== undefined || expected !== undefined) && !digest.test(expected ?? "")) ||
      ((supplement !== undefined || review !== undefined) &&
        (!tag || !digest.test(supplement ?? "") || !digest.test(review ?? ""))))
    throw new Error("codex_rolling_explicit_candidate_or_review_invalid");
  if (process.versions.node !== CANONICAL_NODE_VERSION || process.platform !== "darwin" || process.arch !== "arm64")
    throw new Error("codex_rolling_pinned_node_platform_required");

  const checkout = admitCodexRollingCheckoutV01(base, kind);
  const result = await runCodexRollingStableCandidateV01({
    ...checkout, release_tag: tag, expected_candidate_fingerprint: expected,
    supplement: supplement && review ? { prior_receipt_fingerprint: supplement, review_fingerprint: review } : undefined,
  });
  checkout.assertUnchanged();
  console.log(JSON.stringify(result, null, 2));
}
main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "codex_rolling_unavailable");
  process.exitCode = 1;
});
