import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { closeSync, mkdtempSync, openSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { LLAMA_ADAPTER, LLAMA_ADAPTER_TEST, planCanonicalChange } from "./canonical-change-planner.mjs";
import { CANONICAL_ORIGIN_URL, CANONICAL_REPOSITORY_ID } from "./canonical-repository-identity.mjs";
import { createCanonicalRevisionReader } from "./canonical-revision-reader.mjs";
import { runCanonicalChild, canonicalChildAcceptanceFailure } from "./canonical-child-runner.mjs";
import { buildCanonicalChildEnvironment, cleanupCanonicalTestResources, createCanonicalTestResourceRoot } from "./canonical-test-environment.mjs";
import { finalizeReceipt, readReceiptFile, verifyReceiptIntegrity } from "./local-canonical-receipt.mjs";
import { isAdapterOutputChange } from "./local-canonical-linux-adapter-scope.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const profile = "linux-x64-llama-adapter-output";
const schema = "augnes.linux-adapter-output-receipt.v1";
const timeoutMs = 30_000; // Same protocol fixture and deadline as Unit.
const git = (cwd, ...args) => execFileSync("git", ["--no-replace-objects", ...args], {
  cwd, encoding: "utf8", timeout: 30_000, maxBuffer: 8 * 1024 * 1024,
}).trim();

function assertCleanBase(base) {
  assert.equal(git(root, "rev-parse", "--show-toplevel"), realpathSync(root), "accepted checkout mismatch");
  assert.equal(git(root, "remote", "get-url", "origin"), CANONICAL_ORIGIN_URL, "canonical origin required");
  assert.equal(git(root, "rev-parse", "HEAD"), base, "start the verifier from the accepted base checkout");
  assert.equal(git(root, "status", "--porcelain=v1", "--untracked-files=all"), "", "accepted base must be clean");
}

function acceptedTarget(base, head) {
  assert.match(base, /^[0-9a-f]{40}$/u);
  assert.match(head, /^[0-9a-f]{40}$/u);
  assertCleanBase(base);
  git(root, "merge-base", "--is-ancestor", base, head);
  const plan = planCanonicalChange({ eventName: "pull_request", baseSha: base, headSha: head, cwd: root });
  assert.equal(plan.optional_review, profile, "diff requires its ordinary verification plan");
  const reader = createCanonicalRevisionReader(root);
  assert(isAdapterOutputChange(reader.read(base, LLAMA_ADAPTER), reader.read(head, LLAMA_ADAPTER)),
    "adapter change exceeds the reviewed output boundary");
  const lock = JSON.parse(reader.read(base, "package-lock.json"));
  assert.equal(ts.version, lock.packages["node_modules/typescript"].version, "prepare the accepted lockfile's parser");
  const fixtureChanged = reader.tree(base).get(LLAMA_ADAPTER_TEST).oid !== reader.tree(head).get(LLAMA_ADAPTER_TEST).oid;
  return {
    profile, repository: CANONICAL_REPOSITORY_ID, origin: CANONICAL_ORIGIN_URL, base, head,
    tree: git(root, "rev-parse", head + "^{tree}"), root_lock_blob: reader.tree(base).get("package-lock.json").oid,
    node_version: reader.read(base, ".node-version").trim(), npm_version: "11.16.0",
    review_obligations: plan.review_obligations,
    checks: ["change-validator", "accepted-fixture", ...(fixtureChanged ? ["candidate-fixture"] : [])],
  };
}

function passed(row) {
  return Number.isSafeInteger(row?.duration_ms) && row.duration_ms >= 0 &&
    row.timed_out === false && row.cancelled === false && row.signal === null && row.spawn_error_code === null &&
    !canonicalChildAcceptanceFailure(row, { suite: profile, timeoutMs, requireNaturalExit: true });
}

export function inspectLinuxAdapterReceipt(receipt, target, observedFingerprint) {
  assert.equal(receipt.schema, schema, "unexpected receipt schema");
  assert(verifyReceiptIntegrity(receipt), "receipt integrity mismatch");
  assert.match(observedFingerprint, /^[0-9a-f]{64}$/u);
  assert.equal(receipt.integrity.content_fingerprint, observedFingerprint, "receipt differs from the observed run");
  assert.deepEqual(receipt.target, target, "stale target or changed checks");
  assert.deepEqual(receipt.host, { platform: "linux", arch: "x64", node: target.node_version, npm: target.npm_version });
  assert.equal(receipt.outcome, "pass");
  assert.equal(receipt.cleanup_completed, true);
  assert.deepEqual(receipt.results.map(row => row.label), target.checks, "incomplete check inventory");
  assert(receipt.results.every(passed), "incomplete or failed check");
  return { valid_deciding_evidence: true, profile, base: target.base, head: target.head, tree: target.tree,
    execution_fingerprint: observedFingerprint, pr_source_review_required: true, review_obligations: target.review_obligations };
}

async function check(label, args, cwd) {
  const resource = createCanonicalTestResourceRoot("ag-suite-");
  try {
    return await runCanonicalChild({ suite: profile, label, command: process.execPath, args, cwd, timeoutMs,
      env: { ...buildCanonicalChildEnvironment({ temporaryRoot: resource.root }), GIT_NO_REPLACE_OBJECTS: "1" }, resourceOwner: resource,
      stdout: process.stderr, stderr: process.stderr, log: line => process.stderr.write(line + "\n") });
  } finally {
    assert(cleanupCanonicalTestResources([resource]).every(result => result.completed), "check cleanup failed");
  }
}

async function run(target, receiptPath) {
  const host = { platform: process.platform, arch: process.arch, node: process.versions.node,
    npm: execFileSync("npm", ["--version"], { encoding: "utf8", timeout: 10_000 }).trim() };
  assert.deepEqual(host, { platform: "linux", arch: "x64", node: target.node_version, npm: target.npm_version },
    "the Linux x64 profile needs the recorded Node/npm versions");
  // Reserve the caller's new output before any test. An interrupted, incomplete
  // file cannot validate and another invocation cannot replace it.
  const fd = openSync(receiptPath, "wx", 0o600);
  const results = [];
  let cleaned = false;
  let fingerprint;
  try {
    const temp = mkdtempSync(path.join(tmpdir(), "augnes-adapter-"));
    const checkout = path.join(temp, "candidate");
    let attached = false;
    try {
      git(root, "-c", "core.hooksPath=/dev/null", "worktree", "add", "--quiet", "--detach", checkout, target.head);
      attached = true;
      assert.equal(git(checkout, "rev-parse", "HEAD"), target.head);
      assert.equal(git(checkout, "status", "--porcelain=v1", "--untracked-files=all"), "");
      const baseFixture = "scripts/.augnes-accepted-adapter-fixture.mjs";
      const changed = target.checks.includes("candidate-fixture");
      for (const label of target.checks) {
        let result;
        if (label === "change-validator") {
          result = await check(label, [path.join(root, "scripts/validate-canonical-docs-change.mjs"),
            "--plan", "consumer-review", "--base", target.base, "--head", target.head], root);
        } else if (label === "accepted-fixture" && changed) {
          const file = path.join(checkout, baseFixture);
          writeFileSync(file, readFileSync(path.join(root, LLAMA_ADAPTER_TEST)), { flag: "wx" });
          try { result = await check(label, [baseFixture], checkout); }
          finally { rmSync(file); }
        } else {
          result = await check(label, [LLAMA_ADAPTER_TEST], checkout);
        }
        results.push(result);
        if (!passed(result)) break;
      }
      assert.equal(git(checkout, "rev-parse", "HEAD"), target.head);
      assert.equal(git(checkout, "status", "--porcelain=v1", "--untracked-files=all"), "");
    } finally {
      if (attached) git(root, "worktree", "remove", "--force", checkout);
      rmSync(temp, { recursive: true, force: true });
    }
    assertCleanBase(target.base);
    cleaned = true;
  } finally {
    try {
      const outcome = cleaned && results.length === target.checks.length && results.every(passed) ? "pass" : "fail";
      const receipt = finalizeReceipt({ schema, target, host, results, outcome, cleanup_completed: cleaned });
      fingerprint = receipt.integrity.content_fingerprint;
      writeFileSync(fd, JSON.stringify(receipt) + "\n");
    } finally { closeSync(fd); }
  }
  return inspectLinuxAdapterReceipt(readReceiptFile(receiptPath), target, fingerprint);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [mode, base, head, receiptPath, observedFingerprint, ...extra] = process.argv.slice(2);
    assert(base && head && receiptPath && !extra.length && ((mode === "run" && observedFingerprint === undefined) ||
      (mode === "validate" && /^[0-9a-f]{64}$/u.test(observedFingerprint))),
      "usage: node scripts/local-canonical-linux-adapter.mjs run BASE HEAD RECEIPT | validate BASE HEAD RECEIPT RUN_FINGERPRINT");
    process.env.GIT_NO_REPLACE_OBJECTS = "1"; // Planner, revision reader and candidate checkout must read the same objects.
    const target = acceptedTarget(base, head);
    const result = mode === "run" ? await run(target, receiptPath) : inspectLinuxAdapterReceipt(readReceiptFile(receiptPath), target, observedFingerprint);
    console.log(JSON.stringify(result));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
