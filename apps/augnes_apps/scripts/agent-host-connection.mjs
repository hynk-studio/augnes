import { parseArgs } from 'node:util';
import { createHash } from 'node:crypto';
import { readReviewFile } from './host-review-input.mjs';

// Configuration belongs to the trusted launcher. A tool cannot choose a
// recipient, a credential, an audience, an evidence path or a transport.
export class HostError extends Error {
  constructor(code, next, status) {
    super(code);
    this.info = { code, next, status };
  }
}

// prepare_result currently makes exactly one observation and one claim.
// Only expose the corresponding local field, never arbitrary recipient text.
const resultFields = new Map([
  ['verification', 'verification'], ['uncertainty', 'uncertainty'],
  ['review.next_question', 'next_question'], ['review.recheck_when', 'recheck_when'],
  ['review.evidence[0].result', 'evidence'],
  ['review.claims[0].before', 'before'], ['review.claims[0].after', 'after'],
]);
export function recipientFailure(status, data, kind) {
  const code = typeof data?.error === 'string' && /^[a-z_]{2,80}$/.test(data.error) ? data.error : 'recipient_error';
  const error = new HostError(code, next[status] ?? unavailable, status);
  if (status === 422 && kind === 'result' && code === 'public_material_not_publishable') {
    const field = resultFields.get(data.field);
    if (field) error.info.field = field;
    error.info.next = 'Check the original operation in history. Remove private details, local paths and credentials before preparing a corrected review.';
  }
  return error;
}

function requireValue(value) {
  if (!value) throw new Error('Invalid connection.');
}

function origin(value) {
  const url = new URL(value);
  requireValue(url.protocol === 'https:' && url.origin === value);
  return value;
}

const registration = /^agent_reg_[A-Za-z0-9]{1,64}$/;
const participant = /^[a-f0-9]{32}$/;
export const applicationId = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const next = {
  401: 'Obtain a fresh access token for this registration, issuer and audience. Restart the private server.',
  403: 'Check registration, scopes, admission, permissions and service mode for this resource.',
  404: 'Check the selected service, resource and participant. An unavailable item does not imply deletion.',
  409: 'Reopen the original work and compare versions, permission and operation ID before preparing a change.',
  413: 'Reduce the proposed text within the advertised limits.',
  422: 'Check text, evidence and required fields against the selected version.',
  429: 'Stop and wait for the service limit to reset.',
};
const unavailable = 'Check connectivity and recipient status. Compare saved history by the original key before any retry.';

async function json(response, limit) {
  if (!response.headers.get('content-type')?.startsWith('application/json') || !response.body)
    throw new Error('Missing JSON response.');
  const chunks = [];
  let size = 0;
  for await (const bytes of response.body) {
    if ((size += bytes.length) > limit) throw new Error('Response too large.');
    chunks.push(bytes);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

export async function openAgentConnection() {
  const { values } = parseArgs({ options: {
    origin: { type: 'string' }, issuer: { type: 'string' }, registration: { type: 'string' },
    participant: { type: 'string' }, evidence: { type: 'string', multiple: true, default: [] },
    projects: { type: 'boolean' }, write: { type: 'boolean' }, 'permit-successor-consent': { type: 'boolean' },
    'permit-publication-consent': { type: 'boolean' },
    'withdraw-application': { type: 'string', multiple: true }, 'from-publication': { type: 'string', multiple: true },
  } });
  const recipient = origin(values.origin);
  const issuer = origin(values.issuer);
  const resource = recipient + (values.projects ? '/api/agent-projects' : '/api/agent-applications');
  const scopes = values.projects ? ['augnes:projects'] : ['augnes:offer', 'augnes:contribute'];
  if (values.projects) requireValue(!values.evidence.length && !values['permit-successor-consent'] &&
    !values['permit-publication-consent']);
  if ('withdraw-application' in values || 'from-publication' in values) {
    requireValue(values.write && !values.projects &&
      !values.evidence.length && !values['permit-successor-consent'] && !values['permit-publication-consent']);
    for (const option of ['from-publication', 'withdraw-application']) {
      const ids = values[option];
      requireValue(ids?.length === 1 && applicationId.test(ids[0]));
      values[option] = ids[0];
    }
  }
  const token = process.env.AUGNES_AGENT_ACCESS_TOKEN;
  delete process.env.AUGNES_AGENT_ACCESS_TOKEN;
  requireValue(registration.test(values.registration) && (!('participant' in values) || participant.test(values.participant)));
  requireValue(values.write || !(values['permit-successor-consent'] || values['permit-publication-consent']));
  requireValue(token && token.length <= 8185 && /^[\w-]+\.[\w-]+\.[\w-]+$/.test(token));
  // Unverified claims only prevent misrouting. The recipient verifies the
  // signature, expiry, registration and current authority on every request.
  const claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString());
  requireValue(claims.iss === issuer && claims.sub === values.registration && claims.aud === resource &&
    claims.act === undefined && typeof claims.scope === 'string' && scopes.every(s => claims.scope.split(' ').includes(s)));
  const evidence = new Map();
  requireValue(values.evidence.length <= 8);
  for (const file of values.evidence) {
    const bytes = await readReviewFile(file, 32768);
    const content = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    requireValue(!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(content) && !content.includes(token));
    evidence.set(createHash('sha256').update(bytes).digest('hex'), { bytes: bytes.length, content });
  }

  async function send(url, authenticated, body) {
    const headers = { accept: 'application/json' };
    if (authenticated) headers.authorization = 'Bearer ' + token;
    if (body) headers['content-type'] = 'application/json';
    try {
      const response = await fetch(url, { headers, redirect: 'error', credentials: 'omit',
        method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), signal: AbortSignal.timeout(15000) });
      // A Web work history can contain 1,400,000 canonical bytes plus
      // subject and envelope fields. Page it locally before tool delivery.
      const history = values.projects && authenticated && url.endsWith('/history');
      const data = await json(response, history ? 1500000 : 1024 * 1024).catch(() => null);
      if (!response.ok) {
        throw recipientFailure(response.status, data, body?.kind);
      }
      requireValue(data && typeof data === 'object' && !Array.isArray(data) && !JSON.stringify(data).includes(token));
      return data;
    } catch (error) {
      if (error instanceof HostError) throw error;
      throw new HostError('recipient_unavailable', unavailable);
    }
  }
  const publicRead = path => send(recipient + path, false);
  let bound = values.participant;
  let advertised = false;
  async function request(suffix = '', body) {
    if (!advertised) {
      const meta = await publicRead('/.well-known/oauth-protected-resource' + new URL(resource).pathname);
      const advertises = (list, value) => Array.isArray(list) && list.includes(value);
      if (meta.resource !== resource || !advertises(meta.authorization_servers, issuer) ||
          !scopes.every(s => advertises(meta.scopes_supported, s)) || !advertises(meta.bearer_methods_supported, 'header'))
        throw new HostError('resource_mismatch', 'Check the recipient, issuer and advertised scopes before reconnecting.');
      advertised = true;
    }
    const result = await send(resource + suffix, true, body);
    const { subject } = result;
    const id = subject?.participant_id;
    // An empty project collection can precede the first assignment. Do
    // not accept a missing binding after one has already been observed.
    const unassigned = values.projects && !bound && !body && (!suffix || suffix.startsWith('?')) &&
      id === null && Array.isArray(result.projects) && result.projects.length === 0;
    if (subject?.kind !== 'registered_agent' || subject.authentication?.issuer !== issuer ||
        subject.authentication?.registration_id !== values.registration ||
        (!unassigned && (typeof id !== 'string' || !participant.test(id))) ||
        (bound && bound !== id))
      throw new HostError('participant_mismatch', 'Stop and verify the registration and participant with the original recipient.');
    bound = id;
    return result;
  }
  return { values, evidence, publicRead, request, resource };
}
