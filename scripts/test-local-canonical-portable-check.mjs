import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { CANONICAL_ORIGIN_URL } from "./canonical-repository-identity.mjs";
import { inspectPortableReceipt, portableTarget, runPortableCheck } from "./local-canonical-portable-check.mjs";

const temp = mkdtempSync(path.join(tmpdir(), "augnes-portable-check-test-"));
const accepted = path.join(temp, "accepted"), candidate = path.join(temp, "candidate");
const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const check = "shared/test-bounded-file-signal.mjs";
const registered = { scripts: { "test:signal": "node " + check } };
try {
  mkdirSync(accepted);
  git(accepted, "init", "--quiet");
  git(accepted, "config", "user.email", "fixture@example.invalid");
  git(accepted, "config", "user.name", "Verification fixture");
  git(accepted, "remote", "add", "origin", CANONICAL_ORIGIN_URL);
  mkdirSync(path.join(accepted, "shared"));
  for (const file of ["bounded-file-signal.mjs", "test-bounded-file-signal.mjs"]) {
    copyFileSync(new URL(file, import.meta.url), path.join(accepted, "shared", file));
  }
  const setting = "shared/order.txt";
  writeFileSync(path.join(accepted, setting), "ascending");
  writeFileSync(path.join(accepted, "test-order.mjs"), [
    'import assert from "node:assert/strict";',
    'import { existsSync, readFileSync } from "node:fs";',
    `const file = ${JSON.stringify(setting)};`,
    'assert.equal(existsSync(file) ? readFileSync(file, "utf8") : "ascending", "ascending");',
  ].join("\n"));
  writeFileSync(path.join(accepted, "test-index-state.mjs"), [
    'import { execFileSync } from "node:child_process";',
    `execFileSync("git", ["update-index", "--assume-unchanged", "--", ${JSON.stringify(setting)}]);`,
  ].join("\n"));
  writeFileSync(path.join(accepted, "test-control.mjs"), 'console.log("# skipped 1");\n');
  writeFileSync(path.join(accepted, "package.json"), JSON.stringify(registered));
  git(accepted, "add", "."); git(accepted, "commit", "--quiet", "-m", "accepted test registrations");
  const base = git(accepted, "rev-parse", "HEAD");
  git(accepted, "worktree", "add", "--quiet", "--detach", candidate, base);
  writeFileSync(path.join(candidate, setting), "descending");
  writeFileSync(path.join(candidate, "shared", "bounded-file-signal.mjs"), "\n// Scoped portable change.\n", { flag: "a" });
  git(candidate, "commit", "--quiet", "-am", "candidate fixture");
  const head = git(candidate, "rev-parse", "HEAD");
  const receipt = name => path.join(temp, name + ".json");
  const run = (spec, name, revision = head) => runPortableCheck(accepted, base, revision, candidate, spec, receipt(name), 30_000);
  const load = name => JSON.parse(readFileSync(receipt(name), "utf8"));

  const observed = await run(check, "signal");
  assert.equal(observed.outcome, "exit_zero");
  assert.equal(observed.check_completed, true);
  assert.equal(observed.host.node, process.versions.node);
  assert.equal(observed.valid_deciding_evidence, false);
  const target = portableTarget(accepted, base, head, check);
  assert.deepEqual(inspectPortableReceipt(target, load("signal"), observed.execution_fingerprint), observed);
  assert.throws(() => inspectPortableReceipt(target, load("signal"), "a".repeat(64)));
  assert.throws(() => inspectPortableReceipt({ ...target, tree: base }, load("signal"), observed.execution_fingerprint));
  await assert.rejects(run(check, "signal"), { code: "EEXIST" });
  for (const spec of ["../test-control.mjs", "shared/../test-control.mjs", "npm:dev", "npm:test:unregistered", "--eval"]) {
    assert.throws(() => portableTarget(accepted, base, head, spec));
  }
  const npmRun = await run("npm:test:signal", "npm");
  assert.equal(npmRun.outcome, "exit_zero");
  assert.notEqual(npmRun.run_id, observed.run_id);
  assert.match(npmRun.host.npm, /^\d+\.\d+\.\d+/u);
  const skipped = await run("test-control.mjs", "skip");
  assert.equal(skipped.outcome, "review_skips");
  assert.equal(skipped.check_completed, false);

  assert.equal((await run("test-order.mjs", "changed-order")).outcome, "failed");
  git(candidate, "sparse-checkout", "set", "--no-cone", "/test-order.mjs");
  assert.equal(existsSync(path.join(candidate, setting)), false);
  assert.equal(git(candidate, "status", "--porcelain"), "");
  await assert.rejects(run("test-order.mjs", "sparse"), /tracked inputs must be visible/u);
  git(candidate, "sparse-checkout", "disable");
  const indexChange = await run("test-index-state.mjs", "hidden-after");
  assert.equal(load("hidden-after").result.exit_code, 0);
  assert.equal(load("hidden-after").identity_after, false);
  assert.equal(indexChange.outcome, "failed");
  writeFileSync(path.join(candidate, setting), "ascending");
  assert.equal(git(candidate, "status", "--porcelain"), "");
  await assert.rejects(run("test-order.mjs", "assumed"), /tracked inputs must be visible/u);
  git(candidate, "update-index", "--no-assume-unchanged", "--", setting);
  git(candidate, "restore", "--", setting);

  writeFileSync(path.join(candidate, "test-control.mjs"), "process.exitCode = 1;\n");
  await assert.rejects(run(check, "dirty"), /clean checkout/u);
  writeFileSync(path.join(candidate, "package.json"), JSON.stringify({ scripts: { ...registered.scripts, "pretest:signal": "node test-control.mjs" } }));
  git(candidate, "commit", "--quiet", "-am", "failure and dispatch controls");
  const later = git(candidate, "rev-parse", "HEAD");
  await assert.rejects(run(check, "wrong-head"), /revision mismatch/u);
  assert.throws(() => portableTarget(accepted, base, later, "npm:test:signal"), /changed npm dispatch/u);
  assert.equal((await run("test-control.mjs", "failed", later)).outcome, "failed");
  assert(shaOfOutput(load("signal")) && load("failed").result.exit_code === 1 && load("failed").cleanup_completed);
  assert.equal(git(candidate, "status", "--porcelain"), "");
  console.log("PASS portable file/npm observations, exact source, original-run fingerprint, skip/failure and single-output controls");
} finally { rmSync(temp, { recursive: true, force: true }); }

function shaOfOutput(receipt) {
  const out = receipt.output[0];
  return out.bytes > 0 && /^[a-f0-9]{64}$/u.test(out.sha256);
}
