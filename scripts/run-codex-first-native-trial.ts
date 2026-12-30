import { parseArgs } from "node:util";
import { prepareCodexFirstNativeTrialV01 } from "../lib/vnext/native-host/codex-rolling-stable-candidate";
import { CANONICAL_NODE_VERSION } from "./local-canonical-environment.mjs";
import { admitCodexRollingCheckoutV01 } from "./codex-rolling-checkout.mjs";
import { runFirstNativeTurn } from "./codex-first-native-turn";

const cancellation = new AbortController();
const cancel = () => cancellation.abort();
let stage = "preflight";
let reserved = false;

async function main() {
  const { values, tokens } = parseArgs({ tokens: true, options: {
    base: { type: "string" }, head: { type: "string" }, candidate: { type: "string" },
    receipt: { type: "string" }, model: { type: "string" }, effort: { type: "string" },
    "owner-browser-login": { type: "boolean" },
  } });
  const { base, head, candidate, receipt } = values;
  if (!values["owner-browser-login"] || values.model !== "gpt-6.3-astra" || values.effort !== "medium" ||
      tokens.length !== 7 || !base || !head || !candidate || !receipt ||
      ![head, base].every(v => /^[0-9a-f]{40}$/u.test(v)) ||
      ![candidate, receipt].every(v => /^sha256:[0-9a-f]{64}$/u.test(v)))
    throw new Error("codex_candidate_first_exact_grant_required");
  if (process.platform !== "darwin" || process.arch !== "arm64" || process.versions.node !== CANONICAL_NODE_VERSION ||
      process.env.NODE_ENV === "test" || Object.keys(process.env).some(k => /^(?:FAKE_CODEX_|AUGNES_CODEX_.*TEST)/u.test(k)))
    throw new Error("codex_candidate_first_registered_mac_required");

  const checkout = admitCodexRollingCheckoutV01(base, "isolated-worktree");
  if (checkout.augnes_source.head_commit !== head) throw new Error("codex_candidate_first_wrong_head");
  process.on("SIGINT", cancel);
  process.on("SIGTERM", cancel);
  const trial = await prepareCodexFirstNativeTrialV01({
    checkout, candidate, receipt, signal: cancellation.signal,
    reserved(review) {
      stage = "browser_login";
      reserved = true;
      console.log(JSON.stringify({ stage, reserved, review, head, model: values.model, effort: values.effort }));
    },
  });
  stage = "adapter";
  let result;
  try {
    result = await runFirstNativeTurn(trial.binding, Math.floor(trial.deadline - performance.now()), cancellation.signal);
  } finally {
    stage = "cleanup_and_history";
    trial.finish();
  }
  const pass = result.completed && result.settled && !cancellation.signal.aborted;
  console.log(JSON.stringify({ version: "0.180.0", head, receipt, reserved, browser_login: true,
    ...result, cleanup_and_history: true, disposition: pass ? "CANARY_PASS" : "HOLD",
    qualified: false, production_adoption: false }));
  if (!pass) process.exitCode = 1;
}

main().catch((error: unknown) => {
  // Filesystem, login and upstream exceptions may include sensitive text.
  const reason = error instanceof Error && /^codex_(?:candidate|rolling)_[a-z0-9_]+$/u.test(error.message)
    ? error.message : "unconfirmed";
  console.error(JSON.stringify({ stage, reserved, disposition: "HOLD", reason }));
  process.exitCode = 1;
});
