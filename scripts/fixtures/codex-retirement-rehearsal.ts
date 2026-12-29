import assert from "node:assert/strict";
import {
  chmodSync, existsSync, lstatSync, readFileSync, readdirSync, realpathSync, renameSync, symlinkSync, unlinkSync,
} from "node:fs";
import path from "node:path";
import type Database from "better-sqlite3";
import { rehearseRetirementProcesses } from "./codex-retirement-processes";
import { rehearseLaunchedOwners } from "./codex-retirement-supervision";
import { fixtureArtifact } from "./codex-runtime-archive";
import { CODEX_QUALIFIED_RUNTIME_REGISTRY_V01 } from "../../lib/vnext/native-host/codex-qualified-runtime-registry";
import {
  assertCodexManagedRuntimeSelectionUnchangedForTestV01, codexInteractiveRuntimeV01,
  codexManagedRuntimeArtifactDirectoryForTestV01, recordCodexManagedRuntimeLastKnownGoodV01,
  stageCodexManagedRuntimeForTestV01,
} from "../../lib/vnext/native-host/codex-managed-runtime-store";
import {
  assessCodexRuntimeRetirementForTestV01, bindRetirementLocationV01,
} from "../../lib/vnext/native-host/codex-runtime-retirement";
import type { LiveNativeHostRunServiceV01 } from "../../lib/vnext/runtime/live-native-host-run-service";

/** Only unseal fixture directories, never a symlink or an application path. */
export function releaseRetirementFixtures(root: string) {
  function unseal(dir: string) {
    if (!existsSync(dir) || !lstatSync(dir).isDirectory()) return;
    chmodSync(dir, 0o700);
    for (const child of readdirSync(dir)) unseal(path.join(dir, child));
  }
  for (const name of ["disposable-builds", "quarantined-build"]) unseal(path.join(root, name));
}

function bytes(dir: string): number {
  return readdirSync(dir).reduce((sum, name) => {
    const file = path.join(dir, name);
    const st = lstatSync(file);
    assert(!st.isSymbolicLink());
    return sum + (st.isDirectory() ? bytes(file) : st.size);
  }, 0);
}

/** A disposable store and a delayed copy of the real test ledger. No host
 * binaries, version commands, credentials or production paths. */
export async function retirementRehearsal(root: string, db: Database.Database) {
  const store = path.join(root, "disposable-builds");
  const replica = path.join(root, "delayed.db");
  const observed_at = "2026-11-09T00:00:00.000Z";
  const prior = fixtureArtifact("0.150.0", 101, 64 * 1024);
  const stable = fixtureArtifact("0.152.1", 102, 128 * 1024);
  const offered = fixtureArtifact("0.153.4", 103, 256 * 1024);
  const artifacts = [prior, stable, offered].map(f => f.artifact);
  for (const artifact of artifacts) {
    artifact.qualification_evidence = structuredClone(CODEX_QUALIFIED_RUNTIME_REGISTRY_V01.artifacts
      .find(a => a.qualification_evidence.kind === "reviewed_exact_ordinary_qualified_v0_1")!.qualification_evidence);
  }
  const source = CODEX_QUALIFIED_RUNTIME_REGISTRY_V01;
  const registry = { ...source, artifacts, production_selection: {
    ...source.production_selection, entry_id: stable.artifact.entry_id,
  } };
  const dependencies = {
    registry, platform: "darwin" as const, architecture: "arm64",
    read_cli_version: (file: string) => readFileSync(file, "utf8").split(":")[1]!,
    inspect_native: () => true,
  };
  const stage = (f: typeof prior) => stageCodexManagedRuntimeForTestV01({
    root: store, entry_id: f.artifact.entry_id, archive_bytes: f.archive, dependencies,
  });
  const rollback = await stage(prior), pin = await stage(stable), target = await stage(offered);
  const runtime = codexInteractiveRuntimeV01(target.qualified_runtime_selection);
  const pinned = codexInteractiveRuntimeV01(pin.qualified_runtime_selection);
  const reserve = codexInteractiveRuntimeV01(rollback.qualified_runtime_selection);
  for (const selection of [rollback, pin])
    recordCodexManagedRuntimeLastKnownGoodV01({ root: store, selection, observed_at });
  let versionProbes = 0;
  const offline = { observed_at, dependencies: {
    ...dependencies, read_cli_version() { versionProbes++; throw new Error("offline probe"); },
  } };
  const capture = async () => { await db.backup(replica); };
  function register(hosts: LiveNativeHostRunServiceV01[]) {
    return {
      hosts, entry_id: offered.artifact.entry_id, target: runtime,
      inventory: {
        hosts: hosts.map(host => host.retirementHostFingerprint),
        databases: [realpathSync.native(db.name), replica].map(p => bindRetirementLocationV01("database", p)),
        stores: [bindRetirementLocationV01("store", store)],
      },
    };
  }
  type Input = ReturnType<typeof register>;
  const assess = (input: Input) => assessCodexRuntimeRetirementForTestV01(input, offline);
  function finish(input: Input) {
    const { inventory, hosts } = input;
    const expectHold = (trial: Input, reason: string) =>
      assert.deepEqual(assess(trial), { disposition: "retain", review_bytes: 0, reason });
    expectHold({ ...input, hosts: hosts.slice(1) }, "inventory");
    expectHold({ ...input, hosts: [hosts[0]!, hosts[0]!] }, "inventory");
    expectHold({ ...input, inventory: { ...inventory, hosts: [inventory.hosts[0]!, "sha256:" + "0".repeat(64)] } }, "host_unavailable");
    expectHold({ ...input, inventory: { ...inventory, databases: [] } }, "inventory");
    expectHold({ ...input, inventory: { ...inventory, databases: [inventory.databases[0]!, inventory.databases[0]!] } }, "inventory");
    expectHold({ ...input, inventory: { ...inventory, stores: inventory.stores.concat(new Array(1)) } }, "inventory");
    expectHold({ ...input, entry_id: stable.artifact.entry_id, target: pinned }, "pin_or_rollback");
    expectHold({ ...input, entry_id: prior.artifact.entry_id, target: reserve }, "pin_or_rollback");
    expectHold({ ...input, target: { ...runtime, fingerprint: reserve.fingerprint } }, "store_unverified");

    // Use a second connection to commit between reads of the SAME observer
    // handle. No product record is changed.
    let inspected = 0;
    const race = assessCodexRuntimeRetirementForTestV01(input, { observed_at, dependencies: {
      ...offline.dependencies, inspect_native() {
        if (++inspected === 4) db.exec("CREATE TABLE retirement_fixture (id INTEGER)");
        return true;
      },
    } });
    assert.equal(race.reason, "evidence_changed");
    db.exec("DROP TABLE retirement_fixture");

    function isolate(file: string, reason: string) {
      const parked = file + ".parked";
      renameSync(file, parked);
      try {
        expectHold(input, reason);
        symlinkSync(parked, file);
        try { expectHold(input, reason); } finally { unlinkSync(file); }
      } finally { renameSync(parked, file); }
    }
    isolate(replica, "database_unavailable");
    isolate(path.join(store, "state", "last-known-good.json"), "store_unverified");
    isolate(codexManagedRuntimeArtifactDirectoryForTestV01(store, prior.artifact), "store_unverified");

    const directory = codexManagedRuntimeArtifactDirectoryForTestV01(store, offered.artifact);
    const artifacts = path.join(store, "artifacts");
    const before = bytes(artifacts);
    const review = assess(input);
    assert.equal(review.disposition, "review");
    assert.equal(review.review_bytes, bytes(directory));
    assert.equal(versionProbes, 0);
    const revalidate = (selection: typeof target) =>
      assertCodexManagedRuntimeSelectionUnchangedForTestV01(selection, { root: store, dependencies });
    for (const selection of [pin, rollback, target]) revalidate(selection);
    // Reversible, test-owned quarantine only. Never delete an installed build.
    const quarantine = path.join(root, "quarantined-build");
    function moveFixture(from: string, to: string) {
      // Moving the directory to another parent changes its ".." entry.
      // Unseal only the disposable directory and restore its mode immediately.
      chmodSync(from, 0o700);
      try { renameSync(from, to); } finally { chmodSync(existsSync(from) ? from : to, 0o555); }
    }
    moveFixture(directory, quarantine);
    let after: number;
    try {
      after = bytes(artifacts);
      assert.equal(before - after, review.review_bytes);
      revalidate(pin);
      revalidate(rollback);
      assert.throws(() => revalidate(target), /codex_managed_runtime_identity_changed/);
      expectHold(input, "store_unverified");
    } finally { moveFixture(quarantine, directory); }
    for (const selection of [pin, rollback, target]) revalidate(selection);
    assert.equal(bytes(artifacts), before);
    assert.equal(assess(input).disposition, "review");
    assert.equal(versionProbes, 0);
    return { hosts: review.hosts, databases: review.databases, stores: review.stores,
      delayed_copy_held: true, concurrent_change_held: true, offline_version_probes: versionProbes,
      logical_bytes_before: before, logical_bytes_quarantined: after,
      target_bytes: review.review_bytes, logical_bytes_restored: bytes(artifacts),
      pin_and_rollback_revalidated: true, restored_target_revalidated: true };
  }
  const processes = (input: Input) => rehearseRetirementProcesses(input, offline, registry, db, capture);
  const launchers = () => rehearseLaunchedOwners(path.join(root, "retirement-worker.cjs"), register([]), offline, registry);
  return { launchers, processes, registry, pinned, runtime, offeredId: offered.artifact.entry_id, register, capture, assess, finish };
}
