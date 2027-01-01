import { createHash, randomBytes } from "node:crypto";
import {
  chmodSync,
  closeSync,
  constants,
  existsSync,
  fstatSync,
  lstatSync,
  mkdirSync,
  openSync,
  readFileSync,
  readSync,
  realpathSync,
  statfsSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { selectedBrowserInput } from "./local-canonical-browser-input.mjs";

import {
  CANONICAL_DARWIN_REPOSITORY_ROOT,
  CANONICAL_ORIGIN_URL,
  CANONICAL_REPOSITORY_ID,
  matchCanonicalRepositoryIdentity,
} from "./canonical-repository-identity.mjs";
import { isSupportedNodeVersion, SUPPORTED_NODE_RANGE } from "../plugins/augnes-operator/mcp/node-runtime-policy.mjs";
import { assertVerificationContext } from "./local-canonical-verification-context.mjs";

export const WINDOWS_AUTHORIZED_REPOSITORY_ROOT_ENV =
  "AUGNES_CANONICAL_WINDOWS_REPOSITORY_ROOT";
export const AUTHORIZED_REPOSITORY_ROOT = process.platform === "win32"
  ? process.env[WINDOWS_AUTHORIZED_REPOSITORY_ROOT_ENV] ?? ""
  : CANONICAL_DARWIN_REPOSITORY_ROOT;
export const AUTHORIZED_REPOSITORY_ID = CANONICAL_REPOSITORY_ID;
export const AUTHORIZED_ORIGIN_URL = CANONICAL_ORIGIN_URL;
// Closed reviewed-revision and incident formats bind the Node used for
// their original observations. Never use this pin to admit a new run.
export const HISTORICAL_REVISION_NODE_VERSION = "24.22.1";
export const CANONICAL_NODE_VERSION = readFileSync(new URL("../.node-version", import.meta.url), "utf8").replace(/\r?\n$/u, "");
if (!isSupportedNodeVersion(CANONICAL_NODE_VERSION, { major: 24 })) {
  throw new Error(".node-version must select a supported Node 24 release");
}
// These readers also exercise live child processes in isolated repositories.
// Only an exact historical Git marker permits the retired version.
export function revisionWitnessNodeVersion(git, head) {
  const marker = git(["ls-tree", "-z", head, "--", ".node-version"]).toString();
  if (!marker) return CANONICAL_NODE_VERSION;
  if (!marker.startsWith("100644 blob ")) throw new Error("invalid revision Node marker");
  const version = git(["show", head + ":.node-version"]).toString().replace(/\r?\n$/u, "");
  if (version !== HISTORICAL_REVISION_NODE_VERSION && version !== CANONICAL_NODE_VERSION)
    throw new Error("unsupported revision Node marker");
  return version;
}
export const CANONICAL_NPM_VERSION = "11.21.3";
export const CANONICAL_NODE_COMPATIBILITY = SUPPORTED_NODE_RANGE;
export const LOCAL_ARTIFACT_DIRECTORY = ".augnes-local-verification";
export const QUICK_MINIMUM_DISK_BYTES = 1024 ** 3;
export const FULL_MINIMUM_DISK_BYTES = 15 * 1024 ** 3;

const SHA_PATTERN = /^[0-9a-f]{40}$/u;
const BROWSER_CANDIDATES = Object.freeze([
  {
    path: "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    name: "Microsoft Edge",
  },
  {
    path: "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    name: "Microsoft Edge",
  },
  {
    path: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    name: "Google Chrome",
  },
  {
    path: "/Applications/Chromium.app/Contents/MacOS/Chromium",
    name: "Chromium",
  },
  {
    path: "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    name: "Microsoft Edge",
  },
  { path: "/usr/bin/google-chrome", name: "Google Chrome" },
  { path: "/usr/bin/google-chrome-stable", name: "Google Chrome" },
  { path: "/usr/bin/chromium", name: "Chromium" },
  { path: "/usr/bin/chromium-browser", name: "Chromium" },
]);

export function assertAuthorizedRepositoryIdentity({
  resolvedRoot,
  originUrl,
}) {
  return matchCanonicalRepositoryIdentity({ resolvedRoot, originUrl });
}

export function assertExactSha(value, label) {
  if (!SHA_PATTERN.test(value ?? "")) {
    const error = new Error(
      `${label} SHA must be exactly 40 lowercase hexadecimal characters`,
    );
    error.code = `invalid_${safeLabel(label)}_sha`;
    throw error;
  }
  return value;
}

export function collectRepositoryIdentity(repositoryRoot, { verificationContext = null } = {}) {
  const resolvedRoot = realpathSync(repositoryRoot);
  const origin = runGit(resolvedRoot, ["remote", "get-url", "origin"]).trim();
  const authorizedIdentity = verificationContext
    ? assertVerificationContext(verificationContext, resolvedRoot)
    : assertAuthorizedRepositoryIdentity({
    resolvedRoot,
    originUrl: origin,
  });

  const headSha = runGit(resolvedRoot, ["rev-parse", "HEAD"]).trim();
  assertExactSha(headSha, "head");
  const branchResult = runGitResult(
    resolvedRoot,
    ["symbolic-ref", "--quiet", "--short", "HEAD"],
    { acceptedStatuses: new Set([0, 1]) },
  );
  const branch = branchResult.status === 0 ? branchResult.stdout.trim() : null;
  const worktreeOutput = runGit(resolvedRoot, [
    "status",
    "--porcelain=v1",
    "--untracked-files=all",
  ]);

  return {
    repository_id: authorizedIdentity.repository_id,
    origin,
    head_sha: headSha,
    branch,
    detached: branch === null,
    worktree_dirty: worktreeOutput.length > 0,
  };
}

export function assertCommitExists(repositoryRoot, sha, label) {
  assertExactSha(sha, label);
  const result = runGitResult(
    repositoryRoot,
    ["cat-file", "-e", `${sha}^{commit}`],
    { acceptedStatuses: new Set([0, 1, 128]) },
  );
  if (result.status !== 0) {
    const error = new Error(`${label} commit is unavailable locally`);
    error.code = `missing_${safeLabel(label)}_commit`;
    throw error;
  }
}

export function collectHostEnvironment(repositoryRoot) {
  const browser = selectBrowserExecutable(repositoryRoot);
  const capacityHost = collectVerificationCapacityHost(repositoryRoot);
  const nodeExecutableVersion = runVersionCommand("node", ["--version"]).replace(
    /^v/u,
    "",
  );
  const npmVersion = process.platform === "win32"
    ? runVersionCommand(process.execPath, [windowsNpmCliPath(), "--version"])
    : runVersionCommand("npm", ["--version"]);
  const productVersion =
    process.platform === "darwin"
      ? runVersionCommand("sw_vers", ["-productVersion"])
      : os.release();
  const productBuild =
    process.platform === "darwin"
      ? runVersionCommand("sw_vers", ["-buildVersion"])
      : null;

  return {
    public: {
      operating_system:
        process.platform === "darwin" ? "macOS" : process.platform,
      operating_system_version: productVersion,
      operating_system_build: productBuild,
      architecture: process.arch,
      ...capacityHost,
      free_memory_bytes_at_start: os.freemem(),
      node_version: process.versions.node,
      path_node_version: nodeExecutableVersion,
      npm_version: npmVersion,
      browser: {
        available: browser !== null,
        name: browser?.name ?? null,
        source: browser?.source ?? null,
      },
      sleep_prevention: {
        available: existsSync("/usr/bin/caffeinate"),
        used: false,
      },
    },
    browserExecutablePath: browser?.path ?? null,
  };
}

export function collectVerificationCapacityHost(repositoryRoot) {
  return {
    logical_cpu_count: os.cpus().length,
    physical_memory_bytes: os.totalmem(),
    disk_free_bytes_at_start: collectDiskObservation(repositoryRoot).free_bytes,
  };
}

export function collectDiskObservation(repositoryRoot) {
  const stats = statfsSync(repositoryRoot, { bigint: true });
  return {
    free_bytes: Number(stats.bavail * stats.bsize),
    total_bytes: Number(stats.blocks * stats.bsize),
  };
}

export function evaluateNodePolicy(version = process.versions.node) {
  const canonicalMatch = version === CANONICAL_NODE_VERSION;
  const compatibilityMatch =
    isSupportedNodeVersion(version);
  return {
    canonical_version: CANONICAL_NODE_VERSION,
    compatibility_range: CANONICAL_NODE_COMPATIBILITY,
    actual_version: version,
    canonical_match: canonicalMatch,
    compatibility_match: compatibilityMatch,
  };
}

export function assertDecidingEnvironment({
  host,
  nodePolicy,
  diskMinimumBytes,
}) {
  const supportedPlatform =
    (host.operating_system === "macOS" && host.architecture === "arm64") ||
    (host.operating_system === "win32" && host.architecture === "x64");
  if (!supportedPlatform) {
    const error = new Error(
      "deciding local canonical execution requires macOS arm64 or Windows x64",
    );
    error.code = "unsupported_deciding_platform";
    throw error;
  }
  if (
    host.path_node_version !== host.node_version ||
    nodePolicy.canonical_match !== true
  ) {
    const error = new Error(
      `deciding local canonical execution requires Node ${CANONICAL_NODE_VERSION}`,
    );
    error.code = "canonical_node_mismatch";
    throw error;
  }
  if (host.npm_version !== CANONICAL_NPM_VERSION) {
    const error = new Error(
      `deciding local canonical execution requires npm ${CANONICAL_NPM_VERSION}`,
    );
    error.code = "canonical_npm_mismatch";
    throw error;
  }
  if (host.logical_cpu_count < 2) {
    const error = new Error(
      "deciding local canonical execution requires at least two logical CPUs",
    );
    error.code = "insufficient_logical_cpus";
    throw error;
  }
  if (host.physical_memory_bytes < 8 * 1024 ** 3) {
    const error = new Error(
      "deciding local canonical execution requires at least 8 GiB of memory",
    );
    error.code = "insufficient_physical_memory";
    throw error;
  }
  if (host.disk_free_bytes_at_start < diskMinimumBytes) {
    const error = new Error(
      "local canonical execution has insufficient repository-volume disk space",
    );
    error.code = "insufficient_disk_space";
    throw error;
  }
}

export function hashFile(filePath) {
  return createHash("sha256").update(readFileSync(filePath)).digest("hex");
}

export function ensureBoundedLocalDirectory(repositoryRoot, candidate, { create = true } = {}) {
  const resolvedRepositoryRoot = realpathSync(repositoryRoot);
  const absoluteCandidate = path.resolve(candidate);
  const relative = path.relative(resolvedRepositoryRoot, absoluteCandidate);
  if (
    relative === "" ||
    relative === ".." ||
    relative.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relative)
  ) {
    const error = new Error("local artifact directory escapes the repository");
    error.code = "local_artifact_directory_escape";
    throw error;
  }
  let current = resolvedRepositoryRoot;
  for (const segment of relative.split(path.sep)) {
    current = path.join(current, segment);
    let stats = lstatSync(current, { throwIfNoEntry: false });
    if (!stats) {
      if (!create) return null;
      try { mkdirSync(current, { mode: 0o700 }); }
      catch (error) { if (error.code !== "EEXIST") throw error; }
      stats = lstatSync(current);
    }
    if (!stats.isDirectory() || stats.isSymbolicLink()) {
      const error = new Error(
        "local artifact path must contain only real directories",
      );
      error.code = "unsafe_local_artifact_directory";
      throw error;
    }
  }
  if (realpathSync(absoluteCandidate) !== absoluteCandidate) {
    throw Object.assign(new Error("local artifact directory changed during observation"), { code: "unsafe_local_artifact_directory" });
  }
  return absoluteCandidate;
}

export function ensureMachineFingerprint(artifactRoot) {
  chmodSync(artifactRoot, 0o700);
  const identityPath = path.join(artifactRoot, "machine-id");
  if (!existsSync(identityPath)) {
    try {
      const descriptor = openSync(identityPath, "wx", 0o600);
      writeFileSync(descriptor, randomBytes(32).toString("hex"), {
        encoding: "utf8",
      });
      closeSync(descriptor);
    } catch (error) {
      if (error?.code !== "EEXIST") throw error;
    }
  }
  const identityStats = lstatSync(identityPath);
  if (!identityStats.isFile() || identityStats.isSymbolicLink()) {
    const error = new Error("local canonical machine identity is unsafe");
    error.code = "unsafe_local_machine_identity";
    throw error;
  }
  chmodSync(identityPath, 0o600);
  const localMaterial = readFileSync(identityPath, "utf8").trim();
  if (!/^[0-9a-f]{64}$/u.test(localMaterial)) {
    const error = new Error("local canonical machine identity is malformed");
    error.code = "malformed_local_machine_identity";
    throw error;
  }
  return createHash("sha256")
    .update("augnes-local-canonical-machine-v1\0")
    .update(localMaterial)
    .digest("hex")
    .slice(0, 32);
}

// Stock in the explicitly versioned Browser lane must not create an identity
// or even chmod an existing one. Unsafe/missing state is evidence, not repair.
export function readMachineFingerprint(artifactRoot) {
  const refuse = () => Object.assign(new Error("stock_machine_identity_unsafe"), { code: "stock_machine_identity_unsafe" });
  const root = lstatSync(artifactRoot);
  if (!root.isDirectory() || root.isSymbolicLink() || realpathSync(artifactRoot) !== artifactRoot || (root.mode & 0o077)) throw refuse();
  const file = path.join(artifactRoot, "machine-id"), before = lstatSync(file, { bigint: true });
  if (!before.isFile() || before.isSymbolicLink() || before.nlink !== 1n || (before.mode & 0o777n) !== 0o600n || before.size > 65n || before.uid !== BigInt(root.uid)) throw refuse();
  const descriptor = openSync(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try {
    const same = s => ["dev", "ino", "mode", "uid", "gid", "nlink", "size", "mtimeNs", "ctimeNs"].every(k => s[k] === before[k]);
    if (!same(fstatSync(descriptor, { bigint: true }))) throw refuse();
    const buffer = Buffer.alloc(66); let length = 0, count;
    while (length < buffer.length && (count = readSync(descriptor, buffer, length, buffer.length - length, null)) > 0) length += count;
    const material = buffer.subarray(0, length).toString("utf8").trim();
    if (length > 65 || !/^[0-9a-f]{64}$/u.test(material) || !same(fstatSync(descriptor, { bigint: true })) || !same(lstatSync(file, { bigint: true }))) throw refuse();
    return createHash("sha256").update("augnes-local-canonical-machine-v1\0").update(material).digest("hex").slice(0, 32);
  } finally { closeSync(descriptor); }
}

export function runGit(repositoryRoot, args) {
  return runGitResult(repositoryRoot, args).stdout;
}

function runGitResult(
  repositoryRoot,
  args,
  { acceptedStatuses = new Set([0]) } = {},
) {
  const result = spawnSync("git", args, {
    cwd: repositoryRoot,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 8 * 1024 * 1024,
  });
  if (result.error) throw result.error;
  if (!acceptedStatuses.has(result.status)) {
    const error = new Error(`git ${args[0]} failed`);
    error.code = "git_command_failed";
    throw error;
  }
  return {
    status: result.status,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
  };
}

function selectBrowserExecutable(repositoryRoot) {
  const binding = selectedBrowserInput({ repositoryRoot });
  if (binding) throw Object.assign(new Error("qualification_route_retired"), { code: "qualification_route_retired" });
  const configured = process.env.AUGNES_BROWSER_EXECUTABLE_PATH?.trim();
  if (configured && path.isAbsolute(configured) && existsSync(configured)) {
    return {
      path: configured,
      name: path.basename(configured),
      source: "operator_selected",
    };
  }
  const selected = BROWSER_CANDIDATES.find((candidate) =>
    existsSync(candidate.path),
  );
  return selected ? { ...selected, source: "repository_candidate_order" } : null;
}

function runVersionCommand(command, args) {
  const result = spawnSync(command, args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    timeout: 10_000,
  });
  if (result.error || result.status !== 0) {
    const error = new Error(`${command} version inspection failed`);
    error.code = "environment_version_inspection_failed";
    throw error;
  }
  return result.stdout.trim();
}

function windowsNpmCliPath() {
  return path.join(
    path.dirname(process.execPath),
    "node_modules",
    "npm",
    "bin",
    "npm-cli.js",
  );
}

function safeLabel(value) {
  return String(value ?? "unknown")
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, "_")
    .replace(/^_+|_+$/gu, "")
    .slice(0, 40);
}
