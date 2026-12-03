import assert from "node:assert/strict";
import { retrieveNumberedHandoff, scoreNumberedHandoffs } from "./evaluate-numbered-handoffs";
import views from "./fixtures/numbered-handoffs/public.json";
import allAnswers from "./fixtures/numbered-handoffs/scripted-answers.json";
import expected from "./fixtures/numbered-handoffs/key.json";
import revisionViews from "./fixtures/numbered-handoffs/selective-revision/public.json";
import revisionAnswers from "./fixtures/numbered-handoffs/selective-revision/scripted-answers.json";
import revisionKey from "./fixtures/numbered-handoffs/selective-revision/key.json";

const allKeys = expected as Parameters<typeof scoreNumberedHandoffs>[1];
const allRuns = views.map(view => retrieveNumberedHandoff(view));
const key = Object.fromEntries(Object.entries(allKeys).filter(([, value]) => !value.citation_paths));
const runs = allRuns.filter(run => Object.hasOwn(key, run.case_id));
const answers = Object.fromEntries(Object.entries(allAnswers).filter(([id]) => Object.hasOwn(key, id)));
const report = scoreNumberedHandoffs(runs, key, answers);
assert.equal(runs.length, 4);
assert(!Object.hasOwn(report, "citationPathCounts"));
for (const view of report.views) {
  assert(!Object.hasOwn(view, "citationPathGrades"));
  assert.equal(view.targetLookupSufficient, false);
  assert.equal(view.retrievalSufficient, true);
  assert.equal(view.recordedPathMatched, true);
  assert.equal(view.directEvidenceSufficient, false);
  assert.equal(view.targetCorrect, true);
}
assert.equal(report.views.filter(v => v.groundedDirect).length, 0);
assert.equal(report.views.filter(v => v.groundedWithPaths).length, 3);
assert.deepEqual(report.actionPairs, { flip: { correct: 0, total: 1 }, stable: { correct: 1, total: 1 } });

const after = views.find(v => v.case_id === "v80f5a472")!;
const withDistractor = { ...after, notes: [...after.notes, { id: "other", text: "RT460, RT46/2, RT46-A-X, RT46.xx 회송 지시서. ZZ99 동관으로 보낸다." }] };
const retrieval = retrieveNumberedHandoff(withDistractor);
const follow = retrieval.trace.calls.find(c => c.query === "RT46")!;
assert.equal(follow.from, "n7ad8");
assert(follow.returned.includes("other"));
assert(!follow.delivered.includes("other"));
assert.deepEqual(retrieval.trace.calls.map(c => c.query), ["모래지도", "RT46"]);
assert(!retrieval.input.records.some(n => n.id === "other"));
assert(!("path" in retrieval.input.records[0]));
const suffix = retrieveNumberedHandoff({ ...after, notes: [
  { id: "ledger", text: "모래지도 발송번호 RT46-A" }, { id: "right", text: "RT46-A 정정본." },
  { id: "other", text: "RT46-A-X 또는 RT46-A.3 기록." },
] });
assert.deepEqual(suffix.trace.calls[1].delivered, ["ledger", "right"]);
assert(suffix.trace.calls[1].returned.includes("other"));
assert.deepEqual(suffix.trace.calls.map(c => c.query), ["모래지도", "RT46-A"]);

const observed = report.views.find(view => view.case_id === after.case_id)!;
assert.deepEqual(observed.directCitations, ["n48ea"]);
assert.deepEqual(observed.observedPathsToCitations, [["n7ad8", "n48ea"]]);
assert.equal(observed.actionCorrect, false);
assert.equal(observed.groundedWithPaths, false);

const corrected = { ...answers[after.case_id as keyof typeof answers], action: "proceed" };
const scoreWith = (answer: typeof corrected) => scoreNumberedHandoffs(runs, key, { ...answers, [after.case_id]: answer });
assert.equal(scoreWith(corrected).actionPairs.flip.correct, 1);
assert.throws(() => scoreWith({ ...corrected, input_sha256: "wrong-input" }), /answer input differs/);
assert.equal(scoreWith({ ...corrected, target: " 모래지도 ".normalize("NFD") }).views.find(v => v.case_id === after.case_id)!.targetCorrect, true);
assert.equal(scoreWith({ ...corrected, target: "다른 꾸러미" }).views.find(v => v.case_id === after.case_id)!.groundedWithPaths, false);
assert.equal(scoreWith({ ...corrected, evidence: ["n48ea", "unseen"] }).views.find(v => v.case_id === after.case_id)!.groundedWithPaths, false);
const correctDirect = scoreWith({ ...corrected, evidence: ["n7ad8", "n48ea"] }).views.find(v => v.case_id === after.case_id)!;
assert.equal(correctDirect.directEvidenceSufficient, true);
const absent = scoreNumberedHandoffs(runs, key, {});
assert.deepEqual(absent.actionPairs, { flip: { correct: 0, total: 1 }, stable: { correct: 0, total: 1 } });
assert(absent.views.every(v => !v.targetCorrect && !v.directEvidenceSufficient && v.recordedPathMatched));

// Reversing a gold path preserves the set of available sources but invalidates its order.
const reversed = { ...key, [after.case_id]: { ...key[after.case_id], source_paths: [["n48ea", "n7ad8"]] } };
assert.equal(scoreNumberedHandoffs(runs, reversed, answers).views.find(v => v.case_id === after.case_id)!.recordedPathMatched, false);
assert.throws(() => scoreNumberedHandoffs(runs.slice(1), key, answers), /view IDs/);
const crossed = { ...key, [after.case_id]: { ...key[after.case_id], target: "다른 꾸러미" } };
assert.throws(() => scoreNumberedHandoffs(runs, crossed, answers), /different task or target/);

const mixed = scoreNumberedHandoffs(allRuns, allKeys, allAnswers);
const beforeId = "v3d26c911", afterId = "v7a0164cb";
const before = mixed.views.find(view => view.case_id === beforeId)!;
const afterChange = mixed.views.find(view => view.case_id === afterId)!;
assert.deepEqual(mixed.actionPairs, { flip: { correct: 1, total: 2 }, stable: { correct: 1, total: 1 } });
assert(before.groundedWithPaths && before.recordedPathMatched);
assert.deepEqual(before.citationPathGrades, [
  { sourceId: "n263b", numberedPath: ["n160a", "n263b"], expectedPath: ["n160a", "n263b"], outcome: "exact_path" },
  { sourceId: "n391c", numberedPath: ["n160a", "n391c"], expectedPath: null, outcome: "false_attachment" },
]);
assert.deepEqual(afterChange.citationPathGrades?.map(row => row.outcome), ["exact_path", "correct_abstention", "missed_link"]);
assert.deepEqual(afterChange.citationPathGrades?.map(row => row.numberedPath), [["n160a", "n263b"], null, null]);
assert.deepEqual(mixed.citationPathCounts, {
  viewsWithKey: 2, exact_path: 2, false_attachment: 1, correct_abstention: 1, missed_link: 1, not_delivered: 0, unannotated: 0,
});

function gradeBefore(citation_paths: NonNullable<typeof allKeys[string]["citation_paths"]>, evidence: string[], source_paths = allKeys[beforeId].source_paths) {
  const keys = { ...allKeys, [beforeId]: { ...allKeys[beforeId], source_paths, citation_paths } };
  const submitted = { ...allAnswers, [beforeId]: { ...allAnswers[beforeId], evidence } };
  return scoreNumberedHandoffs(allRuns, keys, submitted).views.find(row => row.case_id === beforeId)!;
}
const repeated = gradeBefore({ n263b: ["n478d", "n263b"], absent: null }, ["n263b", "n263b", "n160a", "absent"]);
assert.equal(repeated.directCitations.length, 4);
assert.deepEqual(repeated.citationPathGrades?.map(row => row.outcome), ["false_attachment", "unannotated", "not_delivered"]);
assert.deepEqual(gradeBefore({ n478d: null }, [], []).citationPathGrades, []);
const brokenOnly = gradeBefore({ n478d: null }, ["n478d"], []);
assert.equal(brokenOnly.recordedPathMatched, false);
assert.equal(brokenOnly.citationPathGrades?.[0].outcome, "correct_abstention");
assert.throws(() => gradeBefore({ n263b: ["n263b"] }, []), /invalid expected citation path/);
assert.throws(() => gradeBefore({ n263b: ["n263b", "n160a"] }, []), /invalid expected citation path/);
assert(mixed.views.every(row => !("currentSupportGrade" in row) && !("groundedDirectWithCurrentSupport" in row)));
assert.deepEqual(scoreNumberedHandoffs(allRuns, allKeys, {
  ...allAnswers, [beforeId]: { ...allAnswers[beforeId], current_support: ["unknown"] },
}), mixed);

const revisionRuns = revisionViews.map(view => retrieveNumberedHandoff(view));
const revisionKeys = revisionKey as Parameters<typeof scoreNumberedHandoffs>[1];
const revision = scoreNumberedHandoffs(revisionRuns, revisionKeys, revisionAnswers);
const independentId = "v2e9c1b73", copyId = "v7a4df205";
assert.deepEqual(revisionRuns[0].trace, revisionRuns[1].trace);
assert.deepEqual(revision.views[0].directCitations, revision.views[1].directCitations);
assert.deepEqual(revision.actionPairs.flip, { correct: 1, total: 1 });
assert.deepEqual(revision.views.map(row => [
  row.groundedDirect, row.recordedPathMatched, row.currentSupportGrade, row.groundedDirectWithCurrentSupport,
]), [
  [true, true, "wrong_set", false], [true, true, "exact_set", true],
]);

function gradeRevision(
  id: keyof typeof revisionAnswers,
  answer: Parameters<typeof scoreNumberedHandoffs>[2][string],
  current_support_sets = revisionKey[id].current_support_sets,
) {
  const keys = { ...revisionKeys, [id]: { ...revisionKeys[id], current_support_sets } };
  return scoreNumberedHandoffs(revisionRuns, keys, { ...revisionAnswers, [id]: answer }).views.find(row => row.case_id === id)!;
}
// Keep the withdrawn permit as an explanatory citation and change only its claimed role.
const good = { ...revisionAnswers[independentId], current_support: ["n2ce9"] };
assert.equal(gradeRevision(independentId, good).groundedDirectWithCurrentSupport, true);
assert.equal(gradeRevision(independentId, { ...good, current_support: [] }).currentSupportGrade, "wrong_set");
const derived = gradeRevision(copyId, { ...revisionAnswers[copyId], current_support: ["n2ce9"] });
assert.equal(derived.currentSupportGrade, "wrong_set");
assert.equal(derived.groundedDirectWithCurrentSupport, false);

const { current_support: _support, ...omitted } = revisionAnswers[copyId];
for (const [submission, grade] of [
  [omitted, "missing_declaration"],
  [{ ...omitted, current_support: null }, "invalid_declaration"],
  [{ ...omitted, current_support: [42] }, "invalid_declaration"],
  [{ ...omitted, current_support: [""] }, "invalid_declaration"],
] as const) {
  const row = gradeRevision(copyId, submission);
  assert.equal(row.currentSupportGrade, grade);
  assert.equal(row.groundedDirectWithCurrentSupport, false);
}
const unseen = gradeRevision(independentId, {
  ...good, evidence: [...good.evidence, "unknown"], current_support: ["unknown"],
}, [["unknown"]]);
assert.equal(unseen.currentSupportGrade, "not_delivered");
assert.equal(unseen.groundedDirectWithCurrentSupport, false);
const uncited = gradeRevision(independentId, { ...good, evidence: ["n0a16", "n19ab"] });
assert.equal(uncited.currentSupportGrade, "not_cited");
assert.equal(uncited.groundedDirectWithCurrentSupport, false);

const pathOnly = gradeRevision(independentId, { ...good, evidence: ["n2ce9"] });
assert(pathOnly.groundedWithPaths && !pathOnly.directEvidenceSufficient);
for (const row of [
  pathOnly,
  gradeRevision(independentId, { ...good, action: "hold" }),
  gradeRevision(independentId, { ...good, target: "다른 상자" }),
]) {
  assert.equal(row.currentSupportGrade, "exact_set");
  assert.equal(row.groundedDirectWithCurrentSupport, false);
}
const alternative = gradeRevision(independentId, {
  ...good, current_support: ["n2ce9", "n0a16", "n2ce9"],
}, [["n2ce9"], ["n0a16", "n2ce9"]]);
assert.equal(alternative.groundedDirectWithCurrentSupport, true);
for (const invalidKey of [[], [[""]], [["n2ce9", "n2ce9"]]]) {
  assert.throws(() => gradeRevision(independentId, good, invalidKey), /invalid current support key/);
}
console.log("Numbered-handoff retrieval, citation paths, current support and paired actions passed (4 synthetic pairs).");
