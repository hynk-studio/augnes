import assert from 'node:assert/strict';
import fs from 'node:fs';
import { interruptionGrantBlock, readInterruptionAuthorization, reviewBodyIsOriginal } from './local-canonical-interruption-authority.mjs';
import path from 'node:path';
import { createCanonicalTestResourceRoot, cleanupCanonicalTestResources } from './canonical-test-environment.mjs';
import {
  INTERRUPTION_SCHEMA, assertInterruptionAuthorization, interruptionGrantText, observeInterruptionAuthorization,
  readInterruptionProof, validInterruptionGrant, validInterruptionProof,
} from './local-canonical-interruption-authority.mjs';

const repo = 'hynk-studio/augnes';
const proof = { schema: INTERRUPTION_SCHEMA, kind: 'interruption_successor', pull_request: 42, branch: 'feature',
  base: 'a'.repeat(40), head: 'b'.repeat(40), tree: 'c'.repeat(40), selection_sha256: 'e'.repeat(64),
  phase_ids: ['targeted-change-validator', 'web-succession-browser'], prior_family_id: '2'.repeat(64),
  prior_number: 1, prior_attempt_id: 'first-interrupted-run', prior_reservation_sha256: '3'.repeat(64),
  prior_checkout_fingerprint: '4'.repeat(64), consumed_attempts: 1, maximum_total_attempts: 2, grant_comment_id: 101 };
const draft = { ...proof, grant_comment_id: null };
const user = { id: 93, login: 'maintainer', type: 'User' };
const issued = '2026-01-01T00:00:00Z';
const pr = { number: 42, state: 'open', base: { repo: { full_name: repo }, ref: 'main', sha: proof.base },
  head: { repo: { full_name: repo }, ref: proof.branch, sha: proof.head } };
const grant = { id: proof.grant_comment_id, user, body: interruptionGrantText(draft), created_at: issued, updated_at: issued,
  issue_url: `https://api.github.com/repos/${repo}/issues/42` };
const permission = { user, permission: 'write', role_name: 'maintain' };
const transport = (changes = {}) => ({ grant: () => grant, pullRequest: () => pr, permission: () => permission, ...changes });
const reason = code => error => error.code === code;
const observation = await observeInterruptionAuthorization(proof, transport());
assert(validInterruptionGrant(proof, observation));
assert.equal(assertInterruptionAuthorization(proof, observation), observation);
assert.throws(() => assertInterruptionAuthorization(proof, { ...observation }), reason('interruption_authenticated_grant_required'));
assert(!validInterruptionProof(draft));
assert(validInterruptionProof(draft, { preparing: true }));
assert(!validInterruptionProof({ ...proof, maximum_total_attempts: 1 }));
for (const changed of [{ head: 'd'.repeat(40) }, { prior_reservation_sha256: '5'.repeat(64) },
  { consumed_attempts: 2, maximum_total_attempts: 3 }, { selection_sha256: null }, { phase_ids: [...proof.phase_ids].reverse() }]) {
  assert.throws(() => assertInterruptionAuthorization({ ...proof, ...changed }, observation), reason('interruption_authenticated_grant_required'));
  await assert.rejects(observeInterruptionAuthorization({ ...proof, ...changed }, transport()));
}
for (const modified of [{ issue_url: `https://api.github.com/repos/${repo}/issues/41` }, { id: 100 },
  { body: 'A repeated test passed' }, { updated_at: '2026-01-02T00:00:00Z' }])
  await assert.rejects(observeInterruptionAuthorization(proof, transport({ grant: () => ({ ...grant, ...modified }) })), reason('interruption_grant_invalid'));
assert(validInterruptionGrant(proof, await observeInterruptionAuthorization(proof,
  transport({ permission: () => ({ user, permission: 'admin', role_name: 'admin' }) }))));
for (const lower of [{ permission: 'read', role_name: 'triage' }, { permission: 'write', role_name: 'write' },
  { permission: 'read', role_name: 'maintain' }])
  await assert.rejects(observeInterruptionAuthorization(proof, transport({ permission: () => ({ user, ...lower }) })), reason('interruption_grant_authority_invalid'));
await assert.rejects(observeInterruptionAuthorization(proof, transport({ pullRequest: () => ({ ...pr, head: { ...pr.head, sha: '9'.repeat(40) } }) })), reason('interruption_target_not_current'));
const owner = createCanonicalTestResourceRoot('ag-resource-test-');
try {
  const file = path.join(owner.root, 'scope.json');
  fs.writeFileSync(file, JSON.stringify(draft));
  assert.deepEqual(readInterruptionProof(file, { grantCommentId: '101' }), proof);
  assert.throws(() => readInterruptionProof(file), reason('interruption_proof_invalid'));
  fs.writeFileSync(file, JSON.stringify(proof));
  assert.throws(() => readInterruptionProof(file, { grantCommentId: '102' }), reason('interruption_grant_invalid'));
} finally {
  assert(cleanupCanonicalTestResources([owner]).every(result => result.completed));
}
const proposal = { ...proof, grant_comment_id: null };
const block = interruptionGrantBlock(proposal);
assert(!block.includes(proposal.prior_attempt_id));
const review = { id: 101, user, state: 'COMMENTED', commit_id: proof.head, submitted_at: issued,
  body: 'Review of the change.\n' + block, pull_request_url: `https://api.github.com/repos/${repo}/pulls/42` };
const reviewApi = more => transport({ review: () => review, reviewBodyIsOriginal: () => true, ...more });
const prepare = async (target, maximum) => { assert.equal(target.head.sha, proof.head); return { ...proposal, maximum_total_attempts: maximum }; };
assert.deepEqual(await readInterruptionAuthorization(42, 'comment:101', prepare, transport()), proof);
await assert.rejects(readInterruptionAuthorization(42, 'comment:101', () => ({...proposal, prior_attempt_id:'other'}), transport()));
const issuedReview = await readInterruptionAuthorization(42, 'review:101', prepare, reviewApi());
const reviewObservation = await observeInterruptionAuthorization(issuedReview, reviewApi());
assert.equal(reviewObservation.grant_id, 'review:101');
assert.equal(assertInterruptionAuthorization(issuedReview, reviewObservation), reviewObservation);
await assert.rejects(readInterruptionAuthorization(42, 'review:101', () => ({ ...proposal, prior_reservation_sha256: 'a'.repeat(64) }), reviewApi()));
for (const changed of [{ body: 'Approved.' }, { body: block + '\n' + block }, { state: 'DISMISSED' },
  { commit_id: 'd'.repeat(40) }, { pull_request_url: review.pull_request_url + '0' }]) {
  await assert.rejects(observeInterruptionAuthorization(issuedReview, reviewApi({ review: () => ({ ...review, ...changed }) })));
}
await assert.rejects(observeInterruptionAuthorization(issuedReview, reviewApi({ reviewBodyIsOriginal: () => false })));
const commentApi = transport({ grant: () => ({ ...grant, body: block + '\nOne additional run.' }) });
const issuedComment = await readInterruptionAuthorization(42, 'comment:101', prepare, commentApi);
assert.equal((await observeInterruptionAuthorization(issuedComment, commentApi)).grant_id, 'comment:101');
await assert.rejects(observeInterruptionAuthorization({ ...issuedComment, maximum_total_attempts: 3 }, commentApi));
const { FULL_PHASE_IDS } = await import('./run-local-canonical-verification.mjs');
const full = (spent = 1) => async (_pr, maximum) => ({ ...proposal, selection_sha256: null, phase_ids: [...FULL_PHASE_IDS],
  consumed_attempts: spent, maximum_total_attempts: maximum ?? spent + 1 });
const original = 'I authorize one additional full verification for PR #42 at ' + proof.head +
  '. The first attempt is spent. The cumulative limit is two.';
const via = (body, overrides = {}) => transport({ grant: () => ({ ...grant, body, ...overrides }) });
for (const body of [original, 'PR #42의 ' + proof.head + '에서 Full 검증을 1회 더 승인해. 최초 1회는 이미 소모했고, 누적 한도는 2회야.']) {
  const source = via(body);
  const value = await readInterruptionAuthorization(42, 'comment:101', full(), source);
  assert(validInterruptionGrant(value, await observeInterruptionAuthorization(value, source)));
  await assert.rejects(observeInterruptionAuthorization(value, via(body + ' ')));
  await assert.rejects(observeInterruptionAuthorization(value, via(body, { updated_at: '2026-01-02T00:00:00Z' })));
  await assert.rejects(observeInterruptionAuthorization({ ...value, phase_ids: ['unit'] }, source));
}
for (const text of ['Do not run. ' + original, '> ' + original, '"' + original + '"', 'If disk is free, ' + original,
  original + ' Stop until further notice.', original.replace('#42', '#41'), original.replace(proof.head, 'c'.repeat(40)),
  original.replace('is two', 'is one'), 'Approved.', 'I authorize one additional full verification.'])
  await assert.rejects(readInterruptionAuthorization(42, 'comment:101', full(), via(text)));
const standing = reviewApi({ review: () => ({ ...review, body: 'I authorize up to three full verification runs.' }) });
const second = await readInterruptionAuthorization(42, 'review:101', full(1), standing);
const third = await readInterruptionAuthorization(42, 'review:101', full(2), standing);
assert.notEqual(second.grant_comment_id, third.grant_comment_id);
assert.equal(second.maximum_total_attempts, 3);
assert(validInterruptionGrant(third, await observeInterruptionAuthorization(third, standing)));
await assert.rejects(readInterruptionAuthorization(42, 'review:101', full(3), standing));
await assert.rejects(observeInterruptionAuthorization({ ...second, consumed_attempts: 2 }, standing));
await assert.rejects(observeInterruptionAuthorization(second, reviewApi({ review: standing.review, reviewBodyIsOriginal: () => false })));
const single = via('Please run one more full verification for PR #42 at ' + proof.head);
assert.equal((await readInterruptionAuthorization(42, 'comment:101', full(), single)).maximum_total_attempts, 2);
const submitted = { node_id: 'PRR_abc123', body: original };
assert(reviewBodyIsOriginal(submitted, (cmd, args) => {
  assert.equal(cmd, 'gh');
  assert.deepEqual(args, ['api', 'graphql', '--hostname', 'github.com', '-f',
    'query=query($id:ID!){node(id:$id){... on PullRequestReview{id body lastEditedAt}}}', '-f', 'id=PRR_abc123']);
  return JSON.stringify({data:{node:{id:submitted.node_id,body:original,lastEditedAt:null}}});
}));
assert.equal(reviewBodyIsOriginal(submitted, () => JSON.stringify({data:{node:{id:submitted.node_id,body:original,lastEditedAt:issued}}})), false);
assert.equal(reviewBodyIsOriginal({ ...submitted, node_id: null }), false);
console.log('interruption authority: target, selection, cumulative budget and current maintainer grant verified');
