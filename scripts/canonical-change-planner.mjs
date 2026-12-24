#!/usr/bin/env node

import path from "node:path";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { CODEX_REUSE_PHASE_IDS } from "./codex-reuse-verification-ownership.mjs";
import {
  RECIPIENT_BROWSER, RECIPIENT_CHECK_IDS, readVerificationSelection, reviewedPathOwner,
  reviewObligationsBinding, targetedDependencies, TARGETED_DEPENDENCIES, validateVerificationSelection,
} from "./canonical-verification-selection.mjs";
import { createCanonicalRevisionReader } from "./canonical-revision-reader.mjs";
const repositoryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

// These are the files the accepted planner loads when classifying a Git diff.
const plannerInputs = [
  "canonical-change-planner.mjs", "canonical-verification-selection.mjs",
  "canonical-revision-reader.mjs", "codex-reuse-verification-ownership.mjs",
  "local-canonical-closeout-budgets.mjs", "browser-verification-owners.v1.json", "local-canonical-change-owners.v1.json",
].map(name => "scripts/" + name);
const plannerReviewFiles = new Set([...plannerInputs, "scripts/test-canonical-change-planner.mjs",
  "scripts/test-canonical-verification-selection.mjs", "scripts/validate-canonical-docs-change.mjs"]);

const SHA_PATTERN = /^[0-9a-f]{40}$/u;
const MAX_DIFF_BYTES = 8 * 1024 * 1024;
const MAX_CHANGED_PATHS = 5_000;
const MAX_PATH_BYTES = 4_096;
const MAX_SUMMARY_PATHS = 200;
const MAX_SUMMARY_BYTES = 64 * 1024;
const browserOwnerManifest = JSON.parse(
  readFileSync(new URL("./browser-verification-owners.v1.json", import.meta.url), "utf8"),
);
const changeOwnerManifest = JSON.parse(
  readFileSync(new URL("./local-canonical-change-owners.v1.json", import.meta.url), "utf8"),
);
export const PERMANENT_BROWSER_PHASE_IDS = Object.freeze([
  ...browserOwnerManifest.canonical_phase_order,
]);
export const VERIFIER_REVIEW_PLAN = "verification-review";
export const CONSUMER_REVIEW_PLAN = "consumer-review";
export const DEPENDENCY_ENVIRONMENT_POLICY = "affected-dependency-v1";
export const OWNER_TARGETED_PLAN = "owner-targeted";
export const OWNER_TARGETED_DEPENDENCY_PHASE_IDS = TARGETED_DEPENDENCIES;
export const TARGETED_PHASE_ORDER = Object.freeze([
  ...changeOwnerManifest.targeted_phase_order,
]);

validateChangeOwnerManifest(changeOwnerManifest);

const DOCUMENTATION_ASSET_EXTENSIONS = new Set([
  ".avif",
  ".gif",
  ".jpeg",
  ".jpg",
  ".png",
  ".svg",
  ".webp",
]);

export function planCanonicalChange({
  eventName,
  baseSha,
  headSha,
  cwd = repositoryRoot,
  selection = null,
}) {
  // Both entry points classify the actual exact-tree delta. A push is not an
  // implicit request to expand explanatory documentation into runtime testing.
  if (!["pull_request", "push"].includes(eventName)) {
    throw new Error(`unsupported canonical planner event: ${eventName || "<missing>"}`);
  }

  assertExactCommit(cwd, "base", baseSha);
  assertExactCommit(cwd, "head", headSha);
  if (baseSha === headSha) {
    throw new Error("canonical planner base and head must differ");
  }

  const reader = createCanonicalRevisionReader(cwd);
  const changes = readGitChanges({ cwd, baseSha, headSha, reader });
  if (changes.length === 0) {
    throw new Error("canonical planner found no pull-request changes");
  }
  if (changes.some(change => plannerInputs.includes(change.oldPath) || plannerInputs.includes(change.newPath))) {
    const accepted = planFromAcceptedInputs({ reader, cwd, eventName, baseSha, headSha, selection });
    if (accepted) return { ...accepted, changes };
  }

  const headTree = () => runGit(cwd, ["rev-parse", `${headSha}^{tree}`], { encoding: "utf8" }).stdout.trim();
  const review = selection === null ? null : validateVerificationSelection(selection, {
    baseSha, headSha, treeSha: headTree(),
    allowedChecks: TARGETED_PHASE_ORDER.slice(1 + OWNER_TARGETED_DEPENDENCY_PHASE_IDS.length),
  });
  if (changes.length > MAX_CHANGED_PATHS) {
    throw new Error("changed path count exceeds the planner limit; review the exact range");
  }

  // The accepted base decides whether a completed verifier review can accompany
  // a product workload required by the planner or established in source review.
  const manifest = "scripts/local-canonical-change-owners.v1.json";
  const environmentPolicy = reader.tree(baseSha).get(manifest)?.mode === "100644"
    ? JSON.parse(reader.read(baseSha, manifest)).environment_policy : undefined;
  if (environmentPolicy !== undefined && environmentPolicy !== DEPENDENCY_ENVIRONMENT_POLICY) {
    throw new Error("unknown accepted verification environment policy");
  }
  const reviewedConsumers = review?.resolved_review_obligations;
  // A selection naming completed obligations must match the original list,
  // including paths for which selecting a check usually resolves the review.
  const compact = reviewedConsumers !== undefined && !Array.isArray(reviewedConsumers);
  const pathSelection = compact || (environmentPolicy && reviewedConsumers) ? null : review;
  const documentContext = createDocumentationContext({ cwd, baseSha, headSha, changes, reader });
  const classifications = changes.map(change => {
    const item = classifyChangeResponsibility(change, documentContext, pathSelection);
    return item.kind === "review" ? retainChangedPathOwners(change, item) : item;
  });
  classifyVerificationTooling(changes, classifications, reader, cwd, baseSha, headSha);
  const owners = [...new Set(classifications.map(item => item.ownerId))].sort(compareCodeUnits);
  const reviews = classifications.filter(item => item.kind === "review" || item.kind === "verifier");
  const unavailable = new Set(classifications.flatMap(item => item.acceptedInputsToReview ?? []));
  if (unavailable.size) reviews.push({ kind: "review",
    obligations: [...unavailable].map(file => "inspect_accepted_planner_input:" + file) });
  const products = classifications.filter(item => item.kind === "targeted" || item.kind === "full" || item.fullReasons?.length || item.phaseIds?.length);
  const fullReasons = products.flatMap(item => item.kind === "full" ? [item.reason] : item.fullReasons ?? []);
  const productPlan = fullReasons.length ? "full-canonical" : products.length ? OWNER_TARGETED_PLAN : null;
  const documentationOnly = classifications.every(item => item.kind === "documentation");
  const operatingPolicyOnly = !documentationOnly && classifications.every(item =>
    ["documentation", "policy-documentation"].includes(item.kind));
  const productChecks = products.flatMap(item => item.phaseIds ?? []);
  const browserChecks = ids => ids.filter(id => PERMANENT_BROWSER_PHASE_IDS.includes(id) || id === RECIPIENT_BROWSER);
  let browserPhaseIds = [];
  if (productPlan === "full-canonical") {
    const fullChanges = changes.filter((_, i) => classifications[i].kind === "full" || classifications[i].fullReasons?.length);
    const browser = classifyCanonicalBrowserOwnership(fullChanges);
    const floor = new Set(browser.phase_ids);
    for (const id of productChecks) floor.add(id === RECIPIENT_BROWSER ? "e2e-project-experience" : id);
    browserPhaseIds = PERMANENT_BROWSER_PHASE_IDS.filter(id => floor.has(id));
    if (browser.unassigned_paths?.length && browserPhaseIds.length < PERMANENT_BROWSER_PHASE_IDS.length) {
      reviews.push({ kind: "review", obligations: browser.unassigned_paths.map(file => "inspect_browser_consumers:" + file) });
    }
  }
  const obligations = [...new Set(reviews.flatMap(item => item.obligations ?? [item.reason]))].sort();
  // The operator records the inspection in the existing PR. This only binds
  // that decision to exact accepted-base obligations and registered checks.
  // An independent source that already permits consumer review can keep its
  // reviewed runtime checks alongside a verifier. Its reviewer establishes
  // the actual product use. Verification tooling and prose alone provide none.
  const hasProductScope = products.length > 0 || classifications.some((item, index) =>
    item.kind === "review" && item.ownerId !== "local-canonical-integrity" &&
    [...changedPaths(changes[index]), ...(item.documentConsumers ?? [])].some(file =>
      !isVerificationToolPath(file) && !isDocumentationCandidate(file) && path.posix.extname(file).toLowerCase() !== ".md"));
  const verifierNeedsSeparateReview = reviews.some(item => item.kind === "verifier") &&
    (environmentPolicy !== DEPENDENCY_ENVIRONMENT_POLICY || !hasProductScope);
  const common = {
    schema_version: 2,
    event: eventName,
    ...(environmentPolicy ? { environment_policy: environmentPolicy } : {}),
    base_sha: baseSha,
    head_sha: headSha,
    change_count: changes.length,
    changed_paths: changes
      .map((change) => change.newPath ?? change.oldPath)
      .filter(Boolean)
      .slice(0, MAX_SUMMARY_PATHS),
    full_reasons: [...new Set(fullReasons)].sort(),
    owner_ids: owners,
    documentation_responsibilities: classifications.flatMap((item) => item.documentation ?? []),
    documentation_checks: [...new Set(classifications.flatMap((item) => item.checks ?? []))].sort(),
    documentation_review_required: classifications.some((item) => item.documentation),
    changes,
  };
  const canResolve = obligations.length > 0 && !unavailable.size && !verifierNeedsSeparateReview;
  const binding = canResolve && (compact || !review)
    ? reviewObligationsBinding({ baseSha, headSha, treeSha: review?.tree ?? headTree() }, obligations) : null;
  if (reviewedConsumers && (!canResolve ||
      JSON.stringify(reviewedConsumers) !== JSON.stringify(compact ? binding : obligations))) {
    throw Object.assign(new Error("selection does not resolve the exact consumer review"), { code: "invalid_verification_selection" });
  }
  if (reviews.length && !reviewedConsumers && review) {
    throw Object.assign(new Error("resolve review obligations before selecting runtime checks"), { code: "invalid_verification_selection" });
  }
  // A compact resolution must have a complete, displayable ordinary review.
  // Check the same preview bound before adding any proposed checks.
  if (reviews.length && (!review || compact)) {
    const consumer = reviews.some(item => item.kind === "review");
    const required = productPlan === OWNER_TARGETED_PLAN ? orderedTargetedPhases(productChecks) : [];
    const preview = boundedSummary({
      ...common,
      plan: consumer ? CONSUMER_REVIEW_PLAN : VERIFIER_REVIEW_PLAN,
      reason: consumer ? "resolve_consumers_before_selecting_checks" : "review_affected_verifier_behavior",
      review_obligations: obligations,
      ...(binding ? { review_obligations_binding: binding } : {}),
      ...(productPlan ? { required_product_plan: { plan: productPlan, targeted_phase_ids: required,
        browser_phase_ids: required.length ? browserChecks(required) : browserPhaseIds } } : {}),
      targeted_phase_ids: [],
      browser_phase_ids: [],
    });
    if (!review) return preview;
  }
  if (review && (documentationOnly || operatingPolicyOnly)) {
    throw Object.assign(new Error("static documentation plan has no runtime selection; use the ordinary planner"), { code: "invalid_verification_selection" });
  }
  const selectedPlan = productPlan ?? (reviewedConsumers ? OWNER_TARGETED_PLAN
    : operatingPolicyOnly ? "operating-policy-only" : "documentation-only");
  const targetedPhaseIds = selectedPlan === OWNER_TARGETED_PLAN
    ? orderedTargetedPhases([...productChecks, ...(review?.checks ?? [])]) : [];
  if (review && selectedPlan === "full-canonical") {
    // The full suites already include every named non-Browser check. Expand
    // the owning Browser when a requested journey falls outside the floor.
    const requested = review.checks.map(id => id === RECIPIENT_BROWSER ? "e2e-project-experience" : id);
    browserPhaseIds = PERMANENT_BROWSER_PHASE_IDS.filter(id => browserPhaseIds.includes(id) || requested.includes(id));
  }
  return boundedSummary({
    ...common,
    plan: selectedPlan,
    ...(review ? { verification_selection: review } : {}),
    reason: reviewedConsumers ? "consumer_review_resolved_with_registered_checks"
      : operatingPolicyOnly ? "documentation_responsibilities"
      : documentationOnly ? "ordinary_documentation_with_review_obligations"
      : selectedPlan === OWNER_TARGETED_PLAN ? "all_changes_have_owner_complete_targeted_coverage"
      : "one_or_more_changes_require_full_canonical",
    targeted_phase_ids: targetedPhaseIds,
    browser_phase_ids: targetedPhaseIds.length ? browserChecks(targetedPhaseIds) : browserPhaseIds,
  });
}

function planFromAcceptedInputs({ reader, cwd, eventName, baseSha, headSha, selection }) {
  const tree = reader.tree(baseSha);
  // Older or synthetic trees without a complete planner keep their conservative
  // classification. They cannot confer the verifier-review rule on themselves.
  if (!plannerInputs.every(file => tree.get(file)?.mode === "100644")) return null;
  const inputs = plannerInputs.map(file => [file, reader.read(baseSha, file)]);
  if (inputs.every(([file, source]) => readFileSync(path.join(repositoryRoot, file), "utf8") === source)) return null;
  const root = mkdtempSync(path.join(tmpdir(), "augnes-base-planner-"));
  try {
    mkdirSync(path.join(root, "scripts"));
    for (const [file, source] of inputs) writeFileSync(path.join(root, file), source);
    // Previous accepted planners can still import helpers retired by the candidate.
    for (const file of ["scripts/canonical-research-registration.mjs", "scripts/canonical-recipient-view.cjs"]) {
      if (tree.get(file)?.mode === "100644") writeFileSync(path.join(root, file), reader.read(baseSha, file));
    }
    // The dependency-free base program reads both original revisions in cwd.
    // No candidate module, temporary Git ref, install or verification slot is needed.
    const program = `
      import { pathToFileURL } from "node:url";
      const { planCanonicalChange } = await import(pathToFileURL(process.argv[2]).href);
      try {
        const { changes, ...result } = planCanonicalChange(JSON.parse(process.argv[3]));
        process.stdout.write(JSON.stringify(result));
      } catch (error) {
        if (error.code !== "invalid_verification_selection") throw error;
        process.exitCode = 2;
      }`;
    const worker = spawnSync(process.execPath, ["--input-type=module", "-e", program, "accepted-planner", path.join(root, plannerInputs[0]),
      JSON.stringify({ cwd: path.resolve(cwd), eventName, baseSha, headSha, selection })],
    { cwd, encoding: "utf8", timeout: 120_000, maxBuffer: MAX_SUMMARY_BYTES + 1024 });
    if (worker.status === 2) throw Object.assign(new Error("accepted base refused verification selection"), { code: "invalid_verification_selection" });
    if (worker.error) throw new Error("accepted-base planner could not start or finish: " + worker.error.code);
    if (worker.status !== 0) {
      const cause = worker.stderr?.match(/^Error: ([^\r\n]{1,300})/mu)?.[1];
      throw new Error("accepted-base planner failed: " + (cause ?? worker.signal ?? worker.status));
    }
    const result = JSON.parse(worker.stdout);
    if (result.base_sha !== baseSha || result.head_sha !== headSha) throw new Error("accepted-base planner target mismatch");
    return result;
  } finally { rmSync(root, { recursive: true, force: true }); }
}

// Inspect the root package's literal script calls without executing shell code.
// Opaque dispatch in a reachable command is a review question.
function packageToolingUse(reader, revision, files, confirmed) {
  const manifests = new Map();
  function manifestAt(directory) {
    if (!manifests.has(directory)) {
      const file = path.posix.join(directory, "package.json");
      const entry = reader.tree(revision).get(file);
      manifests.set(directory, entry?.mode === "100644" ? JSON.parse(reader.read(revision, file)) : null);
    }
    return manifests.get(directory);
  }
  const { scripts = {}, ...metadata } = manifestAt(".");
  const names = files.map(file => path.posix.basename(file, path.posix.extname(file)));
  const unresolved = new Set();
  if (names.some(name => JSON.stringify(metadata).includes(name))) unresolved.add("inspect_package_metadata:package.json");
  const verification = /^(?:pre|post)?(?:test|verify|audit)(?::|$)/u;
  const pending = Object.keys(scripts).filter(key => !verification.test(key)).map(key => [".", key]);
  const visited = new Set();
  while (pending.length) {
    const [directory, key] = pending.pop();
    const owner = path.posix.join(directory, "package.json") + ":" + key;
    if (visited.has(owner)) continue;
    visited.add(owner);
    const commands = manifestAt(directory)?.scripts;
    if (!commands || !Object.hasOwn(commands, key)) continue;
    const command = commands[key];
    pending.push([directory, "pre" + key], [directory, "post" + key]);
    if (/[^a-zA-Z0-9_./:@=+ &;|\n-]/u.test(command)) {
      unresolved.add("inspect_package_command:" + owner);
      continue;
    }
    for (const part of command.split(/&&|\|\||[;&|\n]/u)) {
      const [program, ...args] = part.trim().split(/\s+/u);
      if (!program) continue;
      if (["node", "tsx", "tsc", "next"].includes(program)) {
        if (program === "node" || program === "tsx") {
          let i = 0;
          while (["--import", "--require", "-r", "--tsconfig"].includes(args[i]) && args[i + 1]) {
            if (args[i] !== "--tsconfig" && confirmed.has(path.posix.join(directory, args[i + 1]))) return { product: true };
            i += 2;
          }
          if (args[i] && confirmed.has(path.posix.join(directory, args[i]))) return { product: true };
          if (args[i]?.startsWith("-")) unresolved.add("inspect_package_command:" + owner);
        }
        if (names.some(name => part.includes(name))) unresolved.add("inspect_package_command:" + owner);
        continue;
      }
      if (program !== "npm") { unresolved.add("inspect_package_command:" + owner); continue; }
      const words = args.filter(word => !["--silent", "-s"].includes(word));
      let targetDirectory = directory;
      if (words[0] === "--prefix" && words[1]) {
        const prefix = words[1];
        words.splice(0, 2);
        targetDirectory = path.posix.join(directory, prefix);
        if (path.posix.isAbsolute(prefix) || targetDirectory.startsWith("../") || targetDirectory === ".." || !manifestAt(targetDirectory)) {
          unresolved.add("inspect_package_command:" + owner);
          continue;
        }
      }
      const [verb, target] = words;
      if (["run", "run-script"].includes(verb) && target && !target.startsWith("-")) pending.push([targetDirectory, target]);
      else if (["test", "t", "tst", "start", "restart", "stop"].includes(verb)) {
        pending.push([targetDirectory, ["t", "tst"].includes(verb) ? "test" : verb]);
      } else unresolved.add("inspect_package_command:" + owner);
    }
  }
  return { obligations: [...unresolved] };
}

// A script can be shared through another script or through the product package.
// Follow literal consumers in both trees, including files outside the diff.
function toolingConsumers(cwd, revision, files, reader) {
  const visited = new Set(files);
  const productHits = new Set();
  const obligations = new Set();
  let pending = [...visited];
  while (pending.length) {
    const names = pending.map(file => path.posix.basename(file, path.posix.extname(file)));
    const match = spawnSync("git", ["grep", "-I", "-l", "-z", "-F", ...names.flatMap(name => ["-e", name]), revision,
      "--", "app", "apps", "components", "data", "lib", "native", "plugins", "types", "scripts", ".codex/hooks",
      "proxy.ts", ":(top,glob)*.config.*", ":(exclude,glob)**/*.md"],
    { cwd, encoding: "utf8", timeout: 30_000, maxBuffer: MAX_DIFF_BYTES });
    if (match.error || ![0, 1].includes(match.status)) {
      obligations.add("inspect_unobserved_tooling_consumers:" + revision);
      break;
    }
    pending = [];
    for (const entry of match.stdout.split("\0").filter(Boolean)) {
      const file = entry.slice(revision.length + 1);
      if (visited.has(file)) continue;
      if (file.startsWith("scripts/")) {
        visited.add(file);
        pending.push(file);
      } else {
        // A source hit locates a potential reader; review determines whether
        // it imports, ships, reads, or only records a name.
        productHits.add(file);
      }
    }
  }
  // Trace literal module edges back to the changed files. All other hits
  // remain open for review, including references inside audit records.
  const callers = new Map();
  for (const file of [...visited, ...productHits]) {
    if (!/\.[cm]?[jt]sx?$/u.test(file) || files.includes(file)) continue;
    const source = reader.read(revision, file);
    for (const match of source.matchAll(/^\s*(?:import|export)\s+(?:[^"';\n]+?\s+from\s*)?["']([^"'\n]+)["']/gmu)) {
      const specifier = match[1];
      if (!specifier.startsWith(".") && !specifier.startsWith("@/")) continue;
      const module = specifier.startsWith("@/") ? specifier.slice(2) : path.posix.join(path.posix.dirname(file), specifier);
      if (!callers.has(module)) callers.set(module, []);
      callers.get(module).push(file);
    }
  }
  const confirmed = new Set(files);
  for (const file of confirmed) {
    for (const key of [file, file.slice(0, file.length - path.posix.extname(file).length)]) {
      for (const caller of callers.get(key) ?? []) confirmed.add(caller);
    }
  }
  for (const file of productHits) {
    if (confirmed.has(file)) return { product: true };
    obligations.add("inspect_tooling_consumer:" + file);
  }
  if (reader.tree(revision).has("package.json")) {
    const use = packageToolingUse(reader, revision, [...visited], confirmed);
    if (use.product) return use;
    for (const reason of use.obligations) obligations.add(reason);
  }
  return { obligations: [...obligations] };
}

function isVerificationToolPath(file) {
  return plannerReviewFiles.has(file) || /^scripts\/(?:fixtures\/)?(?:test-|prepare-|run-)?local-canonical-[a-z0-9-]+\.mjs$/u.test(file);
}

function classifyVerificationTooling(changes, classifications, reader, cwd, base, head) {
  const indices = changes.flatMap((change, index) => {
    const file = change.newPath ?? change.oldPath;
    return isVerificationToolPath(file) &&
      ["A", "M", "D"].includes(change.status) &&
      (!change.oldPath || change.oldMode === "100644") && (!change.newPath || change.newMode === "100644") ? [index] : [];
  });
  if (!indices.length) return;
  const unavailable = plannerInputs.filter(file => reader.tree(base).get(file)?.mode !== "100644" ||
    reader.read(base, file) !== readFileSync(path.join(repositoryRoot, file), "utf8"));
  if (unavailable.length) {
    for (const i of indices) classifications[i].acceptedInputsToReview = unavailable;
    return;
  }
  const files = indices.map(i => changes[i].newPath ?? changes[i].oldPath);
  const observe = paths => [base, head].map(revision => toolingConsumers(cwd, revision, paths, reader));
  const combined = observe(files);
  const distinguishProductFiles = files.length > 1 && combined.some(use => use.product);
  for (const index of indices) {
    const file = changes[index].newPath ?? changes[index].oldPath;
    const uses = distinguishProductFiles ? observe([file]) : combined;
    if (uses.some(use => use.product)) {
      classifications[index] = fullClassification("local-canonical-integrity", "product_uses_verification_tool:" + file);
      continue;
    }
    const obligations = uses.flatMap(use => use.obligations);
    classifications[index] = obligations.length
      ? { kind: "review", ownerId: "local-canonical-integrity", obligations }
      : { kind: "verifier", ownerId: "local-canonical-integrity", reason: "review_verifier_behavior:" + file };
  }
}

export function selectCanonicalBrowserPhasesForChanges(changes) {
  return classifyCanonicalBrowserOwnership(changes).phase_ids;
}

export function classifyCanonicalBrowserOwnership(changes, { exactPathsOnly = false } = {}) {
  if (!Array.isArray(changes) || changes.length === 0) {
    throw new Error("canonical browser ownership requires changed paths");
  }
  const rules = browserOwnerManifest.changed_file_selection;
  const selected = new Set();
  const unassigned = new Set();
  let shared = false;
  let composition = false;
  const add = (phaseId) => selected.add(phaseId);
  for (const change of changes) {
    const changedPaths = [change.oldPath, change.newPath].filter(Boolean);
    if (!changedPaths.length) throw new Error("canonical browser ownership requires a source path");
    for (const changedPath of new Set(changedPaths)) {
      const registered = changeOwnerManifest.targeted_owners.find(owner => matchesPathRules(changedPath, owner.path_rules));
      if (registered) {
        for (const id of registered.phase_ids) if (PERMANENT_BROWSER_PHASE_IDS.includes(id)) add(id);
        continue;
      }
      let matchedPath = false;
      const normalized = normalizeRepositoryPath(changedPath).toLowerCase();
      const matches = rule => rule.exact_paths?.some(candidate => candidate.toLowerCase() === normalized) ||
        (!exactPathsOnly && rule.path_fragments?.some(fragment => normalized.includes(fragment.toLowerCase())));
      if (matches(rules.project_experience)) {
        add("e2e-project-experience");
        matchedPath = true;
      }
      if (matches(rules.operator_review_control)) {
        add("e2e-operator-review-control");
        matchedPath = true;
      }
      if (matches(rules.operator_native_host_execution)) {
        add("e2e-operator-native-host-execution");
        matchedPath = true;
      }
      if (matches(rules.operator_work_expectation)) {
        add("e2e-operator-work-expectation");
        matchedPath = true;
      }
      if (matches(rules.operator_multi_candidate)) {
        add("e2e-operator-multi-candidate");
        matchedPath = true;
      }
      if (matches(rules.continuity)) {
        add("e2e-continuity");
        matchedPath = true;
      }
      if (matches(rules.project_composition)) {
        add("e2e-project-experience");
        add("e2e-operator-native-host-execution");
        add("e2e-operator-work-expectation");
        composition = true;
        matchedPath = true;
      }
      if (matches(rules.shared_cross_boundary)) {
        shared = true;
        matchedPath = true;
      }
      if (!matchedPath) unassigned.add(changedPath);
    }
  }
  if (shared) for (const id of PERMANENT_BROWSER_PHASE_IDS) selected.add(id);
  if (composition) add("e2e-golden");
  return {
    ...(unassigned.size ? { unassigned_paths: [...unassigned].sort() } : {}),
    status: unassigned.size ? "unknown" : shared ? "shared" : composition
      ? "composition"
      : selected.size > 1
        ? "multi-owner"
        : "owned",
    phase_ids: PERMANENT_BROWSER_PHASE_IDS.filter((phaseId) =>
      selected.has(phaseId)
    ),
  };
}

export function parseNameStatus(buffer) {
  if (!Buffer.isBuffer(buffer)) {
    throw new Error("canonical planner diff must be a Buffer");
  }
  if (buffer.length > MAX_DIFF_BYTES) {
    throw new Error("canonical planner diff exceeds the bounded input size");
  }
  const tokens = buffer.toString("utf8").split("\0");
  if (tokens.at(-1) !== "") {
    throw new Error("canonical planner diff is not NUL terminated");
  }
  tokens.pop();

  const records = [];
  for (let index = 0; index < tokens.length; ) {
    const statusToken = tokens[index++];
    if (!/^(?:[AMDTU]|[RC][0-9]{1,3})$/u.test(statusToken)) {
      throw new Error(`unsupported canonical diff status: ${statusToken || "<missing>"}`);
    }
    const status = statusToken[0];
    const pathCount = status === "R" || status === "C" ? 2 : 1;
    if (index + pathCount > tokens.length) {
      throw new Error(`malformed canonical diff record: ${statusToken}`);
    }
    const paths = tokens.slice(index, index + pathCount);
    index += pathCount;
    for (const changedPath of paths) validateChangedPath(changedPath);
    records.push({
      status,
      statusToken,
      oldPath: status === "A" ? null : paths[0],
      newPath:
        status === "D"
          ? null
          : status === "R" || status === "C"
            ? paths[1]
            : paths[0],
    });
  }
  return records;
}

export function isDocumentationPath(relativePath) {
  const normalized = normalizeRepositoryPath(relativePath);
  if (/(^|\/)AGENTS\.md$/u.test(normalized)) return false;

  if (normalized.endsWith(".md")) {
    return (
      !normalized.includes("/") ||
      normalized.startsWith("docs/") ||
      normalized.startsWith("research/") ||
      /^\.github\/[^/]+\.md$/u.test(normalized)
    );
  }
  const extension = path.posix.extname(normalized).toLowerCase();
  return (
    (normalized.startsWith("docs/") || normalized.startsWith("research/")) &&
    DOCUMENTATION_ASSET_EXTENSIONS.has(extension)
  );
}

// A registration admits only its literal reviewed Markdown path. Keep the
// ordinary-directory predicate separate: registering a document does not make
// every outgoing reference from that document an audited consumer edge.
function isDocumentationCandidate(relativePath) {
  return isDocumentationPath(relativePath) ||
    relativePath.endsWith(".md") && changeOwnerManifest.documentation_owners.some(
      owner => owner.paths.includes(relativePath),
    );
}

function readGitChanges({ cwd, baseSha, headSha, reader }) {
  const result = runGit(
    cwd,
    [
      "diff",
      "--name-status",
      "-z",
      "--find-renames=50%",
      baseSha,
      headSha,
    ],
    { encoding: "buffer", maxBuffer: MAX_DIFF_BYTES },
  );
  const records = parseNameStatus(result.stdout);
  return records.map((record) => ({
    ...record,
    oldMode: record.oldPath ? readGitMode(reader, baseSha, record.oldPath) : null,
    newMode: record.newPath ? readGitMode(reader, headSha, record.newPath) : null,
  }));
}

function exactRiskMatch(file, owner) {
  const { literal_exact_paths, exact_paths } = owner.path_rules;
  return matchesPathRules(file, { literal_exact_paths, exact_paths });
}

function retainChangedPathOwners(change, item) {
  const phases = new Set(item.phaseIds);
  const structural = !["A", "M"].includes(change.status) ||
    (change.status === "M" && change.oldMode !== change.newMode);
  const obligations = new Set(item.obligations ?? [item.reason]);
  const fullReasons = [];
  for (const file of new Set(changedPaths(change))) {
    if (isDocumentationCandidate(file) || /(^|\/)AGENTS\.md$/u.test(file)) continue;
    const risk = changeOwnerManifest.high_risk_owners.find(owner => exactRiskMatch(file, owner));
    if (risk) fullReasons.push(risk.reason + ":" + file);
    const owner = changeOwnerManifest.targeted_owners.find(owner => matchesPathRules(file, owner.path_rules));
    const checks = owner?.phase_ids ?? reviewedPathOwner(file)?.phaseIds;
    if (checks) {
      for (const id of checks) phases.add(id);
    } else if (matchesAnyPrefix(file, changeOwnerManifest.browser_targeted.eligible_path_prefixes)) {
      // A name that raised a review question cannot also establish its product checks.
      const browser = classifyCanonicalBrowserOwnership([{ newPath: file }], { exactPathsOnly: !structural });
      if (structural && browser.status === "unknown") obligations.add("inspect_browser_consumers:" + file);
      if (browser.phase_ids.length) {
        for (const id of [...changeOwnerManifest.browser_targeted.base_phase_ids, ...browser.phase_ids]) phases.add(id);
      }
    }
  }
  return { ...item, phaseIds: [...phases], fullReasons, obligations: [...obligations] };
}

function classifyChangeResponsibility(change, documentContext, selection) {
  if (change.status === "T" || change.status === "U") {
    return reviewClassification(
      "unknown-change-status",
      `unsafe_status_${change.status}:${change.newPath ?? change.oldPath}`,
    );
  }
  if (change.status === "C") {
    return reviewClassification(
      "unknown-copy-consumers",
      `inspect_copy_consumers:${change.newPath}`,
    );
  }
  if (
    change.status === "D"
      ? !isSafeRegularMode(change.oldMode)
      : !isSafeRegularMode(change.newMode)
  ) {
    return reviewClassification(
      "unsafe-file-mode",
      `unsafe_${change.status === "D" ? "old" : "new"}_mode_${
        change.status === "D" ? change.oldMode ?? "missing" : change.newMode ?? "missing"
      }:${change.newPath ?? change.oldPath}`,
    );
  }
  if (
    change.oldMode !== null &&
    change.status !== "D" &&
    (change.oldMode !== change.newMode || !isSafeRegularMode(change.oldMode))
  ) {
    return reviewClassification(
      "unsafe-file-mode",
      `mode_change:${change.newPath ?? change.oldPath}`,
    );
  }
  const relativePath = change.newPath ?? change.oldPath;
  const documentClassification = classifyDocumentationChange(change, documentContext);
  if (documentClassification) return documentClassification;
  if (change.status === "R") {
    return reviewClassification("unknown-rename-consumers",
      `inspect_rename_consumers:${change.oldPath}->${change.newPath}`);
  }
  if (/(^|\/)AGENTS\.md$/u.test(relativePath)) {
    return reviewClassification("repository-operating-policy", `agents_change_requires_full:${relativePath}`);
  }

  const highRiskOwners = changeOwnerManifest.high_risk_owners.filter(owner =>
    matchesPathRules(relativePath, owner.path_rules));
  if (highRiskOwners.length) {
    const explicit = highRiskOwners.find(owner => exactRiskMatch(relativePath, owner));
    const owner = explicit ?? highRiskOwners[0];
    const classify = explicit ? fullClassification : reviewClassification;
    return classify(owner.id, owner.reason + ":" + relativePath);
  }

  const targetedOwner = changeOwnerManifest.targeted_owners.find((owner) =>
    changedPaths(change).every((changedPath) =>
      matchesPathRules(changedPath, owner.path_rules)
    )
  );
  if (targetedOwner) {
    if (change.status === "D") {
      return reviewClassification(
        targetedOwner.id,
        `inspect_deleted_owner:${relativePath}`,
      );
    }
    return {
      kind: "targeted",
      ownerId: targetedOwner.id,
      phaseIds: targetedOwner.phase_ids,
      reason: `known_owner:${targetedOwner.id}:${relativePath}`,
    };
  }

  if (
    change.status !== "D" &&
    matchesAnyPrefix(
      relativePath,
      changeOwnerManifest.browser_targeted.eligible_path_prefixes,
    )
  ) {
    const browserOwnership = classifyCanonicalBrowserOwnership([change]);
    if (["owned", "multi-owner", "composition"].includes(browserOwnership.status)) {
      const journeys = browserOwnership.phase_ids;
      const ownerId = journeys.length === 1 ? changeOwnerManifest.browser_targeted.phase_owner_ids[journeys[0]]
        : "multi-owner-product-composition";
      if (ownerId) return { kind: "targeted", ownerId,
        phaseIds: [...changeOwnerManifest.browser_targeted.base_phase_ids, ...journeys],
        reason: "known_browser_owner:" + ownerId + ":" + relativePath };
    }
    return reviewClassification(
      browserOwnership.status === "unknown"
        ? "unknown-browser-owner"
        : "multi-owner-product-composition",
      `${browserOwnership.status}_browser_ownership:${relativePath}`,
    );
  }

  if (change.status === "M") {
    const owner = reviewedPathOwner(relativePath, selection);
    if (owner) return owner;
  }
  return reviewClassification(
    "unknown-owner",
    `unknown_or_unmatched_owner:${relativePath}`,
  );
}

// Registration covers inspected responsibilities, not arbitrary Markdown consumers.
// The search is an additional refusal screen; absence of a match is never consumer proof.
const DOCUMENTATION_INFRASTRUCTURE = new Set([
  "scripts/canonical-change-planner.mjs", "scripts/validate-canonical-docs-change.mjs",
  "scripts/local-canonical-change-owners.v1.json", "scripts/test-canonical-change-planner.mjs",
  "scripts/test-local-canonical-executor.mjs", "scripts/test-local-canonical-receipt.mjs",
]);

function createDocumentationContext({ cwd, baseSha, headSha, changes, reader }) {
  if (!changes.some((change) => changedPaths(change).some((p) => isDocumentationCandidate(p) || p === "AGENTS.md"))) {
    return null;
  }
  const treeModes = new Map();
  reader.prefetch([baseSha, headSha].flatMap(revision => [
    ...changes.filter(change => change.status === "M" && change.oldMode === "100644" &&
      change.newMode === "100644" && change.newPath.endsWith(".md") &&
      (isDocumentationCandidate(change.newPath) || change.newPath === "AGENTS.md"))
      .map(change => revision === baseSha ? change.oldPath : change.newPath),
  ].map(file => ({ revision, file }))));
  for (const revision of [baseSha, headSha]) {
    const files = new Map([...reader.tree(revision)]
      .filter(([, entry]) => entry.type !== "tree").map(([file, entry]) => [file, entry.mode]));
    treeModes.set(revision, files);
  }
  return { cwd, baseSha, headSha, treeModes, reader, consumers: new Map() };
}

function documentationConsumers(relativePath, context) {
  if (context.consumers.has(relativePath)) return context.consumers.get(relativePath);
  const consumers = new Set();
  for (const revision of [context.baseSha, context.headSha]) {
    const result = spawnSync("git", ["grep", "-I", "-l", "-z", "-F", "-e", relativePath, "-e", path.posix.basename(relativePath),
      revision, "--"], {
      cwd: context.cwd, encoding: "utf8", maxBuffer: MAX_DIFF_BYTES, timeout: 30_000,
    });
    if (result.error) throw result.error;
    if (![0, 1].includes(result.status)) throw new Error("documentation consumer observation failed");
    const files = result.stdout.split("\0").filter(Boolean).map(entry => entry.slice(revision.length + 1));
    context.reader.prefetch(files.filter(file => file !== relativePath &&
      context.treeModes.get(revision).get(file) === "100644" && file.endsWith(".md") &&
      !isDocumentationPath(file) && file !== "AGENTS.md" && !DOCUMENTATION_INFRASTRUCTURE.has(file))
      .map(file => ({ revision, file })));
    for (const file of files) {
      if (file === relativePath) continue;
      const explanatoryMarkdown = context.treeModes.get(revision).get(file) === "100644" && file.endsWith(".md") && (isDocumentationPath(file) || file === "AGENTS.md");
      if (!explanatoryMarkdown && !DOCUMENTATION_INFRASTRUCTURE.has(file) &&
          !onlyUnrelatedMarkdownDestinations(file, relativePath, revision, context)) consumers.add(file);
    }
  }
  const result = [...consumers].sort();
  context.consumers.set(relativePath, result);
  return result;
}

function onlyUnrelatedMarkdownDestinations(file, relativePath, revision, context) {
  const modes = context.treeModes.get(revision);
  if (modes.get(file) !== "100644" || !file.endsWith(".md")) return false;
  const source = context.reader.read(revision, file);
  // Keep literal repository-path screening, even inside an otherwise local link.
  if (relativePath.includes("/") && source.includes(relativePath)) return false;

  // The validator's broader destination extractor is not occurrence/context proof.
  // Admit only plain inline links, leaving front matter, labels and every residual
  // mention intact. Code, math, escapes, HTML, nested/reference links and other syntax
  // remain conservative; this is deliberately not a general Markdown parser.
  // Screen the whole source: a delimiter prefix does not prove YAML and may hide
  // an open code/HTML context. Tabs and excess list padding may introduce code.
  if (/[`\t\\<>~{}$]|^ {4}/mu.test(source)) return false;
  // Only a sequence of list markers at a line's start can introduce item padding.
  // Marker-shaped text in the remainder of the paragraph is ordinary prose.
  for (const [prefix] of source.matchAll(/^ {0,3}(?:(?:[-+*]|\d{1,9}[.)]) +)+/gmu)) {
    if (prefix.includes("     ")) return false;
  }
  const frontMatter = source.match(/^---\r?\n[\s\S]*?\r?\n(?:---|\.\.\.)(?:\r?\n|$)/u)?.[0] ?? "";
  if (/^---\r?\n/u.test(source) && !frontMatter) return false;
  const body = source.slice(frontMatter.length);
  // A text boundary also excludes link-shaped substrings inside URLs or tokens.
  const links = /(?<!\S)(!?\[[^\[\]\r\n]*\]\()((?:\.\.?\/)*(?:[A-Za-z0-9_-][A-Za-z0-9._-]*\/)*[A-Za-z0-9_-][A-Za-z0-9._-]*\.md)(\))/gu;
  if (/[\[\]]/u.test(body.replace(links, ""))) return false;
  const remaining = frontMatter + body.replace(links, (match, opening, destination, closing) => {
    // Parent segments are permitted only at the start. Never normalize through
    // an unproven directory or symlink (e.g. alias/../other/README.md).
    const target = path.posix.normalize(path.posix.join(path.posix.dirname(file), destination));
    if (target.startsWith("../") || target === relativePath || modes.get(target) !== "100644") return match;
    return opening + closing;
  });
  return !remaining.includes(path.posix.basename(relativePath));
}

// This catches literal-prefix/directory consumers in addition to exact names.
// Opaque computed paths and retained external use still require source review.
function dynamicDocumentationConsumers(relativePath, context) {
  if (!context.dynamicConsumers) {
    context.dynamicConsumers = [];
    for (const revision of [context.baseSha, context.headSha]) {
      const result = spawnSync("git", ["grep", "-I", "-l", "-z", "-E", "[\"'`]((docs|research|apps)(/|[\"'`]))", revision, "--", ":!*.md"], {
        cwd: context.cwd, encoding: "utf8", maxBuffer: MAX_DIFF_BYTES, timeout: 30_000,
      });
      if (result.error) throw result.error;
      if (![0, 1].includes(result.status)) throw new Error("dynamic documentation consumer observation failed");
      const files = result.stdout.split("\0").filter(Boolean)
        .map(entry => entry.slice(revision.length + 1)).filter(file => !DOCUMENTATION_INFRASTRUCTURE.has(file));
      context.reader.prefetch(files.map(file => ({ revision, file })));
      for (const file of files) {
        const source = context.reader.read(revision, file);
        if (path.posix.basename(file) === "package.json") {
          let config;
          try { config = JSON.parse(source); } catch { throw new Error("unreadable documentation package consumer"); }
          for (const candidate of config.files ?? []) {
            if (typeof candidate !== "string") throw new Error("unknown documentation package consumer");
            const literal = candidate.replace(/^\.\//u, "");
            if (/^(?:docs|research|apps)(?:\/|$)/u.test(literal)) {
              context.dynamicConsumers.push({ file, prefix: literal.split(/[*?]/u, 1)[0].replace(/\/$/u, "") });
            }
          }
        }
        for (const match of source.matchAll(/(?:readFile(?:Sync)?|readdir(?:Sync)?|glob(?:Sync)?|copyFile(?:Sync)?)\([\s\S]{0,240}?["'`]((?:docs|research|apps)(?:\/[^"'`]*)?)["'`]/gu)) {
          const literal = match[1];
          if (!path.posix.extname(literal) || literal.includes("${") || /[*?]/u.test(literal)) {
            const prefix = literal.split(/[$*?]/u, 1)[0].replace(/\/$/u, "");
            context.dynamicConsumers.push({ file, prefix });
          }
        }
      }
    }
  }
  return context.dynamicConsumers.filter(({ prefix }) => relativePath === prefix || relativePath.startsWith(`${prefix}/`)).map(({ file }) => file);
}

function classifyDocumentationChange(change, context) {
  const paths = changedPaths(change);
  if (!context || !paths.every((p) => isDocumentationCandidate(p) || p === "AGENTS.md")) return null;
  if (paths.includes("AGENTS.md") && change.status !== "M") {
    return reviewClassification("repository-operating-policy", "agents_change_requires_safe_modification:AGENTS.md");
  }
  const owners = paths.map((p) => changeOwnerManifest.documentation_owners.find((owner) => owner.paths.includes(p)));
  if (change.status !== "M" && owners.some(owner => owner?.modification_only)) {
    return reviewClassification("unproven-documentation-disposition", `documentation_contract_requires_in_place_change:${paths[0]}`);
  }
  const pathDisposition = ["D", "R"].includes(change.status);
  let removedAnchor = false;
  if (change.status === "M" && change.newPath.endsWith(".md")) {
    const previous = collectMarkdownAnchors(context.reader.read(context.baseSha, change.oldPath));
    const proposed = collectMarkdownAnchors(context.reader.read(context.headSha, change.newPath));
    removedAnchor = [...previous].some((anchor) => !proposed.has(anchor));
  }
  const isDisposition = pathDisposition || removedAnchor;
  const authority = owners.some(owner => owner?.disposition === "full");
  if (pathDisposition && (authority || !owners[0] || owners[0].disposition !== "references")) {
    return reviewClassification("unproven-documentation-disposition", `unproven_documentation_consumers:${paths[0]}`);
  }
  for (const [index, file] of paths.entries()) {
    const owner = owners[index];
    if (/(^|\/)AGENTS\.md$/u.test(file) && file !== "AGENTS.md") {
      return reviewClassification("unregistered-documentation-contract", `unregistered_documentation_contract:${file}`);
    }
    const unprovenConsumers = unprovenDocumentationConsumers(file, owner, context);
    if (unprovenConsumers.length) {
      return {
        ...reviewClassification("unproven-documentation-consumers", `unproven_documentation_consumer:${file}:${unprovenConsumers[0]}`),
        documentConsumers: unprovenConsumers,
        obligations: unprovenConsumers.map(source => "inspect_document_consumer:" + file + ":" + source),
        documentation: [{ paths: [...new Set(paths)], responsibility: "unresolved-consumers", disposition: isDisposition,
          consumer_review: "resolve source, packaging and external use before accepting this change" }],
        checks: ["references"],
      };
    }
  }
  const responsibility = authority ? "authority-contract" : isDisposition ? "disposition" : "ordinary";
  return {
    kind: authority ? "policy-documentation" : "documentation",
    ownerId: authority
      ? owners.find((owner) => owner?.disposition === "full").id
      : "documentation",
    phaseIds: [],
    reason: `documentation_${responsibility}`,
    checks: [...new Set([...(isDisposition || authority ? ["references"] : []), ...owners.flatMap((owner) => owner?.checks ?? [])])],
    documentation: [{ paths: [...new Set(paths)], responsibility, disposition: pathDisposition || removedAnchor,
      consumer_review: "required; static references do not prove absence of dynamic or external obligations" }],
  };
}

function unprovenDocumentationConsumers(file, owner, context) {
  const admitted = new Set(owner?.consumer_paths);
  const unknown = new Set();
  // Registration covers the reviewed interface of a reader. If that reader
  // changes alongside the document, ask whether the interface changed too.
  for (const source of admitted) {
    const before = context.reader.tree(context.baseSha).get(source);
    const after = context.reader.tree(context.headSha).get(source);
    if (before?.oid !== after?.oid || before?.mode !== after?.mode) unknown.add(source);
  }
  for (const reference of owner?.reference_consumers ?? []) {
    if (!reference.targets.includes(file)) continue;
    const bindings = reference.path ? [[reference.path, null]] : Object.entries(reference.blobs);
    for (const [source, blob] of bindings) {
      const entries = [context.baseSha, context.headSha]
        .map(revision => context.reader.tree(revision).get(source)).filter(Boolean);
      // A different reader can use a computed path, and git grep can omit
      // symlinks. Check both trees independently of the text search.
      if (entries.some(entry =>
        entry.mode !== "100644" || (blob !== null && entry.oid !== blob))) unknown.add(source);
      admitted.add(source);
    }
  }
  for (const consumer of [...documentationConsumers(file, context), ...dynamicDocumentationConsumers(file, context)]) {
    if (!admitted.has(consumer)) unknown.add(consumer);
  }
  return [...unknown];
}

export function extractMarkdownDestinations(markdown) {
  const destinations = [];
  for (const match of markdown.matchAll(/!?\[[^\]]*\]\(\s*(?:<([^>]+)>|([^\s)]+))(?:\s+[^)]*)?\)/gmu)) {
    destinations.push(match[1] ?? match[2]);
  }
  for (const match of markdown.matchAll(/^\s*\[[^\]]+\]:\s*(?:<([^>]+)>|(\S+))/gmu)) {
    destinations.push(match[1] ?? match[2]);
  }
  return destinations.filter(Boolean);
}

export function collectMarkdownAnchors(markdown) {
  const anchors = new Set();
  const counts = new Map();
  let fence = null;
  let previous = "";
  for (const line of markdown.split(/\r?\n/u)) {
    const fenced = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/u);
    if (fence) {
      if (fenced && fenced[1][0] === fence.marker &&
          fenced[1].length >= fence.length && /^[ \t]*$/u.test(fenced[2])) {
        fence = null;
      }
      continue;
    }
    if (fenced && (fenced[1][0] === "~" || !fenced[2].includes("`"))) {
      fence = { marker: fenced[1][0], length: fenced[1].length };
      previous = "";
      continue;
    }
    const explicitMatches = line.matchAll(/\bid=["']([^"']+)["']/giu);
    for (const match of explicitMatches) anchors.add(match[1].toLowerCase());

    const underline = /^ {0,3}(?:=+|-+)[ \t]*$/u.test(line);
    const heading = line.match(/^ {0,3}#{1,6}\s+(.+?)\s*#*\s*$/u) ??
      (underline && previous ? [line, previous] : null);
    // A setext underline consumes paragraph text, never a preceding heading,
    // code block, thematic break, list/quote marker or reference definition.
    const blockBoundary = /^(?: {4}|\t)|^ {0,3}(?:#{1,6}(?:[ \t]|$)|>|(?:[-+*]|[0-9]{1,9}[.)])(?:[ \t]|$)|\[[^\]]+\]:)/u.test(line) ||
      /^ {0,3}(?:(?:\*[ \t]*){3,}|(?:-[ \t]*){3,}|(?:_[ \t]*){3,})$/u.test(line);
    previous = heading || underline || blockBoundary || !line.trim() ? "" : line;
    if (!heading) continue;
    const base = heading[1]
      .replace(/<[^>]*>/gu, "")
      .replace(/[`*_~]/gu, "")
      .toLowerCase()
      .trim()
      .replace(/[^\p{L}\p{N}\s_-]/gu, "")
      .replace(/\s/gu, "-");
    if (!base) continue;
    const duplicate = counts.get(base) ?? 0;
    counts.set(base, duplicate + 1);
    anchors.add(duplicate === 0 ? base : `${base}-${duplicate}`);
  }
  return anchors;
}

function reviewClassification(ownerId, reason) {
  return { kind: "review", ownerId, reason };
}

function fullClassification(ownerId, reason) {
  return {
    kind: "full",
    ownerId,
    phaseIds: [],
    reason,
  };
}

function changedPaths(change) {
  return [change.oldPath, change.newPath].filter(Boolean);
}

function orderedTargetedPhases(phaseIds) {
  const selected = new Set(phaseIds);
  // The complete unit suite already runs these exact children. Mixed owners
  // retain that broader obligation without running the same checks twice.
  if (selected.has("unit")) {
    for (const id of CODEX_REUSE_PHASE_IDS) selected.delete(id);
    selected.delete("web-recipient-typecheck");
  } else if (CODEX_REUSE_PHASE_IDS.some(id => selected.has(id))) {
    for (const id of CODEX_REUSE_PHASE_IDS) selected.add(id);
  }
  if (selected.has("integration")) {
    selected.delete("web-continuation-client");
    selected.delete("web-recipient-build");
  }
  if (selected.has("e2e-project-experience")) selected.delete(RECIPIENT_BROWSER);
  for (const id of targetedDependencies(selected)) selected.add(id);
  selected.add("targeted-change-validator");
  const ordered = TARGETED_PHASE_ORDER.filter((phaseId) =>
    selected.has(phaseId)
  );
  if (ordered.length !== selected.size || ordered.length < 2) {
    throw new Error("targeted owner phase inventory is unsupported or incomplete");
  }
  return ordered;
}

function matchesAnyPrefix(relativePath, prefixes) {
  const normalized = normalizeRepositoryPath(relativePath).toLowerCase();
  return prefixes.some((prefix) => normalized.startsWith(prefix.toLowerCase()));
}

function matchesPathRules(relativePath, rules) {
  const normalized = normalizeRepositoryPath(relativePath).toLowerCase();
  const basename = path.posix.basename(normalized);
  return (
    // An audited executable admission must not include case variants or path
    // normalization aliases that can name distinct, unregistered consumers.
    rules.literal_exact_paths?.includes(relativePath) ||
    rules.exact_paths?.some(
      (candidate) => candidate.toLowerCase() === normalized,
    ) ||
    rules.path_prefixes?.some((prefix) =>
      normalized.startsWith(prefix.toLowerCase())
    ) ||
    rules.path_fragments?.some((fragment) =>
      normalized.includes(fragment.toLowerCase())
    ) ||
    rules.basenames?.some(
      (candidate) => candidate.toLowerCase() === basename,
    ) ||
    false
  );
}

function validDocumentationReference(owner, reference) {
  if (!Array.isArray(reference?.targets) || !reference.targets.length ||
      reference.targets.some(target => !owner.paths.includes(target)) ||
      typeof reference.scope !== "string" || !reference.scope.trim()) return false;

  if (Object.hasOwn(reference, "path")) {
    return !Object.hasOwn(reference, "blobs") && typeof reference.path === "string" &&
      reference.path === normalizeRepositoryPath(reference.path) && reference.path.endsWith(".md") &&
      !/(^|\/)(?:AGENTS|SKILL)\.md$/iu.test(reference.path);
  }
  if (!reference.blobs || typeof reference.blobs !== "object" || Array.isArray(reference.blobs)) return false;
  const bindings = Object.entries(reference.blobs);
  return bindings.length > 0 && bindings.every(([source, blob]) =>
    source === normalizeRepositoryPath(source) && !source.toLowerCase().endsWith(".md") &&
    !owner.consumer_paths.includes(source) && typeof blob === "string" && SHA_PATTERN.test(blob));
}

export function validateChangeOwnerManifest(manifest) {
  if (
    manifest?.schema !== "augnes.local-canonical-change-owners.v1" ||
    manifest?.version !== 1
  ) {
    throw new Error("canonical change owner manifest identity is invalid");
  }
  const documented = new Set();
  if (!Array.isArray(manifest.documentation_owners)) throw new Error("documentation owners missing");
  for (const owner of manifest.documentation_owners) {
    if (!Array.isArray(owner.paths) || !owner.paths.length ||
        !Array.isArray(owner.checks) || owner.checks.some((check) => check !== "verification-policy") ||
        !Array.isArray(owner.consumer_paths) || !["full", "references"].includes(owner.disposition) ||
        (owner.disposition === "references" && !owner.consumer_scope) ||
        (owner.modification_only !== undefined && owner.modification_only !== true)) {
      throw new Error("invalid documentation owner contract");
    }
    const references = owner.reference_consumers ?? [];
    if (!Array.isArray(references) || references.some(reference => !validDocumentationReference(owner, reference))) {
      throw new Error("invalid documentation reference consumer contract");
    }
    for (const file of owner.paths) {
      if (file !== normalizeRepositoryPath(file) || documented.has(file)) throw new Error("invalid or duplicate documentation path");
      documented.add(file);
    }
  }
  const phaseOrder = manifest.targeted_phase_order;
  const fixedPhaseOrder = [
    "targeted-change-validator",
    ...OWNER_TARGETED_DEPENDENCY_PHASE_IDS,
    "typecheck",
    "unit",
    ...CODEX_REUSE_PHASE_IDS,
    ...RECIPIENT_CHECK_IDS.filter(id => id !== RECIPIENT_BROWSER),
    "authority",
    "integration",
    "operability",
    RECIPIENT_BROWSER,
    ...PERMANENT_BROWSER_PHASE_IDS,
  ];
  if (
    !Array.isArray(phaseOrder) ||
    JSON.stringify(phaseOrder) !== JSON.stringify(fixedPhaseOrder)
  ) {
    throw new Error("canonical targeted phase order is invalid");
  }
  const allowedPhases = new Set(
    phaseOrder.slice(1 + OWNER_TARGETED_DEPENDENCY_PHASE_IDS.length),
  );
  const ownerIds = new Set();
  const exactTargetedPaths = new Set();
  for (const owner of manifest.targeted_owners ?? []) {
    assertOwnerIdentity(owner, ownerIds);
    if (
      !Array.isArray(owner.phase_ids) ||
      owner.phase_ids.length === 0 ||
      new Set(owner.phase_ids).size !== owner.phase_ids.length ||
      owner.phase_ids.some((phaseId) => !allowedPhases.has(phaseId))
    ) {
      throw new Error(`canonical targeted owner is invalid: ${owner.id}`);
    }
    validatePathRules(owner.path_rules, owner.id);
    for (const exactPath of [
      ...(owner.path_rules.literal_exact_paths ?? []),
      ...(owner.path_rules.exact_paths ?? []),
    ]) {
      const normalized = normalizeRepositoryPath(exactPath).toLowerCase();
      if (exactTargetedPaths.has(normalized)) {
        throw new Error(`duplicate canonical targeted exact path: ${exactPath}`);
      }
      exactTargetedPaths.add(normalized);
    }
  }
  const browserTargeted = manifest.browser_targeted;
  if (
    !browserTargeted ||
    !Array.isArray(browserTargeted.eligible_path_prefixes) ||
    browserTargeted.eligible_path_prefixes.length === 0 ||
    !Array.isArray(browserTargeted.base_phase_ids) ||
    browserTargeted.base_phase_ids.some((phaseId) => !allowedPhases.has(phaseId))
  ) {
    throw new Error("canonical browser targeted owner contract is invalid");
  }
  for (const [phaseId, ownerId] of Object.entries(
    browserTargeted.phase_owner_ids ?? {},
  )) {
    if (
      !PERMANENT_BROWSER_PHASE_IDS.includes(phaseId) ||
      phaseId === "e2e-golden" ||
      !/^[a-z0-9][a-z0-9-]{0,79}$/u.test(ownerId)
    ) {
      throw new Error("canonical browser targeted phase owner is invalid");
    }
  }
  for (const owner of manifest.high_risk_owners ?? []) {
    assertOwnerIdentity(owner, ownerIds);
    if (!/^[a-z0-9][a-z0-9_]{0,79}$/u.test(owner.reason ?? "")) {
      throw new Error(`canonical high-risk owner reason is invalid: ${owner.id}`);
    }
    validatePathRules(owner.path_rules, owner.id);
  }
  if ((manifest.high_risk_owners ?? []).length === 0) {
    throw new Error("canonical high-risk owner inventory is empty");
  }
  return true;
}

function assertOwnerIdentity(owner, ownerIds) {
  if (!/^[a-z0-9][a-z0-9-]{0,79}$/u.test(owner?.id ?? "")) {
    throw new Error("canonical owner id is invalid");
  }
  if (ownerIds.has(owner.id)) {
    throw new Error(`duplicate canonical owner id: ${owner.id}`);
  }
  ownerIds.add(owner.id);
}

function validatePathRules(rules, ownerId) {
  if (rules?.literal_exact_paths !== undefined &&
      (!Array.isArray(rules.literal_exact_paths) ||
       rules.literal_exact_paths.length === 0)) {
    throw new Error(`canonical literal exact paths are invalid: ${ownerId}`);
  }
  const entries = [
    ...(rules?.literal_exact_paths ?? []),
    ...(rules?.exact_paths ?? []),
    ...(rules?.path_prefixes ?? []),
    ...(rules?.path_fragments ?? []),
    ...(rules?.basenames ?? []),
  ];
  if (
    entries.length === 0 ||
    entries.some((entry) => typeof entry !== "string" || entry.length === 0)
  ) {
    throw new Error(`canonical owner path rules are invalid: ${ownerId}`);
  }
  for (const exactPath of rules?.exact_paths ?? []) {
    normalizeRepositoryPath(exactPath);
  }
  for (const exactPath of rules?.literal_exact_paths ?? []) {
    if (exactPath !== normalizeRepositoryPath(exactPath)) {
      throw new Error(`canonical literal exact path is not normalized: ${ownerId}`);
    }
  }
  for (const prefix of rules?.path_prefixes ?? []) {
    normalizeRepositoryPath(prefix);
  }
}

function readGitMode(reader, revision, relativePath) {
  const entry = reader.tree(revision).get(relativePath);
  if (!entry) return null;
  if (!["blob", "tree"].includes(entry.type)) {
    throw new Error(`malformed git tree entry for ${relativePath}`);
  }
  return entry.mode;
}

function assertExactCommit(cwd, label, sha) {
  if (!SHA_PATTERN.test(sha ?? "")) {
    throw new Error(`canonical planner ${label} SHA must be exactly 40 lowercase hex characters`);
  }
  runGit(cwd, ["cat-file", "-e", `${sha}^{commit}`], {
    encoding: "buffer",
    maxBuffer: 64 * 1024,
  });
}

function runGit(cwd, args, options) {
  const result = spawnSync("git", args, {
    cwd,
    stdio: ["ignore", "pipe", "pipe"],
    timeout: 30_000,
    ...options,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    const stderr = Buffer.isBuffer(result.stderr)
      ? result.stderr.toString("utf8")
      : String(result.stderr ?? "");
    throw new Error(`git ${args[0]} failed: ${stderr.trim() || `exit ${result.status}`}`);
  }
  return result;
}

function validateChangedPath(relativePath) {
  if (
    typeof relativePath !== "string" ||
    relativePath.length === 0 ||
    Buffer.byteLength(relativePath, "utf8") > MAX_PATH_BYTES ||
    relativePath.includes("\0")
  ) {
    throw new Error("canonical planner encountered a malformed or oversized path");
  }
  normalizeRepositoryPath(relativePath);
}

function normalizeRepositoryPath(relativePath) {
  const normalized = path.posix.normalize(relativePath.replaceAll("\\", "/"));
  if (
    path.posix.isAbsolute(normalized) ||
    normalized === ".." ||
    normalized.startsWith("../") ||
    normalized === "."
  ) {
    throw new Error(`canonical planner path escapes the repository: ${relativePath}`);
  }
  return normalized;
}

function isSafeRegularMode(mode) {
  return mode === "100644";
}

function compareCodeUnits(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}

function boundedSummary(summary) {
  const publicSummary = { ...summary };
  delete publicSummary.changes;
  const serialized = JSON.stringify(publicSummary);
  if (Buffer.byteLength(serialized, "utf8") > MAX_SUMMARY_BYTES) {
    // Never displace a previously visible obligation with the optional shortcut.
    if (summary.review_obligations_binding) {
      const { review_obligations_binding, ...original } = summary;
      return boundedSummary(original);
    }
    throw new Error("canonical planner summary exceeds the bounded output size");
  }
  return summary;
}

function parseCliArguments(argv) {
  const values = new Map();
  for (let index = 0; index < argv.length; index += 2) {
    const key = argv[index];
    const value = argv[index + 1];
    if (!key?.startsWith("--") || value === undefined) {
      throw new Error("canonical planner arguments must be --key value pairs");
    }
    values.set(key.slice(2), value);
  }
  return values;
}

function cliSummary(plan) {
  const summary = { ...plan };
  delete summary.changes;
  return summary;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = parseCliArguments(process.argv.slice(2));
    const plan = planCanonicalChange({
      eventName: args.get("event"),
      selection: args.has("selection") ? readVerificationSelection(args.get("selection")) : null,
      baseSha: args.get("base"),
      headSha: args.get("head"),
    });
    const summary = cliSummary(plan);
    console.log(JSON.stringify(summary));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
