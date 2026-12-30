import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, symlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createCanonicalTestResourceRoot, cleanupCanonicalTestResources } from "./canonical-test-environment.mjs";
import { CANONICAL_ORIGIN_URL } from "./canonical-repository-identity.mjs";
import { admitVerificationContext } from "./local-canonical-verification-context.mjs";
import { admitCodexRollingCheckoutV01, bindCodexRollingCheckoutV01 } from "./codex-rolling-checkout.mjs";

export function testCodexRollingCheckoutV01() {
  if (process.platform === "win32") return;
  const resources = createCanonicalTestResourceRoot("ag-resource-test-");
  const root = resources.root;
  const anchor = path.join(root, "anchor"), a = path.join(root, "a"), b = path.join(root, "b");
  const git = (cwd, ...args) => execFileSync("git", ["-c", "core.hooksPath=/dev/null",
    "-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "-c", "commit.gpgSign=false", ...args],
    { cwd, timeout: 10_000, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"],
      env: { PATH: process.env.PATH, HOME: root, GIT_CONFIG_NOSYSTEM: "1" } }).trim();
  const bind = (repositoryRoot, base) => bindCodexRollingCheckoutV01(repositoryRoot, admitVerificationContext({
    repositoryRoot, kind: "isolated-worktree", canonicalRoot: anchor, platform: "darwin",
  }), base);
  try {
    git(root, "init", "--initial-branch=main", anchor);
    git(anchor, "remote", "add", "origin", CANONICAL_ORIGIN_URL);
    for (const name of ["augnes_apps", "web_planning"]) {
      mkdirSync(path.join(anchor, "apps", name), { recursive: true });
      writeFileSync(path.join(anchor, "apps", name, "tracked"), "fixture");
    }
    git(anchor, "add", ".");
    git(anchor, "commit", "-m", "installed version");
    const installed = git(anchor, "rev-parse", "HEAD");
    writeFileSync(path.join(anchor, "untracked"), "preserve");
    git(anchor, "worktree", "add", "--detach", a, installed);
    git(a, "commit", "--allow-empty", "-m", "review base");
    const base = git(a, "rev-parse", "HEAD");
    git(a, "update-ref", "refs/remotes/origin/main", base);
    const checker = "lib/vnext/native-host/codex-ordinary-runtime-candidate.ts";
    mkdirSync(path.join(a, path.dirname(checker)), { recursive: true });
    writeFileSync(path.join(a, checker), "changed");
    git(a, "add", checker);
    git(a, "commit", "-m", "candidate");
    const correction = git(a, "rev-parse", "HEAD");
    writeFileSync(path.join(a, "README.md"), "docs only");
    git(a, "add", "README.md");
    git(a, "commit", "-m", "documentation");
    git(anchor, "worktree", "add", "--detach", b, git(a, "rev-parse", "HEAD"));
    assert.throws(() => bind(a, installed), /exact_clean_source_required/);
    assert.throws(() => admitCodexRollingCheckoutV01(base), /checkout_entrypoint_mismatch/);
    const first = bind(a, base);
    const previous = head_commit => ({ head_commit, head_tree: git(a, "rev-parse", head_commit + "^{tree}") });
    first.assertProbeChanged(previous(base));
    assert.throws(() => first.assertProbeChanged(previous(correction)), /checker_change_required/);
    assert.throws(() => first.assertProbeChanged({ ...previous(base), head_tree: installed }), /checker_change_required/);
    assert.equal(first.augnes_source.head_commit, git(a, "rev-parse", "HEAD"));
    assert.equal(first.evidence_directory, path.join(anchor, ".augnes-local-verification/codex-rolling-candidates"));
    const marker = "rust-v0.180.0-darwin-arm64.json";
    writeFileSync(path.join(first.evidence_directory, marker), "reserved", { flag: "wx", mode: 0o600 });
    const second = bind(b, base);
    assert.throws(() => writeFileSync(path.join(second.evidence_directory, marker), "duplicate", { flag: "wx" }), { code: "EEXIST" });
    assert.equal(existsSync(path.join(a, ".augnes-local-verification")), false);
    assert.equal(git(anchor, "rev-parse", "HEAD"), installed);
    assert.equal(readFileSync(path.join(anchor, "untracked"), "utf8"), "preserve");
    first.assertUnchanged();
    writeFileSync(path.join(a, "untracked"), "changed");
    assert.throws(first.assertUnchanged, /exact_clean_source_required/);
    const moved = path.join(root, "moved");
    renameSync(second.evidence_directory, moved);
    symlinkSync(moved, second.evidence_directory);
    assert.throws(second.assertUnchanged, { code: "unsafe_local_artifact_directory" });
  } finally {
    assert.ok(cleanupCanonicalTestResources([resources])[0].completed);
  }
}
