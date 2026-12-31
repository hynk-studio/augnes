import { spawnSync } from "node:child_process";
import { lstatSync, realpathSync } from "node:fs";
import path from "node:path";
import { ensureBoundedLocalDirectory, LOCAL_ARTIFACT_DIRECTORY } from "./local-canonical-environment.mjs";
import {
  admitVerificationContext, assertVerificationContext, physicalFingerprint, verificationAnchorRoot,
} from "./local-canonical-verification-context.mjs";

function checkGitEnvironment() {
  if (Object.keys(process.env).some(name =>
    /^GIT_(?:DIR|WORK_TREE|IMPLICIT_WORK_TREE|COMMON_DIR|INDEX_FILE|OBJECT_DIRECTORY|ALTERNATE_OBJECT_DIRECTORIES|GRAFT_FILE|SHALLOW_FILE|CONFIG|CONFIG_COUNT|CONFIG_PARAMETERS)$/u.test(name)))
    throw new Error("codex_rolling_git_redirect_refused");
}

function git(root, ...args) {
  const result = spawnSync("git", ["--no-replace-objects", "--no-optional-locks", ...args], {
    cwd: root, encoding: "utf8", timeout: 10_000, maxBuffer: 8 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"],
  });
  if (result.status !== 0 || result.error || result.signal) throw new Error("codex_rolling_git_identity_unavailable");
  return result.stdout.trimEnd();
}

// A linked checkout contributes the source only. Both entry points must see
// the registered Mac's existing reservations, even when its local main lags.
export function admitCodexRollingCheckoutV01(base, kind = "canonical") {
  checkGitEnvironment();
  const root = process.cwd();
  if (!process.argv[1] || !["run-codex-rolling-stable-candidate.ts", "run-codex-first-native-trial.ts"].some(
    name => realpathSync(process.argv[1]) === path.join(root, "scripts", name)))
    throw new Error("codex_rolling_checkout_entrypoint_mismatch");
  return bindCodexRollingCheckoutV01(root, admitVerificationContext({ repositoryRoot: root, kind }), base);
}

export function bindCodexRollingCheckoutV01(root, context, base) {
  const anchor = verificationAnchorRoot(context);
  function source() {
    checkGitEnvironment();
    assertVerificationContext(context, root);
    const head = git(root, "rev-parse", "HEAD");
    const isolated = context.kind === "isolated-worktree";
    const main = isolated ? "refs/remotes/origin/main" : "refs/heads/main";
    if (!/^[a-f0-9]{40}$/u.test(base) ||
        realpathSync(path.resolve(root, git(root, "rev-parse", "--git-common-dir"))) !== path.join(anchor, ".git") ||
        git(root, "merge-base", "--all", main, head) !== base ||
        (!isolated && git(root, "rev-parse", main) !== base) ||
        git(root, "branch", "--show-current") === "main" ||
        git(root, "ls-files", "-v", "-z").split("\0").some(entry => /^[Sa-z] /u.test(entry)) ||
        git(root, "status", "--porcelain=v1", "--untracked-files=all") !== "")
      throw new Error("codex_rolling_exact_clean_source_required");
    return { base_commit: base, head_commit: head, head_tree: git(root, "rev-parse", head + "^{tree}") };
  }

  const augnes_source = Object.freeze(source());
  const evidence_directory = path.join(anchor, LOCAL_ARTIFACT_DIRECTORY, "codex-rolling-candidates");
  function evidenceIdentity(create) {
    for (const dir of [path.dirname(evidence_directory), evidence_directory]) {
      if (!ensureBoundedLocalDirectory(anchor, dir, { create }))
        throw new Error("codex_rolling_evidence_directory_invalid");
      const stat = lstatSync(dir);
      if (stat.uid !== process.getuid() || (stat.mode & (dir === evidence_directory ? 0o077 : 0o022)))
        throw new Error("codex_rolling_evidence_directory_invalid");
    }
    return physicalFingerprint(evidence_directory);
  }
  const evidence = evidenceIdentity(true);
  function assertUnchanged() {
    if (source().head_commit !== augnes_source.head_commit || evidenceIdentity(false) !== evidence)
      throw new Error("codex_rolling_source_changed_during_run");
  }
  function assertProbeChanged(previous) {
    // A different commit or a documentation edit alone cannot justify a supplement.
    if (!/^[a-f0-9]{40}$/u.test(previous.head_commit) ||
        git(root, "rev-parse", previous.head_commit + "^{tree}") !== previous.head_tree ||
        !git(root, "diff", "--no-ext-diff", "--name-only", previous.head_commit, augnes_source.head_commit, "--",
          "lib/vnext/native-host/codex-app-server-adapter.ts", "lib/vnext/native-host/codex-ordinary-runtime-candidate.ts",
          "lib/vnext/native-host/codex-rolling-stable-candidate.ts"))
      throw new Error("codex_rolling_checker_change_required");
  }
  return { augnes_source, evidence_directory, assertUnchanged, assertProbeChanged };
}
