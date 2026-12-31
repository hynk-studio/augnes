import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { readCodexRollingHistoryV01, reserveCodexProbeSupplementV01 } from "../lib/vnext/native-host/codex-rolling-history";
import {
  CODEX_ROLLING_CANDIDATE_VERSION_V01 as version, codexRollingFingerprintV01 as digest,
} from "../lib/vnext/native-host/codex-rolling-stable-candidate";

export function testCodexRollingHistoryV01(root: string) {
  if (process.platform === "win32") return; // The rolling store requires Unix file modes.
  const directory = mkdtempSync(path.join(root, "history-"));
  const receipt = path.join(directory, "rust-v0.153.4-darwin-arm64.json");
  const claim = receipt + ".ordinary-canary-claimed", result = receipt + ".ordinary-canary-result.json";
  const candidate = { version: "0.153.4", release_tag: "rust-v0.153.4", platform: "darwin", architecture: "arm64" };
  const native = { native_executable_sha256: digest("binary") };
  const cleanup = { disposable_staging_removed: true, process_settled: true, streams_closed: true };
  const original = { candidate, native, cleanup, receipt_version: version, disposition: "HOLD_INCOMPATIBLE_OR_UNCLEAR_DELTA" };
  const receipt_fingerprint = digest(original);
  const timeout = { candidate, native, candidate_receipt_fingerprint: receipt_fingerprint, binding_consumed: true,
    adapter_settlement_passed: true, owned_processes_remaining: 0, disposable_state_removed: true,
    disposition: "HOLD_AUTHENTICATED_CANARY_CONTRACT", error: "codex_rpc_timeout" };
  const put = (file: string, value: string) => writeFileSync(file, value, { mode: 0o600 });
  const scan = () => readCodexRollingHistoryV01(directory, version);
  const refuse = () => assert.throws(scan, /codex_rolling_existing_evidence_invalid/);
  try {
    const contents = JSON.stringify({ ...original, receipt_fingerprint });
    const consumed = receipt_fingerprint + "\n";
    const held = JSON.stringify({ ...timeout, fingerprint: digest(timeout) });
    const supplement = receipt + ".probe-supplement";
    mkdirSync(supplement, { mode: 0o700 }); refuse(); rmSync(supplement, { recursive: true });
    put(result, held); refuse(); // Orphaned result.
    put(receipt, contents); refuse(); // No claim.
    put(claim, "unrelated\n"); refuse();
    put(claim, consumed);
    assert.equal(reserveCodexProbeSupplementV01(receipt), path.join(supplement, path.basename(receipt)));
    assert.throws(() => reserveCodexProbeSupplementV01(receipt), { code: "EEXIST" });
    mkdirSync(receipt + ".reviewed-reentry-" + "1".repeat(64), { mode: 0o700 });
    assert.deepEqual(scan(), ["0.153.4"]);
    for (const [file, expected] of [[receipt, contents], [claim, consumed], [result, held]] as const)
      assert.equal(readFileSync(file, "utf8"), expected);

    for (const change of [{ candidate_receipt_fingerprint: digest("other") }, { native: {} }, { candidate: {} },
      { binding_consumed: false }, { adapter_settlement_passed: false }, { owned_processes_remaining: 1 }]) {
      const changed = { ...timeout, ...change };
      put(result, JSON.stringify({ ...changed, fingerprint: digest(changed) })); refuse();
    }
    put(result, JSON.stringify({ ...timeout, fingerprint: digest("other") })); refuse();
    rmSync(result); assert.deepEqual(scan(), ["0.153.4"]); // Claim remains consumed.
    symlinkSync(receipt, result); refuse(); rmSync(result);
    for (const name of [receipt + ".pending", receipt + ".other.json", path.join(directory, "rust-v0.154.0-darwin-arm64.json")]) {
      put(name, contents); refuse(); rmSync(name);
    }
    const unsettled = { ...original, cleanup: { ...cleanup, process_settled: false } };
    put(receipt, JSON.stringify({ ...unsettled, receipt_fingerprint: digest(unsettled) }));
    put(claim, digest(unsettled) + "\n"); refuse();
    put(receipt, "{}"); refuse();
    rmSync(receipt); refuse(); // Missing parent for the claim and both reservations.
  } finally { rmSync(directory, { recursive: true }); }
}
