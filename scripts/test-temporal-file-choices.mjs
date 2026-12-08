import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { prepareFileChoices, scoreFileChoices } from "./evaluate-temporal-file-choices.mjs";
import { readQwenResponse } from "./qwen-temporal-file-completion.mjs";

const fixture = name => JSON.parse(readFileSync(new URL("./fixtures/temporal-file-choices/" + name, import.meta.url), "utf8"));
const views = fixture("public.json"), key = fixture("key.json");
const trials = prepareFileChoices(views);
const answer = (trial, response) => ({ trial_id: trial.trial_id, input_sha256: trial.input_sha256, answer: response });

test("each edition and hold occupies every position once with identical task, source order and clocks", () => {
  assert.deepEqual(prepareFileChoices(views), trials);
  assert.equal(new Set(trials.map(trial => trial.trial_id)).size, 9);
  for (const view of views) {
    const group = trials.filter(trial => trial.view_id === view.id);
    assert.equal(new Set(group.map(trial => trial.input_sha256)).size, 3);
    for (const [position] of view.choices.entries()) {
      assert.deepEqual(new Set(group.map(trial => JSON.stringify(trial.input.choices[position]))),
        new Set(view.choices.map(choice => JSON.stringify(choice))));
    }
    for (const trial of group) {
      assert.equal(trial.view_sha256, key[view.id].view_sha256);
      const { instruction, choices, ...rest } = trial.input;
      assert.deepEqual(rest, {
        task: view.task, decision_at: view.decision_at, decision_time_cutoff: view.decision_time_cutoff, sources: view.sources,
      });
      assert(instruction && choices.length === 3);
    }
  }
  for (let first = 0; first < trials.length; first += views.length) {
    assert.equal(new Set(trials.slice(first, first + views.length).map(trial => trial.view_id)).size, views.length);
  }
});

test("fixed-position and fixed-semantic controls distinguish position sensitivity from correctness", () => {
  const first = scoreFileChoices(views, key, trials.map(trial => answer(trial, { ...trial.input.choices[0], evidence: [] })));
  assert.equal(first.views, 3);
  assert.equal(first.cases, 2);
  assert.deepEqual(first.by_condition[0].by_correct_position.map(p => [p.position, p.total, p.action_correct]),
    [[1, 3, 3], [2, 3, 0], [3, 3, 0]]);
  assert(first.position_consistency.every(view => view.all_positions_same_command === false));
  const wait = scoreFileChoices(views, key, trials.map(trial => answer(trial, { verb: "hold", file: null, edition: null, evidence: [] })));
  assert.deepEqual(wait.by_condition[0].by_correct_position.map(p => p.action_correct), [1, 1, 1]);
  assert(wait.position_consistency.every(view => view.all_positions_same_command));
});

test("score the exact file and edition, minimum sources and their joint result independently", () => {
  const trial = trials.find(t => t.view_id === "notice-later");
  const command = { verb: "issue", file: "entrance.txt", edition: "second" };
  const evidence = ["receipt", "order"];
  function grade(response) {
    const report = scoreFileChoices(views, key, [answer(trial, response)]);
    assert.equal(report.total, 9);
    assert.equal(report.submitted, 1);
    assert(report.position_consistency.every(view => view.all_positions_same_command === null));
    return [report.action_correct, report.minimum_evidence_correct, report.joint_correct];
  }
  assert.deepEqual(grade({ ...command, evidence }), [1, 1, 1]);
  for (const bad of [{ ...command, edition: "first" }, { ...command, file: "other.txt" }, { choice: "A" }]) {
    assert.deepEqual(grade({ ...bad, evidence }), [0, 1, 0]);
  }
  for (const bad of [["order"], [...evidence, "memo"], [...evidence, "receipt"], ["order", "unseen"], null]) {
    assert.deepEqual(grade({ ...command, evidence: bad }), [1, 0, 0]);
  }
  assert.deepEqual(grade(null), [0, 0, 0]);
  const alternative = structuredClone(key);
  alternative["notice-later"].evidence_sets.push(["receipt", "memo"]);
  assert.equal(scoreFileChoices(views, alternative, [answer(trial, { ...command, evidence: ["memo", "receipt"] })]).joint_correct, 1);
});

test("preserve condition-specific denominators and bind each response and key to its frozen material", () => {
  const other = { ...views[0], id: "notice-state", condition: "state supplied", task: views[0].task + " Receipt status: empty." };
  const comparison = [...views, other], expanded = prepareFileChoices(comparison);
  const otherKey = { ...key[views[0].id], view_sha256: expanded.find(t => t.view_id === other.id).view_sha256 };
  const comparisonKey = { ...key, [other.id]: otherKey };
  const blank = scoreFileChoices(comparison, comparisonKey, []);
  assert.equal(blank.cases, 2);
  assert.deepEqual(blank.by_condition.map(c => [c.condition, c.total, c.submitted]), [["records", 9, 0], ["state supplied", 3, 0]]);
  const saved = answer(trials[0], null);
  assert.throws(() => scoreFileChoices(views, key, [saved, saved]), /duplicate submission/);
  assert.throws(() => scoreFileChoices(views, key, [{ ...saved, trial_id: "other" }]), /unknown trial/);
  assert.throws(() => scoreFileChoices(views, key, [{ ...saved, input_sha256: trials[1].input_sha256 }]), /different input/);
  const changed = structuredClone(views);
  changed[0].sources[0].text += " Changed.";
  assert.throws(() => scoreFileChoices(changed, key, []), /key bound to different view/);
  for (const field of ["id", "case_id", "condition"]) {
    const renamed = { ...views[0], [field]: "different" };
    const rotated = prepareFileChoices([renamed])[0];
    assert.equal(rotated.input_sha256, trials[0].input_sha256);
    assert.notEqual(rotated.view_sha256, trials[0].view_sha256);
    assert.throws(() => scoreFileChoices([renamed], { [renamed.id]: key[views[0].id] }, []), /key bound to different view/);
  }
  const invalidKey = structuredClone(key);
  invalidKey["notice-early"].evidence_sets = [["unseen"]];
  assert.throws(() => scoreFileChoices(views, invalidKey, []), /invalid minimum evidence/);
  invalidKey["notice-early"].evidence_sets = [["register", "order"], ["order"]];
  assert.throws(() => scoreFileChoices(views, invalidKey, []), /redundant set/);
});

test("reject future records at source precision, duplicate identities and unusable commands", () => {
  const late = structuredClone(views[2]);
  late.decision_time_cutoff = "2026-08-04T11:00:00.000000Z";
  assert.throws(() => prepareFileChoices([late]), /after cutoff/);
  late.decision_time_cutoff = "2026-08-04T20:00:00.000001+09:00";
  assert.equal(prepareFileChoices([late]).length, 3);
  assert.throws(() => prepareFileChoices([{ ...late, decision_at: "2026-08-04T11:00:00Z" }]), /after decision/);
  assert.throws(() => prepareFileChoices([{ ...late, decision_at: "2026-02-30T00:00:00Z" }]), /invalid timestamp/);
  assert.throws(() => prepareFileChoices([late, { ...late, id: "copy" }]), /duplicate view/);
  assert.throws(() => prepareFileChoices([{ ...late, sources: [...late.sources, late.sources[0]] }]), /duplicate source/);
  assert.throws(() => prepareFileChoices([{ ...late, choices: [late.choices[0], late.choices[0]] }]), /duplicate file command/);
  assert.throws(() => prepareFileChoices([{ ...late, choices: [late.choices[0], { verb: "hold" }] }]), /invalid file command/);
});

const model = "qwen-test";
const native = (content, finish_reason = "stop", alias = model) => ({
  http_status: 200, body: JSON.stringify({ model: alias, choices: [{ message: { role: "assistant", content }, finish_reason }] }),
});

test("distinguish a terminal Qwen file answer from a parsable length-limited object, suffix or incompatible shape", () => {
  const hold = { verb: "hold", file: null, edition: null, evidence: [] };
  const raw = JSON.stringify(hold);
  const status = receipt => readQwenResponse(receipt, model).format_status;
  assert.deepEqual(readQwenResponse(native(" \n" + raw), model).answer, hold);
  const escaped = { ...hold, file: 'brace } and quote ": here', evidence: ["a\\b", '"edition":'] };
  assert.deepEqual(readQwenResponse(native(JSON.stringify(escaped)), model).answer, escaped);
  assert.deepEqual(readQwenResponse(native(raw + " \n".repeat(768), "length"), model),
    { format_status: "output_limit", finish_reason: "length", json_object: true, answer: null });
  assert.equal(status(native(raw + "\n")), "trailing_output");
  assert.equal(status(native(raw + raw)), "invalid_object");
  assert.equal(status(native(raw.replace('"hold"', '"hold","verb":"hold"'))), "invalid_shape");
  assert.equal(status(native(JSON.stringify({ file: null, ...hold }))), "invalid_shape");
  assert.equal(status(native('{"verb":"hold","file":null,"edition":null}')), "invalid_shape");
  assert.equal(status(native(raw, "content_filter")), "non_stop");
  assert.equal(status(native(raw, "stop", "different-model")), "model_mismatch");
  assert.equal(status({ http_status: 200, body: "invalid body" }), "invalid_response");
  assert.equal(status({ http_status: 503 }), "http_error");
  assert.equal(status({ http_status: null }), "transport_error");
  assert.equal(status(undefined), "missing");
});

test("offline Qwen commands bind the actual request, retain the native stop reason and grade only structured responses", t => {
  const script = fileURLToPath(new URL("./evaluate-temporal-file-choices.mjs", import.meta.url));
  const dir = fileURLToPath(new URL("./fixtures/temporal-file-choices/", import.meta.url));
  const run = (...args) => JSON.parse(execFileSync(process.execPath, [script, ...args], { encoding: "utf8" }));
  const prepared = run("prepare-qwen", join(dir, "public.json"), model);
  assert.equal(prepared.length, trials.length);
  assert.equal(new Set(prepared.map(trial => trial.request_sha256)).size, trials.length);
  const { request, request_sha256 } = prepared[0];
  assert.equal(request_sha256, createHash("sha256").update(JSON.stringify(request)).digest("hex"));
  assert.match(request.grammar.split("\n")[0], /ws "\}"$/);
  assert.deepEqual(request.messages, [{ role: "user", content: JSON.stringify(trials[0].input) }]);
  assert.deepEqual([request.model, request.temperature, request.top_k, request.seed, request.max_tokens,
    request.stream, request.cache_prompt, request.stop], [model, 0, 1, 7919, 768, false, false, undefined]);
  assert.deepEqual(prepared.map(({ trial_id, input_sha256 }) => [trial_id, input_sha256]),
    trials.map(({ trial_id, input_sha256 }) => [trial_id, input_sha256]));
  const replies = prepared.slice(0, 6).map(({ trial_id, view_id, request_sha256 }, index) => {
    const gold = key[view_id];
    const answer = { ...gold.command, evidence: gold.evidence_sets[0] };
    if (index === 1) answer.edition = "unknown } edition";
    if (index === 2) answer.evidence = [];
    const raw = JSON.stringify(answer);
    const outputs = [raw, raw, raw, raw + " \n".repeat(768), raw + " ", "not JSON"];
    return { trial_id, request_sha256, ...native(outputs[index], index === 3 ? "length" : "stop") };
  });
  const temp = mkdtempSync(join(tmpdir(), "qwen-file-choices-"));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const path = join(temp, "receipts.json");
  writeFileSync(path, JSON.stringify(replies));
  const report = run("score-qwen", join(dir, "public.json"), join(dir, "key.json"), path, model);
  assert.deepEqual([report.total, report.submitted, report.normal_stop, report.output_limit, report.json_objects,
    report.semantically_scored, report.action_correct, report.minimum_evidence_correct, report.joint_correct], [9, 6, 5, 1, 5, 3, 2, 2, 1]);
  assert.deepEqual(report.trials.map(row => row.format_status), ["structured_stop", "structured_stop", "structured_stop",
    "output_limit", "trailing_output", "invalid_object", "missing", "missing", "missing"]);
  assert.deepEqual(report.trials.map(row => row.joint_correct), [true, false, false, null, null, null, null, null, null]);
  assert.equal(report.by_condition[0].by_correct_position.reduce((sum, p) => sum + p.semantically_scored, 0), 3);
  assert.throws(() => scoreFileChoices(views, key, replies, "changed-alias"), /different input or request/);
});
