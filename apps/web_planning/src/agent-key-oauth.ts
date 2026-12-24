import { base64url, jwtVerify } from 'jose';
import { checkKeyAccess, exchangePath, type KeySelection, type keyWindow } from './agent-key-policy';
import { canonical, fail, hash, Refusal } from './contract';
import { requestText } from './request-json';
import type { Database } from './store';

export const privateHeaders = {
  'Cache-Control': 'no-store',
  Pragma: 'no-cache',
  Vary: 'Authorization, Cookie',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow',
};
export type Grant = { selection: KeySelection; window: ReturnType<typeof keyWindow>; resource: string; scope: string };
const assertionType = 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer';
const invalid = () => fail('invalid_client', 400);

async function authenticate(form: URLSearchParams, p: KeySelection) {
  const client = form.get('client_id') ?? '';
  const key = p.keys.get(client);
  const assertion = form.get('client_assertion');
  if (!key || !assertion || form.get('client_assertion_type') !== assertionType) return invalid();
  const audience = p.origin + exchangePath;
  try {
    const { payload, protectedHeader: header } = await jwtVerify(assertion, key, {
      algorithms: ['ES256'],
      issuer: client,
      subject: client,
      audience,
      requiredClaims: ['iat', 'exp', 'jti'],
      maxTokenAge: 60,
    });
    const { iat, exp, jti } = payload;
    const claims = ['iss', 'sub', 'aud', 'iat', 'exp', 'nbf', 'jti'];
    if (p.trial) {
      if (payload.augnes_service_cert !== p.trial.certificate_sha256) return invalid();
      claims.push('augnes_service_cert');
    }
    if (
      header.kid !== client ||
      Object.keys(header).some((k) => !['alg', 'kid', 'typ'].includes(k)) ||
      (header.typ !== undefined && header.typ !== 'JWT') ||
      payload.aud !== audience ||
      Object.keys(payload).some((k) => !claims.includes(k)) ||
      typeof iat !== 'number' ||
      !Number.isSafeInteger(iat) ||
      iat > Date.now() / 1000 ||
      typeof exp !== 'number' ||
      !Number.isSafeInteger(exp) ||
      exp <= iat ||
      exp > iat + 60 ||
      typeof jti !== 'string' ||
      !/^[A-Za-z0-9_-]{16,128}$/.test(jti)
    )
      return invalid();
    return { client, expires: exp * 1000, nonce: hash(canonical([client, jti])) };
  } catch {
    return invalid();
  }
}

function binding(grant: Grant, client: string, expires: number, token: string) {
  return hash(canonical([grant.selection.digest, grant.window, grant.resource, grant.scope, client, expires, token]));
}

// One receipt per assertion across both resources and all Worker isolates.
// The nonce survives the token's entire lifetime. Keep at most 64 receipts
// for the sole participant, including valid proofs whose grant was denied.
async function exchange(request: Request, db: Database, grant: Grant) {
  if (
    request.headers.has('Authorization') ||
    !/^application\/x-www-form-urlencoded(?:;\s*charset=utf-8)?$/i.test(request.headers.get('Content-Type') ?? '')
  )
    fail('invalid_request', 400);
  const form = new URLSearchParams(await requestText(request, 4096));
  const fields = ['client_id', 'client_assertion', 'client_assertion_type', 'grant_type', 'resource', 'scope'];
  if (form.size !== fields.length || fields.some((name) => form.getAll(name).length !== 1))
    fail('invalid_request', 400);
  if (form.get('grant_type') !== 'client_credentials') fail('unsupported_grant_type', 400);
  const { selection, resource, scope, window } = grant;
  const { client, expires, nonce } = await authenticate(form, selection);
  const token = base64url.encode(crypto.getRandomValues(new Uint8Array(32)));
  const now = "(julianday('now')-2440587.5)*86400000";
  const [, insert] = (await db.batch([
    db.prepare('DELETE FROM agent_key_exchange WHERE expires<=' + now),
    db
      .prepare(
        `INSERT INTO agent_key_exchange (assertion_hash,token_hash,client_id,grant_hash,expires)
      SELECT ?,?,?,?,? WHERE ${now}<? AND (SELECT count(*) FROM agent_key_exchange)<64
      ON CONFLICT DO NOTHING`
      )
      .bind(nonce, hash(token), client, binding(grant, client, expires, token), expires, expires),
  ])) as { meta: { changes: number } }[];
  if (insert.meta.changes !== 1) {
    if (await db.prepare('SELECT 1 FROM agent_key_exchange WHERE assertion_hash=?').bind(nonce).first()) invalid();
    fail('temporarily_unavailable', 429);
  }
  if (form.get('resource') !== resource) fail('invalid_target', 400);
  if (form.get('scope') !== scope) fail('invalid_scope', 400);
  checkKeyAccess(selection, client, window);
  const lifetime = Math.floor((expires - Date.now()) / 1000);
  if (lifetime < 1) invalid();
  return Response.json(
    { access_token: token, token_type: 'Bearer', expires_in: lifetime, scope },
    { headers: privateHeaders }
  );
}

export async function tokenResponse(request: Request, db: Database, grant: Grant) {
  try {
    return await exchange(request, db, grant);
  } catch (error) {
    if (!(error instanceof Refusal))
      return Response.json({ error: 'temporarily_unavailable' }, { status: 503, headers: privateHeaders });
    const denied = error.status === 403;
    const code = denied
      ? 'unauthorized_client'
      : ['invalid_body', 'request_too_large'].includes(error.code)
        ? 'invalid_request'
        : error.code;
    return Response.json(
      { error: code, ...(denied ? { error_description: error.code } : {}) },
      { status: denied ? 400 : error.status, headers: privateHeaders }
    );
  }
}

// No JWT or browser session is a resource credential on this route.
// Re-evaluate the current selection, purpose and limits on every call.
export async function keyBearer(request: Request, db: Database, grant: Grant) {
  const token = /^Bearer ([A-Za-z0-9_-]{43})$/i.exec(request.headers.get('Authorization') ?? '')?.[1];
  if (!token) fail('agent_token_required', 401);
  const row = await db
    .prepare(
      `SELECT client_id,grant_hash,expires FROM agent_key_exchange
    WHERE token_hash=? AND expires>(julianday('now')-2440587.5)*86400000`
    )
    .bind(hash(token))
    .first<{ client_id: string; grant_hash: string; expires: number }>();
  if (!row || row.expires <= Date.now()) fail('agent_token_invalid', 401);
  const { selection, window } = grant;
  checkKeyAccess(selection, row.client_id, window);
  if (binding(grant, row.client_id, row.expires, token) !== row.grant_hash) fail('agent_token_invalid', 401);
  return {
    key: selection.credential(row.client_id),
    client: row.client_id,
    expiresAt: window ? row.expires : Math.min(selection.material.expires, row.expires),
  };
}
