import { boundedText, exact, fail, type Revision, type WorkRef, workRef } from './contract';
import type { Continuation } from './continuation-contract';

export const HANDOFF_FORMAT = 'web_planning_revision.v0.12';
export const HANDOFF_COMPATIBILITY = 'web-planning/12';
export const HANDOFF_EXPORT = 'web_planning_export.v0.12';

interface Source {
  source: string;
  first_available_at: string | null;
  as_of: string;
}
export type HandoffEvidence = Source & (
  | { kind: 'accept'; candidate: WorkRef; changed_target: string; decision_authority: string; next_review: { at: string } | { event: string } }
  | { kind: 'decision'; acceptance: WorkRef; decision_authority: string; outcome: 'updated' | 'maintained' | 'unknown' }
  | { kind: 'delivery'; decision: WorkRef; delivered_to: string }
);

function instant(value: unknown): asserts value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value) ||
      !Number.isFinite(Date.parse(value)) || new Date(value).toISOString() !== value) fail('invalid_handoff_time');
}

function description(value: unknown) {
  if (boundedText(value, true) !== value) fail('invalid_handoff_text');
}

export function handoffEvidence(value: unknown): HandoffEvidence {
  const fields = 'kind,source,first_available_at,as_of';
  const kind = (value as HandoffEvidence | null)?.kind;
  switch (kind) {
    case 'accept': {
      exact(value, fields + ',candidate,changed_target,decision_authority,next_review');
      workRef(value.candidate);
      description(value.changed_target);
      description(value.decision_authority);
      const review = value.next_review;
      if (review && typeof review === 'object' && 'at' in review) {
        exact(review, 'at'); instant(review.at);
        if (review.at <= value.as_of) fail('invalid_handoff_review');
      } else {
        exact(review, 'event'); description(review.event);
      }
      break;
    }
    case 'decision':
      exact(value, fields + ',acceptance,decision_authority,outcome'); workRef(value.acceptance);
      description(value.decision_authority);
      if (!['updated', 'maintained', 'unknown'].includes(value.outcome)) fail('invalid_handoff_outcome');
      break;
    case 'delivery':
      exact(value, fields + ',decision,delivered_to'); workRef(value.decision);
      description(value.delivered_to);
      break;
    default: fail('invalid_handoff_evidence');
  }
  description(value.source); instant(value.as_of);
  if (value.first_available_at !== null) instant(value.first_available_at);
  return value as HandoffEvidence;
}

// Called both before a live write and when verifying portable history. A
// restored attribution records who was identified then; it issues no new grant.
export function validateHandoffLineage(update: Continuation, earlier: Revision[], recordedAt: string) {
  const event = update.handoff;
  if (!event) return;
  if (event.as_of > recordedAt || (event.first_available_at !== null && event.first_available_at > recordedAt)) fail('future_handoff_evidence');
  const ref = event.kind === 'accept' ? event.candidate : event.kind === 'decision' ? event.acceptance : event.decision;
  const prior = earlier[ref.revision - 1];
  if (!prior || prior.work_id !== ref.work_id || prior.fingerprint !== ref.fingerprint) fail('handoff_reference_mismatch', 409);
  if (event.kind === 'accept') {
    if (prior.recorded_at > event.as_of) fail('handoff_candidate_after_cutoff', 409);
    if (earlier.some(r => r.continuation?.grant_id === update.grant_id && r.continuation.handoff?.kind === 'accept' &&
      r.continuation.handoff.candidate.fingerprint === ref.fingerprint)) fail('handoff_already_accepted', 409);
    return;
  }
  const previous = prior.continuation;
  if (!previous || previous.grant_id !== update.grant_id || previous.principal_ref !== update.principal_ref ||
    previous.issuer_ref !== update.issuer_ref || previous.obligation !== update.obligation) fail('handoff_recipient_mismatch', 409);
  if (event.kind === 'decision') {
    if (previous.handoff?.kind !== 'accept' || event.as_of < prior.recorded_at) fail('handoff_acceptance_mismatch', 409);
  } else if (previous.handoff?.kind !== 'decision' || event.as_of < previous.handoff.as_of) {
    fail('handoff_decision_mismatch', 409);
  }
}
