import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { sourceReferenceOccurrences } from "../plugins/augnes-operator/mcp/source-lookup.mjs";
import { genericCliBuilderInputFixture } from "../fixtures/vnext/protocol/task-context-packet-v0-1";
import { recallRetainedWorkSources } from "../lib/intake/retained-work-source-recall";
import { buildSelectedWorkSourceEntry, NATIVE_SELECTED_WORK_SOURCE_LIMITS } from "../lib/intake/selected-work-source-comparison";
import { buildTaskContextPacketV01 } from "../lib/vnext/task-context-packet";

type Note = { id: string; text: string; source?: string; observed_at?: string };
type View = { case_id: string; brief: string; target: string; notes: Note[] };
type Answer = { input_sha256: string; action?: string; target?: string; evidence?: string[]; current_support?: unknown };
type Expected = {
  pair_id: string; snapshot: "before" | "after"; action: "hold" | "proceed"; target: string;
  evidence_sets: string[][]; source_paths: string[][];
  citation_paths?: Record<string, string[] | null>;
  current_support_sets?: string[][];
};

// The study only follows these work-number forms. Token boundaries match the Operator reader.
const workNumber = /^(?:[A-Z]{1,7}[-_]?[0-9]{1,6}(?:[-_][A-Z0-9]{1,5})?|#[0-9]{1,8})$/u;

// Only the retained reader and its bounded note matching are under evaluation.
// The independent snapshots constructed here never enter a work history or database.
function createLookup(view: View) {
  const scope = { workspace_id: "workspace:numbered-evaluation", project_id: "project:numbered-evaluation" };
  const byEntry = new Map<string, Note>();
  const entries = view.notes.map((note, index) => {
    const entry = buildSelectedWorkSourceEntry(scope, {
      source: note.source ?? `urn:evaluation:record:${index}`,
      observed_at: note.observed_at ?? new Date(Date.UTC(2000, 0, 1) + index * 1000).toISOString(),
      label: "Unclassified / needs review", provenance: "derived_interpretation", text: note.text,
    });
    byEntry.set(entry.entry_id, note);
    return entry;
  });
  assert.equal(new Set(view.notes.map(note => note.id)).size, entries.length, "duplicate note ID");
  assert.equal(byEntry.size, entries.length, "duplicate source snapshot");
  const packet = (selected_context: typeof entries) => buildTaskContextPacketV01({
    ...genericCliBuilderInputFixture, ...scope, selected_context,
  });
  const packets: ReturnType<typeof buildTaskContextPacketV01>[] = [];
  const size = NATIVE_SELECTED_WORK_SOURCE_LIMITS.entries;
  for (let i = 0; i < entries.length; i += size) packets.push(packet(entries.slice(i, i + size)));
  const tip = packet([]);
  packets.push(tip);
  return (query: string) => {
    const recall = recallRetainedWorkSources({ packets, tip_packet: tip }, query, { include_source_locator: () => false });
    return { notes: recall.results.map(hit => byEntry.get(hit.entry.entry_id)!), omitted: recall.omitted_matching_entries };
  };
}

export function retrieveNumberedHandoff(view: View, maxLookups = 4) {
  assert(typeof view.target === "string" && view.target.trim() && view.brief.includes(view.target), "expected the named target in the request");
  assert(Number.isSafeInteger(maxLookups) && maxLookups > 0, "expected a positive lookup budget");
  const lookup = createLookup(view);
  const queue: { query: string; via: string[] }[] = [{ query: view.target, via: [] }];
  const scheduled = new Set([view.target]);
  const found = new Map<string, { id: string; text: string; path: string[] }>();
  const calls = [];
  for (let i = 0; i < queue.length && i < maxLookups; i++) {
    const { query, via } = queue[i];
    const { notes, omitted } = lookup(query);
    const candidates: { ref: string; distance: number; via: string[] }[] = [];
    const accepted = [];
    for (const note of notes) {
      const numbers = sourceReferenceOccurrences(note.text).filter(match => workNumber.test(match[0]));
      // The native literal reader can return RT460 for RT46. Only an exact
      // visible number can continue a numbered route in this comparison arm.
      if (via.length && !numbers.some(match => match[0] === query)) continue;
      accepted.push(note.id);
      if (found.has(note.id)) continue;
      const route = [...via, note.id];
      found.set(note.id, { id: note.id, text: note.text, path: route });
      const positions = [];
      for (let at = note.text.indexOf(query); at >= 0; at = note.text.indexOf(query, at + query.length)) positions.push(at);
      for (const match of numbers) {
        const distance = Math.min(...positions.map(at => Math.abs(match.index! - at)));
        candidates.push({ ref: match[0], distance, via: route });
      }
    }
    calls.push({ query, from: via.at(-1) ?? null, returned: notes.map(note => note.id), delivered: accepted, omitted });
    candidates.sort((a, b) => a.distance - b.distance || (a.ref < b.ref ? -1 : a.ref > b.ref ? 1 : 0));
    for (const candidate of candidates) {
      if (scheduled.has(candidate.ref)) continue;
      scheduled.add(candidate.ref);
      queue.push({ query: candidate.ref, via: candidate.via });
    }
  }
  const records = [...found.values()];
  const input = { brief: view.brief, records: records.map(({ id, text }) => ({ id, text })) };
  return {
    case_id: view.case_id,
    input, input_sha256: createHash("sha256").update(JSON.stringify(input)).digest("hex"),
    trace: { calls, paths: records.map(note => note.path) },
  };
}

type Retrieval = ReturnType<typeof retrieveNumberedHandoff>;

type CitationPathOutcome =
  | "exact_path" | "false_attachment" | "correct_abstention" | "missed_link"
  | "not_delivered" | "unannotated";

function samePath(a: string[], b: string[]) {
  return a.length === b.length && a.every((id, i) => id === b[i]);
}

function scoreCitationPaths(cited: string[], seen: Map<string, string[]>, gold: NonNullable<Expected["citation_paths"]>) {
  assert(gold && typeof gold === "object" && !Array.isArray(gold) && Object.keys(gold).length > 0, "invalid citation path key");
  for (const [id, path] of Object.entries(gold)) {
    assert(id.length > 0 && (path === null || (Array.isArray(path) && path.length >= 2 &&
      path.every(step => typeof step === "string" && step.length > 0) && path.at(-1) === id)), "invalid expected citation path");
  }
  return [...new Set(cited)].map(sourceId => {
    const route = seen.get(sourceId);
    // A target-name hit delivers the citation without following a reference number.
    const numberedPath = route && route.length > 1 ? route : null;
    const expectedPath = Object.hasOwn(gold, sourceId) ? gold[sourceId] : undefined;
    let outcome: CitationPathOutcome;
    if (!route) outcome = "not_delivered";
    else if (expectedPath === undefined) outcome = "unannotated";
    else if (expectedPath === null) outcome = numberedPath ? "false_attachment" : "correct_abstention";
    else if (!numberedPath) outcome = "missed_link";
    else outcome = samePath(numberedPath, expectedPath) ? "exact_path" : "false_attachment";
    return { sourceId, numberedPath, expectedPath, outcome };
  });
}

function isSourceIdList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(id => typeof id === "string" && id.trim().length > 0);
}

function scoreCurrentSupport(declared: unknown, cited: string[], seen: Map<string, string[]>, gold: string[][]) {
  assert(Array.isArray(gold) && gold.length > 0 &&
    gold.every(ids => isSourceIdList(ids) && new Set(ids).size === ids.length), "invalid current support key");
  if (declared === undefined) return "missing_declaration";
  if (!isSourceIdList(declared)) return "invalid_declaration";
  if (declared.some(id => !seen.has(id))) return "not_delivered";
  if (declared.some(id => !cited.includes(id))) return "not_cited";
  const support = new Set(declared);
  const exact = gold.some(ids => ids.length === support.size && ids.every(id => support.has(id)));
  return exact ? "exact_set" : "wrong_set";
}

function scoreView(run: Retrieval, expected: Expected, answer: Answer | undefined) {
  if (answer) assert.equal(answer.input_sha256, run.input_sha256, `answer input differs for ${run.case_id}`);
  const cited = Array.isArray(answer?.evidence) ? answer.evidence : [];
  const seen = new Map(run.trace.paths.map(route => [route.at(-1)!, route]));
  const paths = cited.flatMap(id => seen.has(id) ? [seen.get(id)!] : []);
  const seenCitations = cited.length > 0 && cited.every(id => seen.has(id));
  const sufficient = (ids: string[]) => expected.evidence_sets.some(group => group.every(id => ids.includes(id)));
  const actionCorrect = answer?.action === expected.action;
  const targetCorrect = typeof answer?.target === "string" && answer.target.trim().normalize("NFC") === expected.target.trim().normalize("NFC");
  const directEvidenceSufficient = seenCitations && sufficient(cited);
  const groundedDirect = actionCorrect && targetCorrect && directEvidenceSufficient;
  const supportGrade = expected.current_support_sets === undefined ? undefined :
    scoreCurrentSupport(answer?.current_support, cited, seen, expected.current_support_sets);
  return {
    case_id: run.case_id, actionCorrect, targetCorrect,
    targetLookupSufficient: sufficient(run.trace.calls[0].delivered),
    retrievalSufficient: sufficient([...seen.keys()]),
    directCitations: cited, directEvidenceSufficient,
    groundedDirect,
    observedPathsToCitations: paths,
    recordedPathMatched: expected.source_paths.some(expectedPath =>
      run.trace.paths.some(actual => samePath(actual, expectedPath))),
    groundedWithPaths: actionCorrect && targetCorrect && seenCitations && sufficient(paths.flat()),
    ...(expected.citation_paths !== undefined && { citationPathGrades: scoreCitationPaths(cited, seen, expected.citation_paths) }),
    ...(supportGrade !== undefined && {
      currentSupport: answer?.current_support,
      currentSupportGrade: supportGrade,
      groundedDirectWithCurrentSupport: groundedDirect && supportGrade === "exact_set",
    }),
  };
}

export function scoreNumberedHandoffs(runs: Retrieval[], key: Record<string, Expected>, answers: Record<string, Answer>) {
  assert.deepEqual(runs.map(run => run.case_id).sort(), Object.keys(key).sort(), "view IDs must match the frozen key");
  assert(Object.keys(answers).every(id => Object.hasOwn(key, id)), "answer for unknown view");
  const pairs = new Map<string, Map<Expected["snapshot"], { expected: Expected; brief: string; correct: boolean }>>();
  const views = runs.map(run => {
    const expected = key[run.case_id];
    assert(["before", "after"].includes(expected.snapshot) && ["hold", "proceed"].includes(expected.action) &&
      expected.pair_id && expected.target, "invalid paired view");
    assert(Array.isArray(expected.evidence_sets) && expected.evidence_sets.length > 0 &&
      expected.evidence_sets.every(ids => Array.isArray(ids) && ids.length > 0), "empty evidence key");
    assert(Array.isArray(expected.source_paths) && (expected.source_paths.length > 0 || expected.citation_paths !== undefined) &&
      expected.source_paths.every(ids => Array.isArray(ids) && ids.length > 0), "empty source path key");
    const row = scoreView(run, expected, answers[run.case_id]);
    const pair = pairs.get(expected.pair_id) ?? new Map();
    assert(!pair.has(expected.snapshot), "duplicate snapshot in pair");
    pair.set(expected.snapshot, { expected, brief: run.input.brief, correct: row.actionCorrect });
    pairs.set(expected.pair_id, pair);
    return row;
  });
  const actionPairs = { flip: { correct: 0, total: 0 }, stable: { correct: 0, total: 0 } };
  for (const [id, pair] of pairs) {
    const before = pair.get("before"), after = pair.get("after");
    assert(before && after, `incomplete pair: ${id}`);
    assert(before.brief === after.brief && before.expected.target === after.expected.target, `different task or target in pair: ${id}`);
    const counts = before.expected.action === after.expected.action ? actionPairs.stable : actionPairs.flip;
    counts.total++;
    if (before.correct && after.correct) counts.correct++;
  }
  const annotated = views.flatMap(view => view.citationPathGrades ? [view.citationPathGrades] : []);
  const counts: Record<CitationPathOutcome, number> = {
    exact_path: 0, false_attachment: 0, correct_abstention: 0, missed_link: 0, not_delivered: 0, unannotated: 0,
  };
  for (const grades of annotated) for (const grade of grades) counts[grade.outcome]++;
  return { views, actionPairs, ...(annotated.length > 0 && { citationPathCounts: { viewsWithKey: annotated.length, ...counts } }) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const [command, viewsFile, keyFile, answersFile, ...extra] = process.argv.slice(2);
  assert(viewsFile && !extra.length && ((command === "retrieve" && !keyFile) || (command === "score" && keyFile && answersFile)),
    "Usage: evaluate-numbered-handoffs.ts retrieve VIEWS.json | score VIEWS.json KEY.json ANSWERS.json");
  const read = (file: string) => JSON.parse(readFileSync(file, "utf8"));
  const runs = (read(viewsFile) as View[]).map(view => retrieveNumberedHandoff(view));
  const result = command === "score" ? scoreNumberedHandoffs(runs, read(keyFile), read(answersFile)) : runs;
  console.log(JSON.stringify(result, null, 2));
}
