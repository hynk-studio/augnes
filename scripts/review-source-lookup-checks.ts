import assert from "node:assert/strict";
import type Database from "better-sqlite3";
import { readProjectWorkInitializationV01 } from "../lib/vnext/runtime/project-work-initialization";
import { projectReviewList } from "../lib/vnext/request-bound-review";
import type { ReviewLookupStep } from "../types/vnext/review-lookup";
import { checkRetainedReviewLookup } from "./retained-review-lookup-checks";

type Scope = { workspace_id: string; project_id: string };
type ReviewFixture = {
    db: Database.Database; scope: Scope; foreignScope: Scope;
    change(changes: object): Promise<unknown>;
    request(question: string): Promise<any>;
    read(ref: string): Promise<any>;
    reviewer(tool: string, args: object, foreign?: boolean): Promise<any>;
    origin(args: object): Promise<any>;
    save(prepared: any): Promise<unknown>;
    coldReviewer(tool: string, args: object): Promise<any>;
    applicationState(): string;
};

/** The ordinary review adapter, durable SQLite response, and authorized Browser work revision. */
export async function checkReviewSourceLookup(f: ReviewFixture) {
    const notes = [
        ["note-ref:register", "모래지도 접수대. 회송 묶음 RT46을 확인한다."],
        ["note-ref:dispatch", "회송 묶음 RT46. 최신 지시서는 WH23을 확인한다."],
        ["note-ref:instruction", "WH23 정정 지시서. 서문분관으로 보낸다."],
        ["https://example.org/records/RT46", "동문분관의 이전 요청."],
        ["https://intranet.example.org/records/RT46", "번호가 공개되지 않은 요청."],
    ].map(([source, text]) => ({ source, text, observed_at: null, provenance: "imported_unverified", label: "Next check" }));
    await f.change({ sources: { add: notes } });
    const request = await f.request("모래지도 꾸러미를 어느 분관에 보내는가?");
    const other = await f.request("같은 자료를 독립적으로 검토한다.");
    const unknown = `sha256:${"0".repeat(64)}`;
    const origin = await f.read(request.request_ref);
    const pending = await f.read(other.request_ref);
    const withoutFollow = await f.read((await f.request("후속 조회 없이 답변한다.")).request_ref);
    const withOmission = await f.read((await f.request("경로 첨부를 직접 선택한다.")).request_ref);
    assert.equal(origin.status, "available");
    assert(!Object.hasOwn(origin, "lookup_witness"));
    const bindings = notes.map(({text}) => origin.sources.find((s: any) => s.excerpt_text === text).source_binding as string);
    const first = { from_source_binding: bindings[0], reference: "RT46", to_source_binding: bindings[1] };
    const next = { from_source_binding: bindings[1], reference: "WH23", to_source_binding: bindings[2] };
    const follow = (read: any, step: ReviewLookupStep, previous?: object) => f.reviewer("augnes_read_review_request", {
        request_ref: read.request_ref, read_binding: read.read_binding, follow_source: step, ...(previous ? { previous_witness: previous } : {}),
    });
    const replyArgs = (read: any, fields: object = {}) => ({
        request_ref: read.request_ref, read_binding: read.read_binding, answer: "서문분관으로 보낸다.", limitations: "선택된 정정 지시서에 한함.",
        source_refs: [bindings[2]], ...fields,
    });
    const reply = (read: any, fields: object = {}) => f.reviewer("augnes_reply_to_review", replyArgs(read, fields));
    const snapshot = f.applicationState();
    const opened = await follow(origin, first);
    assert.deepEqual(opened.source, origin.sources.find((s: any) => s.source_binding === bindings[1]));
    assert.deepEqual(opened.lookup_witness.steps, [first]);
    const selected = await follow(origin, next, opened.lookup_witness);
    assert.deepEqual(selected.source, origin.sources.find((s: any) => s.source_binding === bindings[2]));
    assert.deepEqual(selected.lookup_witness.steps, [first, next]);
    assert(!Object.hasOwn(selected, "sources"));
    const fromLocator = await follow(origin, { ...first, to_source_binding: bindings[3] });
    assert.equal(fromLocator.status, "available");
    assert.equal(fromLocator.source.source_binding, bindings[3]);
    assert.equal(fromLocator.source.source_locator, notes[3].source);
    assert.equal(origin.sources.find((s: any) => s.source_binding === bindings[4]).source_locator, null);
    assert.equal((await follow(origin, { ...first, to_source_binding: bindings[4] })).reason, "review_source_reference_unavailable");
    const partial = await follow(origin, { ...first, reference: "RT4" });
    assert.equal(partial.reason, "review_source_reference_unavailable");
    assert(!("source" in partial) && !("lookup_witness" in partial));
    assert.equal((await follow({ ...origin, read_binding: unknown }, first)).reason, "review_read_binding_refused");
    assert.equal((await follow(origin, { ...first, to_source_binding: unknown })).reason, "review_source_reference_unavailable");
    assert.equal((await follow(origin, next, selected.lookup_witness)).reason, "review_lookup_path_invalid");
    assert.equal((await follow(origin, { from_source_binding: bindings[1], reference: "RT46", to_source_binding: bindings[0] }, opened.lookup_witness)).reason, "review_lookup_path_invalid");
    const witnesses = { lookup_witnesses: [selected.lookup_witness] };
    assert.equal((await reply(origin, { ...witnesses, source_refs: [bindings[0]] })).reason, "review_lookup_target_not_cited");
    assert.equal((await reply(origin, { lookup_witnesses: [{ ...selected.lookup_witness, steps: [next] }] })).reason, "review_lookup_witness_refused");
    assert.equal((await reply(pending, witnesses)).reason, "review_lookup_witness_refused");
    const foreign = await f.reviewer("augnes_read_review_request", { request_ref: origin.request_ref,
        read_binding: origin.read_binding, follow_source: first }, true);
    assert.equal(foreign.reason, "review_access_refused");
    const secondRequest = await follow(pending, next);
    assert.equal(secondRequest.status, "available");
    assert.equal(f.applicationState(), snapshot, "successful and refused lookups and forged replies must not change stored state");

    const saved = await reply(origin);
    assert.equal(saved.status, "saved");
    assert.equal((await reply(origin, { lookup_witnesses: [selected.lookup_witness, selected.lookup_witness] })).status, "exact_replay");
    assert.equal((await reply(origin, { lookup_witnesses: [] })).reason, "review_reply_conflict");
    assert.equal((await f.coldReviewer("augnes_reply_to_review", replyArgs(origin))).status, "exact_replay");
    const cold = await f.coldReviewer("augnes_get_review_status", { request_ref: origin.request_ref });
    const back = await f.origin({ action: "readback", request_ref: origin.request_ref });
    assert.deepEqual(cold.response, back.response);
    assert.equal(back.response_ref, saved.response_ref);
    assert.deepEqual(back.response.source_refs, [bindings[2]]);
    assert.deepEqual(back.response.lookup_paths, [{ steps: [first, next] }]);
    assert(!JSON.stringify(back.response).includes("witness_ref"));
    // Size-only projection fixture: each individual response fits the existing
    // storage bound, but five complete rows can exceed the transport envelope.
    const refs = Array.from({ length: 8 }, (_, n) => `sha256:${String(n).padStart(64, "0")}`);
    const paths = refs.map((_, start) => ({ steps: refs.slice(1).map((_target, hop) => ({
        from_source_binding: refs[(start + hop) % refs.length], to_source_binding: refs[(start + hop + 1) % refs.length], reference: "RT46",
    })) }));
    const largeResponse = { ...back.response, answer: "📄".repeat(1000), limitations: "📄".repeat(240), source_refs: refs, lookup_paths: paths };
    const savedText = JSON.stringify(largeResponse);
    assert([...savedText].length <= 16000 && Buffer.byteLength(savedText) > 16000);
    const rows = refs.slice(0, 5).map(request_ref => ({ ...back, request_ref, question: "📄".repeat(2000),
        response: largeResponse, use: { ...back.use, reasoning: "📄".repeat(1800) } }));
    assert(Buffer.byteLength(JSON.stringify(rows)) > 128000);
    const page = projectReviewList(rows, false);
    assert(page.requests.length > 0 && page.requests.length < rows.length);
    assert(Buffer.byteLength(JSON.stringify(page)) <= 128000);
    assert.equal(page.next_cursor, page.requests.at(-1)!.request_ref);
    const rest = projectReviewList(rows.slice(page.requests.length), false);
    assert.equal(rest.next_cursor, null);
    assert.deepEqual([...page.requests, ...rest.requests], rows);
    assert.equal((await follow(origin, next)).status, "available");
    assert.equal((await reply(origin)).status, "exact_replay", "a later read cannot rewrite a committed reply");
    assert.equal((await reply(withoutFollow)).status, "saved");
    assert(!("lookup_paths" in (await f.origin({ action: "readback", request_ref: withoutFollow.request_ref })).response));
    assert.equal((await follow(withOmission, next)).status, "available");
    assert.equal((await reply(withOmission, { lookup_witnesses: [] })).status, "saved");
    assert(!("lookup_paths" in (await f.origin({ action: "readback", request_ref: withOmission.request_ref })).response));
    const prepared = await f.origin({ action: "prepare_use", request_ref: origin.request_ref, choice: "retain", reasoning: "정정된 수취처를 확인함." });
    await f.save(prepared);

    const stale = await follow(pending, next);
    assert.equal(stale.reason, "review_material_changed");
    assert(!("lookup_witness" in stale) && !("source" in stale));
    const priorPath = { lookup_witnesses: [secondRequest.lookup_witness] };
    assert.equal((await reply(pending, priorPath)).reason, "review_material_changed");
    assert.equal((await reply(pending, { ...priorPath, receipt_mode: "historical_v1" })).status, "saved");
    const late = await f.origin({ action: "readback", request_ref: pending.request_ref });
    assert.equal(late.currentness, "historical");
    assert.deepEqual(late.response.lookup_paths, [{ steps: [next] }]);
    const retained = readProjectWorkInitializationV01(f.db, f.scope).selected_source_context!
        .find(entry => entry.compatibility_source_ref?.external_id === `note_ref:augnes-review:${saved.response_ref.slice(7)}`);
    assert(retained?.source_ref);
    await checkRetainedReviewLookup(f.db, f.scope, f.foreignScope, retained.source_ref);
}
