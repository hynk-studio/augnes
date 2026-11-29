#!/usr/bin/env node

import assert from "node:assert/strict";
import { projectExperienceSteps } from "./project-experience-serial-budget.mjs";
import { RESEARCH_REGISTRATION_PATH, RESEARCH_SOURCE_PATHS, RESEARCH_OWNER_ID,
  loadResearchTestSteps } from "./canonical-research-registration.mjs";
import { CODEX_REUSE_OWNER_IDS, CODEX_REUSE_PHASE_IDS } from "./codex-reuse-verification-ownership.mjs";
import { assertVerificationDocumentation } from "./validate-canonical-docs-change.mjs";
import { buildPhasePlan, OPERATING_POLICY_PHASE_IDS } from "./run-local-canonical-verification.mjs";
import { integrationBudgetRegistration, registeredFixtureBudget, inspectReviewedFixtureRegistration, REGISTERED_INTEGRATION_BUDGET, verifyIntegrationBudgetAdoptedEntries } from "./local-canonical-fixture-budget-witness.mjs";
import { integrationBudgetAuthorityBindings, integrationBudgetAuthorityScope, INTEGRATION_BUDGET_GRANT,
  INTEGRATION_BUDGET_LIMIT, MATERIAL_HISTORY_BOUNDARY } from "./local-canonical-git-observation.mjs";
import { spawnSync } from "node:child_process";
import { runCanonicalChild, canonicalChildAcceptanceFailure } from "./canonical-child-runner.mjs";
import { createCanonicalTestResourceRoot, buildCanonicalChildEnvironment, cleanupCanonicalTestResources } from "./canonical-test-environment.mjs";
import {
  existsSync,
  readFileSync,
  readdirSync,
  statSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  buildRuntimeOperabilityCanonicalSteps,
  createRuntimeOperabilityContext,
} from "./runtime-operability-ownership.mjs";
import {
  assertCanonicalConcurrentChildLabelsV01,
  DEFAULT_CANONICAL_TERM_GRACE_MS,
  DEFAULT_CANONICAL_KILL_GRACE_MS,
  normalizeCanonicalConcurrentChildLabelV01,
} from "./canonical-child-runner.mjs";

const repositoryRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

const documentationHead = process.argv.length === 2 ? null : process.argv[2] === "--head" && /^[0-9a-f]{40}$/u.test(process.argv[3] ?? "") && process.argv.length === 4 ? process.argv[3] : undefined;
assert.notEqual(documentationHead, undefined, "policy contract arguments must be --head <exact commit>");
const agents = readRepositoryFile("AGENTS.md");
const readme = readRepositoryFile("README.md");
const localPolicy = readRepositoryFile(
  ".github/LOCAL_CANONICAL_VERIFICATION.md",
);
const pullRequestTemplate = readRepositoryFile(
  ".github/pull_request_template.md",
);
const canonicalSuite = readRepositoryFile(
  "scripts/run-canonical-test-suite.mjs",
);
const registration = (suite = canonicalSuite, executor = readRepositoryFile("scripts/run-local-canonical-verification.mjs")) =>
  integrationBudgetRegistration(([, target]) => {
    const file = target.split(":")[1];
    return Buffer.from(file === "scripts/run-canonical-test-suite.mjs" ? suite :
      file === "scripts/run-local-canonical-verification.mjs" ? executor : readRepositoryFile(file));
  }, "fixture");
const actualIntegration = registration();
assert.throws(() => registration(canonicalSuite.replace(
  '...rootNode("scripts/test-external-response.ts")', '...rootNode("scripts/test-external-response-selective.ts")',
)), /revision_fixture_budget_invalid/u);
assert.throws(() => registration(canonicalSuite.replace(
  /(...rootNode\("scripts\/test-external-response\.ts"\),[\s\S]*?requireNaturalExit:) true/u, "$1 false",
)), /revision_fixture_budget_invalid/u);
assert.throws(() => registration(canonicalSuite.replace(
  '...rootNode("scripts/test-external-response.ts"),',
  '...rootNode("scripts/test-external-response.ts"), get timeoutMs() { return 600000; },',
)), /revision_fixture_budget_invalid/u);
assert.throws(() => registration(canonicalSuite,readRepositoryFile("scripts/run-local-canonical-verification.mjs")
  .replace("4_200_000","100_000")), /revision_fixture_budget_invalid/u);
assert(actualIntegration.parentMs > actualIntegration.childMs + 13000);
const quotedPath = 'scripts/복구 "probe".ts';
const blob = {mode:"100644",type:"blob",oid:"1".repeat(40)};
const unusualEntry = new Map([[quotedPath,blob]]);
assert.throws(() => verifyIntegrationBudgetAdoptedEntries(new Map(),unusualEntry,new Map(),new Set()), /revision_fixture_budget_invalid/u);
verifyIntegrationBudgetAdoptedEntries(new Map(),unusualEntry,unusualEntry,new Set());
const renamedEntry = new Map([["scripts/replacement-probe.ts",blob]]);
assert.throws(() => verifyIntegrationBudgetAdoptedEntries(unusualEntry,renamedEntry,
  new Map([...unusualEntry,...renamedEntry]),new Set()), /revision_fixture_budget_invalid/u);
assert.throws(() => verifyIntegrationBudgetAdoptedEntries(unusualEntry,
  new Map([[quotedPath,{...blob,mode:"100755"}]]),unusualEntry,new Set()), /revision_fixture_budget_invalid/u);
const ancestorEntry = new Map([[quotedPath,{...blob,oid:"2".repeat(40)}]]);
const adoptedEntry = new Map([[quotedPath,{...blob,oid:"3".repeat(40)}]]);
const integratedEntry = new Map([[quotedPath,{...blob,oid:"4".repeat(40)}]]);
const observedMerge = args => {
  if (args[0] === "merge-file") {
    assert.deepEqual(args,["merge-file","--stdout","--object-id",blob.oid,ancestorEntry.get(quotedPath).oid,adoptedEntry.get(quotedPath).oid]);
    return Buffer.from("accepted changes and adopted changes\n");
  }
  assert.equal(args[0],"cat-file");
  return Buffer.from(args[2] === integratedEntry.get(quotedPath).oid ? "accepted changes and adopted changes\n" : "extra changes\n");
};
const mergeInputs = {ancestor:ancestorEntry,git:observedMerge};
verifyIntegrationBudgetAdoptedEntries(unusualEntry,integratedEntry,adoptedEntry,new Set(),mergeInputs);
for (const [candidate,main,inputs] of [
  [new Map([[quotedPath,{...blob,oid:"5".repeat(40)}]]),adoptedEntry,mergeInputs],
  [integratedEntry,ancestorEntry,mergeInputs],
  [new Map([[quotedPath,{...integratedEntry.get(quotedPath),mode:"100755"}]]),adoptedEntry,mergeInputs],
  [integratedEntry,adoptedEntry,{...mergeInputs,git:()=>{throw new Error("conflict");}}],
]) assert.throws(() => verifyIntegrationBudgetAdoptedEntries(unusualEntry,candidate,main,new Set(),inputs), /revision_fixture_budget_invalid/u);

// Binding-only fixtures. The production authentication owner separately
// verifies maintainer identity, publication, chronology and the physical tip.
const target = {
  schema:"augnes.local-canonical-source-correction.v7", branch:"codex/integration-budget-controls", pull_request:71,
  base:"a".repeat(40), head:"b".repeat(40), tree:"c".repeat(40),
  prior_family_id:"d".repeat(64), prior_number:1, prior_attempt_id:"prior-attempt",
  prior_receipt_fingerprint:"e".repeat(64),
  inputs:{inventory_sha256:"f".repeat(64),identity_sha256:"0".repeat(64)},
  commission:{root_receipt_fingerprint:"1".repeat(64),delegation:{id:42},evidence_kind:REGISTERED_INTEGRATION_BUDGET},
  accepted:{review:{id:64}},
};
const bindings = integrationBudgetAuthorityBindings(target);
const accepted = {body:["Source review decision: ACCEPT / RETAIN for prospective qualification.",bindings,MATERIAL_HISTORY_BOUNDARY].join("\n\n")};
const commission = {body:[INTEGRATION_BUDGET_GRANT,bindings,
  "Accepted review: https://github.com/hynk-studio/augnes/pull/71#pullrequestreview-64",
  MATERIAL_HISTORY_BOUNDARY,INTEGRATION_BUDGET_LIMIT].join("\n\n")};
assert(integrationBudgetAuthorityScope(target,accepted,commission));
for (const body of [
  commission.body.replace("Exactly one","Exactly two"),
  commission.body.replace("No ordinal two","Allow ordinal two"),
  commission.body.replace(target.inputs.inventory_sha256,"2".repeat(64)),
  commission.body.replace(target.prior_family_id,"3".repeat(64)),
  commission.body.replace("#pullrequestreview-64","#pullrequestreview-65"),
  commission.body+"\n\nExample only.",
]) assert(!integrationBudgetAuthorityScope(target,accepted,{body}));
assert(!integrationBudgetAuthorityScope(target,{body:"> "+accepted.body},commission));
const runtimeOperabilityOwnership = readRepositoryFile(
  "scripts/runtime-operability-ownership.mjs",
);
const canonicalRunner = readRepositoryFile(
  "scripts/canonical-child-runner.mjs",
);
const canonicalEnvironment = readRepositoryFile(
  "scripts/canonical-test-environment.mjs",
);
const canonicalRunnerContract = readRepositoryFile(
  "scripts/test-canonical-child-runner.mjs",
);
const browserE2e = [
  "scripts/browser-validate-project-experience-v1.mjs",
  "scripts/browser-validate-operator-review-control-v1.mjs",
  "scripts/browser-validate-operator-native-host-execution-v1.mjs",
  "scripts/browser-validate-operator-work-expectation-v1.mjs",
  "scripts/browser-validate-operator-multi-candidate-v1.mjs",
  "scripts/browser-validate-continuity-v1.mjs",
  "scripts/browser-validate-cross-boundary-golden-v1.mjs",
  "scripts/operator-execution-browser-lifecycle-v1.mjs",
].map(readRepositoryFile).join("\n");
const operatorSmoke = readRepositoryFile(
  "scripts/smoke-vnext-operator-pilot-v0-1.ts",
);
const fakeCodexAppServer = readRepositoryFile(
  "scripts/fixtures/fake-codex-app-server.mjs",
);
const operatorPureContracts = readRepositoryFile(
  "scripts/test-vnext-operator-pure-contracts-v0-1.ts",
);
const fixtureBuilder = readRepositoryFile(
  "scripts/vnext-operator-browser-fixture-builder-v0-1.ts",
);
const fixtureBuilderContract = readRepositoryFile(
  "scripts/test-vnext-operator-browser-fixture-v0-1.ts",
);
const zeroNetworkGuard = readRepositoryFile(
  "scripts/test-harness-zero-network-guard.mjs",
);
const processLifecycle = readRepositoryFile(
  "scripts/test-harness-process-lifecycle.mjs",
);
const plannerSource = readRepositoryFile(
  "scripts/canonical-change-planner.mjs",
);
const changeOwnerManifestSource = readRepositoryFile(
  "scripts/local-canonical-change-owners.v1.json",
);
const changeOwnerManifest = JSON.parse(changeOwnerManifestSource);
const researchOwner = changeOwnerManifest.targeted_owners.find(owner => owner.id === RESEARCH_OWNER_ID);
assert.deepEqual(researchOwner.phase_ids, ["typecheck", "unit", "authority"]);
assert.deepEqual(researchOwner.path_rules.literal_exact_paths, [RESEARCH_REGISTRATION_PATH, ...RESEARCH_SOURCE_PATHS]);
assert.equal(researchOwner.deletion_policy, "full");
assert(canonicalSuite.includes("suites.unit.push(...researchSteps)"));
assert(canonicalSuite.includes("loadResearchTestSteps(repoRoot, existingIds)"));
// Validate the actual inventory; research files without their test cannot pass
// by dropping the data entry or editing only a registration source assertion.
loadResearchTestSteps(repositoryRoot);
const plannerContract = readRepositoryFile(
  "scripts/test-canonical-change-planner.mjs",
);
const documentationValidator = readRepositoryFile(
  "scripts/validate-canonical-docs-change.mjs",
);
const packageTest = readRepositoryFile(
  "scripts/test-distributable-package.mjs",
);
const localExecutor = readRepositoryFile(
  "scripts/run-local-canonical-verification.mjs",
);
const localEnvironment = readRepositoryFile(
  "scripts/local-canonical-environment.mjs",
);
const repositoryIdentity = readRepositoryFile(
  "scripts/canonical-repository-identity.mjs",
);
const localReceipt = readRepositoryFile(
  "scripts/local-canonical-receipt.mjs",
);
const localExecutorContract = readRepositoryFile(
  "scripts/test-local-canonical-executor.mjs",
);
const localReceiptContract = readRepositoryFile(
  "scripts/test-local-canonical-receipt.mjs",
);
const githubMainBranchTransport = readRepositoryFile(
  "scripts/github-main-branch-transport.mjs",
);
const githubMainBranchTransportContract = readRepositoryFile(
  "scripts/test-github-main-branch-transport.mjs",
);
const dependencyLockCompatibility = readRepositoryFile(
  "scripts/dependency-lock-compatibility.mjs",
);
const dependencyLockCompatibilityContract = readRepositoryFile(
  "scripts/test-dependency-lock-compatibility.mjs",
);
const gitignore = readRepositoryFile(".gitignore");
const tsconfig = JSON.parse(readRepositoryFile("tsconfig.json"));
const nodeVersionMarker = readRepositoryFile(".node-version").trim();
const packageJson = JSON.parse(readRepositoryFile("package.json"));

assert.deepEqual(
  listFiles(".agents/skills").filter((file) => file.endsWith("/SKILL.md")),
  [".agents/skills/augnes-codex/SKILL.md"],
  "repository-local skill surface must contain only the current user-facing Augnes router",
);
assert.equal(
  readRepositoryFile(".agents/skills/augnes-codex/SKILL.md"),
  readRepositoryFile("plugins/augnes-codex/skills/augnes-codex/SKILL.md"),
  "repo-local and packaged Augnes Codex skills must remain identical",
);

const activeWorkflowFiles = listFiles(".github/workflows").filter((file) =>
  /\.ya?ml$/iu.test(file),
);
assert.deepEqual(
  activeWorkflowFiles,
  [],
  "GitHub Actions workflow files must remain absent",
);
for (const removedPath of [
  ".github/actions/setup-canonical/action.yml",
  ".github/CANONICAL_CI_BREAK_GLASS.md",
  "scripts/test-canonical-ci-contract.mjs",
  "scripts/canonical-yaml-parser.mjs",
]) {
  assert.equal(
    existsSync(path.join(repositoryRoot, removedPath)),
    false,
    `hosted-workflow residue must remain absent: ${removedPath}`,
  );
}

const activePolicySources = {
  "AGENTS.md": agents,
  "README.md": readme,
  ".github/LOCAL_CANONICAL_VERIFICATION.md": localPolicy,
  ".github/pull_request_template.md": pullRequestTemplate,
};
assertVerificationDocumentation(activePolicySources);
const harmlessProse = Object.fromEntries(Object.entries(activePolicySources).map(([file, source]) =>
  [file, source.replace(/^#{1,6} .+$/gmu, "## Reworded heading").replace("Local evidence is review material", "Local results support review")]));
assert.doesNotThrow(() => assertVerificationDocumentation(harmlessProse));
assert.throws(() => assertVerificationDocumentation({ "README.md": readme.replaceAll("npm run verify:local:changed", "npm run verify:local:guessed") }), /missing documented executable command/u);
assert.throws(() => assertVerificationDocumentation({ "AGENTS.md": agents.replaceAll(".github/LOCAL_CANONICAL_VERIFICATION.md", "docs/retired-verification.md") }), /delegate verification/u);
assert.throws(() => assertVerificationDocumentation({ "AGENTS.md": agents.replace("small, durable repository constitution for Augnes", "generic instructions") }), /instruction marker/u);
const directPolicyUrl = "https://github.com/hynk-studio/augnes/blob/main/.github/LOCAL_CANONICAL_VERIFICATION.md";
// Keep links to sections of the policy when making the direct link relative.
const templateWithRelativePolicy = pullRequestTemplate.replace(/https:\/\/[^\s)>]+/gu, destination =>
  destination === directPolicyUrl ? "LOCAL_CANONICAL_VERIFICATION.md" : destination);
assert.throws(
  () => assertVerificationDocumentation({ ".github/pull_request_template.md": templateWithRelativePolicy }),
  /absolute URL usable in copied PR text/u,
);
assert.deepEqual(buildPhasePlan({ mode: "changed", selectedPlan: "operating-policy-only", baseSha: "1".repeat(40), headSha: "2".repeat(40) }).map((phase) => phase.id), [...OPERATING_POLICY_PHASE_IDS]);
assert.ok(buildPhasePlan({ mode: "changed", selectedPlan: "operating-policy-only", baseSha: "1".repeat(40), headSha: "2".repeat(40) }).every((phase) => !["npm", "npm.cmd"].includes(phase.command)));
const canonicalCommands = Object.freeze({
  typegen: "next typegen",
  typecheck: "npm run typegen && tsc --noEmit",
  unit: "node scripts/run-canonical-test-suite.mjs unit",
  integration: "node scripts/run-canonical-test-suite.mjs integration",
  integrationOperator:
    "node scripts/run-canonical-test-suite.mjs integration-operator",
  integrationSupporting:
    "node scripts/run-canonical-test-suite.mjs integration-supporting",
  authority: "node scripts/run-canonical-test-suite.mjs authority",
  operability: "node scripts/run-canonical-test-suite.mjs operability",
  operabilityFast:
    "node scripts/run-canonical-test-suite.mjs operability-fast",
  operabilityRecoveryValidator:
    "node scripts/run-canonical-test-suite.mjs operability-recovery-validator",
  operabilityRecoveryStorage:
    "node scripts/run-canonical-test-suite.mjs operability-recovery-storage",
  operabilitySupervisor:
    "node scripts/run-canonical-test-suite.mjs operability-supervisor",
  operabilityRuntimeReconciliation:
    "node scripts/run-canonical-test-suite.mjs operability-runtime-reconciliation",
  operabilityPackage:
    "node scripts/run-canonical-test-suite.mjs operability-package",
  e2e: "node scripts/run-canonical-test-suite.mjs e2e",
  e2eProjectExperience:
    "node scripts/run-canonical-test-suite.mjs e2e-project-experience",
  e2eOperatorExecution:
    "node scripts/run-canonical-test-suite.mjs e2e-operator-execution",
  e2eContinuity:
    "node scripts/run-canonical-test-suite.mjs e2e-continuity",
  e2eGolden: "node scripts/run-canonical-test-suite.mjs e2e-golden",
  contract:
    "node scripts/test-local-canonical-verification-contract.mjs",
  localExecutorContract:
    "node scripts/test-local-canonical-executor.mjs",
  localReceiptContract:
    "node scripts/test-local-canonical-receipt.mjs",
  dependencyLockCompatibilityContract:
    "node scripts/test-dependency-lock-compatibility.mjs",
  localQuick: "node scripts/run-local-canonical-verification.mjs quick",
  localChanged: "node scripts/run-local-canonical-verification.mjs changed",
  localFull: "node scripts/run-local-canonical-verification.mjs full",
  localReceiptValidation:
    "node scripts/run-local-canonical-verification.mjs validate",
});
assert.equal(packageJson.scripts.typegen, canonicalCommands.typegen);
assert.equal(packageJson.scripts.typecheck, canonicalCommands.typecheck);
assert.equal(packageJson.scripts.test, canonicalCommands.unit);
assert.equal(
  packageJson.scripts["test:integration"],
  canonicalCommands.integration,
);
assert.equal(
  packageJson.scripts["test:integration:operator"],
  canonicalCommands.integrationOperator,
);
assert.equal(
  packageJson.scripts["test:integration:supporting"],
  canonicalCommands.integrationSupporting,
);
assert.equal(
  packageJson.scripts["test:authority"],
  canonicalCommands.authority,
);
assert.equal(
  packageJson.scripts["test:operability"],
  canonicalCommands.operability,
);
assert.equal(
  packageJson.scripts["test:operability:fast"],
  canonicalCommands.operabilityFast,
);
assert.equal(
  packageJson.scripts["test:operability:recovery-validator"],
  canonicalCommands.operabilityRecoveryValidator,
);
assert.equal(
  packageJson.scripts["test:operability:recovery-storage"],
  canonicalCommands.operabilityRecoveryStorage,
);
assert.equal(
  packageJson.scripts["test:operability:supervisor"],
  canonicalCommands.operabilitySupervisor,
);
assert.equal(
  packageJson.scripts["test:operability:runtime-reconciliation"],
  canonicalCommands.operabilityRuntimeReconciliation,
);
assert.equal(
  packageJson.scripts["test:operability:package"],
  canonicalCommands.operabilityPackage,
);
assert.equal(packageJson.scripts["test:e2e"], canonicalCommands.e2e);
assert.equal(
  packageJson.scripts["test:e2e:project-experience"],
  canonicalCommands.e2eProjectExperience,
);
assert.equal(
  packageJson.scripts["test:e2e:operator-execution"],
  canonicalCommands.e2eOperatorExecution,
);
assert.equal(
  packageJson.scripts["test:e2e:continuity"],
  canonicalCommands.e2eContinuity,
);
assert.equal(packageJson.scripts["test:e2e:golden"], canonicalCommands.e2eGolden);
assert.equal(
  packageJson.scripts["test:canonical-contract"],
  canonicalCommands.contract,
);
assert.equal(
  packageJson.scripts["test:local-canonical-executor"],
  canonicalCommands.localExecutorContract,
);
assert.equal(
  packageJson.scripts["test:local-canonical-receipt"],
  canonicalCommands.localReceiptContract,
);
assert.equal(
  packageJson.scripts["test:dependency-lock-compatibility"],
  canonicalCommands.dependencyLockCompatibilityContract,
);
assert.equal(
  packageJson.scripts["verify:local:quick"],
  canonicalCommands.localQuick,
);
assert.equal(
  packageJson.scripts["verify:local:changed"],
  canonicalCommands.localChanged,
);
assert.equal(
  packageJson.scripts["verify:local:full"],
  canonicalCommands.localFull,
);
assert.equal(
  packageJson.scripts["verify:local:receipt"],
  canonicalCommands.localReceiptValidation,
);
for (const retiredCommand of [
  "test:local-canonical-pr-evidence",
  "test:local-canonical-pr-evidence-transport",
  "verify:local:evidence:prepare",
  "verify:local:evidence:publish",
  "verify:local:evidence:verify",
]) {
  assert.equal(
    packageJson.scripts[retiredCommand],
    undefined,
    `retired PR-comment publication command must remain absent: ${retiredCommand}`,
  );
}
assert.equal(nodeVersionMarker, "24.22.1");
assert.equal(packageJson.engines.node, "^22.23.4 || ^24.22.1");
assert.equal(packageJson.engines.npm, ">=10 <12");
assert.match(gitignore, /^\/next-env\.d\.ts$/mu);
assert.equal(
  spawnSync("git", ["ls-files", "--error-unmatch", "next-env.d.ts"], {
    cwd: repositoryRoot,
    stdio: "ignore",
  }).status,
  1,
);
for (const generatedTypeInclude of [
  "next-env.d.ts",
  ".next/types/**/*.ts",
  ".next/dev/types/**/*.ts",
]) {
  assert.equal(tsconfig.include.includes(generatedTypeInclude), true);
}

for (const fragment of [
  `WINDOWS_AUTHORIZED_REPOSITORY_ROOT_ENV =`,
  `"AUGNES_CANONICAL_WINDOWS_REPOSITORY_ROOT"`,
  `process.env[WINDOWS_AUTHORIZED_REPOSITORY_ROOT_ENV] ?? ""`,
  `AUTHORIZED_REPOSITORY_ID =`,
  `AUTHORIZED_ORIGIN_URL =`,
  `matchCanonicalRepositoryIdentity`,
  `CANONICAL_NODE_VERSION = "24.22.1"`,
  `CANONICAL_NODE_COMPATIBILITY = SUPPORTED_NODE_RANGE`,
  `missing_\${safeLabel(label)}_commit`,
  `ensureBoundedLocalDirectory`,
  `unsafe_local_artifact_directory`,
]) {
  requireText(
    localEnvironment,
    fragment,
    `local environment identity contract is missing: ${fragment}`,
  );
}
for (const fragment of [
  `"/Users/hynk/code/augnes"`,
  `"hynk-studio/augnes"`,
  `"https://github.com/hynk-studio/augnes.git"`,
  `unauthorized_repository_root`,
  `unauthorized_repository_origin`,
]) {
  requireText(
    repositoryIdentity,
    fragment,
    `canonical repository identity contract is missing: ${fragment}`,
  );
}
assert.doesNotMatch(
  localEnvironment,
  /IOPlatformUUID|system_profiler|ioreg|serial number|os\.hostname|os\.userInfo/iu,
  "machine fingerprint must not derive from private host identity",
);

for (const fragment of [
  `export const QUICK_PHASE_IDS`,
  `export const OPERATING_POLICY_PHASE_IDS`,
  `export const FULL_PHASE_IDS`,
  `export const RESOURCE_EXCLUSIVE_PHASE_IDS`,
  `"dependencies-root"`,
  `"dependencies-nested"`,
  `"dependencies-web-planning"`,
  `"typecheck"`,
  `"build"`,
  `"unit"`,
  `"authority"`,
  `"integration"`,
  `"operability"`,
  `"e2e-project-experience"`,
  `"e2e-operator-review-control"`,
  `"e2e-operator-native-host-execution"`,
  `"e2e-operator-work-expectation"`,
  `"e2e-operator-multi-candidate"`,
  `"e2e-continuity"`,
  `"e2e-golden"`,
  `mode === "quick"`,
  `quick_dirty_feedback_only`,
  `deciding_mode_requires_clean_worktree`,
  `identityBefore.head_sha !== headSha`,
  `intended_head_mismatch`,
  `planner_failure_requires_full_canonical`,
  `documentation-validator`,
  `operating-policy-validator`,
  `operating_policy_only_no_dependency_install`,
  `targeted-change-validator`,
  `invalid_owner_targeted_phase_inventory`,
  `owner_targeted_clean_npm_ci_root_and_nested`,
  `OWNER_TARGETED_DEPENDENCY_PHASE_IDS`,
  `planner_owner_ids`,
  `planner_targeted_phase_ids`,
  `runPhasesSequentially`,
  `for (const phase of phases)`,
  `canonical_node_mismatch`,
  `npmPhase(`,
  `["ci", "--no-audit", "--no-fund"]`,
  `generatedNextRoot`,
  `managesGeneratedNextState`,
  `removeBoundedGeneratedNextState`,
  `generated_next_path_out_of_bounds`,
  `unsafe_generated_next_path`,
  `generated_next_cleanup_incomplete`,
  `removed_before_execution`,
  `removed_after_execution`,
  `present_after_execution_cleanup`,
  `MAX_PHASE_LOG_BYTES = 2 * 1024 * 1024`,
  `RECEIPT_RETENTION = 20`,
  `LOG_RUN_RETENTION = 5`,
  `buildLocalPhaseEnvironment`,
  `CANONICAL_AMBIENT_ENVIRONMENT_ALLOWLIST`,
  `scripts/canonical-repository-identity.mjs`,
  `writeReceipt`,
  `validateReceiptAgainstCurrentRepository`,
  `await admitAndResolveVerificationPlan`,
  `integration_base: integrationBase`,
  `checkout_ownership: checkoutOwnership`,
  `verification_context: verificationContext`,
  `capacity_ownership: capacityOwnership`,
  `historical_inputs: {`,
  `prepareHistoricalInputs({`,
  `finishHistoricalInputs(historicalInputs`,
  `createIsolatedInvocationResources`,
  `cleanupIsolatedInvocationResources`,
  `assertVerificationCapacity`,
  `checkout-context`,
  `assertCheckoutVerificationOwnership`,
  `releaseCheckoutVerificationOwnership`,
  `isPostExecutionIdentityValid`,
]) {
  requireText(
    localExecutor,
    fragment,
    `local executor contract is missing: ${fragment}`,
  );
}
assert.doesNotMatch(
  localExecutor,
  /next-env\.d\.ts/u,
  "the local executor must not mask generated next-env state",
);

for (const fragment of [
  `ROOT_DEPENDENCY_BEARING_FIELDS`,
  `"dependencies"`,
  `"devDependencies"`,
  `"optionalDependencies"`,
  `"peerDependencies"`,
  `"peerDependenciesMeta"`,
  `"bundledDependencies"`,
  `"bundleDependencies"`,
  `"workspaces"`,
  `Object.hasOwn(rootPackage, field)`,
]) {
  requireText(
    dependencyLockCompatibility,
    fragment,
    `dependency-lock normalizer is missing: ${fragment}`,
  );
}
for (const fragment of [
  `root_version_ignored`,
  `root_engines_addition_and_change_ignored`,
  `root_package_manager_policy_ignored`,
  `root_dependency_declarations_exact`,
  `transitive_package_entries_exact`,
  `resolved_and_integrity_material_exact`,
  `deleted_package_entries_refused`,
  `nested_lock_compatibility_protected`,
]) {
  requireText(
    dependencyLockCompatibilityContract,
    fragment,
    `dependency-lock regression is missing: ${fragment}`,
  );
}
assert.doesNotMatch(
  localExecutor,
  /Promise\.all\(\s*(?:FULL_PHASE_IDS|phaseDefinitions|phases)/u,
  "outer local Canonical phases must never execute concurrently",
);
assert.doesNotMatch(
  localExecutor,
  /\b(?:retry|sleep)\s*\(/iu,
  "the local executor must not add retries or arbitrary sleeps",
);

for (const fragment of [
  `LOCAL_CANONICAL_RECEIPT_SCHEMA`,
  `canonicalSerialize`,
  `fingerprintCanonicalValue`,
  `finalizeReceipt`,
  `verifyReceiptIntegrity`,
  `assertPublicSafeReceipt`,
  `receipt_stale_head`,
  `receipt_stale_integration_base`,
  `receipt_current_integration_base_unavailable`,
  `receipt_integration_base_provenance_invalid`,
  `receipt_checkout_ownership_invalid`,
  `receipt_verification_context_invalid`,
  `receipt_stale_verification_context`,
  `receipt_invocation_identity_invalid`,
  `receipt_capacity_ownership_invalid`,
  `receipt_isolated_resource_provenance_invalid`,
  `receipt_historical_input_provenance_invalid`,
  `receipt_companion_scope_invalid`,
  `receipt_stale_branch_state`,
  `receipt_current_worktree_dirty`,
  `receipt_stale_lockfiles`,
  `receipt_stale_executor`,
  `receipt_stale_plan`,
  `receipt_stale_owners`,
  `receipt_stale_targeted_phases`,
  `receipt_stale_environment`,
  `receipt_missing_phases`,
  `receipt_phase_inventory_mismatch`,
  `receipt_targeted_phase_inventory_mismatch`,
  `receipt_targeted_dependency_provenance_invalid`,
  `receipt_generated_next_provenance_invalid`,
  `phase_not_passing:`,
  `receipt_cleanup_incomplete`,
  `receipt_canonical_node_mismatch`,
  `receipt_non_deciding`,
  `receipt_dirty_worktree`,
  `operating-policy-only`,
  `owner-targeted`,
]) {
  requireText(
    localReceipt,
    fragment,
    `local receipt contract is missing: ${fragment}`,
  );
}

for (const fragment of [
  `authorized_root_only`,
  `authorized_origin_only`,
  `exact_sha_and_missing_commit_fail_closed`,
  `current_main_base_equality_and_ancestry_admitted_before_planning`,
  `unavailable_current_main_has_no_tracking_ref_fallback`,
  `checkout_interprocess_exclusion_independent_of_companion`,
  `checkout_owner_stale_unsafe_and_foreign_cleanup_refused`,
  `quick_shared_typegen_coordinated`,
  `quick_dirty_non_deciding`,
  `deciding_dirty_refused`,
  `documentation_selection_dependency_light`,
  `operating_policy_selection_static_and_maintenance_free`,
  `owner_targeted_selection_uses_fixed_owner_complete_phases`,
  `owner_targeted_dependencies_cleanly_prepared_before_consumers`,
  `owner_targeted_preexisting_and_generated_next_removed`,
  `generated_next_path_and_symlink_safety_fail_closed`,
  `generated_next_cleanup_precedes_companion_restoration`,
  `owner_targeted_arbitrary_phase_selection_refused`,
  `owner_targeted_browser_phase_exact_head_bound`,
  `full_phase_inventory_complete`,
  `browser_lanes_sequential`,
  `maximum_outer_phase_concurrency`,
  `canonical_node_mismatch_explicit`,
  `post_execution_tracked_mutation_refused`,
  `next_env_generated_and_ignored`,
  `typecheck_runs_next_typegen`,
  `hosted_ci_absent`,
]) {
  requireText(
    localExecutorContract,
    fragment,
    `local executor regression is missing: ${fragment}`,
  );
}
for (const fragment of [
  `deterministic_canonical_serialization`,
  `content_integrity_verified`,
  `integration_base_provenance_bound_and_reobserved`,
  `historical_receipts_not_upgraded`,
  `checkout_ownership_and_phase_lifetime_validated`,
  `required_fields_verified`,
  `private_material_excluded`,
  `stale_head_lock_executor_and_plan_refused`,
  `incomplete_failed_timed_out_and_cleanup_incomplete_refused`,
  `quick_dirty_explicitly_non_deciding`,
  `operating_policy_plan_deciding_and_validated`,
  `owner_targeted_plan_deciding_and_validated`,
  `owner_targeted_inventory_and_owner_drift_refused`,
  `owner_targeted_stale_tampered_and_unattested_dependencies_refused`,
  `owner_targeted_stale_and_residual_generated_next_refused`,
  `owner_targeted_generated_next_cleanup_failure_refused`,
  `restored_service_generated_next_separate_from_execution_provenance`,
  `canonical_node_mismatch_refused`,
  `{ private_path: "/Users/private/project/file" }`,
  `{ username: "private-user" }`,
  `{ hostname: "private-host" }`,
  `{ environment_dump: { PRIVATE_VALUE: "hidden" } }`,
  `{ credentials: "hidden" }`,
  `{ token: "hidden" }`,
  `{ raw_output: "command output" }`,
  `{ prompt: "hidden prompt" }`,
  `{ model_output: "hidden model text" }`,
  `{ database_content: "private row" }`,
]) {
  requireText(
    localReceiptContract,
    fragment,
    `local receipt regression is missing: ${fragment}`,
  );
}
for (const authorityChild of [
  "scripts/test-canonical-change-planner.mjs",
  "scripts/test-dependency-lock-compatibility.mjs",
  "scripts/test-local-canonical-executor.mjs",
  "scripts/test-local-canonical-improvement.mjs",
  "scripts/test-local-canonical-maintenance.mjs",
  "scripts/test-local-canonical-receipt.mjs",
  "scripts/test-local-canonical-isolation.mjs",
  "scripts/test-github-main-branch-transport.mjs",
]) {
  assert.equal(
    countOccurrences(canonicalSuite, authorityChild),
    1,
    `authority suite must own ${authorityChild} exactly once`,
  );
}

const improvementChildStart = canonicalSuite.indexOf('id: "local-canonical-improvement"');
assert.notEqual(improvementChildStart,-1);
const improvementChild=canonicalSuite.slice(improvementChildStart,canonicalSuite.indexOf("    },",improvementChildStart));
for(const fragment of ['timeoutMs: 90_000','requireNaturalExit: true','"scripts/test-local-canonical-improvement.mjs"'])
  requireText(improvementChild,fragment,"PASS/PASS contract controls have a separate finite authority owner");

const maintenanceChildStart=canonicalSuite.indexOf('id: "local-canonical-maintenance"');
assert.notEqual(maintenanceChildStart,-1);
const maintenanceChild=canonicalSuite.slice(maintenanceChildStart,canonicalSuite.indexOf("    },",maintenanceChildStart));
for(const fragment of ['timeoutMs: 120_000','requireNaturalExit: true','"scripts/test-local-canonical-maintenance.mjs"'])
  requireText(maintenanceChild,fragment,"maintenance controls have their own finite authority owner, outside the product child");

const maintenanceBudgetChildStart=canonicalSuite.indexOf('id: "local-canonical-maintenance-budget"');
assert.notEqual(maintenanceBudgetChildStart,-1);
const maintenanceBudgetChild=canonicalSuite.slice(maintenanceBudgetChildStart,canonicalSuite.indexOf("    },",maintenanceBudgetChildStart));
for(const fragment of ['timeoutMs: 150_000','sharedFixture: true','requireNaturalExit: true','"--run-maintenance-budget-fixtures"'])
  requireText(maintenanceBudgetChild,fragment,"aggregate allowance controls reuse checked ancestry under a separate finite owner");

const isolatedChildStart = canonicalSuite.indexOf('id: "local-canonical-isolation"');
assert.notEqual(isolatedChildStart, -1);
const isolatedChild = canonicalSuite.slice(isolatedChildStart, canonicalSuite.indexOf("    },", isolatedChildStart));
for (const fragment of ['timeoutMs: 30_000', 'requireNaturalExit: true', '"scripts/test-local-canonical-isolation.mjs"'])
  requireText(isolatedChild, fragment, "isolated verification has a bounded authority child and complete cleanup");

const revisionSteps = canonicalSuite.slice(canonicalSuite.indexOf("const reviewedRevisionSteps ="), canonicalSuite.indexOf("const suites ="));
for (const fragment of ['["revision", "settlement", "browser", "git", "git-input", "git-input-direct", "git-input-whole-file", "git-input-lifecycle", "git-input-successor", "git-successor", "commission", "successor", "final-input", "final-successor", "post-pass", "post-pass-controls", "post-pass-successor", "acquisition", "material-source", "material-controls", "material-successor", "material-final", "material-stock", "material-integration-preparation", "material-integration-reservation", "material-reservation", "serial-aggregate", "serial-material", "ordinary-watchdog-integration"].map(group', '"--reviewed-revision-controls", group',
  'requireNaturalExit: true'])
  requireText(revisionSteps, fragment, "each reviewed fixture group has its own bounded natural-exit registration");
// Inspect current registrations without expanding the historical admission
// reader's finite protocol. The current permissive policy must remain refused
// by that old admission entry point.
const revisionSource = ([, target]) => Buffer.from(readRepositoryFile(target.slice(target.indexOf(":") + 1)));
const revisionBudgets = inspectReviewedFixtureRegistration(revisionSource, "fixture", "serial-aggregate");
assert.throws(() => registeredFixtureBudget(revisionSource, "fixture", "serial-aggregate"), /revision_fixture_budget_invalid/u);
for (const [selectedPlan, targetedPhaseIds] of [["full-canonical", []], ["owner-targeted", ["targeted-change-validator", "dependencies-root", "dependencies-nested", "dependencies-web-planning", "authority"]]]) {
  const authority = buildPhasePlan({mode: "changed", selectedPlan, targetedPhaseIds}).find(phase => phase.id === "authority");
  assert.equal(authority.timeoutMs, 21_600_000, "both authority execution routes use the fixed six-hour resource ceiling");
}
for (const [group, limits] of Object.entries(revisionBudgets.limits)) {
  assert.deepEqual(limits, {inner: 3_600_000, outer: 3_900_000},
    `reviewed fixture hang bounds: ${group}`);
  assert(limits.outer - limits.inner >= DEFAULT_CANONICAL_TERM_GRACE_MS +
    DEFAULT_CANONICAL_KILL_GRACE_MS + 2_000,
  `reviewed fixture outer watchdog preserves termination and parent settlement: ${group}`);
}
const materialBudget = revisionBudgets.limits["serial-material"];
assert.deepEqual(materialBudget, {
  inner: revisionBudgets.constants.reviewSerialMaterialFixtureMs,
  outer: revisionBudgets.constants.reviewSerialMaterialControlMs,
}, "material callers use the shared fixture allowances");
assert.equal(countOccurrences(canonicalSuite, "...reviewedRevisionSteps,"), 1);
assert.equal(countOccurrences(canonicalSuite, '"--reviewed-revision-controls"'), 1);
assert.doesNotMatch(canonicalSuite, /--operating-profile-succession-controls/u);
for (const route of ["operating-profile-succession", "successor-budget-succession"]) {
  for (const prefix of ["scripts/", "scripts/fixtures/"])
    assert.equal(existsSync(path.join(repositoryRoot, `${prefix}local-canonical-${route}.mjs`)), false,
      "completed controllers and dedicated fixtures stay retired; Git is the source archive");
  assert(!localExecutor.includes(`"scripts/local-canonical-${route}.mjs"`), "executor inventory has no deleted owner");
}
for (const name of ["authority-scope", "reviewed-workload", "post-terminal"])
  assert.equal(existsSync(path.join(repositoryRoot, `scripts/fixtures/local-canonical-${name}.mjs`)), false,
    "completed workload controllers and the unregistered scope probe remain in Git history");

for (const retiredPath of [
  ".github/LOCAL_CANONICAL_PR_EVIDENCE.md",
  "scripts/local-canonical-pr-evidence.mjs",
  "scripts/local-canonical-pr-evidence-envelope.mjs",
  "scripts/local-canonical-github-transport.mjs",
  "scripts/test-local-canonical-pr-evidence.mjs",
  "scripts/test-local-canonical-pr-evidence-transport.mjs",
]) {
  assert.equal(
    existsSync(path.join(repositoryRoot, retiredPath)),
    false,
    `retired PR-comment publication path must remain absent: ${retiredPath}`,
  );
}
for (const source of [localExecutor, canonicalSuite]) {
  assert.doesNotMatch(
    source,
    /verify:local:evidence|local-canonical-pr-evidence|local-pr-evidence/iu,
    "active Local Canonical owners must not restore PR-comment publication",
  );
}
for (const fragment of [
  `AUTHORIZED_GITHUB_REPOSITORY`,
  `"hynk-studio/augnes"`,
  `spawnSync("gh", args`,
  `shell: false`,
  `GITHUB_TRANSPORT_TIMEOUT_MS = 30_000`,
  `GITHUB_TRANSPORT_MAX_BYTES = 2 * 1024 * 1024`,
  `fetchBranchHead`,
  `fetch_branch_head`,
  `"--method"`,
  `"GET"`,
  `github_transport_failed`,
]) {
  requireText(
    githubMainBranchTransport,
    fragment,
    `read-only GitHub main-branch transport is missing: ${fragment}`,
  );
}
for (const forbiddenTransportFragment of [
  "--input",
  `"POST"`,
  `"PATCH"`,
  `"DELETE"`,
]) {
  assert.equal(
    githubMainBranchTransport.includes(forbiddenTransportFragment),
    false,
    `read-only GitHub transport must not contain ${forbiddenTransportFragment}`,
  );
}
const mainOnlyTransport = githubMainBranchTransport.slice(githubMainBranchTransport.indexOf("export function createGitHubMainBranchTransport"), githubMainBranchTransport.indexOf("export function createGitHubObserverAuthorizationTransport"));
assert.doesNotMatch(mainOnlyTransport, /pulls|issues|comments/iu);
for (const route of ["pulls/${pullRequest}/reviews/", "issues/comments/", "collaborators/"]) requireText(githubMainBranchTransport, route, "bounded authority GET route missing");
assert.doesNotMatch(
  githubMainBranchTransport,
  /GITHUB_TOKEN|GH_TOKEN|auth status|credential/iu,
  "read-only GitHub transport must not inspect or log authentication material",
);
for (const fragment of [
  `fixed_repository_and_main_branch`,
  `argument_safe_gh_spawn`,
  `authentication_unavailable_normalized`,
  `transport_errors_fail_closed`,
  `read_only_api_surface`,
  `pull_request_comment_write_surface_absent`,
]) {
  requireText(
    githubMainBranchTransportContract,
    fragment,
    `read-only GitHub transport regression is missing: ${fragment}`,
  );
}
assert.match(gitignore, /^\.augnes-local-verification\/$/mu);
for (const forbiddenConfig of [
  ".gitlab-ci.yml",
  ".gitlab-ci.yaml",
  ".github/actions-runner",
]) {
  assert.equal(
    existsSync(path.join(repositoryRoot, forbiddenConfig)),
    false,
    `alternate or self-hosted CI config must remain absent: ${forbiddenConfig}`,
  );
}

for (const fragment of [
  `["pull_request", "push"].includes(eventName)`,
  `plan: "full-canonical"`,
  `--name-status`,
  `--find-renames=50%`,
  `unsupported canonical diff status`,
  `mode_change:`,
  `classifyDocumentationChange`,
  `documentation_responsibilities`,
  `operating-policy-only`,
  `OWNER_TARGETED_PLAN`,
  `all_changes_have_owner_complete_targeted_coverage`,
  `local-canonical-change-owners.v1.json`,
  `multi_browser_owner_product_composition`,
  `unknown_or_unmatched_owner`,
]) {
  requireText(
    plannerSource,
    fragment,
    `planner fail-closed contract is missing: ${fragment}`,
  );
}
assert.doesNotMatch(
  plannerSource,
  /GITHUB_OUTPUT|write-github-output|appendFileSync/u,
  "the local planner must not contain workflow-output behavior",
);
assert.equal(
  changeOwnerManifest.schema,
  "augnes.local-canonical-change-owners.v1",
);
assert.equal(
  changeOwnerManifest.targeted_phase_order[0],
  "targeted-change-validator",
);
assert.deepEqual(
  changeOwnerManifest.targeted_phase_order.slice(1, 4),
  ["dependencies-root", "dependencies-nested", "dependencies-web-planning"],
);
assert.deepEqual(
  changeOwnerManifest.targeted_owners.map((owner) => owner.id),
  [
    "project-experience-verification",
    "codex-user-reuse-hook",
    "augnes-operator-plugin-setup",
    "codex-qualified-runtime-registry",
    "codex-ordinary-runtime-candidate",
    "temporal-interpretation-preview",
    "codex-managed-runtime-store",
    "local-canonical-owner-contract-fixture",
    "hypothesis-cache-study",
  ],
);
assert.deepEqual(
  changeOwnerManifest.targeted_owners.find(
    (owner) => owner.id === "project-experience-verification",
  ).phase_ids,
  ["typecheck", "unit", "authority", "e2e-project-experience"],
  "the Browser harness must retain its authority-suite static contract consumer",
);
for (const id of CODEX_REUSE_OWNER_IDS) {
  const owner = changeOwnerManifest.targeted_owners.find((owner) => owner.id === id);
  assert.deepEqual(owner.phase_ids, CODEX_REUSE_PHASE_IDS);
  assert.equal(owner.deletion_policy, "full");
  assert(Array.isArray(owner.path_rules.literal_exact_paths));
}
for (const [id, script] of [
  ["codex-companion-discovery", "scripts/test-codex-companion-discovery.mjs"],
  ["augnes-operator-plugin-setup", "scripts/test-augnes-operator-plugin-setup.mjs"],
  ["codex-user-hook-migration", "scripts/test-codex-augnes-user-hook-migration.mjs"],
]) {
  const registrations = [...canonicalSuite.matchAll(new RegExp(
    `id: "${id}",\\s+label: "[^"\\n]+",\\s+\\.\\.\\.rootNode\\("([^"\\n]+)"\\),\\s+timeoutMs: ([0-9_]+)`, "g",
  ))];
  assert.equal(registrations.length, 1, `${id}: exactly one Full unit registration`);
  assert.equal(registrations[0][1], script, `${id}: exact existing child`);
  assert.equal(registrations[0][2], "30_000", `${id}: unchanged child bound`);
}
// The stock-verifier protocol is a separate finite unit owner. It must not
// add recursive work to the existing HTTP or product Browser child.
assert.equal([...canonicalSuite.matchAll(/id:"local-canonical-stock-verifier"/gu)].length,1);
assert(canonicalSuite.includes('...rootNode("scripts/test-local-canonical-stock-verifier.mjs"),\n      timeoutMs:30000,requireNaturalExit:true'));
assert(canonicalSuite.includes("suites.unit.filter((step) => step.id === id)"));
assert(canonicalSuite.includes("checks.length !== 1"));
assert.deepEqual(
  changeOwnerManifest.targeted_owners
    .filter((owner) => owner.deletion_policy === "targeted")
    .map((owner) => owner.id),
  ["local-canonical-owner-contract-fixture"],
  "targeted deletion must remain an explicit consumer-bounded exception",
);
for (const requiredHighRiskOwner of [
  "local-canonical-integrity",
  "package-build-distribution",
  "schema-migration-current-data",
  "security-authority-process-isolation",
  "shared-native-host-runtime",
  "core-protocol-semantics",
  "compatibility-boundary",
]) {
  assert.equal(
    changeOwnerManifest.high_risk_owners.some(
      (owner) => owner.id === requiredHighRiskOwner,
    ),
    true,
    `missing fail-closed responsibility owner: ${requiredHighRiskOwner}`,
  );
}
for (const regression of [
  "README-only",
  "docs-only",
  "research-only",
  "submission-image-plus-markdown",
  "AGENTS.md",
  "AGENTS-plus-documentation",
  "nested-AGENTS",
  "AGENTS-deletion",
  "AGENTS-rename",
  "AGENTS-mode-change",
  "workflow",
  "composite-action",
  "unknown-source-file",
  "leaf-internal-known-owner",
  "test-only-leaf-known-owner",
  "fixture-only-leaf-known-owner",
  "consumer-proven-leaf-deletion",
  "single-browser-owner",
  "targeted-owner-plus-documentation",
  "targeted-owner-deletion-unproven",
  "multi-owner-product-composition",
  "native-host-security-credential",
  "migration",
  "package-manifest",
  "nested-lockfile",
  "docs-to-source-rename",
  "documentation-deletion",
  "unknown-path",
  "planner-receipt-executor-self-change",
  "malformed-or-missing-base-head",
]) {
  requireText(
    plannerContract,
    regression,
    `planner regression is missing: ${regression}`,
  );
}
for (const fragment of [
  `["diff", "--check"`,
  `extractMarkdownDestinations`,
  `unresolved relative Markdown link`,
  `unresolved local Markdown anchor`,
  `private absolute filesystem path`,
  `validateCanonicalOperatingPolicyChange`,
  `validateCanonicalOwnerTargetedChange`,
  `owner-targeted validator requires explicit owners and deciding phases`,
  `incoming_references_checked`,
  `preexisting_broken_references`,
  `assertVerificationDocumentation`,
]) {
  requireText(
    documentationValidator,
    fragment,
    `documentation fast-path validation is missing: ${fragment}`,
  );
}
// Selection and dependency bounds are exercised through the real plan inventory
// and disposable exact-tree fixtures, not incidental sentences or headings.

assert.doesNotMatch(
  canonicalSuite,
  /\bspawnSync\s*\(/u,
  "the canonical suite must not restore an unbounded spawnSync child wait",
);
for (const fragment of [
  `runCanonicalChild,`,
  `runCanonicalChildGroups,`,
  `assertCanonicalConcurrentChildLabelsV01,`,
  `integrationInventory.map((step) => step.label)`,
  `maxConcurrency: integrationFocus ? 1 : 2`,
  `{ id: "operator-process", children:`,
  `{ id: "supporting-serial", children:`,
  `new Set(preparedSteps.map((step) => step.resourceRoot)).size`,
  `joinAncestorLease: true`,
  `const temporaryOwner = createCanonicalTestResourceRoot("ag-suite-")`,
  "createCanonicalTestResourceRoot(`ag-c",
  `ownedResourceRoots.push(resourceOwner)`,
  `cleanupCanonicalTestResources([...ownedResourceRoots, temporaryOwner])`,
  `new AggregateError(failures, "canonical suite execution or cleanup failed")`,
  `scripts/test-canonical-child-runner.mjs`,
  `scripts/test-local-canonical-verification-contract.mjs`,
]) {
  requireText(
    canonicalSuite,
    fragment,
    `canonical suite guardrail is missing: ${fragment}`,
  );
}
const integrationLabelPreflightIndex = canonicalSuite.indexOf(
  `assertCanonicalConcurrentChildLabelsV01(\n    integrationInventory.map((step) => step.label),\n  );`,
);
const integrationResourcePreparationIndex = canonicalSuite.indexOf(
  `const preparedSteps = selectedSteps.map((step, index) => {`,
);
assert.notEqual(
  integrationLabelPreflightIndex,
  -1,
  "integration label preflight must remain registered",
);
assert.equal(
  integrationLabelPreflightIndex < integrationResourcePreparationIndex,
  true,
  "integration label preflight must precede per-child resource roots",
);

const integrationChildren = [
  "web-planning-d1",
  "project-verify-material",
  "project-verify-lifecycle",
  "project-verify-production-lifecycle",
  "project-verify-operator-adapter",
  "reconstruction-conformance",
  "reconstruction-selection-conformance",
  "codex-qualified-runtime-registry",
  "codex-ordinary-runtime-candidate",
  "codex-rolling-stable-candidate",
  "codex-production-runtime",
  "codex-managed-runtime-store",
  "native-host-execution-boundary",
  "codex-sandbox-projection",
  "codex-isolated-auth-projection",
  "codex-isolated-auth-rollback-lifecycle",
  "project-controls",
  "continuity-pins",
  "policy-triggered-model-run",
  "project-home",
  "project-bound-work-writers",
  "project-client-sessions",
  "project-transition-cookies",
  "project-client-runs",
  "project-work-initialization",
  "current-work-read",
  "prospective-preparation-reentry",
  "stateless-source-review",
  "durable-work-resumption",
  "cumulative-initial-history",
  "cumulative-successor-history",
  "cumulative-scoped-history",
  "cumulative-work-surfaces",
  "cumulative-read-budgets",
  "source-bound-work-handoff",
  "stateless-observation-checkpoint",
  "stateless-sol-low",
  "stateless-terminal-authorship",
  "project-direction",
  "retry-inspection-outlook",
  "companion-experience-use",
  "external-response",
  "external-response-selective",
  "selected-source-retrieval",
  "web-export-native",
  "execution-choice",
  "manual-contribution",
  "operating-profile-contribution",
  "native-method-use",
  "profile-task-continuation",
  "manual-contribution-successor",
  "late-review",
  "request-bound-review",
  "companion-result-successor",
  "companion-method-outlook",
  "pre-execution-support-material",
  "native-selected-source-budget",
  "retained-source-capacity",
  "project-work-expectation",
  "reviewed-outcome-reuse",
  "ordinary-successor-expectation",
  "ordinary-successor-expectation-final-slot",
  "project-work-scoped-host",
    "executed-reviewed-follow-up",
  "project-work-semantic-state-read",
  "unexecuted-successor-revision",
  "authored-successor-handoff",
  "settled-expired-successor",
  "settled-expired-successor-refusals",
  "persisted-scoped-continuation",
  "blank-state",
  "guide-brief-current-project",
  "codex-read-guide-brief",
  "project-onboarding",
  "project-identity",
  "mcp-adapter-runtime",
  "work-read",
  "cross-session-read",
  "durable-semantic-loop",
  "operator-pilot",
  "portable-export",
  "portable-project-continuity",
];
const integrationSourceStart = canonicalSuite.indexOf("  integration: [");
const integrationSourceEnd = canonicalSuite.indexOf("  authority: [");
assert.notEqual(
  integrationSourceStart,
  -1,
  "integration canonical inventory must remain present",
);
assert.equal(
  integrationSourceEnd > integrationSourceStart,
  true,
  "integration canonical inventory must remain bounded",
);
const integrationSource = canonicalSuite.slice(
  integrationSourceStart,
  integrationSourceEnd,
);
assert.deepEqual(
  [...integrationSource.matchAll(/\n\s+id: "([^"]+)"/gu)].map(
    (match) => match[1],
  ),
  integrationChildren,
  "integration ownership inventory must remain unchanged",
);
const integrationRegistrations = integrationChildren.map((childId) =>
  readCanonicalChildRegistration(integrationSource, childId),
);
const normalizedIntegrationLabels =
  assertCanonicalConcurrentChildLabelsV01(
    integrationRegistrations.map((registration) => registration.label),
  );
assert.equal(normalizedIntegrationLabels.length, integrationChildren.length);
assert.equal(
  new Set(normalizedIntegrationLabels).size,
  integrationChildren.length,
);
for (const [index, registration] of integrationRegistrations.entries()) {
  assert.equal(registration.label.length <= 160, true, registration.id);
  assert.equal(
    normalizedIntegrationLabels[index],
    registration.label,
    registration.id,
  );
}
for (const childId of integrationChildren) {
  assert.equal(
    countOccurrences(canonicalSuite, `id: "${childId}"`),
    1,
    `integration child must have exactly one owner: ${childId}`,
  );
}
// Separate complete owners retain their own 30s ceiling and run once each.
const legacyReconstruction = readCanonicalChildRegistration(integrationSource, "reconstruction-conformance");
requireText(legacyReconstruction.block, "timeoutMs: 600_000", "legacy RC1 retains its original deadline");
const selectionReconstruction = readCanonicalChildRegistration(integrationSource, "reconstruction-selection-conformance");
for (const fragment of ['group: "supporting-serial"', 'timeoutMs: 1_200_000', 'requireNaturalExit: true', '"--selection-profile"', '"process-owning"'])
  requireText(selectionReconstruction.block, fragment, "prospective RC1 has one bounded observation and recovery owner");
const webPlanningRegistration = readCanonicalChildRegistration(integrationSource, "web-planning-d1");
const profileContributionRegistration = readCanonicalChildRegistration(integrationSource, "operating-profile-contribution");
for (const fragment of ['group: "supporting-serial"', 'timeoutMs: 150_000', 'requireNaturalExit: true', '"database"', '"migrations"', '"filesystem"', '"process-owning"', '"listener-port-owning"', '"mutable-module-state"', '"scripts/test-operating-profile-contribution.ts"'])
  requireText(profileContributionRegistration.block, fragment, "profile contribution retains one bounded persistence and process owner");
const profileContinuationRegistration = readCanonicalChildRegistration(integrationSource, "profile-task-continuation");
const nativeMethodRegistration = readCanonicalChildRegistration(integrationSource, "native-method-use");
for (const fragment of ['group: "supporting-serial"', 'timeoutMs: 150_000', 'requireNaturalExit: true', '"database"', '"migrations"', '"filesystem"', '"process-owning"', '"listener-port-owning"', '"mutable-module-state"', '"scripts/test-native-method-use.ts"'])
  requireText(nativeMethodRegistration.block, fragment, "cross-project method use retains bounded native owners and process settlement");
for (const fragment of ['group: "supporting-serial"', 'timeoutMs: 150_000', 'requireNaturalExit: true', '"database"', '"migrations"', '"filesystem"', '"process-owning"', '"listener-port-owning"', '"mutable-module-state"', '"scripts/test-profile-task-continuation.ts"'])
  requireText(profileContinuationRegistration.block, fragment, "cross-task continuation retains bounded ordinary writers and process ownership");
for (const fragment of ['group: "supporting-serial"', 'timeoutMs: 120_000', 'requireNaturalExit: true', '"scripts/test-web-planning.mjs"', '"backup-restore"'])
  requireText(webPlanningRegistration.block, fragment, "web planning D1 retains one bounded storage and recovery owner");
for (const id of ["project-work-initialization", "project-work-expectation", "project-work-scoped-host"]) {
  const registration = readCanonicalChildRegistration(integrationSource, id);
  requireText(registration.block, `timeoutMs: 30_000`, `${id} deadline changed`);
  requireText(registration.block, `group: "supporting-serial"`, `${id} scheduling changed`);
}
requireText(readCanonicalChildRegistration(integrationSource, "project-work-scoped-host").block,
  `"--scoped-host-only"`, "scoped matrix must have one complete child");
const firstWorkFixture = readFileSync(path.join(repositoryRoot, "scripts/test-vnext-project-work-initialization.ts"), "utf8");
const expectationRegistration = readCanonicalChildRegistration(integrationSource, "project-work-expectation");
requireText(expectationRegistration.block, '"--expectation-only"', "expectation mechanics must have one complete child");
requireText(expectationRegistration.block, 'requireNaturalExit: true', "expectation mechanics require completed cleanup");
assert.equal(countOccurrences(firstWorkFixture, "await assertWorkExpectationMechanics();"), 1,
  "the default initialization path must not repeat the expectation cases");
assert.equal(countOccurrences(firstWorkFixture, "await assertScopedNativeHostConnectionV01();"), 1,
  "the default initialization path must not repeat the scoped matrix");
const successorExpectationRegistration = readCanonicalChildRegistration(integrationSource, "ordinary-successor-expectation");
const reviewedOutcomeRegistration = readCanonicalChildRegistration(integrationSource, "reviewed-outcome-reuse");
const supportMaterialRegistration = readCanonicalChildRegistration(integrationSource, "pre-execution-support-material");
const currentWorkReadRegistration = readCanonicalChildRegistration(integrationSource, "current-work-read");
for (const fragment of ['group: "supporting-serial"', 'timeoutMs: 30_000', 'requireNaturalExit: true', '"--current-work-read-only"'])
  requireText(currentWorkReadRegistration.block, fragment, "current-work read isolation has its own bounded child");
const prospectiveRegistration = readCanonicalChildRegistration(integrationSource, "prospective-preparation-reentry");
for (const fragment of ['group: "supporting-serial"', 'timeoutMs: 90_000', 'requireNaturalExit: true', '"process-owning"', '"scripts/test-prospective-reentry.ts"'])
  requireText(prospectiveRegistration.block, fragment, "prospective preparation owns its bounded host lifecycle and result recovery");
const directionRegistration = readCanonicalChildRegistration(integrationSource, "project-direction");
for (const fragment of ['group: "supporting-serial"', 'timeoutMs: 90_000', 'requireNaturalExit: true', '"process-owning"', '"scripts/test-project-direction.ts"'])
  requireText(directionRegistration.block, fragment, "direction authority owns one bounded admission/result/recovery child");
const retryInspectionRegistration = readCanonicalChildRegistration(integrationSource, "retry-inspection-outlook");
for (const fragment of ['group: "supporting-serial"', 'timeoutMs: 30_000', 'requireNaturalExit: true', '"process-owning"', '"--retry-inspection-only"'])
  requireText(retryInspectionRegistration.block, fragment, "retry-inspection outlook retains one bounded native consumer and successor owner");
const companionOutlookRegistration = readCanonicalChildRegistration(integrationSource, "companion-method-outlook");
const companionResultRegistration = readCanonicalChildRegistration(integrationSource, "companion-result-successor");
for (const fragment of ['group: "supporting-serial"', 'timeoutMs: 60_000', 'requireNaturalExit: true', '"database"', '"migrations"', '"filesystem"', '"process-owning"', '"listener-port-owning"', '"mutable-module-state"', '"scripts/test-companion-result-successor.ts"'])
  requireText(companionResultRegistration.block, fragment, "result-linked successor retains its bounded authenticated route and fresh-process consumer owner");
for (const fragment of ['group: "supporting-serial"', 'timeoutMs: 30_000', 'requireNaturalExit: true', '"process-owning"', '"mutable-module-state"', '"scripts/test-companion-method-outlook.ts"'])
  requireText(companionOutlookRegistration.block, fragment, "ordinary outlook feedback retains one bounded authenticated consumer owner");
for (const [id, script] of [
  ["project-bound-work-writers", "scripts/test-project-bound-work-writers.ts"],
  ["project-client-sessions", "scripts/test-project-client-sessions.ts"],
  ["project-transition-cookies", "scripts/test-project-transition-cookies.ts"],
  ["project-client-runs", "scripts/test-project-client-runs.ts"],
]) {
  const child = readCanonicalChildRegistration(integrationSource, id);
  for (const fragment of ['group: "supporting-serial"', 'timeoutMs: 30_000', 'requireNaturalExit: true', '"database"', '"migrations"', '"filesystem"', `"${script}"`])
    requireText(child.block, fragment, "project clients retain their bounded disposable acceptance owners");
}
const projectClientBrowser = projectExperienceSteps(repositoryRoot).find(step=>step.id === "project-client-browser");
assert.equal(projectClientBrowser.timeoutMs,60000);
assert.equal(projectClientBrowser.requireNaturalExit,true);
assert.deepEqual(projectClientBrowser.args,["--import","tsx","scripts/test-project-client-browser.ts"]);
for (const requirement of ["process-owning","listener-port-owning","browser-profile-owning","cdp-session-owning"])
  assert(projectClientBrowser.requirements.includes(requirement),"same-profile Browser owns bounded processes, profile and CDP resources");
requireText(canonicalSuite,"projectExperienceSteps(repoRoot)","the shared inventory supplies the actual suite");
requireText(canonicalSuite, '"e2e-project-experience": [{ ...projectExperienceStep }, { ...projectClientBrowserStep }, { ...webPlanningBrowserStep }, { ...webPlanningDraftSafetyStep }]', "new client Browser runs once beside both existing Browser children");
const draftSafetyBrowser = projectExperienceSteps(repositoryRoot).find(step=>step.id === "web-planning-draft-safety");
assert.equal(draftSafetyBrowser.timeoutMs,60000);
assert.equal(draftSafetyBrowser.requireNaturalExit,true);
assert.deepEqual(draftSafetyBrowser.args,["--import","tsx","scripts/browser-validate-web-planning.mjs","--draft-safety"]);
assert.deepEqual(draftSafetyBrowser.requirements,projectClientBrowser.requirements);
const experienceUseRegistration = readCanonicalChildRegistration(integrationSource, "companion-experience-use");
for (const fragment of ['group: "supporting-serial"', 'timeoutMs: 30_000', 'requireNaturalExit: true', '"database"', '"migrations"', '"filesystem"', '"process-owning"', '"listener-port-owning"', '"mutable-module-state"', '"scripts/test-companion-experience-use.ts"'])
  requireText(experienceUseRegistration.block, fragment, "ordinary experience use owns its authenticated disposable state, listener and natural-exit file consumers");
const externalResponseRegistration = readCanonicalChildRegistration(integrationSource, "external-response");
for (const fragment of ['group: "supporting-serial"', 'timeoutMs: 120_000', 'requireNaturalExit: true', '"database"', '"migrations"', '"filesystem"', '"process-owning"', '"listener-port-owning"', '"mutable-module-state"', '"scripts/test-external-response.ts"'])
  requireText(externalResponseRegistration.block, fragment, "external response owns disposable stores, loopback service, fresh file consumers and recovery settlement");
const selectiveResponseRegistration = readCanonicalChildRegistration(integrationSource, "external-response-selective");
for (const fragment of ['group: "supporting-serial"', 'timeoutMs: 90_000', 'requireNaturalExit: true', '"database"', '"migrations"', '"filesystem"', '"process-owning"', '"listener-port-owning"', '"mutable-module-state"', '...rootNode("scripts/test-external-response-selective.ts")'])
  requireText(selectiveResponseRegistration.block, fragment, "selective response owns disposable stores, loopback service, fresh correction consumers and natural-exit recovery settlement");
const selectedSourceRegistration = readCanonicalChildRegistration(integrationSource, "selected-source-retrieval");
for (const fragment of ['group: "supporting-serial"', 'timeoutMs: 90_000', 'requireNaturalExit: true', '"database"', '"migrations"', '"filesystem"', '"process-owning"', '"mutable-module-state"', '...rootNode("scripts/test-selected-source-retrieval.ts")'])
  requireText(selectedSourceRegistration.block, fragment, "selected source retrieval owns disposable stores, complete context, fresh file consumers and natural-exit recovery settlement");
const requestReviewRegistration = readCanonicalChildRegistration(integrationSource, "request-bound-review");
const webExportNativeRegistration = readCanonicalChildRegistration(integrationSource, "web-export-native");
for (const fragment of ['group: "supporting-serial"', 'timeoutMs: 120_000', 'requireNaturalExit: true', '"database"', '"migrations"', '"filesystem"', '"process-owning"', '"listener-port-owning"', '"mutable-module-state"', '"backup-restore"', '...rootNode("scripts/test-web-export-native.mjs")'])
  requireText(webExportNativeRegistration.block, fragment, "Web export admission owns D1, native stores, loopback ingress, fresh consumers and supported backup recovery");
const executionChoiceRegistration = readCanonicalChildRegistration(integrationSource, "execution-choice");
for (const fragment of ['group: "supporting-serial"', 'timeoutMs: 30_000', 'requireNaturalExit: true', '"database"', '"migrations"', '"filesystem"', '"process-owning"', '"listener-port-owning"', '"mutable-module-state"', '"scripts/test-execution-choice.ts"'])
  requireText(executionChoiceRegistration.block, fragment, "execution choice owns disposable state, exact materials, downstream artifact and fresh-process readback");
for (const fragment of ['group: "supporting-serial"', 'timeoutMs: 30_000', 'requireNaturalExit: true', '"database"', '"migrations"', '"filesystem"', '"process-owning"', '"listener-port-owning"', '"mutable-module-state"', '"scripts/test-request-bound-review.ts"'])
  requireText(requestReviewRegistration.block, fragment, "request-bound review retains the supporting lifecycle owners and a finite independent child");
assert.equal(countOccurrences(firstWorkFixture, "await assertRetryInspectionLoopV01();"), 1,
  "the outlook loop runs once without extending the default initialization child");
for (const fragment of ['group: "supporting-serial"', 'timeoutMs: 60_000', 'requireNaturalExit: true', '"process-owning"', '"--support-material-revision-only"'])
  requireText(supportMaterialRegistration.block, fragment, "support material has one complete admission, reconstruction and consumer owner");
const selectedSourceBudgetRegistration = readCanonicalChildRegistration(integrationSource, "native-selected-source-budget");
for (const fragment of ['group: "supporting-serial"', 'timeoutMs: 30_000', 'requireNaturalExit: true', '"--selected-source-budget-only"'])
  requireText(selectedSourceBudgetRegistration.block, fragment, "native source budget has one bounded complete owner");
assert.equal(countOccurrences(firstWorkFixture, "await assertNativeSelectedSourceBudgetV01();"), 1,
  "the full budget matrix runs once without extending the initialization child");
const retainedSourceCapacityRegistration = readCanonicalChildRegistration(integrationSource, "retained-source-capacity");
for (const fragment of ['group: "supporting-serial"', 'timeoutMs: 60_000', 'requireNaturalExit: true', '"--retained-source-capacity-only"'])
  requireText(retainedSourceCapacityRegistration.block, fragment, "retained capacity has one bounded reader, proxy and recovery owner");
assert.equal(countOccurrences(firstWorkFixture, "await assertRetainedSourceScanBudgetV01();"), 1,
  "the cumulative history case runs once without extending the per-selection matrix");
for (const fragment of ['group: "supporting-serial"', 'timeoutMs: 30_000', 'requireNaturalExit: true', '"--reviewed-outcome-reuse-only"'])
  requireText(reviewedOutcomeRegistration.block, fragment, "saved review reuse has one bounded producer-to-consumer owner");
assert.equal(countOccurrences(firstWorkFixture, "await assertReviewedOutcomeReuseV01();"), 1);
assert.equal(countOccurrences(firstWorkFixture, "await assertReviewedOutcomeReuseV01(true);"), 1);
for (const fragment of ['group: "supporting-serial"', 'timeoutMs: 45_000', 'requireNaturalExit: true', '"--successor-expectation-only"'])
  requireText(successorExpectationRegistration.block, fragment, "ordinary successor expectations retain one bounded complete owner");
assert.equal(countOccurrences(firstWorkFixture, "await assertSuccessorExpectationV01();"), 1,
  "the ordinary expectation lifecycle runs once without extending the initial preparation child");
const successorExpectationLimitRegistration = readCanonicalChildRegistration(integrationSource, "ordinary-successor-expectation-final-slot");
for (const fragment of ['group: "supporting-serial"', 'timeoutMs: 120_000', 'requireNaturalExit: true', '"--successor-expectation-limit-only"'])
  requireText(successorExpectationLimitRegistration.block, fragment, "the final ordinary revision boundary has a separate bounded owner");
assert.equal(countOccurrences(firstWorkFixture, "await assertSuccessorExpectationV01(true);"), 1);
const successorRevisionRegistration = readCanonicalChildRegistration(integrationSource, "unexecuted-successor-revision");
const semanticStateReadRegistration = readCanonicalChildRegistration(integrationSource, "project-work-semantic-state-read");
for (const fragment of ['group: "supporting-serial"', 'timeoutMs: 30_000', 'requireNaturalExit: true', '"--semantic-state-read-only"'])
  requireText(semanticStateReadRegistration.block, fragment, "shared-state read regressions retain a separate bounded owner");
for (const fragment of ['group: "supporting-serial"', 'timeoutMs: 30_000', 'requireNaturalExit: true', '"--successor-revision-only"'])
  requireText(successorRevisionRegistration.block, fragment, "saved successor revision retains one bounded complete owner");
assert.equal(countOccurrences(firstWorkFixture, "await assertUnexecutedSuccessorRevisionV01();"), 3,
  "the existing successor case and two explicit cumulative fixtures have separate invocations");
for (const [id, flag, timeout] of [
  ["cumulative-initial-history", "--cumulative-history-only", "120_000"],
  ["cumulative-successor-history", "--cumulative-successor-only", "300_000"],
  ["cumulative-scoped-history", "--cumulative-scoped-only", "45_000"],
  ["cumulative-work-surfaces", "--cumulative-surfaces-only", "120_000"],
  ["cumulative-read-budgets", "--cumulative-budgets-only", "30_000"],
]) {
  const registration = readCanonicalChildRegistration(integrationSource, id);
  for (const fragment of ['group: "supporting-serial"', `timeoutMs: ${timeout}`, 'requireNaturalExit: true', `"${flag}"`])
    requireText(registration.block, fragment, "cumulative history owns bounded separate verification children");
}
const successorRegistration = readCanonicalChildRegistration(integrationSource, "authored-successor-handoff");
for (const fragment of ['group: "supporting-serial"', 'timeoutMs: 45_000', '"process-owning"', '"--successor-handoff-only"'])
  requireText(successorRegistration.block, fragment, "authored successor retains one bounded serial owner");
assert.equal(countOccurrences(firstWorkFixture, 'await assertPersistedScopedContinuationV01(["handoff"]);'), 1,
  "the handoff profile must run once without extending the legacy continuation child");
const expiredSuccessorRegistration = readCanonicalChildRegistration(integrationSource, "settled-expired-successor");
for (const fragment of ['group: "supporting-serial"', 'timeoutMs: 45_000', '"process-owning"', '"--settled-expired-successor-only"'])
  requireText(expiredSuccessorRegistration.block, fragment, "expired successor uses the existing bounded serial owner");
assert.equal(countOccurrences(firstWorkFixture, 'await assertPersistedScopedContinuationV01(["settled_expired"]);'), 1);
const expiredRefusalRegistration = readCanonicalChildRegistration(integrationSource, "settled-expired-successor-refusals");
for (const fragment of ['group: "supporting-serial"', 'timeoutMs: 30_000', '"process-owning"', '"--settled-expired-successor-refusals-only"'])
  requireText(expiredRefusalRegistration.block, fragment, "expired successor refusals retain bounded serial ownership");
assert.equal(countOccurrences(firstWorkFixture, 'await assertPersistedScopedContinuationV01(["settled_expired_refusals"]);'), 1);
const continuationRegistration = readCanonicalChildRegistration(integrationSource, "persisted-scoped-continuation");
for (const fragment of ['group: "supporting-serial"', 'timeoutMs: 45_000', '"process-owning"', '"--persisted-continuation-only"'])
  requireText(continuationRegistration.block, fragment, "persisted continuation must retain bounded serial ownership");
assert.equal(countOccurrences(firstWorkFixture, "await assertPersistedScopedContinuationV01();"), 1,
  "persisted continuation cases run once through their complete child");
requireText(canonicalSuite, `externalResponseFocus ? "focused_external_response_child_only"`,
  "focused children cannot impersonate a complete suite");
requireText(canonicalSuite, `revisionFocus ? "focused_reviewed_revision_children_only" : "complete_suite"`,
  "reviewed-revision focus remains distinct from the complete suite");
const qualifiedRuntimeRegistryRegistration = readCanonicalChildRegistration(
  integrationSource,
  "codex-qualified-runtime-registry",
);
for (const fragment of [
  `group: "supporting-serial"`,
  `requirements: ["filesystem", "project-root", "mutable-module-state"]`,
  `label:\n        "checked-in qualified Codex runtime registry and reusable compatibility-profile authority"`,
  `rootNode("scripts/test-codex-qualified-runtime-registry.ts")`,
  `timeoutMs: 30_000`,
  `requireNaturalExit: true`,
]) {
  requireText(
    qualifiedRuntimeRegistryRegistration.block,
    fragment,
    `qualified runtime registry canonical registration is missing: ${fragment}`,
  );
}
const ordinaryRuntimeCandidateRegistration = readCanonicalChildRegistration(
  integrationSource,
  "codex-ordinary-runtime-candidate",
);
for (const fragment of [
  `group: "supporting-serial"`,
  `"filesystem"`,
  `"process-owning"`,
  `"project-root"`,
  `"mutable-module-state"`,
  `label:\n        "credential-free exact Codex ordinary-runtime candidate evidence and non-production boundary"`,
  `rootNode("scripts/test-codex-ordinary-runtime-candidate.ts")`,
  `timeoutMs: 30_000`,
  `requireNaturalExit: true`,
]) {
  requireText(
    ordinaryRuntimeCandidateRegistration.block,
    fragment,
    `ordinary runtime candidate canonical registration is missing: ${fragment}`,
  );
}
const rollingCandidateRegistration = readCanonicalChildRegistration(
  integrationSource,
  "codex-rolling-stable-candidate",
);
for (const fragment of [
  `group: "supporting-serial"`,
  `"process-owning"`,
  `rootNode("scripts/test-codex-rolling-stable-candidate.ts")`,
  `timeoutMs: 30_000`,
  `requireNaturalExit: true`,
]) requireText(rollingCandidateRegistration.block, fragment, "rolling candidate lifecycle owner missing");
const managedRuntimeStoreRegistration = readCanonicalChildRegistration(
  integrationSource,
  "codex-managed-runtime-store",
);
for (const fragment of [
  `group: "supporting-serial"`,
  `requirements: ["filesystem", "project-root", "mutable-module-state"]`,
  `label:\n        "managed Codex runtime staging, exact lane selection, rollback, and retention authority"`,
  `rootNode("scripts/test-codex-managed-runtime-store.ts")`,
  `timeoutMs: 30_000`,
  `requireNaturalExit: true`,
]) {
  requireText(
    managedRuntimeStoreRegistration.block,
    fragment,
    `managed runtime store canonical registration is missing: ${fragment}`,
  );
}
for (const childId of [
  "codex-isolated-auth-projection",
  "codex-isolated-auth-rollback-lifecycle",
]) {
  const registration = readCanonicalChildRegistration(
    integrationSource,
    childId,
  );
  assert.equal(
    normalizeCanonicalConcurrentChildLabelV01(registration.label),
    registration.label,
    childId,
  );
}
for (const overlongLabel of ["a".repeat(161), "a".repeat(162)]) {
  assert.throws(
    () => normalizeCanonicalConcurrentChildLabelV01(overlongLabel),
    /canonical concurrent child ownership is invalid/,
  );
}
assert.throws(
  () => normalizeCanonicalConcurrentChildLabelV01(""),
  /canonical concurrent child ownership is invalid/,
);
assert.throws(
  () => normalizeCanonicalConcurrentChildLabelV01("unsafe[label]"),
  /canonical concurrent child ownership is invalid/,
);
assert.throws(
  () =>
    assertCanonicalConcurrentChildLabelsV01([
      normalizedIntegrationLabels[0],
      normalizedIntegrationLabels[0],
    ]),
  /canonical concurrent child ownership is invalid/,
);
const operabilityChildren = [
  ["durable-run-reconciliation", "operability-fast"],
  ["public-recovery-action", "operability-fast"],
  ["recovery-validator", "operability-recovery-validator"],
  ["recovery-backup", "operability-recovery-storage"],
  ["runtime-database-bootstrap", "operability-recovery-storage"],
  ["runtime-supervisor-lifecycle", "operability-supervisor"],
  ["runtime-supervisor-resume", "operability-supervisor"],
  ["runtime-reconciliation", "operability-runtime-reconciliation"],
  ["distributable-package", "operability-package"],
];
const operabilityOwnershipSource = `${canonicalSuite}\n${runtimeOperabilityOwnership}`;
for (const [childId, shardName] of operabilityChildren) {
  assert.equal(
    countOccurrences(operabilityOwnershipSource, `id: "${childId}"`),
    1,
    `operability child must have exactly one owner: ${childId}`,
  );
  requireText(
    operabilityOwnershipSource,
    `shard: "${shardName}"`,
    `operability child shard is missing: ${childId}`,
  );
}
const ownershipRootNode = (...args) => ({ args });
const darwinSupervisorSteps = buildRuntimeOperabilityCanonicalSteps(
  ownershipRootNode,
  "darwin",
);
const linuxSupervisorSteps = buildRuntimeOperabilityCanonicalSteps(
  ownershipRootNode,
  "linux",
);
const supportedWindowsSupervisorSteps = buildRuntimeOperabilityCanonicalSteps(
  ownershipRootNode,
  createRuntimeOperabilityContext({
    platform: "win32",
    architecture: "x64",
    windows_version: "10.0.26200",
    distribution_mode: "source",
    windows_physical_identity: {
      status: "exact_fixed_ntfs",
      reason: null,
    },
  }),
);
const unsupportedWindowsSupervisorSteps = buildRuntimeOperabilityCanonicalSteps(
  ownershipRootNode,
  createRuntimeOperabilityContext({
    platform: "win32",
    architecture: "x64",
    windows_version: "10.0.19045",
    distribution_mode: "source",
    windows_physical_identity: {
      status: "exact_fixed_ntfs",
      reason: null,
    },
  }),
);
assert.deepEqual(
  darwinSupervisorSteps.map((step) => step.id),
  ["runtime-supervisor-lifecycle", "runtime-supervisor-resume"],
  "Darwin operability must include lifecycle and positive Resume owners",
);
assert.deepEqual(
  linuxSupervisorSteps.map((step) => step.id),
  darwinSupervisorSteps.map((step) => step.id),
  "Linux operability must include the existing non-Windows owner set",
);
assert.deepEqual(
  supportedWindowsSupervisorSteps.map((step) => step.id),
  ["runtime-supervisor-lifecycle", "runtime-supervisor-resume"],
  "supported Windows 11 source fixed-NTFS operability must include positive Resume",
);
assert.deepEqual(
  unsupportedWindowsSupervisorSteps.map((step) => step.id),
  ["runtime-supervisor-lifecycle"],
  "unsupported Windows operability must retain lifecycle refusal without positive Resume",
);
assert.equal(
  [
    ...darwinSupervisorSteps,
    ...supportedWindowsSupervisorSteps,
    ...unsupportedWindowsSupervisorSteps,
  ].every((step) =>
    step.requirements.includes("nested-app-runtime"),
  ),
  true,
  "every platform-applicable supervisor owner must declare nested runtime ownership",
);
for (const fragment of [
  `buildRuntimeOperabilityCanonicalSteps(rootNode)`,
  `...buildRuntimeOperabilityCanonicalSteps(rootNode)`,
]) {
  requireText(
    canonicalSuite,
    fragment,
    `runtime operability aggregate ownership is missing: ${fragment}`,
  );
}
for (const fragment of [
  `selector: "lifecycle"`,
  `timeoutMs: 90_000`,
  `selector: "resume"`,
  `timeoutMs: 105_000`,
  `requireNaturalExit: true`,
  `RUNTIME_OPERABILITY_MAX_CHILD_TIMEOUT_MS = 120_000`,
]) {
  requireText(
    runtimeOperabilityOwnership,
    fragment,
    `runtime operability ownership bound is missing: ${fragment}`,
  );
}

for (const variable of [
  "HOME",
  "USERPROFILE",
  "LOCALAPPDATA",
  "APPDATA",
  "TMPDIR",
  "TMP",
  "TEMP",
  "AUGNES_CANONICAL_TEMP_ROOT",
  "AUGNES_DB_PATH",
  "AUGNES_RUNTIME_STATE_DIR",
]) {
  requireText(
    canonicalEnvironment,
    `environment.${variable}`,
    `canonical child resource isolation is missing: ${variable}`,
  );
}
for (const directoryFragment of [
  `path.join(resourceRoot, "home", "AppData", "Local")`,
  `path.join(resourceRoot, "home", "AppData", "Roaming")`,
]) {
  requireText(
    canonicalSuite,
    directoryFragment,
    `canonical Windows browser profile root is not pre-created: ${directoryFragment}`,
  );
}
for (const fragment of [
  `"native-windows-identity"`,
  `"build:native:windows-identity"`,
  `generatedWindowsHelperRoot`,
  `generated_windows_helper`,
  `buildLocalPhaseEnvironment(process.env, {\n    browserExecutablePath,`,
  `environment.AUGNES_BROWSER_EXECUTABLE_PATH = browserExecutablePath`,
]) {
  requireText(
    localExecutor,
    fragment,
    `Windows native Canonical ownership is missing: ${fragment}`,
  );
}
requireText(
  canonicalEnvironment,
  `"AUGNES_CANONICAL_WINDOWS_REPOSITORY_ROOT"`,
  "canonical child Windows repository-root authorization is not forwarded",
);
for (const [pathName, timeout] of [
  ["scripts/test-operational-continuation-admission.ts", "60_000"],
  ["scripts/test-vnext-operator-pure-contracts-v0-1.ts", "30_000"],
  ["scripts/test-codex-qualified-runtime-registry.ts", "30_000"],
  ["scripts/test-codex-ordinary-runtime-candidate.ts", "30_000"],
  ["scripts/test-codex-rolling-stable-candidate.ts", "30_000"],
  ["scripts/test-codex-managed-runtime-store.ts", "30_000"],
  ["scripts/test-vnext-operator-browser-fixture-v0-1.ts", "45_000"],
  ["scripts/smoke-vnext-operator-pilot-v0-1.ts", "780_000"],
  ["scripts/test-recovery-canonical-record-validator.ts", "300_000"],
  ["scripts/test-recovery-backup.mjs", "330_000"],
  ["scripts/test-runtime-database-bootstrap.mjs", "390_000"],
  ["scripts/test-runtime-reconciliation.mjs", "720_000"],
  ["scripts/test-distributable-package.mjs", "480_000"],
  ["scripts/browser-validate-continuity-v1.mjs", "480_000"],
  ["scripts/browser-validate-cross-boundary-golden-v1.mjs", "360_000"],
]) {
  assertCanonicalChildTimeout(canonicalSuite, pathName, timeout);
}
for (const definition of [
  {
    id: "codex-isolated-auth-projection",
    label:
      "credential-safe isolated Agent Identity projection, provenance, and execution-authority boundary",
    mode: "--contracts",
    timeout: "90_000",
  },
  {
    id: "codex-isolated-auth-rollback-lifecycle",
    label:
      "isolated Agent Identity credential lease, rollback, replay, and exact process-ownership boundary",
    mode: "--rollback-lifecycle",
    timeout: "30_000",
  },
]) {
  assertCanonicalIsolatedAuthChild(canonicalSuite, definition);
}
assert.equal(
  countOccurrences(
    canonicalSuite,
    `"scripts/test-codex-isolated-auth-projection.ts"`,
  ),
  2,
  "isolated-auth must have exactly two independently bounded canonical children",
);
assert.equal(
  canonicalSuite.includes(
    `rootNode("scripts/test-codex-isolated-auth-projection.ts")`,
  ),
  false,
  "the old monolithic isolated-auth canonical child must remain absent",
);

for (const fragment of [
  `DEFAULT_CANONICAL_CHILD_TIMEOUT_MS = 300_000`,
  `DEFAULT_CANONICAL_HEARTBEAT_MS = 30_000`,
  `normalizeCanonicalConcurrentChildLabelV01`,
  `assertCanonicalConcurrentChildLabelsV01`,
  `terminateOwnedProcessTree(record`,
  `child_start label=`,
  `child_spawn label=`,
  `child_exit label=`,
  `child_cleanup_start label=`,
  `child_cleanup_result label=`,
  `child_active label=`,
  `child_result label=`,
  `group_start group=`,
  `group_result group=`,
  `canonical concurrent group failed`,
  `child_result_missing`,
  `child_result_conflicting_label`,
  `child_result_duplicate`,
  `child_result_incomplete`,
  `canonicalChildAcceptanceFailure(result,`,
  `requireCompleteCleanup: true`,
  `canonicalInventory`,
  `group_inventory`,
  `not_started_after_failure`,
  `settleOwnedProcessAfterExit(record`,
]) {
  requireText(
    canonicalRunner,
    fragment,
    `canonical child runner contract is missing: ${fragment}`,
  );
}
for (const fragment of [
  `concurrent_groups_bounded_and_deterministic`,
  `concurrent_failure_timeout_and_cleanup_fail_closed`,
  `concurrent_incomplete_conflicting_and_duplicate_results_refused`,
  `concurrent-after-failure`,
  `concurrent-after-timeout`,
  `./test-canonical-child-groups.mjs`,
  `exited_child_inherited_stream_reaped_without_timeout`,
]) {
  requireText(
    canonicalRunnerContract,
    fragment,
    `runner failure-mode regression is missing: ${fragment}`,
  );
}
for (const fragment of [
  `registerOwnedChild`,
  `terminateOwnedProcessTree`,
  `settleOwnedProcessAfterExit`,
  `exitPromise`,
  `discoverOwnedProcessGroup`,
  `cleanupOwnedProcesses`,
  `closeTrackedServer`,
  `taskkill`,
  `SIGTERM`,
  `SIGKILL`,
]) {
  requireText(
    processLifecycle,
    fragment,
    `owned process lifecycle contract is missing: ${fragment}`,
  );
}

const movedResponsibilities = [
  "live_codex_public_command_summary_redacts_credentials_and_absolute_paths",
  "live_codex_public_command_summary_preserves_safe_relative_commands",
  "retired_native_host_transport_modules_and_routes_are_absent",
  "production_graph_has_zero_manual_native_host_copy_or_result_paste_symbols",
  "automatic_native_host_completion_has_one_complete_normalizer_and_receipt_authority",
  "packet_identity_is_absorbed_and_shared_inspector_is_read_only",
  "package_and_canonical_graph_have_no_retired_manual_aliases",
  "project_home_refresh_exact_projection_replay_is_idempotent",
  "project_home_refresh_distinguishes_repeated_approval_revisions_in_one_run",
  "project_home_refresh_terminal_and_paused_boundaries_refresh_once",
  "project_home_refresh_history_is_fifo_bounded",
  "static_refresh_resubmit_and_credential_safety_markers_present",
];
for (const responsibility of movedResponsibilities) {
  assert.equal(
    operatorSmoke.includes(responsibility),
    false,
    `moved pure responsibility remains in operator smoke: ${responsibility}`,
  );
  assert.equal(
    countOccurrences(operatorPureContracts, `record("${responsibility}")`),
    1,
    `moved pure responsibility must execute once: ${responsibility}`,
  );
}
assert.equal(
  countOccurrences(
    canonicalSuite,
    `scripts/test-vnext-operator-pure-contracts-v0-1.ts`,
  ),
  1,
  "pure responsibility contract must run once",
);

for (const fragment of [
  `scripts/build-vnext-operator-browser-fixture-v0-1.ts`,
  `fixture_generation_duration_ms`,
  `[browser-e2e] phase_start`,
  `[browser-e2e] phase_result`,
  `[browser-e2e] cleanup_start`,
  `[browser-e2e] cleanup_result`,
]) {
  requireText(browserE2e, fragment, `browser E2E contract is missing: ${fragment}`);
}
assert.doesNotMatch(
  browserE2e,
  /smoke-vnext-operator-pilot-v0-1|AUGNES_VNEXT_OPERATOR_PILOT_BROWSER_FIXTURE_DIR/u,
  "E2E must not rerun broad operator smoke",
);
assert.doesNotMatch(
  operatorSmoke,
  /AUGNES_VNEXT_OPERATOR_PILOT_BROWSER_FIXTURE_DIR|browser_fixture_export/u,
  "operator integration must not own browser fixture export",
);
requireText(
  operatorSmoke,
  `assert.equal(approvalResolutionObserved, true)`,
  "timeout settlement must require the exact approval resolution event",
);
requireText(
  fakeCodexAppServer,
  `A terminal turn notification does not settle an in-flight server request`,
  "fake App Server must preserve an in-flight approval through terminal ordering",
);
assert.doesNotMatch(
  fakeCodexAppServer,
  /function completeInterrupted\(\)[\s\S]{0,320}pendingApprovalRequestIds\.clear\(\)/u,
  "fake App Server must not discard an unsettled approval at terminal observation",
);

for (const fragment of [
  `deterministic_production_fixture`,
  `credential_material_included: false`,
  `external_network_calls: externalNetworkCalls`,
  `provider_calls: providerCalls`,
  `default_database_accessed: ambientDatabaseObservation.accessed`,
  `installZeroNetworkGuard({`,
  `networkGuard.attempts.length`,
  `assertAmbientDatabaseUnchanged(`,
  `networkGuard.restore()`,
  `assertDisposableOutputDirectory`,
]) {
  requireText(
    fixtureBuilder,
    fragment,
    `fixture builder contract is missing: ${fragment}`,
  );
}
for (const fragment of [
  `const attempt = Object.freeze({ method: label })`,
  `attempts.push(attempt)`,
  `error.code = "test_external_network_forbidden"`,
  `allowLoopback && isExactLoopbackCall`,
  `restores.reverse().forEach`,
  `"fetch"`,
  `"http.request"`,
  `"https.request"`,
  `"net.connect"`,
  `"tls.connect"`,
  `"dns.lookup"`,
  `"dns.promises.lookup"`,
]) {
  requireText(
    zeroNetworkGuard,
    fragment,
    `zero-network guard coverage is missing: ${fragment}`,
  );
}
for (const fragment of [
  `zero_network_guard_blocks_and_records_fetch_http_net_and_dns`,
  `fixture_builder_installs_guard_before_production_seams_and_cleans`,
  `fixture_builder_fails_closed_on_ambient_database_access_and_cleans`,
  `fixture_validation_does_not_claim_unobserved_egress_or_database_state`,
  `fixture_validation_fails_closed_on_incomplete_manifest`,
  `fixture_validation_fails_closed_on_conflicting_database_binding`,
  `fixture_builder_refuses_overwrite_and_preserves_existing_artifacts`,
  `fixture_contract_removes_database_manifest_root_and_side_files`,
]) {
  requireText(
    fixtureBuilderContract,
    fragment,
    `fixture builder regression is missing: ${fragment}`,
  );
}

for (const fragment of [
  `MERGED_R8A_COMMIT`,
  `git`,
  `cat-file`,
  `merged #1118 commit is unavailable locally`,
]) {
  requireText(
    packageTest,
    fragment,
    `package-history requirement is missing: ${fragment}`,
  );
}

// Evidence-contract controls remain outside the maintenance aggregate whose
// allowance they inspect. The child owns disposable synthetic accounting only.
const allowanceResource=createCanonicalTestResourceRoot("ag-resource-test-");
try {
  const result=await runCanonicalChild({suite:"verification-contract",label:"direct maintenance measured allowance controls",command:process.execPath,
    args:["--import","tsx","scripts/fixtures/local-canonical-reviewed-revision.mjs","--run-maintenance-allowance-fixtures"],cwd:repositoryRoot,
    env:buildCanonicalChildEnvironment({temporaryRoot:allowanceResource.root}),resourceOwner:allowanceResource,timeoutMs:30000,
    stdout:process.stdout,stderr:process.stderr,log(){}});
  assert.equal(canonicalChildAcceptanceFailure(result,{requireNaturalExit:true,requireCompleteCleanup:true,timeoutMs:30000}),null);
} finally { assert(cleanupCanonicalTestResources([allowanceResource]).every(v=>v.completed)); }

const commonDriverResource=createCanonicalTestResourceRoot("ag-resource-test-");
try {
  const result=await runCanonicalChild({suite:"verification-contract",label:"material common-driver attribution controls",command:process.execPath,
    args:["scripts/test-local-canonical-common-driver.mjs"],cwd:repositoryRoot,
    env:buildCanonicalChildEnvironment({temporaryRoot:commonDriverResource.root}),resourceOwner:commonDriverResource,timeoutMs:10000,
    stdout:process.stdout,stderr:process.stderr,log(){}});
  assert.equal(canonicalChildAcceptanceFailure(result,{requireNaturalExit:true,requireCompleteCleanup:true,timeoutMs:10000}),null);
} finally { assert(cleanupCanonicalTestResources([commonDriverResource]).every(v=>v.completed)); }

console.log(
  JSON.stringify(
    {
      test: "local-canonical-verification-contract",
      status: "pass",
      active_github_actions_workflow_files: activeWorkflowFiles,
      local_deciding_evidence_required: true,
      bounded_runner_required: true,
      child_heartbeat_required: true,
      process_tree_cleanup_required: true,
      integration_concurrency_bound: 2,
      browser_lanes_must_run_sequentially_per_checkout: true,
      integration_children_uniquely_owned: integrationChildren,
      operability_children_declared: operabilityChildren.map(
        ([childId]) => childId,
      ),
      runtime_supervisor_children_by_context: {
        darwin: darwinSupervisorSteps.map((step) => step.id),
        linux: linuxSupervisorSteps.map((step) => step.id),
        windows_11_source_fixed_ntfs: supportedWindowsSupervisorSteps.map(
          (step) => step.id,
        ),
        windows_10_source_fixed_ntfs: unsupportedWindowsSupervisorSteps.map(
          (step) => step.id,
        ),
      },
      child_resource_isolation_required: true,
      zero_network_guard_required: true,
      package_history_required: true,
      local_execution_limitations_must_be_recorded: true,
      authority_regressions_required: [
        "canonical-change-planner",
        "canonical-child-runner",
        "dependency-lock-compatibility",
        "local-canonical-verification-contract",
        "local-canonical-executor",
        "local-canonical-receipt",
        "github-main-branch-transport",
      ],
      local_pr_comment_publication_surface_absent: true,
      github_main_branch_attestation_transport_read_only: true,
      integration_concurrent_labels_valid: true,
      integration_concurrent_label_count: normalizedIntegrationLabels.length,
      concurrent_label_161_and_162_characters_refused: true,
      concurrent_empty_unsafe_and_duplicate_labels_refused: true,
    },
    null,
    2,
  ),
);

function readRepositoryFile(relativePath) {
  if (documentationHead && relativePath.endsWith(".md")) {
    const result = spawnSync("git", ["show", `${documentationHead}:${relativePath}`], { cwd: repositoryRoot, encoding: "utf8", timeout: 30_000, maxBuffer: 8 * 1024 * 1024 });
    assert.equal(result.status, 0, `exact-tree documentation unavailable: ${relativePath}`);
    return result.stdout;
  }
  return readFileSync(path.join(repositoryRoot, relativePath), "utf8");
}

function listFiles(relativeDirectory) {
  const root = path.join(repositoryRoot, relativeDirectory);
  if (!existsSync(root)) return [];
  const files = [];
  const visit = (directory) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const absolutePath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        visit(absolutePath);
      } else if (entry.isFile() || statSync(absolutePath).isFile()) {
        files.push(path.relative(repositoryRoot, absolutePath));
      }
    }
  };
  visit(root);
  return files.sort();
}

function assertCanonicalChildTimeout(source, pathName, timeout) {
  const invocation = `\"${pathName}\")`;
  const invocationIndex = source.indexOf(invocation);
  assert.notEqual(invocationIndex, -1, `missing canonical child: ${pathName}`);
  const suiteBlockStart = source.lastIndexOf("\n    {", invocationIndex);
  const declaredBlockStart = source.lastIndexOf(" = {", invocationIndex);
  const blockStart = Math.max(suiteBlockStart, declaredBlockStart);
  const blockEnd =
    blockStart === declaredBlockStart
      ? source.indexOf("\n};", invocationIndex)
      : source.indexOf("\n    },", invocationIndex);
  assert.notEqual(blockStart, -1, `missing canonical child block: ${pathName}`);
  assert.notEqual(blockEnd, -1, `unterminated canonical child: ${pathName}`);
  requireText(
    source.slice(blockStart, blockEnd),
    `timeoutMs: ${timeout}`,
    `${pathName} must keep its measured timeout`,
  );
}

function assertCanonicalIsolatedAuthChild(
  source,
  { id, label, mode, timeout },
) {
  const idIndex = source.indexOf(`id: "${id}"`);
  assert.notEqual(idIndex, -1, `missing isolated-auth canonical child: ${id}`);
  const blockStart = source.lastIndexOf("\n    {", idIndex);
  const blockEnd = source.indexOf("\n    },", idIndex);
  assert.notEqual(blockStart, -1, `missing canonical child block: ${id}`);
  assert.notEqual(blockEnd, -1, `unterminated canonical child block: ${id}`);
  const block = source.slice(blockStart, blockEnd);
  for (const fragment of [
    `group: "supporting-serial"`,
    `requirements: [\n        "filesystem",\n        "process-owning",\n        "project-root",\n        "mutable-module-state",\n      ]`,
    `label:\n        "${label}"`,
    `"scripts/test-codex-isolated-auth-projection.ts"`,
    `"${mode}"`,
    `timeoutMs: ${timeout}`,
  ]) {
    requireText(
      block,
      fragment,
      `${id} canonical registration is missing: ${fragment}`,
    );
  }
}

function readCanonicalChildRegistration(source, id) {
  const idIndex = source.indexOf(`id: "${id}"`);
  assert.notEqual(idIndex, -1, `missing canonical child registration: ${id}`);
  const blockStart = source.lastIndexOf("\n    {", idIndex);
  const blockEnd = source.indexOf("\n    },", idIndex);
  assert.notEqual(blockStart, -1, `missing canonical child block: ${id}`);
  assert.notEqual(blockEnd, -1, `unterminated canonical child block: ${id}`);
  const block = source.slice(blockStart, blockEnd);
  const labelMatch = block.match(/label:\s*"([^"]+)"/u);
  assert.notEqual(labelMatch, null, `missing canonical child label: ${id}`);
  return { id, label: labelMatch[1], block };
}

function requireText(source, fragment, message) {
  assert.equal(source.includes(fragment), true, message);
}

function countOccurrences(source, needle) {
  return source.split(needle).length - 1;
}
