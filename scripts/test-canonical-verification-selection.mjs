import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { planCanonicalChange, PERMANENT_BROWSER_PHASE_IDS } from "./canonical-change-planner.mjs";
import { GUIDE_BRIEF_COMPONENT_TEST, RECIPIENT_CHECK_IDS } from "./canonical-verification-selection.mjs";
import { buildPhasePlan, resolveVerificationPlan } from "./run-local-canonical-verification.mjs";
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
const clientSource = `function controls(){return;}
async function api(path,body){
  if(!valid){
    lost=true;current=null;$('work-context').replaceChildren();
    throw Error('ended');
  }
}
function sameFile(a,b){
  return a && b && a.name===b.name && a.digest===b.digest && a.bytes===b.bytes && a.role===b.role;
}
function showFileDecision(parent){return parent;}
function showRecipientBrief(box,value,history){
  const head=value.saved;
  paragraph(box,head.goal);
}
function show(value){
  current=value;
}
if(manage){
  grant();
}else if(!readOnly){
  $('update-form').onsubmit=()=>api('/save',{next_action:$('next-action').value});
}
`;
const pageSource = '<textarea id="report" maxlength="500" required></textarea>\n  <label for="next-action">next</label>\n';
const panel = '<button id="pick-history" type="button">Insert</button>\n';
const enhancedClient = clientSource
  .replace("function showFileDecision", "function chooseHistory(){\n  const report=$('report');\n  report.value='chosen';\n}\nfunction showFileDecision")
  .replace("  $('update-form').onsubmit", "  $('pick-history').onclick=chooseHistory;\n  $('update-form').onsubmit");
const prefix = ["targeted-change-validator", "dependencies-root", "dependencies-nested", "dependencies-web-planning"];
const eventName = "pull_request";
try {
  git("init", "-q");
  const baseSha = commit({ [client]: clientSource, [page]: pageSource, [component]: "export const view=1;\n",
    [GUIDE_BRIEF_COMPONENT_TEST]: "check(1);\n", "docs/simple.md": "# Guide\n" });
  const change = (files) => { git("checkout", "--quiet", "--detach", baseSha); return commit(files); };
  const headSha = change({ [client]: enhancedClient, [page]: pageSource.replace("  <label", panel + "  <label") });
  const review = (head, checks) => ({ schema: "augnes.verification-selection.v1", base: baseSha, head, tree: git("rev-parse", head + "^{tree}"),
    checks, reason: "Check the recipient draft and the stored report through the real work page." });
  const plan = (head, selection = null) => planCanonicalChange({ cwd, eventName, baseSha, headSha: head, selection });
  const proposed = review(headSha, ["web-succession-browser"]);
  assert.equal(plan(headSha).plan, "full-canonical");
  const selected = plan(headSha, proposed);
  assert.deepEqual(selected.targeted_phase_ids, [...prefix, ...RECIPIENT_CHECK_IDS]);
  assert.deepEqual(selected.browser_phase_ids, ["web-succession-browser"]);
  const definitions = buildPhasePlan({ mode: "changed", selectedPlan: selected.plan, baseSha, headSha,
    targetedPhaseIds: selected.targeted_phase_ids, selection: selected.verification_selection });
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
  for (const source of [
    enhancedClient.replace("next_action:", "next_step:"),
    enhancedClient.replace("  paragraph(box,head.goal);", "  paragraph(box,head.goal);\n  head.revision += 1;"),
    enhancedClient.replace("report.value='chosen';", "const record=current.saved; record.value='chosen';"),
    enhancedClient.replace("report.value='chosen';", "api('/save',{});"),
    enhancedClient.replace("report.value='chosen';", "window.fetch('/save');"),
    enhancedClient.replace("if(!valid)", "if(false)"),
    enhancedClient.replace("function chooseHistory", "function controls () {return;}\nfunction chooseHistory"),
    enhancedClient.replace("pick-history').onclick", "update-submit').onclick"),
  ]) {
    const head = change({ [client]: source, [page]: pageSource.replace("  <label", panel + "  <label") });
    assert.equal(plan(head, review(head, ["web-continuation-client"])).plan, "full-canonical");
  }
  const project = change({ [component]: "export const view=2;\n", [GUIDE_BRIEF_COMPONENT_TEST]: "check(2);\n" });
  const mixed = plan(project, review(project, ["unit", "web-recipient-typecheck"]));
  assert.deepEqual(mixed.targeted_phase_ids, [...prefix, "typecheck", "unit", "e2e-project-experience"]);
  assert.equal(plan(project).plan, "full-canonical");
  const parents = plan(headSha, review(headSha, ["unit", "integration", "e2e-project-experience"]));
  assert.deepEqual(parents.targeted_phase_ids, [...prefix, "unit", "integration", "e2e-project-experience"]);
  for (const file of ["apps/web_planning/drizzle/0012.sql", "lib/core/recovery.ts", "scripts/canonical-verification-selection.mjs"]) {
    const head = change({ [file]: "changed\n" });
    assert.equal(plan(head, review(head, ["web-continuation-client"])).plan, "full-canonical");
  }
  const recovery = change({ "scripts/recovery-canonical-record-validator.ts": "changed\n",
    "scripts/test-vnext-project-work-initialization.ts": "changed\n" });
  const extraBrowser = "e2e-operator-review-control";
  assert(!plan(recovery).browser_phase_ids.includes(extraBrowser));
  const expandedFull = plan(recovery, review(recovery, [extraBrowser]));
  assert.equal(expandedFull.plan, "full-canonical");
  assert(expandedFull.browser_phase_ids.includes(extraBrowser));
  const docs = change({ "docs/simple.md": "# Updated\n" });
  assert.equal(plan(docs).plan, "documentation-only");
  assert.throws(() => plan(docs, review(docs, ["unit"])), { code: "invalid_verification_selection" });
  assert.deepEqual(resolveVerificationPlan({ cwd, mode: "full", baseSha, headSha }).planner_browser_phase_ids, PERMANENT_BROWSER_PHASE_IDS);
  console.log("PASS exact-target selection, mandatory coverage, protected source, suite containment, static and Full compatibility");
} finally {
  rmSync(cwd, { recursive: true, force: true });
}
