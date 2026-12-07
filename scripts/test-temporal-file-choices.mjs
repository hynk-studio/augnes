import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { prepareFileChoices, scoreFileChoices } from "./evaluate-temporal-file-choices.mjs";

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
