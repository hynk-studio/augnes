import { parseStrictIsoTimestampV01 } from "../vnext/strict-iso-timestamp";

const occurrenceFields = ["occurred_at", "occurrence_earliest", "occurrence_latest"] as const;
const clockFields = [
  ...occurrenceFields, "observed_at", "recorded_at", "valid_from", "valid_until", "deadline_at", "change_at",
] as const;
type ClockField = (typeof clockFields)[number];
type Direction = "elapsed" | "remaining";
type Comparison = "lt" | "lte" | "gt" | "gte";

export interface TemporalConditionFact {
  ref: string;
  field: ClockField;
  direction: Direction;
  op: Comparison;
  threshold_s: number | null;
  threshold_ref?: string;
  seconds: number | null;
  status: "met" | "not_met" | "unknown";
}

export interface TemporalConditionProjection {
  decision_at: string;
  information_cutoff: string;
  conditions: TemporalConditionFact[];
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid temporal record.");
  return value as Record<string, unknown>;
}

function sourceRef(value: unknown): string {
  if (typeof value !== "string" || !/^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,127}$/.test(value)) {
    throw new Error("Invalid temporal source ref.");
  }
  return value;
}

function timestamp(value: unknown): number {
  const ms = parseStrictIsoTimestampV01(value);
  if (ms === null) throw new Error("Invalid temporal timestamp.");
  return ms;
}

function secondsValue(value: unknown): number | null {
  if (value === null) return null;
  if (typeof value !== "number" || !Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER / 1000) {
    throw new Error("Invalid temporal threshold in seconds.");
  }
  return value;
}

const comparisons = {
  lt: (value: number, threshold: number) => value < threshold,
  lte: (value: number, threshold: number) => value <= threshold,
  gt: (value: number, threshold: number) => value > threshold,
  gte: (value: number, threshold: number) => value >= threshold,
};

function reportsOccurrence(row: Record<string, unknown>) {
  // An unqualified occurrence field declares a report. Only the explicit
  // "observed" tag has the same meaning; forecast and unknown tags cannot.
  return row.modality === undefined || row.modality === "observed";
}

function admittedRecords(rows: unknown[], cutoff: number) {
  const admitted = new Map<string, Record<string, unknown>>();
  for (const raw of rows) {
    const row = record(raw);
    if (row.recorded_at == null || timestamp(row.recorded_at) > cutoff) continue;
    if (row.observed_at != null && timestamp(row.observed_at) > cutoff) continue;
    if (reportsOccurrence(row) && occurrenceFields.some(field => row[field] != null && timestamp(row[field]) > cutoff)) continue;
    const ref = sourceRef(row.ref);
    if (admitted.has(ref)) throw new Error("Ambiguous temporal source ref.");
    admitted.set(ref, row);
  }
  return admitted;
}

/** Evaluate only clock comparisons supported by the caller's selected snapshot.
 * Occurrence fields are reports of actual events. A schedule or forecast uses
 * change_at or a window/deadline; crossing it asserts no event or action.
 */
export function projectTemporalConditions(input: unknown): TemporalConditionProjection {
  const snapshot = record(input);
  const now = timestamp(snapshot.decision_at);
  const cutoff = timestamp(snapshot.information_cutoff);
  if (cutoff > now || !Array.isArray(snapshot.records) || snapshot.records.length > 128 ||
      !Array.isArray(snapshot.conditions) || snapshot.conditions.length > 8) {
    throw new Error("Invalid temporal condition snapshot.");
  }
  const sources = admittedRecords(snapshot.records, cutoff);
  const facts: TemporalConditionFact[] = [];
  for (const raw of snapshot.conditions) {
    const condition = record(raw);
    const ref = sourceRef(condition.ref);
    const field = condition.field as ClockField;
    const direction = condition.direction;
    const op = condition.op;
    if (!clockFields.includes(field) || (direction !== "elapsed" && direction !== "remaining") ||
        (op !== "lt" && op !== "lte" && op !== "gt" && op !== "gte")) throw new Error("Invalid temporal comparison.");
    const source = sources.get(ref);
    if (!source) continue;

    let threshold: number | null;
    let thresholdRef: string | undefined;
    if (condition.threshold_ref !== undefined || condition.threshold_field !== undefined) {
      const binding = sourceRef(condition.threshold_ref);
      if (condition.threshold_field !== "duration_s") throw new Error("Invalid temporal threshold source.");
      const support = sources.get(binding);
      // The bound source owns this value. A missing duration cannot fall back
      // to a copied number, or disclose the ref of an unobserved record.
      threshold = secondsValue(support?.duration_s ?? null);
      if (threshold !== null && threshold < 0) throw new Error("Invalid temporal duration.");
      if (support) thresholdRef = binding;
    } else threshold = secondsValue(condition.threshold_s);
    const anchor = source[field];
    const actual = field === "occurred_at" || field === "occurrence_earliest" || field === "occurrence_latest";
    const at = anchor == null || (actual && !reportsOccurrence(source)) ? null : timestamp(anchor);
    const seconds = at === null ? null : (direction === "elapsed" ? now - at : at - now) / 1000;
    const status = seconds === null || threshold === null ? "unknown" :
      comparisons[op](seconds, threshold) ? "met" : "not_met";
    facts.push({ ref, field, direction, op, threshold_s: threshold,
      ...(thresholdRef ? { threshold_ref: thresholdRef } : {}), seconds, status });
  }
  return { decision_at: new Date(now).toISOString(), information_cutoff: new Date(cutoff).toISOString(), conditions: facts };
}
