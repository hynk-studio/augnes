import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { planCanonicalChange, PERMANENT_BROWSER_PHASE_IDS } from "./canonical-change-planner.mjs";
import { GUIDE_BRIEF_COMPONENT_TEST, RECIPIENT_CHECK_IDS } from "./canonical-verification-selection.mjs";
import { buildPhasePlan, resolveVerificationPlan, routeRegisteredMac } from "./run-local-canonical-verification.mjs";
import { validateCanonicalOwnerTargetedChange } from "./validate-canonical-docs-change.mjs";

const cwd = mkdtempSync(path.join(tmpdir(), "ag-selection-"));
const git = (...args) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
function write(file, content) {
  const target = path.join(cwd, file);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, content);
}
function commit(changes) {
  for (const [file, content] of Object.entries(changes)) write(file, content);
  git("add", "--all");
  git("-c", "user.name=Fixture", "-c", "user.email=test@example.invalid", "commit", "-qm", "selection fixture");
  return git("rev-parse", "HEAD");
}
const client = "apps/web_planning/src/continuation-client.js.txt";
const page = "apps/web_planning/src/continuation-page.ts";
const component = "components/blank-state/blank-state-client.tsx";
const clientSource = "function show(value) { return value; }\n";
const pageSource = "export const page = '<p>Report</p>';\n";
const nativeRoundTrip = "lib/vnext/runtime/direct-native-host-round-trip.ts";
const recipientTest = "scripts/test-web-planning-continuation-client.mjs";
const prefix = ["targeted-change-validator", "dependencies-root", "dependencies-nested", "dependencies-web-planning"];
const eventName = "pull_request";
try {
  git("init", "-q");
  const baseSha = commit({ [client]: clientSource, [page]: pageSource, [recipientTest]: "check(1);\n", [component]: "export const view=1;\n",
    [nativeRoundTrip]: "export const version=1;\n", [GUIDE_BRIEF_COMPONENT_TEST]: "check(1);\n", "docs/simple.md": "# Guide\n" });
  const change = (files) => { git("checkout", "--quiet", "--detach", baseSha); return commit(files); };
  const headSha = change({ [recipientTest]: "check(2);\n" });
  const review = (head, checks) => ({ schema: "augnes.verification-selection.v1", base: baseSha, head, tree: git("rev-parse", head + "^{tree}"),
    checks, reason: "Check the recipient draft and the stored report through the real work page." });
  const plan = (head, selection = null) => planCanonicalChange({ cwd, eventName, baseSha, headSha: head, selection });
  const proposed = review(headSha, ["web-succession-browser"]);
  assert.equal(plan(headSha).plan, "consumer-review");
  const selected = plan(headSha, proposed);
  assert.deepEqual(selected.targeted_phase_ids, [...prefix, ...RECIPIENT_CHECK_IDS]);
  assert.deepEqual(selected.browser_phase_ids, ["web-succession-browser"]);
  const definitions = buildPhasePlan({ mode: "changed", selectedPlan: selected.plan, baseSha, headSha,
    targetedPhaseIds: selected.targeted_phase_ids, selection: selected.verification_selection });
  const builtinOnly = buildPhasePlan({ mode: "changed", selectedPlan: "owner-targeted", baseSha, headSha,
    targetedPhaseIds: ["targeted-change-validator", "web-continuation-client"], selection: proposed });
  assert.deepEqual(builtinOnly.map(phase => phase.id), ["targeted-change-validator", "web-continuation-client"]);
  assert.throws(() => buildPhasePlan({ mode: "changed", selectedPlan: "owner-targeted", baseSha, headSha,
    targetedPhaseIds: ["targeted-change-validator", "dependencies-root", "web-recipient-build"], selection: proposed }),
    { code: "invalid_owner_targeted_phase_inventory" });
  const args = definitions[0].args;
  const decoded = JSON.parse(Buffer.from(args[args.indexOf("--selection-data") + 1], "base64url"));
  assert.doesNotThrow(() => validateCanonicalOwnerTargetedChange({ cwd, baseSha, headSha, selection: decoded }));
  assert.equal(definitions.at(-1).browser, true);
  assert.deepEqual(definitions.at(-1).browser_consumers, { "web-planning": 1 });
  assert.equal(definitions.at(-1).head_sha, headSha);
  for (const changes of [{ head: baseSha }, { base: headSha }, { tree: baseSha }, { checks: ["shell --command"] }, { checks: [] }]) {
    assert.throws(() => resolveVerificationPlan({ cwd, mode: "changed", baseSha, headSha, selection: { ...proposed, ...changes } }),
      { code: "invalid_verification_selection" });
  }
  assert.throws(() => resolveVerificationPlan({ cwd, mode: "full", baseSha, headSha, selection: proposed }));
  for (const [file, source] of [
    [client, "function show(value) { return value.label; }"],
    [client, "async function save(value) { await fetch('/save', value); }"],
    [page, "export const page = '<section>Report</section>';"],
  ]) {
    const head = change({ [file]: source });
    const unresolved = plan(head);
    assert.equal(unresolved.plan, "consumer-review");
    assert.deepEqual(unresolved.review_obligations, ["inspect_recipient_view_transport_and_grants:" + file]);
    assert.deepEqual(unresolved.required_product_plan.targeted_phase_ids, [...prefix, ...RECIPIENT_CHECK_IDS]);
    assert.throws(() => plan(head, review(head, ["web-continuation-client"])), { code: "invalid_verification_selection" });
  }
  const native = plan(change({ [nativeRoundTrip]: "export const version=2;\n" }));
  assert.equal(native.plan, "consumer-review");
  assert.deepEqual(native.review_obligations, ["shared_native_host_or_runtime_composition:" + nativeRoundTrip]);
  assert.deepEqual(native.browser_phase_ids, []);
  const journeys = ["e2e-project-experience", "e2e-operator-native-host-execution", "e2e-operator-work-expectation", "e2e-golden"];
  assert.deepEqual(native.required_product_plan, {
    plan: "owner-targeted", targeted_phase_ids: [...prefix, "typecheck", "unit", ...journeys], browser_phase_ids: journeys,
  });
  const nameOnly = plan(change({ "lib/vnext/runtime/another-native-host-round-trip.ts": "export {};\n" }));
  assert.equal(nameOnly.plan, "consumer-review");
  assert.equal(nameOnly.required_product_plan, undefined);

  const mixedConsumer = change({
    "lib/vnext/request-bound-review.ts": "export const read = true;\n",
    [client]: "function show(value) { return value.label; }",
  });
  const unresolvedConsumer = plan(mixedConsumer);
  assert.equal(unresolvedConsumer.plan, "consumer-review");
  const resolved = { ...review(mixedConsumer, ["integration"]),
    resolved_review_obligations: unresolvedConsumer.review_obligations };
  const resolvedPlan = plan(mixedConsumer, resolved);
  assert.equal(resolvedPlan.plan, "owner-targeted");
  assert(resolvedPlan.targeted_phase_ids.includes("integration"));
  assert(resolvedPlan.browser_phase_ids.includes("web-succession-browser"));
  for (const obligations of [[], ["not-an-obligation"], resolved.resolved_review_obligations.slice(1)]) {
    assert.throws(() => plan(mixedConsumer, { ...resolved, resolved_review_obligations: obligations }),
      { code: "invalid_verification_selection" });
  }
  assert.throws(() => plan(mixedConsumer, { ...resolved, tree: baseSha }), { code: "invalid_verification_selection" });
  assert.doesNotThrow(() => validateCanonicalOwnerTargetedChange({ cwd, baseSha, headSha: mixedConsumer, selection: resolved }));

  const renamedPage = "apps/web_planning/src/renamed-page.ts";
  git("checkout", "--quiet", "--detach", baseSha);
  git("mv", page, renamedPage);
  const renameHead = commit({});
  for (const [base, head, from, to] of [
    [baseSha, renameHead, page, renamedPage], [renameHead, baseSha, renamedPage, page],
  ]) {
    const renamed = planCanonicalChange({ cwd, eventName, baseSha: base, headSha: head });
    assert.equal(renamed.plan, "consumer-review");
    assert.deepEqual(renamed.review_obligations, ["inspect_rename_consumers:" + from + "->" + to]);
    assert.deepEqual(renamed.targeted_phase_ids, []);
    assert.deepEqual(renamed.required_product_plan, {
      plan: "owner-targeted", targeted_phase_ids: [...prefix, ...RECIPIENT_CHECK_IDS], browser_phase_ids: ["web-succession-browser"],
    });
  }
  const project = change({ [component]: "export const view=2;\n", [GUIDE_BRIEF_COMPONENT_TEST]: "check(2);\n" });
  const mixed = plan(project, review(project, ["unit", "web-recipient-typecheck"]));
  assert.deepEqual(mixed.targeted_phase_ids, [...prefix, "typecheck", "unit", "e2e-project-experience"]);
  assert.equal(plan(project).plan, "owner-targeted");
  const parents = plan(headSha, review(headSha, ["unit", "integration", "e2e-project-experience"]));
  assert.deepEqual(parents.targeted_phase_ids, [...prefix, "unit", "integration", "e2e-project-experience"]);
  for (const file of ["apps/web_planning/drizzle/0012.sql", "lib/core/recovery.ts"]) {
    const head = change({ [file]: "changed\n" });
    assert.equal(plan(head).plan, "consumer-review");
    assert.throws(() => plan(head, review(head, ["web-continuation-client"])), { code: "invalid_verification_selection" });
  }
  const recovery = change({ "package.json": "{}\n" });
  const expandedFull = plan(recovery, review(recovery, ["e2e-operator-review-control"]));
  assert.equal(expandedFull.plan, "full-canonical");
  assert(expandedFull.browser_phase_ids.includes("e2e-operator-review-control"));
  const docs = change({ "docs/simple.md": "# Updated\n" });
  assert.equal(plan(docs).plan, "documentation-only");
  assert.throws(() => plan(docs, review(docs, ["unit"])), { code: "invalid_verification_selection" });
  assert.deepEqual(resolveVerificationPlan({ cwd, mode: "full", baseSha, headSha }).planner_browser_phase_ids, PERMANENT_BROWSER_PHASE_IDS);
  checkRegisteredWindowsRouting();
  console.log("PASS exact-target selection, mandatory coverage, protected source, suite containment, static, Full and registered Windows routing");
} finally {
  rmSync(cwd, { recursive: true, force: true });
}

function checkRegisteredWindowsRouting() {
  const file = "lib/vnext/native-host/windows-project-root-identity.ts";
  const manifest = "scripts/local-canonical-change-owners.v1.json";
  const baseSha = commit({ [manifest]: readFileSync(new URL("../" + manifest, import.meta.url)), [file]: "export const identity = 1;\n" });
  const headSha = commit({ [file]: "export const identity = 2;\n" });
  const target = { cwd, baseSha, headSha };
  const initial = resolveVerificationPlan({ ...target, mode: "full" });
  const selection = { schema: "augnes.verification-selection.v1", base: baseSha, head: headSha,
    tree: git("rev-parse", headSha + "^{tree}"), checks: ["unit"], reason: "Exercise Windows physical root identity",
    resolved_review_obligations: initial.review_obligations };
  const reviewed = ["changed", "full"].map(mode => ({ mode, plan: resolveVerificationPlan({ ...target, mode, selection }) }));
  // Exercise the production dispatch and Windows inventory without starting a native helper.
  const descriptor = Object.getOwnPropertyDescriptor(process, "platform");
  try {
    Object.defineProperty(process, "platform", { ...descriptor, value: "win32" });
    assert.equal(routeRegisteredMac({ ...target, mode: "full", plan: initial }).status, "review_required");
    for (const invocation of reviewed) {
      assert.equal(routeRegisteredMac({ ...target, ...invocation }), null, "continue into registered Windows admission");
      assert.throws(() => routeRegisteredMac({ ...target, ...invocation, requirement: {
        changed_path: file, observation: "Observe Darwin file identity", checks: ["unit"],
      } }), { code: "mac_observation_requires_darwin" });
    }
    const full = buildPhasePlan({ ...target, mode: "full", selectedPlan: reviewed[1].plan.selected_plan });
    const helper = full.find(phase => phase.id === "native-windows-identity");
    assert.equal(helper?.display, "npm run build:native:windows-identity");
    assert(full.indexOf(helper) < full.findIndex(phase => phase.id === "unit"));
  } finally {
    Object.defineProperty(process, "platform", descriptor);
  }
}
