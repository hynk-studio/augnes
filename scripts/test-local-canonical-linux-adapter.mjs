import assert from "node:assert/strict";
import { isAdapterOutputChange } from "./local-canonical-linux-adapter-scope.mjs";
import { inspectLinuxAdapterReceipt } from "./local-canonical-linux-adapter.mjs";
import { finalizeReceipt } from "./local-canonical-receipt.mjs";

// The first profile admits the pre- and post-#1762 forms. Keep these small
// examples independent of the installed adapter or the depth of Git history.
const original = `export async function handleLlamaMessageV01(message, handleMessage) {
  const response = await handleMessage(message);
  if (!response?.result) return response;
  const text = JSON.stringify(response.result.structuredContent);
  if (typeof text !== "string") return response;
  return { ...response, result: { ...response.result, content: [...response.result.content, {type:"text", text}] } };
}`;
const revised = original.replace("  return { ...response", `  const content = [...response.result.content];
  if (message.params?.name === "preview" && message.params.arguments?.changes) {
    const fields = Object.keys(message.params.arguments.changes);
    content.push({type:"text", text:"Submitted: " + JSON.stringify(fields)});
  }
  content.push({type:"text", text});
  return { ...response`).replace("content: [...response.result.content, {type:\"text\", text}]", "content");
assert(isAdapterOutputChange(original, revised));
const expression = '"Submitted: " + JSON.stringify(fields)';
for (const value of ["42", "null", "{}", "process.platform", "response.result._meta", "JSON.stringify(message)",
  "JSON.stringify(message.params.arguments.changes)", "message.params.arguments.repositoryRoot"]) {
  assert.equal(isAdapterOutputChange(original, revised.replace(expression, value)), false, value);
}
for (const [before, after] of [
  ["await handleMessage(message)", "await handleMessage({})"],
  ["const fields", "await handleMessage(message); const fields"],
  ["const content = [...response.result.content]", "const content = response.result.content"],
  ["...response.result, content", "...response.result, isError: false, content"],
  ["const fields", "response.result.structuredContent = {}; const fields"],
  ['type:"text", text:"Submitted: "', 'type:"image", text:"Submitted: "'],
  ["message.params?.name", "message.params.arguments.repositoryRoot"],
  ["export async", 'import fs from "node:fs"; export async'],
]) {
  const candidate = revised.replace(before, after);
  assert.notEqual(candidate, revised);
  assert.equal(isAdapterOutputChange(original, candidate), false, after);
}

const target = { base: "a".repeat(40), head: "b".repeat(40), tree: "c".repeat(40),
  node_version: "24.22.1", npm_version: "11.16.0", checks: ["change-validator", "accepted-fixture"], review_obligations: [] };
const host = { platform: "linux", arch: "x64", node: target.node_version, npm: target.npm_version };
const results = target.checks.map(label => ({ label, duration_ms: 12, timed_out: false, cancelled: false, spawn_error_code: null,
  signal: null, exit_code: 0, termination_reason: "natural_exit", exit_observed: true, streams_closed: true,
  cleanup_completed: true, remaining_owned_processes: 0 }));
const record = { schema: "augnes.linux-adapter-output-receipt.v1", target, host, results, outcome: "pass", cleanup_completed: true };
const read = (data, current = target) => {
  const receipt = finalizeReceipt(data);
  return inspectLinuxAdapterReceipt(receipt, current, receipt.integrity.content_fingerprint);
};
assert.equal(read(record).valid_deciding_evidence, true);
for (const change of [
  { schema: "augnes.local-canonical-receipt.v1" }, { host: { ...host, platform: "darwin" } }, { outcome: "fail" },
  { cleanup_completed: false }, { results: results.slice(1) }, { results: results.toReversed() },
  { results: [results[0], { ...results[1], exit_code: 1 }] },
  { results: [results[0], { ...results[1], remaining_owned_processes: 1 }] },
]) assert.throws(() => read({ ...record, ...change }));
assert.throws(() => read(record, { ...target, head: target.base }));
const sealed = finalizeReceipt(record);
assert.throws(() => inspectLinuxAdapterReceipt(sealed, target, "0".repeat(64)));
assert.throws(() => inspectLinuxAdapterReceipt({ ...sealed, outcome: "fail" }, target, sealed.integrity.content_fingerprint));
console.log("PASS Linux adapter output eligibility, host and source boundaries, exact-target receipt and cleanup controls");
