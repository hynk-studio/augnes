import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { AUTHORIZED_GITHUB_REPOSITORY, createGitHubObserverAuthorizationTransport } from './github-main-branch-transport.mjs';
import { digest } from './local-canonical-inputs.mjs';

export const INTERRUPTION_SCHEMA = 'augnes.local-canonical-interruption-successor.v1';
export const INTERRUPTION_BOOT_SCHEMA = 'augnes.local-canonical-post-boot-successor.v1';
const kind = 'interruption_successor';
const observations = new WeakMap();
const commit = value => typeof value === 'string' && /^[0-9a-f]{40}$/u.test(value);
const fingerprint = value => typeof value === 'string' && /^[0-9a-f]{64}$/u.test(value);
const ordinal = value => Number.isSafeInteger(value) && value > 0;
const fields = ['schema', 'kind', 'pull_request', 'branch', 'base', 'head', 'tree', 'selection_sha256',
  'phase_ids', 'prior_family_id', 'prior_number', 'prior_attempt_id', 'prior_reservation_sha256',
  'consumed_attempts', 'maximum_total_attempts', 'grant_comment_id'];
const checkoutFields = [...fields, 'prior_checkout_fingerprint'];
const bootFields = [...fields, 'anchor_fingerprint', 'prior_boot_seconds'];
const fail = code => { throw Object.assign(new Error(code), { code }); };

export function isInterruptedSuccessor(proof) {
  return proof?.kind === kind && [INTERRUPTION_SCHEMA, INTERRUPTION_BOOT_SCHEMA].includes(proof.schema);
}

export function validInterruptionProof(proof, { preparing = false } = {}) {
  if (!isInterruptedSuccessor(proof)) return false;
  const postBoot = proof.schema === INTERRUPTION_BOOT_SCHEMA;
  const required = postBoot ? bootFields : checkoutFields;
  return Object.keys(proof).length === required.length && required.every(name => Object.hasOwn(proof, name)) &&
    (postBoot ? fingerprint(proof.anchor_fingerprint) && ordinal(proof.prior_boot_seconds) : fingerprint(proof.prior_checkout_fingerprint)) &&
    ordinal(proof.pull_request) &&
    typeof proof.branch === 'string' && proof.branch.length > 0 && !/[\s\u0000-\u001f\u007f]/u.test(proof.branch) &&
    [proof.base, proof.head, proof.tree].every(commit) &&
    (proof.selection_sha256 === null || fingerprint(proof.selection_sha256)) &&
    Array.isArray(proof.phase_ids) && proof.phase_ids.length > 0 &&
    proof.phase_ids.every(id => typeof id === 'string' && /^[a-z0-9][a-z0-9-]*$/u.test(id)) &&
    new Set(proof.phase_ids).size === proof.phase_ids.length &&
    [proof.prior_family_id, proof.prior_reservation_sha256].every(fingerprint) &&
    [1, 2].includes(proof.prior_number) && typeof proof.prior_attempt_id === 'string' &&
    /^[A-Za-z0-9_-]{1,160}$/u.test(proof.prior_attempt_id) && ordinal(proof.consumed_attempts) &&
    ordinal(proof.maximum_total_attempts) && proof.maximum_total_attempts > proof.consumed_attempts &&
    (ordinal(proof.grant_comment_id) || (preparing && proof.grant_comment_id === null));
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
  const scope = { ...proof };
  delete scope.grant_comment_id;
  return `Authorize one verification after an interrupted attempt for #${proof.pull_request} at ${proof.head}.\n` +
    `Cumulative attempts: ${proof.consumed_attempts} consumed, ${proof.maximum_total_attempts} authorized.\n` +
    `Scope SHA-256: ${digest(scope)}`;
}

export function validInterruptionGrant(proof, record) {
  return validInterruptionProof(proof) && record?.grant_id === proof.grant_comment_id &&
    record.grant_fingerprint === digest(interruptionGrantText(proof)) && ordinal(record.author_id) &&
    typeof record.created_at === 'string' && Number.isFinite(Date.parse(record.created_at)) &&
    (proof.schema !== INTERRUPTION_BOOT_SCHEMA || proof.prior_boot_seconds <= Date.parse(record.created_at) / 1000);
}

export async function observeInterruptionAuthorization(proof, transport) {
  if (!validInterruptionProof(proof)) fail('interruption_proof_invalid');
  const expected = digest(proof);
  const api = transport ?? createGitHubObserverAuthorizationTransport(proof.pull_request);
  const [pr, grant] = await Promise.all([api.pullRequest(), api.grant(proof.grant_comment_id)]);
  const repo = AUTHORIZED_GITHUB_REPOSITORY;
  if (pr?.number !== proof.pull_request || pr.state !== 'open' || pr.base?.repo?.full_name !== repo ||
      pr.base.ref !== 'main' || pr.base.sha !== proof.base || pr.head?.repo?.full_name !== repo ||
      pr.head.ref !== proof.branch || pr.head.sha !== proof.head) fail('interruption_target_not_current');
  const author = grant?.user;
  if (grant?.id !== proof.grant_comment_id || grant.issue_url !== `https://api.github.com/repos/${repo}/issues/${proof.pull_request}` ||
      author?.type !== 'User' || !ordinal(author.id) || !/^[A-Za-z0-9-]{1,39}$/u.test(author.login ?? '') ||
      grant.created_at !== grant.updated_at || typeof grant.body !== 'string' ||
      grant.body.replaceAll('\r\n', '\n').trim() !== interruptionGrantText(proof)) fail('interruption_grant_invalid');
  const permission = await api.permission(author.login);
  const mayAuthorize = permission?.permission === 'admin' ||
    (permission?.permission === 'write' && permission.role_name === 'maintain');
  if (permission?.user?.id !== author.id || permission.user.login !== author.login || !mayAuthorize)
    fail('interruption_grant_authority_invalid');
  const record = Object.freeze({ grant_id: grant.id, grant_fingerprint: digest(interruptionGrantText(proof)),
    author_id: author.id, created_at: grant.created_at });
  if (digest(proof) !== expected || !validInterruptionGrant(proof, record)) fail('interruption_grant_invalid');
  observations.set(record, expected);
  return record;
}

export function assertInterruptionAuthorization(proof, observation) {
  if (observations.get(observation) !== digest(proof) || !validInterruptionGrant(proof, observation))
    fail('interruption_authenticated_grant_required');
  return observation;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [file] = process.argv.slice(2);
  if (!file || process.argv.length !== 3) throw new Error('Expected the absolute path of the proposed successor proof');
  console.log(interruptionGrantText(readInterruptionProof(file, { preparing: true })));
}
