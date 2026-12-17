import { isDeepStrictEqual } from 'node:util';
import { HostError } from './agent-host-connection.mjs';

const digest = /^sha256:[0-9a-f]{64}$/;
const id = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;

// The caller already checked the recipient, signed-in participant, publication
// and key. An idempotent replay can also include later events. Describe only
// the result of this preview, even if someone has reviewed it since then.
export function researchReceipt(state, input) {
  const { publication_id, application_id, publication_fingerprint, subject, result_attribution, version, events } = state;
  const { expected_version, ...preview } = input;
  const event = events?.[expected_version];
  if (state.schema !== 'augnes.agent-research.v1' || !id.test(application_id) || !digest.test(publication_fingerprint) ||
      !Array.isArray(events) || version !== events.length || event?.version !== expected_version + 1 ||
      result_attribution?.participant_id !== subject.participant_id ||
      !Object.entries(preview).every(([key, value]) => isDeepStrictEqual(event[key], value)) ||
      !digest.test(event.result_digest) || (event.predecessor !== null && !digest.test(event.predecessor)) ||
      event.basis?.revision !== preview.review.source.revision || event.basis.sha256 !== preview.review.source.sha256 ||
      !Number.isFinite(Date.parse(event.at)))
    throw new HostError('receipt_mismatch', 'Check the original operation and input in read_research before any retry.');
  const { operation_id, result_digest, category, predecessor, at, successor_consent, publication_consent } = event;
  const saved = { operation_id, result_digest, category, predecessor, at, version: event.version,
    source: event.review.source, successor_consent, publication_consent };
  return { view: 'receipt', publication_id, application_id, publication_fingerprint, subject, result_attribution, version, saved };
}
