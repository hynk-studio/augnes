import assert from "node:assert/strict";
import childProcess, { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { createCanonicalTestResourceRoot, cleanupCanonicalTestResources } from "./canonical-test-environment.mjs";
import { beginAttempt, finishAttempt, inspectAttemptHistory, inspectAttemptRecords } from "./local-canonical-attempts.mjs";
import { acquireCheckoutVerificationOwnership, checkoutVerificationFingerprint, releaseCheckoutVerificationOwnership } from "./local-canonical-checkout-ownership.mjs";
import { freezeInputContract, digest } from "./local-canonical-inputs.mjs";
import { INTERRUPTION_BOOT_SCHEMA, INTERRUPTION_SCHEMA, interruptionGrantText, observeInterruptionAuthorization } from "./local-canonical-interruption-authority.mjs";
import { recordInterruptionConsumerSettlement } from "./local-canonical-interruption-witness.mjs";
import { finalizeReceipt } from "./local-canonical-receipt.mjs";
import { physicalFingerprint } from "./local-canonical-verification-context.mjs";
import { prepareVerificationTask } from "./prepare-local-canonical-interruption.mjs";

const script = fileURLToPath(import.meta.url);
const artifact = ".augnes-local-verification";
const branch = "feature/interrupted";
const repo = "hynk-studio/augnes";
const phaseIds = ["unit", "authority"];
const selected = digest({ phases: phaseIds });
const pause = new Int32Array(new SharedArrayBuffer(4));
const read = file => JSON.parse(fs.readFileSync(file, "utf8"));
const write = (file, value) => fs.writeFileSync(file, JSON.stringify(value) + "\n", { flag: "wx", mode: 0o600 });
const git = (root, ...args) => execFileSync("git", ["-C", root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const familyPath = (root, id) => path.join(root, "anchor", artifact, "families", id);
const receiptPath = (root, attempt) => path.join(root, artifact, "receipts", attempt.attempt_id + ".json");

function releaseConsumers(root, owner, attempt) {
  execFileSync(process.execPath, ["-e", ""], { stdio: "pipe" });
  const cleanup = { completed: true, exit_observed: true, streams_closed: true, remaining_owned_processes: 0 };
  assert.ok(recordInterruptionConsumerSettlement({ repositoryRoot: root, checkoutOwner: owner, attempt,
    checkoutConsumersSettled: true, cleanupComplete: true, serviceLifecycleRestored: true,
    maintenanceAttempted: false, phaseReceipts: [{ status: "pass", cleanup }] }));
}

function input(repositoryRoot, head, tree, macRequirement = null) {
  return freezeInputContract({ resources: [{ id: "fixture", file: path.join(repositoryRoot, "file"), classification: "execution" }],
    pathKind: "isolated-model-free-v1", binding: { head, tree, selection_sha256: selected,
      ...(macRequirement ? { mac_requirement_sha256: digest(macRequirement) } : {}),
      phase_environment_fingerprints: phaseIds.map(id => ({ id, fingerprint: digest(id) })) } });
}

function receipt(attempt, repositoryRoot, base, finishedAt = new Date().toISOString()) {
  const interrupted = attempt.source_correction?.kind === "interruption_successor";
  return finalizeReceipt({ receipt_version: 4, run: { id: attempt.attempt_id, finished_at: finishedAt },
    repository: { head_sha: attempt.head, tree_sha: attempt.tree, base_sha: base, branch: interrupted ? null : branch, detached: interrupted },
    attempt, evidence: { mode: "changed" }, verification_context: {kind: "isolated-worktree",
      anchor_fingerprint: physicalFingerprint(path.join(path.dirname(repositoryRoot), "anchor"))},
    checkout_ownership: { checkout_fingerprint: checkoutVerificationFingerprint(repositoryRoot) },
    inputs: { binding: { selection_sha256: selected } }, phases: phaseIds.map(id => ({ id })),
    outcome: { disposition: "completed_success" }, cleanup: { completed: true } });
}

async function observer(proof, at) {
  const user = { id: 17, type: "User", login: "maintainer" };
  const ref = (ref, sha) => ({ repo: { full_name: repo }, ref, sha });
  return observeInterruptionAuthorization(proof, {
    async pullRequest() { return { number: proof.pull_request, state: "open", base: ref("main", proof.base), head: ref(branch, proof.head) }; },
    async grant() { return { id: proof.grant_comment_id, user, issue_url: "https://api.github.com/repos/" + repo + "/issues/" + proof.pull_request,
      created_at: at, updated_at: at, body: interruptionGrantText(proof) }; },
    async permission() { return { user, permission: "admin" }; },
  });
}

function installOriginalPair(root, state, {finishedAt = state.previous.started_at, failed = null} = {}) {
  const oldRoot = path.join(root, "old"), old = state.previous;
  let saved = receipt(old, oldRoot, state.proof.base, finishedAt);
  if (failed) saved = finalizeReceipt({...saved, outcome:{disposition:"product_failure"}, phases:[{id:failed, status:"failure"}]});
  const original = receiptPath(oldRoot, old), terminal = path.join(familyPath(root, old.family_id), "completion-1.json");
  fs.mkdirSync(path.dirname(original), { recursive: true, mode: 0o700 });
  write(original, saved);
  write(terminal, {contract: old.contract, attempt_id: old.attempt_id, receipt_fingerprint: saved.integrity.content_fingerprint,
    disposition: saved.outcome.disposition, cleanup_complete: true, infrastructure_code: null, finished_at: finishedAt});
  return { original, terminal, saved };
}

function taskPlan(root, label, previous, maximum = null, changes = {}, taskScope = null) {
  const anchorRoot = path.join(root, "anchor"), repositoryRoot = path.join(root, label);
  const base = git(anchorRoot, "rev-parse", "HEAD^"), head = git(repositoryRoot, "rev-parse", "HEAD");
  const ref = (ref, sha) => ({repo:{full_name:repo}, ref, sha});
  const pr = {number:3, state:"open", base:ref("main",base), head:ref(branch,head)};
  return prepareVerificationTask({anchorRoot, repositoryRoot, pr, taskScope,
    identity:{head_sha:head, branch:label === "old" ? branch : null, detached:label !== "old", worktree_dirty:false},
    previousCheckout:previous ? path.join(root,previous) : null,
    target:{pull_request:3, base, head, selection_sha256:selected, phase_ids:phaseIds, maximum_total_attempts:maximum, ...changes}});
}

function initial(root, legacy, taskLimit) {
  const anchorRoot = path.join(root, "anchor"), repositoryRoot = path.join(root, "old");
  const head = git(repositoryRoot, "rev-parse", "HEAD"), tree = git(repositoryRoot, "rev-parse", "HEAD^{tree}");
  const owner = acquireCheckoutVerificationOwnership({ repositoryRoot }), inputs = input(repositoryRoot, head, tree);
  const attempt = beginAttempt({ anchorRoot, repositoryRoot, checkoutOwner: owner, branch, head, tree, runId: "original",
    ...(taskLimit !== undefined ? { task:taskPlan(root,"old",null,taskLimit,{},taskLimit === null ? "pull-request" : "exact").task, acceptedMain:git(anchorRoot,"rev-parse","HEAD^") } : {}),
    contractFingerprint: inputs.snapshot().fingerprint, inputContract: inputs });
  if (legacy) {
    // Model the earlier format and a writer that exited before releasing its marker or publishing a receipt.
    const file = path.join(familyPath(root, attempt.family_id), "attempt-1.json");
    const record = read(file);
    delete record.consumer_settlement_sha256;
    fs.writeFileSync(file, JSON.stringify(record) + "\n");
    return;
  }
  releaseConsumers(repositoryRoot, owner, attempt);
  releaseCheckoutVerificationOwnership(owner, repositoryRoot);
}

async function candidate(root, label, action) {
  const anchorRoot = path.join(root, "anchor"), repositoryRoot = path.join(root, label);
  const state = read(path.join(root, "request.json")), proof = state.proof;
  const owner = acquireCheckoutVerificationOwnership({repositoryRoot});
  try {
    const inputs = input(repositoryRoot, proof.head, proof.tree, action === "change-mac-scope" ? "different observation" : null);
    const observation = await observer(proof, state.at);
    let observations = 0;
    const assertCurrent = () => {
      if (++observations === 1 && action === "race") {
        write(path.join(root, label + ".ready"), true);
        const deadline = Date.now() + 10000;
        while (!fs.existsSync(path.join(root, "start"))) {
          if (Date.now() > deadline) throw new Error("fixture barrier expired");
          Atomics.wait(pause, 0, 0, 10);
        }
      }
      if (observations === 2 && action === "restore") installOriginalPair(root, state);
    };
    const attempt = beginAttempt({ anchorRoot, repositoryRoot, checkoutOwner: owner, branch: null, head: proof.head, tree: proof.tree,
      runId: label + "-run", contractFingerprint: inputs.snapshot().fingerprint, inputContract: inputs, acceptedMain: proof.base,
      interruption: {proof, observation}, assertCurrent });
    if (action === "abandon") releaseConsumers(repositoryRoot, owner, attempt);
    else {
      const saved = receipt(attempt, repositoryRoot, proof.base), file = receiptPath(repositoryRoot, attempt);
      fs.mkdirSync(path.dirname(file), {recursive: true, mode:0o700});
      write(file, saved);
      finishAttempt(attempt, {receiptFingerprint:saved.integrity.content_fingerprint, disposition:saved.outcome.disposition, cleanupComplete:true});
    }
    write(path.join(root, label + ".result"), {admitted: true, attempt});
  } catch (error) {
    if (!error.code) throw error;
    write(path.join(root, label + ".result"), {admitted: false, code:error.code});
  } finally { releaseCheckoutVerificationOwnership(owner, repositoryRoot); }
}

function fixture(root, name, {legacy = false, taskLimit} = {}) {
  const dir = path.join(root, name), anchor = path.join(dir, "anchor");
  fs.mkdirSync(anchor, {recursive:true});
  git(anchor, "init", "--initial-branch=main");
  git(anchor, "config", "user.name", "Fixture"); git(anchor, "config", "user.email", "fixture@example.invalid");
  git(anchor, "remote", "add", "origin", "https://github.com/" + repo + ".git");
  fs.writeFileSync(path.join(anchor, "file"), "old"); git(anchor, "add", "file"); git(anchor, "commit", "-m", "initial");
  git(anchor, "worktree", "add", "-b", branch, path.join(dir, "old"));
  if (taskLimit === null) {
    const old = path.join(dir, "old");
    fs.writeFileSync(path.join(old, "file"), "first PR revision");
    git(old, "commit", "-am", "first PR revision");
  }
  fs.writeFileSync(path.join(anchor, "file"), "updated"); git(anchor, "commit", "-am", "updated");
  if (typeof taskLimit === "number") git(path.join(dir,"old"), "merge", "--ff-only", "main");
  for (const label of ["one","two","three"]) git(anchor, "worktree", "add", "--detach", path.join(dir, label), "HEAD");
  execFileSync(process.execPath, [script, "initial", ...(legacy ? ["legacy"] : taskLimit !== undefined ? ["task", JSON.stringify(taskLimit)] : [])], {cwd:dir});
  return dir;
}

function request(root, predecessor, grantId, at, adjust = {}) {
  const anchorRoot = path.join(root, "anchor"), repositoryRoot = path.join(root, "three");
  const history = inspectAttemptHistory({anchorRoot, repositoryRoot, branch});
  const proof = { schema:INTERRUPTION_SCHEMA, kind:"interruption_successor", pull_request:3, branch,
    base:git(anchorRoot, "rev-parse", "HEAD^"), head:git(anchorRoot, "rev-parse", "HEAD"), tree:git(anchorRoot, "rev-parse", "HEAD^{tree}"),
    selection_sha256:selected, phase_ids:[...phaseIds], prior_family_id:history.family_id, prior_number:history.number,
    prior_attempt_id:history.attempt_id, prior_reservation_sha256:history.prior_reservation_sha256,
    ...(predecessor ? {prior_checkout_fingerprint:checkoutVerificationFingerprint(path.join(root, predecessor))} : {}),
    consumed_attempts:history.consumed_attempts, maximum_total_attempts:history.consumed_attempts + 1, grant_comment_id:grantId, ...adjust };
  const state = { proof, previous:history.previous, at:at ?? new Date().toISOString() };
  const file = path.join(root, "request.json");
  if (fs.existsSync(file)) fs.unlinkSync(file);
  write(file, state);
  return state;
}

function invoke(root, label, action) {
  execFileSync(process.execPath, [script, label, action], {cwd:root, stdio:["ignore","ignore","inherit"]});
  return read(path.join(root, label + ".result"));
}

async function raceAndReadStock(root, state) {
  const labels = ["one","two"];
  const exits = labels.map(label => once(spawn(process.execPath, [script, label, "race"], {cwd:root, stdio:["ignore","ignore","inherit"]}), "exit"));
  const deadline = Date.now() + 10000;
  while (!labels.every(label=>fs.existsSync(path.join(root,label+".ready")))) {
    if (Date.now()>deadline) throw new Error("contenders did not arrive");
    await delay(10);
  }
  write(path.join(root,"start"),true);
  assert.deepEqual(await Promise.all(exits), [[0,null],[0,null]]);
  const results = labels.map(label=>read(path.join(root,label+".result")));
  assert.equal(results.filter(row=>row.admitted).length,1);
  assert.ok(results.some(result => ["attempt_candidate_superseded","attempt_family_mutation_busy","interruption_latest_unsettled_required"].includes(result.code)),
    JSON.stringify(results.map(row=>row.code ?? "admitted")));
  const winner = results.findIndex(row=>row.admitted), attempt = results[winner].attempt;
  const anchorRoot = path.join(root,"anchor"), repositoryRoot = path.join(root,labels[winner]);
  const saved = read(receiptPath(repositoryRoot,attempt));
  const context = {anchorRoot,repositoryRoot,receipt:saved,interruptionAuthorization:await observer(state.proof,state.at)};
  assert.equal(inspectAttemptRecords(context),true);
  assert.equal(inspectAttemptRecords({...context,interruptionAuthorization:{...context.interruptionAuthorization}}),false);
  assert.equal(inspectAttemptRecords({...context,receipt:{...saved,repository:{...saved.repository,detached:false}}}),false);
  assert.equal(inspectAttemptRecords({...context,receipt:{...saved,phases:[...saved.phases].reverse()}}),false);
  const source = familyPath(root,state.previous.family_id), edgeFile = path.join(source,"correction-successor.json");
  const edgeBytes = fs.readFileSync(edgeFile), originalRaw = fs.readFileSync(path.join(source,"attempt-1.json"));
  assert.equal(digest(originalRaw),state.proof.prior_reservation_sha256);
  assert.equal(read(edgeFile).predecessor_outcome,"unknown");
  assert.deepEqual(fs.readdirSync(source).sort(),["attempt-1.json","correction-successor.json"]);
  assert.equal(invoke(root,"three","ordinary").admitted,false);
  assert.equal(inspectAttemptHistory({anchorRoot,repositoryRoot,branch}).consumed_attempts,2);
  return {context, source, edgeFile, originalRaw, edgeBytes};
}

async function raceAndStock(root) {
  const state = request(root,"old",47);
  const {context,source,edgeFile,originalRaw,edgeBytes} = await raceAndReadStock(root, state);
  const anchorRoot = context.anchorRoot;
  // Quarantined original runs only regain their genuine historical outcome
  // from a matching pair that predates the new invocation.
  const late = installOriginalPair(root,state), terminalBytes = fs.readFileSync(late.terminal);
  assert.equal(inspectAttemptRecords(context),true);
  assert.equal(inspectAttemptRecords({anchorRoot,repositoryRoot:path.join(root,"old"),receipt:late.saved}),false);
  fs.unlinkSync(late.terminal); assert.equal(inspectAttemptRecords(context),false);
  write(late.terminal,{...JSON.parse(terminalBytes),receipt_fingerprint:"0".repeat(64)});
  assert.equal(inspectAttemptRecords(context),false);
  fs.unlinkSync(late.terminal);
  write(late.terminal,{...JSON.parse(terminalBytes),finished_at:"2099-01-01T00:00:00.000Z"});
  assert.equal(inspectAttemptRecords(context),false);
  fs.unlinkSync(late.terminal); fs.writeFileSync(late.terminal,terminalBytes,{flag:"wx",mode:0o600});
  assert.equal(inspectAttemptRecords(context),true);
  assert.deepEqual(fs.readFileSync(edgeFile),edgeBytes);
  assert.deepEqual(fs.readFileSync(path.join(source,"attempt-1.json")),originalRaw);
}

async function lateFailure(root, sameSource) {
  const anchorRoot = path.join(root,"anchor"), repositoryRoot = path.join(root,"one"), oldRoot = path.join(root,"old");
  const oldHead = git(oldRoot,"rev-parse","HEAD");
  if (sameSource) git(repositoryRoot,"checkout","--detach",oldHead);
  const state = request(root,"old",71,null,sameSource ? {head:oldHead,tree:git(oldRoot,"rev-parse","HEAD^{tree}")} : {});
  const result = invoke(root,"one","ordinary");
  assert.equal(result.admitted,true);
  const saved = read(receiptPath(repositoryRoot,result.attempt)), issues = [];
  const context = {anchorRoot,repositoryRoot,receipt:saved,interruptionAuthorization:await observer(state.proof,state.at),
    onInterruptionConflict:issue=>issues.push(issue)};
  const nonoverlap=installOriginalPair(root,state,{failed:"unselected"});
  assert.equal(inspectAttemptRecords(context),true);
  fs.unlinkSync(nonoverlap.original); fs.unlinkSync(nonoverlap.terminal);
  installOriginalPair(root,state,{failed:phaseIds[0]});
  assert.equal(inspectAttemptRecords(context),!sameSource);
  assert.deepEqual(issues,sameSource ? ["receipt_interruption_conflicting_product_failure"] : []);
  assert.equal(inspectAttemptHistory({anchorRoot,repositoryRoot,branch}).consumed_attempts,2);
}

async function cumulative(root) {
  const first = request(root,"old",61);
  assert.equal(invoke(root,"one","abandon").admitted,true);
  const result=read(path.join(root,"one.result")), mirror=path.join(familyPath(root,result.attempt.family_id),"attempt-1.json");
  const original=fs.readFileSync(mirror);
  fs.unlinkSync(mirror); // Simulate a death after durable claim, before target copy.
  assert.equal(invoke(root,"two","ordinary").admitted,false);
  assert.deepEqual(fs.readFileSync(mirror),original);
  fs.unlinkSync(path.join(root,"two.result"));
  const second=request(root,"one",62);
  assert.equal(second.proof.consumed_attempts,2);
  assert.equal(second.proof.maximum_total_attempts,3);
  assert.notEqual(second.proof.prior_family_id,first.proof.prior_family_id);
  assert.equal(invoke(root,"two","ordinary").admitted,true);
  const tip=inspectAttemptHistory({anchorRoot:path.join(root,"anchor"),repositoryRoot:path.join(root,"three"),branch});
  assert.equal(tip.consumed_attempts,3);
  assert.deepEqual(tip.used_grants,[61,62]);
  assert.equal(tip.completion_present,true);
}

// Installed only in disposable fixture processes; all Git worktrees and attempt files are real.
function simulateKernelBoot(seconds) {
  const readFile = fs.readFileSync, spawnSync = childProcess.spawnSync;
  fs.readFileSync = (file, ...args) => file === "/proc/stat" ? `btime ${seconds}\n` : readFile(file, ...args);
  childProcess.spawnSync = (command, args, ...rest) => {
    if (command === "/usr/sbin/sysctl" && args.join(" ") === "-n kern.boottime") {
      return {status: 0, stdout: `{ sec = ${seconds}, usec = 0 }\n`};
    }
    return spawnSync(command, args, ...rest);
  };
  syncBuiltinESMExports();
}

async function bootSuccessor(root) {
  const anchorRoot = path.join(root, "anchor"), oldRoot = path.join(root, "old"), candidateRoot = path.join(root, "one");
  const history = inspectAttemptHistory({anchorRoot, repositoryRoot: candidateRoot, branch});
  const previous = history.previous, family = familyPath(root, previous.family_id);
  const reservation = path.join(family, "attempt-1.json"), originalBytes = fs.readFileSync(reservation);
  const oldReceipt = receipt(previous, oldRoot, git(anchorRoot, "rev-parse", "HEAD^"), previous.started_at);
  assert.equal(previous.consumer_settlement_sha256, undefined);
  assert.ok(fs.existsSync(path.join(oldRoot, artifact, "checkout-owner.json")));
  assert.ok(fs.existsSync(path.join(oldRoot, artifact, "pins", "original.json")));
  const boot = Math.floor(Date.now() / 1000) + 1;
  await delay(boot * 1000 - Date.now() + 5);
  const settings = {schema: INTERRUPTION_BOOT_SCHEMA, prior_boot_seconds: boot, anchor_fingerprint: physicalFingerprint(anchorRoot)};
  const bootFile = path.join(root, "fixture-boot.json");
  const setBoot = seconds => fs.writeFileSync(bootFile, JSON.stringify(seconds));
  const refuse = (adjust, code) => {
    request(root, null, 81, null, {...settings, ...adjust});
    const result = invoke(root, "one", "ordinary");
    assert.deepEqual(result, {admitted: false, code});
    assert.deepEqual(fs.readdirSync(family), ["attempt-1.json"]);
    fs.unlinkSync(path.join(root, "one.result"));
  };
  setBoot(boot);
  const originalFile = receiptPath(oldRoot, previous);
  fs.mkdirSync(path.dirname(originalFile), {recursive: true, mode: 0o700});
  write(originalFile, oldReceipt);
  refuse({}, "interruption_predecessor_receipt_present");
  fs.unlinkSync(originalFile);

  // Preserve the checkout as an archive outside its registered location. The old path and marker are unavailable to admission.
  fs.renameSync(oldRoot, path.join(root, "archived-checkout"));
  assert.equal(fs.existsSync(oldRoot), false);
  const olderBoot = Math.floor(Date.parse(previous.started_at) / 1000) - 60;
  setBoot(olderBoot);
  refuse({prior_boot_seconds: olderBoot}, "interruption_processes_unsettled");
  const declaredBoot = boot - 1;
  setBoot(boot);
  refuse({prior_boot_seconds: declaredBoot}, "interruption_boot_changed");
  refuse({anchor_fingerprint: physicalFingerprint(candidateRoot)}, "interruption_predecessor_changed");
  const anchorReceipt = receiptPath(anchorRoot, previous);
  fs.mkdirSync(path.dirname(anchorReceipt), {recursive: true, mode: 0o700});
  write(anchorReceipt, oldReceipt);
  refuse({}, "interruption_predecessor_receipt_present");
  fs.unlinkSync(anchorReceipt);

  simulateKernelBoot(boot);
  const state = request(root, null, 81, null, settings);
  const {context,edgeFile,edgeBytes} = await raceAndReadStock(root, state);
  const nextBoot = Math.floor(Date.now() / 1000);
  if (nextBoot <= boot) await delay((boot + 1) * 1000 - Date.now() + 5);
  simulateKernelBoot(Math.floor(Date.now() / 1000));
  assert.equal(inspectAttemptRecords(context), true, "the recorded grant still validates after another host boot");
  write(anchorReceipt, oldReceipt);
  assert.equal(inspectAttemptRecords(context), false, "late partial originals invalidate a favorable stock read");
  fs.unlinkSync(anchorReceipt);
  const completion = path.join(family, "completion-1.json");
  write(completion, {contract: previous.contract, attempt_id: previous.attempt_id,
    receipt_fingerprint: oldReceipt.integrity.content_fingerprint, disposition: oldReceipt.outcome.disposition,
    cleanup_complete: true, infrastructure_code: null, finished_at: previous.started_at});
  assert.equal(inspectAttemptRecords(context), false, "a completion alone cannot determine the old result");
  const foreignReceipt = finalizeReceipt({...oldReceipt, verification_context: {kind: "isolated-worktree", anchor_fingerprint: physicalFingerprint(candidateRoot)}});
  const completionBytes = fs.readFileSync(completion);
  fs.writeFileSync(completion, JSON.stringify({...JSON.parse(completionBytes), receipt_fingerprint: foreignReceipt.integrity.content_fingerprint}));
  write(anchorReceipt, foreignReceipt);
  assert.equal(inspectAttemptRecords(context), false, "a receipt and matching completion from the wrong anchor cannot settle this attempt");
  fs.unlinkSync(anchorReceipt);
  fs.writeFileSync(completion, completionBytes);
  write(anchorReceipt, oldReceipt);
  assert.equal(inspectAttemptRecords(context), true, "a recovered, matching historical pair reconciles to the original attempt");
  assert.deepEqual(fs.readFileSync(reservation), originalBytes);
  assert.deepEqual(fs.readFileSync(edgeFile), edgeBytes);
  assert.equal(fs.existsSync(oldRoot), false);
}

async function taskContinuations(root, limit) {
  const file = path.join(root, "request.json");
  if (limit !== null) {
    assert.throws(() => taskPlan(root,"one","old",null,{phase_ids:["different"]}), /outside the recorded/);
    assert.throws(() => taskPlan(root,"one","old",null,{},"pull-request"), /outside the recorded/);
  } else assert.notEqual(git(path.join(root,"old"),"rev-parse","HEAD"),git(path.join(root,"one"),"rev-parse","HEAD"));
  for (const [label, prior] of [["one","old"],["two","one"]]) {
    const {proof} = taskPlan(root,label,prior);
    assert.equal(proof.maximum_total_attempts,limit);
    if (fs.existsSync(file)) fs.unlinkSync(file);
    write(file,{proof});
    if (limit !== null && label === "one") {
      assert.deepEqual(invoke(root,label,"change-mac-scope"), {admitted:false, code:"interruption_mac_scope_changed"});
      fs.unlinkSync(path.join(root, label + ".result"));
    }
    const result=invoke(root,label,limit === null && label === "two" ? "complete" : "abandon");
    assert.equal(result.admitted,true);
    assert.equal(result.attempt.interruption_grant,undefined);
    if (limit === null && label === "two") {
      const repositoryRoot=path.join(root,label);
      assert.ok(inspectAttemptRecords({anchorRoot:path.join(root,"anchor"),repositoryRoot,
        receipt:read(receiptPath(repositoryRoot,result.attempt)),interruptionAuthorization:await observer(proof)}));
    }
  }
  const history = inspectAttemptHistory({anchorRoot:path.join(root,"anchor"),repositoryRoot:path.join(root,"three"),branch});
  assert.equal(history.consumed_attempts,3);
  assert.deepEqual(history.used_grants,[]);
  if (limit !== null) {
    assert.throws(() => taskPlan(root,"three","two"), /verification_task_budget_exhausted/);
    assert.throws(() => taskPlan(root,"three","two",limit+1), /outside the recorded/);
    const fourth = request(root,"two",99);
    delete fourth.proof.grant_comment_id;
    fourth.proof.authority = "task";
    fs.unlinkSync(file);
    write(file,fourth);
    assert.deepEqual(invoke(root,"three","abandon"),{admitted:false,code:"verification_task_budget_exhausted"});
    assert.equal(inspectAttemptHistory({anchorRoot:path.join(root,"anchor"),repositoryRoot:path.join(root,"three"),branch}).consumed_attempts,limit);
  }
}

const root=fs.realpathSync(".");
if (process.argv[2] === "initial") initial(root, process.argv[3] === "legacy", process.argv[3] === "task" ? JSON.parse(process.argv[4]) : undefined);
else if (process.argv[2] === "boot-successor") await bootSuccessor(root);
else if (process.argv[2]) {
  const bootFile = path.join(root, "fixture-boot.json");
  if (fs.existsSync(bootFile)) simulateKernelBoot(read(bootFile));
  await candidate(root,process.argv[2],process.argv[3]);
}
else {
  const resource=createCanonicalTestResourceRoot("ag-resource-test-");
  try {
    await raceAndStock(fixture(resource.root,"race"));
    const recovery=fixture(resource.root,"restore"), state=request(recovery,"old",50);
    assert.deepEqual(invoke(recovery,"one","restore"),{admitted:false,code:"interruption_original_present"});
    assert.deepEqual(fs.readdirSync(familyPath(recovery,state.previous.family_id)).sort(),["attempt-1.json","completion-1.json"]);
    await cumulative(fixture(resource.root,"cumulative"));
    for (const limit of [3,null]) await taskContinuations(fixture(resource.root,"task-"+limit,{taskLimit:limit}),limit);
    await lateFailure(fixture(resource.root,"failure"),true);
    await lateFailure(fixture(resource.root,"corrected"),false);
    execFileSync(process.execPath, [script, "boot-successor"], {cwd: fixture(resource.root, "boot", {legacy: true}), stdio: "inherit"});
  } finally { assert.ok(cleanupCanonicalTestResources([resource]).every(r=>r.completed)); }
  console.log("interruption ledger: one concurrent admission, restored originals reconciled, grant and cumulative lineage verified");
}
