import assert from "node:assert/strict";
import { createServer } from "node:http";
import { spawnSync } from "node:child_process";
import fs, { chmodSync, existsSync, linkSync, lstatSync, mkdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import { createHash } from "node:crypto";
import path from "node:path";
import {
  admitVerificationContext, assertVerificationContext, assertIsolatedMutableResources,
  inspectVerificationCompanionPreservation, observeReviewedRevisionSettlementState,
} from "./local-canonical-verification-context.mjs";
import { acquireVerificationCapacity, assertVerificationCapacity, inspectVerificationCapacity, releaseVerificationCapacity, verificationCapacityLimit } from "./local-canonical-capacity.mjs";
import { acquireCheckoutVerificationOwnership, inspectCheckoutVerificationMarker, releaseCheckoutVerificationOwnership, CHECKOUT_OWNER_FILE } from "./local-canonical-checkout-ownership.mjs";
import { createIsolatedInvocationResources, isolatedInvocationEnvironment, cleanupIsolatedInvocationResources } from "./local-canonical-isolated-resources.mjs";
import { createCanonicalTestResourceRoot, cleanupCanonicalTestResources } from "./canonical-test-environment.mjs";
import { runCanonicalChild, canonicalChildAcceptanceFailure } from "./canonical-child-runner.mjs";
import { HISTORICAL_INPUT_PATHS, prepareHistoricalInputs, finishHistoricalInputs } from "./local-canonical-historical-inputs.mjs";
import { MIGRATED_HISTORICAL_EVIDENCE_ROOT } from "./canonical-historical-evidence.mjs";

// Contract fixtures with real Git/files/processes/listeners. These do not
// impersonate an authenticated deciding run or the actual-Mac overlap exercise.
const fixtureOwner = createCanonicalTestResourceRoot("ag-resource-test-");
const fixture = fixtureOwner.root;
const anchor = path.join(fixture, "anchor"), a = path.join(fixture, "a"), b = path.join(fixture, "b");
const origin = "https://github.com/hynk-studio/augnes.git";
const invocationA = "a".repeat(32), invocationB = "b".repeat(32);
const host = { logical_cpu_count: 10, physical_memory_bytes: 24 * 1024 ** 3, disk_free_bytes_at_start: 40 * 1024 ** 3 };
const leases = [];
const resources = [];
const pending = [];
const controllers = [];
const completed = new Map();
const hasCode = code => error => error.code === code;
const moduleUrl = name => new URL(name, import.meta.url).href;
function git(root, ...args) {
  const result = spawnSync("git", ["-C", root, ...args], { encoding: "utf8", timeout: 10_000 });
  assert.equal(result.status, 0, result.stderr); return result.stdout.trim();
}
function admit(root = a, options = {}) {
  return admitVerificationContext({ repositoryRoot: root, canonicalRoot: anchor, platform: "darwin", kind: "isolated-worktree", ...options });
}

// Control interleavings without a timing hook in the allocator. Each filesystem
// call, including O_EXCL and the competing release or mkdir, is real.
function withFileCall(method, file, onCall, work) {
  const original = fs[method];
  let inside = false;
  fs[method] = (name, first, ...rest) => {
    const call = () => original(name, first, ...rest);
    if (name !== file || inside) return call();
    inside = true;
    try { return onCall(first, call); }
    finally { inside = false; }
  };
  syncBuiltinESMExports();
  try { return work(); }
  finally { fs[method] = original; syncBuiltinESMExports(); }
}

// The accepted reader uses fetch just like the installed Companion reader.
// Give consecutive samples different sockets and keep a refused response intact.
async function checkFreshPreservationTransport(context, inspector, original) {
  const sockets = new Set();
  let requests = 0, status = 200;
  const server = createServer((request, response) => {
    sockets.add(request.socket);
    requests++;
    response.writeHead(status).end();
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  try {
    const endpoint = JSON.stringify(`http://127.0.0.1:${server.address().port}`);
    writeFileSync(inspector, `export async function inspectCompanionPreservation() {
      const response = await fetch(${endpoint}, { signal: AbortSignal.timeout(1500) });
      if (response.status === 500) throw new Error("private fixture details");
      return { observedStatus: response.status };
    }`);
    const sample = () => inspectVerificationCompanionPreservation(context, { freshTransport: true });
    assert.deepEqual(await sample(), { observedStatus: 200 });
    status = 503;
    assert.deepEqual(await sample(), { observedStatus: 503 });
    status = 500;
    await assert.rejects(sample(), hasCode("verification_preservation_reader_unavailable"));
    assert.equal(requests, 3, "each call took one sample");
    assert.equal(sockets.size, 3, "no sample reused an earlier connection");
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    writeFileSync(inspector, original);
  }
}

async function checkIsolation() {
  mkdirSync(anchor);
  git(anchor, "init", "--initial-branch=main"); git(anchor, "remote", "add", "origin", origin);
  for (const relative of ["apps/augnes_apps", "apps/web_planning"]) {
    mkdirSync(path.join(anchor, relative), { recursive: true });
    writeFileSync(path.join(anchor, relative, ".keep"), "fixture");
  }
  writeFileSync(path.join(anchor, ".gitignore"), ".augnes-local-verification/\nnode_modules/\n.next/\n");
  const inspectorRelative = "plugins/augnes-operator/mcp/companion-service-core.mjs";
  const inspectorSource = "export async function inspectCompanionPreservation({repositoryRoot}) { return {acceptedRoot:repositoryRoot, policy:'accepted-source'}; }\n";
  mkdirSync(path.dirname(path.join(anchor, inspectorRelative)), {recursive:true});
  writeFileSync(path.join(anchor, inspectorRelative), inspectorSource);
  git(anchor, "add", "."); git(anchor, "-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "commit", "-m", "fixture");
  git(anchor, "worktree", "add", "--detach", a, "HEAD"); git(anchor, "worktree", "add", "--detach", b, "HEAD");
  const contextA = admit(a), contextB = admit(b);
  assert.notEqual(contextA.checkout_fingerprint, contextB.checkout_fingerprint);
  assert.equal(contextA.anchor_fingerprint, contextB.anchor_fingerprint);
  assert.equal(assertVerificationContext(contextA, a), contextA);
  // Candidate-only policy/source additions must not be applied to an installed
  // accepted checkout. Calling the candidate inspector would throw here.
  writeFileSync(path.join(a, inspectorRelative), "throw new Error('candidate_inspector_must_not_observe_accepted_service');\n");
  assert.deepEqual(await inspectVerificationCompanionPreservation(contextA), {acceptedRoot:anchor,policy:'accepted-source'});
  await checkFreshPreservationTransport(contextA, path.join(anchor, inspectorRelative), inspectorSource);
  assert.deepEqual((await observeReviewedRevisionSettlementState(contextA)).foreign_checkout_owners, []);
  const settlementOwner=acquireCheckoutVerificationOwnership({repositoryRoot:b});
  const settlementOwnerFile=path.join(b,".augnes-local-verification",CHECKOUT_OWNER_FILE),settlementOwnerBytes=readFileSync(settlementOwnerFile);
  try {
    assert.deepEqual((await observeReviewedRevisionSettlementState(contextA)).foreign_checkout_owners, []);
    const foreign={...settlementOwner.metadata,owner_pid:process.pid+100000};
    writeFileSync(settlementOwnerFile,JSON.stringify(foreign));
    const observed=await observeReviewedRevisionSettlementState(contextA);
    assert.deepEqual(observed.service,{acceptedRoot:anchor,policy:'accepted-source'});
    assert.equal(observed.foreign_checkout_owners.length,1);assert.equal(observed.foreign_checkout_owners[0].owner_pid,foreign.owner_pid);
    assert.deepEqual(JSON.parse(readFileSync(settlementOwnerFile,"utf8")),foreign,"foreign ownership must be read only");
    writeFileSync(settlementOwnerFile,JSON.stringify({...foreign,checkout_fingerprint:"invalid"}));
    await assert.rejects(observeReviewedRevisionSettlementState(contextA),hasCode("revision_settlement_owner_ambiguous"));
    writeFileSync(settlementOwnerFile,settlementOwnerBytes);chmodSync(settlementOwnerFile,0o666);
    await assert.rejects(observeReviewedRevisionSettlementState(contextA),hasCode("revision_settlement_owner_ambiguous"));
  } finally {chmodSync(settlementOwnerFile,0o600);writeFileSync(settlementOwnerFile,settlementOwnerBytes);releaseCheckoutVerificationOwnership(settlementOwner,b);}
  await assert.rejects(inspectVerificationCompanionPreservation({...contextA}), hasCode("verification_context_not_owned"));
  rmSync(path.join(anchor, inspectorRelative));
  symlinkSync(path.join(a, inspectorRelative), path.join(anchor, inspectorRelative));
  await assert.rejects(inspectVerificationCompanionPreservation(contextA), hasCode("companion_preservation_source_invalid"));
  rmSync(path.join(anchor, inspectorRelative)); writeFileSync(path.join(anchor, inspectorRelative), inspectorSource);
  assert.throws(() => assertVerificationContext({ ...contextA }, a), hasCode("verification_context_not_owned"));
  assert.throws(() => assertVerificationContext(contextA, b), hasCode("verification_context_not_owned"));
  assert.throws(() => admit(a, { platform: "linux" }), hasCode("isolated_verification_host_unsupported"));
  assert.throws(() => admit(anchor), hasCode("isolated_verification_checkout_not_distinct"));
  assert.throws(() => admit(a, { kind: "canonical" }), hasCode("unauthorized_repository_root"));
  const clone = path.join(fixture, "clone");
  git(anchor, "clone", "--no-local", anchor, clone); git(clone, "remote", "set-url", "origin", origin);
  assert.throws(() => admit(clone), hasCode("isolated_verification_unregistered_checkout"));
  const alias = path.join(fixture, "alias"); symlinkSync(a, alias);
  assert.throws(() => admit(alias), hasCode("verification_checkout_alias_refused"));
  symlinkSync(b, path.join(a, "node_modules"));
  assert.throws(() => admit(a), hasCode("isolated_resource_alias_refused"));
  rmSync(path.join(a, "node_modules")); mkdirSync(path.join(a, "node_modules"));
  writeFileSync(path.join(b, "external"), "other lane"); linkSync(path.join(b, "external"), path.join(a, "node_modules", "shared"));
  assert.throws(() => assertIsolatedMutableResources(a), hasCode("isolated_resource_alias_refused"));
  rmSync(path.join(a, "node_modules", "shared"));
  symlinkSync(path.join(b, "external"), path.join(a, "node_modules", "shared"));
  assert.throws(() => assertIsolatedMutableResources(a), hasCode("isolated_resource_alias_refused"));
  rmSync(path.join(a, "node_modules", "shared"));
  writeFileSync(path.join(a, "node_modules", "local"), "owned"); symlinkSync("local", path.join(a, "node_modules", "bin"));
  linkSync(path.join(a, "node_modules", "local"), path.join(a, "node_modules", "internal-hardlink"));
  assert.doesNotThrow(() => assertIsolatedMutableResources(a));
  writeFileSync(path.join(a, ".env.local"), "FIXTURE=1");
  assert.throws(() => admit(a), hasCode("isolated_environment_file_refused")); rmSync(path.join(a, ".env.local"));
  git(anchor, "remote", "set-url", "origin", "https://github.com/example/other.git");
  assert.throws(() => admit(a), hasCode("unauthorized_repository_origin")); git(anchor, "remote", "set-url", "origin", origin);
  const saved = path.join(fixture, "a-saved"); renameSync(a, saved); mkdirSync(a);
  assert.throws(() => assertVerificationContext(contextA, a)); rmSync(a, { recursive: true }); renameSync(saved, a);
  assert.equal(assertVerificationContext(contextA, a), contextA);

  // Existing archived assertions read the same layout, using independent files.
  const archive = path.join(anchor, MIGRATED_HISTORICAL_EVIDENCE_ROOT);
  for (const relative of HISTORICAL_INPUT_PATHS) {
    mkdirSync(path.join(archive, relative), { recursive: true });
    writeFileSync(path.join(archive, relative, "evidence.json"), "historical fixture");
  }
  const ownerA = acquireCheckoutVerificationOwnership({ repositoryRoot: a });
  const ownerB = acquireCheckoutVerificationOwnership({ repositoryRoot: b });
  try {
    const prepare = (root, context, checkoutOwner, invocationId) => prepareHistoricalInputs({ repositoryRoot: root, context, checkoutOwner, invocationId });
    const historicalA = prepare(a, contextA, ownerA, invocationA), historicalB = prepare(b, contextB, ownerB, invocationB);
    const file = root => path.join(root, MIGRATED_HISTORICAL_EVIDENCE_ROOT, HISTORICAL_INPUT_PATHS[0], "evidence.json");
    assert.equal(historicalA.content_fingerprint, historicalB.content_fingerprint);
    assert.notEqual(lstatSync(file(a)).ino, lstatSync(file(b)).ino);
    assert.notEqual(lstatSync(file(a)).ino, lstatSync(file(anchor)).ino);
    assert.equal(lstatSync(file(a)).mode & 0o222, 0);
    assert.throws(() => prepare(a, contextA, ownerA, invocationA), hasCode("EEXIST"));
    const unfinished = finishHistoricalInputs(historicalA, { consumersSettled: false });
    assert.equal(unfinished.completed, false); assert(unfinished.failures.includes("resource_consumers_unsettled"));
    assert.equal(finishHistoricalInputs(historicalA, { consumersSettled: true }).completed, true);
    assert.equal(existsSync(path.join(a, ".augnes-history")), false);
    assert.equal(readFileSync(file(b), "utf8"), "historical fixture");
    chmodSync(file(b), 0o600); writeFileSync(file(b), "changed copy");
    const changed = finishHistoricalInputs(historicalB, { consumersSettled: true });
    assert.equal(changed.unchanged, false); assert.equal(changed.completed, true);
    assert(changed.failures.includes("historical_input_changed"));
    assert.equal(readFileSync(file(anchor), "utf8"), "historical fixture");
    const historicalC = prepare(a, contextA, ownerA, invocationA);
    writeFileSync(file(anchor), "changed original");
    assert.equal(finishHistoricalInputs(historicalC, { consumersSettled: true }).unchanged, false);
    rmSync(file(anchor)); symlinkSync(file(b), file(anchor));
    assert.throws(() => prepare(a, contextA, ownerA, invocationA), hasCode("historical_input_alias_refused"));
    rmSync(file(anchor)); writeFileSync(file(anchor), "historical fixture");
    assert.equal(existsSync(path.join(a, ".augnes-history")), false);
  } finally {
    releaseCheckoutVerificationOwnership(ownerA, a); releaseCheckoutVerificationOwnership(ownerB, b);
  }

  assert.equal(verificationCapacityLimit(host), 2);
  assert.equal(verificationCapacityLimit({ ...host, physical_memory_bytes: 16 * 1024 ** 3 }), 1);
  assert.equal(verificationCapacityLimit({ ...host, logical_cpu_count: 8 }), 1);
  const inspect = (capacityHost = host) => inspectVerificationCapacity({ context: contextA, host: capacityHost });
  const empty = { live: 0, quarantined: 0, free: 2, unverified: 0 };
  const capacityDir = path.join(anchor, ".augnes-local-verification", "capacity");
  assert.equal(existsSync(capacityDir), false);
  assert.deepEqual(inspect().counts, empty);
  assert.equal(existsSync(capacityDir), false, "status never initializes slot storage");
  assert.throws(() => acquireVerificationCapacity({ context: contextA, host: { ...host, disk_free_bytes_at_start: 29 * 1024 ** 3 }, invocationId: invocationA }), error => {
    assert.equal(error.code, "verification_capacity_disk_insufficient");
    assert.equal(error.capacity_status.refusal.scope, "host");
    assert.equal(error.capacity_status.disk_required_bytes, 30 * 1024 ** 3);
    assert.deepEqual(error.capacity_status.counts, empty);
    return true;
  });
  const slotRoot = path.join(anchor, ".augnes-local-verification", "capacity", "slot-1");
  const slotFile = path.join(slotRoot, ".augnes-local-verification", CHECKOUT_OWNER_FILE);
  const firstAdmission = () => acquireVerificationCapacity({ context: contextA, host, invocationId: invocationA });
  const externalDirectory = path.join(fixture, "other-storage");
  mkdirSync(externalDirectory);
  withFileCall("mkdirSync", capacityDir, (_options, mkdir) => {
    symlinkSync(externalDirectory, capacityDir, "dir");
    return mkdir();
  }, () => assert.throws(firstAdmission, hasCode("unsafe_local_artifact_directory")));
  assert.equal(existsSync(path.join(externalDirectory, "slot-1")), false);
  rmSync(capacityDir);
  // Failed release retains the exact artifact and cannot admit a successor.
  const unsettledLease = withFileCall("mkdirSync", capacityDir, (_options, mkdir) => {
    mkdir(); // A peer creates the real capacity directory after our absence check.
    return mkdir();
  }, firstAdmission);
  assert.throws(() => releaseVerificationCapacity(unsettledLease, { consumersSettled: false }), hasCode("checkout_owner_consumers_unsettled"));
  assert.equal(existsSync(slotFile), true); rmSync(slotFile); // fixture-owned artifact only
  const replacedLease = acquireVerificationCapacity({ context: contextA, host, invocationId: invocationA });
  const moved = slotFile + ".original"; renameSync(slotFile, moved); writeFileSync(slotFile, readFileSync(moved));
  assert.throws(() => assertVerificationCapacity(replacedLease), hasCode("checkout_owner_identity_changed"));
  assert.throws(() => releaseVerificationCapacity(replacedLease, { consumersSettled: true }), hasCode("checkout_owner_identity_changed"));
  assert.equal(existsSync(slotFile), true); rmSync(slotFile); rmSync(moved);
  async function abandonedFixtureOwner(root, checkout) {
    const result = await runCanonicalChild({ suite: "isolation-contract", label: "abandoned fixture owner", command: process.execPath,
      args: ["--input-type=module", "-e", `import {acquireCheckoutVerificationOwnership} from ${JSON.stringify(moduleUrl("./local-canonical-checkout-ownership.mjs"))}; for (const repositoryRoot of ${JSON.stringify([root, checkout].filter(Boolean))}) acquireCheckoutVerificationOwnership({repositoryRoot});`],
      cwd: fixture, env: process.env, timeoutMs: 10_000 });
    assert.equal(result.exit_code, 0); assert.equal(result.remaining_owned_processes, 0);
  }
  const slot2Root = path.join(path.dirname(slotRoot), "slot-2");
  const slot2File = path.join(slot2Root, ".augnes-local-verification", CHECKOUT_OWNER_FILE);
  const acquire = (capacityHost = host) => acquireVerificationCapacity({
    context: contextA, host: capacityHost, invocationId: invocationA,
  });
  const single = { ...host, logical_cpu_count: 8 };
  const release = lease => releaseVerificationCapacity(lease, { consumersSettled: true });
  for (const boundary of ["exclusive collision", "before marker open", "after marker open"]) {
    const holder = acquire();
    let released = false;
    const admitted = withFileCall("openSync", slotFile, (flags, open) => {
      if (!released && boundary === "exclusive collision" && (flags & fs.constants.O_EXCL)) {
        try { return open(); }
        catch (error) {
          assert.equal(error.code, "EEXIST");
          release(holder);
          released = true;
          throw error;
        }
      }
      if (!released && boundary !== "exclusive collision" && !(flags & fs.constants.O_EXCL)) {
        const descriptor = boundary === "after marker open" ? open() : undefined;
        release(holder);
        released = true;
        if (descriptor !== undefined) return descriptor;
      }
      return open();
    }, () => acquire(single));
    try { assert(released); assert.equal(admitted.slot, 1); }
    finally { release(admitted); }
  }
  const lateHolder = acquire(single);
  let reads = 0;
  const afterObservation = withFileCall("openSync", slotFile, (flags, open) => {
    // The first read identifies the holder. It exits during the next observation.
    if (!(flags & fs.constants.O_EXCL) && ++reads === 2) release(lateHolder);
    return open();
  }, () => acquire(single));
  try { assert(reads >= 2); assert.equal(afterObservation.slot, 1); }
  finally { release(afterObservation); }
  let collisions = 0;
  const finishDuringCollision = (flags, open) => {
    if (!(flags & fs.constants.O_EXCL)) return open();
    const holder = acquireCheckoutVerificationOwnership({ repositoryRoot: slotRoot });
    try { return open(); }
    catch (error) { assert.equal(error.code, "EEXIST"); collisions++; throw error; }
    finally { releaseCheckoutVerificationOwnership(holder, slotRoot); }
  };
  const afterChurn = withFileCall("openSync", slotFile, finishDuringCollision, acquire);
  try { assert.equal(collisions, 2); assert.equal(afterChurn.slot, 2); }
  finally { release(afterChurn); }
  collisions = 0;
  withFileCall("openSync", slotFile, finishDuringCollision,
    () => assert.throws(() => acquire(single), hasCode("verification_capacity_changing")));
  assert.equal(collisions, 2);

  // A different physical marker with identical bytes is not a disappearance.
  const holder = acquire();
  let replacedWhileReading = false;
  try {
    withFileCall("openSync", slotFile, (flags, open) => {
      if (!replacedWhileReading && !(flags & fs.constants.O_EXCL)) {
        renameSync(slotFile, moved);
        writeFileSync(slotFile, readFileSync(moved), { mode: 0o600 });
        replacedWhileReading = true;
      }
      return open();
    }, () => assert.throws(acquire, hasCode("checkout_owner_ambiguous")));
    assert(replacedWhileReading);
    assert.equal(existsSync(slot2File), false);
  } finally {
    if (replacedWhileReading) { rmSync(slotFile); renameSync(moved, slotFile); }
    release(holder);
  }
  // Even an unlinked marker must be refused if the pinned bytes we read were invalid.
  const malformed = acquireCheckoutVerificationOwnership({ repositoryRoot: slotRoot });
  const ownerBytes = readFileSync(slotFile);
  try {
    writeFileSync(slotFile, "{}");
    withFileCall("openSync", slotFile, (flags, open) => {
      const fd = open();
      if (!(flags & fs.constants.O_EXCL)) renameSync(slotFile, moved);
      return fd;
    }, () => assert.throws(acquire, hasCode("checkout_owner_ambiguous")));
    assert.equal(existsSync(slot2File), false);
  } finally {
    if (existsSync(moved)) renameSync(moved, slotFile);
    writeFileSync(slotFile, ownerBytes);
    releaseCheckoutVerificationOwnership(malformed, slotRoot);
  }
  for (const [root, file, freeSlot] of [[slotRoot, slotFile, 2], [slot2Root, slot2File, 1]]) {
    await abandonedFixtureOwner(root);
    const before = readFileSync(file), inode = lstatSync(file).ino;
    const marker = inspectCheckoutVerificationMarker(root);
    assert.deepEqual(marker.bytes, before);
    assert.equal(marker.identity.ino, String(lstatSync(file, { bigint: true }).ino));
    assert.equal(marker.identity.sha256, createHash("sha256").update(before).digest("hex"));
    assert.equal(marker.state, "quarantined");
    assert.deepEqual(inspect().counts, { live: 0, quarantined: 1, free: 1, unverified: 0 });
    const admitted = acquire();
    try {
      assert.equal(admitted.slot, freeSlot);
      assert.throws(acquire, error => {
        assert.equal(error.code, "verification_capacity_busy");
        assert.equal(error.capacity_status.refusal.scope, "capacity");
        assert.deepEqual(error.capacity_status.counts, { live: 1, quarantined: 1, free: 0, unverified: 0 });
        return true;
      });
    } finally { releaseVerificationCapacity(admitted, { consumersSettled: true }); }
    assert.throws(() => acquire(single), hasCode(freeSlot === 2 ? "verification_capacity_busy" : "verification_capacity_limit_conflict"));
    assert.deepEqual(readFileSync(file), before);
    assert.equal(lstatSync(file).ino, inode);
    writeFileSync(file, "{}");
    assert.deepEqual(inspect().counts, { live: 0, quarantined: 0, free: 1, unverified: 1 });
    assert.deepEqual(inspect().refusal, { scope: "host", code: "checkout_owner_ambiguous" });
    assert.throws(acquire, hasCode("checkout_owner_ambiguous"));
    assert.equal(existsSync(freeSlot === 1 ? slotFile : slot2File), false);
    rmSync(file);
  }

  // Synchronize two real processes before admission, then keep the winner's
  // lease until both have recorded their result. Both inspect the same orphan.
  await abandonedFixtureOwner(slotRoot, b);
  const artifactDir = path.join(b, ".augnes-local-verification");
  const retained = [CHECKOUT_OWNER_FILE, "attempt.json", "receipt.json"].map(name => path.join(artifactDir, name));
  for (const file of retained.slice(1)) writeFileSync(file, JSON.stringify({ invocation: invocationB }));
  const snapshot = () => retained.map(file => [lstatSync(file).ino, readFileSync(file)]);
  const preserved = snapshot();
  const original = readFileSync(slotFile);
  const contender = async (id, peer) => {
    const result = await runCanonicalChild({
      suite: "isolation-contract", label: "last free slot", command: process.execPath,
      cwd: fixture, env: process.env, timeoutMs: 10_000,
      args: ["--input-type=module", "-e", `
        import { existsSync, writeFileSync } from "node:fs";
        import { setTimeout as delay } from "node:timers/promises";
        import { admitVerificationContext } from ${JSON.stringify(moduleUrl("./local-canonical-verification-context.mjs"))};
        import { acquireVerificationCapacity, releaseVerificationCapacity } from ${JSON.stringify(moduleUrl("./local-canonical-capacity.mjs"))};
        const context = admitVerificationContext(${JSON.stringify({ repositoryRoot: a, canonicalRoot: anchor, platform: "darwin", kind: "isolated-worktree" })});
        const waitFor = async file => { while (!existsSync(file)) await delay(5); };
        writeFileSync("${id}.ready", "");
        await waitFor("${peer}.ready");
        let lease, outcome;
        try {
          lease = acquireVerificationCapacity({ context, host: ${JSON.stringify(host)}, invocationId: ${JSON.stringify(invocationA)} });
          outcome = String(lease.slot);
        } catch (error) {
          if (!["verification_capacity_busy", "checkout_owner_ambiguous"].includes(error.code)) throw error;
          outcome = "refused";
        }
        try {
          writeFileSync("${id}.result", outcome);
          await waitFor("${peer}.result");
        } finally { if (lease) releaseVerificationCapacity(lease, { consumersSettled: true }); }
      `],
    });
    assert.equal(result.exit_code, 0);
    assert.equal(result.remaining_owned_processes, 0);
  };
  await Promise.all([contender("left", "right"), contender("right", "left")]);
  assert.deepEqual(["left", "right"].map(id => readFileSync(path.join(fixture, id + ".result"), "utf8")).sort(), ["2", "refused"]);
  await abandonedFixtureOwner(slot2Root);
  assert.deepEqual(inspect().counts, { live: 0, quarantined: 2, free: 0, unverified: 0 });
  assert.throws(acquire, hasCode("verification_capacity_busy"));
  rmSync(slot2File);
  assert.deepEqual(readFileSync(slotFile), original);
  assert.deepEqual(snapshot(), preserved);
  for (const file of retained) rmSync(file);
  rmSync(slotFile);
  await abandonedFixtureOwner(anchor);
  assert.equal(inspect().canonical_owner, "unaccounted");
  assert.deepEqual(inspect().refusal, { scope: "host", code: "verification_unaccounted_canonical_owner" });
  assert.throws(() => acquireVerificationCapacity({ context: contextA, host, invocationId: invocationA }), hasCode("verification_unaccounted_canonical_owner"));
  assert.equal(existsSync(slotFile), false);
  rmSync(path.join(anchor, ".augnes-local-verification", CHECKOUT_OWNER_FILE));
  const sameProcessCheckout = acquireCheckoutVerificationOwnership({ repositoryRoot: anchor });
  try {
    assert.equal(inspect().canonical_owner, "unaccounted");
    assert.throws(acquire, hasCode("verification_unaccounted_canonical_owner"));
    assert.equal(existsSync(slotFile), false);
  } finally { releaseCheckoutVerificationOwnership(sameProcessCheckout, anchor); }
  const leaseA = acquireVerificationCapacity({ context: contextA, host, invocationId: invocationA }); leases.push(leaseA);
  const leaseB = acquireVerificationCapacity({ context: contextB, host, invocationId: invocationB }); leases.push(leaseB);
  assert.deepEqual(inspect().counts, { live: 2, quarantined: 0, free: 0, unverified: 0 });
  assert.notEqual(leaseA.slot, leaseB.slot); assert.notEqual(leaseA.ownership_id, leaseB.ownership_id);
  assert.throws(() => acquireVerificationCapacity({ context: contextA, host, invocationId: invocationA }), hasCode("verification_capacity_busy"));
  assert.equal(assertVerificationCapacity(leaseB), true);
  assert.throws(() => acquireVerificationCapacity({ context: contextA, host: { ...host, logical_cpu_count: 8 }, invocationId: invocationA }), hasCode("verification_capacity_limit_conflict"));
  const busyChild = await runCanonicalChild({
    suite: "isolation-contract", label: "capacity contender", command: process.execPath,
    args: ["--input-type=module", "-e", `
      import {admitVerificationContext} from ${JSON.stringify(moduleUrl("./local-canonical-verification-context.mjs"))};
      import {acquireVerificationCapacity} from ${JSON.stringify(moduleUrl("./local-canonical-capacity.mjs"))};
      const context = admitVerificationContext(${JSON.stringify({ repositoryRoot: b, canonicalRoot: anchor, platform: "darwin", kind: "isolated-worktree" })});
      try { acquireVerificationCapacity({context,host:${JSON.stringify(host)},invocationId:${JSON.stringify(invocationB)}}); process.exitCode=2; }
      catch(e) { if(e.code!=="verification_capacity_busy") throw e; }
    `], cwd: fixture, env: process.env, timeoutMs: 10_000,
  });
  assert.equal(busyChild.exit_code, 0); assert.equal(busyChild.remaining_owned_processes, 0);
  if (process.argv.length === 3 && process.argv[2] === "--capacity-only") {
    console.log(JSON.stringify({ test: "local-canonical-capacity", status: "pass", evidence: "contract_fixtures_not_deciding" }));
    return;
  }

  for (const id of [invocationA, invocationB]) resources.push(createIsolatedInvocationResources(id));
  const [resourceA, resourceB] = resources;
  const envA = isolatedInvocationEnvironment(resourceA), envB = isolatedInvocationEnvironment(resourceB);
  for (const key of ["HOME", "TMPDIR", "AUGNES_DB_PATH", "AUGNES_RUNTIME_STATE_DIR", "npm_config_cache", "npm_config_devdir"])
    assert.notEqual(envA[key], envB[key]);
  for (const key of ["OPENAI_API_KEY", "GH_TOKEN", "GITHUB_TOKEN", "CODEX_HOME"])
    assert.equal(Object.hasOwn(envA, key), false);
  // Exercise a real nested tsx IPC server, not a shortened-path string check.
  // macOS refused this under its long default temp root plus an outer lane root.
  const nestedSocket = await runCanonicalChild({ suite: "isolation-contract", label: "nested tsx socket", command: process.execPath,
    args: ["--input-type=module", "-e", `
      import assert from 'node:assert/strict';
      import {createCanonicalTestResourceRoot,buildCanonicalChildEnvironment,cleanupCanonicalTestResources} from ${JSON.stringify(moduleUrl("./canonical-test-environment.mjs"))};
      import {runCanonicalChild} from ${JSON.stringify(moduleUrl("./canonical-child-runner.mjs"))};
      const owner=createCanonicalTestResourceRoot('ag-c01-');
      try { const result=await runCanonicalChild({suite:'nested-socket',label:'tsx IPC',command:process.execPath,
        args:[${JSON.stringify(path.resolve("node_modules/tsx/dist/cli.mjs"))},'--eval','console.log("socket-bound")'],cwd:process.cwd(),
        env:buildCanonicalChildEnvironment({temporaryRoot:owner.root}),resourceOwner:owner,timeoutMs:10000});
        assert.equal(result.exit_code,0);assert.equal(result.cleanup_completed,true);assert.equal(result.remaining_owned_processes,0);
      } finally { assert.equal(cleanupCanonicalTestResources([owner])[0].completed,true); }
    `], cwd: process.cwd(), env: envA, timeoutMs: 15_000 });
  assert.equal(nestedSocket.exit_code, 0); assert.equal(nestedSocket.remaining_owned_processes, 0);
  const childScript = `
    const fs = require('node:fs'), net = require('node:net');
    let count=0; const file=process.env.AUGNES_DB_PATH;
    const server=net.createServer(s=>{count++;fs.writeFileSync(file,String(count));s.end(String(count));});
    server.listen(0,'127.0.0.1',()=>process.stdout.write(JSON.stringify({port:server.address().port})+'\\n'));
  `;
  function start(resource, env, label) {
    const controller = new AbortController(); controllers.push(controller);
    let resolveReady, rejectReady, output = "";
    const ready = new Promise((resolve, reject) => { resolveReady = resolve; rejectReady = reject; });
    const timer = setTimeout(() => rejectReady(new Error("fixture_ready_timeout")), 5000);
    const run = runCanonicalChild({ suite: "isolation-contract", label, command: process.execPath, args: ["-e", childScript],
      cwd: fixture, env, signal: controller.signal, timeoutMs: 10_000,
      stdout: { write(chunk) { output += chunk; if (output.includes("\n")) { clearTimeout(timer); resolveReady(JSON.parse(output.trim())); } } },
    }).then(result => { completed.set(resource, result); return result; }).finally(() => clearTimeout(timer));
    pending.push(run); return { ready, run, controller };
  }
  const laneA = start(resourceA, envA, "fixture lane A"), laneB = start(resourceB, envB, "fixture lane B");
  const [readyA, readyB] = await Promise.all([laneA.ready, laneB.ready]);
  const { createConnection } = await import("node:net");
  const request = port => new Promise((resolve, reject) => {
    const socket = createConnection({ host: "127.0.0.1", port }); let result = "";
    socket.setTimeout(2000, () => socket.destroy(new Error("fixture_socket_timeout")));
    socket.on("data", chunk => result += chunk); socket.on("end", () => resolve(result)); socket.on("error", reject);
  });
  assert.deepEqual(await Promise.all([request(readyA.port), request(readyB.port)]), ["1", "1"]);
  laneA.controller.abort(); const cancelled = await laneA.run;
  assert.equal(cancelled.cancelled, true); assert.equal(cancelled.timed_out, false);
  assert.equal(cancelled.cleanup_completed, true); assert.equal(cancelled.remaining_owned_processes, 0);
  assert.equal(canonicalChildAcceptanceFailure({ ...cancelled, exit_code: 0 }, { suite: "fixture", timeoutMs: 10_000 }).code, "canonical_child_cancelled");
  assert.equal(cleanupIsolatedInvocationResources(resourceA, { consumersSettled: true }).completed, true);
  resources.splice(resources.indexOf(resourceA), 1);
  assert.equal(existsSync(envA.TMPDIR), false); assert.equal(existsSync(envB.TMPDIR), true);
  assert.equal(await request(readyB.port), "2"); assert.equal(readFileSync(envB.AUGNES_DB_PATH, "utf8"), "2");
  const unsettled = cleanupIsolatedInvocationResources(resourceB, { consumersSettled: false });
  assert.equal(unsettled.completed, false); assert(unsettled.failures.includes("resource_consumers_unsettled"));
  laneB.controller.abort(); const bResult = await laneB.run;
  assert.equal(bResult.cleanup_completed, true); assert.equal(bResult.remaining_owned_processes, 0);
  assert.equal(cleanupIsolatedInvocationResources(resourceB, { consumersSettled: true }).completed, true);
  resources.splice(resources.indexOf(resourceB), 1);
  assert.equal(existsSync(envB.TMPDIR), false);
  await assert.rejects(() => request(readyA.port)); await assert.rejects(() => request(readyB.port));
  assert.equal(releaseVerificationCapacity(leaseA, { consumersSettled: true }).released, true); leases.splice(leases.indexOf(leaseA), 1);
  assert.equal(assertVerificationCapacity(leaseB), true);
  assert.equal(releaseVerificationCapacity(leaseB, { consumersSettled: true }).released, true); leases.splice(leases.indexOf(leaseB), 1);
  const owner = acquireCheckoutVerificationOwnership({ repositoryRoot: a });
  try { assert.throws(() => acquireCheckoutVerificationOwnership({ repositoryRoot: a }), hasCode("checkout_owner_busy")); }
  finally { releaseCheckoutVerificationOwnership(owner, a); }
  console.log(JSON.stringify({ test: "local-canonical-isolation", status: "pass", evidence: "contract_fixtures_not_deciding",
    registered_worktree_admission: true, aliases_and_shared_mutable_state_refused: true, bounded_capacity: true,
    interprocess_capacity_contention: true, orphan_retained_and_free_slot_exclusive: true, bounded_release_race_reobservation: true,
    read_only_capacity_diagnostics: true, replaced_unsettled_capacity_refused: true, unaccounted_canonical_owner_refused: true, cancelled_A_leaves_B_working: true, unsettled_resources_refused: true,
    private_outer_environment: true, private_historical_inputs: true, actual_nested_tsx_socket: true, owned_processes_and_listeners: 0 }));
}

try {
  await checkIsolation();
} finally {
  for (const controller of controllers) controller.abort();
  await Promise.allSettled(pending);
  for (const resource of resources) {
    const result = completed.get(resource);
    assert.equal(cleanupIsolatedInvocationResources(resource, { consumersSettled: result?.cleanup_completed === true && result?.remaining_owned_processes === 0 }).completed, true);
  }
  for (const lease of leases) releaseVerificationCapacity(lease, { consumersSettled: true });
  assert.equal(cleanupCanonicalTestResources([fixtureOwner])[0].completed, true);
}
