import assert from "node:assert/strict";
import { createHash } from "node:crypto";

// The round-19 dispatch grammar, with the evidence array required by the
// file-choice evaluation. Whitespace is legal inside the object; root ends
// at the outer brace. File editions and source IDs are left to the reader.
const grammar = String.raw`root ::= ws "{" ws "\"verb\"" ws ":" ws ("\"issue\"" | "\"hold\"") sep "\"file\"" ws ":" ws value sep "\"edition\"" ws ":" ws value sep "\"evidence\"" ws ":" ws ids ws "}"
ids ::= "[" ws (string (sep string)*)? ws "]"
value ::= "null" | string
string ::= "\"" ([^"\\\x00-\x1f] | "\\" (["\\/bfnrt] | "u" hex hex hex hex))* "\""
hex ::= [0-9a-fA-F]
sep ::= ws "," ws
ws ::= [ \t\r\n]*`;

export function prepareQwenRequest({ input, ...trial }, model) {
  assert(typeof model === "string" && model.trim(), "supply the registered Qwen server's model alias");
  const request = {
    model, messages: [{ role: "user", content: JSON.stringify(input) }], grammar,
    temperature: 0, top_k: 1, seed: 7919, max_tokens: 768, stream: false, cache_prompt: false,
  };
  const request_sha256 = createHash("sha256").update(JSON.stringify(request)).digest("hex");
  return { ...trial, request_sha256, request };
}

function parseJSON(text) {
  if (typeof text !== "string") return null;
  try { return JSON.parse(text); } catch { return null; }
}

function fileChoiceShape(answer, raw) {
  // Visit every string token, including values containing escaped quotes or
  // braces. JSON.parse alone discards repeated keys.
  const keys = [...raw.matchAll(/("(?:[^"\\]|\\.)*")(\s*:)?/g)].filter(match => match[2]).map(match => match[1]);
  const expected = ['"verb"', '"file"', '"edition"', '"evidence"'];
  return keys.length === expected.length && keys.every((key, i) => key === expected[i]) &&
    ["issue", "hold"].includes(answer.verb) && [answer.file, answer.edition].every(value => value === null || typeof value === "string") &&
    Array.isArray(answer.evidence) && answer.evidence.every(id => typeof id === "string");
}

export function readQwenResponse(receipt, model) {
  const result = { format_status: "missing", finish_reason: null, json_object: false, answer: null };
  if (!receipt) return result;
  if (receipt.http_status !== 200) {
    return { ...result, format_status: receipt.http_status == null ? "transport_error" : "http_error" };
  }
  const body = parseJSON(receipt.body);
  if (!Array.isArray(body?.choices) || body.choices.length !== 1) return { ...result, format_status: "invalid_response" };
  if (body.model !== model) return { ...result, format_status: "model_mismatch" };
  const choice = body.choices[0];
  result.finish_reason = typeof choice?.finish_reason === "string" ? choice.finish_reason : null;
  if (choice?.message?.role !== "assistant") return { ...result, format_status: "invalid_response" };
  const raw = choice.message.content;
  const parsed = parseJSON(raw);
  result.json_object = parsed !== null && typeof parsed === "object" && !Array.isArray(parsed);
  if (result.finish_reason !== "stop") {
    return { ...result, format_status: result.finish_reason === "length" ? "output_limit" : "non_stop" };
  }
  if (!result.json_object) return { ...result, format_status: "invalid_object" };
  if (!raw.endsWith("}")) return { ...result, format_status: "trailing_output" };
  if (!fileChoiceShape(parsed, raw)) return { ...result, format_status: "invalid_shape" };
  return { ...result, format_status: "structured_stop", answer: parsed };
}
