import {supportedReviewHost} from './palmer-review-basis.mjs';

const sha256 = /^sha256:[0-9a-f]{64}$/;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const bindingKeys = ['revision', 'fingerprint', 'challenge'];
const instructions = 'Review the two draft claims using the measured rows. For each claim, decide whether to retain or revise it and cite every applicable row by ID. Return a JSON file named palmer-review-result.json containing the unchanged binding and a claims array. Each entry must contain id, assessment (retain or revise), and evidence (an array of row IDs). Include both claims.';

function validBinding(value) {
  return value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length === bindingKeys.length
    && bindingKeys.every(key => Object.hasOwn(value,key)) && Number.isSafeInteger(value.revision) && value.revision > 0
    && typeof value.fingerprint === 'string' && sha256.test(value.fingerprint)
    && typeof value.challenge === 'string' && sha256.test(value.challenge);
}

export function sameHostReviewBinding(left, right) {
  return Boolean(validBinding(left) && validBinding(right) && bindingKeys.every(key => left[key] === right[key]));
}

// This digest identifies the selected task and host. Saving still requires the owner's private work session.
export async function prepareHostPacket(target, host, evidence) {
  const {origin, workspace_id, project_id, work_id, revision, fingerprint} = target;
  if (typeof origin !== 'string' || new URL(origin).origin !== origin || !supportedReviewHost(host)
    || ![workspace_id,project_id,work_id].every(id => typeof id === 'string' && uuid.test(id))
    || !Number.isSafeInteger(revision) || revision <= 0 || typeof fingerprint !== 'string' || !sha256.test(fingerprint))
    throw new Error('The selected Palmer review task or host is invalid.');
  const basis = ['augnes_palmer_host_request.v1',origin,workspace_id,project_id,work_id,revision,fingerprint,
    host,evidence.study,evidence.method_revision,evidence.source.revision,evidence.source.sha256];
  const hash = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(basis)));
  const challenge = 'sha256:' + Array.from(new Uint8Array(hash),byte => byte.toString(16).padStart(2,'0')).join('');
  return {binding:{revision,fingerprint,challenge},evidence,instructions};
}
