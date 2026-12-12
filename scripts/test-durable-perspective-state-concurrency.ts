import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { createPromotionDecisionRecordV01 } from "../lib/perspective/promotion/promotion-decision-store";
import { createFormationReceiptV01 } from "../lib/perspective/formation-receipt/formation-receipt-store";
import {
  applyDurablePerspectiveStateV01 as apply,
  readDurablePerspectiveStateV01 as read,
  type DurablePerspectiveDbLike,
  type DurablePerspectiveStateApplyInput,
} from "../lib/perspective/state/state-store";

const fixture = (name: string) =>
  JSON.parse(readFileSync(new URL("../fixtures/" + name + ".sample.v0.1.json", import.meta.url), "utf8"));
const inputs: DurablePerspectiveStateApplyInput[] = fixture("durable-perspective-state-apply").valid_apply_inputs;
const [first, second, third] = inputs;
const root = mkdtempSync(join(tmpdir(), "augnes-perspective-"));

function exercise(overlap: boolean) {
  const path = join(root, overlap ? "overlap.db" : "serial.db");
  const a = new Database(path);
  const b = new Database(path);
  try {
    createPromotionDecisionRecordV01(fixture("perspective-promotion-decision-store").valid_create_inputs[0], a);
    const receipt = fixture("formation-receipt-durable-write").valid_create_inputs[0];
    for (const input of inputs) {
      createFormationReceiptV01({ ...receipt, receipt_id: input.formation_receipt_id }, a);
    }
    const initial = apply(first, a);
    assert.equal(initial.status, "applied");
    // Fail after replacing state and child rows. The failed write must leave
    // the previous state intact and the new receipt available for a retry.
    const before = read(first.perspective_id, a);
    b.exec("CREATE TEMP TRIGGER refuse_event BEFORE INSERT ON perspective_state_apply_events BEGIN SELECT RAISE(ABORT, 'stop'); END");
    assert.equal(apply(second, b).status, "blocked_invalid_input");
    assert.equal(b.inTransaction, false);
    assert.deepEqual(read(first.perspective_id, a), before);
    b.exec("DROP TRIGGER refuse_event");
    let middle: ReturnType<typeof apply> | undefined;
    // The other connection commits immediately before this writer acquires its lock.
    const writer: DurablePerspectiveDbLike = {
      exec: (sql) => b.exec(sql),
      prepare(sql) {
        if (sql === "BEGIN IMMEDIATE" && !middle) middle = apply(second, a);
        return b.prepare(sql);
      },
    };
    if (!overlap) middle = apply(second, a);
    const latest = apply(third, writer);
    assert.equal(middle?.status, "applied");
    assert.equal(latest.status, "applied");
    const versions = [initial, middle, latest].map(r => r.apply_event?.next_state_version);
    assert.deepEqual(versions, ["001", "002", "003"].map(n => "durable_perspective_state.v0.1:" + n));
    assert.equal(apply(second, b).status, "blocked_already_applied_receipt");
    assert.equal(b.inTransaction, false);
    assert.equal(a.pragma("integrity_check", { simple: true }), "ok");
  } finally {
    b.close();
    a.close();
  }
  const fresh = new Database(path, { readonly: true });
  try {
    const result = read(first.perspective_id, fresh);
    assert.equal(result.state?.current_thesis, third.current_thesis);
    assert.deepEqual(result.state?.prior_theses, [first.current_thesis, second.current_thesis].sort());
    assert.deepEqual(result.state?.formation_receipt_refs, inputs.map(x => x.formation_receipt_id).sort());
    assert.deepEqual(result.apply_events.map(x => x.next_state_version).sort(),
      ["001", "002", "003"].map(n => "durable_perspective_state.v0.1:" + n));
    return result;
  } finally {
    fresh.close();
  }
}

try {
  const serial = exercise(false);
  assert.deepEqual(exercise(true), serial);
  console.log("PASS: serial and concurrent applications preserve all three versions, receipts and history after reopen");
} finally {
  rmSync(root, { recursive: true, force: true });
}
