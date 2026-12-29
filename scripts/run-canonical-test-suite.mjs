#!/usr/bin/env node

import { AUXILIARY_EXECUTION_BUDGETS, CLOSEOUT_EXECUTION_BUDGETS } from "./local-canonical-closeout-budgets.mjs";
import { createProjectExperienceBudget, projectExperienceBudgetEvent, projectExperienceSteps, runProjectExperienceChildren } from "./project-experience-serial-budget.mjs";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CODEX_REUSE_PHASE_IDS } from "./codex-reuse-verification-ownership.mjs";
import { GUIDE_BRIEF_COMPONENT_TEST } from "./canonical-verification-selection.mjs";

import {
  assertCanonicalConcurrentChildLabelsV01,
  canonicalChildAcceptanceFailure,
  DEFAULT_CANONICAL_CHILD_TIMEOUT_MS,
  runCanonicalChild,
  runCanonicalChildGroups,
} from "./canonical-child-runner.mjs";
import {
  buildCanonicalChildEnvironment,
  beginCanonicalTestResourceUse,
  settleCanonicalTestResourceUse,
  createCanonicalTestResourceRoot,
  cleanupCanonicalTestResources,
  findForbiddenAmbientKeysForwarded,
} from "./canonical-test-environment.mjs";
import { buildRuntimeOperabilityCanonicalSteps } from "./runtime-operability-ownership.mjs";
import {
  acquireCompanionServiceMaintenance,
  releaseCompanionServiceMaintenance,
} from "../plugins/augnes-operator/mcp/companion-service-core.mjs";

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const nestedAppRoot = path.join(repoRoot, "apps/augnes_apps");
const suiteName = process.argv[2];
const projectWorkFocus = process.argv[3] === "--project-work-only";
const externalResponseFocus = process.argv[3] === "--external-response-only";
const integrationFocus = projectWorkFocus || externalResponseFocus;
const revisionFocus = process.argv[3] === "--reviewed-revision-only";
if (process.argv.length > 3 && (process.argv.length !== 4 ||
    !(integrationFocus && suiteName === "integration" || revisionFocus && suiteName === "authority")))
  throw new Error("unsupported canonical suite focus");
const rootNode = (...args) => ({
  command: process.execPath,
  args: ["--import", "tsx", ...args],
  cwd: repoRoot,
});

const nestedNode = (...args) => ({
  command: process.execPath,
  args: ["--import", "tsx", ...args],
  cwd: nestedAppRoot,
});

const operatorExecutionRequirements = [
  "database",
  "migrations",
  "filesystem",
  "project-root",
  "process-owning",
  "listener-port-owning",
  "browser-profile-owning",
  "cdp-session-owning",
  "immutable-fixture-input",
  "operator-session-owning",
];
const operatorReviewControlStep = {
  id: "operator-review-control",
  group: "operator-execution",
  requirements: operatorExecutionRequirements,
  label: "independent operator review and control Browser child",
  ...rootNode("scripts/browser-validate-operator-review-control-v1.mjs"),
  timeoutMs: 360_000,
  requireNaturalExit: true,
};
const operatorBrowserNavigationDiagnosticsStep = {
  id: "operator-browser-navigation-diagnostics",
  group: "operator-execution",
  requirements: operatorExecutionRequirements,
  label: "operator Browser navigation diagnostic regressions",
  ...rootNode("scripts/test-operator-browser-navigation-diagnostics-v1.mjs"),
  // The four isolated navigation/cleanup scenarios measured 124s on the
  // darwin-arm64 source lane. Keep a bounded 240s owner timeout without retry.
  timeoutMs: 240_000,
  requireNaturalExit: true,
};
const operatorNativeHostExecutionStep = {
  id: "operator-native-host-execution",
  group: "operator-execution",
  requirements: operatorExecutionRequirements,
  label: "independent operator native-host execution Browser child",
  ...rootNode("scripts/browser-validate-operator-native-host-execution-v1.mjs"),
  timeoutMs: 360_000,
  requireNaturalExit: true,
};
const operatorWorkExpectationStep = {
  id: "operator-work-expectation",
  group: "operator-execution",
  requirements: operatorExecutionRequirements,
  label: "independent operator work-expectation Browser child",
  ...rootNode("scripts/browser-validate-operator-work-expectation-v1.mjs"),
  timeoutMs: 360_000,
  requireNaturalExit: true,
};
const operatorMultiCandidateStep = {
  id: "operator-multi-candidate",
  group: "operator-execution",
  requirements: operatorExecutionRequirements,
  label: "independent operator multi-candidate semantic Browser child",
  ...rootNode("scripts/browser-validate-operator-multi-candidate-v1.mjs"),
  timeoutMs: 360_000,
  requireNaturalExit: true,
};
const [projectExperienceStep, projectClientBrowserStep, webPlanningBrowserStep, webPlanningDraftSafetyStep] = projectExperienceSteps(repoRoot);
const continuityStep = {
  id: "continuity",
  group: "continuity",
  requirements: [
    "database", "migrations", "filesystem", "backup-restore", "project-root",
    "process-owning", "listener-port-owning", "browser-profile-owning",
    "cdp-session-owning", "immutable-fixture-input",
  ],
  label: "independent continuity Browser owner",
  ...rootNode("scripts/browser-validate-continuity-v1.mjs"),
  timeoutMs: 480_000,
  requireNaturalExit: true,
};
const goldenStep = {
  id: "golden",
  group: "cross-boundary-golden",
  requirements: operatorExecutionRequirements,
  label: "thin cross-boundary Browser golden path",
  ...rootNode("scripts/browser-validate-cross-boundary-golden-v1.mjs"),
  timeoutMs: 360_000,
  requireNaturalExit: true,
};

const reviewedRevisionSteps = ["revision", "settlement", "browser", "git", "git-input", "git-input-direct", "git-input-whole-file", "git-input-lifecycle", "git-input-successor", "git-successor", "commission", "successor", "final-input", "final-successor", "post-pass", "post-pass-controls", "post-pass-successor", "acquisition", "material-source", "material-controls", "material-successor", "material-final", "material-stock", "material-integration-preparation", "material-integration-reservation", "material-reservation", "serial-aggregate", "serial-material", "ordinary-watchdog-integration"].map(group => ({
  id: "local-canonical-reviewed-revision-" + group,
  label: "reviewed revision controls: " + group,
  sharedFixture: !["revision", "settlement", "browser", "serial-aggregate", "serial-material"].includes(group),
  ...rootNode("scripts/test-local-canonical-review-corrections.mjs", "--reviewed-revision-controls", group),
  // Fixed permissive fixture bounds retain five minutes for termination,
  // process observations and wrapper cleanup after the inner watchdog fires.
  timeoutMs: group === "serial-material" ? AUXILIARY_EXECUTION_BUDGETS.reviewSerialMaterialControlMs : group === "serial-aggregate" ? AUXILIARY_EXECUTION_BUDGETS.reviewSerialAggregateControlMs : AUXILIARY_EXECUTION_BUDGETS.reviewControlMs,
  requireNaturalExit: true,
}));

const suites = {
  unit: [
    {
      id: "hypothesis-cache-study",
      group: "serial",
      requirements: ["filesystem", "immutable-fixture-input"],
      label: "hypothesis and adaptive memo cache study outputs, provenance and costs (zero model)",
      command: process.execPath,
      args: ["scripts/test-hypothesis-cache-study.mjs"],
      cwd: repoRoot,
      timeoutMs: 10_000,
      requireNaturalExit: true,
    },
    {
      id: "prospective-requalification-evidence", label: "explicit prospective requalification evidence and authority refusals",
      requirements: ["filesystem", "immutable-fixture-input"],
      ...rootNode("scripts/test-local-canonical-prospective-requalification.mjs"), timeoutMs: 30_000, requireNaturalExit: true,
    },
    {
      id: "fixture-validity-window-evidence", label: "controlled validity-window evidence and retained-source refusals",
      requirements: ["filesystem", "immutable-fixture-input"],
      ...rootNode("scripts/test-local-canonical-fixture-validity.mjs"), timeoutMs: 30_000, requireNaturalExit: true,
    },
    { id:"fixture-git-capture",label:"bounded complete fixture binary-diff capture and refusal controls",
      requirements:["filesystem","process-owning"],...rootNode("scripts/test-local-canonical-fixture-git-capture.mjs"),
      timeoutMs:30000,requireNaturalExit:true },
    {
      id: "local-canonical-initial-preparation",
      label: "ordinary initial preparation controls with immutable failure history",
      ...rootNode("scripts/test-local-canonical-initial-preparation.mjs"),
      timeoutMs: 30_000,
      requireNaturalExit: true,
    },
    { id:"local-canonical-stock-verifier",label:"material stock-verifier attribution and corpus controls",
      requirements:["filesystem","process-owning"],...rootNode("scripts/test-local-canonical-stock-verifier.mjs"),
      timeoutMs:30000,requireNaturalExit:true },
    { id:"project-experience-serial-budget", label:"project experience serial budget and cleanup controls",
      requirements:["filesystem","process-owning"], ...rootNode("scripts/test-project-experience-serial-budget.mjs"),
      timeoutMs:30000, requireNaturalExit:true },
    {
      id: "result-draft-capture-scheduler",
      label: "common result-draft fixture scheduling and native exception fidelity",
      requirements: ["filesystem", "process-owning", "immutable-fixture-input"],
      ...rootNode("scripts/test-result-draft-capture-scheduler.mjs"),
      timeoutMs: 10_000,
      requireNaturalExit: true,
    },
    {
      id: "canonical-ts-repair-evidence",
      label: "complete TS repair catalogue, dependency and capture refusals",
      requirements: ["filesystem", "immutable-fixture-input"],
      ...rootNode("scripts/test-canonical-ts-repair-evidence.mjs"),
      timeoutMs: 30_000,
      requireNaturalExit: true,
    },
    {
      id: "browser-evaluation-diagnostic",
      label: "bounded browser evaluation exception without private payload",
      requirements: ["immutable-fixture-input"],
      ...rootNode("scripts/test-browser-evaluation-diagnostic.mjs"),
      timeoutMs: 10_000,
      requireNaturalExit: true,
    },
    {
      id: "operating-profile-contribution-input",
      label: "complete bounded profile input, selected step and manual use refusals",
      requirements: ["immutable-fixture-input"],
      ...rootNode("scripts/test-operating-profile-contribution-input.mjs"),
      timeoutMs: 10_000,
      requireNaturalExit: true,
    },
    {
      id: "operating-profile",
      label: "bounded operating-profile validation and actual read-only CLI preview",
      requirements: ["filesystem", "process-owning", "immutable-fixture-input"],
      ...rootNode("scripts/test-operating-profile.mjs"),
      timeoutMs: 20_000,
      requireNaturalExit: true,
    },
    {
      id: "active-observation-study",
      label: "chosen file-processing observations and retained conditional method use",
      requirements: ["filesystem", "process-owning", "immutable-fixture-input"],
      ...rootNode("scripts/test-active-observation-study.mjs"),
      timeoutMs: 10_000,
      requireNaturalExit: true,
    },
    {
      id: "reuse-applicability-study",
      label: "experience-induced reuse decisions and actual later file reports",
      requirements: ["filesystem", "process-owning", "immutable-fixture-input"],
      ...rootNode("scripts/test-reuse-applicability-study.mjs"),
      timeoutMs: 10_000,
      requireNaturalExit: true,
    },
    {
      label: "public retry-work Skill package integrity and source-bound later consumer",
      ...rootNode("scripts/test-workflow-cost-plugin.mjs"),
      timeoutMs: 20_000,
      requireNaturalExit: true,
    },
    {
      label: "project-free workflow-cost static delivery and external Python consumer",
      ...rootNode("scripts/test-workflow-cost-publication.mjs"),
      timeoutMs: 30_000,
      requireNaturalExit: true,
    },
    {
      label: "source-derived exact solver and separate retry workflow consumer (Python stdlib)",
      command: "python3",
      args: ["-E", "-s", "-B", "scripts/executable-reuse/test_workflow_cost.py"],
      cwd: repoRoot,
      timeoutMs: 10_000,
      requireNaturalExit: true,
    },
    {
      label: "portable software-change selected-input observation (Python stdlib)",
      requirements: ["filesystem", "process-owning", "immutable-fixture-input"],
      command: "python3",
      args: ["-E", "-s", "-S", "-B", "scripts/test-software-change-inputs.py"],
      cwd: repoRoot,
      timeoutMs: 10_000,
      requireNaturalExit: true,
    },
    {
      label: "web planning Worker strict type compatibility",
      ...rootNode("node_modules/typescript/bin/tsc", "-p", "apps/web_planning/tsconfig.json", "--noEmit"),
      timeoutMs: 30_000,
    },
    {
      label: "conditional procedure recipes, lineage, limits and disposable probes (zero model)",
      ...rootNode("scripts/test-conditional-procedure-learning.ts"),
      timeoutMs: 30_000,
    },
    {
      label: "public first-read artifact privacy and semantic parity",
      ...rootNode("scripts/test-public-first-read.ts"),
      timeoutMs: 30_000,
    },
    {
      label: "bounded hosted research projection adapter contract",
      ...rootNode("scripts/test-hosted-research-projection.ts"),
      timeoutMs: 30_000,
    },
    {
      label: "vNext provider-neutral protocol conformance",
      ...rootNode("scripts/vnext-protocol-conformance.ts"),
    },
    {
      label: "context-use attribution persisted read-model contract",
      ...rootNode("scripts/test-context-use-attribution-read-model.ts"),
      timeoutMs: 30_000,
    },
    {
      label: "Personal Perspective bounded shadow-navigation contract",
      ...rootNode("scripts/test-context-shadow-navigation.ts"),
      timeoutMs: 30_000,
    },
    {
      label: "read-only Continuity Dynamics Observer contract",
      ...rootNode("scripts/test-continuity-dynamics.ts"),
      timeoutMs: 45_000,
    },
    {
      label: "source-bound operational friction proposal contract",
      ...rootNode("scripts/test-operational-friction-proposal.ts"),
      timeoutMs: 45_000,
    },
    {
      label: "canonical operational proposal admission and proposal-only review",
      ...rootNode("scripts/test-vnext-operational-proposal-review.ts"),
      timeoutMs: 45_000,
    },
    {
      label: "source-linked operational continuation candidate contract",
      ...rootNode("scripts/test-operational-continuation.ts"),
      timeoutMs: 45_000,
    },
    {
      label: "source-only optional inspection observation contract",
      ...rootNode("scripts/test-operational-continuation.ts", "--optional-inspection-only"),
      timeoutMs: 45_000,
    },
    {
      label:
        "authenticated source-linked continuation admission and fresh managed Start contract",
      ...rootNode("scripts/test-operational-continuation-admission.ts"),
      // #1224: prospective whole-child headroom for the complete verification.
      // This relaxes 45s to 60s, allowing 15s more before timeout handling;
      // it is not a speedup or a resolution of the historical timeout cause.
      timeoutMs: 60_000,
    },
    {
      label:
        "terminal continuation attribution and exact-case equal-ceiling comparison contract",
      ...rootNode("scripts/test-operational-continuation-comparison.ts"),
      timeoutMs: 90_000,
    },
    {
      label:
        "deterministic model and host succession portability and fallback benchmark contract",
      ...rootNode("scripts/test-model-host-succession-benchmark.ts"),
      timeoutMs: 90_000,
    },
    {
      label:
        "deterministic matched re-entry perturbation and reset evidence contract",
      ...rootNode("scripts/test-operational-reentry-perturbation.ts"),
      timeoutMs: 30_000,
    },
    {
      id: "fresh-session-semantic-application",
      label: "persisted Decision fresh-session semantic application",
      requirements: ["database", "filesystem"],
      ...rootNode("scripts/test-vnext-fresh-session-semantic-application.ts", "--sessions"),
      timeoutMs: 30_000,
    },
    {
      id: "semantic-packet-history",
      label: "bounded semantic history, legacy recovery and direct replay",
      requirements: ["database", "filesystem"],
      ...rootNode("scripts/test-vnext-fresh-session-semantic-application.ts", "--packet-history"),
      timeoutMs: 30_000,
    },
    {
      id: "semantic-receipt-lineage",
      label: "sibling refusal, interleaved receipts and current project recovery",
      requirements: ["database", "filesystem"],
      ...rootNode("scripts/test-vnext-fresh-session-semantic-application.ts", "--receipt-lineage"),
      timeoutMs: 30_000,
    },
    {
      id: "semantic-state-rules",
      label: "DB-free semantic rules and frozen persisted-state compatibility",
      ...rootNode("scripts/test-semantic-state-rules.ts"),
      timeoutMs: 10_000,
      requireNaturalExit: true,
    },
    {
      label: "operator review-window policy",
      ...rootNode(
        "scripts/validate-vnext-operator-pilot-review-window-config-v0-1.ts",
      ),
    },
    {
      label: "operator deterministic and static pure contracts",
      ...rootNode("scripts/test-vnext-operator-pure-contracts-v0-1.ts"),
      timeoutMs: 30_000,
    },
    {
      label: "operator browser fixture builder contract",
      ...rootNode("scripts/test-vnext-operator-browser-fixture-v0-1.ts"),
      // The complete success and fail-closed contract measured 18.9s locally.
      timeoutMs: 45_000,
    },
    {
      label: "project experience immutable Browser fixture contract",
      ...rootNode("scripts/test-project-experience-browser-fixture-v1.ts"),
      timeoutMs: 30_000,
    },
    {
      label: "project experience keyed result and finalization contract",
      ...rootNode("scripts/test-project-experience-result-contract-v1.mjs"),
      timeoutMs: 30_000,
    },
    {
      label: "continuity keyed result and finalization contract",
      ...rootNode("scripts/test-continuity-result-contract-v1.mjs"),
      timeoutMs: 30_000,
    },
    {
      label: "operator execution immutable Browser fixture profiles",
      ...rootNode("scripts/test-operator-execution-browser-fixture-v1.ts"),
      timeoutMs: 30_000,
    },
    {
      label: "operator execution keyed result effect and finalization contract",
      ...rootNode("scripts/test-operator-execution-result-contract-v1.mjs"),
      timeoutMs: 30_000,
    },
    {
      label: "operator execution exact structural effect ledger contract",
      ...rootNode("scripts/test-operator-execution-effect-ledger-v1.mjs"),
      timeoutMs: 30_000,
    },
    {
      label: "AI Workplane human projection and exact-detail contract",
      ...rootNode("scripts/test-vnext-decision-centered-workbench.tsx"),
      timeoutMs: 30_000,
    },
    {
      label:
        "GuideBrief bounded conversation routing, scope, meaning, and authority contract",
      ...rootNode("scripts/test-vnext-guide-brief-conversation.ts"),
      timeoutMs: 30_000,
    },
    {
      label:
        "GuideBrief bounded conversation Browser composition contract",
      ...rootNode(
        "scripts/test-vnext-guide-brief-conversation-component.ts",
      ),
      timeoutMs: 30_000,
    },
    {
      label:
        "GuideBrief bounded model-assisted question interpretation contract",
      ...rootNode("scripts/test-vnext-guide-brief-interpretation.ts"),
      timeoutMs: 30_000,
    },
    {
      label:
        "GuideBrief bounded Browser interaction registry, plan, and execution contract",
      ...rootNode("scripts/test-vnext-guide-brief-interaction.ts"),
      timeoutMs: 30_000,
    },
    {
      label:
        "GuideBrief bounded Browser interaction component and owner contract",
      ...rootNode(GUIDE_BRIEF_COMPONENT_TEST),
      timeoutMs: 30_000,
    },
    {
      label: "C8 semantic visual hierarchy and regression contract",
      ...rootNode("scripts/test-c8-semantic-visual-contract.mjs"),
      timeoutMs: 30_000,
    },
    {
      label: "contextual exact-details presentation contract",
      ...rootNode("scripts/test-vnext-contextual-inspector.ts"),
      timeoutMs: 30_000,
    },
    {
      label: "delegated Codex work projection and polling contract",
      ...rootNode("scripts/test-vnext-delegated-work.ts"),
      timeoutMs: 30_000,
    },
    {
      label: "exact read-only Codex current continuity contract",
      ...rootNode("scripts/test-vnext-codex-current-continuity.ts"),
      // The complete twelve-database continuity matrix measured 68.26s on the
      // verified Windows 10 NTFS lane. Keep a bounded 90s owner timeout.
      timeoutMs: 90_000,
    },
    {
      label: "exact repository-scoped Codex continuity contract",
      ...rootNode("scripts/test-codex-repository-continuity.ts"),
      timeoutMs: 30_000,
    },
    {
      label: "Companion current-work revision atomicity and source preservation",
      ...rootNode("scripts/test-codex-repository-continuity.ts", "--work-revision-only"),
      timeoutMs: 30_000,
    },
    {
      label: "Companion revision beyond the former lifetime boundary and exact replay",
      ...rootNode("scripts/test-codex-repository-continuity.ts", "--work-revision-limit-only"),
      timeoutMs: 30_000,
    },
    {
      label: "Windows physical-root identity adapter contract",
      ...rootNode("scripts/test-windows-physical-root-identity.ts"),
      timeoutMs: 30_000,
    },
    {
      label: "trusted repository execution admission and attachment contract",
      ...rootNode("scripts/test-repository-execution-attachment.ts"),
      timeoutMs: 60_000,
    },
    {
      label: "managed repository delegation contract",
      ...rootNode("scripts/test-repository-managed-delegation.ts"),
      // The full race, cancellation, replay, and lifecycle matrix measured
      // 124.7s on the verified Windows 10 NTFS lane. Keep a bounded 180s owner
      // timeout without retries.
      timeoutMs: 180_000,
    },
    {
      id: "codex-companion-discovery",
      label: "live Companion discovery and dynamic bridge-port contract",
      ...rootNode("scripts/test-codex-companion-discovery.mjs"),
      timeoutMs: 30_000,
    },
    {
      label: "machine-owned Companion service and public lifecycle contract",
      ...rootNode("scripts/test-companion-service-contract.mjs"),
      command: process.platform === "darwin"
        ? process.env.AUGNES_CANONICAL_COMPANION_NODE ?? process.execPath : process.execPath,
      timeoutMs: 30_000,
    },
    ...(process.platform === "darwin" ? [
      {
        label: "Companion manager ownership retention and interruption regressions",
        ...rootNode("scripts/test-companion-manager-recovery.mjs"),
        timeoutMs: 60_000,
        requireNaturalExit: true,
      },
      {
        label: "Companion lost-ownership retirement and reconciliation regressions",
        ...rootNode("scripts/test-companion-ownership-retirement.mjs"),
        timeoutMs: 60_000,
        requireNaturalExit: true,
      },
      {
        label: "Companion stale-manager stopped recovery and interruption regressions",
        ...rootNode("scripts/test-companion-stale-manager-recovery.mjs"),
        // The serial recovery matrix shares the standard child watchdog.
        requireNaturalExit: true,
      },
    ] : []),
    {
      label: "durable Companion checkout enrollment and Darwin observation",
      ...rootNode("scripts/test-companion-checkout-identity.mjs"),
      timeoutMs: 30_000,
    },
    {
      id: "augnes-operator-plugin-setup",
      label: "Augnes Operator reviewed plugin install and cache contract",
      ...rootNode("scripts/test-augnes-operator-plugin-setup.mjs"),
      timeoutMs: 30_000,
    },
    {
      label: "llama.cpp private connection preparation",
      ...rootNode("scripts/test-prepare-llama-connection.mjs"),
      timeoutMs: 30_000,
      requireNaturalExit: true,
    },
    {
      label: "llama.cpp Companion text projection and stdio compatibility",
      ...rootNode("scripts/test-llama-companion-stdio.mjs"),
      timeoutMs: 30_000,
      requireNaturalExit: true,
    },
    {
      id: "codex-user-hook-migration",
      label: "Codex explicit-reuse hook migration and uninstall contract",
      ...rootNode("scripts/test-codex-augnes-user-hook-migration.mjs"),
      timeoutMs: 30_000,
    },
    {
      label: "private live Companion Host, Origin, CORS, and proxy-channel contract",
      ...rootNode("scripts/test-codex-companion-privacy.mjs"),
      timeoutMs: 30_000,
    },
    {
      label: "bounded local project-root verification adapter",
      ...rootNode("scripts/test-local-project-verification-adapter.ts"),
      // Incremental-bound, root-drift, and terminal-residue coverage measured 0.4s locally.
      timeoutMs: 30_000,
    },
    {
      label: "Browser preferred-port allocation and launch contract",
      ...rootNode("scripts/test-browser-preferred-ports.mjs"),
      timeoutMs: 30_000,
    },
    {
      label: "native Browser requested viewport and document fit contract",
      ...rootNode("scripts/test-operator-native-viewport-fit.mjs"),
      timeoutMs: 10_000,
    },
    {
      label: "historical R8A fixture build configuration contract",
      ...rootNode("scripts/test-merged-r8a-fixture-build-config.mjs"),
      timeoutMs: 30_000,
    },
    {
      label: "patched dependency resolution and native runtime consumers",
      ...rootNode("scripts/test-security-runtime-dependencies.mjs"),
      timeoutMs: 30_000,
    },
    {
      label: "browser E2E timing and lifecycle contracts",
      ...rootNode("scripts/test-browser-e2e-timing.mjs"),
    },
    {
      label: "browser expected-refusal accounting",
      ...rootNode("scripts/test-browser-expected-refusal-accounting.mjs"),
    },
    {
      label: "race-safe browser file-signal observation",
      ...rootNode("scripts/test-bounded-file-signal.mjs"),
    },
    {
      label: "permanent Browser verification owner manifest contract",
      ...rootNode("scripts/test-browser-verification-owners.mjs"),
    },
    {
      id: "change-impact-study",
      label: "partial source methods, independent impact witnesses and successor test selection (zero model)",
      requirements: ["filesystem", "immutable-fixture-input"],
      command: "python3",
      args: ["-E", "-s", "-B", "scripts/change-impact-study/test_case.py"],
      cwd: repoRoot,
      timeoutMs: 10_000,
      requireNaturalExit: true,
    },
  ],
  integration: [
    {
      id: "web-planning-d1-foundation-core",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "process-owning", "listener-port-owning", "backup-restore"],
      label: "web planning D1 core application and storage",
      exclusive: true,
      ...rootNode("scripts/test-web-planning.mjs", "foundation-core"),
      timeoutMs: 120_000,
      requireNaturalExit: true,
    },
    {
      id: "web-planning-d1-foundation-directory",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "process-owning", "listener-port-owning", "backup-restore"],
      label: "web planning D1 directory, source history and files",
      exclusive: true,
      ...rootNode("scripts/test-web-planning.mjs", "foundation-directory"),
      timeoutMs: 480_000,
      requireNaturalExit: true,
    },
    {
      id: "web-planning-d1-returns-delivery",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "process-owning", "listener-port-owning", "backup-restore"],
      label: "web planning D1 file delivery, review and participation",
      exclusive: true,
      ...rootNode("scripts/test-web-planning.mjs", "returns-delivery"),
      timeoutMs: 240_000,
      requireNaturalExit: true,
    },
    {
      id: "web-planning-d1-returns-projects",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "process-owning", "listener-port-owning", "backup-restore"],
      label: "web planning D1 public requests, projects and continuation",
      exclusive: true,
      ...rootNode("scripts/test-web-planning.mjs", "returns-projects"),
      timeoutMs: 270_000,
      requireNaturalExit: true,
    },
    {
      id: "web-planning-d1-recovery-content",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "process-owning", "listener-port-owning", "backup-restore"],
      label: "web planning D1 large files and content recovery",
      exclusive: true,
      ...rootNode("scripts/test-web-planning.mjs", "recovery-content"),
      timeoutMs: 270_000,
      requireNaturalExit: true,
    },
    {
      id: "web-planning-d1-recovery-storage",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "process-owning", "listener-port-owning", "backup-restore"],
      label: "web planning D1 direct deployment and cumulative history",
      exclusive: true,
      ...rootNode("scripts/test-web-planning.mjs", "recovery-storage"),
      timeoutMs: 270_000,
      requireNaturalExit: true,
    },
    {
      id: "project-verify-material",
      group: "supporting-serial",
      requirements: ["database", "migrations", "backup-restore"],
      label:
        "project-scoped Evidence, Claim, relation admission, lineage, and source replay",
      ...rootNode("scripts/test-vnext-project-verify-material.ts"),
      timeoutMs: 30_000,
    },
    {
      id: "project-verify-lifecycle",
      group: "supporting-serial",
      requirements: ["database", "migrations", "backup-restore"],
      label:
        "project Verify lifecycle, exact Transition, reconciliation, and lineage",
      ...rootNode("scripts/test-vnext-project-verify-lifecycle.ts"),
      // Current-head exact lifecycle, rollback, bounded-read, source-chain, and
      // restore coverage measured 71.2s on the exact Windows source lane.
      timeoutMs: 90_000,
    },
    {
      id: "project-verify-production-lifecycle",
      group: "supporting-serial",
      requirements: ["database", "migrations", "backup-restore"],
      label:
        "production local-root Verify candidate, Transition, later-context, and feedback lineage",
      ...rootNode(
        "scripts/test-local-project-verification-adapter.ts",
        "--sr3-lifecycle",
      ),
      // The complete real-adapter SR-1 -> SR-2 -> SR-3 lifecycle proof measured
      // 50.63s before call-local validation deduplication; bound it at 75s.
      timeoutMs: 75_000,
    },
    {
      id: "project-verify-operator-adapter",
      group: "supporting-serial",
      requirements: ["database", "migrations"],
      label:
        "authenticated Workbench decision adapter and exact SR-3 operation lineage",
      ...rootNode(
        "scripts/test-vnext-project-verify-lifecycle.ts",
        "--operator-adapter-only",
      ),
      // The isolated authenticated four-operation adapter chain measured under
      // one second locally after being split from the 39.18s CI lifecycle proof.
      timeoutMs: 30_000,
    },
    {
      id: "reconstruction-conformance",
      group: "supporting-serial",
      requirements: [
        "database",
        "migrations",
        "filesystem",
        "backup-restore",
        "project-root",
        "mutable-module-state",
      ],
      label:
        "zero-model portable reconstruction and exact/relational conformance",
      ...rootNode("scripts/test-reconstruction-conformance.ts"),
      // Production-shaped fixture construction, full lifecycle source replay,
      // portable import, and two independent owner reads measured about 420s
      // on exact local Node 24 arm64 during RC1 implementation. Bound at 600s.
      timeoutMs: 600_000,
    },
    {
      id: "reconstruction-selection-conformance",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "backup-restore", "project-root", "mutable-module-state", "process-owning"],
      label: "prospective RC1 preservation and independent fresh owner observations",
      ...rootNode("scripts/test-reconstruction-conformance.ts", "--selection-profile"),
      // Separate prospective owner: the same authenticated source construction,
      // complete current-owner collection/revalidation, negative controls, and
      // a second supported import with a fresh-process read. Existing selected,
      // cleared and never-selected restore coverage keeps its original owner.
      // Keep legacy RC1 at 600s.
      timeoutMs: 1_200_000,
      requireNaturalExit: true,
    },
    {
      id: "codex-qualified-runtime-registry",
      group: "supporting-serial",
      requirements: ["filesystem", "project-root", "mutable-module-state"],
      label:
        "checked-in qualified Codex runtime registry and reusable compatibility-profile authority",
      ...rootNode("scripts/test-codex-qualified-runtime-registry.ts"),
      timeoutMs: 30_000,
      requireNaturalExit: true,
    },
    {
      id: "codex-ordinary-runtime-candidate",
      group: "supporting-serial",
      requirements: [
        "filesystem",
        "process-owning",
        "project-root",
        "mutable-module-state",
      ],
      label:
        "credential-free exact Codex ordinary-runtime candidate evidence and non-production boundary",
      ...rootNode("scripts/test-codex-ordinary-runtime-candidate.ts"),
      timeoutMs: 30_000,
      requireNaturalExit: true,
    },
    {
      id: "codex-rolling-stable-candidate",
      group: "supporting-serial",
      requirements: ["filesystem", "process-owning", "project-root", "mutable-module-state"],
      label:
        "synthetic rolling Codex discovery, bounded candidate gates, replay refusal, and production isolation",
      ...rootNode("scripts/test-codex-rolling-stable-candidate.ts"),
      timeoutMs: 30_000,
      requireNaturalExit: true,
    },
    {
      id: "codex-production-runtime",
      group: "supporting-serial",
      requirements: ["filesystem", "project-root", "mutable-module-state"],
      label:
        "exact ordinary Codex production executable resolution and default-launch binding",
      ...rootNode("scripts/test-codex-production-runtime.ts"),
      timeoutMs: 30_000,
    },
    {
      id: "codex-managed-runtime-store",
      group: "supporting-serial",
      requirements: ["filesystem", "project-root", "mutable-module-state"],
      label:
        "managed Codex runtime staging, exact lane selection, rollback, and retention authority",
      ...rootNode("scripts/test-codex-managed-runtime-store.ts"),
      timeoutMs: 30_000,
      requireNaturalExit: true,
    },
    {
      id: "native-host-execution-boundary",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "project-root", "process-owning", "mutable-module-state"],
      label: "injected native-host lifecycle isolation and scripted default composition parity",
      ...rootNode("scripts/test-native-host-execution-boundary.mjs"),
      timeoutMs: 45_000,
      requireNaturalExit: true,
    },
    {
      id: "codex-sandbox-projection",
      group: "supporting-serial",
      requirements: ["filesystem", "project-root", "process-owning"],
      label:
        "ordinary Codex least-privilege sandbox projection and app-server wire contract",
      ...rootNode("scripts/test-codex-app-server-sandbox-projection.ts"),
      timeoutMs: 30_000,
    },
    {
      id: "codex-isolated-auth-projection",
      group: "supporting-serial",
      requirements: [
        "filesystem",
        "process-owning",
        "project-root",
        "mutable-module-state",
      ],
      label:
        "credential-safe isolated Agent Identity projection, provenance, and execution-authority boundary",
      ...rootNode(
        "scripts/test-codex-isolated-auth-projection.ts",
        "--contracts",
      ),
      // Preserve the complete fake App Server, provenance, policy and execution
      // gate workload, including repeated full-byte and process identity checks.
      // This finite prospective allowance has its own evidence/admission owner;
      // it establishes neither historical timeout cause nor guaranteed headroom.
      timeoutMs: 90_000,
    },
    {
      id: "codex-isolated-auth-rollback-lifecycle",
      group: "supporting-serial",
      requirements: [
        "filesystem",
        "process-owning",
        "project-root",
        "mutable-module-state",
      ],
      label:
        "isolated Agent Identity credential lease, rollback, replay, and exact process-ownership boundary",
      ...rootNode(
        "scripts/test-codex-isolated-auth-projection.ts",
        "--rollback-lifecycle",
      ),
      // The destructive lane intentionally waits through the broker's 5s child
      // rollback settlement contract and retained-owner cleanup. Three exact
      // Node 24 canonical-runner measurements were 9.671s-9.702s. The separate
      // 30s bound preserves those irreducible waits without hiding a hang.
      timeoutMs: 30_000,
    },
    {
      id: "project-controls",
      group: "supporting-serial",
      requirements: ["database", "migrations", "mutable-module-state"],
      label:
        "project automation, Personal Perspective scope, admission, CAS, and isolation",
      ...rootNode("scripts/test-vnext-project-controls.ts"),
    },
    {
      id: "continuity-pins",
      group: "supporting-serial",
      requirements: [
        "database",
        "migrations",
        "filesystem",
        "mutable-module-state",
      ],
      label:
        "project-scoped Continuities pins, CAS, unresolved retention, recovery, portability, and authority isolation",
      ...rootNode("scripts/test-vnext-continuity-pins.ts"),
      timeoutMs: 120_000,
    },
    {
      id: "policy-triggered-model-run",
      group: "supporting-serial",
      requirements: ["database", "migrations", "deterministic-fake-transport"],
      label:
        "policy-triggered Planner grant, Model Gateway, and RunReceipt lifecycle",
      ...rootNode("scripts/test-policy-triggered-model-run.ts"),
      // Exact Windows source-lane lifecycle measured 30.1s after transport
      // admission; keep a bounded 45s owner rather than racing the measurement.
      timeoutMs: 45_000,
    },
    {
      id: "project-home",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem"],
      label:
        "Minimum Project Home projection, lineage, isolation, and read-only routing",
      ...rootNode("scripts/test-vnext-project-home.ts"),
    },
    {
      id: "project-bound-work-writers",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem"],
      label: "project-bound initial, revision, new-work and Companion writers with genuine conflicts",
      ...rootNode("scripts/test-project-bound-work-writers.ts"),
      timeoutMs: 30_000,
      requireNaturalExit: true,
    },
    {
      id: "project-client-sessions",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "mutable-module-state"],
      label: "same-profile project cookies, interleaved authenticated routes and retained refusal boundaries",
      ...rootNode("scripts/test-project-client-sessions.ts"),
      timeoutMs: 30_000,
      requireNaturalExit: true,
    },
    {
      id: "project-transition-cookies",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "mutable-module-state"],
      label: "project-scoped semantic previews, reordered cookie responses and retained authority conflicts",
      ...rootNode("scripts/test-project-transition-cookies.ts"),
      timeoutMs: 30_000,
      requireNaturalExit: true,
    },
    {
      id: "project-client-runs",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "process-owning", "listener-port-owning", "deterministic-fake-transport", "mutable-module-state"],
      label: "overlapping project runs with independent status, approval, cancellation and readback",
      ...rootNode("scripts/test-project-client-runs.ts"),
      timeoutMs: 30_000,
      requireNaturalExit: true,
    },
    {
      id: "project-work-initialization",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem"],
      label:
        "authenticated first-work initialization, packet lineage, and separate native-host start",
      ...rootNode("scripts/test-vnext-project-work-initialization.ts"),
      timeoutMs: 30_000,
    },
    {
      id: "current-work-read",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem"],
      label: "current-work read parity, bounded reuse, snapshot isolation and fresh writer reconstruction",
      ...rootNode("scripts/test-codex-repository-continuity.ts", "--current-work-read-only"),
      timeoutMs: 30_000,
      requireNaturalExit: true,
    },
    {
      id: "prospective-preparation-reentry",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "process-owning"],
      label: "prospective agenda, bounded host wake, real preparation, recovery and successor",
      ...rootNode("scripts/test-prospective-reentry.ts"),
      // Includes a real backup's full canonical validation and three bounded
      // host loops; the focused production-boundary check measured 39.5 s.
      timeoutMs: 90_000,
      requireNaturalExit: true,
    },
    {
      id: "stateless-source-review",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "process-owning"],
      label: "ordinary stateless source review, fresh-process result reentry and no-replay fencing",
      ...rootNode("scripts/test-stateless-source-review.ts"),
      timeoutMs: 60_000,
      requireNaturalExit: true,
    },
    {
      id: "durable-work-resumption",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "process-owning"],
      label: "historical finite work, multi-day authenticated human and agent resumption",
      ...rootNode("scripts/test-stateless-source-review.ts", "--durable-work"),
      // Separate lifecycle child preserves the existing source-review deadline.
      // Eight fresh processes and three owned browsers measured 51.0 s alone;
      // no existing child bound is increased.
      timeoutMs: 90_000,
      requireNaturalExit: true,
    },
    {
      id: "cumulative-initial-history",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "mutable-module-state"],
      label: "initial work through 320 revisions, complete ancestry, recovery and portable reconstruction",
      ...rootNode("scripts/test-vnext-project-work-initialization.ts", "--cumulative-history-only"),
      // Canonical builder prefixes plus real boundary saves, measured 77.4 s.
      timeoutMs: 120_000,
      requireNaturalExit: true,
    },
    {
      id: "cumulative-successor-history",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "mutable-module-state", "process-owning"],
      label: "ordinary successor through 320 revisions, later-page conflicts and portable reconstruction",
      ...rootNode("scripts/test-vnext-project-work-initialization.ts", "--cumulative-successor-only"),
      // Includes genuine local predecessor and full recovery/export/import;
      // measured 235.4 s independently, without extending any existing child.
      timeoutMs: 300_000,
      requireNaturalExit: true,
    },
    {
      id: "cumulative-scoped-history",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "mutable-module-state", "process-owning"],
      label: "scoped revalidation beyond 128 settled runs and complete unresolved-history refusals",
      ...rootNode("scripts/test-vnext-project-work-initialization.ts", "--cumulative-scoped-only"),
      timeoutMs: 45_000,
      requireNaturalExit: true,
    },
    {
      id: "cumulative-work-surfaces",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "mutable-module-state", "process-owning", "listener-port-owning", "browser-profile-owning", "cdp-session-owning"],
      label: "human and authenticated agent edits beyond revision 32 and fresh-process continuation",
      ...rootNode("scripts/test-vnext-project-work-initialization.ts", "--cumulative-surfaces-only"),
      // Eight fresh processes and two owned browsers measured 81.6 s.
      timeoutMs: 120_000,
      requireNaturalExit: true,
    },
    {
      id: "cumulative-read-budgets",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "mutable-module-state"],
      label: "complete packet reads at operation limits and explicit refusal on exhausted evidence",
      ...rootNode("scripts/test-vnext-project-work-initialization.ts", "--cumulative-budgets-only"),
      timeoutMs: 30_000,
      requireNaturalExit: true,
    },
    {
      id: "source-bound-work-handoff",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "process-owning"],
      label: "source-absent work handoff, authenticated receiving UI and fresh authority",
      ...rootNode("scripts/test-work-handoff.ts"),
      timeoutMs: 60_000,
      requireNaturalExit: true,
    },
    {
      id: "stateless-observation-checkpoint",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "process-owning"],
      label: "authenticated observation checkpoint, process replacement and original authority",
      ...rootNode("scripts/test-stateless-source-review.ts", "--observation-checkpoint"),
      // Keep the existing source-review child within its minute budget.
      // This owns the same ordinary fixture with separate bounded cleanup.
      timeoutMs: 60_000,
      requireNaturalExit: true,
    },
    {
      id: "stateless-sol-low",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "process-owning"],
      label: "bound low reasoning, incomplete usage, restart and no-replay diagnostics",
      ...rootNode("scripts/test-stateless-source-review.ts", "--sol-low"),
      timeoutMs: 60_000,
      requireNaturalExit: true,
    },
    {
      id: "stateless-terminal-authorship",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "process-owning", "listener-port-owning", "browser-profile-owning", "cdp-session-owning", "operator-session-owning"],
      label: "typed terminal inspection, Browser draft recovery, legacy authorship and recovery refusal",
      ...rootNode("scripts/test-stateless-source-review.ts", "--terminal-authorship"),
      // Keep the original source-review child within its existing minute bound.
      // These ordinary legacy/current histories measured 28.4 s independently.
      timeoutMs: 60_000,
      requireNaturalExit: true,
    },
    {
      id: "project-direction",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "process-owning"],
      label: "authenticated project direction, delegation, preparation, receipt and successor",
      ...rootNode("scripts/test-project-direction.ts"),
      timeoutMs: 90_000,
      requireNaturalExit: true,
    },
    {
      id: "retry-inspection-outlook",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "process-owning"],
      label: "source-bound project outlook, native consumer, result and successor reconsideration",
      ...rootNode("scripts/test-vnext-project-work-initialization.ts", "--retry-inspection-only"),
      timeoutMs: 30_000,
      requireNaturalExit: true,
    },
    {
      id: "companion-experience-use",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "process-owning", "listener-port-owning", "mutable-module-state"],
      label: "ordinary different-task experience use, delivered callable execution and version revision",
      ...rootNode("scripts/test-companion-experience-use.ts"),
      timeoutMs: 30_000,
      requireNaturalExit: true,
    },
    {
      id: "external-response",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "process-owning", "listener-port-owning", "mutable-module-state"],
      label: "scoped experience, real local interaction, checked byte use and fresh reconstruction",
      ...rootNode("scripts/test-external-response.ts"),
      // The registered child completed in 79.044s with 27.218s of progressing
      // recovery. Add one measured recovery interval to the former 90s and
      // round up to 120s. The integration phase and other children keep their
      // bounds. This prospective reserve does not explain the old timeout.
      timeoutMs: 120_000,
      requireNaturalExit: true,
    },
    {
      id: "external-response-selective",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "process-owning", "listener-port-owning", "mutable-module-state"],
      label: "declared upstream correction changes a fresh downstream report while independent support survives",
      ...rootNode("scripts/test-external-response-selective.ts"),
      timeoutMs: 90_000,
      requireNaturalExit: true,
    },
    {
      id: "selected-source-retrieval",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "process-owning", "mutable-module-state"],
      label: "explicit selected corpus, complete correction context, fresh coding/textual output and access lifecycle",
      ...rootNode("scripts/test-selected-source-retrieval.ts"),
      timeoutMs: 90_000,
      requireNaturalExit: true,
    },
    {
      id: "web-export-native",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "process-owning", "listener-port-owning", "mutable-module-state", "backup-restore"],
      label: "actual Web export, atomic native admission and fresh selected-source use with recovery",
      ...rootNode("scripts/test-web-export-native.mjs"),
      timeoutMs: 120_000,
      requireNaturalExit: true,
    },
    {
      id: "execution-choice",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "process-owning", "listener-port-owning", "mutable-module-state"],
      label: "ordinary execution choice, actual contribution use and result-informed role closure",
      ...rootNode("scripts/test-execution-choice.ts"),
      timeoutMs: 30_000,
      requireNaturalExit: true,
    },
    {
      id: "manual-contribution",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "process-owning", "listener-port-owning", "mutable-module-state"],
      label: "manual selected request, preserved original, checked card, saved feedback and fresh read",
      ...rootNode("scripts/test-manual-contribution.ts"),
      timeoutMs: 150_000,
      requireNaturalExit: true,
    },
    {
      id: "operating-profile-contribution",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "process-owning", "listener-port-owning", "mutable-module-state"],
      label: "profile step, manual return, checked recommendation and fresh persisted follow-up",
      ...rootNode("scripts/test-operating-profile-contribution.ts"),
      timeoutMs: 150_000,
      requireNaturalExit: true,
    },
    {
      id: "native-method-use",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "process-owning", "listener-port-owning", "mutable-module-state"],
      label: "scoped native contribution and fresh cross-project permitted method use",
      ...rootNode("scripts/test-native-method-use.ts"),
      timeoutMs: 150_000,
      requireNaturalExit: true,
    },
    {
      id: "profile-task-continuation",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "process-owning", "listener-port-owning", "mutable-module-state"],
      label: "checked profile contribution into a distinct task, new reconciliation and persisted re-entry",
      ...rootNode("scripts/test-profile-task-continuation.ts"),
      timeoutMs: 150_000,
      requireNaturalExit: true,
    },
    {
      id: "manual-contribution-successor",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "process-owning", "listener-port-owning", "mutable-module-state"],
      label: "authored-successor stable task origin, manual use/feedback and fresh historical read",
      ...rootNode("scripts/test-manual-contribution-successor.ts"),
      timeoutMs: 90_000,
      requireNaturalExit: true,
    },
    {
      id: "late-review",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "process-owning", "listener-port-owning", "mutable-module-state", "backup-restore"],
      label: "late original-basis review, selective current use and fresh restored continuation",
      ...rootNode("scripts/test-late-review.ts"),
      timeoutMs: 90_000,
      requireNaturalExit: true,
    },
    {
      id: "request-bound-review",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "process-owning", "listener-port-owning", "mutable-module-state"],
      label: "native request-bound review, attributed continuation and disposable MCP Events lifecycle",
      ...rootNode("scripts/test-request-bound-review.ts"),
      timeoutMs: 30_000,
      requireNaturalExit: true,
    },
    {
      id: "companion-result-successor",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "process-owning", "listener-port-owning", "mutable-module-state"],
      label: "native settled-result preparation, atomic successor save and fresh checked consumer",
      ...rootNode("scripts/test-companion-result-successor.ts"),
      timeoutMs: 60_000,
      requireNaturalExit: true,
    },
    {
      id: "companion-method-outlook",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "process-owning", "mutable-module-state"],
      label: "ordinary frozen outlook, authenticated feedback and actual local prerequisite consumer",
      ...rootNode("scripts/test-companion-method-outlook.ts"),
      timeoutMs: 30_000,
      requireNaturalExit: true,
    },
    {
      id: "pre-execution-support-material",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "process-owning"],
      label: "support material revision admission, reconstruction, Companion, reopen and recovery",
      ...rootNode("scripts/test-codex-repository-continuity.ts", "--support-material-revision-only"),
      timeoutMs: 60_000,
      requireNaturalExit: true,
    },
    {
      id: "native-selected-source-budget",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem"],
      label: "native selected-source byte boundaries, authenticated save, reopen, portability and worker delivery",
      ...rootNode("scripts/test-vnext-project-work-initialization.ts", "--selected-source-budget-only"),
      timeoutMs: 30_000,
      requireNaturalExit: true,
    },
    {
      id: "retained-source-capacity",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem"],
      label: "retained lookup capacity disposition, real repository reader and proxy, current sources and recovery",
      ...rootNode("scripts/test-vnext-project-work-initialization.ts", "--retained-source-capacity-only"),
      timeoutMs: 60_000,
      requireNaturalExit: true,
    },
    {
      id: "project-work-expectation",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem"],
      label: "prospective expectation, exact attempt comparison, revision, isolation and recovery",
      ...rootNode("scripts/test-vnext-project-work-initialization.ts", "--expectation-only"),
      timeoutMs: 30_000,
      requireNaturalExit: true,
    },
    {
      id: "reviewed-outcome-reuse",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem"],
      label: "saved outcome correction, explicit selection, immutable historical snapshot and actual successor input",
      ...rootNode("scripts/test-vnext-project-work-initialization.ts", "--reviewed-outcome-reuse-only"),
      timeoutMs: 30_000,
      requireNaturalExit: true,
    },
    {
      id: "ordinary-successor-expectation",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem"],
      label: "ordinary successor expectation authoring, revisions, exact Start binding, optional capacity and result lifecycle",
      ...rootNode("scripts/test-vnext-project-work-initialization.ts", "--successor-expectation-only"),
      // The complete bounded lifecycle, including 256-record fixture capacity,
      // measured 36.6s in development; no older child's deadline is extended.
      timeoutMs: 45_000,
      requireNaturalExit: true,
    },
    {
      id: "ordinary-successor-expectation-final-slot",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem"],
      label: "ordinary revision expectation beyond the former boundary and actual attempt binding",
      ...rootNode("scripts/test-vnext-project-work-initialization.ts", "--successor-expectation-limit-only"),
      // Preserve this child's existing deadline while exercising revision 33
      // through the real save/Start/result owners and canonical fixture prefix.
      timeoutMs: 120_000,
      requireNaturalExit: true,
    },
    {
      id: "project-work-scoped-host",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "process-owning"],
      label: "scoped snapshot command events, source lineage, receipt persistence and cleanup",
      ...rootNode("scripts/test-vnext-project-work-initialization.ts", "--scoped-host-only"),
      // Separate serial ownership, not a larger deadline for the original child.
      // Initialization + scoped coverage now have 30s + 30s aggregate ceilings.
      timeoutMs: 30_000,
      requireNaturalExit: true,
    },
    {
      id: "executed-reviewed-follow-up",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "mutable-module-state"],
      label:
        "executed work, reviewed correction, persisted successor, and fresh native-host request",
      ...rootNode(
        "scripts/test-vnext-project-work-initialization.ts",
        "--executed-follow-up-only",
      ),
      // Keep the original first-work child's bound and all assertions intact.
      // This separate invocation uses the same fixture and cleanup owner.
      timeoutMs: 30_000,
      requireNaturalExit: true,
    },
    {
      id: "project-work-semantic-state-read",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "mutable-module-state"],
      label: "packet-history shared state validation and fresh-read corruption refusals",
      ...rootNode("scripts/test-vnext-project-work-initialization.ts", "--semantic-state-read-only"),
      timeoutMs: 30_000,
      requireNaturalExit: true,
    },
    {
      id: "unexecuted-successor-revision",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "mutable-module-state"],
      label: "saved outcome-linked preparation revision, immutable lineage, fresh consumer and admission refusal",
      ...rootNode("scripts/test-vnext-project-work-initialization.ts", "--successor-revision-only"),
      timeoutMs: 30_000,
      requireNaturalExit: true,
    },
    {
      id: "authored-successor-handoff",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "mutable-module-state", "process-owning"],
      label: "authored successor task, consumed prefix, exact worker request and historical instruction exclusion",
      ...rootNode("scripts/test-vnext-project-work-initialization.ts", "--successor-handoff-only"),
      // Reviewed aggregate budget: retained exits were 27.697-29.301s;
      // one diagnostic exited at 29.330s with about 11ms cleanup.
      // The 30s failure remains unexplained. This is not a product latency
      // target or a statistical reliability guarantee.
      timeoutMs: 45_000,
      requireNaturalExit: true,
    },
    {
      id: "settled-expired-successor",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "mutable-module-state", "process-owning"],
      label: "settled failed result, expired history and explicit revalidated task authorship",
      ...rootNode("scripts/test-vnext-project-work-initialization.ts", "--settled-expired-successor-only"),
      timeoutMs: 45_000,
      requireNaturalExit: true,
    },
    {
      id: "settled-expired-successor-refusals",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "mutable-module-state", "process-owning"],
      label: "expired successor settlement, lifetime, material and authority refusals",
      ...rootNode("scripts/test-vnext-project-work-initialization.ts", "--settled-expired-successor-refusals-only"),
      timeoutMs: 30_000,
      requireNaturalExit: true,
    },
    {
      id: "persisted-scoped-continuation",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "mutable-module-state", "process-owning"],
      label: "persisted completed predecessor, bounded review clock, Transition-gated scoped service",
      ...rootNode("scripts/test-vnext-project-work-initialization.ts", "--persisted-continuation-only"),
      // Reviewed aggregate watchdog: twelve scenarios consumed 28,993.582 ms.
      // Allow startup/exit within 45s; this is not a product latency target.
      // The historical timing difference remains unexplained.
      timeoutMs: 45_000,
      requireNaturalExit: true,
    },
    {
      id: "blank-state",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem"],
      label:
        "Blank State focus, route source, project choice, and read-only projection",
      ...rootNode("scripts/test-vnext-blank-state.ts"),
      timeoutMs: 30_000,
    },
    {
      id: "guide-brief-current-project",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "route-transport"],
      label:
        "GuideBrief v0.2 current-project source, projections, bounds, safety, and packet separation",
      ...rootNode("scripts/test-vnext-guide-brief.ts"),
      timeoutMs: 30_000,
    },
    {
      id: "codex-read-guide-brief",
      group: "supporting-serial",
      requirements: ["route-transport", "deterministic-fake-transport"],
      label:
        "Codex current-project GuideBrief marker, bounded sections, and fail-closed parsing",
      ...nestedNode("scripts/test-codex-read-brief.ts"),
      timeoutMs: 30_000,
    },
    {
      id: "project-onboarding",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "project-root"],
      label:
        "folder onboarding, recent projects, active selection, and recovery",
      ...rootNode("scripts/test-vnext-project-onboarding.ts"),
    },
    {
      id: "project-identity",
      group: "supporting-serial",
      requirements: ["database", "migrations", "filesystem", "project-root"],
      label: "project identity, persistence, compatibility, and isolation",
      ...rootNode("scripts/test-vnext-project-identity.ts"),
    },
    {
      id: "mcp-adapter-runtime",
      group: "supporting-serial",
      requirements: ["filesystem", "process-owning", "mutable-module-state"],
      label: "current MCP and adapter runtime integration",
      ...nestedNode("scripts/smoke.ts"),
    },
    {
      id: "work-read",
      group: "supporting-serial",
      requirements: ["database", "filesystem", "mutable-module-state"],
      label: "MCP work list to brief, route availability, and widget meaning",
      // Root tsx configuration owns the real routes' @/ imports.
      ...rootNode("apps/augnes_apps/scripts/work-read-contract.ts"),
      timeoutMs: 30_000,
    },
    {
      id: "cross-session-read",
      group: "supporting-serial",
      requirements: [
        "database",
        "listener-port-owning",
        "mutable-module-state",
      ],
      label: "cross-session read integration",
      ...nestedNode("scripts/smoke-cross-session-read-tools.ts"),
    },
    {
      id: "durable-semantic-loop",
      group: "supporting-serial",
      requirements: [
        "database",
        "migrations",
        "backup-restore",
        "filesystem",
        "nested-app-runtime",
      ],
      label: "durable semantic loop, replay, isolation, and migration",
      ...rootNode("scripts/smoke-vnext-durable-semantic-loop-v0-1.ts"),
    },
    {
      id: "operator-pilot",
      group: "operator-process",
      requirements: [
        "database",
        "migrations",
        "backup-restore",
        "filesystem",
        "git-worktree",
        "process-owning",
        "listener-port-owning",
        "mutable-module-state",
      ],
      label: "operator loop migration, backup, restore, and immutable records",
      ...rootNode("scripts/smoke-vnext-operator-pilot-v0-1.ts"),
      // Current-head local success measured 402.56s after adding the bounded
      // approval-lifecycle cases; the same CI run measured comparable
      // integration children at up to 1.87x local duration. Bound the projected
      // 753s run with a small margin. E2E now owns a separate 45s bounded
      // production-seam fixture builder instead of rerunning this smoke.
      timeoutMs: 780_000,
    },
    {
      id: "portable-export",
      group: "supporting-serial",
      requirements: ["pure-deterministic", "filesystem-fixture-consumer"],
      label: "portable-export foundations and project scope",
      ...rootNode("scripts/test-portable-export-foundations.ts"),
    },
    {
      id: "portable-project-continuity",
      group: "supporting-serial",
      requirements: [
        "database",
        "migrations",
        "filesystem",
        "backup-restore",
        "mutable-module-state",
      ],
      label:
        "portable project contract, atomic round trip, reader fidelity, and authority isolation",
      ...rootNode("scripts/test-portable-project-continuity.ts"),
      // Production-equivalent fixture, validation, round trip, replay, and
      // adversarial cases measured 65.6s on the exact Windows source lane.
      timeoutMs: 90_000,
    },
  ],
  authority: [
    {
      label: "canonical change planner and documentation validator",
      ...rootNode("scripts/test-canonical-change-planner.mjs"),
      timeoutMs: 60_000,
    },
    {
      label: "exact-target reviewed verification selection",
      ...rootNode("scripts/test-canonical-verification-selection.mjs"),
      timeoutMs: 30_000,
    },
    {
      label: "dependency-lock graph compatibility normalization",
      ...rootNode("scripts/test-dependency-lock-compatibility.mjs"),
      timeoutMs: 30_000,
    },
    {
      label: "canonical child environment isolation",
      ...rootNode("scripts/test-canonical-environment-isolation.mjs"),
    },
    {
      label: "bounded canonical child lifecycle and process-tree cleanup",
      ...rootNode("scripts/test-canonical-child-runner.mjs"),
      timeoutMs: 60_000,
    },
    {
      label: "runtime operability ownership and fail-closed split contract",
      ...rootNode("scripts/test-runtime-operability-ownership.mjs"),
      timeoutMs: 30_000,
    },
    {
      label: "supervisor observation failure and exact preservation contract",
      ...rootNode("scripts/test-supervisor-process-observation.mjs"),
      timeoutMs: 30_000,
    },
    {
      label: "canonical repository identity contract",
      ...rootNode("scripts/test-canonical-repository-identity.mjs"),
      timeoutMs: 30_000,
    },
    {
      label: "local Canonical verification and lifecycle guardrails",
      ...rootNode(
        "scripts/test-local-canonical-verification-contract.mjs",
      ),
      // Cover both serial controls (60 s + 20 s), setup and child cleanup.
      timeoutMs: 120_000,
    },
    {
      label: "local Canonical executor identity and scheduling contract",
      ...rootNode("scripts/test-local-canonical-executor.mjs"),
      timeoutMs: CLOSEOUT_EXECUTION_BUDGETS.executorHarnessMs,
    },
    {
      label: "local Canonical receipt integrity and staleness contract",
      ...rootNode("scripts/test-local-canonical-receipt.mjs"),
      timeoutMs: CLOSEOUT_EXECUTION_BUDGETS.receiptHarnessMs,
    },
    {
      id: "local-canonical-isolation",
      label: "isolated verification admission, capacity, cancellation and resource ownership",
      ...rootNode("scripts/test-local-canonical-isolation.mjs"),
      timeoutMs: 30_000,
      requireNaturalExit: true,
    },
    {
      id: "local-canonical-slot-recovery",
      label: "evidence-bound verification slot recovery and replay",
      ...rootNode("scripts/test-local-canonical-slot-recovery.mjs"),
      timeoutMs: 30_000,
      requireNaturalExit: true,
    },
    ...["authority", "witness", "ledger"].map(component => ({
      id: `local-canonical-interruption-${component}`,
      label: `interrupted verification ${component}`,
      ...rootNode(`scripts/test-local-canonical-interruption-${component}.mjs`),
      timeoutMs: 30_000,
      requireNaturalExit: true,
    })),
    {
      id: "local-canonical-classification",
      label: "classified verification inputs, operational recovery and private evidence controls",
      ...rootNode("scripts/test-local-canonical-classification.mjs"),
      timeoutMs: 30_000,
      requireNaturalExit: true,
    },
    {
      id: "local-canonical-review-corrections",
      label: "shared executable roles, actual Browser consumers and reviewed candidate succession",
      ...rootNode("scripts/test-local-canonical-review-corrections.mjs"),
      timeoutMs: AUXILIARY_EXECUTION_BUDGETS.reviewHarnessMs,
      requireNaturalExit: true,
    },
    {
      id: "local-canonical-review-child-result",
      label: "review child natural completion, bounded diagnostics and intentional cancellation controls",
      ...rootNode("scripts/test-local-canonical-review-child-result.mjs"),
      timeoutMs: AUXILIARY_EXECUTION_BUDGETS.reviewChildResultHarnessMs,
      requireNaturalExit: true,
    },
    {
      id: "local-canonical-improvement",
      label: "prospective PASS/PASS evidence, authority and terminal accounting",
      ...rootNode("scripts/test-local-canonical-improvement.mjs"),
      timeoutMs: 90_000,
      requireNaturalExit: true,
    },
    {
      id: "local-canonical-maintenance",
      label: "prospective maintenance proof, safe inputs and terminal succession",
      ...rootNode("scripts/test-local-canonical-maintenance.mjs"),
      // Aggregate test liveness, not a product deadline. The complete current
      // workload naturally took 89.406s. Retain the existing 30s orchestration
      // reserve and round up to 120s; every scenario, independent reader, inner
      // 10s setup limit and TERM/KILL cleanup obligation stays intact.
      // This prospective allowance does not explain retained watchdog failures.
      timeoutMs: 120_000,
      requireNaturalExit: true,
    },
    ...reviewedRevisionSteps,
    {
      id: "local-canonical-maintenance-reader",
      label: "selected maintenance reader evidence and succession",
      sharedFixture: true,
      ...rootNode("scripts/fixtures/local-canonical-reviewed-revision.mjs", "--run-maintenance-reader-fixtures"),
      // Whole-owner liveness includes import/bootstrap, inherited setup,
      // controls, independent readers, post-reader refusals, preservation,
      // handoff, restoration and owned cleanup. The retained complete owner
      // took 72.482s; apply the maintenance owners' finite 30s orchestration
      // reserve and round up to 110s. Inner/product deadlines stay unchanged.
      timeoutMs: 110_000,
      requireNaturalExit: true,
    },
    {
      id: "local-canonical-maintenance-budget",
      label: "measured maintenance aggregate allowance and succession",
      sharedFixture: true,
      ...rootNode("scripts/fixtures/local-canonical-reviewed-revision.mjs", "--run-maintenance-budget-fixtures"),
      // Retained complete work plus the existing 30s orchestration allowance
      // rounds to 120s. Initial synchronous evidence reuse removes repeated
      // immutable derivation while final/live checks stay fresh. Add a finite
      // 30s for the continuation's complete added controls and two 30s readers;
      // require actual final whole-owner completion under 150s. This is a
      // prospective allowance, not a speedup or guaranteed-headroom claim.
      timeoutMs: 150_000,
      requireNaturalExit: true,
    },
    {
      label: "prepared dependency eligibility before consumers",
      ...rootNode("scripts/test-prepared-dependency-eligibility.mjs"),
      timeoutMs: 120_000,
    },
    {
      label: "operator Browser control observation",
      ...rootNode("scripts/test-operator-browser-control-observation.mjs"),
      timeoutMs: 30_000,
    },
    {
      id: "operator-project-home-readiness-observation",
      label: "bounded Project Home observations preserve the original condition result",
      ...rootNode("scripts/test-operator-project-home-readiness-observation-v1.mjs"),
      timeoutMs: 30_000,
      requireNaturalExit: true,
    },
    {
      id: "local-canonical-browser-input",
      label: "strict Browser bundle selection, observation and nested input refusal",
      ...rootNode("scripts/test-local-canonical-browser-input.mjs"),
      timeoutMs: 30_000,
      requireNaturalExit: true,
    },
    {
      label: "read-only GitHub main-branch source-attestation transport",
      ...rootNode("scripts/test-github-main-branch-transport.mjs"),
      timeoutMs: 30_000,
    },
    {
      label: "bounded model egress before transport",
      ...rootNode("scripts/test-bounded-model-egress.ts"),
    },
    {
      label: "R4 production model boundary and exit invariants",
      ...rootNode("scripts/test-r4-model-boundary.ts"),
      timeoutMs: 30_000,
    },
    {
      label:
        "project-scoped Model Gateway and all production model transport authority",
      ...rootNode("scripts/test-model-gateway.ts"),
    },
    {
      label:
        "ACGC3C2 bounded live Governed Actor Lab Gateway and cohort contract",
      ...rootNode("scripts/test-governed-actor-lab-live.ts"),
      timeoutMs: 60_000,
    },
    {
      label:
        "ACGC-E2 historical compatibility and provider-contract hardening (zero egress)",
      ...rootNode("scripts/test-operational-reentry-matched-cohort.ts"),
      timeoutMs: 60_000,
    },
    {
      label: "canonical migrated historical evidence isolation",
      ...rootNode("scripts/test-canonical-migrated-historical-evidence.mjs"),
      timeoutMs: 30_000,
    },
    {
      label:
        "ACGC-E2R2H clean-control v0.2 shared-Gateway harness (zero egress)",
      ...rootNode(
        "scripts/test-operational-reentry-matched-cohort-v0-2.ts",
      ),
      timeoutMs: 60_000,
    },
    {
      label:
        "ACGC-E2R2P3H parser-closed v0.3 provider contract and response-invalid attribution (zero egress)",
      ...rootNode(
        "scripts/test-operational-reentry-matched-cohort-v0-3.ts",
      ),
      timeoutMs: 60_000,
    },
    {
      label:
        "ACGC-E2R2P6B invocation-identity-separated parser-closed v0.4 contract (zero egress)",
      ...rootNode(
        "scripts/test-operational-reentry-matched-cohort-v0-4.ts",
      ),
      timeoutMs: 60_000,
    },
    {
      label:
        "ACGC-E2R2P4H parser-closed v0.3 successor compatibility-probe harness (zero egress)",
      ...rootNode(
        "scripts/test-operational-reentry-parser-closed-provider-compatibility-probe.ts",
      ),
      timeoutMs: 60_000,
    },
    {
      label:
        "ACGC-E2R2P6C identity-separated v0.4 compatibility-probe harness (zero egress)",
      ...rootNode(
        "scripts/test-operational-reentry-v0-4-provider-compatibility-probe.ts",
      ),
      timeoutMs: 60_000,
    },
    {
      label:
        "ACGC-E2R2P6H v0.4 stale-reset isolation behavioral harness (zero egress)",
      ...rootNode(
        "scripts/test-operational-reentry-v0-4-stale-reset-isolation-cohort.ts",
      ),
      timeoutMs: 60_000,
    },
    {
      label:
        "ACGC-E2R2P6N cross-case semantic closure and terminalization harness (zero egress)",
      ...rootNode(
        "scripts/test-operational-reentry-stale-reset-cross-case-replication.ts",
      ),
      timeoutMs: 90_000,
    },
    {
      label:
        "ACGC-E2R2P6N corrected cross-case six-shape compatibility harness (zero egress)",
      ...rootNode(
        "scripts/test-operational-reentry-stale-reset-cross-case-compatibility.ts",
      ),
      timeoutMs: 60_000,
    },
    {
      label:
        "ACGC-E2R2P5H parser-closed v0.3 clean-control behavioral cohort harness (zero egress)",
      ...rootNode(
        "scripts/test-operational-reentry-parser-closed-clean-control-cohort.ts",
      ),
      timeoutMs: 60_000,
    },
    {
      label:
        "ACGC-E2P1 bounded provider compatibility probe harness (zero egress)",
      ...rootNode(
        "scripts/test-operational-reentry-provider-compatibility-probe.ts",
      ),
      timeoutMs: 60_000,
    },
    {
      label:
        "ACGC-E2R2P1 clean-control v0.2 compatibility probe harness (zero egress)",
      ...rootNode(
        "scripts/test-operational-reentry-clean-control-provider-compatibility-probe.ts",
      ),
      timeoutMs: 60_000,
    },
    {
      label:
        "ACGC-E2R1H replacement matched-cohort harness (zero egress)",
      ...rootNode(
        "scripts/test-operational-reentry-matched-cohort-replacement.ts",
      ),
      timeoutMs: 60_000,
    },
    {
      label: "root runtime authority invariants",
      ...rootNode("scripts/smoke-authority-invariants.mjs"),
    },
    {
      label: "MCP and bridge authority invariants",
      ...nestedNode("scripts/invariants.ts"),
    },
  ],
  operability: [
    {
      id: "durable-run-reconciliation",
      shard: "operability-fast",
      requirements: ["database", "migrations", "filesystem"],
      label:
        "startup durable-run reconciliation, exact replay, and redacted diagnostics",
      ...rootNode("scripts/test-runtime-run-reconciliation.ts"),
      timeoutMs: 30_000,
    },
    {
      id: "public-recovery-action",
      shard: "operability-fast",
      requirements: ["database", "migrations", "route-transport"],
      label: "bounded public recovery action transport",
      ...rootNode("scripts/test-recovery-product-route.ts"),
      timeoutMs: 30_000,
    },
    {
      id: "recovery-validator",
      shard: "operability-recovery-validator",
      requirements: ["database", "backup-restore", "production-readers"],
      label: "production canonical record recovery validation",
      ...rootNode("scripts/test-recovery-canonical-record-validator.ts"),
      // The production 30-record backup/restore fixture, real product readers,
      // and adversarial mutations measured 236.1s on the exact Windows source
      // lane, so retain a bounded 300s owner.
      timeoutMs: 300_000,
    },
    {
      id: "recovery-control-operation",
      shard: "operability-recovery-storage",
      requirements: ["filesystem", "database", "process-owning", "listener-port-owning"],
      label: "correlated recovery worker and metadata status",
      ...rootNode("scripts/test-recovery-control-operation.mjs"),
      env: { AUGNES_CANONICAL_TEST_MODE: "1" },
      timeoutMs: 90_000,
      requireNaturalExit: true,
    },
    {
      id: "recovery-backup",
      shard: "operability-recovery-storage",
      requirements: ["database", "backup-restore", "process-owning", "listener-port-owning"],
      label: "versioned recovery backup and atomic restore contract",
      ...rootNode("scripts/test-recovery-backup.mjs"),
      // The complete backup, hard-crash ownership, adoption, and restore matrix
      // measured 253.7s on the exact Windows source lane, so retain a bounded
      // 330s child owner without retrying.
      timeoutMs: 330_000,
    },
    {
      id: "runtime-database-bootstrap",
      shard: "operability-recovery-storage",
      requirements: ["database", "migrations", "backup-restore", "filesystem"],
      label:
        "platform local paths, first-run database, migration, and recovery",
      ...rootNode("scripts/test-runtime-database-bootstrap.mjs"),
      // Real first/current/old starts plus recovery and rollback measured
      // 327.8s on the exact Windows source lane.
      timeoutMs: 390_000,
    },
    ...buildRuntimeOperabilityCanonicalSteps(rootNode),
    ...(process.platform === "darwin"
      ? [{
          id: "companion-service-native",
          shard: "operability-supervisor",
          requirements: [
            "database",
            "process-owning",
            "listener-port-owning",
            "filesystem",
            "nested-app-runtime",
            "launch-agent-owning",
          ],
          label: "machine-owned macOS Companion service lifecycle and cleanup",
          ...rootNode("scripts/test-companion-service-native.mjs"),
          timeoutMs: 240_000,
          requireNaturalExit: true,
        }]
      : []),
    {
      id: "runtime-reconciliation",
      shard: "operability-runtime-reconciliation",
      requirements: [
        "database",
        "backup-restore",
        "process-owning",
        "listener-port-owning",
        "filesystem",
        "nested-app-runtime",
      ],
      label: "runtime crash, orphan, stale-state, and database reconciliation",
      ...rootNode("scripts/test-runtime-reconciliation.mjs"),
      // The complete update/restore journal, legacy-v3, and available crash
      // reconciliation matrix measured 614.1s on the exact Windows source
      // lane, so keep a bounded 720s child owner without retrying.
      timeoutMs: 720_000,
    },
    {
      id: "distributable-package",
      shard: "operability-package",
      requirements: [
        "database",
        "migrations",
        "backup-restore",
        "process-owning",
        "listener-port-owning",
        "filesystem",
        "git-history",
        "package-build",
        "nested-app-runtime",
      ],
      label: "distributable package and packaged runtime operability",
      ...rootNode("scripts/test-distributable-package.mjs"),
      // The complete packaged update/restore, restart-failure, and crash
      // lifecycle measured 265.37s on darwin-arm64. The bounded 480s limit
      // retains measured CI scheduling/native-build margin without retrying.
      timeoutMs: 480_000,
    },
  ],
  e2e: [
    { ...projectExperienceStep },
    { ...webPlanningBrowserStep },
    { ...webPlanningDraftSafetyStep },
    { ...operatorReviewControlStep },
    { ...operatorBrowserNavigationDiagnosticsStep },
    { ...operatorNativeHostExecutionStep },
    { ...operatorWorkExpectationStep },
    { ...operatorMultiCandidateStep },
    { ...continuityStep },
    { ...goldenStep },
  ],
  "e2e-project-experience": [{ ...projectExperienceStep }, { ...projectClientBrowserStep }, { ...webPlanningBrowserStep }, { ...webPlanningDraftSafetyStep }],
  "e2e-operator-review-control": [
    { ...operatorReviewControlStep },
    { ...operatorBrowserNavigationDiagnosticsStep },
  ],
  "e2e-operator-native-host-execution": [
    { ...operatorNativeHostExecutionStep },
  ],
  "e2e-operator-work-expectation": [{ ...operatorWorkExpectationStep }],
  "e2e-operator-multi-candidate": [{ ...operatorMultiCandidateStep }],
  "e2e-operator-execution": [
    { ...operatorReviewControlStep },
    { ...operatorBrowserNavigationDiagnosticsStep },
    { ...operatorNativeHostExecutionStep },
    { ...operatorWorkExpectationStep },
    { ...operatorMultiCandidateStep },
  ],
  "e2e-continuity": [{ ...continuityStep }],
  "e2e-golden": [{ ...goldenStep }],
};

const integrationInventory = suites.integration;
// Reuse the complete registered children, including their timeout and resource
// handling. Stable IDs must never depend on positions in a filtered inventory.
for (const id of CODEX_REUSE_PHASE_IDS) {
  const checks = suites.unit.filter((step) => step.id === id);
  if (checks.length !== 1) throw new Error(`Codex reuse check inventory invalid: ${id}`);
  suites[id] = checks;
}
suites["integration-operator"] = integrationInventory.filter(
  (step) => step.group === "operator-process",
);
suites["integration-supporting"] = integrationInventory.filter(
  (step) => step.group === "supporting-serial",
);

const operabilityInventory = suites.operability;
const operabilityShardNames = [
  "operability-fast",
  "operability-recovery-validator",
  "operability-recovery-storage",
  "operability-supervisor",
  "operability-runtime-reconciliation",
  "operability-package",
];
for (const shardName of operabilityShardNames) {
  suites[shardName] = operabilityInventory.filter(
    (step) => step.shard === shardName,
  );
  if (suites[shardName].length === 0) {
    throw new Error(`operability shard has no canonical ownership: ${shardName}`);
  }
}

if (
  suites["integration-operator"].length !== 1 ||
  suites["integration-supporting"].length !== integrationInventory.length - 1
) {
  throw new Error("focused integration ownership inventory is incomplete");
}
if (
  new Set(operabilityInventory.map((step) => step.id)).size !==
    operabilityInventory.length ||
  operabilityShardNames.flatMap((shardName) => suites[shardName]).length !==
    operabilityInventory.length
) {
  throw new Error("focused operability ownership inventory is incomplete");
}

if (!(suiteName in suites)) {
  console.error(`Unknown canonical test suite: ${suiteName ?? "<missing>"}`);
  console.error(`Expected one of: ${Object.keys(suites).join(", ")}`);
  process.exit(2);
}

const serialController = suiteName === "e2e-project-experience" ? new AbortController() : null;
const serialBudget = serialController ? createProjectExperienceBudget({
  startedAt: 0, onFailure: () => serialController.abort(),
}) : null;
const emitSerial = message => {
  serialBudget.event(message);
  if (process.send) process.send(message);
};
if (serialBudget) {
  emitSerial(projectExperienceBudgetEvent("ready", 0));
  // A parent cancellation still lets this owner settle its private resources.
  process.on("SIGTERM", () => { serialController.abort(); process.exitCode = 1; });
  process.once("beforeExit", () => {
    const accounting = serialBudget.stop();
    if (accounting.failure_code) process.exitCode = 1;
    console.log(JSON.stringify({ serial_budget: accounting }));
  });
}
const temporaryOwner = createCanonicalTestResourceRoot("ag-suite-");
const temporaryRoot = temporaryOwner.root;
console.log(JSON.stringify({ suite_resource_owned: suiteName, ...temporaryOwner }));
const ownedResourceRoots = [];
const results = [];
let forbiddenEnvironmentKeysForwarded = 0;
let canonicalChildrenChecked = 0;
let serviceMaintenance = null;
let serviceMaintenanceRelease = null;
let suiteFailure = null;
let handoffInUse = false, lastHandoffChild = null;
let summary;

try {
  assertCanonicalConcurrentChildLabelsV01(
    integrationInventory.map((step) => step.label),
  );
  const selectedSteps = projectWorkFocus
    ? suites[suiteName].filter(step => ["project-work-initialization", "project-work-scoped-host"].includes(step.id))
    : externalResponseFocus ? integrationInventory.filter(step => step.id === "external-response")
    : revisionFocus ? suites.authority.filter(step => reviewedRevisionSteps.includes(step)) : suites[suiteName];
  if (externalResponseFocus && selectedSteps.length !== 1)
    throw new Error("external-response integration registration is incomplete");
  const preparedSteps = selectedSteps.map((step, index) => {
    const resourceOwner = createCanonicalTestResourceRoot(`ag-c${String(index + 1).padStart(2, "0")}-`);
    const resourceRoot = resourceOwner.root;
    ownedResourceRoots.push(resourceOwner);
    console.log(JSON.stringify({ child_resource_owned: step.id ?? index + 1, ...resourceOwner }));
    for (const directory of [
      path.join(resourceRoot, "home"),
      path.join(resourceRoot, "home", "AppData", "Local"),
      path.join(resourceRoot, "home", "AppData", "Roaming"),
      path.join(resourceRoot, "runtime-state"),
    ]) {
      mkdirSync(directory, { recursive: true, mode: 0o700 });
    }
    const stepEnvironment = step.env ?? {};
    const childEnvironment = buildCanonicalChildEnvironment({
      ambientEnvironment: process.env,
      stepEnvironment,
      temporaryRoot,
      resourceRoot,
    });
    const forbiddenKeys = findForbiddenAmbientKeysForwarded({
      ambientEnvironment: process.env,
      childEnvironment,
      stepEnvironment,
    });
    forbiddenEnvironmentKeysForwarded += forbiddenKeys.length;
    canonicalChildrenChecked += 1;
    if (forbiddenKeys.length > 0) {
      throw new Error(
        `forbidden ambient environment keys forwarded: ${forbiddenKeys.join(", ")}`,
      );
    }
    const timeoutMs = step.timeoutMs ?? DEFAULT_CANONICAL_CHILD_TIMEOUT_MS;
    return {
      id: step.id ?? `canonical-child-${index + 1}`,
      group: step.group ?? "serial",
      shard: step.shard ?? null,
      requirements: step.requirements ?? [],
      suite: suiteName,
      label: step.label,
      command: step.command,
      sharedFixture: step.sharedFixture === true,
      args: step.sharedFixture ? [...step.args, JSON.stringify(temporaryOwner)] : step.args,
      cwd: step.cwd,
      env: childEnvironment,
      timeoutMs,
      requireNaturalExit: step.requireNaturalExit === true,
      exclusive: step.exclusive === true,
      resourceRoot,
      resourceOwner,
    };
  });
  const metadataByLabel = new Map(
    preparedSteps.map((step) => [
      step.label,
      {
        id: step.id,
        group: step.group,
        shard: step.shard,
        requirements: step.requirements,
      },
    ]),
  );
  if (
    new Set(preparedSteps.map((step) => step.id)).size !==
      preparedSteps.length ||
    new Set(preparedSteps.map((step) => step.resourceRoot)).size !==
      preparedSteps.length
  ) {
    throw new Error(
      "canonical child ownership or resource isolation is duplicated",
    );
  }

  const requiresServiceMaintenance = preparedSteps.some((step) =>
    step.requirements.includes("process-owning") ||
    step.requirements.includes("listener-port-owning") ||
    step.requirements.includes("browser-profile-owning"),
  );
  if (requiresServiceMaintenance) {
    serviceMaintenance = await acquireCompanionServiceMaintenance({
      repositoryRoot: repoRoot,
      operationId: `canonical-suite:${suiteName}:${process.pid}`,
      joinAncestorLease: true,
      allowAcquire: !serialBudget,
    });
  }

  let completedResults;
  if (suiteName === "integration") {
    const operator = preparedSteps.filter(
      (step) => step.group === "operator-process",
    );
    const supporting = preparedSteps.filter(
      (step) => step.group === "supporting-serial",
    );
    if (
      operator.length !== (integrationFocus ? 0 : 1) ||
      supporting.length !== preparedSteps.length - operator.length
    ) {
      throw new Error(
        "integration concurrent ownership inventory is incomplete",
      );
    }
    completedResults = await runCanonicalChildGroups({
      suite: suiteName,
      maxConcurrency: integrationFocus ? 1 : 2,
      groups: [
        ...(integrationFocus ? [] : [{ id: "operator-process", children: operator }]),
        { id: "supporting-serial", children: supporting },
      ],
    });
  } else if (serialBudget) {
    completedResults = await runProjectExperienceChildren({ steps: preparedSteps, root: repoRoot, signal: serialController.signal, emit: emitSerial });
  } else {
    completedResults = [];
    for (const step of preparedSteps) {
      console.log();
      if (step.sharedFixture) {
        if (!handoffInUse) { beginCanonicalTestResourceUse(temporaryOwner); handoffInUse = true; }
        lastHandoffChild = null;
      }
      const result = await runCanonicalChild(step);
      if (step.sharedFixture) lastHandoffChild = result;
      completedResults.push(result);
      const acceptanceFailure = canonicalChildAcceptanceFailure(result, {
        suite: suiteName,
        timeoutMs: step.timeoutMs,
        requireNaturalExit: step.requireNaturalExit,
      });
      if (acceptanceFailure) throw acceptanceFailure;
    }
  }

  for (const result of completedResults) {
    const metadata = metadataByLabel.get(result.label);
    if (!metadata) {
      throw new Error(`canonical result metadata is missing: ${result.label}`);
    }
    results.push({
      id: metadata.id,
      label: result.label,
      group: result.group ?? metadata.group,
      shard: metadata.shard,
      requirements: metadata.requirements,
      status: result.exit_code ?? 1,
      signal: result.signal,
      timed_out: result.timed_out,
      duration_ms: result.duration_ms,
      exit_observed: result.exit_observed,
      streams_closed: result.streams_closed,
      cleanup_completed: result.cleanup_completed,
      remaining_owned_processes: result.remaining_owned_processes,
      termination_reason: result.termination_reason,
    });
  }

  if (serviceMaintenance) {
    serviceMaintenanceRelease = await releaseCompanionServiceMaintenance({
      repositoryRoot: repoRoot,
      lease: serviceMaintenance.lease,
    });
  }

  summary = {
        suite: suiteName,
        coverage: projectWorkFocus ? "focused_project_work_children_only" : externalResponseFocus ? "focused_external_response_child_only"
          : revisionFocus ? "focused_reviewed_revision_children_only" : "complete_suite",
        status: "pass",
        environment_isolation_verified: forbiddenEnvironmentKeysForwarded === 0,
        forbidden_environment_keys_forwarded: forbiddenEnvironmentKeysForwarded,
        canonical_children_checked: canonicalChildrenChecked,
        ...(suiteName === "integration"
          ? {
              concurrency_bound: integrationFocus ? 1 : 2,
              integration_groups: integrationFocus ? ["supporting-serial"] : ["operator-process", "supporting-serial"],
              child_resource_isolation: [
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
              ],
            }
          : {}),
        results,
        companion_service_maintenance: serviceMaintenance
          ? {
              before: serviceMaintenance.before,
              after: serviceMaintenanceRelease.after,
              acquired: serviceMaintenance.acquired,
              release_completed:
                serviceMaintenance.acquired === false ||
                serviceMaintenanceRelease.released === true,
            }
          : null,
      };
} catch (error) {
  suiteFailure = error;
} finally {
  const failures = suiteFailure ? [suiteFailure] : [];
  if (serialBudget?.error) failures.push(serialBudget.error);
  if (serviceMaintenance && !serviceMaintenanceRelease) {
    try {
      serviceMaintenanceRelease = await releaseCompanionServiceMaintenance({
        repositoryRoot: repoRoot, lease: serviceMaintenance.lease,
      });
    } catch (error) { failures.push(error); }
  }
  if (handoffInUse && lastHandoffChild) {
    try { settleCanonicalTestResourceUse(temporaryOwner, lastHandoffChild); }
    catch (error) { failures.push(error); }
  }
  const cleanupStart = performance.now();
  const resourceCleanup = cleanupCanonicalTestResources([...ownedResourceRoots, temporaryOwner]);
  if (handoffInUse) console.log(JSON.stringify({review_fixture_cleanup_ms:Math.ceil(performance.now()-cleanupStart)}));
  console.log(JSON.stringify({ suite: suiteName, resource_cleanup: resourceCleanup }));
  for (const result of resourceCleanup) if (!result.completed)
    failures.push(new Error(`canonical resource cleanup refused: ${result.root}: ${result.failures.join(",")}`));
  if (failures.length) {
    // A top-level throw can terminate with forwarded pipe writes still queued.
    // Preserve failure status while natural shutdown drains child/cleanup output.
    console.error(new AggregateError(failures, "canonical suite execution or cleanup failed"));
    process.exitCode = 1;
  }
}
if (summary && !process.exitCode) console.log(JSON.stringify(summary, null, 2));

if (serialBudget && !process.exitCode) emitSerial(projectExperienceBudgetEvent("complete", projectExperienceSteps(repoRoot).length));
