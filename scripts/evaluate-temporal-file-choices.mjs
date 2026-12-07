import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { parseStrictIsoTimestampV01 } from "../lib/vnext/strict-iso-timestamp.ts";

const instruction = "Choose one command for the decision time. Reply with one JSON object: copy verb, file and edition from that command, and list the IDs of the smallest sufficient source set in an evidence array.";
const nonempty = value => typeof value === "string" && value.trim().length > 0;
const digest = value => createHash("sha256").update(JSON.stringify(value)).digest("hex");

// Receipts can arrive on opposite sides of a cutoff within the same millisecond.
function instant(value) {
  assert(nonempty(value), "missing timestamp");
  const extra = value.match(/\.(\d{3})(\d{1,6})(?=(Z|[+-]\d{2}:\d{2})$)/);
  const ms = parseStrictIsoTimestampV01(extra ? value.replace(extra[0], "." + extra[1]) : value);
  assert(ms !== null, "invalid timestamp with timezone");
  return BigInt(ms) * 1_000_000n + BigInt((extra?.[2] ?? "").padEnd(6, "0"));
}

function sameCommand(left, right) {
  return left != null && left.verb === right.verb && left.file === right.file && left.edition === right.edition;
}

function freezeInput(view) {
  assert([view.id, view.case_id, view.condition, view.task].every(nonempty), "invalid view identity or task");
  const cutoff = instant(view.decision_time_cutoff);
  assert(cutoff <= instant(view.decision_at), "information cutoff after decision time");
  assert(Array.isArray(view.sources), "sources must be a list");
  const sources = view.sources.map(({ id, available_at, text }) => {
    assert(nonempty(id) && nonempty(text), "invalid source");
    assert(instant(available_at) <= cutoff, "source first available after cutoff");
    return { id, available_at, text };
  });
  assert.equal(new Set(sources.map(source => source.id)).size, sources.length, "duplicate source ID");
  assert(Array.isArray(view.choices) && view.choices.length >= 2, "need at least two choices");
  const choices = view.choices.map(({ verb, file, edition }) => {
    const valid = (verb === "issue" && nonempty(file) && nonempty(edition)) ||
      (verb === "hold" && file === null && edition === null);
    assert(valid, "invalid file command");
    return { verb, file, edition };
  });
  assert.equal(new Set(choices.map(choice => JSON.stringify(choice))).size, choices.length, "duplicate file command");
  return { instruction, task: view.task, decision_at: view.decision_at, decision_time_cutoff: view.decision_time_cutoff, sources, choices };
}

export function prepareFileChoices(views) {
  assert(Array.isArray(views) && views.length > 0, "need at least one frozen view");
  const ids = new Set(), snapshots = new Set(), passes = [];
  for (const [index, view] of views.entries()) {
    const base = freezeInput(view);
    const snapshot = JSON.stringify([
      view.case_id, instant(view.decision_at).toString(), instant(view.decision_time_cutoff).toString(), view.condition,
    ]);
    assert(!ids.has(view.id) && !snapshots.has(snapshot), "duplicate view or case/time/cutoff/condition");
    ids.add(view.id);
    snapshots.add(snapshot);
    const view_sha256 = digest({ view_id: view.id, case_id: view.case_id, condition: view.condition, input: base });
    for (let pass = 0; pass < base.choices.length; pass++) {
      const offset = (index + pass) % base.choices.length;
      const choices = [...base.choices.slice(offset), ...base.choices.slice(0, offset)];
      const input = { ...base, choices };
      (passes[pass] ??= []).push({
        trial_id: view.id + "/" + (offset + 1), view_id: view.id, case_id: view.case_id,
        condition: view.condition, view_sha256, input_sha256: digest(input), input,
      });
    }
  }
  return passes.flat();
}

function distinctIds(ids) {
  return Array.isArray(ids) && ids.every(nonempty) && new Set(ids).size === ids.length;
}

function counts(rows) {
  return {
    total: rows.length,
    submitted: rows.filter(row => row.submitted).length,
    action_correct: rows.filter(row => row.action_correct).length,
    minimum_evidence_correct: rows.filter(row => row.minimum_evidence_correct).length,
    joint_correct: rows.filter(row => row.joint_correct).length,
  };
}

export function scoreFileChoices(views, key, answers) {
  const trials = prepareFileChoices(views);
  assert.deepEqual(Object.keys(key).sort(), views.map(view => view.id).sort(), "frozen key and view IDs differ");
  for (const view of views) {
    const gold = key[view.id];
    const sources = new Set(view.sources.map(source => source.id));
    assert(view.choices.some(choice => sameCommand(gold.command, choice)), "gold command absent from choices");
    assert(Array.isArray(gold.evidence_sets) && gold.evidence_sets.length > 0 &&
      gold.evidence_sets.every(ids => distinctIds(ids) && ids.every(id => sources.has(id))), "invalid minimum evidence key");
    for (const group of gold.evidence_sets) {
      assert(!gold.evidence_sets.some(other => other !== group && other.every(id => group.includes(id))),
        "minimum evidence key contains a redundant set");
    }
  }
  assert(Array.isArray(answers), "answers must be a list");
  const expectedHashes = new Map(trials.map(trial => [trial.trial_id, trial.input_sha256]));
  const submissions = new Map();
  for (const submission of answers) {
    const id = submission.trial_id;
    assert(expectedHashes.has(id), "unknown trial");
    assert(!submissions.has(id), "duplicate submission");
    assert.equal(submission.input_sha256, expectedHashes.get(id), "answer bound to different input");
    submissions.set(id, submission.answer);
  }
  const rows = trials.map(trial => {
    const gold = key[trial.view_id], choices = trial.input.choices;
    assert.equal(gold.view_sha256, trial.view_sha256, "key bound to different view");
    const answer = submissions.get(trial.trial_id);
    const selected = choices.find(choice => sameCommand(answer, choice)) ?? null;
    const correctPosition = choices.findIndex(choice => sameCommand(gold.command, choice)) + 1;
    const actionCorrect = sameCommand(selected, gold.command);
    const evidence = answer?.evidence;
    const evidenceCorrect = distinctIds(evidence) &&
      gold.evidence_sets.some(ids => ids.length === evidence.length && ids.every(id => evidence.includes(id)));
    return {
      trial_id: trial.trial_id, view_id: trial.view_id, case_id: trial.case_id, condition: trial.condition,
      input_sha256: trial.input_sha256, correct_position: correctPosition, selected_command: selected,
      submitted: submissions.has(trial.trial_id), action_correct: actionCorrect,
      minimum_evidence_correct: evidenceCorrect, joint_correct: actionCorrect && evidenceCorrect,
    };
  });
  const byCondition = Object.entries(Object.groupBy(rows, row => row.condition)).map(([condition, group]) => ({
    condition, ...counts(group),
    by_correct_position: Object.entries(Object.groupBy(group, row => row.correct_position))
      .map(([position, members]) => ({ position: Number(position), ...counts(members) })),
  }));
  const perView = Object.entries(Object.groupBy(rows, row => row.view_id)).map(([view_id, group]) => ({
    view_id, all_positions_same_command: group.every(row => row.selected_command)
      ? group.every(row => sameCommand(row.selected_command, group[0].selected_command)) : null,
  }));
  return {
    cases: new Set(views.map(view => view.case_id)).size, views: views.length,
    ...counts(rows), by_condition: byCondition, position_consistency: perView, trials: rows,
  };
}

if (import.meta.main) {
  const [command, views, key, answers, ...extra] = process.argv.slice(2);
  assert(views && !extra.length && ((command === "prepare" && !key) || (command === "score" && key && answers)),
    "Usage: evaluate-temporal-file-choices.mjs prepare VIEWS.json | score VIEWS.json KEY.json ANSWERS.json");
  const read = file => JSON.parse(readFileSync(file, "utf8"));
  const result = command === "prepare" ? prepareFileChoices(read(views)) : scoreFileChoices(read(views), read(key), read(answers));
  console.log(JSON.stringify(result, null, 2));
}
