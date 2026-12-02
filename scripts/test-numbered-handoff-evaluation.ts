import assert from "node:assert/strict";
import { retrieveNumberedHandoff, scoreNumberedHandoffs } from "./evaluate-numbered-handoffs";
import views from "./fixtures/numbered-handoffs/public.json";
import answers from "./fixtures/numbered-handoffs/scripted-answers.json";
import expected from "./fixtures/numbered-handoffs/key.json";

const key = expected as Parameters<typeof scoreNumberedHandoffs>[1];
const runs = views.map(view => retrieveNumberedHandoff(view));
const report = scoreNumberedHandoffs(runs, key, answers);
assert.equal(runs.length, 4);
for (const view of report.views) {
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
console.log("Numbered-handoff retrieval, ordered paths, direct citations and both-snapshot actions passed (2 synthetic pairs).");
