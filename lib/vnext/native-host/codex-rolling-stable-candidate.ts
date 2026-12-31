import {
  chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync,
  readdirSync, realpathSync, renameSync, rmSync, writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { CANONICAL_DARWIN_REPOSITORY_ROOT } from "../../../scripts/canonical-repository-identity.mjs";

import { CODEX_APP_SERVER_ADAPTER_VERSION_V01, probeCodexCredentialFreeExactProfileV01, boundedCodexChildEnvironmentV01 } from "./codex-app-server-adapter";
import { prepareCodexNativeCanaryLaunchV01, assertCodexScopedRuntimeArtifactV01, type ScopedCodexLaunchV01 } from "./codex-scoped-task";
import { observeReviewedCandidateCodexAppServerUserAgentV01 } from "./codex-app-server-user-agent";
import { extractDiscoveredCodexCandidateArchiveV01 } from "./codex-managed-runtime-store";
import {
  CANDIDATE_CONFIG_OVERRIDE_ARGS_V01, CODEX_0180_PROBE_ARGS_V01, assertCodex0180IdentityV01, observeCandidateConfigPolicyV01, codexFirstNativeServerArgsV01,
  observeCodex0180ProbePolicyV01, CODEX_ROLLING_VERSION_V01 as VERSION, isNewerCodexRollingStableV01,
  usesCodexDedicatedLoginProbeV01, CODEX_DEDICATED_PROBE_METHODS_V01, acceptsCodexDedicatedNotificationsV01,
} from "./codex-ordinary-runtime-candidate";
import { codexBoundAccountProfileForReviewV01, codexOrdinaryStartupPolicyV01 } from "./codex-runtime-implementation-binding";
import { readCodexRollingHistoryV01, reserveCodexProbeSupplementV01 } from "./codex-rolling-history";
import {
  assertFirstPrivateInputs, checkBrowserLoginHost, FIRST_LOGIN_ARGS, firstNativeEnvironment, FRESH_PERSONAL_SCOPE, reserveFirstLogin,
} from "./codex-first-native-login";
import { codexCandidateOrdinaryBrokerProfileFingerprintV01, provisionCodexCandidateOrdinaryAuthV01, containsCodexCredentialSecretShapeV01 } from "./codex-credential-broker";
import { assertCodexSyntheticAppServerPrefixV01, codexSyntheticAppServerPrefixForScanV01, resolveCodexSyntheticAppServerFixtureV01 } from "./codex-synthetic-app-server-fixture.mjs";
import {
  CODEX_QUALIFIED_RUNTIME_REGISTRY_FINGERPRINT_V01,
  CODEX_QUALIFIED_RUNTIME_REGISTRY_V01,
  selectPinnedCodexQualifiedRuntimeV01,
} from "./codex-qualified-runtime-registry";
import { canonicalizeProtocolValueV01, createProtocolSha256V01 } from "../protocol-primitives";

const API = "https://api.github.com/repos/openai/codex";
const SHA = /^[a-f0-9]{40}$/u;
const ASSET = "codex-aarch64-apple-darwin.tar.gz";
export const CODEX_ROLLING_CANDIDATE_VERSION_V01 = "codex_rolling_stable_candidate.v0.1";
export interface CodexRollingIdentityV01 {
  version: string;
  release_tag: string;
  release_id: number;
  release_published_at: string;
  tag_object: string;
  tagged_source_commit: string;
  source_tree: string;
  platform: "darwin";
  architecture: "arm64";
  upstream_target_triple: "aarch64-apple-darwin";
  qualified_provenance_asset: {
    acquisition_route: "standalone_release_tarball";
    asset_id: number;
    asset_name: string;
    size_bytes: number;
    digest: string;
    digest_mechanism: "official_github_release_asset_digest_sha256";
  };
}

type Probe = Awaited<ReturnType<typeof probeCodexCredentialFreeExactProfileV01>>;
export type CodexRollingDispositionV01 =
  | "NO_NEWER_STABLE" | "CANDIDATE_STAGED_GATE_PENDING"
  | "HOLD_PROVIDER_FREE_CONTRACT" | "HOLD_NONDETERMINISTIC_GATE"
  | "HOLD_CLEANUP" | "HOLD_INTERRUPTED_OR_INCOMPLETE"
  | "HOLD_INCOMPATIBLE_OR_UNCLEAR_DELTA" | "HOLD_EXPLICIT_SEMANTIC_REVIEW_REQUIRED"
  | "AUTHENTICATED_CANARY_REQUIRED";
export interface CodexRollingDeltaV01 {
  classification: "compatible_irrelevant_delta" | "behavior_bearing_review_required" | "incompatible_or_unclear";
  baseline_source_commit: string;
  candidate_source_commit: string;
  baseline_tree: string;
  candidate_tree: string;
  changed_paths: string[];
  reason: string;
}
export interface CodexRollingReceiptV01 {
  receipt_version: string;
  observed_at: string;
  augnes_source: { base_commit: string; head_commit: string; head_tree: string };
  registry_fingerprint: string;
  compatibility_profile_fingerprint: string;
  production_selection: { mode: "pinned_exact"; entry_id: string; version: string; lane: "ordinary_chatgpt_auth" };
  candidate: CodexRollingIdentityV01;
  native: null | { native_executable_sha256: string; extracted_native_size_bytes: number; archive_member_name: string };
  attempts: Probe[];
  delta: CodexRollingDeltaV01 | null;
  disposition: CodexRollingDispositionV01;
  authenticated_canary: "not_reached" | "separate_authorization_required";
  failure_reason: string | null;
  cleanup: { disposable_staging_removed: boolean; process_settled: boolean; streams_closed: boolean };
  authority: { candidate_evidence_only: true; qualified: false; production_adoption: false; provider_turn_authorized: false };
  receipt_fingerprint: string;
  probe_supplement?: {
    prior_receipt_fingerprint: string;
    review_fingerprint: string;
  };
  reviewed_reentry?: {
    authorization_ref: string;
    reason: "new_host_reported_client_version_rejection";
    prior_receipt_fingerprint: string;
    prior_canary_result_fingerprint: string;
    requested_model: "gpt-6-astra";
    requested_effort: "max";
  };
}

export function codexRollingFingerprintV01(value: unknown): string {
  return createProtocolSha256V01(canonicalizeProtocolValueV01(value));
}

/** Stable discovery is never an instruction to fall back to another registry candidate. */
export function freezeCodexRollingIdentityV01(input: {
  latest: unknown; release: unknown; ref: unknown; tag: unknown; commit: unknown;
}): CodexRollingIdentityV01 {
  const latest = record(input.latest);
  const release = record(input.release);
  const expectedTag = stableReleaseTagV01(latest);
  const version = expectedTag.slice("rust-v".length);
  for (const entry of [latest, release]) {
    if (entry.tag_name !== expectedTag || entry.draft !== false || entry.prerelease !== false ||
        !positive(entry.id) || entry.html_url !== `https://github.com/openai/codex/releases/tag/${expectedTag}` ||
        typeof entry.published_at !== "string" || !Number.isFinite(Date.parse(entry.published_at)))
      throw new Error("codex_rolling_release_identity_invalid");
  }
  const assets = (entry: Record<string, unknown>) => {
    if (!Array.isArray(entry.assets)) throw new Error("codex_rolling_asset_missing");
    const matched = entry.assets.map(record).filter((asset) => asset.name === ASSET);
    if (matched.length !== 1) throw new Error("codex_rolling_asset_ambiguous");
    const asset = matched[0]!;
    if (!positive(asset.id) || !positive(asset.size) || (asset.size as number) > 512 * 1024 * 1024 ||
        typeof asset.digest !== "string" || !/^sha256:[a-f0-9]{64}$/u.test(asset.digest) ||
        asset.browser_download_url !== `https://github.com/openai/codex/releases/download/${expectedTag}/${ASSET}`)
      throw new Error("codex_rolling_asset_identity_invalid");
    return { asset_id: asset.id as number, asset_name: ASSET, size_bytes: asset.size as number, digest: asset.digest };
  };
  const asset = assets(release);
  if (latest.id !== release.id || latest.published_at !== release.published_at ||
      codexRollingFingerprintV01(assets(latest)) !== codexRollingFingerprintV01(asset))
    throw new Error("codex_rolling_release_changed_during_discovery");
  const ref = record(input.ref), tag = record(input.tag), commit = record(input.commit);
  const refObject = record(ref.object), tagObject = record(tag.object), tree = record(commit.tree);
  if (ref.ref !== `refs/tags/${expectedTag}` || refObject.type !== "tag" ||
      !sha(refObject.sha) || tag.sha !== refObject.sha || tag.tag !== expectedTag ||
      tagObject.type !== "commit" || !sha(tagObject.sha) || commit.sha !== tagObject.sha || !sha(tree.sha))
    throw new Error("codex_rolling_tag_source_identity_invalid");
  // The official metadata and archive digest are provenance; no macOS signature is claimed.
  return Object.freeze({
    version, release_tag: expectedTag, release_id: release.id,
    release_published_at: release.published_at, tag_object: refObject.sha,
    tagged_source_commit: tagObject.sha, source_tree: tree.sha,
    platform: "darwin", architecture: "arm64", upstream_target_triple: "aarch64-apple-darwin",
    qualified_provenance_asset: Object.freeze({ acquisition_route: "standalone_release_tarball", ...asset,
      digest_mechanism: "official_github_release_asset_digest_sha256" }),
  }) as CodexRollingIdentityV01;
}

export { isNewerCodexRollingStableV01 };

const legacyMethods = ["initialize", "initialized", "account/read", "config/read"] as const;
function isDigest(value: unknown): value is string {
  return typeof value === "string" && /^sha256:[a-f0-9]{64}$/u.test(value);
}

/** Portable discovery. No evidence directory, attempt, archive or installed runtime. */
export async function inspectCodexRollingStableV01(expected?: string, releaseTag?: string) {
  // A named review follows the public tag and immutable release ID. Never
  // consult latest or silently change targets when an exact review fails.
  let candidate: CodexRollingIdentityV01;
  if (releaseTag === undefined) {
    candidate = await discoverCodexRollingStableV01();
  } else {
    if (!releaseTag.startsWith("rust-v") || !VERSION.test(releaseTag.slice(6)))
      throw new Error("codex_rolling_stable_release_invalid");
    const release = record(await githubJson(`${API}/releases/tags/${releaseTag}`));
    if (stableReleaseTagV01(release) !== releaseTag) throw new Error("codex_rolling_preview_changed");
    candidate = await resolveCodexRollingIdentityV01(release);
  }
  const candidate_fingerprint = codexRollingFingerprintV01(candidate);
  if (expected !== undefined && expected !== candidate_fingerprint)
    throw new Error("codex_rolling_preview_changed");
  const dedicated = usesCodexDedicatedLoginProbeV01(candidate.version);
  return {
    candidate, candidate_fingerprint,
    probe: dedicated ? "dedicated_chatgpt" : "legacy",
    required_methods: dedicated ? CODEX_DEDICATED_PROBE_METHODS_V01 : [...legacyMethods],
    authenticated_review_required: true, launch_authorized: false,
  } as const;
}

/** A failed first attempt can never yield READY, including fail-then-pass. */
export async function runCodexRollingCheapGateV01(probe: () => Promise<Probe>, confirmLegacyFailure = false): Promise<{
  attempts: Probe[]; disposition: "PASS" | CodexRollingDispositionV01;
}> {
  const attempts = [await probe()];
  if (!settled(attempts[0]!)) return { attempts, disposition: "HOLD_CLEANUP" };
  if (passed(attempts[0]!)) return { attempts, disposition: "PASS" };
  if (!confirmLegacyFailure) return { attempts, disposition: "HOLD_PROVIDER_FREE_CONTRACT" };
  attempts.push(await probe());
  if (!settled(attempts[1]!)) return { attempts, disposition: "HOLD_CLEANUP" };
  return { attempts, disposition: passed(attempts[1]!) ? "HOLD_NONDETERMINISTIC_GATE" : "HOLD_PROVIDER_FREE_CONTRACT" };
}
/** Only a stable first-attempt PASS may reach the exact source comparison. */
export async function runCodexRollingCandidateGatesV01(input: {
  probe: () => Promise<Probe>;
  compare: () => Promise<CodexRollingDeltaV01>;
  confirmLegacyFailure?: boolean;
}): Promise<{ disposition: CodexRollingDispositionV01; attempts: Probe[]; delta: CodexRollingDeltaV01 | null }> {
  const gate = await runCodexRollingCheapGateV01(input.probe, input.confirmLegacyFailure);
  if (gate.disposition !== "PASS") return { attempts: gate.attempts, disposition: gate.disposition, delta: null };
  const delta = await input.compare();
  return { attempts: gate.attempts, delta, disposition: dispositionForDelta(delta) };
}
function dispositionForDelta(delta: CodexRollingDeltaV01): CodexRollingDispositionV01 {
  switch (delta.classification) {
    case "compatible_irrelevant_delta": return "AUTHENTICATED_CANARY_REQUIRED";
    case "behavior_bearing_review_required": return "HOLD_EXPLICIT_SEMANTIC_REVIEW_REQUIRED";
    case "incompatible_or_unclear": return "HOLD_INCOMPATIBLE_OR_UNCLEAR_DELTA";
    default: throw new Error("codex_rolling_delta_invalid");
  }
}
function settled(probe: Probe): boolean {
  return probe.process_settled === true && probe.streams_closed === true && probe.cleanup_completed === true;
}
function passed(probe: Probe): boolean {
  if (probe.state !== "compatible_exact" || !settled(probe) || probe.private_environment_observed !== true ||
      probe.account_disposition !== "unauthenticated_empty_state" || !isDigest(probe.observed_policy_fingerprint) ||
      !probe.observed_cli_version || probe.observed_cli_version !== probe.cli_reported_version) return false;
  const dedicated = usesCodexDedicatedLoginProbeV01(probe.observed_cli_version);
  return JSON.stringify(probe.runtime_exercised_methods) === JSON.stringify(dedicated ? CODEX_DEDICATED_PROBE_METHODS_V01 : legacyMethods)
    && (!dedicated || acceptsCodexDedicatedNotificationsV01(probe));
}

/** Conservative exact-tree classifier. Changed schema or unclassified source never borrows compatibility. */
export function classifyCodexRollingDeltaV01(input: {
  baseline_source_commit: string; candidate_source_commit: string;
  baseline_tree: unknown; candidate_tree: unknown;
}): CodexRollingDeltaV01 {
  const before = treeEntries(input.baseline_tree), after = treeEntries(input.candidate_tree);
  const changed = [...new Set([...before.entries.keys(), ...after.entries.keys()])].filter(
    (name) => before.entries.get(name) !== after.entries.get(name),
  ).sort();
  const irrelevant = (name: string) => /^(?:docs\/|\.github\/ISSUE_TEMPLATE\/|sdk\/|codex-cli\/)/u.test(name) ||
    /^(?:README|CHANGELOG|CONTRIBUTING)\.md$/u.test(name);
  const relevant = (name: string) => /^codex-rs\/(?:app-server(?:-protocol)?|protocol|core|login|exec(?:-server)?|utils|process-hardening|cli|sandboxing)\//u.test(name) ||
    /^codex-rs\/(?:Cargo\.toml|Cargo\.lock|rust-toolchain\.toml)$/u.test(name);
  const schema = changed.some((name) => name.startsWith("codex-rs/app-server-protocol/schema/"));
  const documentationOnly = changed.every(irrelevant);
  const behaviorOnly = changed.every((name) => relevant(name) || irrelevant(name));
  const removed = changed.some((name) => before.entries.has(name) && !after.entries.has(name) && !irrelevant(name));
  return {
    classification: schema || removed || !behaviorOnly && !documentationOnly ? "incompatible_or_unclear" :
      documentationOnly ? "compatible_irrelevant_delta" : "behavior_bearing_review_required",
    baseline_source_commit: input.baseline_source_commit, candidate_source_commit: input.candidate_source_commit,
    baseline_tree: before.sha, candidate_tree: after.sha, changed_paths: changed.filter((name) => !irrelevant(name)),
    reason: schema ? "changed_exact_protocol_schema_requires_review_no_additive_inference" : removed ? "removed_source_requires_review" :
      documentationOnly ? "exact_runtime_and_schema_unchanged" : behaviorOnly ? "changed_runtime_source_requires_explicit_semantic_review" : "unclassified_upstream_delta",
  };
}
function treeEntries(value: unknown): { sha: string; entries: Map<string, string> } {
  const tree = record(value);
  if (!sha(tree.sha) || tree.truncated !== false || !Array.isArray(tree.tree) || tree.tree.length > 100_000)
    throw new Error("codex_rolling_source_tree_incomplete");
  const entries = new Map<string, string>();
  for (const item of tree.tree) {
    const entry = record(item);
    if (typeof entry.path !== "string" || !entry.path || entry.path.startsWith("/") || entry.path.split("/").includes("..") ||
        !sha(entry.sha) || typeof entry.mode !== "string" || !["blob", "tree", "commit"].includes(String(entry.type)) || entries.has(entry.path))
      throw new Error("codex_rolling_source_tree_invalid");
    if (entry.type !== "tree") entries.set(entry.path, `${entry.mode}:${entry.type}:${entry.sha}`);
  }
  if (!entries.has("codex-rs/app-server-protocol/schema/json/codex_app_server_protocol.schemas.json") ||
      !entries.has("codex-rs/app-server/src/lib.rs")) throw new Error("codex_rolling_source_schema_coverage_missing");
  return { sha: tree.sha, entries };
}

/** Exactly one latest read per cycle. Later resolution uses only the selected release ID/tag. */
export async function discoverCodexRollingStableV01(): Promise<CodexRollingIdentityV01> {
  const latest = record(await githubJson(`${API}/releases/latest`));
  return resolveCodexRollingIdentityV01(latest);
}
function stableReleaseTagV01(release: Record<string, unknown>): string {
  if (typeof release.tag_name !== "string" || !release.tag_name.startsWith("rust-v") ||
      !VERSION.test(release.tag_name.slice("rust-v".length)) || release.draft !== false ||
      release.prerelease !== false || !positive(release.id))
    throw new Error("codex_rolling_stable_release_invalid");
  return release.tag_name;
}
async function resolveCodexRollingIdentityV01(latest: Record<string, unknown>): Promise<CodexRollingIdentityV01> {
  const releaseTag = stableReleaseTagV01(latest);
  const release = await githubJson(`${API}/releases/${latest.id}`);
  const ref = record(await githubJson(`${API}/git/ref/tags/${releaseTag}`));
  const refObject = record(ref.object);
  if (refObject.type !== "tag" || !sha(refObject.sha)) throw new Error("codex_rolling_tag_source_identity_invalid");
  const tag = record(await githubJson(`${API}/git/tags/${refObject.sha}`));
  const object = record(tag.object);
  if (object.type !== "commit" || !sha(object.sha)) throw new Error("codex_rolling_tag_source_identity_invalid");
  const commit = await githubJson(`${API}/git/commits/${object.sha}`);
  return freezeCodexRollingIdentityV01({ latest, release, ref, tag, commit });
}
/** Revalidate only this frozen tuple. A new latest release has no bearing on it. */
export async function reverifyCodexRollingIdentityV01(candidate: CodexRollingIdentityV01): Promise<void> {
  const asset = candidate.qualified_provenance_asset;
  const snapshot = {
    id: candidate.release_id, tag_name: candidate.release_tag, draft: false, prerelease: false,
    published_at: candidate.release_published_at,
    html_url: `https://github.com/openai/codex/releases/tag/${candidate.release_tag}`,
    assets: [{ id: asset.asset_id, name: asset.asset_name, size: asset.size_bytes, digest: asset.digest,
      browser_download_url: `https://github.com/openai/codex/releases/download/${candidate.release_tag}/${asset.asset_name}` }],
  };
  if (codexRollingFingerprintV01(await resolveCodexRollingIdentityV01(snapshot)) !== codexRollingFingerprintV01(candidate))
    throw new Error("codex_rolling_frozen_identity_changed");
}

/** Later builds share the strict probe, never the reviewed build's identity. */
export function codexRollingProbeProfileV01(candidate: CodexRollingIdentityV01, nativeSha256: string) {
  if (!usesCodexDedicatedLoginProbeV01(candidate.version)) {
    return { args: CANDIDATE_CONFIG_OVERRIDE_ARGS_V01, observe: observeCandidateConfigPolicyV01 };
  }
  if (candidate.release_tag !== `rust-v${candidate.version}` || candidate.platform !== "darwin" ||
      candidate.architecture !== "arm64" || candidate.upstream_target_triple !== "aarch64-apple-darwin" ||
      !sha(candidate.tagged_source_commit) || !isDigest(candidate.qualified_provenance_asset.digest) ||
      !isDigest(nativeSha256))
    throw new Error("codex_candidate_identity_mismatch");
  if (candidate.version === "0.180.0")
    assertCodex0180IdentityV01(candidate.tagged_source_commit, candidate.qualified_provenance_asset.digest, nativeSha256);
  return { args: CODEX_0180_PROBE_ARGS_V01, observe: observeCodex0180ProbePolicyV01 };
}

interface RollingInput {
  augnes_source: CodexRollingReceiptV01["augnes_source"];
  evidence_directory: string;
  assertUnchanged?: () => void;
  assertProbeChanged?: (previous: RollingInput["augnes_source"]) => void;
  expected_candidate_fingerprint?: string;
  release_tag?: string;
  supplement?: CodexRollingReceiptV01["probe_supplement"];
}

/** One manual invocation. A named release always needs its approved tuple. */
export async function runCodexRollingStableCandidateV01(input: RollingInput): Promise<{
  receipt: CodexRollingReceiptV01; receipt_path: string; reused: boolean;
}> {
  if (process.platform !== "darwin" || process.arch !== "arm64") throw new Error("codex_rolling_platform_unsupported");
  if (Object.values(input.augnes_source).some((value) => !sha(value))) throw new Error("codex_rolling_augnes_source_invalid");
  if ((input.release_tag !== undefined && !isDigest(input.expected_candidate_fingerprint)) ||
      (input.supplement !== undefined && input.release_tag === undefined))
    throw new Error("codex_rolling_explicit_candidate_required");
  const { candidate } = await inspectCodexRollingStableV01(input.expected_candidate_fingerprint, input.release_tag);
  input.assertUnchanged?.();
  return runCodexCandidateCycleV01(input, candidate);
}

/** Trusted local, explicit review only. No updater/worker/UI calls this entry.
 * The old failed receipt and consumed claim remain immutable. A new exclusive
 * claim adjacent to that receipt prevents changing output directories from
 * renewing this review's allowance. follow_stable still skips terminal history. */
export async function runCodexReviewedCandidateReentryV01(input: {
  augnes_source: CodexRollingReceiptV01["augnes_source"];
  historical_receipt_path: string;
  authorization_ref: string;
  prior_receipt_fingerprint: string;
  prior_canary_result_fingerprint: string;
  archive_bytes: Buffer;
}): Promise<{ receipt: CodexRollingReceiptV01; receipt_path: string; reused: boolean }> {
  const historical = input.historical_receipt_path;
  if (Object.values(input.augnes_source).some((value) => !SHA.test(value))) throw new Error("codex_rolling_augnes_source_invalid");
  const read = (file: string) => {
    const s = lstatSync(file);
    if (!s.isFile() || s.isSymbolicLink() || (s.mode & 0o077) !== 0 || s.size > 16 * 1024 * 1024 || realpathSync.native(file) !== file)
      throw new Error("codex_candidate_reentry_history_invalid");
    return readFileSync(file, "utf8");
  };
  if (!/^https:\/\/github\.com\/hynk-studio\/augnes\/issues\/1234#issuecomment-[1-9][0-9]*$/u.test(input.authorization_ref))
    throw new Error("codex_candidate_reentry_review_invalid");
  const prior = JSON.parse(read(historical)) as CodexRollingReceiptV01;
  const { receipt_fingerprint, ...priorMaterial } = prior;
  const result = record(JSON.parse(read(`${historical}.ordinary-canary-result.json`)));
  const { fingerprint, ...resultMaterial } = result;
  if (prior.receipt_version !== CODEX_ROLLING_CANDIDATE_VERSION_V01 || prior.reviewed_reentry ||
      !prior.native || prior.attempts?.length !== 1 || !passed(prior.attempts[0]!) ||
      !["AUTHENTICATED_CANARY_REQUIRED", "HOLD_EXPLICIT_SEMANTIC_REVIEW_REQUIRED", "HOLD_INCOMPATIBLE_OR_UNCLEAR_DELTA"].includes(prior.disposition) ||
      receipt_fingerprint !== input.prior_receipt_fingerprint || receipt_fingerprint !== codexRollingFingerprintV01(priorMaterial) ||
      fingerprint !== input.prior_canary_result_fingerprint || fingerprint !== codexRollingFingerprintV01(resultMaterial) ||
      result.candidate_receipt_fingerprint !== receipt_fingerprint || result.binding_consumed !== true ||
      result.disposition !== "HOLD_AUTHENTICATED_CANARY_CONTRACT" || result.adapter_settlement_passed !== true ||
      result.disposable_state_removed !== true || result.owned_processes_remaining !== 0 ||
      codexRollingFingerprintV01(result.candidate) !== codexRollingFingerprintV01(prior.candidate) ||
      codexRollingFingerprintV01(result.native) !== codexRollingFingerprintV01(prior.native) ||
      read(`${historical}.ordinary-canary-claimed`) !== `${receipt_fingerprint}\n` ||
      !isNewerCodexRollingStableV01(prior.candidate.version, selectPinnedCodexQualifiedRuntimeV01().artifact.version))
    throw new Error("codex_candidate_reentry_history_invalid");
  const reentry: NonNullable<CodexRollingReceiptV01["reviewed_reentry"]> = {
    authorization_ref: input.authorization_ref, reason: "new_host_reported_client_version_rejection",
    prior_receipt_fingerprint: receipt_fingerprint, prior_canary_result_fingerprint: input.prior_canary_result_fingerprint,
    requested_model: "gpt-6-astra", requested_effort: "max",
  };
  const directory = `${historical}.reviewed-reentry-${codexRollingFingerprintV01(reentry).slice(7)}`;
  // mkdir is an exclusive persistent reservation, including interrupted gates.
  // Never remove or reuse it to retry. A future review is a distinct entry.
  mkdirSync(directory, { mode: 0o700 });
  return runCodexCandidateCycleV01({ augnes_source: input.augnes_source, evidence_directory: directory },
    prior.candidate, { provenance: reentry, archive_bytes: input.archive_bytes });
}

/** The local operator records the separately reviewed decision. A digest
 * cannot grant access. Only settled, credential-free failures are eligible. */
export function reviewCodexProbeSupplementV01(
  prior: CodexRollingReceiptV01, source: RollingInput["augnes_source"],
  review: NonNullable<RollingInput["supplement"]>,
) {
  const probe = prior.attempts[0];
  if (!usesCodexDedicatedLoginProbeV01(prior.candidate.version) || prior.reviewed_reentry !== undefined || prior.probe_supplement !== undefined ||
      prior.disposition !== "HOLD_PROVIDER_FREE_CONTRACT" || prior.authenticated_canary !== "not_reached" ||
      prior.failure_reason !== null || prior.delta !== null || !prior.native || !isDigest(prior.native.native_executable_sha256) ||
      prior.attempts.length !== 1 || !probe || !settled(probe) ||
      !["unavailable", "method_shape_mismatch", "semantic_profile_mismatch"].includes(probe.state) ||
      probe.executable_fingerprint !== prior.native.native_executable_sha256 ||
      probe.cli_reported_version !== prior.candidate.version || probe.private_environment_observed !== true ||
      prior.cleanup.disposable_staging_removed !== true || prior.cleanup.process_settled !== true ||
      prior.cleanup.streams_closed !== true || !sha(prior.augnes_source.head_tree) ||
      prior.augnes_source.head_tree === source.head_tree || !sha(source.head_tree) ||
      review.prior_receipt_fingerprint !== prior.receipt_fingerprint || !isDigest(review.review_fingerprint))
    throw new Error("codex_rolling_supplement_ineligible");
  return { prior_receipt_fingerprint: prior.receipt_fingerprint, review_fingerprint: review.review_fingerprint };
}

async function runCodexCandidateCycleV01(input: RollingInput, candidate: CodexRollingIdentityV01, reentry?: {
  provenance: NonNullable<CodexRollingReceiptV01["reviewed_reentry"]>; archive_bytes: Buffer;
}): Promise<{ receipt: CodexRollingReceiptV01; receipt_path: string; reused: boolean }> {
  if (process.platform !== "darwin" || process.arch !== "arm64") throw new Error("codex_rolling_platform_unsupported");
  if (Object.values(input.augnes_source).some((value) => !SHA.test(value))) throw new Error("codex_rolling_augnes_source_invalid");
  const production = selectPinnedCodexQualifiedRuntimeV01({ lane: "ordinary_chatgpt_auth" });
  const directory = realpathSync.native(input.evidence_directory);
  const dirStat = lstatSync(input.evidence_directory);
  if (directory !== path.resolve(input.evidence_directory) || !dirStat.isDirectory() || dirStat.isSymbolicLink() || (dirStat.mode & 0o077) !== 0)
    throw new Error("codex_rolling_evidence_directory_invalid");
  let receiptPath = path.join(directory, `${candidate.release_tag}-${candidate.platform}-${candidate.architecture}.json`);
  let supplement: CodexRollingReceiptV01["probe_supplement"];
  let expectedNative: string | undefined;
  if (existsSync(receiptPath)) {
    const existing = lstatSync(receiptPath);
    if (!existing.isFile() || existing.nlink !== 1 || (existing.mode & 0o077) || existing.size > 16 * 1024 * 1024)
      throw new Error("codex_rolling_receipt_invalid");
    const receipt = JSON.parse(readFileSync(receiptPath, "utf8")) as CodexRollingReceiptV01;
    const { receipt_fingerprint, ...material } = receipt;
    if (receipt.receipt_version !== CODEX_ROLLING_CANDIDATE_VERSION_V01 ||
        codexRollingFingerprintV01(receipt.authority) !== codexRollingFingerprintV01({ candidate_evidence_only: true, qualified: false, production_adoption: false, provider_turn_authorized: false }) ||
        !Array.isArray(receipt.attempts) || receipt.attempts.length > 2 ||
        receipt.compatibility_profile_fingerprint !== production.compatibility_profile.fingerprint ||
        receipt_fingerprint !== codexRollingFingerprintV01(material) ||
        codexRollingFingerprintV01(receipt.candidate) !== codexRollingFingerprintV01(candidate) ||
        receipt.registry_fingerprint !== CODEX_QUALIFIED_RUNTIME_REGISTRY_FINGERPRINT_V01)
      throw new Error("codex_rolling_existing_evidence_mismatch_no_retry");
    // Even an interrupted/pending record is terminal for automatic invocation.
    if (receipt.disposition === "CANDIDATE_STAGED_GATE_PENDING")
      throw new Error("codex_rolling_interrupted_candidate_no_retry");
    if (input.supplement === undefined) {
      readCodexRollingHistoryV01(directory, CODEX_ROLLING_CANDIDATE_VERSION_V01);
      return { receipt, receipt_path: receiptPath, reused: true };
    }
    supplement = reviewCodexProbeSupplementV01(receipt, input.augnes_source, input.supplement);
    if (!input.assertProbeChanged) throw new Error("codex_rolling_checker_change_required");
    input.assertProbeChanged(receipt.augnes_source);
    expectedNative = receipt.native!.native_executable_sha256;
  } else if (input.supplement !== undefined) {
    throw new Error("codex_rolling_prior_receipt_required");
  }
  const previousVersions = CODEX_QUALIFIED_RUNTIME_REGISTRY_V01.artifacts
    .filter((artifact) => artifact.platform === candidate.platform && artifact.architecture === candidate.architecture)
    .map((artifact) => artifact.version);
  const history = readCodexRollingHistoryV01(directory, CODEX_ROLLING_CANDIDATE_VERSION_V01);
  if (supplement) {
    // One directory per original receipt, regardless of new review, checkout
    // or code revision. An interrupted reservation still consumes the slot.
    if ([".ordinary-canary-claimed", ".ordinary-canary-result.json"].some(suffix =>
        lstatSync(receiptPath + suffix, { throwIfNoEntry: false })) ||
        !previousVersions.every(v => isNewerCodexRollingStableV01(candidate.version, v)) ||
        history.some(v => isNewerCodexRollingStableV01(v, candidate.version)))
      throw new Error("codex_rolling_supplement_ineligible");
    receiptPath = reserveCodexProbeSupplementV01(receiptPath);
  } else {
    previousVersions.push(...history);
  }
  const receiptRoot = path.dirname(receiptPath);
  const parent = supplement ? lstatSync(receiptRoot) : dirStat;
  let receipt: CodexRollingReceiptV01 = {
    receipt_version: CODEX_ROLLING_CANDIDATE_VERSION_V01, observed_at: new Date().toISOString(),
    augnes_source: input.augnes_source, registry_fingerprint: CODEX_QUALIFIED_RUNTIME_REGISTRY_FINGERPRINT_V01,
    compatibility_profile_fingerprint: production.compatibility_profile.fingerprint,
    production_selection: { mode: "pinned_exact", lane: "ordinary_chatgpt_auth", entry_id: production.artifact.entry_id, version: production.artifact.version },
    candidate, native: null, attempts: [], delta: null, disposition: "HOLD_INTERRUPTED_OR_INCOMPLETE", authenticated_canary: "not_reached", failure_reason: null,
    cleanup: { disposable_staging_removed: false, process_settled: true, streams_closed: true },
    authority: { candidate_evidence_only: true, qualified: false, production_adoption: false, provider_turn_authorized: false }, receipt_fingerprint: "",
    ...(reentry ? { reviewed_reentry: reentry.provenance } : {}),
    ...(supplement ? { probe_supplement: supplement } : {}),
  };
  const persist = (initial = false) => {
    const current = lstatSync(receiptRoot);
    if (!current.isDirectory() || current.dev !== parent.dev || current.ino !== parent.ino ||
        (current.mode & 0o077) || realpathSync.native(receiptRoot) !== receiptRoot)
      throw new Error("codex_rolling_evidence_directory_invalid");
    const { receipt_fingerprint: ignored, ...material } = receipt;
    void ignored;
    receipt = { ...material, receipt_fingerprint: codexRollingFingerprintV01(material) };
    const target = initial ? receiptPath : `${receiptPath}.pending`;
    writeFileSync(target, `${JSON.stringify(receipt, null, 2)}\n`, { flag: "wx", mode: 0o600 });
    if (!initial) renameSync(target, receiptPath);
  };
  persist(true); // Exclusive exact-identity claim before any acquisition or launch.
  if (!reentry && !previousVersions.every((version) => isNewerCodexRollingStableV01(candidate.version, version))) {
    receipt.disposition = "NO_NEWER_STABLE";
    receipt.cleanup.disposable_staging_removed = true;
    persist();
    return { receipt, receipt_path: receiptPath, reused: false };
  }
  let root: string | null = null;
  try {
    root = realpathSync.native(mkdtempSync(path.join(os.tmpdir(), "augnes-codex-rolling-")));
    chmodSync(root, 0o700);
    const extractionRoot = path.join(root, "artifact"), stateParent = path.join(root, "state"), executionRoot = path.join(root, "execution"), emptyPath = path.join(root, "path");
    for (const target of [extractionRoot, stateParent, executionRoot, emptyPath]) mkdirSync(target, { mode: 0o700 });
    await reverifyCodexRollingIdentityV01(candidate);
    const archive = reentry?.archive_bytes ?? await boundedFetch(`https://github.com/openai/codex/releases/download/${candidate.release_tag}/${ASSET}`,
      candidate.qualified_provenance_asset.size_bytes, "application/octet-stream", 120_000);
    const native = extractDiscoveredCodexCandidateArchiveV01({ artifact: candidate, archive_bytes: archive, destination: extractionRoot });
    receipt.native = { native_executable_sha256: native.native_executable_sha256,
      extracted_native_size_bytes: native.extracted_native_size_bytes, archive_member_name: native.archive_member_name };
    if (expectedNative !== undefined && native.native_executable_sha256 !== expectedNative)
      throw new Error("codex_rolling_supplement_identity_changed");
    receipt.disposition = "CANDIDATE_STAGED_GATE_PENDING";
    persist();
    const policy = codexRollingProbeProfileV01(candidate, native.native_executable_sha256);
    input.assertUnchanged?.();
    const gate = await runCodexRollingCandidateGatesV01({ confirmLegacyFailure: !usesCodexDedicatedLoginProbeV01(candidate.version), probe: async () => {
      receipt.disposition = "HOLD_INTERRUPTED_OR_INCOMPLETE";
      persist();
      const probe = await probeCodexCredentialFreeExactProfileV01({
        command: native.native_executable, expected_executable_fingerprint: native.native_executable_sha256,
        executable_identity_class: "qualification_candidate_rolling_stable", accepted_exact_identity: true,
        expected_cli_version: candidate.version, config_override_args: policy.args,
        run_cli_version_probe: true, require_unauthenticated_account: true,
        allowed_notifications: [...production.compatibility_profile.semantics.notifications.bounded_observed_optional,
          ...production.compatibility_profile.semantics.notifications.ignored_optional],
        observe_semantic_profile: ({ initialized, config }) => {
          const userAgent = observeReviewedCandidateCodexAppServerUserAgentV01({
            raw_user_agent: initialized.userAgent, expected_client_name: "augnes-semantic-preflight",
            expected_client_version: CODEX_APP_SERVER_ADAPTER_VERSION_V01, expected_codex_cli_version: candidate.version,
          });
          return { observed_cli_version: userAgent.codex_cli_version, observed_security_policy_fingerprint: policy.observe(config) };
        },
        state_parent: stateParent, repository_root: executionRoot,
        base_environment: { PATH: emptyPath, LANG: "C", LC_ALL: "C", TZ: "UTC", NO_COLOR: "1" },
      });
      if (readdirSync(stateParent).length !== 0) probe.cleanup_completed = false;
      receipt.attempts.push(probe);
      receipt.cleanup.process_settled = receipt.attempts.every((attempt) => attempt.process_settled);
      receipt.cleanup.streams_closed = receipt.attempts.every((attempt) => attempt.streams_closed);
      persist(); // A crash cannot lose an attempt and silently grant another budget.
      return probe;
    }, compare: async () => {
      // Fetch no source/schema comparison until the cheap runtime gate passes.
      receipt.disposition = "HOLD_INCOMPATIBLE_OR_UNCLEAR_DELTA";
      const baselineCommit = record(await githubJson(`${API}/git/commits/${production.artifact.tagged_source_commit}`));
      if (baselineCommit.sha !== production.artifact.tagged_source_commit || !sha(record(baselineCommit.tree).sha))
        throw new Error("codex_rolling_baseline_source_invalid");
      const baselineTree = record(baselineCommit.tree).sha as string;
      const before = await githubJson(`${API}/git/trees/${baselineTree}?recursive=1`);
      const after = await githubJson(`${API}/git/trees/${candidate.source_tree}?recursive=1`);
      if (record(before).sha !== baselineTree || record(after).sha !== candidate.source_tree)
        throw new Error("codex_rolling_source_tree_identity_mismatch");
      return classifyCodexRollingDeltaV01({ baseline_source_commit: production.artifact.tagged_source_commit,
        candidate_source_commit: candidate.tagged_source_commit, baseline_tree: before, candidate_tree: after });
    } });
    receipt.disposition = gate.disposition;
    receipt.delta = gate.delta;
    if (gate.disposition === "AUTHENTICATED_CANARY_REQUIRED")
      receipt.authenticated_canary = "separate_authorization_required";
  } catch (error) {
    const reason = error instanceof Error ? error.message : "codex_rolling_unavailable";
    receipt.failure_reason = /^codex_[a-z0-9_]+$/u.test(reason) ? reason : "codex_rolling_unavailable";
    if (receipt.disposition !== "HOLD_INCOMPATIBLE_OR_UNCLEAR_DELTA") receipt.disposition = "HOLD_INTERRUPTED_OR_INCOMPLETE";
  } finally {
    if (root) {
      try { rmSync(root, { recursive: true, force: false }); receipt.cleanup.disposable_staging_removed = !existsSync(root); }
      catch { receipt.cleanup.disposable_staging_removed = false; }
    } else receipt.cleanup.disposable_staging_removed = true;
    if (!receipt.cleanup.disposable_staging_removed || !receipt.cleanup.process_settled || !receipt.cleanup.streams_closed) receipt.disposition = "HOLD_CLEANUP";
    const current = selectPinnedCodexQualifiedRuntimeV01({ lane: "ordinary_chatgpt_auth" });
    if (current.artifact.entry_id !== production.artifact.entry_id || current.compatibility_profile.fingerprint !== production.compatibility_profile.fingerprint)
      throw new Error("codex_rolling_production_selection_changed");
    persist();
  }
  return { receipt, receipt_path: receiptPath, reused: false };
}

async function githubJson(url: string): Promise<unknown> {
  return JSON.parse((await boundedFetch(url, 16 * 1024 * 1024, "application/vnd.github+json", 30_000)).toString("utf8"));
}
async function boundedFetch(url: string, maximumBytes: number, accept: string, timeout: number): Promise<Buffer> {
  const response = await fetch(url, { headers: { Accept: accept }, redirect: "follow", signal: AbortSignal.timeout(timeout) });
  if (!response.ok || !response.body) throw new Error("codex_rolling_official_fetch_failed");
  const reader = response.body.getReader();
  const chunks: Buffer[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > maximumBytes) throw new Error("codex_rolling_official_response_too_large");
      chunks.push(Buffer.from(value));
    }
  } finally { await reader.cancel().catch(() => undefined); reader.releaseLock(); }
  return Buffer.concat(chunks, total);
}
function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("codex_rolling_shape_invalid");
  return value as Record<string, unknown>;
}
function positive(value: unknown): boolean { return typeof value === "number" && Number.isSafeInteger(value) && value > 0; }
function sha(value: unknown): value is string { return typeof value === "string" && SHA.test(value); }

/** Prospective ordinary operational profile. Historical broker fingerprints and
 * receipts remain unchanged. This describes native host effects, not Strict
 * identity or a promise that the ordinary home stays byte-identical. */
const NATIVE_CANARY_PROFILE_V01 = Object.freeze({
  profile: "native_ordinary_context_canary.v0.1",
  version: "0.153.4", source: "3d2ee51ca2d5db578f328aa75e20aa22c0197c9a",
  native_sha256: "sha256:b973d440acac501fd2594a43e7ca9ce41e0a65b9dfb28d0d7a7837c99e1261e3",
  authentication: "official_AuthManager_same_as_production", credential_extraction: false,
  state: "existing_coherent_CODEX_HOME_and_SQLite", native_refresh_and_cache_writes: true,
  task: "fresh_ephemeral_fixed_non_tool", instructions: "exact_approved_sources",
  controls: "named_permissions_ambient_off_closed_command_environment",
  model: "gpt-6-astra", effort: "max", timeout_ms: 60_000,
});
export function codexCandidateNativeAuthProfileFingerprintV01(): string {
  return codexRollingFingerprintV01(NATIVE_CANARY_PROFILE_V01);
}
interface NativeCanaryContextV01 {
  environment: NodeJS.ProcessEnv;
  launch: ScopedCodexLaunchV01;
  fingerprint: string;
  assert_current(): void;
}
function prepareNativeCanaryContextV01(root: string, approved: readonly Readonly<{ path: string; sha256: string }>[],
  receipt: CodexRollingReceiptV01): NativeCanaryContextV01 {
  try {
    if (receipt.candidate.version !== NATIVE_CANARY_PROFILE_V01.version || !receipt.reviewed_reentry)
      throw new Error("codex_candidate_native_profile_not_applicable");
    const environment = Object.freeze(boundedCodexChildEnvironmentV01(process.env, false));
    const home = path.resolve(environment.CODEX_HOME ?? path.join(environment.HOME ?? os.homedir(), ".codex"));
    // This bounded profile uses the existing ordinary layout, never a fresh
    // private SQLite paired with personal rollout history. It performs no login,
    // credential lookup, migration, history read, or host warm-up.
    if (environment.CODEX_SQLITE_HOME != null && path.resolve(environment.CODEX_SQLITE_HOME) !== home)
      throw new Error("codex_candidate_native_state_context_mismatch");
    const identity = (file: string, directory: boolean) => {
      const stat = lstatSync(file);
      if (stat.isSymbolicLink() || (directory ? !stat.isDirectory() : !stat.isFile()) || realpathSync.native(file) !== file)
        throw new Error("codex_candidate_native_context_invalid");
      return { path: file, dev: stat.dev, ino: stat.ino };
    };
    const context = [identity(home, true), identity(path.join(home, "state_5.sqlite"), false)];
    const contextFingerprint = codexRollingFingerprintV01({ profile: codexCandidateNativeAuthProfileFingerprintV01(),
      context, environment, approved_instruction_files: approved });
    const launch = prepareCodexNativeCanaryLaunchV01({ root, fingerprint: contextFingerprint,
      approved_instruction_files: approved }, environment, {
      version: NATIVE_CANARY_PROFILE_V01.version, native_executable_sha256: NATIVE_CANARY_PROFILE_V01.native_sha256,
      tagged_source_commit: NATIVE_CANARY_PROFILE_V01.source,
      compatibility_profile_fingerprint: receipt.compatibility_profile_fingerprint,
    });
    return { environment, launch, fingerprint: contextFingerprint, assert_current() {
      try {
      if (codexRollingFingerprintV01(boundedCodexChildEnvironmentV01(process.env, false)) !== codexRollingFingerprintV01(environment) ||
          codexRollingFingerprintV01([identity(home, true), identity(path.join(home, "state_5.sqlite"), false)]) !== codexRollingFingerprintV01(context))
        throw new Error("codex_candidate_native_context_changed");
      launch.assert_sources_current();
      } catch { throw new Error("codex_candidate_native_context_changed"); }
    } };
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    // Filesystem and parser exceptions may contain private paths or values.
    if (/^codex_(?:scoped_[a-z_]+|candidate_native_[a-z_]+)$/u.test(code)) throw new Error(code);
    throw new Error("codex_candidate_native_context_unavailable");
  }
}

/** Run-scoped review input, not a registry entry or qualification decision. */
export interface CodexCandidateCanaryReviewV01 {
  decision: "COMPATIBLE_PROFILE_REUSE_SUPPORTED";
  receipt_fingerprint: string;
  compatibility_profile_fingerprint: string;
  config_policy_fingerprint: string;
  credential_profile_fingerprint: string;
}
export interface CodexCandidateCanaryBindingV01 {
  readonly kind: "ordinary_candidate_canary.v0.1";
  readonly execution_root: string;
  readonly receipt_fingerprint: string;
  readonly native_auth?: Readonly<{ profile_fingerprint: string; context_fingerprint: string; configuration_fingerprint: string }>;
}
interface CanaryStateV01 {
  receipt: CodexRollingReceiptV01;
  root: string;
  directories: Map<string, { dev: number; ino: number }>;
  command: string;
  executable_hash: string;
  claim: string;
  credential_profile_fingerprint: string;
  state: "prepared" | "consumed" | "closed";
  broker_claimed?: boolean;
  native_auth?: NativeCanaryContextV01;
  first?: { review: ReturnType<typeof prepareCodexFirstNativeReviewV01>; scenario: FirstFixture };
  live?: { review: ReturnType<typeof prepareCodexFirstNativeReviewV01>; assert_current(): void };
  assert_source_integrity?: () => void;
  fixture?: "result_mismatch" | "auth_mismatch" | "failed" | "unauthenticated" | "success" | "config_mismatch" | "user_agent_mismatch" | "server_request" | "effect" | "descendant_cleanup" | "prethread_request" | "provider_mismatch" | "sqlite_mismatch" | "model_mismatch" | "effort_mismatch";
  fixture_file?: { path: string; hash: string };
}
const CANARY_BINDINGS_V01 = new WeakMap<CodexCandidateCanaryBindingV01, CanaryStateV01>();
export function isFirstNativeCanaryV01(binding: CodexCandidateCanaryBindingV01): boolean {
  const state = CANARY_BINDINGS_V01.get(binding);
  return state?.state === "prepared" && !!(state.first || state.live);
}
const canaryHashV01 = (file: string) => `sha256:${createHash("sha256").update(readFileSync(file)).digest("hex")}`;

function assertCanaryExecutable(state: CanaryStateV01) {
  if (!lstatSync(state.command).isFile() || realpathSync.native(state.command) !== state.command ||
      canaryHashV01(state.command) !== state.executable_hash)
    throw new Error("codex_candidate_canary_native_identity_mismatch");
}

function readSuccessfulProbeReceipt(receiptPath: string): CodexRollingReceiptV01 {
  if (!/^rust-v[0-9]+\.[0-9]+\.[0-9]+-darwin-arm64\.json$/u.test(path.basename(receiptPath)))
    throw new Error("codex_candidate_canary_receipt_invalid");
  const stat = lstatSync(receiptPath);
  if (!stat.isFile() || stat.nlink !== 1 || (stat.mode & 0o077) !== 0 || stat.size > 16 * 1024 * 1024 ||
      realpathSync.native(receiptPath) !== receiptPath)
    throw new Error("codex_candidate_canary_receipt_invalid");
  let receipt: CodexRollingReceiptV01;
  try {
    receipt = JSON.parse(readFileSync(receiptPath, "utf8")) as CodexRollingReceiptV01;
  } catch {
    throw new Error("codex_candidate_canary_receipt_invalid");
  }
  const { receipt_fingerprint, ...material } = receipt;
  const selected = selectPinnedCodexQualifiedRuntimeV01({ lane: "ordinary_chatgpt_auth" });
  const probe = receipt.attempts?.[0];
  if (receipt.reviewed_reentry && (receipt.reviewed_reentry.requested_model !== "gpt-6-astra" ||
      receipt.reviewed_reentry.requested_effort !== "max" ||
      receipt.reviewed_reentry.reason !== "new_host_reported_client_version_rejection"))
    throw new Error("codex_candidate_canary_reentry_binding_invalid");
  if (receipt.receipt_version !== CODEX_ROLLING_CANDIDATE_VERSION_V01 ||
      receipt_fingerprint !== codexRollingFingerprintV01(material) ||
      path.basename(receiptPath) !== `${receipt.candidate.release_tag}-darwin-arm64.json` ||
      receipt.registry_fingerprint !== CODEX_QUALIFIED_RUNTIME_REGISTRY_FINGERPRINT_V01 ||
      receipt.compatibility_profile_fingerprint !== selected.compatibility_profile.fingerprint ||
      codexRollingFingerprintV01(receipt.production_selection) !== codexRollingFingerprintV01({
        mode: "pinned_exact", lane: "ordinary_chatgpt_auth", entry_id: selected.artifact.entry_id, version: selected.artifact.version }) ||
      codexRollingFingerprintV01(receipt.authority) !== codexRollingFingerprintV01({
        candidate_evidence_only: true, qualified: false, production_adoption: false, provider_turn_authorized: false }) ||
      !Array.isArray(receipt.attempts) || !probe || receipt.attempts.length !== 1 || !passed(probe) || !receipt.native || receipt.failure_reason !== null ||
      receipt.cleanup.disposable_staging_removed !== true || receipt.cleanup.process_settled !== true || receipt.cleanup.streams_closed !== true ||
      !["AUTHENTICATED_CANARY_REQUIRED", "HOLD_EXPLICIT_SEMANTIC_REVIEW_REQUIRED", "HOLD_INCOMPATIBLE_OR_UNCLEAR_DELTA"].includes(receipt.disposition) ||
      probe.observed_cli_version !== receipt.candidate.version ||
      probe.executable_fingerprint !== receipt.native.native_executable_sha256 ||
      receipt.delta?.baseline_source_commit !== selected.artifact.tagged_source_commit ||
      receipt.delta?.candidate_source_commit !== receipt.candidate.tagged_source_commit ||
      receipt.delta?.candidate_tree !== receipt.candidate.source_tree ||
      !isNewerCodexRollingStableV01(receipt.candidate.version, selected.artifact.version))
    throw new Error("codex_candidate_canary_evidence_or_review_invalid");
  return receipt;
}

// Advisory only. Index retained source paths, never infer compatibility or
// remaining authority from path names, omitted sidecars or a successful probe.
export function reviewCodexRollingReceiptV01(file: string, expectedCandidate: string) {
  const receipt = readSuccessfulProbeReceipt(path.resolve(file));
  const { candidate, native, receipt_fingerprint, augnes_source } = receipt;
  const delta = receipt.delta!;
  const selected = selectPinnedCodexQualifiedRuntimeV01();
  const evidence = selected.artifact.qualification_evidence;
  const paths = delta.changed_paths;
  const { base_commit, head_commit, head_tree } = augnes_source;
  const candidate_fingerprint = codexRollingFingerprintV01(candidate);
  if (candidate_fingerprint !== expectedCandidate ||
      ![augnes_source.base_commit, augnes_source.head_commit, augnes_source.head_tree,
        delta.baseline_tree, delta.candidate_tree, candidate.tag_object].every(sha) ||
      (evidence.kind === "reviewed_exact_ordinary_qualified_v0_1" &&
        delta.baseline_tree !== evidence.source_schema_review.candidate.source_tree) ||
      !Array.isArray(paths) || paths.length > 200_000 ||
      paths.some((p, i) => typeof p !== "string" || !p || p.startsWith("/") || p.split("/").includes("..") ||
        (i > 0 && p <= paths[i - 1]!)) ||
      (paths.length === 0) !== (delta.classification === "compatible_irrelevant_delta") ||
      (paths.some(p => p.startsWith("codex-rs/app-server-protocol/schema/")) && delta.classification !== "incompatible_or_unclear") ||
      receipt.disposition !== dispositionForDelta(delta))
    throw new Error("codex_rolling_review_binding_invalid");
  codexRollingProbeProfileV01(candidate, native!.native_executable_sha256);
  const startup = codexOrdinaryStartupPolicyV01({ ...candidate, native_executable_sha256: native!.native_executable_sha256 });
  const proposed = startup === "bound_account" ? codexBoundAccountProfileForReviewV01(selected.compatibility_profile) : null;
  const directory = path.dirname(path.resolve(file));
  readCodexRollingHistoryV01(directory, CODEX_ROLLING_CANDIDATE_VERSION_V01);
  const sidecars = readdirSync(directory).filter(name => name.startsWith(path.basename(file) + "."));
  // Areas can overlap. Unmatched paths require an explicit relevance decision.
  const areas = {
    account_and_refresh: /^(?:login|auth|model-provider|codex-api|http-client|backend-client)\/|\/(?:account|auth|login|workspace_routing)/u,
    configuration: /^(?:config|features|cli|analytics|otel)\/|\/config/u,
    permissions_and_effects: /(?:sandbox|permissions?|approval|guardian|hooks?|mcp|tools?|network-proxy|exec-server|code-mode|plugins?|skills?)/u,
    protocol: /^(?:app-server-protocol|protocol|app-server)\//u,
    persistent_state: /^(?:state|thread-store|rollout|memories)\/|\/(?:rollout|migration|sqlite|state|history)/u,
    lifecycle: /^(?:app-server-transport|process-hardening|exec|core)\/|\/(?:turn|thread|process|transport|spawn|interrupt)/u,
    packaging: /^(?:Cargo\.(?:toml|lock)|rust-toolchain\.toml|utils\/|\.github\/workflows\/|bazel\/|patches\/|third_party\/|scripts\/)|(?:^|\/)build\.rs$/u,
    other_clients_and_platforms: /^(?:tui|windows-[^/]+|linux-sandbox|app-server-client)\//u,
  };
  const covered = new Set<string>();
  const impact = Object.entries(areas).map(([area, pattern]) => {
    const hits = paths.filter(p => pattern.test(p.replace(/^codex-rs\//u, "")));
    hits.forEach(p => covered.add(p));
    return { area, changed_paths: hits.length };
  }).filter(group => group.changed_paths);
  return {
    receipt_fingerprint, augnes_source: { base_commit, head_commit, head_tree }, candidate_fingerprint, version: candidate.version,
    native_sha256: native!.native_executable_sha256, registry_fingerprint: receipt.registry_fingerprint,
    compatibility_profile_fingerprint: receipt.compatibility_profile_fingerprint,
    production_selection: receipt.production_selection,
    proposed_ordinary_profile: proposed ? { profile_id: proposed.profile_id, fingerprint: proposed.fingerprint } : null,
    baseline_commit: delta.baseline_source_commit, baseline_tree: delta.baseline_tree,
    candidate_commit: delta.candidate_source_commit, candidate_tree: delta.candidate_tree,
    original_disposition: receipt.disposition,
    signed_out_methods: receipt.attempts[0]!.runtime_exercised_methods,
    signed_out_policy: receipt.attempts[0]!.observed_policy_fingerprint,
    observed_markers: {
      ordinary_claim: sidecars.includes(path.basename(file) + ".ordinary-canary-claimed"),
      reviewed_reentries: sidecars.filter(name => name.includes(".reviewed-reentry-")).length,
      probe_supplement: sidecars.includes(path.basename(file) + ".probe-supplement"),
    },
    changed_paths: paths.length, impact, unclassified_paths: paths.length - covered.size,
    remaining_attempts: "unknown", launch_authorized: false, qualified: false, production_adoption: false,
  } as const;
}

/** Review the first native trial without opening an auth source, allocating a
 * claim, staging an executable or fabricating a failed historical trial. */
type FirstReviewInput = {
  receipt_path: string;
  receipt_fingerprint: string;
  state_review_fingerprint: string;
  account_scope_fingerprint: string;
  model: "gpt-6.2-sol" | "gpt-6.2-astra" | "gpt-6.3-astra";
  effort: "low" | "medium" | "high" | "xhigh" | "max";
};

export function prepareCodexFirstNativeReviewV01(input: FirstReviewInput) {
  return firstNativeReview(input, readSuccessfulProbeReceipt(input.receipt_path));
}

function firstNativeReview(input: FirstReviewInput, receipt: CodexRollingReceiptV01) {
  const { candidate, native, receipt_fingerprint } = receipt;
  if (!usesCodexDedicatedLoginProbeV01(candidate.version) || receipt.reviewed_reentry !== undefined ||
      !native || input.receipt_fingerprint !== receipt_fingerprint ||
      !isDigest(input.state_review_fingerprint) || !isDigest(input.account_scope_fingerprint))
    throw new Error("codex_candidate_first_review_invalid");
  for (const suffix of [".ordinary-canary-claimed", ".ordinary-canary-result.json"]) {
    if (lstatSync(input.receipt_path + suffix, { throwIfNoEntry: false }))
      throw new Error("codex_candidate_first_review_already_attempted");
  }
  codexRollingProbeProfileV01(candidate, native.native_executable_sha256);
  const profile = Object.freeze({
    authentication: "native_chatgpt", state: "disposable_home_sqlite", refresh_writeback: "private_only",
    credential_store: "file", instruction_sources: "empty",
    server_args_fingerprint: codexRollingFingerprintV01(codexFirstNativeServerArgsV01(input.model, input.effort)),
    credential_extraction: false, forced_login_method: "chatgpt", cloud_skills: false,
    model: input.model, effort: input.effort, allowProviderModelFallback: false,
    ephemeral: true, approval_policy: "never", tools: false, resume: false,
    max_attempts: 1, max_turns: 1, timeout_ms: 60_000,
  } as const);
  const review = {
    receipt_fingerprint, version: candidate.version, candidate_fingerprint: codexRollingFingerprintV01(candidate),
    native_sha256: native.native_executable_sha256,
    account_scope_fingerprint: input.account_scope_fingerprint,
    state_review_fingerprint: input.state_review_fingerprint,
    profile, profile_fingerprint: codexRollingFingerprintV01(profile),
    launch_authorized: false, qualified: false,
  } as const;
  return Object.freeze({ ...review, review_fingerprint: codexRollingFingerprintV01(review) });
}

function createCanaryDirectories(root: string, privateHome: boolean) {
  chmodSync(root, 0o700);
  const directories: CanaryStateV01["directories"] = new Map();
  for (const name of ["", "artifact", "execution", ...(privateHome ? ["home", "sqlite", "tmp", "codex-home"] : [])]) {
    const directory = path.join(root, name);
    if (name) mkdirSync(directory, { mode: 0o700 });
    const identity = lstatSync(directory);
    directories.set(directory, { dev: identity.dev, ino: identity.ino });
  }
  return directories;
}

async function loginInPrivateHome(command: string, root: string, deadline: number, signal: AbortSignal) {
  const timeout = Math.floor(deadline - performance.now());
  if (signal.aborted || timeout < 1) throw new Error("codex_candidate_first_login_cancelled");
  const child = spawn(command, FIRST_LOGIN_ARGS, {
    cwd: path.join(root, "execution"), env: firstNativeEnvironment(root), stdio: "ignore",
    timeout, killSignal: "SIGKILL", signal,
  });
  // Abort and spawn errors still need close before cleanup. Never forward
  // the browser URL, callback parameters, or CLI diagnostics.
  let failed = false;
  child.on("error", () => { failed = true; });
  const code = await new Promise<number | null>(resolve => child.once("close", resolve));
  if (failed || code !== 0 || signal.aborted || performance.now() >= deadline)
    throw new Error("codex_candidate_first_login_incomplete");
}

/** Manual registered-Mac entry only. Review and discovery alone cannot mint
 * this binding. The caller verifies operator approval and the linked checkout. */
export async function prepareCodexFirstNativeTrialV01(input: {
  checkout: Pick<RollingInput, "augnes_source" | "evidence_directory"> & { assertUnchanged(): void };
  candidate: string; receipt: string; signal: AbortSignal;
  reserved(review: string): void;
}) {
  const { checkout, signal } = input;
  const directory = checkout.evidence_directory;
  if (process.platform !== "darwin" || process.arch !== "arm64" || !process.argv[1] ||
      realpathSync.native(process.argv[1]) !== path.join(process.cwd(), "scripts/run-codex-first-native-trial.ts") ||
      directory !== path.join(CANONICAL_DARWIN_REPOSITORY_ROOT, ".augnes-local-verification/codex-rolling-candidates") ||
      realpathSync.native(directory) !== directory || !isDigest(input.receipt) || !isDigest(input.candidate))
    throw new Error("codex_candidate_first_registered_mac_required");
  const receiptPath = path.join(directory, "rust-v0.180.0-darwin-arm64.json");
  const claim = receiptPath + ".ordinary-canary-claimed";
  const readHistory = () => {
    readCodexRollingHistoryV01(directory, CODEX_ROLLING_CANDIDATE_VERSION_V01);
    if (readdirSync(directory).some(name => name.startsWith(path.basename(receiptPath) + ".") &&
        name !== path.basename(claim))) throw new Error("codex_candidate_first_conflicting_history");
  };
  readHistory();
  const receipt = readSuccessfulProbeReceipt(receiptPath);
  const originalHash = canaryHashV01(receiptPath);
  const review = firstNativeReview({
    receipt_path: receiptPath, receipt_fingerprint: input.receipt, account_scope_fingerprint: FRESH_PERSONAL_SCOPE,
    state_review_fingerprint: codexRollingFingerprintV01({ source: checkout.augnes_source, login: FIRST_LOGIN_ARGS }),
    model: "gpt-6.3-astra", effort: "medium",
  }, receipt);
  if (review.version !== "0.180.0" || review.candidate_fingerprint !== input.candidate ||
      receipt.probe_supplement || receipt.authenticated_canary !== "not_reached")
    throw new Error("codex_candidate_first_identity_mismatch");
  const checkEvidence = () => {
    checkout.assertUnchanged();
    readHistory();
    if (canaryHashV01(receiptPath) !== originalHash) throw new Error("codex_candidate_first_receipt_changed");
  };
  await reverifyCodexRollingIdentityV01(receipt.candidate);
  const archive = await boundedFetch(`https://github.com/openai/codex/releases/download/${receipt.candidate.release_tag}/${ASSET}`,
    receipt.candidate.qualified_provenance_asset.size_bytes, "application/octet-stream", 120_000);
  const root = realpathSync.native(mkdtempSync("/private/tmp/augnes-first-native-"));
  try {
    const directories = createCanaryDirectories(root, true);
    const native = extractDiscoveredCodexCandidateArchiveV01({ artifact: receipt.candidate, archive_bytes: archive,
      destination: path.join(root, "artifact") });
    if (native.native_executable_sha256 !== review.native_sha256 ||
        native.extracted_native_size_bytes !== receipt.native!.extracted_native_size_bytes ||
        native.archive_member_name !== receipt.native!.archive_member_name)
      throw new Error("codex_candidate_canary_native_identity_mismatch");
    const binding: CodexCandidateCanaryBindingV01 = Object.freeze({
      kind: "ordinary_candidate_canary.v0.1", execution_root: path.join(root, "execution"),
      receipt_fingerprint: review.receipt_fingerprint,
    });
    const state: CanaryStateV01 = { receipt, root, directories, claim, state: "prepared",
      credential_profile_fingerprint: review.profile_fingerprint, command: native.native_executable,
      executable_hash: review.native_sha256 };
    checkEvidence();
    await checkBrowserLoginHost();
    assertCanaryDirectoriesV01(state);
    assertCanaryExecutable(state);
    assertFirstPrivateInputs(root, false);
    if (signal.aborted || [...directories.keys()].some(dir => dir !== root && dir !== path.join(root, "artifact") &&
        readdirSync(dir).length)) throw new Error("codex_candidate_first_private_home_not_empty");

    const deadline = performance.now() + review.profile.timeout_ms;
    const checkClaim = reserveFirstLogin(claim, review.receipt_fingerprint);
    input.reserved(review.review_fingerprint);
    await loginInPrivateHome(state.command, root, deadline, signal);
    const assert_current = () => {
      checkClaim();
      assertCanaryDirectoriesV01(state);
      assertFirstPrivateInputs(root, true);
      if (signal.aborted || performance.now() >= deadline || readdirSync(binding.execution_root).length)
        throw new Error("codex_candidate_first_session_unavailable");
    };
    checkEvidence();
    assert_current();
    state.live = { review, assert_current };
    CANARY_BINDINGS_V01.set(binding, state);
    return { binding, deadline, finish() {
      if (state.state === "prepared") removeCanaryStateV01(state);
      if (state.state !== "closed" || existsSync(root)) throw new Error("codex_candidate_canary_cleanup_failed");
      checkEvidence();
      checkClaim();
    } };
  } catch (error) {
    rmSync(root, { recursive: true, force: false });
    throw error;
  }
}

const FIRST_FIXTURES = ["success", "no_update", "account_changed", "late_update", "instructions",
  "result_mismatch", "server_request", "effect", "config_mismatch", "repeated_update", "remote_late", "shutdown_update"] as const;
type FirstFixture = typeof FIRST_FIXTURES[number];

/** Exercise the adapter through the pinned fixture only. The caller owns the
 * temporary trace folder. Never reserve beside the supplied evidence. */
export function prepareCodexFirstNativeFixtureV01(input: FirstReviewInput, scenario: FirstFixture) {
  if (!FIRST_FIXTURES.includes(scenario)) throw new Error("codex_candidate_canary_test_controls_refused");
  const fixed = resolveCodexSyntheticAppServerFixtureV01("ordinary_candidate");
  const receipt = readSuccessfulProbeReceipt(input.receipt_path);
  const review = firstNativeReview(input, receipt);
  const folder = realpathSync.native(mkdtempSync(path.join(os.tmpdir(), "augnes-first-fixture-")));
  try {
    const root = path.join(folder, "staging");
    mkdirSync(root, { mode: 0o700 });
    const directories = createCanaryDirectories(root, true);
    const binding: CodexCandidateCanaryBindingV01 = Object.freeze({
      kind: "ordinary_candidate_canary.v0.1", execution_root: path.join(root, "execution"),
      receipt_fingerprint: receipt.receipt_fingerprint,
    });
    const claim = path.join(folder, "fixture");
    CANARY_BINDINGS_V01.set(binding, { receipt, root, directories, claim, state: "prepared",
      first: { review, scenario }, credential_profile_fingerprint: review.profile_fingerprint,
      command: fixed.command, executable_hash: canaryHashV01(fixed.command),
      fixture_file: { path: fixed.prefix_args[0], hash: canaryHashV01(fixed.prefix_args[0]) } });
    return { binding, folder, claim };
  } catch (error) { rmSync(folder, { recursive: true, force: false }); throw error; }
}

/** No latest read, credential access, CLI execution, or provider operation. */
export async function prepareCodexCandidateCanaryV01(input: {
  receipt_path: string;
  review: CodexCandidateCanaryReviewV01;
  archive_bytes: Buffer;
  native_auth?: { approved_instruction_files: readonly Readonly<{ path: string; sha256: string }>[] };
}): Promise<CodexCandidateCanaryBindingV01> {
  const receiptPath = input.receipt_path;
  const receipt = readSuccessfulProbeReceipt(receiptPath);
  const { receipt_fingerprint } = receipt;
  // Strict probe success never opens the legacy file broker or historical re-entry.
  if (usesCodexDedicatedLoginProbeV01(receipt.candidate.version))
    throw new Error("codex_candidate_authenticated_profile_unreviewed");
  if (codexRollingFingerprintV01(input.review) !== codexRollingFingerprintV01({
        decision: "COMPATIBLE_PROFILE_REUSE_SUPPORTED", receipt_fingerprint,
        compatibility_profile_fingerprint: receipt.compatibility_profile_fingerprint,
        config_policy_fingerprint: receipt.attempts[0]!.observed_policy_fingerprint,
        credential_profile_fingerprint: input.native_auth ? codexCandidateNativeAuthProfileFingerprintV01() : codexCandidateOrdinaryBrokerProfileFingerprintV01() }))
    throw new Error("codex_candidate_canary_evidence_or_review_invalid");
  await reverifyCodexRollingIdentityV01(receipt.candidate);
  const root = realpathSync.native(mkdtempSync(path.join(os.tmpdir(), "augnes-candidate-canary-")));
  try {
    const directories = createCanaryDirectories(root, !input.native_auth);
    const native = extractDiscoveredCodexCandidateArchiveV01({
      artifact: receipt.candidate, archive_bytes: input.archive_bytes, destination: path.join(root, "artifact"),
    });
    if (native.native_executable_sha256 !== receipt.native!.native_executable_sha256 ||
        native.extracted_native_size_bytes !== receipt.native!.extracted_native_size_bytes ||
        native.archive_member_name !== receipt.native!.archive_member_name)
      throw new Error("codex_candidate_canary_native_identity_mismatch");
    const nativeAuth = input.native_auth ? prepareNativeCanaryContextV01(path.join(root, "execution"),
      structuredClone(input.native_auth.approved_instruction_files), receipt) : undefined;
    const binding: CodexCandidateCanaryBindingV01 = Object.freeze({
      kind: "ordinary_candidate_canary.v0.1", execution_root: path.join(root, "execution"), receipt_fingerprint,
      ...(nativeAuth ? { native_auth: Object.freeze({ profile_fingerprint: input.review.credential_profile_fingerprint,
        context_fingerprint: nativeAuth.fingerprint, configuration_fingerprint: nativeAuth.launch.configuration_fingerprint }) } : {}),
    });
    CANARY_BINDINGS_V01.set(binding, { receipt, root, directories, command: native.native_executable,
      native_auth: nativeAuth,
      credential_profile_fingerprint: input.review.credential_profile_fingerprint,
      executable_hash: native.native_executable_sha256, claim: `${receiptPath}.ordinary-canary-claimed`, state: "prepared" });
    return binding;
  } catch (error) { rmSync(root, { recursive: true, force: false }); throw error; }
}

/** Trusted local diagnostics are permitted only for this genuine prospective
 * native profile; a caller-supplied lookalike never expands adapter admission. */
export function isCodexNativeCandidateCanaryV01(binding: CodexCandidateCanaryBindingV01): boolean {
  const state = CANARY_BINDINGS_V01.get(binding);
  return !!state?.native_auth && state.state === "prepared";
}

function canaryStateV01(binding: CodexCandidateCanaryBindingV01): CanaryStateV01 {
  const state = CANARY_BINDINGS_V01.get(binding);
  if (!state || state.state !== "prepared") throw new Error("codex_candidate_canary_binding_invalid_or_consumed");
  return state;
}
function assertCanaryDirectoriesV01(state: CanaryStateV01): void {
  for (const [directory, expected] of state.directories) {
    const stat = lstatSync(directory);
    if (!stat.isDirectory() || stat.isSymbolicLink() || realpathSync.native(directory) !== directory ||
        stat.dev !== expected.dev || stat.ino !== expected.ino || (stat.mode & 0o077) !== 0)
      throw new Error("codex_candidate_canary_private_state_changed");
  }
}
function removeCanaryStateV01(state: CanaryStateV01): void {
  assertCanaryDirectoriesV01(state);
  try { state.assert_source_integrity?.(); }
  finally {
    // Delete only the owned disposable tree, even when source checks fail.
    // In native mode, ordinary auth/state (including refresh) is outside it.
    // Historical private-mode refreshed credentials remain cleanup-owned.
    rmSync(state.root, { recursive: true, force: false });
    if (existsSync(state.root)) throw new Error("codex_candidate_canary_cleanup_failed");
    state.state = "closed";
  }
}

/** Broker admission only: no caller-selected source/destination, argv or auth.
 * This capability exists only inside consumption, after the persistent claim. */
export function claimCodexCandidateOrdinaryBrokerContextV01(binding: CodexCandidateCanaryBindingV01) {
  const state = CANARY_BINDINGS_V01.get(binding);
  if (!state || state.state !== "consumed" || state.native_auth || state.first || state.live || state.broker_claimed ||
      readFileSync(state.claim, "utf8") !== `${binding.receipt_fingerprint}\n`)
    throw new Error("codex_candidate_canary_broker_admission_refused");
  assertCanaryDirectoriesV01(state);
  const codexHome = path.join(state.root, "codex-home");
  if (readdirSync(codexHome).length !== 0)
    throw new Error("codex_candidate_canary_private_home_not_empty");
  state.broker_claimed = true;
  return { root: state.root, codex_home: codexHome };
}
/** Dispose an unused preparation only; an active child remains adapter-owned. */
export function disposeCodexCandidateCanaryV01(binding: CodexCandidateCanaryBindingV01): void {
  removeCanaryStateV01(canaryStateV01(binding));
}

/** Adapter-only consumption. Neither the token nor its launch is a qualified selection. */
export function consumeCodexCandidateCanaryV01(binding: CodexCandidateCanaryBindingV01) {
  const state = canaryStateV01(binding);
  // Burn before validation/spawn. A new object/process cannot renew this receipt's attempt budget.
  state.state = "consumed";
  try {
    if (state.live) state.live.assert_current(); // Already spent before browser login.
    else writeFileSync(state.claim, `${binding.receipt_fingerprint}\n`, { flag: "wx", mode: 0o600 });
    assertCanaryDirectoriesV01(state);
    const first = state.first?.review ?? state.live?.review;
    if (first && (!!state.fixture_file === !!state.live || state.native_auth || state.fixture))
      throw new Error("codex_candidate_authenticated_profile_unreviewed");
    const expectedProfile = first?.profile_fingerprint ?? (state.native_auth
      ? codexCandidateNativeAuthProfileFingerprintV01() : codexCandidateOrdinaryBrokerProfileFingerprintV01());
    if (state.credential_profile_fingerprint !== expectedProfile)
      throw new Error("codex_candidate_canary_credential_profile_changed");
    assertCanaryExecutable(state);
    if (readdirSync(binding.execution_root).length !== 0)
      throw new Error("codex_candidate_canary_native_identity_mismatch");
    // Historical brokered mode keeps private child state. The prospective
    // native mode reuses the product's coherent context without extracting
    // credentials; only its artifact/execution directories are cleanup-owned.
    const environment: NodeJS.ProcessEnv = state.native_auth ? { ...state.native_auth.environment } : {
      ...firstNativeEnvironment(state.root), NODE_ENV: state.fixture_file ? "test" : "production",
    };
    const prefix = state.fixture_file ? [state.fixture_file.path] : [];
    if (state.fixture_file) assertCodexSyntheticAppServerPrefixV01(state.command, prefix, "ordinary_candidate");
    if (state.fixture_file && canaryHashV01(state.fixture_file.path) !== state.fixture_file.hash)
      throw new Error("codex_candidate_canary_fixture_changed");
    if (state.first || state.fixture) {
      environment.FAKE_CODEX_SCENARIO = state.first ? `candidate_canary_first_${state.first.scenario}`
        : `candidate_canary_${state.native_auth ? "native_" : ""}${state.fixture}`;
      environment.FAKE_CODEX_CANARY_VERSION = state.receipt.candidate.version;
      environment.FAKE_CODEX_TRACE_PATH = `${state.claim}.synthetic-trace`;
      environment.FAKE_CODEX_NETWORK_COUNT_PATH = `${state.claim}.synthetic-network`;
      environment.FAKE_CODEX_CLEANUP_MARKER_PATH = `${state.claim}.synthetic-cleanup`;
    }
    if (state.native_auth && !state.fixture) assertCodexScopedRuntimeArtifactV01({
      version: state.receipt.candidate.version, native_executable_sha256: state.executable_hash,
      tagged_source_commit: state.receipt.candidate.tagged_source_commit,
      compatibility_profile_fingerprint: state.receipt.compatibility_profile_fingerprint,
    });
    const args = first ? codexFirstNativeServerArgsV01(first.profile.model, first.profile.effort)
      : [...(state.native_auth?.launch.args ?? CANDIDATE_CONFIG_OVERRIDE_ARGS_V01), "app-server", "--stdio"];
    const assertFirst = () => {
      if (codexRollingFingerprintV01(args) !== first?.profile.server_args_fingerprint)
        throw new Error("codex_candidate_canary_private_state_changed");
      if (state.live) return state.live.assert_current();
      if ([...state.directories.keys()].some(dir => dir !== state.root && readdirSync(dir).length !== 0))
        throw new Error("codex_candidate_canary_private_state_changed");
    };
    if (first) assertFirst();
    const auth = first ? { assert_before_launch: assertFirst, assert_source_integrity: undefined }
      : state.native_auth ? { assert_before_launch: state.native_auth.assert_current,
      assert_source_integrity: state.native_auth.assert_current } : provisionCodexCandidateOrdinaryAuthV01(binding);
    state.assert_source_integrity = auth.assert_source_integrity;
    // The dedicated receipt already binds --version to these exact bytes.
    if (!state.live) {
      const version = spawnSync(state.command, [...prefix, "--version"], {
        cwd: binding.execution_root, env: environment, encoding: "utf8", timeout: 10_000, maxBuffer: 64 * 1024,
      });
      if (version.error || version.status !== 0 || version.signal !== null ||
          /^codex-cli ([0-9]+\.[0-9]+\.[0-9]+)\s*$/u.exec(version.stdout)?.[1] !== state.receipt.candidate.version)
        throw new Error("codex_candidate_canary_cli_identity_mismatch");
      if (canaryHashV01(state.command) !== state.executable_hash)
        throw new Error("codex_candidate_canary_native_identity_mismatch");
    }
    assertCanaryDirectoriesV01(state);
    auth.assert_before_launch();
    return {
      command: state.command, args: [...prefix, ...args], environment, first_review: first,
      assert_live: state.live?.assert_current,
      native_auth: state.native_auth?.launch,
      version: state.receipt.candidate.version,
      requested_model: first?.profile.model ?? state.receipt.reviewed_reentry?.requested_model ?? null,
      requested_effort: first?.profile.effort ?? state.receipt.reviewed_reentry?.requested_effort ?? null,
      profile_fingerprint: state.receipt.compatibility_profile_fingerprint, synthetic: Boolean(state.fixture_file),
      policy_fingerprint: state.receipt.attempts[0]!.observed_policy_fingerprint,
      cleanup: () => removeCanaryStateV01(state),
    };
  } catch (error) { removeCanaryStateV01(state); throw error; }
}

/** Synthetic substitution is restricted to the checked-in zero-network fixture;
 * no caller-supplied executable, environment, credential owner, or launch args. */
export function emulateCodexCandidateCanaryForTestV01(binding: CodexCandidateCanaryBindingV01, scenario: NonNullable<CanaryStateV01["fixture"]>): void {
  if (process.env.AUGNES_CODEX_ORDINARY_CANDIDATE_TEST_MODE !== "1" ||
      !["result_mismatch", "auth_mismatch", "failed", "unauthenticated", "success", "config_mismatch", "user_agent_mismatch", "server_request", "effect", "descendant_cleanup", "prethread_request", "provider_mismatch", "sqlite_mismatch", "model_mismatch", "effort_mismatch"].includes(scenario))
    throw new Error("codex_candidate_canary_test_controls_refused");
  const state = canaryStateV01(binding);
  if (state.first || state.live) throw new Error("codex_candidate_canary_test_controls_refused");
  state.fixture = scenario;
  const fixed = resolveCodexSyntheticAppServerFixtureV01("ordinary_candidate");
  state.command = fixed.command;
  state.executable_hash = canaryHashV01(state.command);
  const fixture = fixed.prefix_args[0];
  state.fixture_file = { path: fixture, hash: canaryHashV01(fixture) };
}

/** Scan every serialized launch field, treating only the independently proven
 * selected executable and fixed fixture as symbolic source identities. This is not a path
 * exemption in the generic credential detector and grants no launch authority. */
export function codexCandidateCanaryLaunchContainsSecretForTestV01(launch: ReturnType<typeof consumeCodexCandidateCanaryV01>): boolean {
  assertCodexSyntheticAppServerPrefixV01(launch.command, launch.args.slice(0, 1), "ordinary_candidate");
  const tail = [...CANDIDATE_CONFIG_OVERRIDE_ARGS_V01, "app-server", "--stdio"];
  if (launch.synthetic !== true || launch.native_auth !== undefined || launch.args.length !== tail.length + 1 ||
      !tail.every((arg, index) => launch.args[index + 1] === arg))
    throw new Error("codex_synthetic_fixture_launch_invalid");
  const fixed = codexSyntheticAppServerPrefixForScanV01(launch.command, launch.args.slice(0, 1), "ordinary_candidate");
  return containsCodexCredentialSecretShapeV01(JSON.stringify({ ...launch, command: fixed.command, args: [...fixed.prefix_args, ...tail] }));
}
