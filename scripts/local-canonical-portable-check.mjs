import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { closeSync, constants, fstatSync, openSync, readSync, realpathSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CANONICAL_ORIGIN_URL, CANONICAL_REPOSITORY_ID } from "./canonical-repository-identity.mjs";
import { canonicalChildAcceptanceFailure, DEFAULT_CANONICAL_CHILD_TIMEOUT_MS, runCanonicalChild } from "./canonical-child-runner.mjs";
import { buildCanonicalChildEnvironment, cleanupCanonicalTestResources, createCanonicalTestResourceRoot } from "./canonical-test-environment.mjs";
import { finalizeReceipt, verifyReceiptIntegrity } from "./local-canonical-receipt.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const schema = "augnes.portable-check-observation.v1";
const sha = /^[0-9a-f]{40}$/u;
const fingerprint = /^[0-9a-f]{64}$/u;
const gitEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.toUpperCase().startsWith("GIT_")));
function git(cwd, ...args) {
  return execFileSync("git", ["--no-replace-objects", ...args], { cwd, env: gitEnv, encoding: "utf8",
    timeout: 30_000, maxBuffer: 8 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] }).trimEnd();
}

function cleanCheckout(cwd, revision) {
  assert.equal(realpathSync(git(cwd, "rev-parse", "--show-toplevel")), realpathSync(cwd), "use the repository root");
  assert.equal(git(cwd, "remote", "get-url", "origin"), CANONICAL_ORIGIN_URL, "canonical origin required");
  assert.equal(git(cwd, "rev-parse", "HEAD"), revision, "checkout revision mismatch");
  // A skip-worktree or assume-unchanged entry can hide an input from status.
  // Git marks the former S and lowercases the tag for the latter.
  const entries = git(cwd, "ls-files", "-v", "-z").split("\0");
  assert(!entries.some(entry => /^[Sa-z] /u.test(entry)), "tracked inputs must be visible to Git in both checkouts");
  assert.equal(git(cwd, "status", "--porcelain=v1", "--untracked-files=all"), "", "clean checkout required");
}

export function portableTarget(baseRoot, base, head, check) {
  assert(sha.test(base) && sha.test(head) && base !== head, "distinct exact base and head required");
  cleanCheckout(baseRoot, base);
  git(baseRoot, "merge-base", "--is-ancestor", base, head);
  assert.equal(git(baseRoot, "rev-parse", head + "^{commit}"), head);
  const npm = /^npm:(test(?::[a-zA-Z0-9][\w.-]*)*)$/u.exec(check)?.[1];
  assert(npm || (/^(?:[\w.-]+\/)*test-[\w.-]+\.mjs$/u.test(check) &&
    !check.split("/").some(part => [".", "..", ".git"].includes(part.toLowerCase()))), "expected a registered npm test or relative test-*.mjs path");
  const entry = npm ? "package.json" : check;
  const blobs = [base, head].map(revision => {
    const match = /^100(?:644|755) blob ([a-f0-9]{40})\t/u.exec(git(baseRoot, "ls-tree", revision, "--", entry));
    assert(match, "check must have a tracked regular entry at both revisions");
    return match[1];
  });
  if (npm) {
    const dispatches = blobs.map(blob => {
      const { scripts } = JSON.parse(git(baseRoot, "cat-file", "blob", blob));
      assert(typeof scripts?.[npm] === "string" && scripts[npm].trim(), "npm test must exist at both revisions");
      return [scripts["pre" + npm], scripts[npm], scripts["post" + npm]];
    });
    assert.deepEqual(dispatches[0], dispatches[1], "review the changed npm dispatch before choosing a test command");
  }
  return { repository: CANONICAL_REPOSITORY_ID, origin: CANONICAL_ORIGIN_URL, base, head,
    tree: git(baseRoot, "rev-parse", head + "^{tree}"), cwd_scope: "candidate-repository-root", check,
    entry, base_entry_blob: blobs[0], head_entry_blob: blobs[1] };
}

// Preserve the original streams for review; the receipt saves only digests and
// explicit skip signals. A process exit does not establish which assertions ran.
function observedStream() {
  const hash = createHash("sha256");
  let bytes = 0, tail = "", skip = false;
  return {
    write(chunk) {
      hash.update(chunk);
      bytes += chunk.length;
      const text = tail + chunk.toString("utf8");
      skip ||= /(?:^|\n)\s*(?:skip(?:ped)?\b|(?:#|ℹ)\s+(?:skipped\s+[1-9]\d*\b|tests\s+0\b))|\s#\s*(?:skip|todo)\b|"status"\s*:\s*"(?:skipped|not_run)"/iu.test(text);
      tail = text.slice(-128);
      process.stderr.write(chunk);
    },
    summary() { return { bytes, sha256: hash.digest("hex"), reported_skip: skip }; },
  };
}

function outcome(receipt) {
  const { result, timeout_ms: timeoutMs } = receipt;
  if (!receipt.identity_after || !receipt.cleanup_completed || !result || result.label !== "selected-check" ||
      !Number.isSafeInteger(result.duration_ms) || result.duration_ms < 0 || result.cancelled !== false ||
      result.timed_out !== false || result.signal !== null || result.spawn_error_code !== null ||
      canonicalChildAcceptanceFailure(result, { suite: "portable", timeoutMs, requireNaturalExit: true })) return "failed";
  return receipt.output.some(stream => stream.reported_skip) ? "review_skips" : "exit_zero";
}

export function inspectPortableReceipt(target, receipt, observedFingerprint) {
  assert(fingerprint.test(observedFingerprint) && receipt.schema === schema && verifyReceiptIntegrity(receipt) &&
    receipt.integrity.content_fingerprint === observedFingerprint, "receipt differs from the original run");
  assert.deepEqual(receipt.target, target, "check or revision mismatch");
  assert(/^[a-f0-9-]{36}$/u.test(receipt.run_id) && Number.isSafeInteger(receipt.timeout_ms) && receipt.timeout_ms > 0 &&
    [receipt.host?.platform, receipt.host?.arch, receipt.host?.node, receipt.host?.release].every(value => typeof value === "string" && value) &&
    receipt.output?.length === 2 && receipt.output.every(stream => Number.isSafeInteger(stream.bytes) && stream.bytes >= 0 &&
      fingerprint.test(stream.sha256) && typeof stream.reported_skip === "boolean"), "invalid observation record");
  assert.equal(receipt.outcome, outcome(receipt));
  return { run_id: receipt.run_id, execution_fingerprint: observedFingerprint, target, host: receipt.host,
    outcome: receipt.outcome, check_completed: receipt.outcome === "exit_zero", valid_deciding_evidence: false, review_actual_coverage: true };
}

function readObservation(file) {
  const fd = openSync(file, constants.O_RDONLY | constants.O_NONBLOCK);
  try {
    const stat = fstatSync(fd);
    assert(stat.isFile() && stat.size > 0 && stat.size <= 32 * 1024, "invalid portable observation file");
    const buffer = Buffer.alloc(stat.size + 1);
    let size = 0, count;
    while (size < buffer.length && (count = readSync(fd, buffer, size, buffer.length - size, null)) > 0) size += count;
    assert.equal(size, stat.size, "observation changed while reading");
    return JSON.parse(buffer.toString("utf8", 0, size));
  } finally { closeSync(fd); }
}

export async function runPortableCheck(baseRoot, base, head, candidate, check, receiptPath, timeoutMs, signal) {
  assert(Number.isSafeInteger(timeoutMs) && timeoutMs > 0 && timeoutMs <= 2_147_483_647, "invalid millisecond timeout");
  const target = portableTarget(baseRoot, base, head, check);
  const cwd = realpathSync(candidate);
  cleanCheckout(cwd, target.head);
  assert.equal(git(cwd, "rev-parse", "HEAD^{tree}"), target.tree, "candidate tree mismatch");
  assert.equal(realpathSync(path.join(cwd, target.entry)), path.join(cwd, target.entry), "candidate entry must be a regular tracked file");
  assert.equal(git(cwd, "hash-object", "--", target.entry), target.head_entry_blob, "working entry differs from candidate tree");
  const destination = path.join(realpathSync(path.dirname(receiptPath)), path.basename(receiptPath));
  for (const checkout of [realpathSync(baseRoot), cwd]) {
    const relative = path.relative(checkout, destination);
    assert(relative.startsWith(".." + path.sep) || path.isAbsolute(relative), "write the observation outside both checkouts");
  }
  const fd = openSync(destination, "wx", 0o600);
  const out = observedStream(), err = observedStream();
  const host = { platform: process.platform, release: os.release(), arch: process.arch, node: process.versions.node };
  let sealed;
  try {
    const resource = createCanonicalTestResourceRoot("ag-suite-");
    let result = null, identityAfter = false, cleaned;
    try {
      const env = buildCanonicalChildEnvironment({ temporaryRoot: resource.root });
      env.GIT_NO_REPLACE_OBJECTS = "1";
      env.PATH = path.dirname(process.execPath) + path.delimiter + (env.PATH ?? env.Path ?? "");
      let command = process.execPath, args = [target.check];
      if (target.check.startsWith("npm:")) {
        command = process.platform === "win32" ? process.execPath : "npm";
        const prefix = process.platform === "win32" ? [path.join(path.dirname(process.execPath), "node_modules/npm/bin/npm-cli.js")] : [];
        host.npm = execFileSync(command, [...prefix, "--version"], { cwd, env, encoding: "utf8", timeout: 10_000 }).trim();
        args = [...prefix, "run", target.check.slice(4)];
      }
      result = await runCanonicalChild({ suite: "portable", label: "selected-check", cwd, command, args, env, signal,
        timeoutMs, resourceOwner: resource, stdout: out, stderr: err, log: line => process.stderr.write(line + "\n") });
      cleanCheckout(cwd, target.head);
      cleanCheckout(baseRoot, target.base);
      identityAfter = true;
    } catch (error) { console.error(error.message); }
    finally { cleaned = cleanupCanonicalTestResources([resource]).every(row => row.completed); }
    const receipt = { schema, run_id: randomUUID(), target, host, timeout_ms: timeoutMs, result,
      identity_after: identityAfter, cleanup_completed: cleaned, output: [out.summary(), err.summary()] };
    sealed = finalizeReceipt({ ...receipt, outcome: outcome(receipt) });
    writeFileSync(fd, JSON.stringify(sealed) + "\n");
  } finally { closeSync(fd); }
  return inspectPortableReceipt(target, readObservation(destination), sealed.integrity.content_fingerprint);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const abort = new AbortController();
  const cancel = () => abort.abort();
  process.on("SIGINT", cancel); process.on("SIGTERM", cancel);
  try {
    const [mode, base, head, ...args] = process.argv.slice(2);
    const run = mode === "run";
    assert((run && [3, 4].includes(args.length)) || (mode === "validate" && args.length === 3),
      "run BASE HEAD CANDIDATE_CHECKOUT CHECK RECEIPT [TIMEOUT_MS] | validate BASE HEAD CHECK RECEIPT RUN_FINGERPRINT");
    const observation = run ? await runPortableCheck(root, base, head, args[0], args[1], args[2],
      args[3] === undefined ? DEFAULT_CANONICAL_CHILD_TIMEOUT_MS : Number(args[3]), abort.signal) :
      inspectPortableReceipt(portableTarget(root, base, head, args[0]), readObservation(args[1]), args[2]);
    console.log(JSON.stringify(observation));
    process.exitCode = observation.outcome === "exit_zero" ? 0 : observation.outcome === "review_skips" ? 2 : 1;
  } catch (error) { console.error(error.message); process.exitCode = 1; }
  finally { process.off("SIGINT", cancel); process.off("SIGTERM", cancel); }
}
