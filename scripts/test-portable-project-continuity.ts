import assert from "node:assert/strict";
import {
  chmodSync,
  mkdtempSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import Database from "better-sqlite3";

import {
  exportActivePortableProjectV01,
  importPortableProjectV01,
  parseAndValidatePortableProjectV01,
  PortableProjectErrorV01,
  previewActivePortableProjectV01,
} from "../lib/vnext/portability/portable-project";
import { mutateProjectControlV01, readPersonalPerspectiveEffectiveScopeV01 } from "../lib/vnext/persistence/project-control-store";
import { createPersonalPerspectiveScopeLineageRefV01 } from "../lib/vnext/project-controls/project-controls";
import { insertVNextCoreRecordV01 } from "../lib/vnext/persistence/durable-semantic-store";
import { admitStructuredRunReceiptV01 } from "../lib/vnext/persistence/structured-run-receipt-admission";
import {
  consumeVNextLocalOperatorBootstrapV01,
  issueVNextLocalOperatorBootstrapV01,
  revokeVNextLocalOperatorSessionByIdV01,
  type VNextLocalOperatorPilotConfigV01,
} from "../lib/vnext/runtime/local-operator-session";
import { mutateHumanDirection } from "../lib/vnext/runtime/project-direction";
import {
  createVNextOperatorPilotDecisionRequestFingerprintV01,
  createVNextOperatorPilotReviewDecisionSessionBasisRefV01,
  recordVNextOperatorPilotReviewDecisionV01,
} from "../lib/vnext/runtime/operator-pilot-review-material";
import { buildReviewDecisionV01, createEpisodeDeltaCandidateFingerprintV01 } from "../lib/vnext/review-decision";
import { buildTaskContextPacketV01 } from "../lib/vnext/task-context-packet";
import { genericCliBuilderInputFixture } from "../fixtures/vnext/protocol/task-context-packet-v0-1";
import { buildSemanticReviewLoopProposalFixture, buildSemanticReviewLoopRunReceiptFixture } from "../fixtures/vnext/protocol/semantic-review-loop-v0-1";
import {
  getOrCreateCanonicalProjectForLocalRootV01,
  normalizeLocalProjectRootRefV01,
  readCanonicalProjectIdentityV01,
  renameCanonicalProjectDisplayNameV01,
} from "../lib/vnext/persistence/project-identity-registry";
import { changeProjectOrganizationV01, readProjectOrganizationV01, removeRecentProjectV01, readProjectSelectionStateV02, readActiveProjectSelectionV01, selectActiveProjectV01, touchRecentProjectV01 } from "../lib/vnext/persistence/project-lifecycle-registry";
import { readProjectHomeDatabaseCompatibilityV01, readProjectHomeProjectionV01 } from "../lib/vnext/project-home/project-home-projection";
import { readVNextOperatorPilotProposalDurableLineageV01 } from "../lib/vnext/runtime/operator-pilot-workbench-lineage";
import { readSharedProjectInspectorV01 } from "../lib/vnext/runtime/shared-project-inspector";
import { canonicalizeProtocolValueV01, createProtocolSha256V01 } from "../lib/vnext/protocol-primitives";
import type { EpisodeDeltaProposalV01 } from "../types/vnext/episode-delta-proposal";
import type { PortableProjectPreviewV01, PortableProjectV01 } from "../types/vnext/portable-project";
import { applyCanonicalDatabaseMigrations } from "./canonical-database-migrations.mjs";
import { DISTRIBUTABLE_APPLICATION_SCOPE_FINGERPRINT } from "./distributable-package-contract.mjs";
import { validateRecoveryBackup } from "./recovery-backup.mjs";
import { installZeroNetworkGuard } from "./test-harness-zero-network-guard.mjs";
import { buildVNextOperatorBrowserFixtureV01 } from "./vnext-operator-browser-fixture-builder-v0-1";
import { GET as portabilityGet, POST as portabilityPost } from "../app/api/vnext/portability/route";
import { readContinuityOperationalStatus } from "./continuity-operational-status.mjs";

const root = mkdtempSync(path.join(tmpdir(), "augnes-portable-project-test-"));
const sourceRoot = path.join(root, "source-fixture");
const destinationRoot = path.join(root, "destination");
const destinationProjects = path.join(destinationRoot, "portable-projects");
const rollbackRoot = path.join(root, "rollback-destination");
const rollbackProjects = path.join(rollbackRoot, "portable-projects");
const sourceDbPath = path.join(sourceRoot, "operator-pilot.db");
const destinationDbPath = path.join(destinationRoot, "augnes.db");
const rollbackDbPath = path.join(rollbackRoot, "augnes.db");
const observedAt = "2026-07-21T03:00:00.000Z";
const network = installZeroNetworkGuard({
  allowLoopback: false,
  errorPrefix: "portable_project_external_network_forbidden",
});

async function main(): Promise<void> {
try {
  mkdirSync(sourceRoot, { mode: 0o700 });
  mkdirSync(destinationProjects, { recursive: true, mode: 0o700 });
  mkdirSync(rollbackProjects, { recursive: true, mode: 0o700 });
  const fixture = await buildVNextOperatorBrowserFixtureV01({
    output_directory: sourceRoot,
    reference_time: "2026-07-20T02:00:00.000Z",
  });
  assert.equal(fixture.status, "pass");
  const fixtureManifest = JSON.parse(
    readFileSync(path.join(sourceRoot, fixture.manifest_file), "utf8"),
  ) as {
    workspace_id: string;
    project_id: string;
    proposal_id: string;
    proposal_fingerprint: string;
  };

  const source = new Database(sourceDbPath, { fileMustExist: true });
  source.pragma("foreign_keys = ON");
  let active = readActiveProjectSelectionV01(source, fixtureManifest.workspace_id);
  if (!active) {
    touchRecentProjectV01(source, {
      workspace_id: fixtureManifest.workspace_id,
      project_id: fixtureManifest.project_id,
      now: "2026-07-21T02:29:00.000Z",
    });
    active = selectActiveProjectV01(source, {
      workspace_id: fixtureManifest.workspace_id,
      project_id: fixtureManifest.project_id,
      now: "2026-07-21T02:29:00.000Z",
      expected_project_id: null,
      expected_revision: readProjectSelectionStateV02(source, fixtureManifest.workspace_id)?.selection_revision ?? null,
    });
  }
  const projectBeforePortableRename = readCanonicalProjectIdentityV01(source, {
    workspace_id: fixtureManifest.workspace_id,
    project_id: fixtureManifest.project_id,
  });
  assert(projectBeforePortableRename?.display_name);
  const exportedProjectName = "포터블 프로젝트 Current 2026";
  assert.equal(
    renameCanonicalProjectDisplayNameV01(source, {
      workspace_id: fixtureManifest.workspace_id,
      project_id: fixtureManifest.project_id,
      requested_display_name: exportedProjectName,
      expected_current_display_name: projectBeforePortableRename.display_name,
    }).status,
    "updated",
  );
  mutateProjectControlV01(source, {
    workspace_id: fixtureManifest.workspace_id,
    project_id: fixtureManifest.project_id,
    action: "include_personal_perspective",
    expected_control_revision: null,
    expected_active_project_id: active.project_id,
    expected_active_selection_revision: active.selection_revision,
  }, { now: () => "2026-07-20T02:30:00.000Z" });

  const preview = previewActivePortableProjectV01(source);
  assert.equal(preview.active_project, true);
  assert.equal(preview.personal_perspective.included_by_default, false);
  assert.equal(preview.personal_perspective.consent_available, true);
  assert(preview.record_kinds.includes("episode_delta_proposal"));
  assert(preview.record_kinds.includes("state_transition_receipt"));
  assert(preview.record_kinds.includes("task_context_packet"));
  assert.equal(preview.record_kinds.includes("capability_grant"), false);
  assert.equal(preview.record_kinds.includes("automation_work_item"), false);

  const withoutPersonal = exportActivePortableProjectV01(source, {
    preview_fingerprint: preview.preview_fingerprint,
    include_personal_perspective: false,
    exported_at: observedAt,
  });
  assert.equal(withoutPersonal.package.personal_perspective_scope, null);
  assert.equal(withoutPersonal.package.manifest.personal_perspective.included, false);
  const exported = exportActivePortableProjectV01(source, {
    preview_fingerprint: preview.preview_fingerprint,
    include_personal_perspective: true,
    exported_at: observedAt,
  });
  assert.equal(exported.package.manifest.project.display_name, exportedProjectName);
  assert.equal(exported.filename, "포터블-프로젝트-current-2026.augnes-project.json");
  assert.equal(exported.package.personal_perspective_scope?.selection, "included");
  assert.deepEqual(parseAndValidatePortableProjectV01(exported.bytes), exported.package);
  assert.equal(new TextDecoder().decode(exported.bytes).includes(sourceRoot), false);

  initializeDatabase(destinationDbPath);
  const destination = new Database(destinationDbPath, { fileMustExist: true });
  destination.pragma("foreign_keys = ON");
  const firstImport = () => importPortableProjectV01(destination, {
    bytes: exported.bytes,
    destination_root_base: destinationProjects,
    imported_at: "2026-07-21T03:05:00.000Z",
  });
  const writer = new Database(destinationDbPath, { fileMustExist: true });
  const busyTimeout = destination.pragma("busy_timeout", { simple: true });
  try {
    destination.pragma("busy_timeout = 0");
    writer.exec("BEGIN IMMEDIATE");
    assert.throws(firstImport, { code: "SQLITE_BUSY" });
    assert.equal(writer.inTransaction, true);
    assert.equal(destination.inTransaction, false);
    assert.equal(tableCount(destination, "vnext_project_identities"), 0);
    assert.equal(tableCount(destination, "vnext_core_records"), 0);
    assert.deepEqual(readdirSync(destinationProjects), [], "a locked first import must leave no root");
  } finally {
    writer.close();
    destination.pragma(`busy_timeout = ${busyTimeout}`);
  }
  const imported = firstImport();
  assert.equal(imported.status, "imported");
  assert.equal(imported.projection_reader_verification, "verified");
  assert.equal(imported.semantic_authority_created, false);
  assert.equal(imported.automation_authority_created, false);
  assert.equal(imported.external_action_created, false);
  assert.equal(
    readCanonicalProjectIdentityV01(destination, {
      workspace_id: fixtureManifest.workspace_id,
      project_id: fixtureManifest.project_id,
    })?.display_name,
    exportedProjectName,
    "new import must use the exported display name",
  );

  const importedScope={workspace_id:fixtureManifest.workspace_id,project_id:fixtureManifest.project_id};
  assert.equal(readProjectOrganizationV01(destination,importedScope).state,"working","portable fresh import starts with local working organization");
  const selectedBeforeArchive=readProjectSelectionStateV02(destination,importedScope.workspace_id)!;
  changeProjectOrganizationV01(destination,{...importedScope,state:"archived",expected_organization_revision:readProjectOrganizationV01(destination,importedScope).revision,
    expected_project_id:selectedBeforeArchive.project_id,expected_revision:selectedBeforeArchive.selection_revision});
  const archivedOrganization=readProjectOrganizationV01(destination,importedScope);
  const replay = importPortableProjectV01(destination, {
    bytes: exported.bytes,
    destination_root_base: destinationProjects,
    imported_at: "2026-07-21T03:06:00.000Z",
  });
  assert.equal(replay.status, "exact_replay");
  assert.deepEqual(readProjectOrganizationV01(destination,importedScope),archivedOrganization,"portable replay preserves local archive choice and observation");
  const selectionAfterArchive=readProjectSelectionStateV02(destination,importedScope.workspace_id)!;
  assert.equal(selectionAfterArchive.project_id,null,"replay cannot select the archived project");
  changeProjectOrganizationV01(destination,{...importedScope,state:"working",expected_organization_revision:archivedOrganization.revision,
    expected_project_id:null,expected_revision:selectionAfterArchive.selection_revision});
  selectActiveProjectV01(destination,{...importedScope,now:"2026-07-21T03:06:00.000Z",expected_project_id:null,expected_revision:selectionAfterArchive.selection_revision});
  assert.equal(
    count(destination, "vnext_core_records", fixtureManifest.workspace_id, fixtureManifest.project_id),
    exported.package.records.length,
  );

  const config = {
    enabled: true as const,
    workspace_id: fixtureManifest.workspace_id,
    project_id: fixtureManifest.project_id,
    operator_id: exported.package.operator_provenance_sessions[0]?.operator_id ?? "operator:portable-test",
    database_path: destinationDbPath,
  };
  const readerObservedAt = (destination.prepare(
    `SELECT created_at FROM vnext_core_records
      WHERE record_kind = 'task_context_packet'
      ORDER BY created_at DESC, record_id DESC LIMIT 1`,
  ).get() as { created_at: string }).created_at;
  assert.deepEqual(
    readProjectHomeDatabaseCompatibilityV01(destination, {
      workspace_id: config.workspace_id,
      project_id: config.project_id,
    }, { now: () => readerObservedAt, operator_config: config }),
    {
      workspace_id: config.workspace_id,
      project_id: config.project_id,
      read_compatible: true,
      projection_only: true,
    },
  );
  const sourceHome = await readProjectHomeProjectionV01(source, {
    workspace_id: config.workspace_id,
    project_id: config.project_id,
  }, { now: () => readerObservedAt, operator_config: { ...config, database_path: sourceDbPath } });
  const importedHome = await readProjectHomeProjectionV01(destination, {
    workspace_id: config.workspace_id,
    project_id: config.project_id,
  }, { now: () => readerObservedAt, operator_config: config });
  for (const section of ["accepted_state", "working_projection", "attention", "recent_activity", "run_results"] as const) {
    assert.deepEqual(importedHome[section], sourceHome[section], `${section} reader fidelity`);
  }
  const proposalRecord = destination.prepare(
    `SELECT payload_json FROM vnext_core_records
      WHERE record_kind = 'episode_delta_proposal' AND record_id = ?`,
  ).get(fixtureManifest.proposal_id) as { payload_json: string };
  const proposal = JSON.parse(proposalRecord.payload_json) as EpisodeDeltaProposalV01;
  const workbench = readVNextOperatorPilotProposalDurableLineageV01(destination, {
    config,
    proposal,
    clock: { now: () => readerObservedAt },
  });
  assert.equal(workbench.proposal_fingerprint, fixtureManifest.proposal_fingerprint);
  assert.equal(workbench.read_only, true);
  assert.equal(workbench.semantic_authority_granted, false);
  const inspector = readSharedProjectInspectorV01(destination, {
    config,
    authenticated_session_id: "session:portable-test",
    observed_at: readerObservedAt,
    target: {
      target_kind: "episode_delta_proposal",
      record_id: proposal.proposal_id,
      expected_fingerprint: proposal.integrity.fingerprint,
    },
  });
  assert.equal(inspector.authority.read_only, true);
  assert.equal(inspector.authority.writes_database, false);
  assert.equal(inspector.authority.creates_review_decision, false);
  assert.equal(inspector.authority.applies_transition, false);

  const localCurrentName = "Local newer project name";
  assert.equal(
    renameCanonicalProjectDisplayNameV01(destination, {
      workspace_id: fixtureManifest.workspace_id,
      project_id: fixtureManifest.project_id,
      requested_display_name: localCurrentName,
      expected_current_display_name: exportedProjectName,
    }).status,
    "updated",
  );
  const replayWithOlderPortableName = importPortableProjectV01(destination, {
    bytes: exported.bytes,
    destination_root_base: destinationProjects,
    imported_at: "2026-07-21T03:08:00.000Z",
  });
  assert.equal(replayWithOlderPortableName.status, "exact_replay");
  assert.equal(
    readCanonicalProjectIdentityV01(destination, {
      workspace_id: fixtureManifest.workspace_id,
      project_id: fixtureManifest.project_id,
    })?.display_name,
    localCurrentName,
    "existing replay must preserve the newer local mutable name",
  );

  initializeDatabase(rollbackDbPath);
  const rollback = new Database(rollbackDbPath, { fileMustExist: true });
  rollback.pragma("foreign_keys = ON");
  const lateInvalid = mutatePackageV01(exported.package, (value) => {
    const record = value.records.find((item) => item.record_kind === "episode_delta_proposal");
    assert(record);
    record.created_at = "2026-07-21T03:09:00.000Z";
  });
  assert.throws(
    () => importPortableProjectV01(rollback, {
      bytes: lateInvalid,
      destination_root_base: rollbackProjects,
      imported_at: "2026-07-21T03:10:00.000Z",
    }),
    (error: unknown) => error instanceof PortableProjectErrorV01,
  );
  assert.equal(tableCount(rollback, "vnext_project_identities"), 0);
  assert.equal(tableCount(rollback, "vnext_core_records"), 0);
  const attempt = () => importPortableProjectV01(rollback, {
    bytes: exported.bytes,
    destination_root_base: rollbackProjects,
    imported_at: "2026-07-21T03:10:00.000Z",
  });
  rollback.exec("BEGIN IMMEDIATE");
  try {
    assert.throws(attempt, /cannot start a transaction within a transaction/);
    assert.equal(rollback.inTransaction, true, "the caller owns this transaction");
    assert.deepEqual(readdirSync(rollbackProjects), []);
  } finally {
    if (rollback.inTransaction) rollback.exec("ROLLBACK");
  }

  // The identity registry reports SQL constraint failures as replay conflicts.
  // Only the unchanged, empty import root may be removed on rollback.
  const segment = fixtureManifest.project_id.slice("project:".length);
  const projectPath = path.join(rollbackProjects, segment);
  let changeRoot = () => {};
  rollback.function("observe_import_root", () => {
    assert.deepEqual(readdirSync(projectPath), []);
    changeRoot();
    return 1;
  });
  rollback.exec(`CREATE TEMP TRIGGER fail_import BEFORE INSERT ON vnext_project_identities
    BEGIN SELECT observe_import_root(); SELECT RAISE(ABORT, 'late import failure'); END`);
  assert.throws(attempt, { code: "project_identity_replay_conflict" });
  assert.deepEqual(readdirSync(rollbackProjects), []);
  changeRoot = () => writeFileSync(path.join(projectPath, "new"), "preserve");
  assert.throws(attempt, { code: "project_identity_replay_conflict" });
  assert.equal(readFileSync(path.join(projectPath, "new"), "utf8"), "preserve");
  renameSync(projectPath, path.join(rollbackProjects, "nonempty"));
  changeRoot = () => {
    renameSync(projectPath, path.join(rollbackProjects, "original"));
    mkdirSync(projectPath);
  };
  assert.throws(attempt, { code: "project_identity_replay_conflict" });
  assert.deepEqual(readdirSync(projectPath), [], "an empty replacement must survive rollback");
  rollback.exec("DROP TRIGGER fail_import");
  writeFileSync(path.join(projectPath, "existing"), "preserve");
  assert.throws(attempt, { code: "portable_project_destination_conflict" });
  assert.equal(readFileSync(path.join(projectPath, "existing"), "utf8"), "preserve");
  assert.equal(rollback.inTransaction, false);
  assert.equal(tableCount(rollback, "vnext_project_identities"), 0);
  assert.equal(tableCount(rollback, "vnext_core_records"), 0);
  rollback.close();

  const tamperedBytes = Uint8Array.from(exported.bytes);
  tamperedBytes[Math.floor(tamperedBytes.length / 2)]! ^= 1;
  assertPortableRefusal(tamperedBytes);
  assertPortableRefusal(new TextEncoder().encode(
    new TextDecoder().decode(exported.bytes).replace(
      '"contract":"augnes.portable-project.v1"',
      '"contract":"augnes.portable-project.v1","contract":"augnes.portable-project.v1"',
    ),
  ));
  assertPortableRefusal(mutatePackageV01(exported.package, (value) => {
    value.contract_version = 2 as 1;
  }));
  assertPortableRefusal(mutatePackageV01(exported.package, (value) => {
    (value as unknown as Record<string, unknown>).entries = [{ path: "../escape", mode: 0o777 }];
  }, false));
  assertPortableRefusal(mutatePackageV01(exported.package, (value) => {
    const record = value.records[0]!;
    (record.payload as Record<string, unknown>).api_key = "sk_test_portable_secret_material";
  }));
  assertPortableRefusal(mutatePackageV01(exported.package, (value) => {
    const record = value.records[0]!;
    (record.payload as Record<string, unknown>).absolute_path = "/private/source/project";
  }));
  assertPortableRefusal(new TextEncoder().encode(JSON.stringify({
    contract: "augnes.recovery-backup.v1",
    contract_version: 1,
  })));

  const fakeRecovery = path.join(root, "augnes-recovery-20260721T030000-12345678.backup");
  const fakeState = path.join(fakeRecovery, "state");
  mkdirSync(fakeState, { recursive: true, mode: 0o700 });
  writeFileSync(path.join(fakeRecovery, "recovery-manifest.json"), exported.bytes, { mode: 0o600 });
  writeFileSync(path.join(fakeState, "augnes.db"), new Uint8Array([0]), { mode: 0o600 });
  chmodSync(fakeRecovery, 0o700);
  chmodSync(fakeState, 0o700);
  const validateRecoveryPackage = validateRecoveryBackup as unknown as (input: {
    backupPath: string;
    expectedApplicationScopeFingerprint: string;
    inspectDatabase: (databasePath: string) => unknown;
  }) => unknown;
  assert.throws(() => validateRecoveryPackage({
    backupPath: fakeRecovery,
    expectedApplicationScopeFingerprint: DISTRIBUTABLE_APPLICATION_SCOPE_FINGERPRINT,
    inspectDatabase: () => { throw new Error("portable_must_fail_before_database_inspection"); },
  }));

  const previousDatabasePath = process.env.AUGNES_DB_PATH;
  process.env.AUGNES_DB_PATH = sourceDbPath;
  try {
    const routeGet = portabilityGet(localRequestV01("GET"));
    assert.equal(routeGet.status, 200);
    const routePreview = await routeGet.json() as PortableProjectPreviewV01;
    assert.equal(routePreview.contract, "augnes.portable-project-preview.v1");
    assert.equal(routePreview.project_id, fixtureManifest.project_id);

    assert.equal(routePreview.preview_fingerprint, preview.preview_fingerprint);
    async function requestExport(fingerprint: string | undefined, includePersonal: boolean) {
      return portabilityPost(localRequestV01("POST", {
        contentType: "application/json",
        body: JSON.stringify({
          action: "export",
          preview_fingerprint: fingerprint,
          include_personal_perspective: includePersonal,
        }),
      }));
    }
    async function assertStale(fingerprint: string, includePersonal: boolean) {
      const response = await requestExport(fingerprint, includePersonal);
      assert.equal(response.status, 409);
      assert.equal(response.headers.get("content-disposition"), null);
      assert.equal((await response.json()).reason_code, "portable_project_preview_stale");
      const history = readContinuityOperationalStatus({ databasePath: sourceDbPath }).portability;
      assert.equal(history?.outcome, "refused");
      assert.equal(history?.personal_perspective_included, false);
    }
    assert.equal((await requestExport(undefined, true)).status, 400);
    assert.equal((await requestExport("not-a-fingerprint", false)).status, 400);

    const headerCases = [
      {
        projectName: "한글 전용 프로젝트",
        unicodeFilename: "한글-전용-프로젝트.augnes-project.json",
        asciiFallback: "project.augnes-project.json",
      },
      {
        projectName: "🚀✨",
        unicodeFilename: "project.augnes-project.json",
        asciiFallback: "project.augnes-project.json",
      },
      {
        projectName: "한글 Mixed Project",
        unicodeFilename: "한글-mixed-project.augnes-project.json",
        asciiFallback: "mixed-project.augnes-project.json",
      },
      {
        projectName: "Ordinary ASCII Project",
        unicodeFilename: "ordinary-ascii-project.augnes-project.json",
        asciiFallback: "ordinary-ascii-project.augnes-project.json",
      },
      {
        projectName: "Header\r\nInjected\"/Path",
        unicodeFilename: "header-injected-path.augnes-project.json",
        asciiFallback: "header-injected-path.augnes-project.json",
      },
    ] as const;
    let headerCurrentName = exportedProjectName;
    for (const headerCase of headerCases) {
      const renamed = renameCanonicalProjectDisplayNameV01(source, {
        workspace_id: fixtureManifest.workspace_id,
        project_id: fixtureManifest.project_id,
        requested_display_name: headerCase.projectName,
        expected_current_display_name: headerCurrentName,
      });
      assert.equal(renamed.status, "updated");
      headerCurrentName = headerCase.projectName.trim();
      await assertStale(routePreview.preview_fingerprint, true);
      const namedPreview = previewActivePortableProjectV01(source);
      const namedExport = exportActivePortableProjectV01(source, {
        preview_fingerprint: namedPreview.preview_fingerprint,
        include_personal_perspective: true,
        exported_at: observedAt,
      });
      assert.equal(namedExport.filename, headerCase.unicodeFilename);
      const namedResponse = await requestExport(namedPreview.preview_fingerprint, true);
      assert.equal(namedResponse.status, 200);
      const disposition = namedResponse.headers.get("content-disposition") ?? "";
      const expectedEncodedFilename = encodeURIComponent(
        headerCase.unicodeFilename,
      ).replace(
        /['()*]/gu,
        (character) =>
          `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
      );
      assert.equal(
        disposition,
        `attachment; filename="${headerCase.asciiFallback}"; filename*=UTF-8''${expectedEncodedFilename}`,
      );
      const fallback = /filename="([^"]+)"/u.exec(disposition)?.[1] ?? "";
      const encoded = /filename\*=UTF-8''([^;]+)/u.exec(disposition)?.[1] ?? "";
      assert.match(
        fallback,
        /^[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?\.augnes-project\.json$/u,
      );
      assert.equal(fallback.startsWith("."), false);
      assert.equal(decodeURIComponent(encoded), headerCase.unicodeFilename);
      assert.equal(/["\\/\r\n]/u.test(fallback), false);
      assert.equal(/[\r\n]/u.test(disposition), false);
    }
    assert.equal(
      renameCanonicalProjectDisplayNameV01(source, {
        workspace_id: fixtureManifest.workspace_id,
        project_id: fixtureManifest.project_id,
        requested_display_name: exportedProjectName,
        expected_current_display_name: headerCurrentName,
      }).status,
      "updated",
    );
    const restoredPreview = previewActivePortableProjectV01(source);
    const routeExport = await requestExport(restoredPreview.preview_fingerprint, true);
    assert.equal(routeExport.status, 200);
    assert.match(routeExport.headers.get("content-disposition") ?? "", /\.augnes-project\.json/u);
    assert.match(
      routeExport.headers.get("content-disposition") ?? "",
      /filename\*=UTF-8''/u,
    );
    const routeBytes = new Uint8Array(await routeExport.arrayBuffer());
    assert.equal(parseAndValidatePortableProjectV01(routeBytes).contract, "augnes.portable-project.v1");
    const routeImport = await portabilityPost(localRequestV01("POST", {
      contentType: "application/vnd.augnes.portable-project+json",
      body: routeBytes.buffer as ArrayBuffer,
    }));
    assert.equal(routeImport.status, 200);
    const routeImportResult = await routeImport.json() as { status: string; project_home_href: string };
    assert.equal(routeImportResult.status, "exact_replay");
    assert.equal(routeImportResult.project_home_href, imported.project_home_href);

    const canonicalRecordCountBeforeRefusal = count(
      source,
      "vnext_core_records",
      fixtureManifest.workspace_id,
      fixtureManifest.project_id,
    );
    const refusedBytes = Uint8Array.from(routeBytes);
    refusedBytes[Math.floor(refusedBytes.length / 2)]! ^= 1;
    const refusedImport = await portabilityPost(localRequestV01("POST", {
      contentType: "application/vnd.augnes.portable-project+json",
      body: refusedBytes.buffer as ArrayBuffer,
    }));
    assert.equal(refusedImport.status, 422);
    const refusedImportBody = await refusedImport.json() as {
      outcome: string;
      reason_code: string;
      next_action: string;
    };
    assert.equal(refusedImportBody.outcome, "refused");
    const refusedImportHistory = readContinuityOperationalStatus({
      databasePath: sourceDbPath,
    }).portability;
    assert.equal(refusedImportHistory?.operation, "import");
    assert.equal(refusedImportHistory?.outcome, "refused");
    assert.equal(
      refusedImportHistory?.reason_code,
      refusedImportBody.reason_code,
    );
    assert.equal(refusedImportHistory?.reader_verification, "refused");
    assert.equal(refusedImportHistory?.data_preserved, true);
    assert.equal(
      count(
        source,
        "vnext_core_records",
        fixtureManifest.workspace_id,
        fixtureManifest.project_id,
      ),
      canonicalRecordCountBeforeRefusal,
    );

    const legitimateHistoryBeforeHostileRequests = structuredClone(
      refusedImportHistory,
    );
    for (const hostileRequest of [
      new Request("http://127.0.0.1:3100/api/vnext/portability", {
        method: "POST",
        headers: {
          host: "127.0.0.1:3100",
          origin: "http://attacker.invalid",
          "content-type": "application/vnd.augnes.portable-project+json",
        },
        body: routeBytes,
      }),
      new Request("http://127.0.0.1:3100/api/vnext/portability", {
        method: "POST",
        headers: {
          host: "attacker.invalid",
          origin: "http://attacker.invalid",
          "content-type": "application/vnd.augnes.portable-project+json",
        },
        body: routeBytes,
      }),
      new Request("http://127.0.0.1:3100/api/vnext/portability?inject=1", {
        method: "GET",
        headers: { host: "127.0.0.1:3100" },
      }),
      localRequestV01("POST", {
        contentType: "text/plain",
        body: "not a classified project operation",
      }),
      localRequestV01("POST", {
        contentType: "application/json",
        body: JSON.stringify({
          action: "unknown",
          include_personal_perspective: false,
        }),
      }),
    ]) {
      const hostileResponse =
        hostileRequest.method === "GET"
          ? portabilityGet(hostileRequest)
          : await portabilityPost(hostileRequest);
      assert.equal(hostileResponse.status, 400);
      assert.deepEqual(
        readContinuityOperationalStatus({ databasePath: sourceDbPath })
          .portability,
        legitimateHistoryBeforeHostileRequests,
      );
    }

    // Even two identically named projects with personal material enabled need separate consent.
    const workspaceId = fixtureManifest.workspace_id;
    const second = getOrCreateCanonicalProjectForLocalRootV01(source, {
      workspace_id: workspaceId,
      local_root: normalizeLocalProjectRootRefV01(path.join(root, "second"), { base_path: root }),
      display_name: exportedProjectName,
    }).project;
    function selectProject(projectId: string) {
      const current = readProjectSelectionStateV02(source, workspaceId)!;
      return selectActiveProjectV01(source, {
        workspace_id: workspaceId,
        project_id: projectId,
        now: "2026-07-21T03:12:00.000Z",
        expected_project_id: current.project_id,
        expected_revision: current.selection_revision,
      });
    }
    function setPersonal(included: boolean, revision: number | null) {
      const selected = readActiveProjectSelectionV01(source, workspaceId)!;
      mutateProjectControlV01(source, {
        workspace_id: workspaceId,
        project_id: selected.project_id,
        action: included ? "include_personal_perspective" : "exclude_personal_perspective",
        expected_control_revision: revision,
        expected_active_project_id: selected.project_id,
        expected_active_selection_revision: selected.selection_revision,
      });
    }
    selectProject(second.project_id);
    setPersonal(true, null);
    // One direct personal record also excludes its dependent receipt.
    const scope = { workspace_id: workspaceId, project_id: second.project_id };
    const base = { ...genericCliBuilderInputFixture, ...scope };
    const ordinary = buildTaskContextPacketV01(base);
    const personal = buildTaskContextPacketV01({
      ...base,
      selected_context: [{
        ...base.selected_context[0]!,
        entry_kind: "memory_ref",
        compatibility_source_ref: createPersonalPerspectiveScopeLineageRefV01(
          readPersonalPerspectiveEffectiveScopeV01(source, scope),
        ),
      }],
    });
    for (const packet of [ordinary, personal]) {
      insertVNextCoreRecordV01(source, {
        ...scope, record_kind: "task_context_packet", record_id: packet.packet_id,
        fingerprint: packet.integrity.fingerprint, payload: packet,
        created_at: packet.generated_at, idempotency_key: null,
      });
    }
    const personalContext = { ...scope, fixture_id: "portable-consent", run_id: "run:portable-consent" };
    const personalReceipt = buildSemanticReviewLoopRunReceiptFixture(personalContext, personal);
    admitStructuredRunReceiptV01(source, personalReceipt);
    await assertStale(restoredPreview.preview_fingerprint, true);
    await assertStale(restoredPreview.preview_fingerprint, false);
    const secondPreview = await portabilityGet(localRequestV01("GET")).json() as PortableProjectPreviewV01;
    assert.equal(secondPreview.project_id, second.project_id);
    assert.equal(secondPreview.personal_perspective.bound_record_count, 1);
    for (const include of [false, true]) {
      const response = await requestExport(secondPreview.preview_fingerprint, include);
      assert.equal(response.status, 200);
      const pkg = parseAndValidatePortableProjectV01(new Uint8Array(await response.arrayBuffer()));
      assert.equal(pkg.manifest.project.project_id, second.project_id);
      assert.equal(pkg.personal_perspective_scope?.project_id, include ? second.project_id : undefined);
      assert.equal(pkg.manifest.personal_perspective.consented, include);
      assert.equal(pkg.manifest.personal_perspective.excluded_record_count, include ? 0 : 2);
      assert.equal(pkg.records.length, include ? 3 : 1);
      assert.equal(pkg.records.some(r => r.record_id === personal.packet_id), include);
      const summary = include ? secondPreview.with_personal_perspective : secondPreview;
      assert(summary, "Preview must describe both permitted choices");
      assert.equal(summary.record_count, pkg.records.length);
      assert.equal(summary.source_lineage_record_count, pkg.manifest.source_lineage_record_count);
      assert.deepEqual(summary.record_kinds, pkg.manifest.record_kinds);
      assert.deepEqual(summary.record_counts, pkg.manifest.record_counts);
      assert.deepEqual(summary.warnings, pkg.manifest.warnings);
      assert.equal(summary.warnings.length, include ? 0 : 1);
    }
    selectProject(fixtureManifest.project_id);
    await assertStale(restoredPreview.preview_fingerprint, true);
    const returned = previewActivePortableProjectV01(source);
    setPersonal(false, 1);
    await assertStale(returned.preview_fingerprint, true);
    assert.equal(previewActivePortableProjectV01(source).with_personal_perspective, null);
    setPersonal(true, 2);
    await assertStale(returned.preview_fingerprint, true);
    const renewed = previewActivePortableProjectV01(source);
    const renewedResponse = await requestExport(renewed.preview_fingerprint, false);
    assert.equal(renewedResponse.status, 200);
    const renewedPackage = parseAndValidatePortableProjectV01(new Uint8Array(await renewedResponse.arrayBuffer()));
    assert.equal(renewedPackage.manifest.project.project_id, fixtureManifest.project_id);
    assert.equal(renewedPackage.personal_perspective_scope, null);

    // Only public provenance changes. Neither the Core records nor selection move.
    const session = renewedPackage.operator_provenance_sessions.find(row => row.source_revoked_at === null);
    assert(session);
    assert(!JSON.stringify(renewed).includes(session.session_id));
    const revokedAt = "2026-07-21T03:15:00.000Z";
    revokeVNextLocalOperatorSessionByIdV01(source, {
      config: {
        workspace_id: workspaceId, project_id: fixtureManifest.project_id,
        enabled: true, database_path: sourceDbPath, operator_id: session.operator_id,
      },
      session_id: session.session_id, clock: { now: () => revokedAt },
    });
    await assertStale(renewed.preview_fingerprint, false);
    await assertStale(renewed.preview_fingerprint, true);
    const refreshed = previewActivePortableProjectV01(source);
    const refreshedResponse = await requestExport(refreshed.preview_fingerprint, false);
    assert.equal(refreshedResponse.status, 200);
    const refreshedPackage = parseAndValidatePortableProjectV01(new Uint8Array(await refreshedResponse.arrayBuffer()));
    assert.deepEqual(refreshedPackage.records, renewedPackage.records);
    assert.notEqual(refreshedPackage.manifest.content_fingerprint, renewedPackage.manifest.content_fingerprint);
    assert.equal(refreshedPackage.operator_provenance_sessions.find(row =>
      row.session_id === session.session_id)?.source_revoked_at, revokedAt);

    const beforeClear = readProjectSelectionStateV02(source, fixtureManifest.workspace_id)!;
    removeRecentProjectV01(source, { workspace_id: fixtureManifest.workspace_id, project_id: beforeClear.project_id!,
      expected_project_id: beforeClear.project_id, expected_revision: beforeClear.selection_revision });
    const refusedExport = await requestExport(renewed.preview_fingerprint, false);
    assert.equal(refusedExport.status, 409);
    const refusedExportBody = await refusedExport.json() as {
      reason_code: string;
    };
    const refusedExportHistory = readContinuityOperationalStatus({
      databasePath: sourceDbPath,
    }).portability;
    assert.equal(refusedExportHistory?.operation, "export");
    assert.equal(refusedExportHistory?.outcome, "refused");
    assert.equal(
      refusedExportHistory?.reason_code,
      refusedExportBody.reason_code,
    );
    assert.equal(refusedExportHistory?.reader_verification, "not_applicable");

    const refusedPreview = portabilityGet(localRequestV01("GET"));
    assert.equal(refusedPreview.status, 409);
    const refusedPreviewBody = await refusedPreview.json() as {
      reason_code: string;
    };
    const refusedPreviewHistory = readContinuityOperationalStatus({
      databasePath: sourceDbPath,
    }).portability;
    assert.equal(refusedPreviewHistory?.operation, "preview");
    assert.equal(refusedPreviewHistory?.outcome, "refused");
    assert.equal(
      refusedPreviewHistory?.reason_code,
      refusedPreviewBody.reason_code,
    );

    const continuityPath = path.join(
      sourceRoot,
      "augnes-continuity-operations.json",
    );
    const continuityBackupPath = `${continuityPath}.test-backup`;
    renameSync(continuityPath, continuityBackupPath);
    mkdirSync(continuityPath, { mode: 0o700 });
    try {
      const sidecarFailureResponse = portabilityGet(localRequestV01("GET"));
      assert.equal(sidecarFailureResponse.status, refusedPreview.status);
      assert.deepEqual(
        await sidecarFailureResponse.json(),
        refusedPreviewBody,
      );
    } finally {
      rmSync(continuityPath, { recursive: true, force: true });
      renameSync(continuityBackupPath, continuityPath);
    }

    active = selectActiveProjectV01(source, {
      workspace_id: fixtureManifest.workspace_id,
      project_id: fixtureManifest.project_id,
      now: "2026-07-21T03:20:00.000Z",
      expected_project_id: null,
      expected_revision: readProjectSelectionStateV02(source, fixtureManifest.workspace_id)!.selection_revision,
    });

    // A first direction saved ahead of the local clock is still durable
    // history. Refuse both a new preview and the old consent in this project.
    const prior = previewActivePortableProjectV01(source);
    const sourceConfig = { ...config, database_path: sourceDbPath };
    const future = new Date(Date.now() + 90_000).toISOString();
    mutateHumanDirection(source, {
      config: sourceConfig, credential: openSession(source, sourceConfig, future).credential,
      clock: { now: () => future },
      request: {
        action: "decide", expected_ref: null, status: "active", proposal_ref: null,
        content: { purpose: "Preserve the reviewed result", criteria: [], constraints: [] },
        reason: "Synthetic direction for a clock rollback.",
      },
    });
    const directionCode = "portable_project_direction_not_supported_use_recovery_backup";
    await assertRecoveryRefusal(portabilityGet(localRequestV01("GET")), directionCode);
    await assertRecoveryRefusal(await requestExport(prior.preview_fingerprint, false), directionCode);

    // A different active project remains eligible. Give its two packets
    // separate review material so each consent choice has its own provenance.
    selectProject(second.project_id);
    const ordinaryContext = { ...scope, fixture_id: "portable-limit", run_id: "run:portable-limit" };
    const ordinaryReceipt = buildSemanticReviewLoopRunReceiptFixture(ordinaryContext, ordinary);
    admitStructuredRunReceiptV01(source, ordinaryReceipt);
    const ordinaryProposal = buildSemanticReviewLoopProposalFixture(ordinaryContext, ordinary, ordinaryReceipt, { primary_delta_type: "agent_plan_delta" });
    const personalProposal = buildSemanticReviewLoopProposalFixture(personalContext, personal, personalReceipt, { primary_delta_type: "agent_plan_delta" });
    for (const item of [ordinaryProposal, personalProposal]) {
      insertVNextCoreRecordV01(source, {
        ...scope, record_kind: "episode_delta_proposal", record_id: item.proposal_id, payload: item,
        fingerprint: item.integrity.fingerprint, created_at: item.created_at, idempotency_key: null,
      });
    }
    const reviewConfig = { ...sourceConfig, ...scope };
    const review = (item: EpisodeDeltaProposalV01) => {
      const candidate = item.proposed_deltas[0]!;
      return recordVNextOperatorPilotReviewDecisionV01(source, {
        config: reviewConfig, credential: openSession(source, reviewConfig, observedAt).credential,
        clock: { now: () => observedAt },
        request: {
          proposal_id: item.proposal_id, proposal_fingerprint: item.integrity.fingerprint,
          candidate_id: candidate.candidate_id, candidate_fingerprint: createEpisodeDeltaCandidateFingerprintV01(candidate),
          decision: "reject", revisit: null, rationale_summary: "Synthetic bounded review.",
        },
      }).decision;
    };
    const template = review(ordinaryProposal);
    review(personalProposal);
    for (let count = 2; count <= 63; count++) {
      addSyntheticReview(source, reviewConfig, template, count);
    }
    const boundary = previewActivePortableProjectV01(source);
    for (const include of [false, true]) {
      const bytes = exportActivePortableProjectV01(source, {
        preview_fingerprint: boundary.preview_fingerprint, include_personal_perspective: include,
        exported_at: "2026-07-21T03:30:00.000Z",
      }).bytes;
      const received = parseAndValidatePortableProjectV01(bytes);
      assert.equal(received.operator_provenance_sessions.length, include ? 64 : 63);
      assert.equal(received.records.some(row => row.record_id === personalProposal.proposal_id), include);
      if (include) {
        const file = path.join(root, "at-limit.db");
        initializeDatabase(file);
        const recipient = new Database(file);
        try {
          const result = importPortableProjectV01(recipient, {
            bytes, destination_root_base: destinationProjects, imported_at: "2026-07-21T03:40:00.000Z",
          });
          assert.equal(result.status, "imported");
          assert.equal(tableCount(recipient, "vnext_local_operator_sessions"), 64);
        } finally { recipient.close(); }
        const excessive = mutatePackageV01(received, pkg => {
          const first = pkg.operator_provenance_sessions[0]!;
          pkg.operator_provenance_sessions.push({ ...first, session_id: "vnext-local-operator-session:zz-extra" });
        });
        assert.throws(() => parseAndValidatePortableProjectV01(excessive), { code: "portable_project_provenance_invalid" });
      }
    }
    const limitCode = "portable_project_session_limit_exceeded_use_recovery_backup";
    addSyntheticReview(source, reviewConfig, template, 64);
    const defaultOnly = previewActivePortableProjectV01(source);
    assert.equal(defaultOnly.personal_perspective.consent_available, false);
    assert.equal(defaultOnly.with_personal_perspective, null);
    assert(defaultOnly.warnings.some(warning => warning.includes("64 operator sessions")));
    const allowed = await requestExport(defaultOnly.preview_fingerprint, false);
    assert.equal(allowed.status, 200);
    const received = parseAndValidatePortableProjectV01(new Uint8Array(await allowed.arrayBuffer()));
    assert.equal(received.operator_provenance_sessions.length, 64);
    assert.deepEqual(received.manifest.warnings, defaultOnly.warnings);
    await assertRecoveryRefusal(await requestExport(defaultOnly.preview_fingerprint, true), limitCode);
    addSyntheticReview(source, reviewConfig, template, 65);
    await assertRecoveryRefusal(portabilityGet(localRequestV01("GET")), limitCode);
    await assertRecoveryRefusal(await requestExport(defaultOnly.preview_fingerprint, false), limitCode);
  } finally {
    if (previousDatabasePath === undefined) delete process.env.AUGNES_DB_PATH;
    else process.env.AUGNES_DB_PATH = previousDatabasePath;
  }

  source.close();
  destination.close();
  assert.equal(network.attempts.length, 0);
  console.log(JSON.stringify({
    test: "portable-project-continuity",
    status: "pass",
    portable_contract: exported.package.contract,
    supported_record_kinds: exported.package.manifest.record_kinds,
    exported_records: exported.package.records.length,
    imported_records: imported.record_count,
    exact_replay: true,
    export_current_display_name: true,
    export_bound_to_reviewed_project_selection_and_personal_scope: true,
    choice_counts_and_warnings_match_dependent_records: true,
    changed_public_session_refuses_both_old_choices: true,
    future_direction_refuses_preview_and_prior_consent: true,
    distinct_session_limit_per_choice_63_64_65: true,
    safe_display_name_filename: true,
    safe_ascii_content_disposition_fallback: true,
    unicode_content_disposition_filename: true,
    content_disposition_header_injection_refused: true,
    new_import_display_name: true,
    existing_replay_preserves_local_display_name: true,
    atomic_rollback: true,
    locked_first_import_same_destination_retry: true,
    caller_transaction_preserved: true,
    rollback_preserves_nonempty_and_replaced_roots: true,
    project_home_fidelity: true,
    workbench_fidelity: true,
    inspector_fidelity: true,
    personal_perspective_default_excluded: true,
    personal_perspective_explicit_consent: true,
    recovery_contract_separation: true,
    product_route_round_trip: true,
    classified_refusal_replaces_prior_success: true,
    hostile_request_history_writes: 0,
    sidecar_failure_response_preserved: true,
    external_network_calls: network.attempts.length,
    residue_after_cleanup: 0,
  }, null, 2));
} finally {
  network.restore();
  rmSync(root, { recursive: true, force: true });
}
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});

async function assertRecoveryRefusal(response: Response, code: string): Promise<void> {
  assert.equal(response.status, 409);
  assert.equal(response.headers.get("content-disposition"), null);
  const value = await response.json();
  assert.equal(value.reason_code, code);
  assert.equal(value.next_action, "use_recovery_backup");
}

function openSession(db: Database.Database, config: VNextLocalOperatorPilotConfigV01, at: string) {
  const clock = { now: () => at };
  const { bootstrap_token } = issueVNextLocalOperatorBootstrapV01(db, { config, clock });
  return consumeVNextLocalOperatorBootstrapV01(db, { config, clock, bootstrap_token });
}

// Reuse the real rejection's validated material without re-reading the growing
// review history for every fixture row. Each row has a fresh local session.
function addSyntheticReview(
  db: Database.Database, config: VNextLocalOperatorPilotConfigV01,
  template: ReturnType<typeof recordVNextOperatorPilotReviewDecisionV01>["decision"], count: number,
) {
  const at = new Date(Date.parse(observedAt) + count * 1_000).toISOString();
  const { session } = openSession(db, config, at);
  const request = { ...template.candidate, proposal_id: template.source_proposal.proposal_id,
    proposal_fingerprint: template.source_proposal.proposal_fingerprint,
    decision: template.decision, rationale_summary: template.rationale_summary, revisit: null };
  const basis = createVNextOperatorPilotReviewDecisionSessionBasisRefV01(config, session, request, at);
  const decision = buildReviewDecisionV01({
    ...template, decided_at: at, authorization_basis_refs: [basis],
    actor_ref: { ...template.actor_ref, observed_at: at, source_ref: basis.source_ref },
    compatibility: { ...template.compatibility, external_refs: [basis] },
  });
  insertVNextCoreRecordV01(db, {
    record_kind: "review_decision", record_id: decision.decision_id, created_at: at,
    workspace_id: config.workspace_id, project_id: config.project_id,
    payload: decision, fingerprint: decision.integrity.fingerprint,
    idempotency_key: createVNextOperatorPilotDecisionRequestFingerprintV01(config, session.session_id, request),
  });
}

function initializeDatabase(databasePath: string): void {
  mkdirSync(path.dirname(databasePath), { recursive: true, mode: 0o700 });
  const db = new Database(databasePath);
  try {
    db.pragma("journal_mode = DELETE");
    db.pragma("foreign_keys = ON");
    applyCanonicalDatabaseMigrations(db);
  } finally {
    db.close();
  }
}

function mutatePackageV01(
  source: PortableProjectV01,
  mutate: (value: PortableProjectV01) => void,
  resign = true,
): Uint8Array {
  const value = structuredClone(source);
  mutate(value);
  if (resign) {
    value.manifest.content_fingerprint = createProtocolSha256V01(canonicalizeProtocolValueV01({
      workspace: value.manifest.workspace,
      project: value.manifest.project,
      records: value.records,
      operator_provenance_sessions: value.operator_provenance_sessions,
      personal_perspective_scope: value.personal_perspective_scope,
    }));
    const { integrity: _integrity, ...withoutIntegrity } = value;
    value.integrity.fingerprint = createProtocolSha256V01(
      canonicalizeProtocolValueV01(withoutIntegrity),
    );
  }
  return new TextEncoder().encode(`${canonicalizeProtocolValueV01(value)}\n`);
}

function assertPortableRefusal(bytes: Uint8Array): void {
  assert.throws(
    () => parseAndValidatePortableProjectV01(bytes),
    (error: unknown) => error instanceof PortableProjectErrorV01,
  );
}

function tableCount(db: Database.Database, table: string): number {
  return Number((db.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get() as { count: number }).count);
}

function count(db: Database.Database, table: string, workspaceId: string, projectId: string): number {
  return Number((db.prepare(`SELECT COUNT(*) AS count FROM ${table} WHERE workspace_id = ? AND project_id = ?`).get(workspaceId, projectId) as { count: number }).count);
}

function localRequestV01(
  method: "GET" | "POST",
  options: { contentType: string; body: BodyInit } | null = null,
): Request {
  return new Request("http://127.0.0.1:3100/api/vnext/portability", {
    method,
    headers: {
      host: "127.0.0.1:3100",
      ...(method === "POST" ? { origin: "http://127.0.0.1:3100" } : {}),
      ...(options ? { "content-type": options.contentType } : {}),
    },
    ...(options ? { body: options.body } : {}),
  });
}
