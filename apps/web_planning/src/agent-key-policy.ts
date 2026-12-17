import { base64url, calculateJwkThumbprint, importJWK } from 'jose';
import { workspaceConfigured, type Environment } from './access';
import { authorLimit, betaEnabled } from './beta-enrollment';
import type { Control } from './agent-control';
import type { OwnerPolicy } from './agent-project-policy';
import { canonical, exact, fail, FINGERPRINT, hash, UUID } from './contract';

export const exchangePath = '/oauth/agent-keys';
export const projectsPath = '/api/key-projects';
export const controlPath = '/api/key-connections';
export const manageScope = 'augnes:manage-connection';

// The operator selects exactly one participant. The designation,
// initial key and approved source stay fixed across all journal generations.
// Thumbprints identify OAuth clients. They never replace the participant ID.
type PublicKey = { kid: string; kty: 'EC'; crv: 'P-256'; x: string; y: string };
type Pin = { participant_id: string; version: number; active: string; standby: string | null };
type Selection = {
  workspace_id: string;
  origin: string;
  designation_id: string;
  initial: string;
  keys: PublicKey[];
  suspended: string[];
  binding: Pin | null;
  participation: 'pending' | 'approved' | 'frozen' | 'revoked';
  projects: 'none' | 'read' | 'write';
  management: boolean;
  material: { digest: string; status: 'pending' | 'granted' | 'revoked'; expires: number };
};
const participant = (v: unknown) => typeof v === 'string' && /^[a-f0-9]{32}$/.test(v);
const uuid = (v: unknown) => typeof v === 'string' && UUID.test(v);
const digest = (v: unknown) =>
  typeof v === 'string' && /^[A-Za-z0-9_-]{43}$/.test(v) && base64url.encode(base64url.decode(v)) === v;
const local = (origin: string) =>
  typeof origin === 'string' && /^https:\/\/127\.0\.0\.1:\d+$/.test(origin) && new URL(origin).origin === origin;
function settings(raw: unknown, limit: number) {
  if (typeof raw !== 'string' || raw.length > limit) return null;
  const value = JSON.parse(raw);
  // Require the compact encoding to reject duplicate (including escaped) names.
  return JSON.stringify(value) === raw ? value : null;
}

// A separate protected binding opts in one named recipient. Never take a
// service from the request, a discovery response or the designation alone.
function trialService(raw: unknown, origin: string) {
  const service = settings(raw, 512);
  exact(service, 'origin,certificate_sha256');
  const url = new URL(origin);
  const namedHost = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
  const fingerprint = service.certificate_sha256;
  if (
    service.origin !== origin ||
    url.origin !== origin ||
    url.protocol !== 'https:' ||
    url.port === '0' ||
    url.hostname.length > 253 ||
    !namedHost.test(url.hostname) ||
    typeof fingerprint !== 'string' ||
    !FINGERPRINT.test(fingerprint)
  )
    return null;
  return { origin, certificate_sha256: fingerprint };
}

export async function parseKeySelection(raw: unknown, trialRaw?: unknown) {
  try {
    const p: Selection = settings(raw, 16384);
    exact(
      p,
      'workspace_id,origin,designation_id,initial,keys,suspended,binding,participation,projects,management,material'
    );
    const trial = trialRaw === undefined ? null : trialService(trialRaw, p.origin);
    if (trialRaw === undefined ? !local(p.origin) : !trial || p.management !== false) return null;
    if (
      !uuid(p.workspace_id) ||
      !uuid(p.designation_id) ||
      !['pending', 'approved', 'frozen', 'revoked'].includes(p.participation) ||
      !['none', 'read', 'write'].includes(p.projects) ||
      typeof p.management !== 'boolean' ||
      !Array.isArray(p.keys) ||
      !p.keys.length ||
      p.keys.length > 33 ||
      !Array.isArray(p.suspended) ||
      p.suspended.length > 33 ||
      new Set(p.suspended).size !== p.suspended.length ||
      !p.suspended.every(digest)
    )
      return null;
    exact(p.material, 'digest,status,expires');
    const { digest: material, status, expires } = p.material;
    if (
      typeof material !== 'string' ||
      !FINGERPRINT.test(material) ||
      !['pending', 'granted', 'revoked'].includes(status) ||
      !Number.isSafeInteger(expires) ||
      expires <= 0
    )
      return null;
    const keys = new Map<string, CryptoKey>();
    for (const jwk of p.keys) {
      exact(jwk, 'kid,kty,crv,x,y');
      if (
        jwk.kty !== 'EC' ||
        jwk.crv !== 'P-256' ||
        !digest(jwk.x) ||
        !digest(jwk.y) ||
        keys.has(jwk.kid) ||
        (await calculateJwkThumbprint(jwk)) !== jwk.kid
      )
        return null;
      const key = await importJWK(jwk, 'ES256');
      if (key instanceof Uint8Array || key.type !== 'public') return null;
      keys.set(jwk.kid, key);
    }
    if (!keys.has(p.initial) || !p.suspended.every((id) => keys.has(id))) return null;
    const pin = p.binding;
    if (pin !== null) {
      exact(pin, 'participant_id,version,active,standby');
      if (
        !participant(pin.participant_id) ||
        !Number.isInteger(pin.version) ||
        pin.version < 0 ||
        pin.version > 32 ||
        !keys.has(pin.active) ||
        (pin.standby !== null && !keys.has(pin.standby)) ||
        pin.active === pin.standby ||
        (pin.version === 0 && (pin.active !== p.initial || pin.standby !== null))
      )
        return null;
    }
    // Retain the local namespace byte for byte. A named trial cannot
    // inherit a different service's owner or suspension checkpoint.
    const designation = [p.workspace_id, p.designation_id, p.initial, material];
    const group = hash(canonical(trial ? [...designation, trial] : designation)).slice(7);
    const credential = (id: string) => 'augnes-key/' + group + '/' + id;
    const digestValue = hash(trial ? canonical([raw, trial]) : (raw as string));
    return { ...p, keys, credential, anchor: credential(p.initial), trial, digest: digestValue };
  } catch {
    return null;
  }
}
export type KeySelection = NonNullable<Awaited<ReturnType<typeof parseKeySelection>>>;

export function ownerLimits(selection: KeySelection): OwnerPolicy {
  const mode = selection.projects === 'write' ? 'open' : 'read_only';
  return {
    mode,
    seats: 10,
    max_owners: 1,
    max_projects: 1,
    intake: {
      mode,
      publications: [],
      max_participants: 1,
      daily_calls: 20,
      daily_calls_per_participant: 20,
      suspended: [],
    },
  };
}

export async function keyPolicy(env: Environment) {
  if (
    !env.AGENT_KEY_EXCHANGES ||
    env.AGENT_KEY_EXCHANGES === env.DB ||
    env.BETA_AGENT_CONTROL !== undefined ||
    !workspaceConfigured(env) ||
    !betaEnabled(env) ||
    authorLimit(env) !== 10 ||
    env.PUBLIC_RECIPIENT_LEGACY_ORIGIN !== undefined ||
    env.PUBLIC_RECIPIENT_ORIGIN !== env.APP_ORIGIN
  )
    return null;
  if (
    env.BETA_AGENT_KEY_TRIAL !== undefined &&
    (env.BETA_ENROLLMENT !== 'paused' ||
      env.BETA_AGENT_KEY_CONTROL !== undefined ||
      env.BETA_AGENT_REGISTRATION !== undefined ||
      env.BETA_AGENT_INTAKE !== undefined ||
      env.BETA_AGENT_PROJECTS !== undefined ||
      env.BETA_AGENT_RESEARCH !== undefined ||
      env.BETA_AGENT_COLLABORATION !== undefined ||
      env.BETA_AGENT_SUCCESSION !== undefined)
  )
    return null;
  const p = await parseKeySelection(env.BETA_AGENT_KEY_POLICY, env.BETA_AGENT_KEY_TRIAL);
  return p && p.workspace_id === env.WORKSPACE_ID && p.origin === env.APP_ORIGIN ? p : null;
}

type Window = Omit<Control, 'target_key'> & { target: string };
export function keyWindow(raw: unknown, p: KeySelection) {
  try {
    const w: Window = settings(raw, 1024);
    exact(w, 'participant_id,operation_id,action,expected_version,target');
    if (
      !p.management ||
      !p.binding ||
      w.participant_id !== p.binding.participant_id ||
      w.expected_version !== p.binding.version ||
      w.expected_version >= 32 ||
      !uuid(w.operation_id) ||
      !['enroll', 'replace', 'remove', 'recover'].includes(w.action) ||
      !p.keys.has(w.target)
    )
      return null;
    return w;
  } catch {
    return null;
  }
}

export function checkKeyAccess(p: KeySelection, client: string, window: Window | null) {
  if (p.participation !== 'approved') fail('participation_' + p.participation, 403);
  if (!p.keys.has(client) || p.suspended.includes(client)) fail('key_suspended', 403);
  const active = p.binding?.active ?? p.initial;
  if (window) {
    if (p.suspended.includes(active) || p.suspended.includes(window.target)) fail('key_suspended', 403);
    if (client !== active && client !== window.target) fail('agent_not_admitted', 403);
    return;
  }
  if (client !== active) fail('key_not_active', 403);
  if (p.projects === 'none') fail('project_access_denied', 403);
  if (p.material.status !== 'granted') fail('material_' + p.material.status, 403);
  if (p.material.expires <= Date.now()) fail('material_expired', 403);
}
