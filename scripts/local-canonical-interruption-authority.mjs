import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { AUTHORIZED_GITHUB_REPOSITORY, createGitHubObserverAuthorizationTransport } from './github-main-branch-transport.mjs';
import { digest } from './local-canonical-inputs.mjs';

export const INTERRUPTION_SCHEMA = 'augnes.local-canonical-interruption-successor.v1';
const kind = 'interruption_successor';
const observations = new WeakMap();
const commit = value => typeof value === 'string' && /^[0-9a-f]{40}$/u.test(value);
const fingerprint = value => typeof value === 'string' && /^[0-9a-f]{64}$/u.test(value);
const ordinal = value => Number.isSafeInteger(value) && value > 0;
const fields = ['schema', 'kind', 'pull_request', 'branch', 'base', 'head', 'tree', 'selection_sha256',
  'phase_ids', 'prior_family_id', 'prior_number', 'prior_attempt_id', 'prior_reservation_sha256',
  'prior_checkout_fingerprint', 'consumed_attempts', 'maximum_total_attempts', 'grant_comment_id'];
const fail = code => { throw Object.assign(new Error(code), { code }); };

export function isInterruptedSuccessor(proof) {
  return proof?.schema === INTERRUPTION_SCHEMA && proof.kind === kind;
}

export function validInterruptionProof(proof, { preparing = false } = {}) {
  return isInterruptedSuccessor(proof) && Object.keys(proof).length === fields.length &&
    fields.every(name => Object.hasOwn(proof, name)) && ordinal(proof.pull_request) &&
    typeof proof.branch === 'string' && proof.branch.length > 0 && !/[\s\u0000-\u001f\u007f]/u.test(proof.branch) &&
    [proof.base, proof.head, proof.tree].every(commit) &&
    (proof.selection_sha256 === null || fingerprint(proof.selection_sha256)) &&
    Array.isArray(proof.phase_ids) && proof.phase_ids.length > 0 &&
    proof.phase_ids.every(id => typeof id === 'string' && /^[a-z0-9][a-z0-9-]*$/u.test(id)) &&
    new Set(proof.phase_ids).size === proof.phase_ids.length &&
    [proof.prior_family_id, proof.prior_reservation_sha256, proof.prior_checkout_fingerprint].every(fingerprint) &&
    [1, 2].includes(proof.prior_number) && typeof proof.prior_attempt_id === 'string' &&
    /^[A-Za-z0-9_-]{1,160}$/u.test(proof.prior_attempt_id) && ordinal(proof.consumed_attempts) &&
    ordinal(proof.maximum_total_attempts) && proof.maximum_total_attempts > proof.consumed_attempts &&
    (ordinal(proof.grant_comment_id) || parseGrantReference(proof.grant_comment_id) !== null || (preparing && proof.grant_comment_id === null));
}

export function readInterruptionProof(file, { preparing = false, grantCommentId = null } = {}) {
  const stat = lstatSync(file);
  if (!stat.isFile() || stat.nlink !== 1 || stat.size > 16 * 1024 || realpathSync(file) !== file)
    fail('interruption_proof_file_invalid');
  const proof = JSON.parse(readFileSync(file, 'utf8'));
  if (grantCommentId !== null) {
    if (!validInterruptionProof(proof, { preparing: true }) || !/^[1-9]\d*$/u.test(String(grantCommentId)) ||
        !ordinal(Number(grantCommentId)) || (proof.grant_comment_id !== null && proof.grant_comment_id !== Number(grantCommentId)))
      fail('interruption_grant_invalid');
    proof.grant_comment_id = Number(grantCommentId);
  }
  if (!validInterruptionProof(proof, { preparing })) fail('interruption_proof_invalid');
  return proof;
}

// The comment ID is assigned by GitHub after publication. All decision inputs,
// including the predecessor reservation and selected phases, are in the digest.
export function interruptionGrantText(proof) {
  if (!validInterruptionProof(proof, { preparing: true })) fail('interruption_proof_invalid');
  if (parseGrantReference(proof.grant_comment_id)) return interruptionGrantBlock(proof);
  const scope = { ...proof };
  delete scope.grant_comment_id;
  return `Authorize one verification after an interrupted attempt for #${proof.pull_request} at ${proof.head}.\n` +
    `Cumulative attempts: ${proof.consumed_attempts} consumed, ${proof.maximum_total_attempts} authorized.\n` +
    `Scope SHA-256: ${digest(scope)}`;
}

export function validInterruptionGrant(proof, record) {
  return validInterruptionProof(proof) && record?.grant_id === proof.grant_comment_id &&
    record.grant_fingerprint === digest(interruptionGrantText(proof)) && ordinal(record.author_id) &&
    typeof record.created_at === 'string' && Number.isFinite(Date.parse(record.created_at));
}

export async function observeInterruptionAuthorization(proof, transport) {
  if (!validInterruptionProof(proof)) fail('interruption_proof_invalid');
  const expected = digest(proof);
  const api = transport ?? createGitHubObserverAuthorizationTransport(proof.pull_request);
  const reference = parseGrantReference(proof.grant_comment_id);
  const { source, id } = reference ?? { source: 'comment', id: proof.grant_comment_id };
  const [pr, grant] = await Promise.all([api.pullRequest(), fetchRecord(api, source, id)]);
  const repo = AUTHORIZED_GITHUB_REPOSITORY;
  if (pr?.number !== proof.pull_request || pr.state !== 'open' || pr.base?.repo?.full_name !== repo ||
      pr.base.ref !== 'main' || pr.base.sha !== proof.base || pr.head?.repo?.full_name !== repo ||
      pr.head.ref !== proof.branch || pr.head.sha !== proof.head) fail('interruption_target_not_current');
  const author = grant?.user;
  if (grant?.id !== id || author?.type !== 'User' || !ordinal(author.id) ||
      !/^[A-Za-z0-9-]{1,39}$/u.test(author.login ?? '')) fail('interruption_grant_invalid');
  if (source === 'review') {
    if (grant.pull_request_url !== `https://api.github.com/repos/${repo}/pulls/${proof.pull_request}` ||
        grant.commit_id !== proof.head || !['APPROVED', 'COMMENTED'].includes(grant.state) ||
        !await api.reviewBodyIsOriginal(grant)) fail('interruption_grant_invalid');
  } else if (grant.issue_url !== `https://api.github.com/repos/${repo}/issues/${proof.pull_request}` ||
             grant.created_at !== grant.updated_at) fail('interruption_grant_invalid');
  if (reference) {
    if (digest(scopeFromRecord(grant, id)) !== digest(publicScope(proof))) fail('interruption_grant_invalid');
  } else if (typeof grant.body !== 'string' || grant.body.replaceAll('\r\n', '\n').trim() !== interruptionGrantText(proof)) {
    fail('interruption_grant_invalid');
  }
  const permission = await api.permission(author.login);
  const mayAuthorize = permission?.permission === 'admin' ||
    (permission?.permission === 'write' && permission.role_name === 'maintain');
  if (permission?.user?.id !== author.id || permission.user.login !== author.login || !mayAuthorize)
    fail('interruption_grant_authority_invalid');
  const record = Object.freeze({ grant_id: proof.grant_comment_id, grant_fingerprint: digest(interruptionGrantText(proof)),
    author_id: author.id, created_at: source === 'review' ? grant.submitted_at : grant.created_at });
  if (digest(proof) !== expected || !validInterruptionGrant(proof, record)) fail('interruption_grant_invalid');
  observations.set(record, expected);
  return record;
}

export function assertInterruptionAuthorization(proof, observation) {
  if (observations.get(observation) !== digest(proof) || !validInterruptionGrant(proof, observation))
    fail('interruption_authenticated_grant_required');
  return observation;
}

function parseGrantReference(value) {
  if (typeof value !== 'string') return null;
  const match = /^(review|comment):([1-9]\d*)$/u.exec(value);
  return match && ordinal(Number(match[2])) ? { source: match[1], id: Number(match[2]) } : null;
}

function publicScope(proof) {
  const { grant_comment_id, ...target } = proof;
  return { head: proof.head, consumed: proof.consumed_attempts, maximum: proof.maximum_total_attempts, scope: digest(target) };
}

export function interruptionGrantBlock(proof) {
  if (!validInterruptionProof(proof, { preparing: true })) fail('interruption_proof_invalid');
  return ['```augnes-verification-grant', JSON.stringify(publicScope(proof)), '```'].join('\n');
}

function scopeFromRecord(grant, id) {
  if (typeof grant?.body !== 'string' || grant.body.length > 65536) fail('interruption_grant_invalid');
  const blocks = [...grant.body.replaceAll('\r\n', '\n').matchAll(/^```augnes-verification-grant\n([^`]+?)\n```[ \t]*$/gmu)];
  if (blocks.length !== 1 || grant.id !== id) fail('interruption_grant_invalid');
  let scope;
  try { scope = JSON.parse(blocks[0][1]); } catch { fail('interruption_grant_invalid'); }
  if (!scope || Object.keys(scope).sort().join(',') !== 'consumed,head,maximum,scope' ||
      !commit(scope.head) || !ordinal(scope.consumed) || !ordinal(scope.maximum) || scope.maximum <= scope.consumed ||
      !fingerprint(scope.scope)) fail('interruption_grant_invalid');
  return scope;
}

function fetchRecord(api, source, id) {
  return source === 'review' ? api.review(id) : api.grant(id);
}

// A submitted record contains the complete scope. No filesystem copy is needed.
export async function readInterruptionAuthorization(pullRequest, reference, prepare, transport) {
  const parsed = parseGrantReference(reference);
  if (!ordinal(pullRequest) || !parsed) fail('interruption_grant_invalid');
  const { source, id } = parsed;
  const api = transport ?? createGitHubObserverAuthorizationTransport(pullRequest);
  const [pr, grant] = await Promise.all([api.pullRequest(), fetchRecord(api, source, id)]);
  const scope = scopeFromRecord(grant, id);
  if (pr?.number !== pullRequest || pr.head?.sha !== scope.head) fail('interruption_target_not_current');
  const proof = { ...await prepare(pr, scope.maximum), grant_comment_id: reference };
  if (!validInterruptionProof(proof) ||
      proof.pull_request !== pullRequest || digest(scope) !== digest(publicScope(proof))) fail('interruption_grant_invalid');
  return proof;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [file] = process.argv.slice(2);
  if (!file || process.argv.length !== 3) throw new Error('Expected the absolute path of the proposed successor proof');
  console.log(interruptionGrantText(readInterruptionProof(file, { preparing: true })));
}
