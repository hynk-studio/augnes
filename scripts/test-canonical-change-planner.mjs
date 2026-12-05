#!/usr/bin/env node

import assert from "node:assert/strict";
import {
  chmodSync,
  cpSync,
  lstatSync,
  mkdtempSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { CODEX_REUSE_PHASE_IDS } from "./codex-reuse-verification-ownership.mjs";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

import {
  OWNER_TARGETED_DEPENDENCY_PHASE_IDS,
  PERMANENT_BROWSER_PHASE_IDS,
  classifyCanonicalBrowserOwnership,
  collectMarkdownAnchors,
  parseNameStatus,
  planCanonicalChange,
  selectCanonicalBrowserPhasesForChanges,
  validateChangeOwnerManifest,
} from "./canonical-change-planner.mjs";
import {
  assertVerificationDocumentation,
  validateCanonicalDocumentationChange,
  validateCanonicalOperatingPolicyChange,
  validateCanonicalOwnerTargetedChange,
} from "./validate-canonical-docs-change.mjs";
import { buildPhasePlan, macScopedPhaseDefinitions, resolveVerificationPlan, routeRegisteredMac } from "./run-local-canonical-verification.mjs";
import { createCanonicalRevisionReader, parseCanonicalBlobBatch } from "./canonical-revision-reader.mjs";

const temporaryRoot = mkdtempSync(path.join(tmpdir(), "ag-planner-"));
const results = [];
const comparisons = [];
const repositorySeeds = new Map();
const plannerInputNames = [
  "canonical-change-planner.mjs", "canonical-verification-selection.mjs", "canonical-revision-reader.mjs",
  "codex-reuse-verification-ownership.mjs", "local-canonical-closeout-budgets.mjs",
  "browser-verification-owners.v1.json", "local-canonical-change-owners.v1.json",
];
const projectExperienceVerificationPaths = [
  "scripts/browser-validate-project-experience-v1.mjs",
  "scripts/project-experience-browser-fixture-v1.ts",
  "scripts/test-project-experience-browser-fixture-v1.ts",
  "scripts/project-experience-result-contract-v1.mjs",
  "scripts/test-project-experience-result-contract-v1.mjs",
  "scripts/project-experience-hydration-boundary-v1.mjs",
  "scripts/test-project-experience-hydration-boundary-v1.mjs",
];
let comparison = null;
const targetedPhaseIds = (...ownerPhaseIds) => [
  "targeted-change-validator",
  ...(ownerPhaseIds.every(id => CODEX_REUSE_PHASE_IDS.includes(id))
    ? ["dependencies-root", "dependencies-nested"] : OWNER_TARGETED_DEPENDENCY_PHASE_IDS),
  ...ownerPhaseIds,
];

try {
  // Optional audit. Keep the historical code, its dependencies and its phase
  // builder together. The source checkout and its index are read-only inputs.
  if (process.argv.length > 2) {
    assert.equal(process.argv[2], "--compare-base");
    assert.equal(process.argv.length, 4);
    const comparisonBase = process.argv[3];
    assert.match(comparisonBase, /^[0-9a-f]{40}$/u);
    const sourceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
    const snapshotRoot = path.join(temporaryRoot, "baseline-planner");
    mkdirSync(snapshotRoot);
    const sourceGitDir = git(sourceRoot, ["rev-parse", "--absolute-git-dir"]).trim();
    const snapshotArgs = [
      `--git-dir=${sourceGitDir}`, `--work-tree=${snapshotRoot}`,
      "-c", `core.hooksPath=${path.join(temporaryRoot, "no-hooks")}`,
      "-c", "core.autocrlf=false", "-c", "core.sparseCheckout=false", "-c", "core.fsmonitor=false",
    ];
    const env = { ...process.env, GIT_INDEX_FILE: path.join(temporaryRoot, "baseline.index") };
    git(snapshotRoot, [...snapshotArgs, "read-tree", comparisonBase], env);
    git(snapshotRoot, [...snapshotArgs, "checkout-index", "--all"], env);
    const load = name => import(pathToFileURL(path.join(snapshotRoot, "scripts", name)).href);
    const planner = await load("canonical-change-planner.mjs");
    const executor = await load("run-local-canonical-verification.mjs");
    const catalogPath = "scripts/test-canonical-change-planner.mjs";
    const inputPaths = plannerInputNames.map(name => "scripts/" + name);
    const [catalogBlob, ...inputBlobs] = git(sourceRoot, ["hash-object", "--no-filters", catalogPath, ...inputPaths]).trim().split("\n");
    comparison = {
      base: comparisonBase,
      plan: planner.planCanonicalChange,
      phases: executor.buildPhasePlan,
      sources: {
        before: { commit: comparisonBase },
        after: { checkout_head: git(sourceRoot, ["rev-parse", "HEAD"]).trim(),
          planner_inputs: Object.fromEntries(inputPaths.map((file, i) => [file, inputBlobs[i]])) },
        shared_catalog: { path: catalogPath, blob: catalogBlob },
      },
    };
  }
  runDocumentationScopeCases();
  runEnvironmentRoutingCases();
  runAuditedDocumentationReaderCases();
  runSameNameMarkdownConsumerCases();
  runContinuationDocumentationCases();
  runPlanCase("README-only", "operating-policy-only", ({ write }) => {
    write("README.md", "# Updated\n");
  });
  runPlanCase("README-prose-with-unrelated-publication-reader", "operating-policy-only", (repo) => {
    repo.write("scripts/build-workflow-cost-publication.mjs", 'const files = ["README.md"];\n');
    repo.write("apps/augnes_apps/README.md", "# App\n\nSee `../web_planning/README.md`.\n");
    commitAll(repo.cwd, "existing artifact-local names");
    repo.baseSha = git(repo.cwd, ["rev-parse", "HEAD"]).trim();
    repo.write("README.md", "# Updated product explanation\n");
  });
  runPlanCase("README-prose-with-unknown-reader", "consumer-review", (repo) => {
    repo.write("scripts/unknown-readme-reader.mjs", 'readFileSync("README.md");\n');
    commitAll(repo.cwd, "existing unknown root README reader");
    repo.baseSha = git(repo.cwd, ["rev-parse", "HEAD"]).trim();
    repo.write("README.md", "# Changed executable input\n");
  });
  runPlanCase("docs-only", "documentation-only", ({ write }) => {
    write("docs/guide.md", "# Guide\n");
  });
  runPlanCase("research-only", "documentation-only", ({ write }) => {
    write("research/note.md", "# Note\n");
  });
  runPlanCase("submission-image-plus-markdown", "documentation-only", ({ write }) => {
    write("docs/submission/entry.md", "![Preview](preview.png)\n");
    write("docs/submission/preview.png", Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  });
  runPlanCase("AGENTS.md", "operating-policy-only", ({ write }) => {
    write("AGENTS.md", "# Changed instructions\n");
  });
  runPlanCase("AGENTS-plus-documentation", "operating-policy-only", ({ write }) => {
    write("AGENTS.md", "# Changed instructions\n");
    write("README.md", "# Updated with policy\n");
  });
  runPlanCase("AGENTS-plus-verification-policy", "operating-policy-only", ({ write }) => {
    write("AGENTS.md", "# Updated instructions\n");
    write(".github/LOCAL_CANONICAL_VERIFICATION.md", "# Clarified policy\n");
  });
  runPlanCase("authority-map", "operating-policy-only", ({ write }) => {
    write("docs/vnext/00_AUGNES_VNEXT_DOCUMENT_INDEX.md", "# Owners\n");
  });
  runPlanCase("architecture-prose-with-reference-fixture", "operating-policy-only", (repo) => {
    const file = "docs/vnext/02_AUGNES_VNEXT_ARCHITECTURE_AND_PROTOCOL.md";
    repo.write(file, "# Architecture\n\nOriginal explanation.\n");
    repo.write("fixtures/vnext/protocol/task-context-packet-v0-1.ts", `export const docs = ["${file}"];\n`);
    repo.write("apps/augnes_apps/README.md", `# App\n\n[Protocol](../../${file}#architecture)\n`);
    commitAll(repo.cwd, "reference metadata does not consume document contents");
    repo.baseSha = git(repo.cwd, ["rev-parse", "HEAD"]).trim();
    repo.write(file, "# Architecture\n\nReworded explanation.\n");
  }, { documentationChecks: ["references"] });
  runPlanCase("known-test-consumed-document", "consumer-review", ({ write }) => {
    write("docs/contract.md", "# Executable contract\n");
    write("scripts/check-contract.mjs", 'readFileSync("docs/contract.md");\n');
  });
  runPlanCase("pure-doc-deletion", "documentation-only", (repo) => {
    repo.write(".github/LOCAL_CANONICAL_VERIFICATION.md", "[Supporting audit](../docs/verification/VERIFICATION_OWNERSHIP_AUDIT.md)\n");
    commitAll(repo.cwd, "existing informational link from policy");
    repo.baseSha = git(repo.cwd, ["rev-parse", "HEAD"]).trim();
    repo.remove("docs/verification/VERIFICATION_OWNERSHIP_AUDIT.md");
  });
  runPlanCase("pure-doc-rename", "documentation-only", ({ rename }) => {
    rename("docs/verification/VERIFICATION_OWNERSHIP_AUDIT.md", "docs/verification/history.md");
  });
  runPlanCase("nested-AGENTS", "consumer-review", ({ write }) => {
    write("docs/AGENTS.md", "# Nested instructions\n");
  });
  runPlanCase("AGENTS-deletion", "consumer-review", ({ remove }) => {
    remove("AGENTS.md");
  });
  runPlanCase("AGENTS-rename", "consumer-review", ({ rename }) => {
    rename("AGENTS.md", "docs/OPERATING_POLICY.md");
  });
  runPlanCase("workflow", "consumer-review", ({ write }) => {
    write(".github/workflows/new.yml", "name: test\n");
  });
  runPlanCase("composite-action", "consumer-review", ({ write }) => {
    write(".github/actions/example/action.yml", "name: example\n");
  });
  runPlanCase("unknown-source-file", "consumer-review", ({ write }) => {
    write("lib/example.ts", "export const value = 1;\n");
  });
  runPlanCase(
    "leaf-internal-known-owner",
    "owner-targeted",
    ({ write }) => {
      write(
        "lib/temporal-interpretation/guardrails.ts",
        "export const guarded = true;\n",
      );
    },
    {
      reason: "all_changes_have_owner_complete_targeted_coverage",
      ownerIds: ["temporal-interpretation-preview"],
      phaseIds: targetedPhaseIds("typecheck", "authority"),
    },
  );
  runPlanCase(
    "test-only-leaf-known-owner",
    "owner-targeted",
    ({ write }) => {
      write(
        "scripts/test-codex-augnes-user-hook-migration.mjs",
        "export {};\n",
      );
    },
    {
      ownerIds: ["codex-user-reuse-hook"],
      phaseIds: targetedPhaseIds(...CODEX_REUSE_PHASE_IDS),
    },
  );
  runPlanCase(
    "qualified-runtime-registry-test-owner",
    "owner-targeted",
    ({ write }) => {
      write(
        "scripts/test-codex-qualified-runtime-registry.ts",
        "export {};\n",
      );
    },
    {
      ownerIds: ["codex-qualified-runtime-registry"],
      phaseIds: targetedPhaseIds("typecheck", "integration"),
    },
  );
  runPlanCase(
    "ordinary-runtime-candidate-test-owner",
    "owner-targeted",
    ({ write }) => {
      write(
        "scripts/test-codex-ordinary-runtime-candidate.ts",
        "export {};\n",
      );
    },
    {
      ownerIds: ["codex-ordinary-runtime-candidate"],
      phaseIds: targetedPhaseIds("typecheck", "integration"),
    },
  );
  runPlanCase(
    "rolling-stable-candidate-owner",
    "owner-targeted",
    ({ write }) => {
      write("scripts/run-codex-rolling-stable-candidate.ts", "export {};\n");
      write("scripts/test-codex-rolling-stable-candidate.ts", "export {};\n");
    },
    {
      ownerIds: ["codex-ordinary-runtime-candidate"],
      phaseIds: targetedPhaseIds("typecheck", "integration"),
    },
  );
  runPlanCase(
    "rolling-stable-runtime-shared-owner",
    "consumer-review",
    ({ write }) => {
      write("lib/vnext/native-host/codex-rolling-stable-candidate.ts", "export {};\n");
    },
  );
  runPlanCase(
    "managed-runtime-store-test-owner",
    "owner-targeted",
    ({ write }) => {
      write("scripts/test-codex-managed-runtime-store.ts", "export {};\n");
    },
    {
      ownerIds: ["codex-managed-runtime-store"],
      phaseIds: targetedPhaseIds("typecheck", "integration"),
    },
  );
  runPlanCase(
    "single-browser-owner",
    "owner-targeted",
    ({ write }) => {
      write(
        "components/guide-brief/current-action.tsx",
        "export const CurrentAction = () => null;\n",
      );
    },
    {
      ownerIds: ["product-multi-candidate"],
      phaseIds: [
        ...targetedPhaseIds("typecheck", "unit"),
        "e2e-operator-multi-candidate",
      ],
      browserPhaseIds: ["e2e-operator-multi-candidate"],
    },
  );
  for (const relativePath of projectExperienceVerificationPaths) {
    runPlanCase(`project-verification:${relativePath}`, "owner-targeted", ({ write }) => {
      write(relativePath, "export const changed = true;\n");
    }, {
      ownerIds: ["project-experience-verification"],
      phaseIds: targetedPhaseIds("typecheck", "unit", "authority", "e2e-project-experience"),
      browserPhaseIds: ["e2e-project-experience"],
    });
  }
  runPlanCase("project-verification-with-docs", "owner-targeted", ({ write }) => {
    for (const relativePath of projectExperienceVerificationPaths) write(relativePath, "export {};\n");
    write("docs/guide.md", "# Browser harness\n");
  }, {
    ownerIds: ["documentation", "project-experience-verification"],
    phaseIds: targetedPhaseIds("typecheck", "unit", "authority", "e2e-project-experience"),
    browserPhaseIds: ["e2e-project-experience"],
  });
  runPlanCase("project-verification-same-product-owner", "owner-targeted", ({ write }) => {
    write(projectExperienceVerificationPaths[0], "export {};\n");
    write("components/project-home/project-home.tsx", "export {};\n");
  }, {
    phaseIds: targetedPhaseIds("typecheck", "unit", "authority", "e2e-project-experience"),
  });
  runPlanCase("project-verification-second-browser-owner", "owner-targeted", ({ write }) => {
    write(projectExperienceVerificationPaths[0], "export {};\n");
    write("components/guide-brief/current-action.tsx", "export {};\n");
  });
  runPlanCase("project-verification-deletion", "consumer-review", ({ remove }) => {
    remove(projectExperienceVerificationPaths[0]);
  });
  runPlanCase("project-verification-rename", "consumer-review", ({ rename }) => {
    rename(projectExperienceVerificationPaths[0], "scripts/browser-project-renamed.mjs");
  });
  for (const [relativePath, expected] of [
    ["scripts/project-experience-unregistered-helper.mjs", "consumer-review"],
    ["scripts/vnext-operator-browser-fixture-builder-v0-1.ts", "consumer-review"],
    ["scripts/test-harness-process-lifecycle.mjs", "full-canonical"],
    ["scripts/browser-verification-owners.v1.json", "consumer-review"],
    ["scripts/local-canonical-change-owners.v1.json", "consumer-review"],
    ["scripts/run-canonical-test-suite.mjs", "full-canonical"],
    ["scripts/local-canonical-receipt.mjs", "consumer-review"],
    ["scripts/run-local-canonical-verification.mjs", "consumer-review"],
    ["lib/vnext/persistence/durable-semantic-store.ts", "consumer-review"],
    ["lib/db.ts", "consumer-review"],
    ["lib/vnext/native-host/codex-qualified-runtime-registry.v1.json", "consumer-review"],
    ["lib/vnext/native-host/codex-managed-runtime-store.ts", "consumer-review"],
    ["scripts/operational-reentry-perturbation-report.ts", "consumer-review"],
  ]) {
    runPlanCase(`project-verification-escalates:${relativePath}`, expected, ({ write }) => {
      write(projectExperienceVerificationPaths[0], "export {};\n");
      write(relativePath, "changed\n");
    });
  }
  // Omit the lowercase fixture so even case-insensitive hosts preserve the
  // new path's literal spelling in Git rather than treating it as an edit.
  runPlanCase("project-verification-case-variant", "consumer-review", ({ write }) => {
    write("scripts/PROJECT-experience-hydration-boundary-v1.mjs", "export {};\n");
  }, { seedProjectVerification: false });
  runPlanCase("project-verification-directory-case-variant", "consumer-review", ({ write }) => {
    write("SCRIPTS/project-experience-hydration-boundary-v1.mjs", "export {};\n");
  }, { seedProjectVerification: false });
  runPlanCase("project-verification-addition", "owner-targeted", ({ write }) => {
    write(projectExperienceVerificationPaths[0], "export {};\n");
  }, {
    seedProjectVerification: false,
    phaseIds: targetedPhaseIds("typecheck", "unit", "authority", "e2e-project-experience"),
  });
  for (const [name, relativePath] of [
    ["core-semantic-owner", "lib/vnext/persistence/durable-semantic-store.ts"],
    ["qualified-runtime-registry-source", "lib/vnext/native-host/codex-qualified-runtime-registry.v1.json"],
    ["managed-runtime-source", "lib/vnext/native-host/codex-managed-runtime-store.ts"],
    ["research-script-only", "scripts/operational-reentry-perturbation-report.ts"],
  ]) {
    runPlanCase(name, "consumer-review", ({ write }) => write(relativePath, "changed\n"));
  }
  runPlanCase(
    "targeted-owner-plus-documentation",
    "owner-targeted",
    ({ write }) => {
      write(
        ".codex/hooks/augnes-reuse-intake-user-prompt-submit.mjs",
        "export {};\n",
      );
      write("docs/guide.md", "# Updated guide\n");
    },
    {
      ownerIds: ["codex-user-reuse-hook", "documentation"],
      phaseIds: targetedPhaseIds(...CODEX_REUSE_PHASE_IDS),
    },
  );
  for (const relativePath of [
    ".codex/hooks/augnes-reuse-intake-user-prompt-submit.mjs",
    "scripts/lib/codex-augnes-user-hook-installer-common.mjs",
    "scripts/test-codex-augnes-user-hook-migration.mjs",
    "plugins/augnes-operator/.codex-plugin/plugin.json",
    "scripts/augnes-operator-plugin-setup.mjs",
    "scripts/test-augnes-operator-plugin-setup.mjs",
  ]) {
    runPlanCase(`reuse-complete-family:${relativePath}`, "owner-targeted", ({ write }) => {
      write(relativePath, "changed\n");
    }, { phaseIds: targetedPhaseIds(...CODEX_REUSE_PHASE_IDS) });
  }
  runPlanCase("reuse-mixed-aggregate-owner", "owner-targeted", ({ write }) => {
    write("scripts/test-codex-augnes-user-hook-migration.mjs", "changed\n");
    write("scripts/test-hypothesis-cache-study.mjs", "// updated study assertion\n");
  }, { phaseIds: targetedPhaseIds("unit") });
  for (const [relativePath, expected] of [
    [".codex/hooks.json", "consumer-review"],
    [".codex/hooks/augnes-operator-pre-tool-use-policy.mjs", "consumer-review"],
    ["plugins/augnes-operator/.mcp.json", "consumer-review"],
    ["plugins/augnes-operator/mcp/companion-proxy.mjs", "consumer-review"],
    ["scripts/test-codex-companion-discovery.mjs", "consumer-review"],
    ["package.json", "full-canonical"],
    ["scripts/codex-reuse-verification-ownership.mjs", "consumer-review"],
    ["scripts/unregistered-hook-helper.mjs", "consumer-review"],
  ]) {
    runPlanCase(`reuse-escalates:${relativePath}`, expected, ({ write }) => {
      write("scripts/test-codex-augnes-user-hook-migration.mjs", "changed\n");
      write(relativePath, "changed\n");
    });
  }
  runPlanCase("targeted-owner-deletion-unproven", "consumer-review", ({ remove }) => {
    remove("scripts/test-codex-augnes-user-hook-migration.mjs");
  });
  runPlanCase("reuse-owner-rename", "consumer-review", ({ rename }) => {
    rename("scripts/test-codex-augnes-user-hook-migration.mjs", "scripts/test-augnes-operator-plugin-setup.mjs");
  });
  runPlanCase("reuse-owner-case-variant", "consumer-review", ({ write }) => {
    write("scripts/TEST-codex-augnes-user-hook-migration.mjs", "export {};\n");
  }, { seedProjectVerification: false });
  runPlanCase(
    "multi-owner-product-composition",
    "owner-targeted",
    ({ write }) => {
      write(
        "lib/vnext/runtime/project-work-initialization.ts",
        "export const initialize = true;\n",
      );
    },
    {
      ownerIds: ["multi-owner-product-composition"],
      browserPhaseIds: ["e2e-project-experience", "e2e-operator-native-host-execution", "e2e-operator-work-expectation", "e2e-golden"],
    },
  );
  runPlanCase(
    "native-host-security-credential",
    "consumer-review",
    ({ write }) => {
      write(
        "lib/vnext/native-host/credential-broker.ts",
        "export const broker = true;\n",
      );
    },
    {
      ownerIds: ["security-authority-process-isolation"],
      obligations: ["security_authority_or_process_isolation:lib/vnext/native-host/credential-broker.ts"],
    },
  );
  const changePackage = ({ write }) => write(
    "package.json", '{"private":true,"version":"1"}\n',
  );
  for (const [name, documentPath, content, checks] of [
    ["ordinary", "docs/guide.md", "# Guide\n", []],
    ["registered-readme", "README.md", "# Fixture\n\nUpdated guidance.\n", ["references"]],
    ["registered-roadmap", "docs/vnext/03_AUGNES_VNEXT_TRANSITION_ROADMAP.md", "# Roadmap\n", ["references"]],
    ["registered-policy", ".github/LOCAL_CANONICAL_VERIFICATION.md", "# Fixture policy\n\nClarified guidance.\n", ["references"]],
  ]) {
    runPlanCase(`full-owner-with-${name}-documentation`, "full-canonical", (repository) => {
      changePackage(repository);
      repository.write(documentPath, content);
    }, {
      browserPhaseIds: [...PERMANENT_BROWSER_PHASE_IDS],
      documentationChecks: checks,
      documentationPaths: [documentPath],
      preserveFullPhases: true,
    });
  }
  runPlanCase("full-composition-with-documentation", "owner-targeted", ({ write }) => {
    write("lib/vnext/runtime/project-work-initialization.ts", "export const initialize = true;\n");
    write("docs/guide.md", "# Guide\n");
  }, {
    browserPhaseIds: ["e2e-project-experience", "e2e-operator-native-host-execution", "e2e-operator-work-expectation", "e2e-golden"],
  });
  runPlanCase("full-multiple-owners-with-documentation", "full-canonical", (repository) => {
    changePackage(repository);
    repository.write("components/project-home/project-home.tsx", "export const home = true;\n");
    repository.write("docs/guide.md", "# Guide\n");
  }, {
    browserPhaseIds: [...PERMANENT_BROWSER_PHASE_IDS],
  });
  for (const [name, consumer] of [
    ["literal", 'readFileSync("docs/guide.md");\n'],
    ["dynamic", 'readFileSync("docs/" + name);\n'],
  ]) {
    for (const revision of ["base", "head"]) {
      runPlanCase(`full-owner-with-${revision}-${name}-document-consumer`, "consumer-review", (repository) => {
        if (revision === "base") {
          repository.write("lib/db.ts", consumer);
          repository.write("docs/guide.md", "# Guide\n");
          commitAll(repository.cwd, "existing document consumer");
          repository.baseSha = git(repository.cwd, ["rev-parse", "HEAD"]).trim();
        }
        repository.write("lib/db.ts", revision === "head" ? consumer : "export const broker = true;\n");
        repository.write("docs/guide.md", "# Guide\n\nChanged.\n");
      }, { productFloor: "full-canonical" });
    }
  }
  for (const [name, mutate] of [
    ["unknown-source", ({ write }) => write("lib/unknown.ts", "export {};\n")],
    ["shared-source", ({ write }) => write("package.json", '{"private":true,"version":"2"}\n')],
    ["planner-self-change", ({ write }) => write("scripts/canonical-change-planner.mjs", "export {};\n")],
    ["unproven-document-deletion", ({ remove }) => remove("docs/existing.md")],
    ["nested-instructions", ({ write }) => write("docs/AGENTS.md", "# Instructions\n")],
  ]) {
    runPlanCase(`full-owner-documentation-preserves-${name}`, name === "shared-source" ? "full-canonical" : "consumer-review", (repository) => {
      changePackage(repository);
      repository.write("docs/guide.md", "# Guide\n");
      mutate(repository);
    }, { productFloor: "full-canonical" });
  }
  if (process.platform !== "win32") {
    for (const [name, mutate] of [
      ["executable", ({ chmod }) => chmod("docs/guide.md", 0o755)],
      ["symlink", ({ remove, symlink }) => { remove("docs/guide.md"); symlink("../README.md", "docs/guide.md"); }],
    ]) {
      runPlanCase(`full-owner-with-unsafe-${name}-documentation`, "consumer-review", (repository) => {
        changePackage(repository);
        repository.write("docs/guide.md", "# Guide\n");
        mutate(repository);
      }, { productFloor: "full-canonical" });
    }
  }
  runPlanCase(
    "migration",
    "consumer-review",
    ({ write }) => {
      write("data/migrations/001.sql", "select 1;\n");
    },
    {
      ownerIds: ["schema-migration-current-data"],
      obligations: ["schema_migration_or_current_data:data/migrations/001.sql"],
    },
  );
  runPlanCase(
    "package-manifest",
    "full-canonical",
    ({ write }) => {
      write("package.json", "{\"private\":true,\"version\":\"2\"}\n");
    },
    {
      ownerIds: ["package-build-distribution"],
      fullReasons: ["package_build_distribution_foundation:package.json"],
    },
  );
  runPlanCase("nested-lockfile", "consumer-review", ({ write }) => {
    write("apps/example/package-lock.json", "{\"lockfileVersion\":3}\n");
  });
  runPlanCase("docs-to-source-rename", "consumer-review", ({ rename }) => {
    rename("docs/existing.md", "lib/existing.md");
  });
  for (const [oldPath, newPath] of [
    ["components/project-home/panel.tsx", "components/new-area/panel.tsx"],
    ["components/new-area/panel.tsx", "components/project-home/panel.tsx"],
  ]) {
    assert.equal(classifyCanonicalBrowserOwnership([{ status: "R", oldPath, newPath }]).status, "unknown");
  }
  for (const reverse of [false, true]) {
    const known = "components/blank-state/known.tsx", unknown = "components/new-area/panel.tsx";
    const [from, to] = reverse ? [unknown, known] : [known, unknown];
    runPlanCase("rename-retains-known-journey-" + reverse, "consumer-review", repo => {
      repo.write(from, "export const view = 1;\n");
      commitAll(repo.cwd, "source before rename");
      repo.baseSha = git(repo.cwd, ["rev-parse", "HEAD"]).trim();
      repo.rename(from, to);
    }, { productFloor: "owner-targeted", requiredBrowser: ["e2e-project-experience"],
      obligations: ["inspect_browser_consumers:" + unknown, "inspect_rename_consumers:" + from + "->" + to] });
  }
  results.push("browser-rename-checks-both-ends");
  runPlanCase("documentation-deletion", "consumer-review", ({ remove }) => {
    remove("docs/existing.md");
  });
  runPlanCase(
    "unknown-path",
    "consumer-review",
    ({ write }) => {
      write("docs/unknown.payload", "unknown\n");
    },
    {
      ownerIds: ["unknown-owner"],
      obligations: ["unknown_or_unmatched_owner:docs/unknown.payload"],
    },
  );
  runPlanCase(
    "planner-receipt-executor-self-change",
    "consumer-review",
    ({ write }) => {
      write("scripts/canonical-change-planner.mjs", "export const changed = true;\n");
    },
    {
      ownerIds: ["local-canonical-integrity"],
      fullReasons: [
        "local_canonical_integrity_self_change:scripts/canonical-change-planner.mjs",
      ],
    },
  );
  {
    const repo = createRepository("verifier-review");
    for (const name of plannerInputNames) {
      repo.write("scripts/" + name, readFileSync(new URL("./" + name, import.meta.url), "utf8"));
    }
    const verifier = "scripts/local-canonical-interruption-witness.mjs";
    repo.write(verifier, "export const version = 1;\n");
    repo.write("package.json", JSON.stringify({ scripts: {
      test: `node ${verifier}`,
      "audit:boundary-coverage": `node ${verifier}`,
      "web:test": "node scripts/run-web-planning.mjs test",
    } }));
    // An older policy-reader pin may lag behind a verifier-only revision.
    repo.write("scripts/local-canonical-attempts.mjs", 'export const policy = ".github/LOCAL_CANONICAL_VERIFICATION.md";\n');
    commitAll(repo.cwd, "accepted verification policy");
    const baseSha = git(repo.cwd, ["rev-parse", "HEAD"]).trim();
    const query = () => ({ cwd: repo.cwd, eventName: "pull_request", baseSha, headSha: git(repo.cwd, ["rev-parse", "HEAD"]).trim() });
    repo.write(verifier, "export const version = 2;\n");
    repo.write("scripts/fixtures/local-canonical-interruption-example.mjs", "export {};\n");
    repo.write(".github/LOCAL_CANONICAL_VERIFICATION.md", "# Updated fixture policy\n");
    commitAll(repo.cwd, "revise verifier and its fixture");
    const scope = planCanonicalChange(query());
    assert.equal(scope.plan, "consumer-review");
    assert(scope.review_obligations.includes("inspect_document_consumer:.github/LOCAL_CANONICAL_VERIFICATION.md:scripts/local-canonical-attempts.mjs"));
    assert.deepEqual(scope.browser_phase_ids, []);
    assert.deepEqual(scope.targeted_phase_ids, []);
    assert.equal(resolveVerificationPlan({ ...query(), mode: "full" }).selected_plan, "full-canonical");
    repo.write("package.json", JSON.stringify({ scripts: {
      test: `node ${verifier}`,
      start: "node app.cjs && npm run test",
    } }));
    commitAll(repo.cwd, "wire verification into a product lifecycle command");
    const lifecycleBase = git(repo.cwd, ["rev-parse", "HEAD"]).trim();
    repo.write(verifier, "export const version = 3;\n");
    commitAll(repo.cwd, "modify the verifier used by that command");
    assert.equal(planCanonicalChange({ ...query(), baseSha: lifecycleBase }).required_product_plan.plan, "full-canonical");
    for (const [name, scripts, expected] of [
      ["indirect audit", { start: "npm run audit:release", "audit:release": "npm run audit:leaf",
        "audit:leaf": `node ${verifier}` }, "full-canonical"],
      ["implicit npm lifecycle", { start: "npm t", test: "node tests.mjs", pretest: `node ${verifier}` }, "full-canonical"],
      ["independent audit cycle", { start: "node app.cjs", "web:typecheck": "tsc -p apps/web_planning/tsconfig.json --noEmit", "audit:a": "npm run audit:b",
        "audit:b": `node ${verifier} && npm run audit:a` }, "verification-review"],
      ["opaque npm dispatch", { start: "npm run \"$CHECK\"", "audit:leaf": `node ${verifier}` }, "consumer-review"],
    ]) {
      repo.write("package.json", JSON.stringify({ scripts }));
      commitAll(repo.cwd, name + " manifest");
      const base = git(repo.cwd, ["rev-parse", "HEAD"]).trim();
      repo.write(verifier, `export const name = ${JSON.stringify(name)};\n`);
      commitAll(repo.cwd, name + " source change");
      const actual = planCanonicalChange({ ...query(), baseSha: base });
      assert.equal(actual.required_product_plan?.plan ?? actual.plan, expected, name);
      if (expected === "consumer-review") {
        assert.deepEqual(actual.review_obligations, ["inspect_package_command:package.json:start"]);
        assert.deepEqual(actual.browser_phase_ids, []);
        assert.deepEqual(actual.targeted_phase_ids, []);
      }
      results.push("package-tooling-" + name);
    }
    repo.write("package.json", JSON.stringify({ scripts: {
      test: `node ${verifier}`,
      "audit:boundary-coverage": `node ${verifier}`,
      "web:test": "node scripts/run-web-planning.mjs test",
    } }));
    commitAll(repo.cwd, "restore independent package scripts");
    const mixedBase = git(repo.cwd, ["rev-parse", "HEAD"]).trim();
    repo.write(verifier, "export const version = 12;\n");
    repo.write("scripts/test-codex-augnes-user-hook-migration.mjs", "// changed hook test\n");
    commitAll(repo.cwd, "independent verifier and narrow product owner");
    const mixed = resolveVerificationPlan({ ...query(), baseSha: mixedBase, mode: "changed" });
    assert.equal(mixed.selected_plan, "verification-review");
    assert.deepEqual(mixed.required_product_plan.targeted_phase_ids,
      ["targeted-change-validator", "dependencies-root", "dependencies-nested", ...CODEX_REUSE_PHASE_IDS]);
    assert(mixed.review_obligations.includes("review_verifier_behavior:" + verifier));
    function reviewedProduct(target, obligations, overrides = {}) {
      return planCanonicalChange({ ...target, selection: {
        schema: "augnes.verification-selection.v1", base: target.baseSha, head: target.headSha,
        tree: git(repo.cwd, ["rev-parse", target.headSha + "^{tree}"]).trim(),
        checks: ["operability"], reason: "Reviewed the verifier and the affected product consumers.",
        resolved_review_obligations: obligations, ...overrides,
      } });
    }
    const mixedTarget = { ...query(), baseSha: mixedBase };
    const acceptedMixed = reviewedProduct(mixedTarget, mixed.review_obligations);
    assert.equal(acceptedMixed.plan, "owner-targeted");
    assert(mixed.required_product_plan.targeted_phase_ids.every(id => acceptedMixed.targeted_phase_ids.includes(id)));
    assert(acceptedMixed.targeted_phase_ids.includes("operability"));
    assert.deepEqual(acceptedMixed.verification_selection.resolved_review_obligations, mixed.review_obligations);
    assert.throws(() => reviewedProduct(mixedTarget, mixed.review_obligations, { tree: mixedBase }),
      { code: "invalid_verification_selection" });
    assert.throws(() => reviewedProduct(mixedTarget, ["irrelevant consumer"]),
      { code: "invalid_verification_selection" });
    results.push("reviewed-verifier-keeps-independent-registered-product-floor");
    results.push("mixed-verifier-and-product-keep-separate-obligations");
    const plannerPath = "scripts/canonical-change-planner.mjs";
    const acceptedPlanner = readFileSync(path.join(repo.cwd, plannerPath), "utf8");
    repo.write(plannerPath, acceptedPlanner.replace("review_affected_verifier_behavior", "review_from_frozen_base"));
    commitAll(repo.cwd, "install independent fixture classifier");
    const selectorBase = git(repo.cwd, ["rev-parse", "HEAD"]).trim();
    repo.write(plannerPath, 'throw new Error("candidate planner must never run in the base reader");\n');
    commitAll(repo.cwd, "candidate changes the classifier");
    const external = planCanonicalChange({ ...query(), baseSha: selectorBase });
    assert.equal(external.plan, "verification-review");
    assert.equal(external.reason, "review_from_frozen_base");
    assert.throws(() => reviewedProduct({ ...query(), baseSha: selectorBase }, external.review_obligations),
      { code: "invalid_verification_selection" }, "a sole verifier cannot confer a product workload on itself");
    const baseCheckout = path.join(temporaryRoot, "accepted-selector-checkout");
    git(repo.cwd, ["worktree", "add", "--detach", baseCheckout, selectorBase]);
    const trustedCli = spawnSync(process.execPath, [plannerPath, "--event", "pull_request",
      "--base", selectorBase, "--head", query().headSha], { cwd: baseCheckout, encoding: "utf8" });
    assert.equal(trustedCli.status, 0, trustedCli.stderr);
    assert.equal(JSON.parse(trustedCli.stdout).reason, "review_from_frozen_base");
    results.push("accepted-base-cli-with-unloadable-candidate");
    repo.write("lib/db.ts", "export const product = true;\n");
    commitAll(repo.cwd, "selector proposal also changes the product");
    const storage = planCanonicalChange({ ...query(), baseSha: selectorBase });
    assert.equal(storage.required_product_plan.plan, "full-canonical");
    assert(storage.review_obligations.includes("inspect_browser_consumers:lib/db.ts"));
    const storageTarget = { ...query(), baseSha: selectorBase };
    const acceptedStorage = reviewedProduct(storageTarget, storage.review_obligations);
    assert.equal(acceptedStorage.plan, "full-canonical");
    assert.deepEqual(acceptedStorage.browser_phase_ids, storage.required_product_plan.browser_phase_ids);
    assert.throws(() => reviewedProduct(storageTarget, storage.review_obligations.filter(id => !id.startsWith("review_verifier_behavior:"))),
      { code: "invalid_verification_selection" }, "the source review must include the changed verifier");
    repo.write(plannerPath, acceptedPlanner);
    repo.write("lib/db.ts", "export const product = true;\n");
    commitAll(repo.cwd, "include product storage");
    assert.equal(planCanonicalChange(query()).required_product_plan.plan, "full-canonical");
    repo.write("lib/policy-consumer.ts", 'export const policy = ".github/LOCAL_CANONICAL_VERIFICATION.md";\n');
    commitAll(repo.cwd, "introduce a product policy consumer");
    const productBase = git(repo.cwd, ["rev-parse", "HEAD"]).trim();
    repo.write(verifier, "export const version = 3;\n");
    repo.write(".github/LOCAL_CANONICAL_VERIFICATION.md", "# Changed policy with a product consumer\n");
    commitAll(repo.cwd, "edit verifier and product-consumed policy");
    const recordedPath = planCanonicalChange({ ...query(), baseSha: productBase });
    assert.equal(recordedPath.plan, "consumer-review");
    assert(recordedPath.review_obligations.includes("inspect_document_consumer:.github/LOCAL_CANONICAL_VERIFICATION.md:lib/policy-consumer.ts"));
    repo.write("scripts/shared-helper.mjs", 'export * from "./local-canonical-interruption-witness.mjs";\n');
    repo.write("lib/existing-consumer.ts", 'export * from "../scripts/shared-helper.mjs";\n');
    commitAll(repo.cwd, "share an existing verification module with the product");
    const sharedBase = git(repo.cwd, ["rev-parse","HEAD"]).trim();
    repo.write(verifier, "export const version = 4;\n");
    commitAll(repo.cwd, "edit only the shared verification module");
    assert.equal(planCanonicalChange({ ...query(), baseSha: sharedBase }).required_product_plan.plan, "full-canonical");
    results.push("verifier-review-from-accepted-base-and-mixed-product-full");

    // A registered check chosen for a reviewed service must still be runnable
    // if an independent verifier changes in the same PR.
    const service = "scripts/augnes-companion-service.mjs";
    const recipientTest = "scripts/test-web-planning-continuation-client.mjs";
    const guide = "docs/dependency-selection-example.md";
    const runtimeDocument = "docs/delegated.md";
    const productReader = "scripts/reader.mjs";
    const verifierReader = "scripts/local-canonical-guide-check.mjs";
    git(repo.cwd, ["checkout", "--quiet", "--detach", mixedBase]);
    repo.write(service, "export const installedService = 1;\n");
    repo.write(recipientTest, "export const example = 1;\n");
    repo.write(guide, "# Dependency selection example\n");
    repo.write(runtimeDocument, "# Service contract\n");
    repo.write(productReader, `import { readFileSync } from "node:fs";\nexport const contract = readFileSync("${runtimeDocument}", "utf8");\n`);
    repo.write(verifierReader, `import { readFileSync } from "node:fs";\nexport const example = readFileSync("${guide}", "utf8");\n`);
    commitAll(repo.cwd, "accepted independent service and guide");
    const serviceBase = git(repo.cwd, ["rev-parse", "HEAD"]).trim();
    repo.write(verifier, "export const version = 13;\n");
    repo.write(service, "export const installedService = 2;\n");
    commitAll(repo.cwd, "update the service and verification tooling");
    const serviceTarget = { ...query(), baseSha: serviceBase };
    const serviceReview = planCanonicalChange(serviceTarget);
    assert.equal(serviceReview.required_product_plan, undefined);
    assert.equal(serviceReview.review_obligations.length, 2);
    const serviceProduct = reviewedProduct(serviceTarget, serviceReview.review_obligations);
    assert.deepEqual(serviceProduct.targeted_phase_ids, targetedPhaseIds("operability"));
    assert.deepEqual(serviceProduct.verification_selection.resolved_review_obligations, serviceReview.review_obligations);
    assert.throws(() => reviewedProduct(serviceTarget, serviceReview.review_obligations.slice(1)),
      { code: "invalid_verification_selection" });
    repo.write(recipientTest, "export const example = 2;\n");
    commitAll(repo.cwd, "add a check with an independently reviewable registry selection");
    const recipientTarget = { ...query(), baseSha: serviceBase };
    const combinedReview = planCanonicalChange(recipientTarget);
    assert(combinedReview.review_obligations.includes("select_registered_recipient_checks:" + recipientTest));
    const combinedProduct = reviewedProduct(recipientTarget, combinedReview.review_obligations);
    assert(combinedProduct.targeted_phase_ids.includes("operability"));
    assert(combinedProduct.targeted_phase_ids.includes("web-succession-browser"));
    git(repo.cwd, ["restore", "--source", serviceBase, "--", service, recipientTest]);
    repo.write(guide, "# Dependency selection example\n\nClarified the example.\n");
    commitAll(repo.cwd, "only verifier and explanatory documentation differ");
    const guideTarget = { ...query(), baseSha: serviceBase };
    const guideReview = planCanonicalChange(guideTarget);
    assert(guideReview.review_obligations.includes(`inspect_document_consumer:${guide}:${verifierReader}`));
    assert.throws(() => reviewedProduct(guideTarget, guideReview.review_obligations),
      { code: "invalid_verification_selection" });
    git(repo.cwd, ["restore", "--source", serviceBase, "--", guide]);
    repo.write(runtimeDocument, "# Service contract\n\nUpdated runtime input.\n");
    commitAll(repo.cwd, "change a consumed Markdown input and the independent verifier");
    const documentTarget = { ...query(), baseSha: serviceBase };
    const documentReview = planCanonicalChange(documentTarget);
    assert(documentReview.review_obligations.includes(`inspect_document_consumer:${runtimeDocument}:${productReader}`));
    const documentProduct = reviewedProduct(documentTarget, documentReview.review_obligations);
    assert.deepEqual(documentProduct.targeted_phase_ids, targetedPhaseIds("operability"));

    const manifestPath = "scripts/local-canonical-change-owners.v1.json";
    const adoptedManifest = readFileSync(path.join(repo.cwd, manifestPath), "utf8");
    const oldManifest = JSON.parse(adoptedManifest);
    delete oldManifest.environment_policy;
    repo.write(manifestPath, JSON.stringify(oldManifest));
    commitAll(repo.cwd, "base predating the host policy");
    const legacyBase = git(repo.cwd, ["rev-parse", "HEAD"]).trim();
    repo.write(manifestPath, adoptedManifest);
    repo.write(verifier, "export const version = 14;\n");
    repo.write(service, "export const installedService = 3;\n");
    commitAll(repo.cwd, "propose the policy and service changes together");
    const adoptionTarget = { ...query(), baseSha: legacyBase };
    const priorPolicy = planCanonicalChange(adoptionTarget);
    assert.equal(priorPolicy.environment_policy, undefined);
    assert.throws(() => reviewedProduct(adoptionTarget, priorPolicy.review_obligations),
      { code: "invalid_verification_selection" });
    results.push("verifier-with-reviewed-service-documents-and-pre-adoption");
  }
  for (const relativePath of [
    "scripts/local-canonical-integration-base.mjs",
    "scripts/local-canonical-checkout-ownership.mjs",
    "scripts/local-process-ownership.mjs",
  ]) {
    runPlanCase(`verification-admission-owner-self-change:${relativePath}`, "consumer-review",
      ({ write }) => write(relativePath, "export const changed = true;\n"), {
        ownerIds: ["local-canonical-integrity"],
        fullReasons: [`local_canonical_integrity_self_change:${relativePath}`],
      });
  }
  if (process.platform === "win32") {
    results.push("AGENTS-mode-change:posix_mode_unavailable_on_windows_ntfs");
    results.push("executable-mode-change:posix_mode_unavailable_on_windows_ntfs");
    results.push("symlink:windows_symlink_privilege_unavailable");
  } else {
    runPlanCase("project-verification-backslash-alias", "consumer-review", ({ write }) => {
      write("scripts\\project-experience-hydration-boundary-v1.mjs", "export {};\n");
    });
    runPlanCase("project-verification-executable-mode", "consumer-review", ({ chmod }) => {
      chmod(projectExperienceVerificationPaths[0], 0o755);
    });
    runPlanCase("AGENTS-mode-change", "consumer-review", ({ chmod }) => {
      chmod("AGENTS.md", 0o755);
    });
    runPlanCase("executable-mode-change", "consumer-review", ({ chmod }) => {
      chmod("README.md", 0o755);
    });
    runPlanCase("symlink", "consumer-review", ({ symlink }) => {
      symlink("README.md", "docs/readme-link.md");
    });
  }

  const malformedRepo = createRepository("malformed-sha");
  assert.throws(
    () =>
      planCanonicalChange({
        eventName: "pull_request",
        baseSha: "missing",
        headSha: malformedRepo.baseSha,
        cwd: malformedRepo.cwd,
      }),
    /base SHA must be exactly 40/u,
  );
  assert.throws(
    () =>
      planCanonicalChange({
        eventName: "pull_request",
        baseSha: malformedRepo.baseSha,
        headSha: "0".repeat(40),
        cwd: malformedRepo.cwd,
      }),
    /git cat-file failed/u,
  );
  assert.throws(
    () => parseNameStatus(Buffer.from("X\0path\0", "utf8")),
    /unsupported canonical diff status/u,
  );
  assert.throws(
    () => parseNameStatus(Buffer.from("M\0path", "utf8")),
    /not NUL terminated/u,
  );
  assert.throws(
    () => parseNameStatus(Buffer.from("M\0../escape\0", "utf8")),
    /path escapes the repository/u,
  );
  results.push("malformed-or-missing-base-head");

  assert.throws(() => planCanonicalChange({
    eventName: "push",
    baseSha: "",
    headSha: malformedRepo.baseSha,
    cwd: malformedRepo.cwd,
  }), /base SHA/u);
  results.push("push-requires-exact-base-and-head");
  assert.deepEqual(selectCanonicalBrowserPhasesForChanges([{ oldPath: null, newPath: "scripts/browser-validate-operator-work-expectation-v1.mjs" }]), ["e2e-operator-work-expectation"]);
  const splitOwners = classifyCanonicalBrowserOwnership([
    { oldPath: null, newPath: "lib/vnext/native-host/credential-broker.ts" },
    { oldPath: "README.md", newPath: "README.md" },
  ]);
  assert.deepEqual(splitOwners.unassigned_paths, ["README.md"]);
  assert.deepEqual(splitOwners.phase_ids, ["e2e-operator-native-host-execution"]);
  const actionHelper = "scripts/operator-work-expectation-browser-actions-v1.mjs";
  const actionJourneys = ["e2e-operator-native-host-execution", "e2e-operator-work-expectation"];
  assert.deepEqual(selectCanonicalBrowserPhasesForChanges([{ newPath: actionHelper }]), actionJourneys);
  runPlanCase("expectation-actions-keep-their-three-consumers", "owner-targeted", ({ write }) => {
    write(actionHelper, "export const helper = true;\n");
  }, { phaseIds: targetedPhaseIds("authority", ...actionJourneys), browserPhaseIds: actionJourneys });
  assert.deepEqual(selectCanonicalBrowserPhasesForChanges([{ newPath: "unclassified/expectation-source.ts" }]), []);
  assert.equal(PERMANENT_BROWSER_PHASE_IDS.length, 7);


  assert.deepEqual(
    selectCanonicalBrowserPhasesForChanges([
      { oldPath: null, newPath: "components/project-home/project-home.tsx" },
    ]),
    ["e2e-project-experience"],
  );
  assert.deepEqual(
    selectCanonicalBrowserPhasesForChanges([
      { oldPath: null, newPath: "lib/vnext/native-host-run-receipt.ts" },
    ]),
    ["e2e-operator-native-host-execution"],
  );
  assert.deepEqual(
    selectCanonicalBrowserPhasesForChanges([
      { oldPath: null, newPath: "lib/vnext/recovery-validator.ts" },
    ]),
    ["e2e-continuity"],
  );
  assert.deepEqual(
    selectCanonicalBrowserPhasesForChanges([
      { oldPath: null, newPath: "lib/vnext/runtime/project-work-initialization.ts" },
    ]),
    [
      "e2e-project-experience",
      "e2e-operator-native-host-execution",
      "e2e-operator-work-expectation",
      "e2e-golden",
    ],
  );
  assert.deepEqual(
    selectCanonicalBrowserPhasesForChanges([
      { oldPath: null, newPath: "scripts/canonical-child-runner.mjs" },
    ]),
    PERMANENT_BROWSER_PHASE_IDS,
  );
  assert.deepEqual(
    classifyCanonicalBrowserOwnership([
      { oldPath: null, newPath: "components/project-home/project-home.tsx" },
    ]),
    { status: "owned", phase_ids: ["e2e-project-experience"] },
  );
  assert.equal(
    classifyCanonicalBrowserOwnership([
      { oldPath: null, newPath: "lib/vnext/runtime/project-work-initialization.ts" },
    ]).status,
    "composition",
  );
  assert.equal(
    classifyCanonicalBrowserOwnership([
      { oldPath: null, newPath: "unclassified/behavior-owner.ts" },
    ]).status,
    "unknown",
  );
  assert.deepEqual(
    selectCanonicalBrowserPhasesForChanges([
      { oldPath: null, newPath: "unclassified/behavior-owner.ts" },
    ]),
    [],
  );
  assert.throws(
    () => selectCanonicalBrowserPhasesForChanges([]),
    /requires changed paths/u,
  );
  results.push("permanent-browser-owner-selection");

  const ownerManifest = JSON.parse(
    readFileSync(
      new URL("./local-canonical-change-owners.v1.json", import.meta.url),
      "utf8",
    ),
  );
  assert.equal(validateChangeOwnerManifest(ownerManifest), true);
  const malformedOwnerManifest = structuredClone(ownerManifest);
  malformedOwnerManifest.targeted_phase_order.push("caller-selected-command");
  malformedOwnerManifest.targeted_owners[0].phase_ids = [
    "caller-selected-command",
  ];
  assert.throws(
    () => validateChangeOwnerManifest(malformedOwnerManifest),
    /targeted phase order is invalid/u,
  );
  const duplicateOwnerManifest = structuredClone(ownerManifest);
  duplicateOwnerManifest.high_risk_owners[0].id =
    duplicateOwnerManifest.targeted_owners[0].id;
  assert.throws(
    () => validateChangeOwnerManifest(duplicateOwnerManifest),
    /duplicate canonical owner id/u,
  );
  results.push("owner-manifest-fail-closed");
  const aliasedLiteralManifest = structuredClone(ownerManifest);
  aliasedLiteralManifest.targeted_owners[0].path_rules.literal_exact_paths = [
    "scripts/../scripts/project-experience-hydration-boundary-v1.mjs",
  ];
  assert.throws(() => validateChangeOwnerManifest(aliasedLiteralManifest),
    /literal exact path is not normalized/u);
  const duplicateLiteralManifest = structuredClone(ownerManifest);
  duplicateLiteralManifest.targeted_owners[1].path_rules.literal_exact_paths.push(
    "scripts/browser-validate-project-experience-v1.mjs",
  );
  assert.throws(() => validateChangeOwnerManifest(duplicateLiteralManifest),
    /duplicate canonical targeted exact path/u);
  results.push("literal-owner-manifest-fail-closed");
  for (const reference of [
    { path: "apps/web_planning/AGENTS.md", targets: ["docs/vnext/03_AUGNES_VNEXT_TRANSITION_ROADMAP.md"], scope: "Not a prose reference" },
    { path: "apps/web_planning/README.md", targets: ["docs/unregistered.md"], scope: "Outside this owner" },
    { blobs: { "scripts/reader.mjs": "unreviewed" }, targets: ["docs/vnext/03_AUGNES_VNEXT_TRANSITION_ROADMAP.md"], scope: "Invalid blob" },
    { path: "apps/web_planning/README.md", blobs: {}, targets: ["docs/vnext/03_AUGNES_VNEXT_TRANSITION_ROADMAP.md"], scope: "Conflicting reference forms" },
  ]) {
    const invalid = structuredClone(ownerManifest);
    invalid.documentation_owners.find((owner) => owner.id === "active-authority-documentation").reference_consumers = [reference];
    assert.throws(() => validateChangeOwnerManifest(invalid), /invalid documentation reference consumer contract/u);
  }
  results.push("reference-consumer-registration-is-target-bound");
  const invalidModificationScope = structuredClone(ownerManifest);
  invalidModificationScope.documentation_owners.find(owner => owner.id === "continuation-operational-documentation").modification_only = false;
  assert.throws(() => validateChangeOwnerManifest(invalidModificationScope), /invalid documentation owner contract/u);
  results.push("continuation-modification-scope-cannot-expand");

  runRegisteredReferenceConsumerCases();
  runIncomingReferenceCases();
  runDocumentationValidatorCases();
  runMarkdownAnchorBoundaryCases();
  runCanonicalRevisionReaderCases();
  runCanonicalRevisionPathEncodingCases();
  runRepositoryIsolationCase();

  printResult("pass");
} catch (error) {
  if (comparison?.markdown) printResult("fail");
  throw error;
} finally {
  rmSync(temporaryRoot, { recursive: true, force: true });
}

function printResult(status) {
  console.log(
    JSON.stringify(
      {
        test: "canonical-change-planner",
        status,
        cases: results,
        ...(status === "pass" ? { fail_closed: true, documentation_validation: true } : {}),
        ...(comparison ? { comparison_base: comparison.base, comparisons, markdown_case_comparison: comparison.markdown } : {}),
      },
      null,
      2,
    ),
  );
}

function runEnvironmentRoutingCases() {
  const repo = createRepository("dependency-environment");
  const common = "lib/temporal-interpretation/context.ts";
  const service = "scripts/augnes-companion-service.mjs";
  const packageFile = "apps/web_planning/package-lock.json";
  const manifest = "scripts/local-canonical-change-owners.v1.json";
  repo.write(packageFile, '{"name":"web-planning","lockfileVersion":3,"packages":{}}\n');
  repo.write(common, "export const limit = 4;\n");
  repo.write(service, 'export const job = "service";\n');
  commitAll(repo.cwd, "portable and installed consumers");
  const beforePolicy = git(repo.cwd, ["rev-parse", "HEAD"]).trim();
  repo.write(manifest, readFileSync(new URL("./local-canonical-change-owners.v1.json", import.meta.url), "utf8"));
  commitAll(repo.cwd, "accepted routing policy");
  const baseSha = git(repo.cwd, ["rev-parse", "HEAD"]).trim();
  const adoption = planCanonicalChange({ cwd: repo.cwd, eventName: "pull_request", baseSha: beforePolicy, headSha: baseSha });
  assert.equal(adoption.environment_policy, undefined, "the candidate cannot activate its own rule");
  const decision = (mode, headSha, selection = null, requirement = null) => {
    const plan = resolveVerificationPlan({ mode, baseSha, headSha, selection, cwd: repo.cwd });
    return routeRegisteredMac({ mode, plan, baseSha, headSha, requirement, cwd: repo.cwd, platform: "darwin" });
  };
  const scoped = (mode, headSha, selection, requirement) => {
    const plan = resolveVerificationPlan({ mode, baseSha, headSha, selection, cwd: repo.cwd });
    const definitions = buildPhasePlan({ mode, selectedPlan: plan.selected_plan, baseSha, headSha, selection: plan.verification_selection,
      browserPhaseIds: plan.planner_browser_phase_ids, targetedPhaseIds: plan.planner_targeted_phase_ids });
    return macScopedPhaseDefinitions(definitions, requirement).map(row => row.id);
  };
  const need = { changed_path: service, observation: "Observe the installed launchd job recover after exit", checks: ["operability"] };
  repo.write(common, "export const limit = 8;\n");
  commitAll(repo.cwd, "common logic change");
  const portable = git(repo.cwd, ["rev-parse", "HEAD"]).trim();
  for (const mode of ["changed", "full"]) {
    const routed = decision(mode, portable);
    assert.equal(routed.status, "use_applicable_environment_evidence");
    assert.equal(routed.valid_deciding_evidence, false);
    assert.deepEqual(routed.executed_phases, []);
    assert(routed.required_phases.includes("authority"));
    assert.throws(() => decision(mode, portable, null, need), { code: "invalid_mac_dependency" });
  }
  repo.write(service, 'export const job = "changed-service";\n');
  commitAll(repo.cwd, "also changes the installed service");
  const mixed = git(repo.cwd, ["rev-parse", "HEAD"]).trim();
  const unresolved = decision("full", mixed, null, need);
  assert.equal(unresolved.status, "review_required");
  assert(unresolved.review_obligations.some(reason => reason.includes(service)));
  const selection = { schema: "augnes.verification-selection.v1", base: baseSha, head: mixed,
    tree: git(repo.cwd, ["rev-parse", "HEAD^{tree}"]).trim(), reason: "Exercise service recovery and the common interpretation checks",
    checks: ["operability"], resolved_review_obligations: unresolved.review_obligations };
  const focused = decision("changed", mixed, selection, need);
  assert.equal(focused.status, "use_focused_mac_evidence");
  assert.deepEqual(focused.mac_requirement, need);
  assert.deepEqual(focused.other_checks, ["typecheck", "authority"]);
  assert.deepEqual(focused.executed_phases, []);
  assert.equal(focused.mac_scope_only, true);
  assert.deepEqual(scoped("changed", mixed, selection, focused.mac_requirement),
    ["targeted-change-validator", ...OWNER_TARGETED_DEPENDENCY_PHASE_IDS, "operability"]);
  const reviewedFull = decision("full", mixed, selection, need);
  assert.equal(reviewedFull.status, "use_focused_mac_evidence");
  assert.equal(reviewedFull.selected_plan, "full-canonical");
  assert(PERMANENT_BROWSER_PHASE_IDS.every(id => reviewedFull.other_checks.includes(id)));
  assert.deepEqual(scoped("full", mixed, selection, reviewedFull.mac_requirement), [...OWNER_TARGETED_DEPENDENCY_PHASE_IDS, "operability"]);
  const browser = { ...need, checks: ["e2e-continuity"] };
  assert.deepEqual(scoped("full", mixed, selection, decision("full", mixed, selection, browser).mac_requirement),
    [...OWNER_TARGETED_DEPENDENCY_PHASE_IDS, "e2e-continuity"]);
  for (const checks of [[], ["*"], ["dependencies-root"], ["operability", "operability"]]) {
    assert.throws(() => decision("changed", mixed, selection, { ...need, checks }), { code: "invalid_mac_dependency" });
  }
  // An actually Mac-only changed scope passes to the existing Mac admission gates.
  repo.write(common, "export const limit = 4;\n");
  commitAll(repo.cwd, "only the service differs from the accepted base");
  const native = git(repo.cwd, ["rev-parse", "HEAD"]).trim();
  const nativeReview = decision("changed", native);
  const nativeSelection = { ...selection, head: native, tree: git(repo.cwd, ["rev-parse", "HEAD^{tree}"]).trim(),
    resolved_review_obligations: nativeReview.review_obligations };
  assert.deepEqual(decision("changed", native, nativeSelection, need), { mac_requirement: need });
  assert.equal(decision("changed", native, nativeSelection).status, "use_applicable_environment_evidence");
  git(repo.cwd, ["checkout", "--quiet", "--detach", baseSha]);
  repo.write(packageFile, JSON.stringify({ name: "web-planning", lockfileVersion: 3,
    packages: { "node_modules/native-fixture": { version: "1.0.0", optional: true, os: ["darwin"] } } }));
  commitAll(repo.cwd, "Darwin-specific optional dependency in web planning");
  const packageHead = git(repo.cwd, ["rev-parse", "HEAD"]).trim();
  const installOnly = { changed_path: packageFile, observation: "Observe installation of the Darwin optional dependency",
    checks: ["dependencies-web-planning"] };
  const packageReview = decision("full", packageHead);
  const packageSelection = packageReview.status === "review_required" ? { ...selection, head:packageHead,
    tree:git(repo.cwd, ["rev-parse","HEAD^{tree}"]).trim(), resolved_review_obligations:packageReview.review_obligations,
    reason:"Review the native dependency install and its registered package checks" } : null;
  const installRoute = decision("full", packageHead, packageSelection, installOnly);
  assert.equal(installRoute.mac_scope_only, true);
  assert.deepEqual(scoped("full", packageHead, packageSelection, installRoute.mac_requirement), ["dependencies-web-planning"]);
  assert(installRoute.other_checks.includes("build"));
  for (const id of ["dependencies-root", "targeted-change-validator"]) {
    assert.throws(() => decision("full", packageHead, packageSelection, { ...installOnly, checks: [id] }), { code: "invalid_mac_dependency" });
  }
  results.push("dependency-based-portable-native-mixed-full-and-legacy-routes");
}

function runDocumentationScopeCases() {
  for (const eventName of ["pull_request", "push"]) {
    const repo = createRepository(`linked-prose-${eventName}`, false);
    repo.write("README.md", "# Fixture\n\n[Contract](docs/delegated.md)\n");
    repo.write("docs/delegated.md", "# Contract\n\nOriginal explanation.\n");
    commitAll(repo.cwd, "existing documentation delegation");
    const baseSha = git(repo.cwd, ["rev-parse", "HEAD"]).trim();
    repo.write("docs/delegated.md", "# Contract\n\nReworded explanation.\n");
    commitAll(repo.cwd, "prose only");
    const headSha = git(repo.cwd, ["rev-parse", "HEAD"]).trim();
    const request = { eventName, cwd: repo.cwd, baseSha, headSha };
    const plan = planCanonicalChange(request);
    assert.equal(plan.plan, "documentation-only", `${eventName}: policy links do not delegate authority`);
    assert.equal(plan.event, eventName);
    assert.deepEqual(plan.browser_phase_ids, []);
    assert.deepEqual(plan.documentation_checks, []);
    assert.equal(validateCanonicalDocumentationChange(request).status, "pass");
    results.push(`linked-authority-prose-without-runtime-consumer:${eventName}`);

    repo.write("scripts/reader.mjs", 'readFileSync("docs/delegated.md");\n');
    commitAll(repo.cwd, "actual executable consumer");
    const consumedBase = git(repo.cwd, ["rev-parse", "HEAD"]).trim();
    repo.write("docs/delegated.md", "# Contract\n\nChanged executable input.\n");
    commitAll(repo.cwd, "executable input change");
    const consumed = planCanonicalChange({ ...request, baseSha: consumedBase, headSha: git(repo.cwd, ["rev-parse", "HEAD"]).trim() });
    assert.equal(consumed.plan, "consumer-review");
    assert.deepEqual(consumed.review_obligations, ["inspect_document_consumer:docs/delegated.md:scripts/reader.mjs"]);
    results.push(`linked-authority-executable-consumer-retained:${eventName}`);
  }
  const sources = {
    "AGENTS.md": "# Freely edited instructions\nsmall, durable repository constitution for Augnes\n[Verification](.github/LOCAL_CANONICAL_VERIFICATION.md)\n",
    "README.md": "# Freely edited entry\n" + ["quick", "changed", "full", "receipt"].map(command => `npm run verify:local:${command}`).join("\n"),
    ".github/pull_request_template.md": "# Different review layout\n[Policy](https://github.com/hynk-studio/augnes/blob/main/.github/LOCAL_CANONICAL_VERIFICATION.md)\n" + "Useful review context.\n".repeat(45),
  };
  assert.doesNotThrow(() => assertVerificationDocumentation(sources));
  assert.throws(() => assertVerificationDocumentation({ "README.md": sources["README.md"].replace("verify:local:changed", "verify:local:guessed") }), /missing documented executable command/u);
  assert.throws(() => assertVerificationDocumentation({ "AGENTS.md": sources["AGENTS.md"].replace(".github/LOCAL_CANONICAL_VERIFICATION.md", "docs/retired.md") }), /delegate verification/u);
  assert.throws(() => assertVerificationDocumentation({ "AGENTS.md": sources["AGENTS.md"].replace("small, durable repository constitution for Augnes", "unidentified repository") }), /instruction marker/u);
  results.push("prose-and-layout-free-executable-documentation-interfaces-retained");
}

function runAuditedDocumentationReaderCases() {
  const proofReader = "scripts/local-canonical-prospective-requalification.mjs";
  const webReader = "scripts/web-planning-need-request-checks.mjs";
  const webGuide = "apps/web_planning/README.md";
  const policy = ".github/LOCAL_CANONICAL_VERIFICATION.md";
  const repo = createRepository("audited-documentation-readers", false);
  for (const reader of [proofReader, webReader]) {
    repo.write(reader, readFileSync(new URL("../" + reader, import.meta.url)));
  }
  repo.write(webGuide, "# Web contract\n");
  commitAll(repo.cwd, "retain the actual proof and Web documentation readers");

  function check(name, edit, expected, reason) {
    const baseSha = git(repo.cwd, ["rev-parse", "HEAD"]).trim();
    edit();
    commitAll(repo.cwd, name);
    const headSha = git(repo.cwd, ["rev-parse", "HEAD"]).trim();
    const query = { eventName: "pull_request", cwd: repo.cwd, baseSha, headSha };
    const plan = planCanonicalChange(query);
    if (comparison) recordComparison(name, query, plan);
    assert.equal(plan.plan, expected, name);
    assert.deepEqual(plan.review_obligations ?? [], reason ? [reason] : [], name);
    assert.deepEqual(plan.full_reasons, [], name);
    if (!reason) assert.deepEqual(plan.browser_phase_ids, [], name);
    results.push(name);
  }

  check("audited-readers-allow-root-documentation-edits", () => {
    repo.write("AGENTS.md", "# Instructions\nUpdated review guidance.\n");
    repo.write("README.md", "# Product\nUpdated introduction.\n");
    repo.write(policy, "# Policy\nUpdated verification guidance.\n");
  }, "operating-policy-only");
  check("same-reader-consumes-the-nested-web-contract", () => {
    repo.write(webGuide, "# Web contract\nChanged integration input.\n");
  }, "consumer-review", `inspect_document_consumer:${webGuide}:${webReader}`);

  repo.write(proofReader, 'export const parsePolicy = file => readFileSync(file, "utf8").split("\\n");\n');
  commitAll(repo.cwd, "a previously audited source now interprets the instructions");
  check("changed-reader-at-the-same-path-needs-review", () => {
    repo.write("AGENTS.md", "# Instructions\nChanged interpreted text.\n");
  }, "consumer-review", `inspect_document_consumer:AGENTS.md:${proofReader}`);

  repo.remove(proofReader);
  repo.symlink(path.posix.basename(webReader), proofReader);
  commitAll(repo.cwd, "the audited path is now a symlink");
  check("audited-reader-must-remain-a-regular-blob", () => {
    repo.write("AGENTS.md", "# Instructions\nUpdated again.\n");
  }, "consumer-review", `inspect_document_consumer:AGENTS.md:${proofReader}`);
}

function recordComparison(name, query, candidate) {
  const summarize = (plan, buildPhases) => ({
    plan: plan.plan,
    phases: ["consumer-review", "verification-review"].includes(plan.plan) ? [] : buildPhases({
      mode: "changed", selectedPlan: plan.plan, baseSha: query.baseSha, headSha: query.headSha,
      browserPhaseIds: plan.browser_phase_ids, targetedPhaseIds: plan.targeted_phase_ids,
    }).map(phase => phase.id),
    owners: plan.owner_ids,
    targeted_phases: plan.targeted_phase_ids,
    browser_phases: plan.browser_phase_ids,
    full_reasons: plan.full_reasons,
  });
  comparisons.push({
    name, base: query.baseSha, head: query.headSha,
    old: summarize(comparison.plan(query), comparison.phases),
    new: summarize(candidate, buildPhasePlan),
  });
}

function runPlanCase(name, expectedPlan, mutate, expected = {}) {
  const repository = createRepository(name, expected.seedProjectVerification ?? true);
  mutate(repository);
  commitAll(repository.cwd, `case: ${name}`);
  const headSha = git(repository.cwd, ["rev-parse", "HEAD"]).trim();
  const query = {
    eventName: "pull_request",
    baseSha: repository.baseSha,
    headSha,
    cwd: repository.cwd,
  };
  const plan = planCanonicalChange(query);
  if (comparison && ["docs-only", "README-only", "AGENTS.md", "AGENTS-plus-documentation", "AGENTS-plus-verification-policy", "pure-doc-deletion", "pure-doc-rename", "documentation-deletion", "targeted-owner-plus-documentation", "planner-receipt-executor-self-change"].includes(name)) {
    recordComparison(name, query, plan);
  }
  assert.equal(plan.plan, expectedPlan, name);
  if (expectedPlan === "consumer-review") {
    assert(plan.review_obligations.length > 0, name);
    assert.deepEqual(plan.browser_phase_ids, [], name);
    assert.deepEqual(plan.targeted_phase_ids, [], name);
  }
  if (expected.obligations) assert.deepEqual(plan.review_obligations, expected.obligations, name);
  if (expected.requiredBrowser) assert.deepEqual(plan.required_product_plan.browser_phase_ids, expected.requiredBrowser, name);
  if (expected.productFloor) assert.equal(plan.required_product_plan?.plan ?? plan.plan, expected.productFloor, name);
  if (expected.reason) assert.equal(plan.reason, expected.reason, name);
  if (expected.ownerIds) {
    assert.deepEqual(plan.owner_ids, expected.ownerIds, `${name}:owners`);
  }
  if (expected.phaseIds) {
    assert.deepEqual(
      plan.targeted_phase_ids,
      expected.phaseIds,
      `${name}:phases`,
    );
  }
  if (expected.fullReasons) {
    assert.deepEqual(
      plan.full_reasons,
      expected.fullReasons,
      `${name}:full-reasons`,
    );
  }
  if (expected.browserPhaseIds) {
    assert.deepEqual(
      plan.browser_phase_ids,
      expected.browserPhaseIds,
      `${name}:browser-phases`,
    );
  }
  if (expected.documentationChecks) assert.deepEqual(plan.documentation_checks, expected.documentationChecks, `${name}:documentation-checks`);
  if (expected.documentationPaths) {
    assert.equal(plan.documentation_review_required, true, `${name}:documentation-review`);
    assert.deepEqual(plan.documentation_responsibilities.flatMap(item => item.paths), expected.documentationPaths, `${name}:documentation-paths`);
  }
  if (expected.preserveFullPhases) {
    const core = ["dependencies-root", "dependencies-nested", "dependencies-web-planning", "typecheck", "build", "unit", "authority", "integration", "operability"];
    for (const mode of ["changed", "full"]) {
      const resolved = resolveVerificationPlan({ mode, baseSha: repository.baseSha, headSha, planner: () => plan });
      assert.equal(resolved.selected_plan, "full-canonical", `${name}:${mode}:full-core`);
      const browsers = mode === "full" ? [...PERMANENT_BROWSER_PHASE_IDS] : expected.browserPhaseIds;
      assert.deepEqual(resolved.planner_browser_phase_ids, browsers, `${name}:${mode}:browsers`);
      const phases = buildPhasePlan({ mode, selectedPlan: resolved.selected_plan, baseSha: repository.baseSha, headSha,
        browserPhaseIds: resolved.planner_browser_phase_ids, targetedPhaseIds: resolved.planner_targeted_phase_ids });
      assert.deepEqual(phases.map(phase => phase.id), [...core, ...browsers], `${name}:${mode}:complete-phases`);
    }
  }
  if (expectedPlan === "operating-policy-only") {
    assert.equal(plan.reason, "documentation_responsibilities", name);
    assert.deepEqual(plan.full_reasons, [], name);
    assert.deepEqual(plan.browser_phase_ids, [], name);
  }
  results.push(name);
}

function createRepository(name, seedProjectVerification = true) {
  const seed = repositorySeed(seedProjectVerification);
  const cwd = path.join(temporaryRoot, name);
  // Copy all Git storage as ordinary files: each case owns its index, refs,
  // configuration and objects, including subsequent real Git mutations.
  cpSync(seed.cwd, cwd, { recursive: true, force: false, errorOnExist: true });
  return {
    cwd,
    baseSha: seed.baseSha,
    write: (relativePath, content) => write(cwd, relativePath, content),
    remove: (relativePath) => unlinkSync(path.join(cwd, relativePath)),
    rename: (from, to) => {
      mkdirSync(path.dirname(path.join(cwd, to)), { recursive: true });
      git(cwd, ["mv", from, to]);
    },
    chmod: (relativePath, mode) => chmodSync(path.join(cwd, relativePath), mode),
    symlink: (target, relativePath) => {
      mkdirSync(path.dirname(path.join(cwd, relativePath)), { recursive: true });
      symlinkSync(target, path.join(cwd, relativePath));
    },
  };
}

function repositorySeed(seedProjectVerification) {
  if (repositorySeeds.has(seedProjectVerification)) return repositorySeeds.get(seedProjectVerification);
  const cwd = path.join(temporaryRoot, "repository-seeds", String(seedProjectVerification));
  mkdirSync(cwd, { recursive: true });
  git(cwd, ["init", "--quiet"]);
  git(cwd, ["config", "user.email", "local-canonical@example.invalid"]);
  git(cwd, ["config", "user.name", "Canonical Tests"]);
  write(cwd, "README.md", "# Fixture\n");
  write(cwd, "AGENTS.md", "# Instructions\n");
  write(cwd, "apps/augnes_apps/AGENTS.md", "# AGENTS.md\nThe nested README.md describes the nested app.\n");
  write(cwd, "plugins/augnes-operator/skills/augnes-guidebrief-handoff/SKILL.md", "AGENTS.md remains the root operating contract.\n");
  write(cwd, "docs/existing.md", "# Existing\n");
  write(cwd, ".github/LOCAL_CANONICAL_VERIFICATION.md", "# Fixture policy\n");
  write(cwd, "docs/verification/VERIFICATION_OWNERSHIP_AUDIT.md", "# Supporting analysis\n\nAn explanatory historical record.\n");
  write(cwd, "package.json", "{\"private\":true}\n");
  for (const relativePath of seedProjectVerification ? projectExperienceVerificationPaths : []) {
    write(cwd, relativePath, "export const baseline = true;\n");
  }
  if (seedProjectVerification) {
    write(
      cwd,
      "scripts/test-codex-augnes-user-hook-migration.mjs",
      "export const baseline = true;\n",
    );
  }
  commitAll(cwd, "base");
  const baseSha = git(cwd, ["rev-parse", "HEAD"]).trim();
  const seed = { cwd, baseSha };
  repositorySeeds.set(seedProjectVerification, seed);
  return seed;
}

function runRepositoryIsolationCase() {
  const left = createRepository("fixture-isolation-left");
  const right = createRepository("fixture-isolation-right");
  const withVerification = repositorySeed(true);
  const withoutVerification = repositorySeed(false);
  const baselinePaths = (seed) => git(seed.cwd, ["ls-tree", "-r", "--name-only", seed.baseSha]).trim().split("\n");
  const extraPaths = [
    ...projectExperienceVerificationPaths,
    "scripts/test-codex-augnes-user-hook-migration.mjs",
  ].sort();
  assert.deepEqual(baselinePaths(withVerification),
    [...baselinePaths(withoutVerification), ...extraPaths].sort());
  for (const relativePath of extraPaths) {
    assert.equal(readFileSync(path.join(withVerification.cwd, relativePath), "utf8"), "export const baseline = true;\n");
  }

  const fileIdentities = new Set();
  const snapshot = (cwd, checkStorage = false) => {
    const entries = [];
    const visit = (relativePath) => {
      const target = path.join(cwd, relativePath);
      const stat = lstatSync(target);
      assert.ok(stat.isDirectory() || stat.isFile(), `real fixture storage: ${target}`);
      if (stat.isFile() && checkStorage) {
        assert.equal(stat.nlink, 1, `no hard links: ${target}`);
        const identity = `${stat.dev}:${stat.ino}`;
        assert.ok(!fileIdentities.has(identity), `independent files: ${target}`);
        fileIdentities.add(identity);
      }
      entries.push({
        path: relativePath, mode: stat.mode,
        bytes: stat.isFile() ? readFileSync(target).toString("base64") : null,
      });
      if (stat.isDirectory()) {
        for (const name of readdirSync(target).sort()) visit(path.join(relativePath, name));
      }
    };
    visit("");
    assert.ok(lstatSync(path.join(cwd, ".git")).isDirectory());
    assert.ok(!entries.some(entry => entry.path === path.join(".git", "objects", "info", "alternates")));
    return entries;
  };
  const leftBefore = snapshot(left.cwd, true);
  const rightBefore = snapshot(right.cwd, true);
  const seedBefore = snapshot(withVerification.cwd, true);
  const otherSeedBefore = snapshot(withoutVerification.cwd, true);
  assert.deepEqual(leftBefore, seedBefore, "copied baseline bytes and modes");
  assert.deepEqual(rightBefore, seedBefore, "second copied baseline bytes and modes");
  assert.equal(git(left.cwd, ["rev-parse", "HEAD"]).trim(), withVerification.baseSha);
  assert.equal(right.baseSha, withVerification.baseSha);

  git(left.cwd, ["config", "--local", "fixture.isolation", "left"]);
  git(left.cwd, ["checkout", "--quiet", "-b", "fixture-isolation"]);
  left.write("README.md", "# Changed in left only\n");
  left.write("isolation.txt", "Independent object and working tree\n");
  commitAll(left.cwd, "isolation mutation");
  assert.notEqual(git(left.cwd, ["rev-parse", "HEAD"]).trim(), left.baseSha);
  left.write("README.md", "# Staged after the independent commit\n");
  git(left.cwd, ["add", "README.md"]);
  const leftAfter = snapshot(left.cwd);
  for (const relativePath of ["README.md", ".git/config", ".git/index", ".git/HEAD"]) {
    const key = relativePath.split("/").join(path.sep);
    assert.notDeepEqual(leftAfter.find(entry => entry.path === key),
      leftBefore.find(entry => entry.path === key), `mutation reached ${relativePath}`);
  }
  assert.ok(leftAfter.some(entry => entry.path === path.join(".git", "refs", "heads", "fixture-isolation")));
  assert.deepEqual(snapshot(right.cwd), rightBefore, "other case unchanged");
  assert.deepEqual(snapshot(withVerification.cwd), seedBefore, "full seed unchanged");
  assert.deepEqual(snapshot(withoutVerification.cwd), otherSeedBefore, "minimal seed unchanged");
  results.push("repository-seed-flavors-and-copy-isolation");
}

function runCanonicalRevisionReaderCases() {
  const repository = createRepository("exact-revision-reader", false);
  const literal = process.platform === "win32" ? "docs/literal[1].md" : "docs/literal[1]*?.md";
  const unusual = process.platform === "win32" ? "docs/line name.md" : "docs/line\nname.md";
  repository.write(literal, "# Literal\n\nBefore.\n");
  repository.write(unusual, "# Newline path\n");
  repository.write("docs/empty.md", "");
  repository.write("docs/binary.bin", Buffer.from([0, 255, 10, 1]));
  repository.write("docs/executable.md", "# Executable\n");
  repository.chmod("docs/executable.md", 0o755);
  repository.write("docs/directory.md/child.txt", "directory child\n");
  if (process.platform !== "win32") repository.symlink("existing.md", "docs/link.md");
  commitAll(repository.cwd, "reader old revision");
  const before = git(repository.cwd, ["rev-parse", "HEAD"]).trim();
  repository.write(literal, "# Literal\n\nAfter.\n");
  repository.remove("docs/empty.md");
  commitAll(repository.cwd, "reader new revision");
  const after = git(repository.cwd, ["rev-parse", "HEAD"]).trim();
  const reader = createCanonicalRevisionReader(repository.cwd);
  const files = [literal, unusual, "docs/binary.bin", "docs/executable.md", "docs/directory.md",
    ...(process.platform === "win32" ? [] : ["docs/link.md"])];
  reader.prefetch([before, after].flatMap(revision => files.map(file => ({ revision, file }))));
  for (const revision of [before, after]) {
    for (const file of files) {
      assert.equal(reader.read(revision, file), git(repository.cwd, ["show", `${revision}:${file}`]),
        `exact bytes/presentation: ${revision}:${file}`);
      const actual = reader.tree(revision).get(file);
      const expected = git(repository.cwd, ["--literal-pathspecs", "ls-tree", "-l", "-z", revision, "--", file]);
      assert.equal(expected.slice(0, 6), actual.mode);
      assert.ok(expected.includes(` ${actual.type} ${actual.oid} `));
      assert.ok(expected.endsWith(`\t${file}\0`));
    }
  }
  assert.equal(reader.read(before, "docs/empty.md"), "");
  const binary = Buffer.from([0, 255, 10, 1]);
  assert.deepEqual(reader.readBytes(before, "docs/binary.bin"), binary);
  const callerBytes = reader.readBytes(before, "docs/binary.bin");
  callerBytes.fill(0);
  assert.deepEqual(reader.readBytes(before, "docs/binary.bin"), binary, "binary reads cannot mutate the shared cache");
  assert.throws(() => reader.readBytes(before, "docs/binary.bin", 3), /bounded input size/u);
  assert.throws(() => reader.read(after, "docs/empty.md"), /git show failed/u);
  assert.equal(reader.tree(after).has("docs/literal1x.md"), false, "no pathspec expansion");
  assert.throws(() => reader.tree("HEAD"), /exact SHA/u);
  assert.throws(() => reader.tree("f".repeat(40)), /git ls-tree failed/u);
  const other = createRepository("exact-revision-other-repository", false);
  assert.throws(() => createCanonicalRevisionReader(other.cwd).read(after, literal), /git ls-tree failed/u);
  results.push("revision-reader-real-git-bytes-modes-literal-paths-both-revisions-and-repositories");

  const objects = [reader.tree(before).get(literal), reader.tree(after).get(literal)];
  const raw = spawnSync("git", ["cat-file", "--batch"], {
    cwd: repository.cwd, input: objects.map(entry => entry.oid + "\n").join(""),
    timeout: 30_000, maxBuffer: 8 * 1024 * 1024,
  });
  assert.equal(raw.status, 0, raw.stderr.toString());
  assert.ifError(raw.error);
  assert.deepEqual(parseCanonicalBlobBatch(raw.stdout, objects).map(bytes => bytes.toString()),
    objects.map(entry => git(repository.cwd, ["show", entry.oid])));
  const corrupt = Buffer.from(raw.stdout);
  corrupt[corrupt.indexOf(10) + 1] ^= 1;
  for (const [output, requested] of [
    [raw.stdout, [...objects].reverse()],
    [raw.stdout, [{ ...objects[0], type: "tree" }, objects[1]]],
    [raw.stdout, [{ ...objects[0], size: objects[0].size + 1 }, objects[1]]],
    [raw.stdout, [{ ...objects[0], size: 8 * 1024 * 1024 + 1 }, objects[1]]],
    [raw.stdout, [objects[0], objects[0]]],
    [raw.stdout.subarray(0, 20), objects],
    [raw.stdout.subarray(0, raw.stdout.length - 2), objects],
    [Buffer.concat([raw.stdout, Buffer.from("\n")]), objects],
    [Buffer.from(`${objects[0].oid} missing\n`), objects],
    [corrupt, objects],
  ]) assert.throws(() => parseCanonicalBlobBatch(output, requested), /canonical blob batch/u);
  results.push("revision-reader-real-batch-identity-content-framing-and-bound-refusals");

  // Cross both batching limits with real objects. Oversize content stays a
  // bounded read refusal; prefetch does not hide it or return a partial value.
  const many = Array.from({ length: 129 }, (_, i) => `bounded/file-${i}.txt`);
  for (const [i, file] of many.entries()) repository.write(file, `distinct object ${i}\n`);
  repository.write("bounded/large-a.txt", "a".repeat(4 * 1024 * 1024 + 1));
  repository.write("bounded/large-b.txt", "b".repeat(4 * 1024 * 1024 + 1));
  repository.write("bounded/oversize.txt", "x".repeat(8 * 1024 * 1024 + 1));
  commitAll(repository.cwd, "reader batch bounds");
  const bounded = git(repository.cwd, ["rev-parse", "HEAD"]).trim();
  const boundedReader = createCanonicalRevisionReader(repository.cwd);
  boundedReader.prefetch([...many, "bounded/large-a.txt", "bounded/large-b.txt", "bounded/oversize.txt"]
    .map(file => ({ revision: bounded, file })));
  for (const [i, file] of many.entries()) assert.equal(boundedReader.read(bounded, file), `distinct object ${i}\n`);
  for (const letter of ["a", "b"]) {
    assert.equal(boundedReader.read(bounded, `bounded/large-${letter}.txt`), letter.repeat(4 * 1024 * 1024 + 1));
  }
  assert.throws(() => boundedReader.read(bounded, "bounded/oversize.txt"), /bounded input size/u);
  assert.throws(() => boundedReader.read(bounded, many[0], 1), /bounded input size/u);
  results.push("revision-reader-real-git-batch-count-byte-and-per-read-bounds");

  const admission = createRepository("revision-reader-public-admission", false);
  admission.write("docs/existing.md", "# Existing\n\n[Directory](.)\n[Self](#existing)\n");
  commitAll(admission.cwd, "valid documentation admission");
  const headSha = git(admission.cwd, ["rev-parse", "HEAD"]).trim();
  const request = { cwd: admission.cwd, baseSha: admission.baseSha, headSha };
  assert.equal(planCanonicalChange({ ...request, eventName: "pull_request" }).plan, "documentation-only");
  assert.equal(validateCanonicalDocumentationChange(request).status, "pass");
  // A prior success in this process must not supply a later public admission.
  unlinkSync(path.join(admission.cwd, ".git", "objects", headSha.slice(0, 2), headSha.slice(2)));
  assert.throws(() => planCanonicalChange({ ...request, eventName: "pull_request" }), /git cat-file failed/u);
  assert.throws(() => validateCanonicalDocumentationChange(request), /git cat-file failed/u);
  results.push("revision-reader-public-calls-readmit-and-validator-replans");
}

function runCanonicalRevisionPathEncodingCases() {
  const repository = createRepository("revision-reader-path-encoding", false);
  const files = ["docs/replacement-\uFFFD.md", "docs/雪.md"];
  for (const file of files) repository.write(file, "# Unicode\n\nBefore.\n");
  commitAll(repository.cwd, "valid Unicode paths");
  const before = git(repository.cwd, ["rev-parse", "HEAD"]).trim();
  for (const file of files) repository.write(file, "# Unicode\n\nAfter.\n");
  commitAll(repository.cwd, "valid Unicode changes");
  const after = git(repository.cwd, ["rev-parse", "HEAD"]).trim();
  const reader = createCanonicalRevisionReader(repository.cwd);
  for (const revision of [before, after]) {
    for (const file of files) {
      assert.equal(reader.read(revision, file), git(repository.cwd, ["show", `${revision}:${file}`]));
      assert.equal(reader.tree(revision).get(file).mode, "100644");
    }
  }
  const valid = { cwd: repository.cwd, baseSha: before, headSha: after };
  const plan = planCanonicalChange({ ...valid, eventName: "pull_request" });
  assert.equal(plan.plan, "documentation-only");
  assert.deepEqual([...plan.changed_paths].sort(), [...files].sort());
  assert.equal(validateCanonicalDocumentationChange(valid).status, "pass");
  results.push("revision-reader-valid-replacement-character-and-Unicode-public-operations");

  if (process.platform !== "win32") {
    // Write an actual Git index entry with raw filename bytes. This avoids
    // depending on whether the host filesystem accepts that filename.
    const rawPath = Buffer.from("646f63732f61ff2e6d64", "hex");
    const replacement = "docs/a\uFFFD.md";
    assert.notDeepEqual(rawPath, Buffer.from(replacement));
    const oid = git(repository.cwd, ["rev-parse", `${after}:${files[0]}`]).trim();
    const indexed = spawnSync("git", ["update-index", "-z", "--index-info"], {
      cwd: repository.cwd, timeout: 30_000, maxBuffer: 8 * 1024 * 1024,
      input: Buffer.concat([Buffer.from(`100644 ${oid}\t`), rawPath, Buffer.from([0])]),
    });
    assert.ifError(indexed.error);
    assert.equal(indexed.status, 0, indexed.stderr.toString());
    git(repository.cwd, ["commit", "--quiet", "-m", "raw non-UTF-8 Git path"]);
    const invalid = git(repository.cwd, ["rev-parse", "HEAD"]).trim();
    const listing = spawnSync("git", ["ls-tree", "-r", "-z", invalid], {
      cwd: repository.cwd, timeout: 30_000, maxBuffer: 8 * 1024 * 1024,
    });
    assert.ifError(listing.error);
    assert.equal(listing.status, 0, listing.stderr.toString());
    assert(listing.stdout.includes(Buffer.concat([Buffer.from("\t"), rawPath, Buffer.from([0])])));
    assert.throws(() => git(repository.cwd, ["show", `${invalid}:${replacement}`]), /git show .* failed/u);
    const refusal = /non-UTF-8 path bytes/u;
    assert.throws(() => reader.read(invalid, replacement), refusal);
    assert.throws(() => reader.tree(invalid), refusal, "no partially decoded tree was cached");
    assert.equal(reader.read(after, files[0]), "# Unicode\n\nAfter.\n");
    for (const [baseSha, headSha, label] of [[after, invalid, "head"], [invalid, after, "base"]]) {
      const request = { cwd: repository.cwd, baseSha, headSha };
      assert.throws(() => planCanonicalChange({ ...request, eventName: "pull_request" }), refusal);
      assert.throws(() => validateCanonicalDocumentationChange(request), refusal);
      results.push(`revision-reader-invalid-UTF-8-${label}-public-operations-refuse`);
    }
  }
}

function runDocumentationValidatorCases() {
  const valid = createRepository("docs-validator-valid");
  valid.write(
    "docs/existing.md",
    "# Existing\n\n[Section](#details)\n\n## Details\n\n[README](../README.md#fixture)\n",
  );
  commitAll(valid.cwd, "valid docs");
  let headSha = git(valid.cwd, ["rev-parse", "HEAD"]).trim();
  const validResult = validateCanonicalDocumentationChange({
    baseSha: valid.baseSha,
    headSha,
    cwd: valid.cwd,
  });
  assert.equal(validResult.status, "pass");
  assert.equal(validResult.relative_links_checked, 1);
  assert.equal(validResult.local_anchors_checked, 2);
  results.push("documentation-links-and-anchors");

  const missingLink = createRepository("docs-validator-missing-link");
  missingLink.write("docs/existing.md", "# Existing\n\n[Missing](missing.md)\n");
  commitAll(missingLink.cwd, "missing link");
  headSha = git(missingLink.cwd, ["rev-parse", "HEAD"]).trim();
  assert.throws(
    () =>
      validateCanonicalDocumentationChange({
        baseSha: missingLink.baseSha,
        headSha,
        cwd: missingLink.cwd,
      }),
    /unresolved relative Markdown link/u,
  );
  results.push("documentation-missing-link-refused");

  const missingAnchor = createRepository("docs-validator-missing-anchor");
  missingAnchor.write("docs/existing.md", "# Existing\n\n[Missing](#absent)\n");
  commitAll(missingAnchor.cwd, "missing anchor");
  headSha = git(missingAnchor.cwd, ["rev-parse", "HEAD"]).trim();
  assert.throws(
    () =>
      validateCanonicalDocumentationChange({
        baseSha: missingAnchor.baseSha,
        headSha,
        cwd: missingAnchor.cwd,
      }),
    /unresolved local Markdown anchor/u,
  );
  results.push("documentation-missing-anchor-refused");

  const privatePath = createRepository("docs-validator-private-path");
  privatePath.write("docs/existing.md", "# Existing\n\n/Users/private/project\n");
  commitAll(privatePath.cwd, "private path");
  headSha = git(privatePath.cwd, ["rev-parse", "HEAD"]).trim();
  assert.throws(
    () =>
      validateCanonicalDocumentationChange({
        baseSha: privatePath.baseSha,
        headSha,
        cwd: privatePath.cwd,
      }),
    /private absolute filesystem path/u,
  );
  results.push("documentation-private-path-refused");

  const operatingPolicy = createRepository("operating-policy-validator-valid");
  operatingPolicy.write(
    "AGENTS.md",
    "# Instructions\n\nThe small, durable repository constitution for Augnes.\n[Verification](.github/LOCAL_CANONICAL_VERIFICATION.md)\n[Repository guide](README.md#fixture)\n",
  );
  commitAll(operatingPolicy.cwd, "valid operating policy");
  headSha = git(operatingPolicy.cwd, ["rev-parse", "HEAD"]).trim();
  const operatingPolicyResult = validateCanonicalOperatingPolicyChange({
    baseSha: operatingPolicy.baseSha,
    headSha,
    cwd: operatingPolicy.cwd,
  });
  assert.equal(operatingPolicyResult.status, "pass");
  assert.equal(operatingPolicyResult.plan, "operating-policy-only");
  assert.equal(operatingPolicyResult.markdown_files_checked, 1);
  results.push("operating-policy-links-and-anchors");

  const ownerTargeted = createRepository("owner-targeted-validator-valid");
  ownerTargeted.write(
    "scripts/test-codex-augnes-user-hook-migration.mjs",
    "export const updated = true;\n",
  );
  commitAll(ownerTargeted.cwd, "valid owner-targeted change");
  headSha = git(ownerTargeted.cwd, ["rev-parse", "HEAD"]).trim();
  const ownerTargetedResult = validateCanonicalOwnerTargetedChange({
    baseSha: ownerTargeted.baseSha,
    headSha,
    cwd: ownerTargeted.cwd,
  });
  assert.equal(ownerTargetedResult.status, "pass");
  assert.equal(ownerTargetedResult.plan, "owner-targeted");
  assert.deepEqual(ownerTargetedResult.owner_ids, [
    "codex-user-reuse-hook",
  ]);
  assert.deepEqual(
    ownerTargetedResult.targeted_phase_ids,
    targetedPhaseIds(...CODEX_REUSE_PHASE_IDS),
  );
  results.push("owner-targeted-exact-plan-validator");
}

function runRegisteredReferenceConsumerCases() {
  const roadmap = "docs/vnext/03_AUGNES_VNEXT_TRANSITION_ROADMAP.md";
  const readme = "apps/web_planning/README.md";
  const incoming = `[Hosted closeout](../../${roadmap}#hosted-closeout)\n`;
  function fixture(name, seed = () => {}) {
    const repo = createRepository(`registered-reference-${name}`, false);
    repo.write(roadmap, "# Roadmap\n\n## Hosted closeout\n");
    repo.write(readme, incoming);
    seed(repo);
    commitAll(repo.cwd, "existing consumers");
    repo.baseSha = git(repo.cwd, ["rev-parse", "HEAD"]).trim();
    repo.write(roadmap, "# Roadmap\n\n## Hosted closeout\n\nCompleted bounded implementation.\n");
    return repo;
  }
  function proposed(repo) {
    commitAll(repo.cwd, "roadmap correction");
    return { cwd: repo.cwd, baseSha: repo.baseSha,
      headSha: git(repo.cwd, ["rev-parse", "HEAD"]).trim() };
  }
  const regular = proposed(fixture("regular-readme"));
  const accepted = validateCanonicalOperatingPolicyChange(regular);
  assert.equal(accepted.status, "pass");
  assert.equal(accepted.incoming_references_checked, 1);
  assert.deepEqual(accepted.owner_ids, ["active-authority-documentation"]);
  results.push("registered-regular-readme-reference-retains-static-validation");

  const broken = fixture("removed-anchor");
  broken.write(roadmap, "# Roadmap\n\n## Renamed closeout\n");
  const brokenTree = proposed(broken);
  // A worktree repair cannot rescue the exact proposed tree.
  broken.write(roadmap, "# Roadmap\n\n## Hosted closeout\n");
  assert.throws(() => validateCanonicalOperatingPolicyChange(brokenTree), /unresolved local Markdown anchor/u);
  results.push("registered-readme-incoming-anchor-uses-exact-tree");

  for (const [name, consumer, content] of [
    ["executable-reader", "scripts/unknown-roadmap-reader.mjs", `readFileSync("${roadmap}");\n`],
    ["other-readme", "apps/unknown/README.md", incoming],
    ["instruction", "apps/web_planning/AGENTS.md", incoming],
    ["dynamic-reader", "scripts/dynamic-roadmap-reader.mjs", 'readFileSync("docs/vnext/" + requestedName);\n'],
    ["package", "package.json", JSON.stringify({ files: ["docs/vnext/**"] })],
  ]) {
    const repo = fixture(name, (value) => value.write(consumer, content));
    const plan = planCanonicalChange({ eventName: "pull_request", ...proposed(repo) });
    assert.equal(plan.plan, "consumer-review", name);
    assert.ok(plan.review_obligations.includes(`inspect_document_consumer:${roadmap}:${consumer}`), name);
    results.push(`registered-reference-preserves-${name}-refusal`);
  }
  if (process.platform !== "win32") {
    for (const [mode, seed] of [
      ["executable", (repo) => repo.chmod(readme, 0o755)],
      ["symlink", (repo) => { repo.remove(readme); repo.symlink(`../../${roadmap}`, readme); }],
    ]) {
      const unsafe = fixture(`${mode}-readme`, seed);
      const plan = planCanonicalChange({ eventName: "pull_request", ...proposed(unsafe) });
      assert.equal(plan.plan, "consumer-review");
      assert.ok(plan.review_obligations.includes(`inspect_document_consumer:${roadmap}:${readme}`));
      results.push(`registered-readme-${mode}-mode-refused`);
    }
  }
  const otherTarget = "docs/vnext/04_AUGNES_VNEXT_EVALUATION_AND_MATURITY.md";
  const other = fixture("other-authority-target", (repo) => {
    repo.write(otherTarget, "# Evaluation\n");
    repo.write(readme, `[Evaluation](../../${otherTarget})\n`);
  });
  other.write(otherTarget, "# Updated evaluation\n");
  const otherPlan = planCanonicalChange({ eventName: "pull_request", ...proposed(other) });
  assert.equal(otherPlan.plan, "consumer-review");
  assert.ok(otherPlan.review_obligations.includes(`inspect_document_consumer:${otherTarget}:${readme}`));
  results.push("registered-reference-does-not-admit-other-authority-targets");
  const changed = fixture("readme-edit");
  changed.write(readme, incoming + "Changed Web contract.\n");
  const changedPlan = planCanonicalChange({ eventName: "pull_request", ...proposed(changed) });
  assert.equal(changedPlan.plan, "operating-policy-only");
  assert.deepEqual(changedPlan.owner_ids, ["active-authority-documentation", "continuation-operational-documentation"]);
  results.push("readme-edit-requires-its-separate-contract-registration");
  const removed = fixture("roadmap-disposition");
  removed.remove(roadmap);
  assert.equal(planCanonicalChange({ eventName: "pull_request", ...proposed(removed) }).plan, "consumer-review");
  results.push("registered-reference-does-not-admit-authority-disposition");
}

function runSameNameMarkdownConsumerCases() {
  const web = "apps/web_planning/README.md";
  const skill = "plugins/augnes-workflow-cost/skills/stationary-retry-work/SKILL.md";
  const bundled = "assets/workflow-cost-v1/README.md";
  const repo = createRepository("same-name-markdown-unrelated", false);
  repo.write(web, "# Web planning\n");
  repo.write(skill, `Read the bundled [method README](${bundled}).\n`);
  repo.write(path.posix.join(path.posix.dirname(skill), bundled), "# Bundled method\n");
  commitAll(repo.cwd, "same-name references baseline");
  const baseSha = git(repo.cwd, ["rev-parse", "HEAD"]).trim();
  repo.write(web, "# Web planning\n\nClarified existing guidance.\n");
  commitAll(repo.cwd, "Web guidance only");
  const headSha = git(repo.cwd, ["rev-parse", "HEAD"]).trim();
  const plan = planCanonicalChange({ eventName: "pull_request", cwd: repo.cwd, baseSha, headSha });
  assert.equal(plan.plan, "operating-policy-only", JSON.stringify({
    case: "same-name-markdown-unrelated", plan: plan.plan, full_reasons: plan.full_reasons,
  }));
  assert.equal(validateCanonicalOperatingPolicyChange({ cwd: repo.cwd, baseSha, headSha }).status, "pass");
  results.push("same-name-markdown-unrelated");
  const bundledPath = path.posix.join(path.posix.dirname(skill), bundled);
  repo.write(bundledPath, "# Bundled method\n\nREADME.md is the readable entry.\n\n[Readable Markdown](README.md)\n");
  commitAll(repo.cwd, "retain another unresolved consumer");
  const ambiguousBase = git(repo.cwd, ["rev-parse", "HEAD"]).trim();
  repo.write(web, "# Web planning\n\nAnother guidance clarification.\n");
  commitAll(repo.cwd, "clarify with residual consumer");
  const ambiguous = planCanonicalChange({ eventName: "pull_request", cwd: repo.cwd,
    baseSha: ambiguousBase, headSha: git(repo.cwd, ["rev-parse", "HEAD"]).trim() });
  assert.equal(ambiguous.plan, "consumer-review");
  assert.deepEqual(ambiguous.review_obligations, [`inspect_document_consumer:${web}:${bundledPath}`]);
  results.push("same-name-markdown-unrelated-skill-does-not-hide-bundled-bare-mention");

  // Distinct basenames let one exact-tree comparison assert every edge without
  // repeating repository setup and planning for each syntax variant. Keep the
  // real README/skill comparison above separate, including its whole-plan result.
  const cases = [];
  function addCase(name, describe) {
    const filename = `${name}.md`;
    const web = `docs/same-name/${filename}`;
    const directory = `docs/same-name/${name}`;
    const consumer = `${directory}/AGENTS.md`;
    const local = `assets/method/${filename}`;
    const other = `${directory}/${local}`;
    const safe = `[method](${local})`;
    const genuine = `[required](../${filename})`;
    cases.push({ name, web, consumer, other,
      ...describe({ name, filename, web, directory, consumer, local, other, safe, genuine }) });
  }
  addCase("generic-relative", ({ safe }) => ({ text: safe, safe: true }));
  addCase("dot-relative", ({ local }) => ({ text: `[method](./${local})`, safe: true }));
  addCase("parent-relative", ({ name, local }) => ({ text: `[method](../${name}/${local})`, safe: true }));
  addCase("repeated-safe", ({ safe }) => ({ text: `${safe} and ${safe}\n${safe}`, safe: true }));
  addCase("front-matter-safe-body", ({ safe }) => ({ text: `---\nname: example\n---\n${safe}`, safe: true }));
  addCase("context-three-space-paragraph", ({ safe }) => ({ text: "   " + safe, safe: true }));
  addCase("context-normal-ordered-list", ({ safe }) => ({ text: "1. Read material.\n   " + safe, safe: true }));
  addCase("prose-dash-before-spaced-link", ({ safe }) => ({ text: "Read the policy -     " + safe + ".", safe: true }));
  addCase("prose-number-before-spaced-link", ({ safe }) => ({ text: "See item 1.     " + safe, safe: true }));
  addCase("context-four-space-list-padding", ({ safe }) => ({ text: "-    " + safe, safe: true }));
  addCase("context-one-space-tab-code", ({ safe }) => ({ text: " \t" + safe }));
  addCase("context-two-space-tab-code", ({ safe }) => ({ text: "  \t" + safe }));
  addCase("context-three-space-tab-code", ({ safe }) => ({ text: "   \t" + safe }));
  addCase("context-bullet-code", ({ safe }) => ({ text: "-     " + safe }));
  addCase("context-ordered-code", ({ safe }) => ({ text: "1.     " + safe }));
  addCase("context-bullet-tab-code", ({ safe }) => ({ text: "-\t\t" + safe }));
  addCase("context-nested-list-code", ({ safe }) => ({ text: "- -     " + safe }));
  addCase("context-prefix-fence", ({ safe }) => ({ text: "---\n```\n---\n" + safe }));
  addCase("context-prefix-html-open", ({ safe }) => ({ text: "---\n<!--\n---\n" + safe }));
  addCase("context-base-only-list-code", ({ safe, consumer }) => ({ text: "-     " + safe,
    mutate: value => value.write(consumer, safe + "\n") }));
  addCase("context-head-only-mixed-code", ({ safe, consumer }) => ({ text: safe,
    mutate: value => value.write(consumer, " \t" + safe + "\n") }));
  addCase("context-base-only-prefix-fence", ({ safe, consumer }) => ({ text: "---\n```\n---\n" + safe,
    mutate: value => value.write(consumer, safe + "\n") }));
  addCase("context-head-only-prefix-html-open", ({ safe, consumer }) => ({ text: safe,
    mutate: value => value.write(consumer, "---\n<!--\n---\n" + safe + "\n") }));
  addCase("genuine-relative", ({ genuine }) => ({ text: genuine }));
  addCase("genuine-full-path", ({ web }) => ({ text: `Read ${web}.` }));
  addCase("genuine-full-path-link", ({ web }) => ({ text: `[Web](../../../${web})` }));
  addCase("mixed-genuine", ({ safe, genuine }) => ({ text: `${safe} and ${genuine}` }));
  addCase("mixed-bare-same-line", ({ safe, filename }) => ({ text: `${safe} then read ${filename}.` }));
  addCase("mixed-bare-next-line", ({ safe, filename }) => ({ text: `${safe}\nRead ${filename}.` }));
  addCase("bare-before-safe", ({ safe, filename }) => ({ text: `Read ${filename} then ${safe}.` }));
  addCase("label-mention", ({ filename, local }) => ({ text: `[${filename}](${local})` }));
  addCase("mixed-reference-style", ({ safe, local }) => ({ text: `${safe}\n[method][ref]\n\n[ref]: ${local}` }));
  addCase("mixed-url", ({ safe, filename }) => ({ text: `${safe} and [other](https://example.invalid/${filename})` }));
  addCase("encoded-path", ({ filename }) => ({ text: `[method](assets/%6dethod/${filename})` }));
  addCase("query", ({ safe, local }) => ({ text: `${safe}\n[method](${local}?mode=raw)` }));
  addCase("fragment", ({ safe, local }) => ({ text: `${safe}\n[method](${local}#unknown)` }));
  addCase("title-mention", ({ local, filename }) => ({ text: `[method](${local} "${filename}")` }));
  addCase("escaped-markdown", ({ safe }) => ({ text: `\\${safe}` }));
  addCase("inline-code", ({ safe }) => ({ text: "`" + safe + "`" }));
  addCase("inline-math", ({ safe }) => ({ text: "$" + safe + "$" }));
  addCase("math-with-spaces", ({ safe }) => ({ text: "$ " + safe + " $" }));
  addCase("link-shaped-url", ({ safe }) => ({ text: "https://example.invalid/" + safe }));
  addCase("fenced-code", ({ safe }) => ({ text: "~~~markdown\n" + safe + "\n~~~" }));
  addCase("indented-code", ({ safe }) => ({ text: "    " + safe }));
  addCase("html", ({ safe }) => ({ text: `<!-- ${safe} -->` }));
  addCase("nested-link", ({ safe }) => ({ text: `[outer ${safe}](missing)` }));
  addCase("front-matter-mention", ({ safe }) => ({ text: `---\ndescription: ${safe}\n---\n${safe}` }));
  addCase("untracked-target", ({ safe, other }) => ({ text: safe,
    seed: value => value.remove(other), dirty: value => value.write(other, "# Worktree rescue\n") }));
  addCase("wrong-case-target", ({ filename }) => ({ text: `[method](assets/METHOD/${filename})` }));
  addCase("escape-root", ({ filename }) => ({ text: `[method](../../../../${filename})` }));
  addCase("unproven-traversal", ({ local }) => ({ text: `[method](missing/../${local})` }));
  addCase("base-only-genuine", ({ safe, genuine, consumer }) => ({ text: genuine,
    mutate: value => value.write(consumer, safe + "\n") }));
  addCase("head-only-genuine", ({ safe, genuine, consumer }) => ({ text: safe,
    mutate: value => value.write(consumer, genuine + "\n") }));
  addCase("base-only-missing-target", ({ safe, other }) => ({ text: safe,
    seed: value => value.remove(other), mutate: value => value.write(other, "# Method\n") }));
  addCase("head-only-missing-target", ({ safe, other }) => ({ text: safe,
    mutate: value => value.remove(other) }));
  addCase("worktree-cannot-rewrite-consumer", ({ safe, genuine, consumer }) => ({ text: genuine,
    dirty: value => value.write(consumer, safe + "\n") }));
  if (process.platform !== "win32") {
    addCase("executable-consumer", ({ safe, consumer }) => ({ text: safe,
      seed: value => value.chmod(consumer, 0o755) }));
    addCase("executable-target", ({ safe, other }) => ({ text: safe,
      seed: value => value.chmod(other, 0o755) }));
    addCase("symlink-target", ({ safe, other, filename }) => ({ text: safe,
      seed: value => { value.remove(other); value.symlink(`../../../${filename}`, other); } }));
    addCase("symlink-traversal", ({ local, directory }) => ({ text: `[method](alias/../${local})`,
      seed: value => value.symlink("..", `${directory}/alias`) }));
  }
  const value = createRepository("same-name-generic", false);
  for (const item of cases) {
    value.write(item.web, "# Document\n");
    value.write(item.other, "# Method\n");
    value.write(item.consumer, item.text + "\n");
    item.seed?.(value);
  }
  commitAll(value.cwd, "consumer baselines");
  const base = git(value.cwd, ["rev-parse", "HEAD"]).trim();
  for (const item of cases) {
    value.write(item.web, "# Document\n\nClarified guidance.\n");
    item.mutate?.(value);
  }
  commitAll(value.cwd, "proposed guidance");
  const head = git(value.cwd, ["rev-parse", "HEAD"]).trim();
  for (const item of cases) item.dirty?.(value);
  const query = { eventName: "pull_request", cwd: value.cwd, baseSha: base, headSha: head };
  const actual = planCanonicalChange(query);
  const observations = cases.map(item => ({ item, after: observeMarkdownCase(actual, item) }));
  if (comparison) recordMarkdownComparison(query, observations, actual.plan);
  assert.equal(actual.plan, "consumer-review", "mixed safe and unresolved references require review");
  for (const { item, after } of observations) {
    assert.equal(after.review_obligation, !item.safe, item.name);
    assert.equal(after.ordinary, !!item.safe, item.name);
    results.push(`same-name-markdown-${item.name}`);
  }
}

function observeMarkdownCase(plan, item) {
  const obligations = plan?.review_obligations;
  const responsibilities = plan?.documentation_responsibilities;
  const strings = array => Array.isArray(array) && array.every(value => typeof value === "string");
  const ordinary = Array.isArray(responsibilities) && responsibilities.every(entry => strings(entry?.paths) && typeof entry.responsibility === "string")
    ? responsibilities.some(entry => entry.paths.includes(item.web) && entry.responsibility === "ordinary") : null;
  const obligation = strings(obligations) ? obligations.includes(`inspect_document_consumer:${item.web}:${item.consumer}`) : null;
  return { review_obligation: obligation, ordinary };
}

function recordMarkdownComparison(query, observations, candidatePlan) {
  let baseline;
  let baselineError;
  try { baseline = comparison.plan(query); }
  catch (error) { baselineError = String(error); }
  const groups = { new_failure: [], persistent_failure: [], recovered: [], still_passing: [], not_comparable: [], unobserved: [] };
  const rows = observations.map(({ item, after }) => {
    const id = `same-name-markdown-${item.name}`;
    const expected = { review_obligation: !item.safe, ordinary: !!item.safe };
    const before = observeMarkdownCase(baseline, item);
    // Historical planners can lack per-document obligations. A missing field
    // supplies no negative observation, even when the overall plan is known.
    const status = side => side.review_obligation === null || side.ordinary === null ? null
      : side.review_obligation === expected.review_obligation && side.ordinary === expected.ordinary;
    const previous = status(before);
    const current = status(after);
    let group = "not_comparable";
    if (baselineError) group = "unobserved";
    else if (previous !== null && current !== null) {
      if (previous) group = current ? "still_passing" : "new_failure";
      else group = current ? "recovered" : "persistent_failure";
    }
    groups[group].push(id);
    return { id, target: item.web, consumer: item.consumer, expected, before, after };
  });
  const [baseTree, headTree] = git(query.cwd, ["rev-parse", `${query.baseSha}^{tree}`, `${query.headSha}^{tree}`]).trim().split("\n");
  comparison.markdown = {
    sources: comparison.sources,
    fixture: { base: query.baseSha, head: query.headSha, base_tree: baseTree, head_tree: headTree,
      event: query.eventName, platform: process.platform, node: process.version },
    before_plan: baseline?.plan ?? null, after_plan: candidatePlan,
    ...(baselineError ? { before_error: baselineError } : {}), groups, rows,
  };
}

function runContinuationDocumentationCases() {
  const native = "docs/DATABASE_ACCESS_LIFECYCLE.md";
  const web = "apps/web_planning/README.md";
  const roadmap = "docs/vnext/03_AUGNES_VNEXT_TRANSITION_ROADMAP.md";
  function fixture(name, seed = () => {}) {
    const repo = createRepository(`continuation-docs-${name}`, false);
    repo.write(native, "# Database lifecycle\n\n## Preservation\n");
    repo.write(web, `# Web planning\n\n## History\n\n[Native preservation](../../${native}#preservation)\n`);
    repo.write("README.md", `# Entry\n\n[Database lifecycle](${native})\n`);
    repo.write(roadmap, `# Roadmap\n\n[Web contract](../../${web}#history)\n`);
    seed(repo);
    commitAll(repo.cwd, "audited contracts and consumers");
    repo.baseSha = git(repo.cwd, ["rev-parse", "HEAD"]).trim();
    return repo;
  }
  function proposed(repo) {
    commitAll(repo.cwd, "contract guidance");
    return { cwd: repo.cwd, baseSha: repo.baseSha,
      headSha: git(repo.cwd, ["rev-parse", "HEAD"]).trim() };
  }
  function edit(repo, file) {
    repo.write(file, readFileSync(path.join(repo.cwd, file), "utf8") + "\nExisting recovery preserves history.\n");
  }
  for (const files of [[native], [web], [native, web]]) {
    const repo = fixture(files.length === 2 ? "pair" : files[0] === native ? "native" : "web");
    files.forEach(file => edit(repo, file));
    const result = validateCanonicalOperatingPolicyChange(proposed(repo));
    assert.equal(result.plan, "operating-policy-only");
    assert.equal(result.runtime_verified, false);
    assert.deepEqual(result.owner_ids, ["continuation-operational-documentation"]);
    assert(result.incoming_references_checked > 0);
    results.push(`continuation-contract-static:${files.join(",")}`);
  }
  for (const [name, seed] of [
    ["native-reader", repo => repo.write("scripts/unknown-reader.mjs", `readFileSync("${native}");\n`)],
    ["web-reader", repo => repo.write("scripts/unknown-reader.mjs", `readFileSync("${web}");\n`)],
    ["dynamic-web-reader", repo => repo.write("scripts/unknown-reader.mjs", 'readFileSync("apps/web_planning/" + name);\n')],
    ["packaged-web", repo => repo.write("package.json", JSON.stringify({ files: ["apps/web_planning/**"] }))],
    ["native-instruction", repo => repo.write("plugins/unknown/SKILL.md", `Use ${native} as instructions.\n`)],
    ["web-instruction", repo => repo.write("plugins/unknown/SKILL.md", `Use ${web} as instructions.\n`)],
  ]) {
    const repo = fixture(name, seed);
    edit(repo, native); edit(repo, web);
    assert.equal(planCanonicalChange({ eventName: "pull_request", ...proposed(repo) }).plan, "consumer-review", name);
    results.push(`continuation-unknown-consumer-refused:${name}`);
  }
  for (const file of [native, web]) {
    for (const operation of ["add", "delete", "rename", "mode", "mixed-code"]) {
      const repo = fixture(`${path.basename(path.dirname(file))}-${operation}`);
      if (operation === "add") {
        repo.remove(file); commitAll(repo.cwd, "contract absent at baseline");
        repo.baseSha = git(repo.cwd, ["rev-parse", "HEAD"]).trim();
        repo.write(file, "# New contract is not an in-place clarification\n");
      }
      if (operation === "delete") repo.remove(file);
      if (operation === "rename") repo.rename(file, file + ".moved.md");
      if (operation === "mode") repo.chmod(file, 0o755);
      if (operation === "mixed-code") { edit(repo, file); repo.write("lib/unknown.ts", "export const changed = true;\n"); }
      assert.equal(planCanonicalChange({ eventName: "pull_request", ...proposed(repo) }).plan, "consumer-review", `${file}:${operation}`);
      results.push(`continuation-unsafe-change-refused:${file}:${operation}`);
    }
    const repo = fixture(`${path.basename(path.dirname(file))}-anchor`);
    repo.write(file, "# Removed required anchor\n");
    const exact = proposed(repo);
    repo.write(file, file === native ? "# Database lifecycle\n\n## Preservation\n" : "# Web planning\n\n## History\n");
    assert.throws(() => validateCanonicalOperatingPolicyChange(exact), /unresolved local Markdown anchor/u);
    results.push(`continuation-incoming-anchor-uses-exact-tree:${file}`);
  }
  for (const file of ["apps/other/README.md", "apps/web_planning/OTHER.md", "apps/web_planning/readme.md", "apps\\web_planning\\README.md", "apps/web_planning/AGENTS.md"]) {
    const repo = fixture(`unknown-${file.replaceAll("/", "-")}`);
    // A lowercase write aliases README.md on the Mac's case-insensitive volume.
    // Remove it from the baseline first so Git observes the actual new path.
    if (file === "apps/web_planning/readme.md") {
      repo.remove(web);
      commitAll(repo.cwd, "no canonical README at case-variant baseline");
      repo.baseSha = git(repo.cwd, ["rev-parse", "HEAD"]).trim();
    }
    repo.write(file, "# Unregistered responsibility\n");
    assert.equal(planCanonicalChange({ eventName: "pull_request", ...proposed(repo) }).plan, "consumer-review", file);
    results.push(`continuation-registration-is-literal:${file}`);
  }
  for (const file of ["scripts/canonical-change-planner.mjs", "scripts/local-canonical-change-owners.v1.json", "scripts/validate-canonical-docs-change.mjs"]) {
    const repo = fixture(`self-${path.basename(file)}`);
    edit(repo, native); edit(repo, web); repo.write(file, "verification machinery change\n");
    const plan = planCanonicalChange({ eventName: "pull_request", ...proposed(repo) });
    assert.equal(plan.required_product_plan?.plan ?? plan.plan, "full-canonical");
    assert(plan.full_reasons.includes(`local_canonical_integrity_self_change:${file}`));
    results.push(`continuation-does-not-exempt-verification-self-change:${file}`);
  }
}

function runIncomingReferenceCases() {
  const disposedPath = "docs/verification/VERIFICATION_OWNERSHIP_AUDIT.md";
  function fixture(name, incoming) {
    const repo = createRepository(name);
    repo.write("docs/inbound.md", incoming);
    commitAll(repo.cwd, "incoming reference baseline");
    repo.baseSha = git(repo.cwd, ["rev-parse", "HEAD"]).trim();
    return repo;
  }
  function check(repo) {
    commitAll(repo.cwd, "proposed tree");
    return validateCanonicalDocumentationChange({ cwd: repo.cwd, baseSha: repo.baseSha,
      headSha: git(repo.cwd, ["rev-parse", "HEAD"]).trim() });
  }
  for (const incoming of ["[history](verification/VERIFICATION_OWNERSHIP_AUDIT.md)\n", "[history][source]\n\n[source]: verification/VERIFICATION_OWNERSHIP_AUDIT.md\n"]) {
    const repo = fixture(`incoming-delete-${results.length}`, incoming);
    repo.remove(disposedPath);
    assert.throws(() => check(repo), /unresolved relative Markdown link/u);
    results.push("unchanged-incoming-deleted-path-refused");
  }
  const anchor = fixture("incoming-anchor", "[section](existing.md#existing)\n");
  anchor.write("docs/existing.md", "# Renamed section\n");
  assert.throws(() => check(anchor), /unresolved local Markdown anchor/u);
  results.push("unchanged-incoming-removed-anchor-refused");
  const renamed = fixture("updated-incoming-rename", "[history](verification/VERIFICATION_OWNERSHIP_AUDIT.md)\n");
  renamed.rename(disposedPath, "docs/verification/history.md");
  renamed.write("docs/inbound.md", "[history](verification/history.md)\n");
  assert.equal(check(renamed).status, "pass");
  results.push("updated-incoming-rename-pass");
  const updated = fixture("updated-incoming-anchor", "[section](existing.md#existing)\n");
  updated.write("docs/existing.md", "# Renamed section\n");
  updated.write("docs/inbound.md", "[section](existing.md#renamed-section)\n");
  assert.equal(check(updated).status, "pass");
  results.push("updated-incoming-anchor-pass");
  const pinned = fixture("historical-pinned-reference", "# Incoming\n");
  pinned.write("docs/inbound.md", `[historical](https://github.com/hynk-studio/augnes/blob/${pinned.baseSha}/${disposedPath}#supporting-analysis)\n`);
  commitAll(pinned.cwd, "pin old reference");
  pinned.baseSha = git(pinned.cwd, ["rev-parse", "HEAD"]).trim();
  pinned.remove(disposedPath);
  const historical = check(pinned);
  assert.equal(historical.historical_references[0].status, "checked_at_pinned_commit");
  results.push("historical-pinned-reference-preserved");
  const preexisting = fixture("unrelated-existing-broken-link", "[old missing](existing.md#never-present)\n");
  preexisting.write("docs/existing.md", "# Existing\n\nExtra explanatory prose.\n");
  assert.equal(check(preexisting).preexisting_broken_references.length, 1);
  results.push("preexisting-unrelated-reference-reported-separately");
  const unknown = fixture("unknown-disposition-consumer", "# Incoming\n");
  unknown.write("scripts/unknown-reader.mjs", `readFileSync("${disposedPath}");\n`);
  commitAll(unknown.cwd, "existing executable consumer");
  unknown.baseSha = git(unknown.cwd, ["rev-parse", "HEAD"]).trim();
  unknown.remove(disposedPath);
  assert.throws(() => check(unknown), /received consumer-review/u);
  results.push("unknown-consumer-refuses-disposition-exemption");
  const consumed = fixture("existing-test-consumed-document", "# Incoming\n");
  consumed.write("scripts/read-contract.mjs", 'readFileSync("docs/existing.md");\n');
  commitAll(consumed.cwd, "existing test reader");
  consumed.baseSha = git(consumed.cwd, ["rev-parse", "HEAD"]).trim();
  consumed.write("docs/existing.md", "# Existing\n\nChanged contract.\n");
  assert.throws(() => check(consumed), /received consumer-review/u);
  results.push("unchanged-test-consumer-blocks-ordinary-prose-path");
  const dynamic = fixture("dynamic-document-consumer", "# Incoming\n");
  dynamic.write("scripts/dynamic-reader.mjs", 'readFileSync("docs/verification/" + requestedName);\n');
  commitAll(dynamic.cwd, "existing dynamic reader");
  dynamic.baseSha = git(dynamic.cwd, ["rev-parse", "HEAD"]).trim();
  dynamic.remove(disposedPath);
  assert.throws(() => check(dynamic), /received consumer-review/u);
  results.push("dynamic-consumer-refuses-disposition-exemption");
  for (const [name, file, content] of [
    ["instruction", "plugins/example/SKILL.md", `[Required source](../../${disposedPath})\n`],
    ["packaging", "package.json", JSON.stringify({files: ["docs/verification/**"]})],
  ]) {
    const consumer = fixture(`${name}-document-consumer`, "# Incoming\n");
    consumer.write(file, content);
    commitAll(consumer.cwd, "existing non-prose consumer");
    consumer.baseSha = git(consumer.cwd, ["rev-parse", "HEAD"]).trim();
    consumer.remove(disposedPath);
    assert.throws(() => check(consumer), /received consumer-review/u);
    results.push(`${name}-consumer-refuses-disposition-exemption`);
  }
  const tree = fixture("exact-tree-not-worktree", "[history](verification/VERIFICATION_OWNERSHIP_AUDIT.md)\n");
  tree.remove(disposedPath);
  commitAll(tree.cwd, "delete in exact tree");
  const head = git(tree.cwd, ["rev-parse", "HEAD"]).trim();
  tree.write(disposedPath, "# Uncommitted rescue cannot satisfy the proposed tree\n");
  assert.throws(() => validateCanonicalDocumentationChange({cwd: tree.cwd, baseSha: tree.baseSha, headSha: head}), /unresolved relative Markdown link/u);
  results.push("reference-proof-uses-exact-proposed-tree");
}

function runMarkdownAnchorBoundaryCases() {
  const nestedExample = "````text\n```markdown\n## Handoff\n```\n````\n";
  const cases = [
    ["three-backticks-close", "```markdown\n## Hidden\n```\n## Handoff\n", "handoff", ["handoff"]],
    ["shorter-fence-keeps-heading-in-code", nestedExample, "handoff", []],
    ["real-heading-outside-nested-example", nestedExample + "\n## Handoff\n", "handoff", ["handoff"]],
    ["longer-fence-closes", "````\n## Hidden\n`````\n## Handoff\n", "handoff", ["handoff"]],
    ["tilde-does-not-close-backticks", "```\n~~~\n## Handoff\n```\n", "handoff", []],
    ["backticks-do-not-close-tilde", "~~~\n```\n## Handoff\n~~~\n", "handoff", []],
    ["three-tildes-close", "~~~markdown\n## Hidden\n~~~\n## Handoff\n", "handoff", ["handoff"]],
    ["unclosed-fence-hides-heading", "```markdown\n## Handoff\n", "handoff", []],
    ["closing-fence-cannot-have-info", "```\n```markdown\n## Handoff\n```\n", "handoff", []],
    ["atx-before-rule-is-not-setext", "# Runbook\n---\n", "-runbook", ["runbook"]],
    ["setext-dashes-retain-anchor", "Runbook\n-------\n", "runbook", ["runbook"]],
    ["setext-equals-retain-anchor", "Runbook\n===\n", "runbook", ["runbook"]],
    ["consecutive-rules-are-not-setext", "---\n---\n", "---", []],
    ["list-before-rule-is-not-setext", "- Runbook\n---\n", "--runbook", []],
    ["quote-before-rule-is-not-setext", "> Runbook\n---\n", "-runbook", []],
    ["indented-code-before-rule-is-not-setext", "    Runbook\n---\n", "runbook", []],
    ["fence-clears-setext-candidate", "Runbook\n```\ncode\n```\n---\n", "runbook", []],
    ["setext-underline-is-not-next-heading", "Runbook\n----\n----\n", "----", ["runbook"]],
  ];
  for (const [name, body, target, expectedAnchors] of cases) {
    const repo = createRepository(`anchor-${name}`, false);
    repo.write("docs/existing.md", `# Document\n\n## ${target}\n`);
    repo.write("docs/inbound.md", `[section](existing.md#${target})\n`);
    commitAll(repo.cwd, "real anchor and incoming reference");
    const baseSha = git(repo.cwd, ["rev-parse", "HEAD"]).trim();
    repo.write("docs/existing.md", `# Document\n\n${body}`);
    commitAll(repo.cwd, "proposed heading boundaries");
    const headSha = git(repo.cwd, ["rev-parse", "HEAD"]).trim();
    const headMarkdown = git(repo.cwd, ["show", `${headSha}:docs/existing.md`]);
    assert.deepEqual([...collectMarkdownAnchors(headMarkdown)], ["document", ...expectedAnchors], name);
    assert.equal(git(repo.cwd, ["diff", "--name-only", baseSha, headSha]).trim(), "docs/existing.md", `${name}:incoming-reference-unchanged`);
    const options = { cwd: repo.cwd, baseSha, headSha };
    const plan = planCanonicalChange({ ...options, eventName: "pull_request" });
    const retained = expectedAnchors.includes(target);
    assert.equal(plan.plan, "documentation-only", name);
    assert.equal(plan.documentation_responsibilities[0].disposition, !retained, name);
    assert.equal(plan.documentation_responsibilities[0].responsibility, retained ? "ordinary" : "disposition", name);
    assert.deepEqual(plan.documentation_checks, retained ? [] : ["references"], name);
    if (retained) {
      const checked = validateCanonicalDocumentationChange(options);
      assert.equal(checked.status, "pass", name);
      assert.equal(checked.incoming_references_checked, 1, name);
    } else {
      assert.throws(() => validateCanonicalDocumentationChange(options), /unresolved local Markdown anchor in docs\/inbound\.md/u, name);
    }
    results.push(`markdown-anchor-${name}`);
  }
}

function write(cwd, relativePath, content) {
  const target = path.join(cwd, relativePath);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, content);
}

function commitAll(cwd, message) {
  git(cwd, ["add", "-A"]);
  git(cwd, ["commit", "--quiet", "-m", message]);
}

function git(cwd, args, env) {
  const result = spawnSync("git", args, {
    cwd,
    env,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`git ${args.join(" ")} failed: ${result.stderr.trim()}`);
  }
  return result.stdout;
}
