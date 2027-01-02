import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {calculateFits,calculateSpeciesPairs,checkScopeAction,compareClaims,readPublicFits,samplePlot} from '../apps/web_planning/src/agentic-review-data.mjs';
import {buildPalmerHostReview,evidenceRecord,localMethodRevision,nextQuestion,recheckWhen,sourceHash,sourceRevision,study} from '../apps/web_planning/src/palmer-review-basis.mjs';
import {EVIDENCE_REVIEW_FORMAT,PERSONAL_EVIDENCE_REVIEW_FORMAT,prepareProjectReview,readProjectReview,validateEvidenceReview} from '../apps/web_planning/src/evidence-review-contract.mjs';
import {assess,checkOriginal,confirmProposal,makeHandoff,questions,supportsFollowup,verifyHandoff} from '../apps/web_planning/src/palmer-followup.mjs';

const bytes = await readFile(new URL('../apps/web_planning/src/agentic-review-data.csv.txt',import.meta.url));
const packet = await calculateFits(bytes);
const original = {
  format:EVIDENCE_REVIEW_FORMAT,study,method:'augnes_review',method_revision:localMethodRevision,
  source:{revision:sourceRevision,sha256:sourceHash},unit:'g/mm',reviewer:null,
  claims:compareClaims(packet).slice(0,1),evidence:packet.rows.map(({id,n,slope}) => ({id,n,slope})),
  next_question:nextQuestion,recheck_when:recheckWhen,
};
const read = async () => new Response(bytes);
const run = args => checkScopeAction.run(args,{readSiteResource:read},packet);

test('the three paired fits pool both sexes and use the recorded-sex cohort only',async () => {
  assert.deepEqual((await calculateSpeciesPairs(bytes)).map(row => [row.id,row.n,row.slope]),[
    ['without-adelie',187,-199.82],['without-chinstrap',265,-201.91],['without-gentoo',214,214.45],
  ]);
  const changed = Buffer.from(bytes);
  changed[changed.length-3]++;
  await assert.rejects(calculateSpeciesPairs(changed),/published edition/);
});

test('the four views use verified birds and never add coordinates to the review', async () => {
  const result = await checkScopeAction.run({operation:'compare_pairs'},{},packet);
  const other = await calculateFits(bytes);
  const original = JSON.stringify([packet,result]);
  const samples = [packet.rows.find(item => item.id === 'recorded-sex'),...result.rows];
  assert.deepEqual(samples.map(row => row.n),[333,187,265,214]);
  for (const row of samples) {
    assert.equal(samplePlot(other,row),undefined);
    assert.equal(samplePlot(packet,structuredClone(row)),undefined);
    const {points,ends:[a,b]} = samplePlot(packet,row);
    assert.equal(points.length,row.n);
    assert.equal(Number(((b.y-a.y)/(b.x-a.x)).toFixed(2)),row.slope);
    const omitted = row.id.split('-')[1];
    assert(!points.some(point => point.species.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase() === omitted));
    const first = points[0].x;
    points[0].x = 0;
    assert.equal(samplePlot(packet,row).points[0].x,first);
  }
  assert.equal(JSON.stringify([packet,result]),original);
});

test('only the original verified packet shares its cohort across independent pair fits',async () => {
  let reads = 0;
  const source = Buffer.from(bytes);
  const context = {readSiteResource:() => { reads++; return new Response(source); }};
  const verified = await readPublicFits({},context);
  const before = JSON.stringify(verified);
  const pairs = basis => checkScopeAction.run({operation:'compare_pairs'},context,basis);
  const first = await pairs(verified);
  source[source.length-3]++;
  first.rows[0].slope = 0;
  assert.deepEqual((await pairs(verified)).rows,await calculateSpeciesPairs(bytes));
  assert.equal(reads,1);
  assert.equal(JSON.stringify(verified),before);
  assert.deepEqual(Object.keys(verified).sort(),['claims','rows','source_sha256','study']);

  // Deserialized packets and standalone tools must independently check the edition.
  await assert.rejects(pairs(JSON.parse(before)),/published edition/);
  await assert.rejects(pairs(),/published edition/);
  assert.equal(reads,3);
  assert.deepEqual((await checkScopeAction.run({operation:'compare_pairs'},{readSiteResource:read})).rows,
    await calculateSpeciesPairs(bytes));
});

test('reuse, additional measurements and an open question preserve the inherited selection',async () => {
  const before = JSON.stringify(original);
  const expected = {
    'species-pairs':['compare_pairs','revise',['without-adelie','without-chinstrap','without-gentoo']],
    'missing-labels':['reuse_pooled','retain',['all-birds','recorded-sex']],
    'new-region':['request_region','unresolved',[]],
  };
  checkOriginal(original,packet);
  for (const q of questions) {
    let reads = 0;
    const result = await checkScopeAction.run({operation:q.operation},{readSiteResource:() => { reads++; return read(); }},packet);
    const d = assess(q,result);
    assert.equal(reads,0);
    assert.deepEqual([d.operation,d.assessment,d.evidence_ids],expected[q.id]);
    const proposal = {claims:[{id:q.id,assessment:d.assessment,evidence:d.evidence_ids.slice().reverse()}]};
    confirmProposal(proposal,d);
    const invalid = structuredClone(proposal);
    invalid.claims[0].evidence.push('invented');
    assert.throws(() => confirmProposal(invalid,d));
    const file = await makeHandoff(original,d,null);
    assert.deepEqual((await verifyHandoff(JSON.parse(JSON.stringify(file)),packet,run)).decision,d);
    assert.deepEqual(validateEvidenceReview(file.original),original);
  }
  assert.equal(JSON.stringify(original),before);
});

test('a project carries either review without dropping the successor or relabelling the chosen revision',async () => {
  const basis = {workspace_id:randomUUID(),project_id:randomUUID(),work_id:randomUUID(),revision:1,fingerprint:'sha256:'+'b'.repeat(64)};
  const load = async (...args) => {
    assert.deepEqual(args,[]);
    return {verifyHandoff,packet,run};
  };
  const offline = async () => { throw new Error('no measurements'); };
  const plain = await prepareProjectReview(Buffer.from(JSON.stringify(original)),basis,offline);
  assert.deepEqual((await readProjectReview(plain.name,plain.text,offline)).review,original);
  for (const q of questions) {
    const result = await run({operation:q.operation});
    const decision = assess(q,result);
    const file = await makeHandoff(original,decision,null);
    const raw = JSON.stringify(file,null,2).replaceAll('\n','\r\n')+'\r\n';
    const input = Buffer.from(raw);
    const prepared = await prepareProjectReview(input,basis,load);
    const restored = await readProjectReview(prepared.name,prepared.text,load);
    assert.deepEqual(restored.review,original);
    assert.deepEqual(restored.followup,{decision,rows:result.rows,reviewer:null,raw});
    await assert.rejects(prepareProjectReview(input,basis),/verification unavailable/);
    await assert.rejects(readProjectReview(prepared.name,prepared.text,offline),/no measurements/);
    const later = await prepareProjectReview(input,{...basis,revision:2},load);
    assert.notEqual(later.name,prepared.name);
    await assert.rejects(readProjectReview(prepared.name,later.text,load),/attachment identity/);
    file.decision.evidence_ids.push('uncited');
    await assert.rejects(prepareProjectReview(Buffer.from(JSON.stringify(file)),basis,load),/does not match/);
  }
});

test('personal and host review versions preserve the original method and attribution on reopening',async () => {
  const q = questions.find(item => item.id === 'missing-labels');
  const decision = assess(q,await run({operation:q.operation}));
  const host = buildPalmerHostReview(evidenceRecord(packet.rows),'codex',
    compareClaims(packet).map(({id,disposition,evidence_ids}) => ({id,assessment:disposition,evidence:evidence_ids})));
  const personal = {...original,format:PERSONAL_EVIDENCE_REVIEW_FORMAT,method_revision:'a'.repeat(64),
    reviewer:{network:'https://example.test/agentic/augnes_review',sha256:'a'.repeat(64)},
    inference:{kind:'direct',origin:'https://models.example.test',model:'fixture-model'}};
  for (const review of [host,personal]) {
    const file = await makeHandoff(review,decision,null);
    assert.deepEqual(file.original,review);
    assert.deepEqual((await verifyHandoff(file,packet,run)).decision,decision);
    assert.equal(supportsFollowup({...review,method_revision:'wrong'}),false);
  }
});

test('altering a judgment, citation, original selection, method or sample prevents verified reopening',async () => {
  const q = questions.find(item => item.id === 'species-pairs');
  const file = await makeHandoff(original,assess(q,await run({operation:q.operation})),null);
  for (const edit of [
    f => f.original.source.sha256 = 'b'.repeat(64),
    f => f.original.method_revision = 'different',
    f => f.original.claims = compareClaims(packet),
    f => f.original.evidence[0].n--,
    f => f.decision.rows[2].slope *= -1,
    f => f.decision.assessment = 'retain',
    f => f.decision.next_question = 'Changed question',
    f => f.decision.evidence_ids.pop(),
    f => f.reviewer = {route:'other',method_revision:'wrong'},
    f => f.extra = true,
  ]) {
    const edited = structuredClone(file);
    edit(edited);
    await assert.rejects(verifyHandoff(edited,packet,run));
  }
  assert.equal(supportsFollowup({...original,next_question:'Unverified question'}),false);
  assert.throws(() => assess(q,{operation:'reuse_pooled',rows:[]}));
});
