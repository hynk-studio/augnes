import assert from "node:assert/strict";
import { readFileSync, mkdirSync, readdirSync, copyFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import { createHash } from "node:crypto";
import Database from "better-sqlite3";
import type { ProjectRunResultDetailV01 } from "../types/vnext/project-run-result";
import { WORKFLOW_COST_CHECK_RUN_REF } from "../lib/vnext/native-host/workflow-cost-verification-adapter";
import { readVNextLocalOperatorPilotConfigV01 } from "../lib/vnext/runtime/local-operator-session";
import { readProjectRunResultDetailV01, readProjectRunResultSourceBindingV01, type ProjectRunResultSourceBindingV01 } from "../lib/vnext/runtime/project-run-result-read-model";
import { readWorkflowCostCheckComparison } from "../lib/vnext/runtime/workflow-cost-check-comparison";
import { calculateWorkflowCost, normalizeWorkflowCostInputs, parseWorkflowCostJson, verifyWorkflowCostReport, WORKFLOW_COST_ADAPTER, WORKFLOW_COST_CHECKS } from "../lib/vnext/workflow-cost-verifier";
import { WORKFLOW_COST_VERIFIER_SOURCE } from "../lib/vnext/workflow-cost-verifier-identity";
import { createCanonicalTestResourceRoot, buildCanonicalChildEnvironment, cleanupCanonicalTestResources, beginCanonicalTestResourceUse, settleCanonicalTestResourceUse } from "./canonical-test-environment.mjs";
import { runCanonicalChild, canonicalChildAcceptanceFailure } from "./canonical-child-runner.mjs";

function captureVerification(root: string, mode: string) {
  const result: ProjectRunResultDetailV01 = JSON.parse(readFileSync(path.join(root, `readback-${mode}.json`), "utf8")).result;
  const digest = (name: string) => `sha256:${createHash("sha256").update(readFileSync(path.join(root, "project", name))).digest("hex")}`;
  const { receipt_ref, receipt_fingerprint } = result.identity;
  assert.equal(result.host.host_ref?.ref_type, "native_host_adapter");
  assert.equal(result.host.host_ref.external_id, WORKFLOW_COST_ADAPTER);
  assert.equal(result.host.host_ref.source_ref, WORKFLOW_COST_VERIFIER_SOURCE);
  const inspector = new URL(result.summary.inspector_href, "http://fixture.invalid");
  assert.equal(inspector.pathname, "/workbench/inspector");
  assert.deepEqual(Object.fromEntries(inspector.searchParams), {
    target: "run_receipt", record_id: receipt_ref, fingerprint: receipt_fingerprint, project_id: result.project_id,
  });
  const source = { receipt_id: receipt_ref, receipt_fingerprint, inspector_href: result.summary.inspector_href, source_digest: digest("report.json") };
  const basisDigest = digest("basis.json");
  for (const [kind, name, expected] of [
    ["workflow_cost_input_basis", "basis.json", basisDigest], ["workflow_cost_candidate_report", "report.json", source.source_digest],
  ]) {
    const ref = result.artifacts.find(artifact => artifact.artifact_ref.ref_type === kind)?.artifact_ref;
    assert.equal(ref?.external_id, name); assert.equal(ref?.source_ref, expected);
  }
  assert(Object.values(result.authority).every(value => value === false));
  return { result, source, basisDigest };
}

function assertSuccessorComparison(before: ReturnType<typeof captureVerification>, after: ReturnType<typeof captureVerification>, sameBasis: boolean) {
  const comparison = after.result.check_comparison;
  assert(comparison);
  assert.deepEqual(comparison.before, before.source); assert.deepEqual(comparison.after, after.source);
  assert.notEqual(before.source.receipt_id, after.source.receipt_id); assert.notEqual(before.source.source_digest, after.source.source_digest);
  assert.equal(before.basisDigest === after.basisDigest, sameBasis);
  assert.equal(comparison.basis.status, sameBasis ? "matched" : "not_comparable"); assert.equal(comparison.basis.target, "report.json");
  assert.deepEqual(comparison.rows.map(row => row.check_id).sort(), [...WORKFLOW_COST_CHECKS].sort());
  assert.equal(after.result.summary.verification_status, "partial");
  assert(after.result.skipped_checks.some(check => check.required && check.check_id === "criterion_1"));
  for (const row of comparison.rows) {
    for (const [observed, run] of [[row.before, before], [row.after, after]] as const) {
      const check = run.result.checks.find(check => check.check_id === row.check_id);
      assert(check?.required); assert.equal(check.basis, "observed");
      assert.deepEqual(observed, { status: check.status, detail: check.summary, basis: check.basis });
    }
    const recovered = sameBasis && row.check_id === "workflow_cost_difference";
    assert.deepEqual([row.before.status, row.after.status, row.group],
      [recovered ? "failed" : "passed", "passed", sameBasis ? recovered ? "recovered" : "still_passing" : "not_comparable"]);
  }
}

// Exercise incomplete and conflicting evidence on private copies of the two source bindings.
// The ordinary API readbacks above exercise the persisted records unchanged.
function assertComparisonFaults(before: ProjectRunResultSourceBindingV01, after: ProjectRunResultSourceBindingV01) {
  const compare = (prior: ProjectRunResultSourceBindingV01, current: ProjectRunResultSourceBindingV01) =>
    readWorkflowCostCheckComparison(current, () => prior, receipt => receipt.receipt_id);
  const altered = structuredClone(after);
  const checks = altered.receipt.checks;
  const check = (id: string) => checks.find(entry => entry.check_id === id)!;
  check("workflow_cost_difference").status = "failed";
  check("workflow_cost_expected_work").status = "failed";
  check("workflow_cost_read_only").status = "blocked";
  check("workflow_cost_source_binding").basis = "attested";
  checks.push({ ...check("workflow_cost_status_comparison") });
  const skipped = check("workflow_cost_report_schema");
  altered.receipt.skipped_checks.push({ check_id: skipped.check_id, required: skipped.required, reason: "fixture skip", basis: skipped.basis, source_refs: skipped.source_refs });
  altered.receipt.checks = checks.filter(entry => entry !== skipped && entry.check_id !== "workflow_cost_authoritative_inputs");
  const rows = compare(before, altered)?.rows;
  assert(rows);
  const observed = (id: string) => rows.find(row => row.check_id === id)!;
  for (const [id, status, group] of [
    ["workflow_cost_difference", "failed", "persistent_failure"], ["workflow_cost_expected_work", "failed", "new_failure"],
    ["workflow_cost_read_only", "blocked", "unobserved"], ["workflow_cost_source_binding", "passed", "not_comparable"],
    ["workflow_cost_status_comparison", "unknown", "not_comparable"], ["workflow_cost_report_schema", "skipped", "unobserved"],
    ["workflow_cost_authoritative_inputs", "missing", "unobserved"],
  ] as const) {
    assert.deepEqual([observed(id).after.status, observed(id).group], [status, group], id);
  }
  assert.deepEqual(observed(skipped.check_id).after, { status: "skipped", basis: skipped.basis, detail: "fixture skip" });
  assert.deepEqual(observed("workflow_cost_authoritative_inputs").after, { status: "missing", basis: null, detail: null });
  const legacy = structuredClone(before);
  legacy.receipt.capability_coverage = legacy.receipt.capability_coverage.filter(entry => entry.capability !== WORKFLOW_COST_CHECK_RUN_REF);
  const oldComparison = compare(legacy, after);
  assert.equal(oldComparison?.basis.status, "not_comparable");
  assert(oldComparison.rows.every(row => row.group === "not_comparable"));
  const difference = oldComparison.rows.find(row => row.check_id === "workflow_cost_difference")!;
  assert.deepEqual([difference.before.status, difference.after.status], ["failed", "passed"]);
  const ambiguous = structuredClone(after);
  const predecessor = ambiguous.packet!.selected_context.find(entry => entry.entry_id.startsWith("successor-predecessor:"))!;
  ambiguous.packet!.selected_context.push(predecessor);
  assert.equal(compare(before, ambiguous), undefined);
  const unrelated = structuredClone(after);
  unrelated.run!.metadata.packet_lineage_kind = "initial_user_defined";
  assert.equal(compare(before, unrelated), undefined);
  const otherAdapter = structuredClone(after);
  otherAdapter.run!.metadata.adapter_version = "unrelated_adapter";
  assert.equal(compare(before, otherAdapter), undefined);
  assert.equal(compare(after, after), undefined); // The lookup returned a different receipt.
}

async function main() {
  const repo = process.cwd();
  assert.equal(WORKFLOW_COST_VERIFIER_SOURCE, `sha256:${createHash("sha256").update(readFileSync(path.join(repo, "lib/vnext/workflow-cost-verifier.ts"))).digest("hex")}`);
  const base = { attempt: "10", verification: "2", repair: "4", direct_success: "2/5", inspection: "1", inspected_success: "4/5" };
  const report = { inputs: base, evidence: "constructed development calculation; probabilities and costs are stipulated",
    workflows: { direct: { status: "finite", expected_work: "36" }, inspected: { status: "finite", expected_work: "69/4" } },
    inspection_minus_direct: "-75/4", comparison: "inspection_reduces_work" };
  let cases = 0;
  const verify = (r: unknown, expected: boolean) => { assert.equal(verifyWorkflowCostReport(base, JSON.stringify(r)).consistent, expected); cases++; };
  verify(report, true);
  verify({ ...report, inputs: { ...base, inspection: "20" } }, false);
  verify({ ...report, inspection_minus_direct: "0" }, false);
  verify({ ...report, comparison: "equal_work" }, false);
  verify({ ...report, success: true }, false);
  verify({ ...report, checks: [] }, false);
  verify({ ...report, evidence: "empirically proven benefit" }, false);
  verify({ ...report, workflows: { ...report.workflows, direct: { status: "finite", expected_work: "0" } } }, false);
  for (const key of Object.keys(report)) { const r = { ...report } as Record<string, unknown>; delete r[key]; verify(r, false); }
  for (const key of ["status", "expected_work"]) { const r = structuredClone(report); delete (r.workflows.direct as Record<string, unknown>)[key]; verify(r, false); }
  for (const invalid of ['{"a":"1","a":"2"}', '{"a":"1","\\u0061":"2"}', '{"a":1}', '{"a":true}', '{"a":[]}', '{"a":{"b":{"c":{"d":{"e":null}}}}}', '{"a":null} trailing']) {
    assert.throws(() => parseWorkflowCostJson(invalid)); cases++;
  }
  for (const value of ["1/0", "2.5", "1e2", "-1", "1".repeat(21), "18446744073709551616"]) {
    assert.throws(() => normalizeWorkflowCostInputs({ ...base, attempt: value })); cases++;
  }
  assert.throws(() => normalizeWorkflowCostInputs({ ...base, direct_success: "3/2" })); cases++;
  const tie = calculateWorkflowCost({ ...base, inspection: "0", inspected_success: "2/5" });
  assert.equal(tie.comparison, "equal_work"); assert.equal(tie.inspection_minus_direct, "0"); cases++;
  const exact = calculateWorkflowCost({ attempt: "1/3", verification: "1/7", repair: "2/9", direct_success: "2/3", inspection: "1/5", inspected_success: "2/3" });
  assert.equal(exact.direct.expected_work, "52/63"); assert.equal(exact.inspection_minus_direct, "3/10"); cases++;
  for (const zeros of [false, true]) {
    const inputs = zeros ? { attempt: "0", verification: "0", repair: "0", direct_success: "0", inspection: "0", inspected_success: "0" } : { ...base, direct_success: "0" };
    const v = calculateWorkflowCost(inputs); assert.equal(v.direct.status, "non_completing"); assert.equal(v.direct.expected_work, null); assert.equal(v.comparison, "not_comparable");
    const r = { ...report, inputs, workflows: { direct: v.direct, inspected: v.inspected }, inspection_minus_direct: v.inspection_minus_direct, comparison: v.comparison };
    assert.equal(verifyWorkflowCostReport(inputs, JSON.stringify(r)).consistent, true); cases++;
    r.workflows.direct = { status: "finite", expected_work: "0" }; assert.equal(verifyWorkflowCostReport(inputs, JSON.stringify(r)).consistent, false); cases++;
  }
  const owner = createCanonicalTestResourceRoot("ag-suite-", { shortSocketPaths: true });
  const root = owner.root;
  const owners = [owner];
  const evidenceRoots = [{ root, name: "continuation" }];
  const children: unknown[] = [];
  let completed = false;
  let consumersSettled = true;
  beginCanonicalTestResourceUse(owner);
  try {
    for (const dir of ["home", "bin"]) mkdirSync(path.join(root, dir));
    // Compile trusted application code before entering the isolated observation
    // process; the product verifier never starts a compiler or installs packages.
    for (const [source, target] of [["workflow-cost-verification-fixture.ts", "producer.cjs"], ["workflow-cost-successor-consumer.ts", "consumer.cjs"]]) {
      await build({ entryPoints: [path.join(repo, "scripts", source!)], outfile: path.join(root, target!), bundle: true, platform: "node", format: "cjs", packages: "external",
        plugins: [{ name: "preserve-source-locations", setup(b) { b.onLoad({ filter: /\.(?:mjs|ts)$/ }, async args => ({
          contents: readFileSync(args.path, "utf8").replaceAll("import.meta.url", JSON.stringify(pathToFileURL(args.path).href)), loader: args.path.endsWith(".ts") ? "ts" : "js" })); } }] });
    }
    const environment = (temporaryRoot: string) => ({ ...buildCanonicalChildEnvironment({ temporaryRoot }), NODE_ENV: "test" as const, PATH: path.join(temporaryRoot, "bin"), NODE_PATH: path.join(repo, "node_modules"),
      AUGNES_VNEXT_OPERATOR_PILOT_ENABLED: "1", AUGNES_VNEXT_OPERATOR_WORKSPACE_ID: "workspace:11111111-1111-4111-8111-111111111111",
      AUGNES_VNEXT_OPERATOR_PROJECT_ID: "project:22222222-2222-4222-8222-222222222222", AUGNES_VNEXT_OPERATOR_ID: "operator:workflow-cost" });
    const env = environment(root);
    const child = async (label: string, args: string[], childEnv = env, interrupt = false) => {
      consumersSettled = false;
      const abort = new AbortController(); let marker = false, output = "";
      const result = await runCanonicalChild({ suite: "workflow-cost", label, command: process.execPath, args, cwd: repo, env: childEnv,
        timeoutMs: 30_000, resourceOwner: undefined,
        // The JavaScript owner's optional signal defaults to undefined.
        signal: abort.signal as never,
        stdout: { write(chunk: string | Buffer) { process.stdout.write(chunk); output += String(chunk);
          if (interrupt && output.includes(`interrupt_boundary:${label}`)) { marker = true; abort.abort(); } return true; } } as typeof process.stdout });
      consumersSettled = result.exit_observed && result.streams_closed && result.cleanup_completed && result.remaining_owned_processes === 0;
      children.push(result);
      if (interrupt) { assert(marker); assert.equal(result.cancelled, true); assert.equal(consumersSettled, true); }
      else assert.equal(canonicalChildAcceptanceFailure(result, { suite: "workflow-cost", timeoutMs: 30_000, requireNaturalExit: true }), null);
    };
    const producer = async (mode: string) => child(mode, [path.join(root, "producer.cjs"), mode]);
    const consume = async (name: string) => child(name, [path.join(root, "consumer.cjs"), path.join(root, "session.cookie"), path.join(root, `${name}.md`)]);
    const artifact = (name: string) => JSON.parse(readFileSync(path.join(root, `${name}.md`), "utf8").split("```json\n")[1]!.split("\n```")[0]!);
    await producer("seed"); await consume("rejected-claim"); assert.equal(artifact("rejected-claim").decision, "defer_unverified_or_changed_basis");
    const seed = captureVerification(root, "seed"); assert.equal(seed.result.check_comparison, undefined);
    await producer("replay");
    assert.deepEqual(captureVerification(root, "replay"), seed);
    await producer("correct-report"); await consume("corrected-report"); assert.equal(artifact("corrected-report").decision, "optional_inspection");
    const repaired = captureVerification(root, "correct-report"); assertSuccessorComparison(seed, repaired, true);
    await producer("correct-input"); await consume("corrected-input"); const corrected = artifact("corrected-input"); assert.equal(corrected.decision, "direct");
    const changed = captureVerification(root, "correct-input"); assertSuccessorComparison(repaired, changed, false);
    assert.equal(corrected.recomputed.inspected.expected_work, "41");
    assert(corrected.history.some((r: { failed_checks: string[] }) => r.failed_checks.includes("workflow_cost_difference")));
    assert(corrected.selected_notes.some((n: { source: string }) => n.source === "synthetic-applicability"));
    await producer("unrelated"); await consume("unrelated-change"); const unrelated = artifact("unrelated-change");
    assert.equal(unrelated.latest_receipt, changed.source.receipt_id);
    const config = readVNextLocalOperatorPilotConfigV01(env);
    const db = new Database(config.database_path, { readonly: true, fileMustExist: true });
    try {
      const lookup = (receipt_id: string) => ({ ...config, receipt_id });
      assert.equal(readProjectRunResultDetailV01(db, lookup(seed.source.receipt_id)).check_comparison, undefined);
      assert.deepEqual(readProjectRunResultDetailV01(db, lookup(changed.source.receipt_id)).check_comparison, changed.result.check_comparison);
      assertComparisonFaults(readProjectRunResultSourceBindingV01(db, lookup(seed.source.receipt_id)), readProjectRunResultSourceBindingV01(db, lookup(repaired.source.receipt_id)));
    } finally { db.close(); }
    assert.equal(unrelated.decision, corrected.decision); assert.equal(unrelated.latest_receipt_fingerprint, corrected.latest_receipt_fingerprint);
    assert.deepEqual(unrelated.selected_notes.find((n: { source: string }) => n.source === "independent-checklist"), corrected.selected_notes.find((n: { source: string }) => n.source === "independent-checklist"));
    await producer("refusals");
    for (const mode of ["interrupt-execution", "interrupt-storage", "interrupt-delivery", "cancel-execution", "timeout-execution", "revoke-execution", "missing-check"]) {
      const scenario = createCanonicalTestResourceRoot("ag-suite-", { shortSocketPaths: true });
      owners.push(scenario); beginCanonicalTestResourceUse(scenario); evidenceRoots.push({ root: scenario.root, name: mode });
      for (const dir of ["home", "bin"]) mkdirSync(path.join(scenario.root, dir));
      const childEnv = environment(scenario.root);
      await child(`prepare-${mode}`, [path.join(root, "producer.cjs"), "prepare"], childEnv);
      await child(mode, [path.join(root, "producer.cjs"), mode], childEnv, mode.startsWith("interrupt"));
      if (mode.startsWith("interrupt")) await child(`recover-${mode}`, [path.join(root, "producer.cjs"), mode === "interrupt-delivery" ? "recover-delivery" : "recover"], childEnv);
      if (mode === "missing-check") {
        await child("missing-check-consumer", [path.join(root, "consumer.cjs"), path.join(scenario.root, "session.cookie"), path.join(scenario.root, "rejected-claim.md")], childEnv);
        assert(readFileSync(path.join(scenario.root, "rejected-claim.md"), "utf8").includes('"decision": "defer_unverified_or_changed_basis"'));
      }
    }
    completed = true;
    console.log(JSON.stringify({ status: "passed", pure_cases: cases, fresh_processes: children.length, real_successor_artifacts: 4, model_use: "NOT_RUN", comparative_usefulness: "NOT_RUN" }));
  } finally {
    const evidenceIndex = process.argv.indexOf("--evidence-dir");
    if (evidenceIndex >= 0) {
      const destination = path.resolve(process.argv[evidenceIndex + 1]!);
      assert(destination.startsWith(path.join(repo, ".augnes-local-verification") + path.sep));
      mkdirSync(destination, { recursive: true });
      // Explicit allowlist: no cookie, DB, raw config, bundle or production material.
      for (const source of evidenceRoots) {
        const target = path.join(destination, source.name); mkdirSync(target, { recursive: true });
        for (const name of readdirSync(source.root).filter(n => /^(?:result-|readback-|selection-|isolation-|refusals|recovery|verify-request|rejected-claim|corrected-report|corrected-input|unrelated-change).*\.(?:json|md)$/u.test(n))) copyFileSync(path.join(source.root, name), path.join(target, name));
      }
      writeFileSync(path.join(destination, "children.json"), JSON.stringify({ completed, cases, children }, null, 2));
    }
    if (consumersSettled) for (const resource of owners) settleCanonicalTestResourceUse(resource, { exit_observed: true, streams_closed: true, cleanup_completed: true, remaining_owned_processes: 0 });
    const cleanup = cleanupCanonicalTestResources(owners); console.log(JSON.stringify({ cleanup })); assert(cleanup.every((c: { completed: boolean }) => c.completed));
  }
}
void main().catch(error => { console.error(error); process.exitCode = 1; });
