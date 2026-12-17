import { spawnSync } from 'node:child_process';
import { X509Certificate } from 'node:crypto';
import { checkServerIdentity } from 'node:tls';
import https from 'node:https';
import path from 'node:path';
import * as oauth from 'oauth4webapi';
import { HostError, recipientFailure } from './agent-host-connection.mjs';

const guidance = {
  participation_pending: 'Ask the operator to confirm the initial designation and participation approval.',
  participation_revoked:
    'Participation was withdrawn. Keep the original work and check the decision with the operator.',
  participation_frozen: 'Control is disputed or lost. Preserve the project and resolve the hold before reconnecting.',
  key_not_active: 'Use the active credential. A standby requires a separately approved recovery.',
  key_suspended: 'Stop. Have the operator check the active and standby restrictions.',
  project_access_denied: 'Check the independent private project permission.',
  agent_projects_paused: 'The project is read-only. Check write permission before preparing another save.',
  material_pending: 'Wait for separate authorization to use this source.',
  material_mismatch: 'Compare the source and excerpt with the approved material.',
  material_revoked: 'Source permission was withdrawn. Stop using this material and check the original grant.',
  material_expired: 'The source grant expired. Check its permitted scope and duration with the operator.',
  agent_key_restore_required: 'Keep access off. Compare the protected checkpoint and the complete restored journal.',
  invalid_client: 'Check the signing profile, enrollment, clock and assertion lifetime with the operator.',
  agent_token_invalid:
    'The session expired or its binding changed. Check the original receipt and reconnect with the current profile.',
  agent_not_admitted: 'Check designation and the current control version with the operator before continuing.',
  agent_control_unavailable: 'Keep the connection closed. Compare the original journal and protected generation.',
  agent_call_limit: 'Stop until the UTC day changes. Keep the original save receipt.',
};

function rejected(status, code) {
  if (Object.hasOwn(guidance, code)) return new HostError(code, guidance[code], status);
  return recipientFailure(status, { error: code });
}

function helper({ executable, directory }, action, input = '') {
  if (!path.isAbsolute(executable) || !path.isAbsolute(directory))
    throw new Error('Absolute private profile required.');
  const result = spawnSync(executable, [action, directory], {
    input,
    encoding: 'utf8',
    env: {},
    stdio: ['pipe', 'pipe', 'ignore'],
    timeout: 5000,
    maxBuffer: 12288, // The trial public response includes one bounded DER certificate.
  });
  if (result.status !== 0)
    throw new HostError('signer_unavailable', 'Check device availability and the protected signing profile.');
  return result.stdout;
}

// Only the operator provisions or reopens a dedicated Secure Enclave profile.
// The registered public JWK can leave this process. Assertions stay on the
// private child pipe and the TLS request to the selected token endpoint.
const trials = new WeakMap();
function deviceClient({ directory, executable }, create, trial) {
  const profile = { directory, executable };
  const suffix = trial ? '-trial' : '';
  const info = JSON.parse(helper(profile, (create ? 'create' : 'public') + suffix));
  const jwk = trial ? info.jwk : info;
  if (Object.keys(jwk).sort().join(',') !== 'crv,kid,kty,x,y' || jwk.crv !== 'P-256' || jwk.kty !== 'EC')
    throw new Error('Invalid signing profile.');
  const signer = Object.freeze({
    jwk: Object.freeze(jwk),
    authenticate(as, client, form) {
      form.set('client_id', client.client_id);
      form.set('client_assertion_type', 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer');
      form.set('client_assertion', helper(profile, 'assert' + suffix, as.token_endpoint + '\n'));
    },
  });
  if (trial) {
    const url = new URL(info.origin);
    const der = Buffer.from(info.certificate, 'base64');
    const pin = new X509Certificate(der);
    if (
      url.protocol !== 'https:' ||
      url.origin !== info.origin ||
      !pin.raw.equals(der) ||
      pin.checkHost(url.hostname, { subject: 'never', wildcards: false }) !== url.hostname
    )
      throw new Error('Invalid trial recipient.');
    trials.set(signer, { origin: url.origin, pin, ca: pin.toString() });
  }
  return signer;
}

export function macClient(profile, create = false) {
  return deviceClient(profile, create, false);
}

// Only the trusted launcher can open a trial. Keep its target and trust
// material attached to this signer, outside caller-supplied broker options.
export function macTrialClient(profile, create = false) {
  return deviceClient(profile, create, true);
}

function recipient(signer, origin, certificate, manage) {
  const trial = trials.get(signer);
  if (trial) {
    if (manage || origin !== undefined || certificate !== undefined) throw new Error('Fixed trial recipient.');
    return trial;
  }
  if (!/^https:\/\/127\.0\.0\.1:\d+$/.test(origin) || new URL(origin).origin !== origin)
    throw new Error('Expected a loopback TLS recipient.');
  return { origin, pin: new X509Certificate(certificate), ca: certificate };
}

// Pin the actual recipient certificate. No redirects, proxy, ambient
// cookie jar, generic resource URL, alternate issuer or remote key lookup.
function transport({ origin, pin, ca }) {
  return (url, { body, headers, method, signal }) =>
    new Promise((resolve, reject) => {
      if (new URL(url).origin !== origin) throw new Error('Wrong recipient.');
      const req = https.request(
        url,
        {
          agent: false,
          ca,
          rejectUnauthorized: true,
          signal,
          headers,
          method,
          checkServerIdentity(host, peer) {
            return (
              checkServerIdentity(host, peer) ??
              (pin.raw.equals(peer.raw) ? undefined : new Error('Recipient changed.'))
            );
          },
        },
        (response) => {
          const chunks = [];
          let size = 0;
          const limit = url.endsWith('/oauth/agent-keys') ? 4096 : 1500000;
          response.on('error', reject);
          response.on('data', (chunk) => {
            if ((size += chunk.length) > limit) response.destroy(new Error('Response too large.'));
            else chunks.push(chunk);
          });
          response.on('end', () => {
            try {
              if (
                !response.complete ||
                (response.statusCode >= 300 && response.statusCode < 400) ||
                !response.headers['content-type']?.startsWith('application/json')
              )
                throw new Error('Invalid response.');
              resolve(new Response(Buffer.concat(chunks), { status: response.statusCode, headers: response.headers }));
            } catch (error) {
              reject(error);
            }
          });
        }
      );
      req.on('error', reject);
      req.end(body?.toString());
    });
}

function exchange({ origin: suppliedOrigin, certificate, signer }, manage) {
  const service = recipient(signer, suppliedOrigin, certificate, manage);
  const { origin } = service;
  const endpoint = origin + '/oauth/agent-keys';
  const as = { issuer: endpoint, token_endpoint: endpoint };
  const client = { client_id: signer.jwk.kid };
  const resource = origin + (manage ? '/api/key-connections' : '/api/key-projects');
  const scope = manage ? 'augnes:manage-connection' : 'augnes:projects';
  const send = transport(service);
  return {
    origin,
    clientId: client.client_id,
    resource,
    async request(suffix, body) {
      try {
        const options = { [oauth.customFetch]: send, signal: AbortSignal.timeout(15000) };
        const response = await oauth.clientCredentialsGrantRequest(
          as,
          client,
          signer.authenticate,
          { resource, scope },
          options
        );
        if (response.status !== 200) {
          const error = await response.json();
          if (error.error === 'unauthorized_client') throw rejected(403, error.error_description);
          throw rejected(response.status, error.error);
        }
        const grant = await oauth.processClientCredentialsResponse(as, client, response);
        const token = grant.access_token;
        if (
          grant.token_type !== 'bearer' ||
          grant.scope !== scope ||
          grant.refresh_token !== undefined ||
          !Number.isInteger(grant.expires_in) ||
          grant.expires_in < 1 ||
          grant.expires_in > 60 ||
          !/^[\w-]{43}$/.test(token)
        )
          throw new Error('Invalid grant.');
        const url = new URL(resource + suffix);
        const target = url.origin + url.pathname;
        if (target !== resource && !target.startsWith(resource + '/')) throw new Error('Scope mismatch.');
        const result = await oauth.protectedResourceRequest(
          token,
          body ? 'POST' : 'GET',
          url,
          body ? { 'content-type': 'application/json' } : {},
          body && JSON.stringify(body),
          options
        );
        const text = await result.text();
        if (text.includes(token) || /\beyJ[\w-]+\.[\w-]+\.[\w-]+/.test(text)) throw new Error('Unexpected credential.');
        const value = JSON.parse(text);
        if (!result.ok) throw rejected(result.status, value.error);
        return value;
      } catch (error) {
        if (error instanceof HostError) throw error;
        if (error instanceof oauth.WWWAuthenticateChallengeError) throw rejected(401, 'agent_token_invalid');
        throw new HostError(
          'key_session_unavailable',
          'Check the local signer, pinned service and credential expiry. Reconcile the original save before retrying.'
        );
      }
    },
  };
}

// Never register this operator-only entry as a host tool.
export async function confirmKeyChange(profile, intent, confirm) {
  const receipt = await exchange(profile, true).request('', { ...intent, confirm });
  if (
    receipt.operation_id !== intent.operation_id ||
    receipt.participant_id !== intent.participant_id ||
    receipt.action !== intent.action ||
    !(
      (receipt.state === 'confirmed' && receipt.version === intent.expected_version + 1) ||
      (confirm === 'authorize' && receipt.state === 'awaiting_target' && receipt.version === null)
    )
  )
    throw new HostError('receipt_mismatch', 'Check the control journal before any other change.');
  return receipt;
}

export function keyProjects(profile) {
  const session = exchange(profile, false);
  let bound = profile.participant;
  if (bound !== undefined && !/^[0-9a-f]{32}$/.test(bound)) throw new Error('Invalid participant.');
  const write = profile.write === true;
  return {
    resource: session.resource,
    values: { projects: true, write },
    async request(suffix = '', body) {
      if (body && !write) throw rejected(403, 'agent_projects_paused');
      const result = await session.request(suffix, body);
      const subject = result.subject,
        id = subject?.participant_id;
      const unassigned =
        !bound && !body && (!suffix || suffix.startsWith('?')) && id === null && result.projects?.length === 0;
      if (
        subject?.kind !== 'key_participant' ||
        subject.authentication?.issuer !== session.origin ||
        subject.authentication?.method !== 'private_key_jwt' ||
        subject.authentication?.key_thumbprint !== session.clientId ||
        (!unassigned && (typeof id !== 'string' || !/^[a-f0-9]{32}$/.test(id))) ||
        (bound && bound !== id)
      )
        throw new HostError('participant_mismatch', 'Stop and check the original designation and participant.');
      if (id) bound = id;
      delete subject.authentication;
      return result;
    },
  };
}
