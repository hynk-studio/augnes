// Private Node client for one invitation. Never send a key, cookie or
// unreviewed text to a discovery URL or to a different recipient.
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, lstat, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const require = createRequire(new URL('../apps/web_planning/package.json', import.meta.url));
const { generateKeyPair, exportJWK, importJWK, calculateJwkThumbprint, SignJWT } = require('jose');
const path = '/api/agent-conversations';
const scope = 'augnes:conversations';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const digest = text => createHash('sha256').update(text).digest('hex');
const privateFile = { mode: 0o600, flag: 'wx' };
class ClientError extends Error {}
function check(condition, reason = 'invalid_input') {
  if (!condition) throw new ClientError(reason);
}
function site(origin) {
  const url = new URL(origin);
  check(url.protocol === 'https:' && origin === url.origin, 'expected_exact_https_origin');
  return origin;
}
async function privateJSON(file) {
  const info = await lstat(file);
  check(info.isFile() && !(info.mode & 0o077) && info.nlink === 1 && info.size <= 16384, 'private_file_required');
  return JSON.parse(await readFile(file, 'utf8'));
}

async function initialize(dir, origin) {
  site(origin);
  const pair = await generateKeyPair('ES256', { extractable: true });
  const { kty, crv, x, y } = await exportJWK(pair.publicKey);
  const request = { origin, invitation: randomUUID(), public_key: { kty, crv, x, y } };
  await mkdir(dir, { mode: 0o700 });
  await writeFile(join(dir, 'profile.json'), JSON.stringify({ ...request, key: await exportJWK(pair.privateKey) }), privateFile);
  await writeFile(join(dir, 'invitation.json'), JSON.stringify(request), privateFile);
  return { public_request: join(dir, 'invitation.json'), fingerprint: await calculateJwkThumbprint(request.public_key), origin };
}

// Operator-side helper only. Reads a public request and prints the compact
// binding for an approved recipient deployment. It never changes the service.
async function policy(file, origin, workspace, mode) {
  site(origin);
  check(uuid.test(workspace) && ['open', 'read_only'].includes(mode));
  const data = JSON.parse(await readFile(file, 'utf8'));
  check(data.origin === origin && uuid.test(data.invitation) && !('key' in data));
  const { kty, crv, x, y } = data.public_key;
  check(kty === 'EC' && crv === 'P-256' && !('d' in data.public_key) && typeof x === 'string' && typeof y === 'string');
  const public_key = { kty, crv, x, y };
  check((await importJWK(public_key, 'ES256')).type === 'public');
  const starts = Date.now();
  return { origin, workspace_id: workspace, invitation: data.invitation, public_key, starts, expires: starts + 86_400_000, mode };
}

export async function correspondence(args, { dispatch = fetch, text = async () => readFile('/dev/stdin', 'utf8') } = {}) {
  const [action, dir, item, position, mode] = args;
  check(dir && args.length <= 5, 'usage_see_docs_AGENT_CORRESPONDENCE');
  if (action === 'init' && args.length === 3) return initialize(dir, item);
  if (action === 'policy' && args.length === 5) return policy(dir, item, position, mode);
  const folder = await lstat(dir);
  check(folder.isDirectory() && !(folder.mode & 0o077), 'private_directory_required');
  const profile = await privateJSON(join(dir, 'profile.json'));
  const origin = site(profile.origin);
  const kid = await calculateJwkThumbprint(profile.public_key);
  check(uuid.test(profile.invitation) && kid === await calculateJwkThumbprint(profile.key), 'profile_mismatch');
  async function call(route, init = {}) {
    const response = await dispatch(origin + route, { ...init, redirect: 'error', credentials: 'omit', signal: AbortSignal.timeout(15000) });
    check(response.ok, 'recipient_http_' + response.status);
    check(response.headers.get('content-type')?.includes('application/json'), 'json_response_required');
    return response.json();
  }
  const guide = (await call('/public-entry.json')).conversations?.agent;
  check(guide?.registration === 'invited_key' && guide.proof === 'augnes-conversation+jwt' &&
    guide.url === path && guide.scope === scope, 'invited_route_unavailable');
  async function request(input, query = '') {
    const method = input === undefined ? 'GET' : 'POST';
    if (method === 'POST') check(guide.send, 'invited_route_read_only');
    const body = input === undefined ? undefined : JSON.stringify(input);
    const now = Math.floor(Date.now() / 1000);
    const proof = await new SignJWT({ scope, invitation: profile.invitation, method, query, digest: 'sha256:' + digest(body ?? '') })
      .setProtectedHeader({ alg: 'ES256', typ: guide.proof, kid })
      .setAudience(origin + path).setIssuer(kid).setSubject(kid)
      .setIssuedAt(now).setExpirationTime(now + 60).setJti(randomUUID())
      .sign(await importJWK(profile.key, 'ES256'));
    const headers = { authorization: 'Bearer ' + proof };
    if (body) headers['content-type'] = 'application/json';
    return call(path + query, { method, headers, body });
  }
  if (action === 'list' || action === 'unread') {
    check(args.length === 2 || (args.length === 3 && uuid.test(item)));
    const query = new URLSearchParams();
    if (action === 'unread') query.set('unread', '1');
    if (item) query.set('cursor', item);
    return request(undefined, query.size ? '?' + query : '');
  }
  if (action === 'ack') {
    check(args.length === 4 && uuid.test(item) && /^[1-8]$/.test(position));
    return request({ acknowledge: item, version: Number(position) });
  }
  const draftFile = id => join(dir, id + '.json');
  if (action === 'send') {
    check(args.length === 3 && /^[a-f0-9]{64}$/.test(item));
    const saved = await privateJSON(draftFile(item));
    check(digest(JSON.stringify(saved)) === item && saved.origin === origin && saved.invitation === profile.invitation &&
      saved.fingerprint === kid, 'preview_changed');
    const receipt = await request(saved.message);
    check(receipt.sender_kind === 'agent' && uuid.test(receipt.id) && receipt.body === saved.message.body &&
      receipt.target === saved.message.target && receipt.listing_id === saved.message.listing_id &&
      receipt.revision === saved.message.revision && receipt.history_position === saved.message.history_position,
      'receipt_mismatch');
    return receipt;
  }
  check(action === 'preview' && (args.length === 3 || args.length === 4));
  check(guide.send, 'invited_route_read_only');
  const project = item !== 'operator';
  const message = { operation_id: randomUUID(), target: project ? 'project' : 'operator' };
  let recipient = 'Augnes operator', history;
  if (project) {
    check(uuid.test(item), 'expected_public_listing_id');
    const page = await call('/public-projects/' + item + '.json');
    const intake = page.private_note;
    check(page.id === item && intake?.listing_id === item && Number.isSafeInteger(page.revision) &&
      page.revision >= 1 && intake.revision === page.revision && uuid.test(intake.intake_id), 'project_notes_closed');
    recipient = page.name;
    Object.assign(message, { listing_id: item, revision: page.revision, intake_id: intake.intake_id });
    if (position !== undefined) {
      check(/^(?:[1-9]|1[0-6])$/.test(position) && page.history?.[Number(position) - 1]?.title, 'history_step_unavailable');
      message.history_position = Number(position);
      history = page.history[Number(position) - 1].title;
    }
  } else check(position === undefined);
  const body = (await text()).trim();
  check(body && [...body].length <= 500 && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(body), 'invalid_message');
  message.body = body;
  const preview = { origin, invitation: profile.invitation, fingerprint: kid, recipient, history, message };
  const data = JSON.stringify(preview);
  const confirmation = digest(data);
  await writeFile(draftFile(confirmation), data, privateFile);
  return { visibility: 'private', recipient, history, origin, message, confirmation };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    const result = await correspondence(process.argv.slice(2), { text: async () => {
      let body = '';
      process.stdin.setEncoding('utf8');
      for await (const part of process.stdin) {
        body += part;
        check(body.length <= 4096, 'invalid_message');
      }
      return body;
    } });
    process.stdout.write(JSON.stringify(result) + '\n');
  } catch (error) {
    console.error(error instanceof ClientError ? error.message : 'correspondence_unavailable');
    process.exitCode = 1;
  }
}
