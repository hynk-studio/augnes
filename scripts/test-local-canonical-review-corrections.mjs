import { AUXILIARY_EXECUTION_BUDGETS } from "./local-canonical-closeout-budgets.mjs";
import assert from "node:assert/strict";
import { chmodSync, existsSync, linkSync, lstatSync, realpathSync, mkdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { observeInputFile, classifyInputChange, freezeInputContract, monitorInputContract, digest } from "./local-canonical-inputs.mjs";
import { beginBrowserUse, validBrowserUse, browserConsumersForPhase, BROWSER_IDENTITY_PREFIX } from "./local-canonical-browser-identity.mjs";
import { beginAttempt, finishAttempt, inspectAttemptHistory, inspectAttemptRecords, readSourceCorrectionProof } from "./local-canonical-attempts.mjs";
import { verificationTask } from "./local-canonical-interruption-authority.mjs";
import { prepareVerificationTask } from "./prepare-local-canonical-interruption.mjs";
import { acquireCheckoutVerificationOwnership, releaseCheckoutVerificationOwnership } from "./local-canonical-checkout-ownership.mjs";
import { createCanonicalTestResourceRoot, beginCanonicalTestResourceUse, settleCanonicalTestResourceUse, cleanupCanonicalTestResources, buildCanonicalChildEnvironment } from "./canonical-test-environment.mjs";
import { createIsolatedInvocationResources, cleanupIsolatedInvocationResources } from "./local-canonical-isolated-resources.mjs";
import { runCanonicalChild } from "./canonical-child-runner.mjs";
import { executePhase } from "./run-local-canonical-verification.mjs";
import { finalizeReceipt, inspectReceiptForDecision } from "./local-canonical-receipt.mjs";
import { baseReceipt, validContext } from "./fixtures/local-canonical-receipt-v3.mjs";
import { observerControls } from "./fixtures/local-canonical-observer-controls.mjs";
import { REVIEW_CHILD_RESULT_PREFIX, projectReviewChildResult, assertReviewChildLifecycle, createObserverFixtureProgressReader } from "./fixtures/local-canonical-review-child-result.mjs";

// Do not silently turn a retired explicit command into the default suite.
const retiredControls = new Set(["--companion-timeout-controls", "--operating-profile-succession-controls", "--guide-correction-controls", "--condition-requalification-controls", "--corrected-timeout-controls"]);
if (process.argv.slice(2).some(arg => retiredControls.has(arg))) throw new Error("qualification_route_retired");

const self = fileURLToPath(import.meta.url), repository = path.dirname(path.dirname(self));
const quiet = { write() {} }, write = (p, v) => writeFileSync(p, typeof v === "string" ? v : JSON.stringify(v), { mode: 0o600 });
const role = { classification: "execution", readOnlyExecutable: true };
const settled = r => r.cleanup_completed && r.exit_observed && r.streams_closed && r.remaining_owned_processes === 0;

if (process.argv[2] === "--observer-controls") {
  const owner = createCanonicalTestResourceRoot("ag-resource-test-");
  beginCanonicalTestResourceUse(owner);
  let controls;
  try { controls = await observerControls(owner.root, process.argv[3] ?? pathToFileURL(path.join(repository, "scripts/local-canonical-inputs.mjs")).href); }
  finally {
    settleCanonicalTestResourceUse(owner, { exit_observed: true, streams_closed: true, cleanup_completed: true, remaining_owned_processes: 0 });
    assert(cleanupCanonicalTestResources([owner])[0].completed);
  }
  console.log(JSON.stringify({ controls, cleanup_complete: true }));
  process.exit(controls.every(c => c.pass) ? 0 : 1);
}

// The outer real child owner quarantines deliberately synthetic Browser records
// from Canonical's actual-use stream. This probes the production phase executor.
if (process.argv[2] === "--phase-probe") {
  const { PROJECT_EXPERIENCE_SERIAL, PROJECT_EXPERIENCE_ENVELOPE_MS, projectExperienceBudgetEvent } = await import("./project-experience-serial-budget.mjs");
  const { records, expected, cases, phaseId = "integration", browser = false } = JSON.parse(readFileSync(process.argv[3], "utf8"));
  const id = `review-probe-${randomUUID()}`, resources = createIsolatedInvocationResources(id);
  const logDirectories = [];
  let complete = true;
  try {
    for (const [index, c] of cases.entries()) {
      const phaseRecords = structuredClone(records);
      if (c.mutation === "missing") phaseRecords.pop();
      if (c.mutation === "extra") phaseRecords.push(structuredClone(records[0]));
      if (c.mutation === "overflow") phaseRecords.push(...Array.from({ length: 4 }, () => structuredClone(records[0])));
      if (c.mutation === "wrong-location") phaseRecords[0].location_fingerprint = "0".repeat(64);
      if (c.mutation === "wrong-version") phaseRecords[0].runtime_versions.cdp = "Fixture/2.0";
      if (c.mutation === "content") phaseRecords[0].after.sha256 = "0".repeat(64);
      if (c.mutation === "wrong-consumer") phaseRecords.at(-1).consumer = "project-client";
      const output = phaseRecords.map(r => BROWSER_IDENTITY_PREFIX + JSON.stringify(r)).join("\n") + "\n";
      const terminalIPC = c.mutation.startsWith("serial-");
      const serial = phaseId === "e2e-project-experience" || terminalIPC;
      const messages = serial ? [projectExperienceBudgetEvent("ready",0),
        ...PROJECT_EXPERIENCE_SERIAL.children.flatMap((_,i)=>["execution","settlement","coordinator"].map(state=>projectExperienceBudgetEvent(state,i))),
        ...(["cancelled","incomplete-accounting"].includes(c.mutation) ? [] : [projectExperienceBudgetEvent("complete",PROJECT_EXPERIENCE_SERIAL.children.length)])] : [];
      let code = `for(const message of ${JSON.stringify(messages)}) process.send(message); process.stdout.write(${JSON.stringify(output)});` +
        (["timeout","cancelled"].includes(c.mutation) ? "process.on('SIGTERM',()=>process.exit(0));setInterval(()=>{},1000);" : "");
      if (terminalIPC) {
        const late = c.mutation === "serial-malformed" ? {bad:"late-message"} : projectExperienceBudgetEvent("complete",PROJECT_EXPERIENCE_SERIAL.children.length);
        const descendant = `setTimeout(()=>require("node:fs").writeSync(3,${JSON.stringify(JSON.stringify(late)+"\n")}),150);`;
        code = `process.stdout.write(${JSON.stringify(output)});const messages=${JSON.stringify(messages)};function next(){const message=messages.shift();if(message)process.send(message,next);else{`+
          (c.mutation === "serial-complete" ? "" : `require("node:child_process").spawn(process.execPath,["-e",${JSON.stringify(descendant)}],{stdio:["ignore",1,2,3]});`)+
          `process.exit(0);}}next();`;
      }
      const runLogRoot = path.join(repository, ".augnes-local-verification", "logs", `${id}-${index}`);
      logDirectories.push(runLogRoot);
      const controller = new AbortController();
      const cancellation = c.mutation === "cancelled" ? setTimeout(()=>controller.abort(),150) : null;
      let result;
      try { result = await executePhase({ phase: { id: serial ? "e2e-project-experience" : phaseId, browser, command: process.execPath, args: ["-e", code],
        display: "disposable Browser evidence emitter", label: "disposable evidence", cwdScope: "root",
        timeoutMs: serial ? PROJECT_EXPERIENCE_ENVELOPE_MS : c.mutation === "timeout" ? 150 : 2000 },
        mode: "regression", runLogRoot, isolatedResources: resources, expectedBrowser: expected, signal:controller.signal }); }
      finally { clearTimeout(cancellation); }
      complete &&= result.cleanup.completed && result.cleanup.remaining_owned_processes === 0;
      assert.equal(result.status, c.pass ? "pass" : "failure", c.mutation);
      assert.equal(result.browser_use.length, phaseRecords.length);
      if (c.mutation === "timeout") { assert(result.timed_out); assert.equal(result.exit_status, 0); }
      else if (["cancelled","incomplete-accounting"].includes(c.mutation)) {
        assert.equal(result.failure_code,"serial_execution_incomplete"); assert.equal(result.timed_out,false); assert.equal(result.exit_status,0);
      }
      else if (!c.pass) assert.equal(result.failure_code, terminalIPC ? "serial_event_after_exit" : "browser_identity_invalid");
      if (terminalIPC) {
        assert.equal(result.exit_status,0);assert.equal(result.timed_out,false);
        assert.equal(result.cleanup.termination_reason,"natural_exit");
        assert(result.cleanup.completed);assert.equal(result.cleanup.remaining_owned_processes,0);
        console.log(JSON.stringify({terminal_ipc_phase:c.mutation,result}));
      }
    }
  } finally {
    const cleanup = cleanupIsolatedInvocationResources(resources, { consumersSettled: complete });
    assert(cleanup.completed); if (complete) for (const directory of logDirectories) { rmSync(directory, { recursive: true, force: true }); assert(!existsSync(directory)); }
  }
  process.exit(0);
}

const groups = ["revision", "settlement", "browser", "git", "git-input", "git-input-direct", "git-input-whole-file", "git-input-lifecycle", "git-input-successor", "git-successor", "commission", "successor", "final-input", "final-successor", "post-pass", "post-pass-controls", "post-pass-successor", "acquisition", "material-source", "material-controls", "material-successor", "material-final", "material-stock", "material-integration-preparation", "material-integration-reservation", "material-reservation", "serial-aggregate", "serial-material", "ordinary-watchdog-integration"];
const [selector, group, ...extra] = process.argv.slice(2);
if (selector !== undefined && (selector !== "--reviewed-revision-controls" ||
    (group !== undefined && !groups.includes(group)) || extra.length > 1 || extra.length && groups.indexOf(group) < 3))
  throw new Error("unsupported reviewed revision selector");

const owner = createCanonicalTestResourceRoot("ag-resource-test-");
const root = owner.root, env = buildCanonicalChildEnvironment({ temporaryRoot: root });
const findings = []; let inFlight = false, lastChildDiagnostic = "";
beginCanonicalTestResourceUse(owner);
async function child(args, options = {}) {
  const { controlId = "disposable-control", expectedCancellation = false, stderr: errorOutput = quiet, ...runnerOptions } = options;
  const progress = createObserverFixtureProgressReader(), output = runnerOptions.stdout ?? quiet;
  inFlight = true; lastChildDiagnostic = "";
  const result = await runCanonicalChild({ suite: "review-corrections", label: "disposable control", command: process.execPath, args,
    cwd: root, env, timeoutMs: AUXILIARY_EXECUTION_BUDGETS.ordinaryChildMs, ...runnerOptions,
    stdout: { write(chunk) { progress.write(chunk); output.write(chunk); } }, stderr: errorOutput, log() {} });
  inFlight = !settled(result);
  const diagnostic = { controlId, expectedCancellation, progress: progress.snapshot() };
  lastChildDiagnostic = JSON.stringify(projectReviewChildResult(result, diagnostic));
  for (const nested of progress.childResults()) console.log(REVIEW_CHILD_RESULT_PREFIX + JSON.stringify(nested));
  console.log(REVIEW_CHILD_RESULT_PREFIX + lastChildDiagnostic);
  assertReviewChildLifecycle(result, diagnostic);
  return result;
}
try {
  if (selector === "--reviewed-revision-controls") {
    // Registrations have separate resource roots. Only the suite's physical,
    // task-owned sibling (or this aggregate's own root) spans serial groups.
    const handoff = extra.length ? JSON.parse(extra[0]) : owner;
    if (extra.length) {
      const s = lstatSync(handoff.root);
      assert.equal(path.dirname(handoff.root),path.dirname(process.env.AUGNES_CANONICAL_TEMP_ROOT));
      assert.match(path.basename(handoff.root),/^ag-suite-[A-Za-z0-9]{6}$/u);
      assert.equal(realpathSync(handoff.root),handoff.root);
      assert(s.isDirectory() && s.uid === process.getuid() && (s.mode & 0o777) === 0o700);
      assert.equal(String(s.dev),handoff.device); assert.equal(String(s.ino),handoff.inode);
    }
    for (const name of group === undefined ? groups : [group]) {
      const fixture = path.join(repository, "scripts/fixtures/local-canonical-reviewed-revision.mjs");
      if(name === "post-pass-successor") {
        // Deterministically represent a serial handoff older than the production
        // 60-second current-observation window, without sleeping or extending bounds.
        const contextFile=path.join(handoff.root,"post-pass-case/context.json");
        const context=JSON.parse(readFileSync(contextFile,"utf8"));
        context.live.service.diagnostics.finished_at=new Date(Date.now()-61000).toISOString();
        write(contextFile,context);
      }
      let pendingOutput = "", leakedBrowserRecords = 0;
      const serialOutput = { write(chunk) {
        process.stdout.write(chunk);
        pendingOutput += chunk.toString();
        for (let newline; (newline = pendingOutput.indexOf("\n")) >= 0;) {
          if (pendingOutput.slice(0,newline).startsWith(BROWSER_IDENTITY_PREFIX)) leakedBrowserRecords++;
          pendingOutput = pendingOutput.slice(newline+1);
        }
      } };
      const result = await child([fixture, "--run-" + name + "-fixtures", ...(groups.indexOf(name) >= 3 ? [JSON.stringify(handoff)] : [])], {
        controlId: name === "revision" ? "reviewed-revision" : "reviewed-revision-" + name,
        timeoutMs: name === "serial-material" ? AUXILIARY_EXECUTION_BUDGETS.reviewSerialMaterialFixtureMs : name === "serial-aggregate" ? AUXILIARY_EXECUTION_BUDGETS.reviewSerialAggregateFixtureMs : ["revision", "acquisition", "git-successor", "git-input-successor"].includes(name) ? AUXILIARY_EXECUTION_BUDGETS.reviewRevisionFixtureMs : AUXILIARY_EXECUTION_BUDGETS.reviewFixtureMs,
        stdout: name === "serial-aggregate" ? serialOutput : process.stdout, stderr: process.stderr,
      });
      assert.equal(result.exit_code, 0, lastChildDiagnostic);
      if (name === "serial-aggregate") {
        assert.equal(leakedBrowserRecords,0,"synthetic phase probes must not emit Canonical Browser-use records");
        assert(!pendingOutput.startsWith(BROWSER_IDENTITY_PREFIX));
        findings.push("synthetic phase Browser records remain quarantined from the authority output stream");
      }
      findings.push("reviewed revision controls: " + name);
    }
  } else {
  const observer = await child([self, "--observer-controls"], { controlId: "observer-controls", timeoutMs: AUXILIARY_EXECUTION_BUDGETS.observerControlsMs });
  assert.equal(observer.exit_code, 0, lastChildDiagnostic);
  findings.push("deterministic observation windows retain permitted aliases and sanitized failures; content, identity, ownership and native permissions remain protected");
  const executable = path.join(root, "read-only-browser"), alias = path.join(root, "alias");
  write(executable, "fixture executable\n"); chmodSync(executable, 0o700);
  const before = observeInputFile(executable, { readOnlyExecutable: true });
  const active = freezeInputContract({ resources: [{ id: "browser-executable", file: executable, ...role }], pathKind: "isolated-model-free-v1", binding: {} });
  const use = beginBrowserUse(executable, { consumer: "durable-work-surface", repositoryRoot: root, env: {}, emit() {} });
  use.version("Fixture/1.0"); use.version("Fixture/1.0", "cdp");
  linkSync(executable, alias);
  assert.equal(active.check(), null);
  assert.equal(active.snapshot().events[0].disposition, "incidental_executable_metadata");
  const benignSnapshot = active.snapshot();
  const record = use.finish(); const expected = { before, location_fingerprint: digest(executable) };
  assert(validBrowserUse(record, expected));
  assert.throws(() => observeInputFile(executable), /input_unsafe_file/);
  for (const key of ["mode", "uid", "gid", "inode", "device"]) {
    const changed = structuredClone(record.after); changed.metadata[key] = String(BigInt(changed.metadata[key]) + 1n);
    assert.equal(classifyInputChange(before, changed, role), "safety_violation", key);
  }
  const strictBefore = { ...before, executable_identity_policy: "strict-metadata-v1" }, strictAfter = { ...record.after, executable_identity_policy: "strict-metadata-v1" };
  assert.equal(classifyInputChange(strictBefore, strictBefore, role), "unchanged");
  assert.equal(classifyInputChange(strictBefore, strictAfter, role), "safety_violation");
  const security = structuredClone(record.after); security.permission_identity = "0".repeat(64);
  assert.equal(classifyInputChange(before, security, role), "safety_violation");
  if (process.platform === "darwin") {
    execFileSync("/bin/chmod", ["+a", "everyone deny execute", executable]);
    assert.equal(classifyInputChange(before, observeInputFile(executable, { readOnlyExecutable: true }), role), "safety_violation");
    execFileSync("/bin/chmod", ["-N", executable]);
    execFileSync("/usr/bin/xattr", ["-w", "augnes.disposable-control", "sentinel", executable]);
    assert.equal(classifyInputChange(before, observeInputFile(executable, { readOnlyExecutable: true }), role), "safety_violation");
    execFileSync("/usr/bin/xattr", ["-d", "augnes.disposable-control", executable]);
  }
  const mixed = structuredClone(record.after); mixed.sha256 = "0".repeat(64);
  assert.equal(classifyInputChange(before, mixed, role), "input_invalidation");
  assert.equal(validBrowserUse({ ...record, after: mixed }, expected), false);
  assert.equal(validBrowserUse({ ...record, runtime_versions: { http: "Fixture/1.0", cdp: "Fixture/9.0" } }, expected), false);
  assert.equal(validBrowserUse(record, { ...expected, location_fingerprint: "0".repeat(64) }), false);
  assert.equal(validBrowserUse(record, { ...expected, actual_version: "Fixture/2.0" }), false);
  const incomplete = structuredClone(record); delete incomplete.before.metadata;
  assert.equal(validBrowserUse(incomplete, expected), false);
  rmSync(alias); assert.equal(active.check(), null);
  const linkedPath = path.join(root, "symlink"); symlinkSync(executable, linkedPath);
  assert.throws(() => observeInputFile(linkedPath, { readOnlyExecutable: true })); rmSync(linkedPath);
  assert.throws(() => freezeInputContract({ resources: [{ id: "bad-role", file: executable, ...role, classification: "ambient", excludePreferences: true }], pathKind: "isolated-model-free-v1", binding: {} }));
  // Real owned-child cancellation still latches an alias content mutation.
  linkSync(executable, alias);
  const controller = new AbortController(), monitor = monitorInputContract(active, controller, { intervalMs: 10 });
  let mutation, readyOutput = "", aliasWritten = false, mutationError = null;
  try {
    mutation = await child(["-e", "process.on('SIGTERM',()=>process.exit(0));setInterval(()=>{},1000);process.stdout.write('alias-control-ready\\n');"], {
      controlId: "alias-content-cancellation", expectedCancellation: true, signal: controller.signal, stdout: { write(chunk) {
        try {
          readyOutput += chunk.toString(); assert(readyOutput.length <= 1024);
          if (readyOutput === "alias-control-ready\n" && !aliasWritten) {
            // Keep monitoring active, but finish the fixture write in this
            // callback before observing it. A concurrent writer can correctly
            // cause observer_failure instead of the stable-byte classification
            // this particular control is meant to require.
            write(alias, "different executable"); aliasWritten = true; monitor.check();
          }
        } catch (error) { mutationError = error; controller.abort(error); }
      } },
    });
  } finally { monitor.stop(); }
  if (mutationError) throw mutationError;
  assert.equal(readyOutput, "alias-control-ready\n"); assert(aliasWritten);
  assert(mutation.cancelled); assert.equal(active.snapshot().first_fault.disposition, "input_invalidation");
  assert.equal(active.check({ force: true }).disposition, "input_invalidation");
  assert(active.snapshot().events.some(event => event.disposition === "input_invalidation" && event.after?.sha256 === digest("different executable")));
  chmodSync(executable, 0o600); assert.throws(() => observeInputFile(executable, { readOnlyExecutable: true }));
  const replacement = path.join(root, "replacement"); write(replacement, "fixture executable\n"); chmodSync(replacement, 0o700); renameSync(replacement, executable);
  assert.equal(classifyInputChange(before, observeInputFile(executable, { readOnlyExecutable: true }), role), "safety_violation");
  findings.push("shared alias add/remove is recorded; alias content, ownership/mode/inode/device/path changes and mutable aliases refuse; exact child settles after cancellation");

  const records = Object.entries(browserConsumersForPhase("integration")).flatMap(([consumer, count]) => Array.from({ length: count }, () => ({ ...record, consumer })));
  const probe = path.join(root, "phase-probe.json");
  write(probe, { records, expected, cases: [{ mutation: "none", pass: true }, ...["missing", "extra", "overflow", "wrong-location", "wrong-version", "content", "timeout"].map(mutation => ({ mutation, pass: false }))] });
  const probeResult = await child([self, "--phase-probe", probe], { controlId: "synthetic-browser-phase-probe", timeoutMs: 15000 }); assert.equal(probeResult.exit_code, 0, lastChildDiagnostic);
  // Stock structural reader applies the same consumer inventory and role rule.
  const receipt = structuredClone(baseReceipt); receipt.receipt_version = 4; receipt.repository.tree_sha = "7".repeat(40);
  receipt.phases[0].id = "integration"; receipt.phases[0].browser = false; receipt.phases[0].browser_use = records;
  receipt.phases[0].environment_fingerprint = "a".repeat(64);
  const declaration = { contract: "augnes.local-canonical-inputs.v2", path_kind: "canonical-conservative-v1",
    binding: { head: receipt.repository.head_sha, tree: receipt.repository.tree_sha, executor_fingerprint: receipt.executor.source_fingerprint,
      phase_environment_fingerprints: [{ id: "integration", fingerprint: "a".repeat(64) }] },
    resources: [{ id: "browser-executable", ...role, ...expected }] };
  receipt.inputs = { ...declaration, fingerprint: digest(declaration), checks: 1, events: benignSnapshot.events, first_fault: null };
  const browserIssues = r => inspectReceiptForDecision(finalizeReceipt(r), validContext).issues.filter(x => x.startsWith("receipt_browser_identity_invalid:"));
  assert.deepEqual(browserIssues(receipt), []);
  assert(!inspectReceiptForDecision(finalizeReceipt(receipt), validContext).issues.some(x => ["receipt_input_event_invalid", "receipt_input_observation_blocked"].includes(x)));
  const forgedEvent = structuredClone(receipt); forgedEvent.inputs.events[0].after.sha256 = "0".repeat(64);
  const e = forgedEvent.inputs.events[0]; e.identity = digest([e.resource, e.disposition, e.after]);
  assert(inspectReceiptForDecision(finalizeReceipt(forgedEvent), validContext).issues.includes("receipt_input_event_invalid"));
  for (const mutate of [r => r.phases[0].browser_use.pop(), r => r.phases[0].browser_use[0].runtime_versions.cdp = "Fixture/2.0",
    r => r.phases[0].browser_use[0].after.sha256 = "0".repeat(64), r => r.phases[0].status = "not_run"]) {
    const copy = structuredClone(receipt); mutate(copy); assert.equal(browserIssues(copy).length, 1);
  }
  findings.push("real phase executor and stock reader require all integration Browser uses, exact executable/version and settled exit; timeout exit0 and invented NOT_RUN records refuse");

  // Four registered children launch one project Browser, two project-client
  // Browsers, and one Browser in each of the two independent Web journeys.
  // Keep this observed launch inventory independent of the reader's counts.
  const projectRecords = ["project-experience", "project-client", "project-client", "web-planning", "web-planning"]
    .map(consumer => ({ ...structuredClone(record), consumer }));
  write(probe, { phaseId: "e2e-project-experience", browser: true, records: projectRecords, expected,
    cases: [{ mutation: "none", pass: true }, ...["missing", "extra", "overflow", "wrong-location", "wrong-version", "content", "wrong-consumer", "cancelled", "incomplete-accounting"].map(mutation => ({ mutation, pass: false }))] });
  const projectProbe = await child([self, "--phase-probe", probe], { controlId: "synthetic-project-browser-phase-probe", timeoutMs: 15000 });
  assert.equal(projectProbe.exit_code, 0, lastChildDiagnostic);
  const projectReceipt = structuredClone(receipt);
  Object.assign(projectReceipt.phases[0], { id: "e2e-project-experience", browser: true, browser_use: projectRecords });
  const projectDeclaration = { ...declaration, binding: { ...declaration.binding,
    phase_environment_fingerprints: [{ id: "e2e-project-experience", fingerprint: "a".repeat(64) }] } };
  projectReceipt.inputs = { ...projectDeclaration, fingerprint: digest(projectDeclaration), checks: 1, events: benignSnapshot.events, first_fault: null };
  assert.deepEqual(browserIssues(projectReceipt), []);
  for (const mutate of [r => r.phases[0].browser_use.pop(), r => r.phases[0].browser_use.push(structuredClone(projectRecords.at(-1))),
    r => r.phases[0].browser_use.at(-1).consumer = "project-client", r => r.phases[0].browser_use.at(-1).runtime_versions.cdp = "Fixture/2.0",
    r => r.phases[0].status = "not_run"]) {
    const copy = structuredClone(projectReceipt); mutate(copy); assert.equal(browserIssues(copy).length, 1);
  }
  findings.push("synthetic production-executor and stock controls require exactly five project-phase uses, including both Web launches; missing, duplicate, misattributed, altered and NOT_RUN evidence refuses; no actual Browser qualification is claimed");

  await successionControls();
  await exactPathControls({
    name: "root-config", sourceModule: "next.config.ts", defect: "advisory_assessment",
    beforeSource: "export default { experimental: { agentUpgrade: 'security' } };\n",
    afterSource: "export default { experimental: { agentUpgrade: false } };\n",
    regression: "import assert from 'node:assert/strict'; const {default:config}=await import(process.argv[2]); assert.equal(config.experimental.agentUpgrade,false);\n",
  });
  await exactPathControls({
    name: "blank-state-return", sourceModule: "components/blank-state/blank-state-client.tsx", defect: "replayed_initial_activation",
    beforeSource: "export function initialTarget(replayed) { return replayed ? 'identity-input' : 'summary'; }\n",
    afterSource: "export function initialTarget() { return 'summary'; }\n",
    // This disposable module uses the exact admitted TSX path and ordinary JS
    // syntax. Loading its bytes as JS tests behavior without a JSX toolchain.
    regression: "import assert from 'node:assert/strict'; import {readFileSync} from 'node:fs'; const {initialTarget}=await import('data:text/javascript,'+encodeURIComponent(readFileSync(new URL(process.argv[2]),'utf8'))); assert.equal(initialTarget(true),'summary');\n",
  });
  await exactPathControls({
    name: "native-pending-selection", sourceModule: "components/workbench/semantic-review/selected-work-source-editor.tsx", defect: "pending_selection_save_overtake",
    // Disposable admission behavior, not a reproduction of the Native editor.
    // The production Browser witnesses retain their own source/runtime binding.
    beforeSource: "export function maySave(selectionPending) { return true; }\n",
    afterSource: "export function maySave(selectionPending) { return !selectionPending; }\n",
    regression: "import assert from 'node:assert/strict'; import {readFileSync} from 'node:fs'; const {maySave}=await import('data:text/javascript,'+encodeURIComponent(readFileSync(new URL(process.argv[2]),'utf8'))); assert.equal(maySave(true),false); assert.equal(maySave(false),true);\n",
    invalidSourceModules: [
      "components/workbench/semantic-review/first-work-composer.tsx", "components/workbench/semantic-review/other.tsx",
      "components/workbench/semantic-review/Selected-work-source-editor.tsx", "Components/workbench/semantic-review/selected-work-source-editor.tsx",
      "components/workbench/semantic-review/selected-work-source-editor.ts", "components/workbench/semantic-review/selected-work-source-editor.TSX",
      "components/workbench/semantic-review/selected-work-source-editor.tsx.bak", "components/workbench/semantic-review/selected-work-source-editor.tsx~",
      "./components/workbench/semantic-review/selected-work-source-editor.tsx", "/components/workbench/semantic-review/selected-work-source-editor.tsx",
      "../components/workbench/semantic-review/selected-work-source-editor.tsx", "components/workbench/semantic-review/../semantic-review/selected-work-source-editor.tsx",
      "components/workbench/semantic-review/./selected-work-source-editor.tsx", "components//workbench/semantic-review/selected-work-source-editor.tsx",
      "components\\workbench\\semantic-review\\selected-work-source-editor.tsx", "components/workbench/semantic-review/selected-work-source-editor.tsx/",
      "components/workbench/semantic-review/selected-work-source-editor.tsx\n",
    ],
    verifierCorrectionError: /source_correction_proof_invalid/,
  });
  await exactPathControls({
    name: "web-recorded-origin", sourceModule: "apps/web_planning/src/history-client.js.txt", defect: "recorded_source_hidden_pane",
    beforeSource: "function originPane(view) { return 'history'; }\n",
    afterSource: "function originPane(view) { return view; }\n",
    regression: [
      "import assert from 'node:assert/strict';",
      "import { readFileSync } from 'node:fs';",
      "import { runInNewContext } from 'node:vm';",
      "const script = readFileSync(new URL(process.argv[2]), 'utf8');",
      "assert.equal(runInNewContext(script + \"\\noriginPane('search')\"), 'search');",
    ].join("\n"),
    otherSourceModules: ["client.js.txt", "exchange-client.js.txt", "search-client.js.txt"].map(file => "apps/web_planning/src/" + file),
    invalidSourceModules: [
      "apps/web_planning/src/notes.txt", "apps/web_planning/src/other-client.js.txt", "apps/web_planning/src/search-client.js.txt.bak",
      "apps/web_planning/src/History-client.js.txt", "./apps/web_planning/src/history-client.js.txt", "/apps/web_planning/src/history-client.js.txt",
      "apps/web_planning/src/../src/history-client.js.txt", "apps/web_planning/src/./history-client.js.txt", "apps/web_planning//src/history-client.js.txt",
      "apps/web_planning/src/history-client.js.txt/", "apps/web_planning/src/history-client.js.txt\n",
    ],
    verifierCorrectionError: /source_correction_proof_invalid/,
  });
  }
} finally {
  if (!inFlight) settleCanonicalTestResourceUse(owner, { exit_observed: true, streams_closed: true, cleanup_completed: true, remaining_owned_processes: 0 });
  assert(cleanupCanonicalTestResources([owner]).every(x => x.completed));
}
console.log(JSON.stringify({ status: "pass", checks: findings, cleanup_complete: true }));

async function successionControls() {
  const checkout = path.join(root, "candidate"); mkdirSync(checkout);
  const checkoutOwner = acquireCheckoutVerificationOwnership({ repositoryRoot: checkout });
  const git = (...args) => execFileSync("git", args, { cwd: checkout, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const commit = label => { git("add", "scripts"); git("-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "commit", "-m", label); return git("rev-parse", "HEAD"); };
  try {
    git("init", "-b", "codex/fixture"); mkdirSync(path.join(checkout, "scripts"));
    const modulePath = "scripts/local-canonical-inputs.mjs", moduleFile = path.join(checkout, modulePath);
    const overlapFile = path.join(checkout, "scripts", "overlap.mjs");
    write(overlapFile, "// slot A\n\nexport const name = 'review';\n\n// slot B\n");
    const common = commit("shared ancestor");
    write(overlapFile, "// product change\n\nexport const name = 'review';\n\n// slot B\n");
    write(moduleFile, "export const value=1;\n"); const oldHead = commit("original"), oldTree = git("rev-parse", "HEAD^{tree}");
    const artifacts = path.join(checkout, ".augnes-local-verification", "successor"); mkdirSync(artifacts);
    const receiptDir = path.join(checkout, ".augnes-local-verification", "receipts"); mkdirSync(receiptDir);
    const request = { anchorRoot: root, repositoryRoot: checkout, checkoutOwner, branch: "codex/fixture", head: oldHead, tree: oldTree, runId: "original", contractFingerprint: "a".repeat(64) };
    function delegatedRequest(head, tree, total, sourceCorrection = null) {
      const target = {pull_request:42, base:oldHead, head, phase_ids:["authority"], selection_sha256:null, maximum_total_attempts:total};
      const ref = (ref, sha) => ({ref, sha, repo:{full_name:"hynk-studio/augnes"}});
      const identity = {head_sha:head, worktree_dirty:false, detached:!!sourceCorrection, branch:sourceCorrection ? null : request.branch};
      const admission = prepareVerificationTask({anchorRoot:root, repositoryRoot:checkout, target, identity, sourceCorrection,
        pr:{number:42, state:"open", base:ref("main",oldHead), head:ref(request.branch,head)}});
      const inputContract = freezeInputContract({resources:[{id:"fixture", file:moduleFile, classification:"execution"}],
        pathKind:"isolated-model-free-v1", binding:{head, tree, selection_sha256:null,
          phase_environment_fingerprints:[{id:"authority", fingerprint:digest("authority")}] }});
      return {...admission, acceptedMain:oldHead, inputContract, contractFingerprint:inputContract.snapshot().fingerprint};
    }
    const priors = {};
    for (const disposition of ["completed_success", "product_failure", "safety_violation", "unknown_relevance", "unclassified_timeout", "unsettled"]) {
      const a = beginAttempt({ ...request, branch: `codex/${disposition}`, runId: disposition,
        ...(disposition === "product_failure" ? delegatedRequest(oldHead, oldTree, 1) : {}) });
      const original = finalizeReceipt({ repository: { head_sha: oldHead, tree_sha: oldTree, base_sha: "0".repeat(40) }, run: { id: disposition },
        inputs: { first_fault: disposition === "safety_violation" ? { disposition, resource: "browser-executable" } : null }, outcome: { disposition }, cleanup: { completed: true } });
      write(path.join(receiptDir, `${disposition}.json`), original);
      if (disposition !== "unsettled") finishAttempt(a, { receiptFingerprint: original.integrity.content_fingerprint, disposition, cleanupComplete: true });
      priors[disposition] = { a, original };
    }
    const fixture = path.join(artifacts, "regression.mjs"); write(fixture, "import assert from 'node:assert/strict';const m=await import(process.argv[2]);assert.equal(m.value,2);\n");
    write(moduleFile, "export const value=1; // cosmetic change only\n");
    const cosmeticHead = commit("cosmetic source"), cosmeticTree = git("rev-parse", "HEAD^{tree}");
    const cosmeticResult = await child([fixture, pathToFileURL(moduleFile).href], { controlId: "cosmetic-source-witness" }); assert.equal(cosmeticResult.exit_code, 1, lastChildDiagnostic);
    const cosmeticRecord = { fixture_sha256: digest(readFileSync(fixture)), environment_fingerprint: digest(env), source_sha256: digest(readFileSync(moduleFile)), result: cosmeticResult, node_version: process.versions.node, finished_at: new Date().toISOString() };
    write(path.join(artifacts, "cosmetic.json"), cosmeticRecord);
    write(moduleFile, "export const value=1;\n"); // Restore only this owned fixture's original source before its retained witness.
    const witnesses = {};
    for (const [kind, value] of [["before", 1], ["after", 2]]) {
      if (value === 2) { write(moduleFile, "export const value=2;\n"); commit("meaningful requested behavior"); }
      const result = await child([fixture, pathToFileURL(moduleFile).href], { controlId: `source-${kind}-witness` }); assert.equal(result.exit_code, kind === "before" ? 1 : 0, lastChildDiagnostic);
      const record = { fixture_sha256: digest(readFileSync(fixture)), environment_fingerprint: digest(env), source_sha256: digest(readFileSync(moduleFile)), result, node_version: process.versions.node, finished_at: new Date().toISOString() };
      write(path.join(artifacts, `${kind}.json`), record);
      witnesses[kind] = { artifact: `${kind}.json`, sha256: digest(readFileSync(path.join(artifacts, `${kind}.json`))), source_sha256: record.source_sha256 };
    }
    const head = git("rev-parse", "HEAD"), tree = git("rev-parse", "HEAD^{tree}");
    const makeProof = (key, kind, targetHead = head, targetTree = tree, extra = {}) => {
      const { a, original } = priors[key];
      const review = { schema: "augnes.local-canonical-candidate-review.v1", kind, head: targetHead, tree: targetTree, predecessor_head: oldHead, predecessor_tree: oldTree,
        source_review: "complete", addresses_disposition: key, addresses_resource: original.inputs?.first_fault?.resource ?? null, prior_fault_fingerprint: digest(original.inputs?.first_fault ?? null), authority_reference: "https://github.com/hynk-studio/augnes/issues/1530",
        reviewed_at: new Date().toISOString(), delta_sha256: digest(execFileSync("git", ["diff", "--binary", "--no-ext-diff", "--no-textconv", oldHead, targetHead, "--"], { cwd: checkout })),
        changed_paths: git("diff", "--name-only", "-z", oldHead, targetHead, "--").split("\0").slice(0, -1).sort() };
      write(path.join(artifacts, "review.json"), review);
      const proof = { schema: "augnes.local-canonical-source-correction.v2", kind, branch: a.branch, prior_family_id: a.family_id, prior_number: a.number,
        prior_attempt_id: a.attempt_id, prior_receipt_fingerprint: original.integrity.content_fingerprint, prior_receipt_path: `.augnes-local-verification/receipts/${key}.json`,
        head: targetHead, tree: targetTree, defect: "wrong_export", source_module: modulePath, fixture_artifact: "regression.mjs", fixture_sha256: digest(readFileSync(fixture)),
        environment_fingerprint: digest(env), ...witnesses, review: { artifact: "review.json", sha256: digest(readFileSync(path.join(artifacts, "review.json"))) }, ...extra };
      const file = path.join(artifacts, "proof.json"); write(file, proof); return readSourceCorrectionProof(file, checkout);
    };
    const successor = (key, proof, extra = {}) => beginAttempt({ ...request, branch: priors[key].a.branch, head: proof.head, tree: proof.tree, runId: `successor-${key}`, sourceCorrection: proof, ...extra });
    {
      git("checkout", "--detach", head);
      const key = "product_failure", proof = makeProof(key, "source_revision");
      const history = () => inspectAttemptHistory({anchorRoot:root, repositoryRoot:checkout, branch:request.branch});
      const originalFile = path.join(root, ".augnes-local-verification", "families", priors[key].a.family_id, "attempt-1.json");
      const originalBytes = readFileSync(originalFile);
      assert.throws(() => successor(key, proof), /verification_task_budget_exhausted/);
      for (const total of [null, 1, 3]) assert.throws(() => delegatedRequest(head, tree, total, proof), /verification_correction_task_invalid/);
      const options = delegatedRequest(head, tree, 2, proof);
      assert.throws(() => successor(key, proof, {...options, task:{...options.task, pull_request:43}}), /verification_correction_task_invalid/);
      assert.throws(() => successor(key, proof, {...options, task:{...options.task, target_sha256:digest("wrong target")}}), /verification_task_target_mismatch/);
      assert.equal(history().consumed_attempts, 1);
      const attempt = successor(key, proof, options);
      const receipt = finalizeReceipt({attempt, repository:{branch:null, detached:true, base_sha:oldHead, head_sha:head, tree_sha:tree},
        run:{id:attempt.attempt_id}, phases:[{id:"authority"}], inputs:options.inputContract.snapshot(),
        outcome:{disposition:"completed_success"}, cleanup:{completed:true}});
      finishAttempt(attempt, {receiptFingerprint:receipt.integrity.content_fingerprint, disposition:"completed_success", cleanupComplete:true});
      assert(inspectAttemptRecords({anchorRoot:root, repositoryRoot:checkout, receipt}));
      assert.equal(history().consumed_attempts, 2);
      assert.equal(history().verification_task.maximum_total_attempts, 1);
      assert.deepEqual(attempt.verification_task, options.task);
      assert.deepEqual(readFileSync(originalFile), originalBytes);
      assert.throws(() => successor(key, proof, options), /verification_correction_task_invalid/);
      assert.equal(history().consumed_attempts, 2);
      git("checkout", request.branch);
    }
    assert.throws(() => makeProof("completed_success", "source_revision", cosmeticHead, cosmeticTree, {
      after: { artifact: "cosmetic.json", sha256: digest(readFileSync(path.join(artifacts, "cosmetic.json"))), source_sha256: cosmeticRecord.source_sha256 }
    }), /source_correction_witness_invalid/);
    for (const key of ["unknown_relevance", "unclassified_timeout", "unsettled"]) assert.throws(() => successor(key, makeProof(key, "source_revision")));
    assert.throws(() => successor("safety_violation", makeProof("safety_violation", "source_revision")));
    assert.throws(() => successor("completed_success", makeProof("completed_success", "source_revision", oldHead, oldTree)));
    // An adversarial record for a newer attempt must block selecting the older
    // completion even when that older completion would otherwise qualify.
    const newer = path.join(root, ".augnes-local-verification", "families", priors.completed_success.a.family_id, "attempt-2.json");
    write(newer, { attempt_id: "unsettled-newer-attempt" });
    assert.throws(() => successor("completed_success", makeProof("completed_success", "source_revision")), /attempt_lineage_identity_invalid/);
    rmSync(newer);
    for (const [key, kind] of [["completed_success", "source_revision"], ["safety_violation", "verifier_correction"]]) {
      const proof = makeProof(key, kind), a = successor(key, proof);
      assert.equal(a.number, 1); assert.equal(a.source_correction.prior_attempt_id, priors[key].a.attempt_id);
      finishAttempt(a, { receiptFingerprint: "b".repeat(64), disposition: "completed_success", cleanupComplete: true });
      const linked = { attempt: a, repository: { branch: a.branch }, run: { id: a.attempt_id }, integrity: { content_fingerprint: "b".repeat(64) }, outcome: { disposition: "completed_success" }, cleanup: { completed: true } };
      assert(inspectAttemptRecords({ anchorRoot: root, repositoryRoot: checkout, receipt: linked }));
      assert.throws(() => successor(key, proof), "wrapper restart cannot reset a successful candidate");
      assert.throws(() => beginAttempt({ ...request, branch: priors[key].a.branch, runId: "superseded-retry" }), /attempt_candidate_superseded/);
      write(path.join(artifacts, "review.json"), {}); assert(!inspectAttemptRecords({ anchorRoot: root, repositoryRoot: checkout, receipt: linked }));
    }
    // A pure accepted-main merge has its own exact two-parent/tree proof. It
    // does not relabel the predecessor, claim a defect fixed or need a fake fail.
    git("checkout", "-b", "main", oldHead);
    for (let i = 0; i < 205; i++) write(path.join(checkout, "scripts", `incoming-${i}.mjs`), "export const accepted=true;\n");
    const main = commit("accepted main change");
    git("checkout", "-b", "integrate", oldHead); git("-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "merge", "--no-ff", "--no-edit", main);
    const mergeHead = git("rev-parse", "HEAD"), mergeTree = git("rev-parse", "HEAD^{tree}");
    const a = beginAttempt({ ...request, branch: "codex/integration", runId: "integration-original" });
    const original = finalizeReceipt({ ...priors.completed_success.original, run: { id: a.attempt_id } }); write(path.join(receiptDir, "integration.json"), original);
    finishAttempt(a, { receiptFingerprint: original.integrity.content_fingerprint, disposition: "completed_success", cleanupComplete: true }); priors.integration = { a, original };
    await new Promise(resolve => setTimeout(resolve, 2));
    const proof = makeProof("integration", "accepted_main_integration", mergeHead, mergeTree, { accepted_main: main });
    assert.throws(() => successor("integration", proof, { acceptedMain: oldHead }));
    const merged = successor("integration", proof, { acceptedMain: main }); assert.equal(merged.number, 1);
    finishAttempt(merged, { receiptFingerprint: "c".repeat(64), disposition: "completed_success", cleanupComplete: true });
    assert.throws(() => successor("integration", proof, { acceptedMain: main }));
    const legacy = beginAttempt({ ...request, branch:"codex/legacy-integration", runId:"legacy-original" });
    const legacyReceipt = finalizeReceipt({ ...priors.product_failure.original, run:{id:legacy.attempt_id}, attempt:legacy,
      repository:{...priors.product_failure.original.repository, repository_id:"hynk-studio/augnes",
        origin:"https://github.com/hynk-studio/augnes.git"} });
    write(path.join(receiptDir, "legacy.json"), legacyReceipt);
    finishAttempt(legacy, {receiptFingerprint:legacyReceipt.integrity.content_fingerprint, disposition:"product_failure", cleanupComplete:true});
    priors.legacy = {a:legacy, original:legacyReceipt};
    const originalPath = path.join(root, ".augnes-local-verification", "families", legacy.family_id, "attempt-1.json");
    const priorBytes = readFileSync(originalPath);
    const settlementPath = path.join(path.dirname(originalPath), "completion-1.json");
    const settledBytes = readFileSync(settlementPath);
    await new Promise(resolve => setTimeout(resolve, 2));
    // The published tip is already an integration, and latest main also
    // touches the product's file on different lines. The old merge-shape
    // test rejects both histories even though the Git merge is clean.
    git("checkout", "-b", "legacy-main", common);
    for (let i = 0; i < 205; i++) write(path.join(checkout, "scripts", `incoming-${i}.mjs`), "export const accepted=true;\n");
    const earlierMain = commit("earlier accepted main");
    write(overlapFile, "// slot A\n\nexport const name = 'review';\n\n// main change\n");
    write(path.join(checkout, "scripts", "[route]-test.mjs"), "export const route = true;\n");
    write(path.join(checkout, "scripts", "review notes.mjs"), "export const reviewed = true;\n");
    const legacyMain = commit("same-file update on accepted main");
    git("checkout", "-b", "published", oldHead);
    git("-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "merge", "--no-ff", "--no-edit", earlierMain);
    const publishedTip = git("rev-parse", "HEAD");
    git("-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "merge", "--no-ff", "--no-edit", legacyMain);
    const legacyHead = git("rev-parse", "HEAD"), legacyTree = git("rev-parse", "HEAD^{tree}");
    assert.equal(git("show", "-s", "--format=%P", legacyHead), `${publishedTip} ${legacyMain}`);
    assert.notEqual(publishedTip, oldHead);
    assert.match(readFileSync(overlapFile, "utf8"), /product change[\s\S]+main change/);
    const legacyProof = makeProof("legacy", "accepted_main_integration", legacyHead, legacyTree, {accepted_main:legacyMain});
    const ref = (ref, sha) => ({ref, sha, repo:{full_name:"hynk-studio/augnes"}});
    const pr = {number:42, state:"open", base:ref("main",legacyMain), head:ref(legacy.branch,legacyHead)};
    const prepare = (rows, total = 2) => prepareVerificationTask({anchorRoot:root, repositoryRoot:checkout, pr,
      identity:{head_sha:legacyHead, worktree_dirty:false, detached:true, branch:null}, sourceCorrection:legacyProof,
      target:{pull_request:42, base:legacyMain, head:legacyHead, phase_ids:["authority"], selection_sha256:null, maximum_total_attempts:total},
      associatedPullRequests:old => { assert.equal(old, oldHead); return rows; }});
    await assert.rejects(prepare([{...pr, number:43}]), /verification_correction_task_invalid/);
    await assert.rejects(prepare([pr], 1), /verification_correction_task_invalid/);
    const legacyAdmission = await prepare([pr]);
    const inputContract = freezeInputContract({resources:[{id:"fixture", file:moduleFile, classification:"execution"}],
      pathKind:"isolated-model-free-v1", binding:{head:legacyHead, tree:legacyTree, selection_sha256:null,
        phase_environment_fingerprints:[{id:"authority", fingerprint:digest("authority")}] }});
    const legacyOptions = {...legacyAdmission, acceptedMain:legacyMain, inputContract, contractFingerprint:inputContract.snapshot().fingerprint};
    assert.throws(() => successor("legacy", legacyProof, {...legacyOptions, predecessorPr:null}), /verification_correction_task_invalid/);
    assert.throws(() => successor("legacy", legacyProof, {acceptedMain:legacyMain}), /source_correction_predecessor_invalid/);
    const qualified = successor("legacy", legacyProof, legacyOptions);
    const qualifiedReceipt = finalizeReceipt({attempt:qualified, repository:{branch:null, detached:true, base_sha:legacyMain, head_sha:legacyHead, tree_sha:legacyTree},
      run:{id:qualified.attempt_id}, phases:[{id:"authority"}], inputs:inputContract.snapshot(),
      outcome:{disposition:"completed_success"}, cleanup:{completed:true}});
    finishAttempt(qualified, {receiptFingerprint:qualifiedReceipt.integrity.content_fingerprint, disposition:"completed_success", cleanupComplete:true});
    assert(inspectAttemptRecords({anchorRoot:root, repositoryRoot:checkout, receipt:qualifiedReceipt}));
    assert.equal(inspectAttemptHistory({anchorRoot:root, repositoryRoot:checkout, branch:legacy.branch}).consumed_attempts, 2);
    assert.deepEqual(readFileSync(originalPath), priorBytes);
    assert.deepEqual(readFileSync(settlementPath), settledBytes);
    assert.throws(() => successor("legacy", legacyProof, legacyOptions));
    findings.push("a settled legacy failure with authenticated same-PR association takes one delegated reviewed integration over 200 paths with published history and same-file edits; prior records, wrong-PR, spent and duplicate controls hold");
    findings.push("meaningful revision after PASS, proved verifier correction after safety stop and exact accepted-main merge have immutable successors; unknown/timeout/unsettled/cosmetic/restart/wrong-main/changed-proof controls refuse");
  } finally { releaseCheckoutVerificationOwnership(checkoutOwner, checkout); }
}

// Exercise each narrow exact-path admission through the same reader, disposable
// append-only families and cold reconstruction used by production stock. These
// owned adversarial records are not real qualification history or run authority.
async function exactPathControls({ name, sourceModule, defect, beforeSource, afterSource, regression,
  otherSourceModules = [], invalidSourceModules = [], verifierCorrectionError = /candidate_guard_correction_unproven/ }) {
  const checkout = path.join(root, name); mkdirSync(checkout);
  const checkoutOwner = acquireCheckoutVerificationOwnership({ repositoryRoot: checkout });
  const git = (...args) => execFileSync("git", args, { cwd: checkout, env, stdio: ["ignore", "pipe", "pipe"] });
  const commit = label => {
    git("add", sourceModule, "scripts");
    git("-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "commit", "-m", label);
    return git("rev-parse", "HEAD").toString().trim();
  };
  const parse = file => JSON.parse(readFileSync(file, "utf8"));
  const checks = [];
  try {
    git("init", "-b", `codex/${name}`);
    mkdirSync(path.join(checkout, "scripts"));
    const readerFile = path.join(checkout, "scripts", "reader.mjs"); write(readerFile, "export const acceptsExactPath=false;\n");
    const moduleFile = path.join(checkout, sourceModule); mkdirSync(path.dirname(moduleFile), { recursive: true });
    write(moduleFile, beforeSource);
    const config = path.join(checkout, "AGENTS.md");
    if (name === "root-config") { write(config, "original"); git("add", "AGENTS.md"); }
    const oldHead = commit("original exact-path source"), oldTree = git("rev-parse", "HEAD^{tree}").toString().trim();
    const artifacts = path.join(checkout, ".augnes-local-verification", "exact-path-correction"); mkdirSync(artifacts);
    const receiptDir = path.join(checkout, ".augnes-local-verification", "receipts"); mkdirSync(receiptDir);
    const request = { anchorRoot: checkout, repositoryRoot: checkout, checkoutOwner, head: oldHead, tree: oldTree, contractFingerprint: digest("disposable input contract") };
    const priors = {};
    for (const disposition of ["product_failure", "user_cancellation", "completed_success", "safety_violation", "input_invalidation", "infrastructure_interruption", "unknown_relevance", "unclassified_timeout", "unsettled", "cleanup_incomplete"]) {
      const a = beginAttempt({ ...request, branch: `codex/${name}-${disposition}`, runId: `${name}-${disposition}` });
      const outcome = disposition === "cleanup_incomplete" ? "product_failure" : disposition;
      const original = finalizeReceipt({ repository: { head_sha: oldHead, tree_sha: oldTree }, run: { id: a.attempt_id },
        inputs: { first_fault: { disposition: outcome, resource: name } }, outcome: { disposition: outcome }, cleanup: { completed: disposition !== "cleanup_incomplete" } });
      write(path.join(receiptDir, `${disposition}.json`), original);
      if (disposition !== "unsettled") finishAttempt(a, { receiptFingerprint: original.integrity.content_fingerprint, disposition: outcome, cleanupComplete: original.cleanup.completed });
      priors[disposition] = { a, original };
    }
    // Use the actual input observer, then restore the tracked file before correction.
    const branch = "codex/source-write";
    function delegated(head, tree, total) {
      const phase_ids = ["operability"], selection_sha256 = null;
      const task = verificationTask({pull_request:42, branch, base:oldHead, head, tree, selection_sha256, phase_ids, maximum_total_attempts:total});
      const inputContract = freezeInputContract({resources:[{id:"declared-config-3", file:config, classification:"execution"}],
        pathKind:"isolated-model-free-v1", binding:{head, tree, selection_sha256,
          phase_environment_fingerprints:[{id:"operability", fingerprint:digest("operability")}]}});
      return {task, acceptedMain:oldHead, inputContract, contractFingerprint:inputContract.snapshot().fingerprint};
    }
    if (name === "root-config") {
      const initial = delegated(oldHead, oldTree, 1);
      const a = beginAttempt({...request, ...initial, branch, runId:"source-write"});
      write(config, "auto-generated"); initial.inputContract.check({force:true});
      const inputs = initial.inputContract.snapshot();
      assert.equal(inputs.first_fault.disposition, "input_invalidation");
      write(config, "original");
      const original = finalizeReceipt({attempt:a, run:{id:a.attempt_id}, inputs,
        repository:{head_sha:oldHead, tree_sha:oldTree, repository_id:"hynk-studio/augnes", origin:"https://github.com/hynk-studio/augnes.git"},
        outcome:{disposition:"input_invalidation", first_fault:{disposition:"input_invalidation", resource:"source"}},
        cleanup:{completed:true, remaining_owned_processes:0}});
      write(path.join(receiptDir, "source-write.json"), original);
      finishAttempt(a, {receiptFingerprint:original.integrity.content_fingerprint, disposition:"input_invalidation", cleanupComplete:true});
      priors["source-write"] = {a, original};
    }
    const fixture = path.join(artifacts, "regression.mjs");
    write(fixture, regression);
    const witnesses = {};
    for (const key of ["before", "after"]) {
      if (key === "after") {
        write(moduleFile, afterSource);
        write(readerFile, "export const acceptsExactPath=true;\n"); commit("correct behavior and admit exact path");
      }
      const result = await child([fixture, pathToFileURL(moduleFile).href], { controlId: `${name}-${key}-witness` });
      assert.equal(result.exit_code, key === "before" ? 1 : 0, lastChildDiagnostic);
      const record = { fixture_sha256: digest(readFileSync(fixture)), environment_fingerprint: digest(env), source_sha256: digest(readFileSync(moduleFile)),
        result, node_version: process.versions.node, finished_at: new Date().toISOString() };
      const file = path.join(artifacts, `${key}.json`); write(file, record);
      witnesses[key] = { artifact: `${key}.json`, sha256: digest(readFileSync(file)), source_sha256: record.source_sha256 };
    }
    const head = git("rev-parse", "HEAD").toString().trim(), tree = git("rev-parse", "HEAD^{tree}").toString().trim();
    const proofFile = path.join(artifacts, "proof.json"), reviewFile = path.join(artifacts, "review.json");
    const makeProof = (key = "product_failure", kind = "source_revision") => {
      const { a, original } = priors[key];
      const review = { schema: "augnes.local-canonical-candidate-review.v1", kind, head, tree, predecessor_head: oldHead, predecessor_tree: oldTree,
        source_review: "complete", authority_reference: "https://github.com/hynk-studio/augnes/issues/1545", reviewed_at: new Date().toISOString(),
        addresses_disposition: original.outcome.disposition, addresses_resource: original.inputs.first_fault.resource, prior_fault_fingerprint: digest(original.inputs.first_fault),
        delta_sha256: digest(git("diff", "--binary", "--no-ext-diff", "--no-textconv", oldHead, head, "--")),
        changed_paths: git("diff", "--name-only", oldHead, head, "--").toString().trim().split("\n").sort() };
      write(reviewFile, review);
      const proof = { schema: "augnes.local-canonical-source-correction.v2", kind, branch: a.branch, head, tree,
        prior_family_id: a.family_id, prior_number: 1, prior_attempt_id: a.attempt_id, prior_receipt_fingerprint: original.integrity.content_fingerprint,
        prior_receipt_path: `.augnes-local-verification/receipts/${key}.json`, source_module: sourceModule, defect,
        fixture_artifact: "regression.mjs", fixture_sha256: digest(readFileSync(fixture)), environment_fingerprint: digest(env), ...structuredClone(witnesses),
        review: { artifact: "review.json", sha256: digest(readFileSync(reviewFile)) } };
      write(proofFile, proof); return proof;
    };
    const readProof = () => readSourceCorrectionProof(proofFile, checkout);
    const successor = proof => beginAttempt({ ...request, branch: proof.branch, head: proof.head, tree: proof.tree, runId: `successor-${proof.branch.split("/").at(-1)}`, sourceCorrection: proof });
    const family = key => path.join(checkout, ".augnes-local-verification", "families", priors[key].a.family_id);
    const originalFiles = [proofFile, reviewFile, fixture, ...["before.json", "after.json"].map(name => path.join(artifacts, name)),
      ...Object.keys(priors).flatMap(key => [path.join(receiptDir, `${key}.json`), path.join(family(key), "attempt-1.json"),
        ...(key === "unsettled" ? [] : [path.join(family(key), "completion-1.json")])])];
    const saved = () => new Map(originalFiles.map(file => [file, readFileSync(file)]));
    const restore = bytes => { for (const [file, data] of bytes) { rmSync(file, { force: true }); writeFileSync(file, data, { mode: 0o600 }); } };
    const changeReview = (proof, mutate) => { const review = parse(reviewFile); mutate(review); write(reviewFile, review); proof.review.sha256 = digest(readFileSync(reviewFile)); };
    const changeWitness = (proof, key, mutate) => { const file = path.join(artifacts, proof[key].artifact), witness = parse(file); mutate(witness); write(file, witness); proof[key].sha256 = digest(readFileSync(file)); };
    const refused = (label, mutate, error, admission = false) => {
      const proof = makeProof(), bytes = saved();
      try {
        mutate(proof); write(proofFile, proof);
        assert.throws(() => admission ? successor(readProof()) : readProof(), error, label);
        assert(!existsSync(path.join(family("product_failure"), "correction-successor.json")), label);
        checks.push(label);
      } finally { restore(bytes); }
    };
    makeProof(); assert.equal(readProof().source_module, sourceModule);
    // Existing directory paths keep their reader interpretation; no generic
    // root-file, configuration suffix or components-prefix rule is added.
    for (const source_module of ["scripts/target.mjs", "app/Page.tsx", "lib/value.ts", "plugins/entry.cjs", "apps/client.js", "src/value.ts", ...otherSourceModules]) {
      const proof = makeProof(); proof.source_module = source_module; write(proofFile, proof); assert.equal(readProof().source_module, source_module);
    }
    refused("v1 exact path", p => p.schema = "augnes.local-canonical-source-correction.v1", /source_correction_proof_invalid/);
    for (const name of ["next.config.js", "next.config.mjs", "next.config.ts.bak", "Next.config.ts", "other.config.ts", "index.ts", "package.json", "package-lock.json", "tsconfig.json", "./next.config.ts", "/next.config.ts", "../next.config.ts", "scripts/../next.config.ts", "next.config.ts/", "next.config.ts\n",
      "components/project-settings-link.tsx", "components/other.tsx", "components/blank-state/other.tsx", "components/blank-state/Blank-state-client.tsx", "components/blank-state/blank-state-client.ts", "components/blank-state/blank-state-client.tsx.bak",
      "./components/blank-state/blank-state-client.tsx", "/components/blank-state/blank-state-client.tsx", "../components/blank-state/blank-state-client.tsx", "components/blank-state/../blank-state/blank-state-client.tsx", "components//blank-state/blank-state-client.tsx", "components/blank-state/blank-state-client.tsx/", "components/blank-state/blank-state-client.tsx\n", ...invalidSourceModules]) {
      refused(`path ${JSON.stringify(name)}`, p => p.source_module = name, /source_correction_proof_invalid/);
    }
    for (const name of ["regression.mjs", "before.json", "after.json", "review.json"]) {
      refused(`missing ${name}`, () => rmSync(path.join(artifacts, name)), { code: "ENOENT" });
      refused(`tampered ${name}`, () => writeFileSync(path.join(artifacts, name), "\n", { flag: "a" }), /source_correction_fixture_changed|source_correction_witness_invalid|candidate_review_invalid/);
    }
    refused("fixture symlink", () => { rmSync(fixture); symlinkSync(moduleFile, fixture); }, /source_correction_fixture_changed/);
    refused("witness hardlink", () => { const file = path.join(artifacts, "after.json"); rmSync(file); linkSync(path.join(artifacts, "before.json"), file); }, /attempt_unsafe_record/);
    refused("different environment", p => changeWitness(p, "after", w => w.environment_fingerprint = digest("different environment")), /source_correction_witness_invalid/);
    refused("different fixture", p => changeWitness(p, "after", w => w.fixture_sha256 = digest("different regression")), /source_correction_witness_invalid/);
    for (const [key, value] of [["timed_out", true], ["cancelled", true], ["cleanup_completed", false], ["remaining_owned_processes", 1], ["exit_observed", false], ["streams_closed", false], ["termination_reason", "signal"]]) {
      refused(`witness ${key}`, p => changeWitness(p, "after", w => w.result[key] = value), /source_correction_witness_invalid/);
    }
    refused("noncanonical Node", p => changeWitness(p, "after", w => w.node_version = `v${process.versions.node}`), /source_correction_witness_invalid/);
    refused("witness order", p => changeWitness(p, "after", w => w.finished_at = parse(path.join(artifacts, "before.json")).finished_at), /source_correction_witness_order_invalid/);
    refused("predates settlement", p => changeWitness(p, "before", w => w.finished_at = "2000-01-01T00:00:00.000Z"), /source_correction_witness_predates_settlement/, true);
    refused("wrong Git source", p => { p.after.source_sha256 = digest("unrelated source"); changeWitness(p, "after", w => w.source_sha256 = p.after.source_sha256); }, /source_correction_source_mismatch/, true);
    refused("wrong tree", p => { p.tree = "0".repeat(40); changeReview(p, r => r.tree = p.tree); }, /source_correction_source_mismatch/, true);
    refused("unchanged predecessor head", p => { p.head = oldHead; changeReview(p, r => r.head = oldHead); }, /source_correction_predecessor_invalid/, true);
    refused("wrong branch", p => p.branch = "codex/unrelated", /source_correction_predecessor_invalid/, true);
    refused("wrong receipt", p => p.prior_receipt_fingerprint = digest("wrong receipt"), /source_correction_predecessor_invalid/, true);
    for (const [label, mutate] of [
      ["wrong delta", r => r.delta_sha256 = digest("partial delta")],
      ["incomplete paths", r => r.changed_paths = [sourceModule]],
      ["wrong predecessor source", r => r.predecessor_head = "0".repeat(40)],
      ["review before settlement", r => r.reviewed_at = "2000-01-01T00:00:00.000Z"],
    ]) refused(label, p => changeReview(p, mutate), /candidate_review_binding_invalid/, true);
    refused("tampered original receipt", () => { const file = path.join(receiptDir, "product_failure.json"), r = parse(file); r.outcome.disposition = "completed_success"; write(file, r); }, /candidate_review_binding_invalid/, true);
    for (const key of ["safety_violation", "input_invalidation", "infrastructure_interruption", "unknown_relevance", "unclassified_timeout", "unsettled", "cleanup_incomplete"]) {
      makeProof(key); assert.throws(() => successor(readProof()), key === "unsettled" ? { code: "ENOENT" } : /source_correction_predecessor_invalid/, key);
      assert(!existsSync(path.join(family(key), "correction-successor.json"))); checks.push(`predecessor ${key}`);
    }
    for (const key of ["safety_violation", "input_invalidation"]) {
      makeProof(key, "verifier_correction"); assert.throws(() => successor(readProof()), verifierCorrectionError);
      checks.push(`exact path verifier_correction ${key}`);
    }
    makeProof("product_failure", "accepted_main_integration"); assert.throws(() => successor(readProof()), /source_correction_predecessor_invalid/);
    checks.push("product failure is not accepted-main-only succession");
    const newer = path.join(family("product_failure"), "attempt-2.json"); write(newer, { attempt_id: "unsettled newer attempt" });
    makeProof(); assert.throws(() => successor(readProof()), /attempt_lineage_identity_invalid/); rmSync(newer); checks.push("older attempt selection");

    if (name === "root-config") {
      const options = delegated(head, tree, 2);
      const apply = () => beginAttempt({...request, ...options, branch, head, tree, runId:"corrected-source", sourceCorrection:readProof()});
      const wrong = makeProof("source-write");
      changeReview(wrong, r => r.prior_fault_fingerprint = digest("unrelated input")); write(proofFile, wrong);
      assert.throws(apply, /candidate_guard_correction_unproven/);
      assert(!existsSync(path.join(family("source-write"), "correction-successor.json")));
      makeProof("source-write");
      const attempt = apply();
      const receipt = finalizeReceipt({attempt, repository:{branch, base_sha:oldHead, head_sha:head, tree_sha:tree},
        run:{id:attempt.attempt_id}, phases:[{id:"operability"}], inputs:options.inputContract.snapshot(),
        outcome:{disposition:"completed_success"}, cleanup:{completed:true}});
      finishAttempt(attempt, {receiptFingerprint:receipt.integrity.content_fingerprint, disposition:"completed_success", cleanupComplete:true});
      assert(inspectAttemptRecords({anchorRoot:checkout, repositoryRoot:checkout, receipt}));
      assert.equal(inspectAttemptHistory({anchorRoot:checkout, repositoryRoot:checkout, branch}).consumed_attempts, 2);
      assert.equal(parse(path.join(family("source-write"), "completion-1.json")).disposition, "input_invalidation");
      checks.push("delegated product correction preserves invalidation and requires the exact observed fault");
    }
    for (const key of ["product_failure", "user_cancellation", "completed_success"]) {
      makeProof(key); const proof = readProof(), attempt = successor(proof);
      assert.equal(attempt.number, 1); assert.equal(attempt.source_correction.prior_attempt_id, priors[key].a.attempt_id);
      finishAttempt(attempt, { receiptFingerprint: digest(key), disposition: "completed_success", cleanupComplete: true });
      const linked = { attempt, repository: { branch: attempt.branch }, run: { id: attempt.attempt_id }, integrity: { content_fingerprint: digest(key) }, outcome: { disposition: "completed_success" }, cleanup: { completed: true } };
      const stock = () => inspectAttemptRecords({ anchorRoot: checkout, repositoryRoot: checkout, receipt: linked });
      assert(stock(), key); checks.push(`reader admission stock ${key}`);
      const reservation = path.join(family(key), "correction-successor.json"), originalReservation = readFileSync(reservation);
      assert.throws(() => successor(proof), /attempt_latest_tip_required/);
      assert.throws(() => beginAttempt({ ...request, branch: proof.branch, runId: "superseded-recovery", recoveryProof: { schema: "augnes.local-canonical-infrastructure-repair.v1" } }), /attempt_candidate_superseded/);
      const alternate = { ...proof, defect: "different_successor" }; write(proofFile, alternate);
      assert.throws(() => successor(readProof()), /attempt_latest_tip_required/); write(proofFile, proof);
      assert.deepEqual(readFileSync(reservation), originalReservation); checks.push(`immutable successor ${key}`);
      for (const file of [proofFile, reviewFile, fixture, path.join(artifacts, "before.json"), path.join(artifacts, "after.json"),
        path.join(receiptDir, `${key}.json`), path.join(family(key), "attempt-1.json"), path.join(family(key), "completion-1.json"), reservation]) {
        const bytes = readFileSync(file);
        try { rmSync(file); assert(!stock(), `missing stock ${path.basename(file)}`); write(file, "{}"); assert(!stock(), `tampered stock ${path.basename(file)}`); }
        finally { writeFileSync(file, bytes, { mode: 0o600 }); }
        assert(stock(), `restored disposable ${path.basename(file)}`);
      }
      checks.push(`cold stock missing/tampered artifacts ${key}`);
    }
    findings.push({ exact_path: sourceModule, [`${name.replaceAll("-", "_")}_controls`]: checks });
  } finally { releaseCheckoutVerificationOwnership(checkoutOwner, checkout); }
}
