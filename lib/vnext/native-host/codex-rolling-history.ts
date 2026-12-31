import { lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync } from "node:fs";
import path from "node:path";
import { canonicalizeProtocolValueV01, createProtocolSha256V01, isProtocolRecordV01 } from "../protocol-primitives";

const receiptName = /^(rust-v((?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*))-darwin-arm64\.json)(.*)$/u;
const claimSuffix = ".ordinary-canary-claimed";
const resultSuffix = ".ordinary-canary-result.json";
const supplementSuffix = ".probe-supplement";

export function reserveCodexProbeSupplementV01(receiptPath: string): string {
  const directory = receiptPath + supplementSuffix;
  mkdirSync(directory, { mode: 0o700 });
  return path.join(directory, path.basename(receiptPath));
}

const digest = (value: unknown) => createProtocolSha256V01(canonicalizeProtocolValueV01(value));
const invalid = () => new Error("codex_rolling_existing_evidence_invalid");

function readPrivate(file: string): string {
  const stat = lstatSync(file);
  if (!stat.isFile() || stat.nlink !== 1 || (stat.mode & 0o077) !== 0 ||
      stat.size > 16 * 1024 * 1024 || realpathSync.native(file) !== file) throw invalid();
  return readFileSync(file, "utf8");
}

function readRecord(file: string) {
  const raw = readPrivate(file);
  let value: unknown;
  try { value = JSON.parse(raw); } catch { throw invalid(); }
  if (!isProtocolRecordV01(value)) throw invalid();
  return value;
}

/** Inventory only. Old evidence still counts after changes to the production pin
 * and registry. No historical outcome can grant a launch or another attempt. */
export function readCodexRollingHistoryV01(directory: string, receiptVersion: string): string[] {
  const names = readdirSync(directory);
  if (names.filter(name => name.endsWith(".json")).length > 1_000)
    throw new Error("codex_rolling_evidence_inventory_bound_exceeded");
  const present = new Set(names);
  const versions: string[] = [];
  for (const name of names) {
    const match = receiptName.exec(name);
    if (!match || !present.has(match[1])) throw invalid();
    const [, , version, suffix] = match;
    const file = path.join(directory, name);
    if (suffix) {
      // Sidecars are checked with their parent, independent of directory order.
      if (suffix === claimSuffix || suffix === resultSuffix) continue;
      if (suffix !== supplementSuffix && !/^\.reviewed-reentry-[a-f0-9]{64}$/u.test(suffix)) throw invalid();
      const stat = lstatSync(file);
      if (!stat.isDirectory() || (stat.mode & 0o077) !== 0) throw invalid();
      continue; // Subdirectories own their distinct reservations.
    }
    const { receipt_fingerprint, ...receipt } = readRecord(file);
    const { candidate, native, cleanup } = receipt;
    if (receipt.receipt_version !== receiptVersion || receipt_fingerprint !== digest(receipt) ||
        !isProtocolRecordV01(candidate) || candidate.version !== version || candidate.release_tag !== `rust-v${version}` ||
        candidate.platform !== "darwin" || candidate.architecture !== "arm64" ||
        !isProtocolRecordV01(cleanup) || cleanup.disposable_staging_removed !== true ||
        cleanup.process_settled !== true || cleanup.streams_closed !== true ||
        typeof receipt.disposition !== "string" || ![
          "NO_NEWER_STABLE", "HOLD_PROVIDER_FREE_CONTRACT", "HOLD_NONDETERMINISTIC_GATE",
          "HOLD_INTERRUPTED_OR_INCOMPLETE", "HOLD_INCOMPATIBLE_OR_UNCLEAR_DELTA",
          "HOLD_EXPLICIT_SEMANTIC_REVIEW_REQUIRED", "AUTHENTICATED_CANARY_REQUIRED",
        ].includes(receipt.disposition)) throw invalid();

    // A consumed claim can precede the result. The converse is invalid.
    const claimed = present.has(name + claimSuffix);
    if (claimed && (!isProtocolRecordV01(native) ||
        readPrivate(file + claimSuffix) !== `${receipt_fingerprint}\n`)) throw invalid();
    if (present.has(name + resultSuffix)) {
      const { fingerprint, ...result } = readRecord(file + resultSuffix);
      if (!claimed || result.receipt_version !== undefined ||
          fingerprint !== digest(result) || result.candidate_receipt_fingerprint !== receipt_fingerprint ||
          digest(result.candidate) !== digest(candidate) || digest(result.native) !== digest(native) ||
          result.binding_consumed !== true || result.disposition !== "HOLD_AUTHENTICATED_CANARY_CONTRACT" ||
          result.adapter_settlement_passed !== true || result.disposable_state_removed !== true ||
          result.owned_processes_remaining !== 0) throw invalid();
    }
    versions.push(version);
  }
  return versions;
}
