import assert from 'node:assert/strict';
import { choosePublication, parsePublicationPolicy, permitsPublicationEditions, publicationTermsFilename } from '../apps/web_planning/src/publication-policy.ts';
import { returnTermsFilename } from '../apps/web_planning/src/return-terms.ts';

export function checkPublicationPolicy() {
  const deadline = Date.parse('2026-05-01T09:00:00Z');
  const at = delta => new Date(deadline + delta).toISOString();
  const approved = {
    edition: { name: 'timetable.csv', digest: 'sha256:' + '1'.repeat(64) },
    fallback: { name: 'timetable.csv', digest: 'sha256:' + '2'.repeat(64) },
  };
  const terms = { profile: 'augnes.publication-terms.v1', ...approved,
    receipt_deadline: at(0), grace_until: null, not_before: null, expires_at: at(10_000) };
  const parse = (input, name = publicationTermsFilename) => parsePublicationPolicy(name, Buffer.from(JSON.stringify(input)));
  const policy = parse(terms);
  assert.ok(policy);
  const other = { name: 'labels.csv', digest: approved.edition.digest };
  const originals = [other, approved.fallback];
  const returned = [other, approved.edition];
  const select = (now, receivedAt, files, rule = policy, grant = approved) =>
    choosePublication(rule, grant, { now: deadline + now, receivedAt: receivedAt === null ? null : deadline + receivedAt, returned: files, originals });
  const current = { kind: 'returned', index: 1 }, previous = { kind: 'original', index: 1 };

  assert.equal(select(-1, null, []), null);
  assert.equal(select(0, null, []), null);
  assert.equal(select(0, 1, returned), null);
  assert.deepEqual(select(1, null, []), previous);
  assert.deepEqual(select(1, 1, returned), previous);
  assert.deepEqual(select(1, 0, [other]), previous);
  assert.deepEqual(select(0, 0, returned), current);
  assert.deepEqual(select(1, -1, returned), current);
  assert.equal(select(10_000, 0, returned), null);

  const delayed = parse({ ...terms, not_before: at(1), grace_until: at(500) });
  assert.equal(select(0, 0, returned, delayed), null);
  assert.deepEqual(select(1, 0, returned, delayed), current);
  assert.equal(select(500, 1, returned, delayed), null);
  assert.deepEqual(select(501, 1, returned, delayed), previous);
  assert.equal(select(1, null, [], policy, { ...approved, fallback: null }), null);
  assert.equal(select(1, null, [], policy, { ...approved, fallback: other }), null);
  assert.equal(select(1, null, returned), null);
  assert.equal(select(1, NaN, []), null);
  assert.equal(choosePublication(policy, approved, { now: deadline + 1, receivedAt: null, returned: [], originals: [other] }), null);

  const legacy = { profile: 'augnes.return-terms.v1', filename: approved.edition.name, sha256: null,
    receipt_deadline: at(0), publish: 'on_timely_receipt', not_before: null };
  const legacyRule = parse(legacy, returnTermsFilename);
  assert.ok(legacyRule);
  assert.equal(permitsPublicationEditions(legacyRule, approved), false);
  const returnOnly = { edition: approved.edition, fallback: null };
  assert.deepEqual(select(1, 0, returned, legacyRule, returnOnly), current);
  assert.equal(select(1, null, [], legacyRule, returnOnly), null);
  assert.equal(select(1, 0, returned, parse({ ...legacy, sha256: approved.fallback.digest }, returnTermsFilename), returnOnly), null);
  for (const publish of ['withhold', 'unspecified']) assert.equal(parse({ ...legacy, publish }, returnTermsFilename), null);
  for (const update of [
    { grace_until: at(-1) }, { expires_at: at(1), not_before: at(1) }, { receipt_deadline: '2026-02-30T00:00:00Z' },
    { fallback: { ...approved.fallback, digest: 'wrong' } }, { edition: { ...approved.edition, name: publicationTermsFilename } },
    { edition: { ...approved.edition, name: 'augnes-scenes.v1.json' } },
  ]) assert.equal(parse({ ...terms, ...update }), null);
  assert.equal(parse(terms, 'private-note.json'), null);
  assert.equal(parse(terms, returnTermsFilename), null);
  assert.equal(parsePublicationPolicy(publicationTermsFilename, Buffer.alloc(4097)), null);
}
