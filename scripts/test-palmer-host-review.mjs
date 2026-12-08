import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {preparePalmerEvidence,buildPalmerHostReview} from '../apps/web_planning/src/palmer-host-review.mjs';
import {prepareProjectReview,readProjectReview,validateEvidenceReview} from '../apps/web_planning/src/evidence-review-contract.mjs';

const csv = await readFile(new URL('../apps/web_planning/src/agentic-review-data.csv.txt',import.meta.url));
const pooled = ['all-birds','recorded-sex'];
const grouped = ['adelie-female','adelie-male','chinstrap-female','chinstrap-male','gentoo-female','gentoo-male'];
const assessments = [
  {id:'pooled-trend',assessment:'retain',evidence:pooled},
  {id:'within-group-trend',assessment:'revise',evidence:grouped},
];
const prepared = await preparePalmerEvidence(csv);

test('preparation reads the pinned CSV and exposes two questions and eight measurements without answers',async()=>{
  assert.deepEqual(Object.keys(prepared).sort(),['claims','method_revision','next_question','recheck_when','rows','source','study']);
  assert.deepEqual(prepared.source,{revision:'8957207b78d6ccd1b4654a9dd9c9041b657478ab',sha256:'f204db2c753b0937caac3cb35258562c14f073e4bbc76be24b4c51ce22767a93'});
  assert.equal(prepared.method_revision,'palmer-ols.v1');
  assert.deepEqual(prepared.claims.map(claim=>Object.keys(claim).sort()),[['id','text'],['id','text']]);
  assert.deepEqual(prepared.rows.map(row=>[row.id,row.n,row.slope]),[
    ['all-birds',342,-191.64],['recorded-sex',333,-193.01],['adelie-female',73,113.39],['adelie-male',73,54.31],
    ['chinstrap-female',34,142.95],['chinstrap-male',34,164.31],['gentoo-female',58,193.82],['gentoo-male',61,107.11],
  ]);
  assert(prepared.rows.every(row=>row.unit==='g/mm' && Object.keys(row).length===5));
  const copy=Buffer.from(csv);
  const alreadyStarted=preparePalmerEvidence(copy);
  copy[0]=0;
  assert.deepEqual(await alreadyStarted,prepared);
  await assert.rejects(preparePalmerEvidence(copy),/published edition/);
});

test('all four configured hosts produce one canonical record from verified host judgments',async()=>{
  for(const host of ['codex','pi','chatgpt','other']){
    const shuffled=structuredClone(assessments).reverse();
    for(const claim of shuffled)claim.evidence.reverse();
    const review=buildPalmerHostReview(JSON.parse(JSON.stringify(prepared)),host,shuffled);
    assert.deepEqual(review,buildPalmerHostReview(prepared,host,assessments));
    assert.deepEqual(validateEvidenceReview(JSON.parse(JSON.stringify(review))),review);
    assert.equal(review.format,'augnes_evidence_review.v2');
    assert.equal(review.method,'host_review');assert.equal(review.reviewer,null);
    assert.deepEqual(review.inference,{kind:'host',host});
    assert.deepEqual(review.claims.map(({id,disposition,evidence_ids})=>({id,assessment:disposition,evidence:evidence_ids})),assessments);
    assert.equal(review.claims[0].after,prepared.claims[0].text);
    assert.match(review.claims[1].after,/six species and sex groups in the same 333 birds/);
  }
  const review=buildPalmerHostReview(prepared,'pi',assessments);
  const raw=JSON.stringify(review,null,2)+'\n', id='12345678-1234-4234-9234-123456789012';
  const attachment=await prepareProjectReview(new TextEncoder().encode(raw),
    {workspace_id:id,project_id:id,work_id:id,revision:5,fingerprint:'sha256:'+'f'.repeat(64)});
  assert(attachment.text.endsWith(raw));
  assert.deepEqual((await readProjectReview(attachment.name,attachment.text)).review,review);
});

test('forged or incomplete evidence, answers and portable host provenance are rejected',()=>{
  for(const change of [e=>e.source.revision='new',e=>e.source.sha256='0'.repeat(64),e=>e.source.url='elsewhere',
    e=>e.method_revision='other.v1',e=>e.rows.pop(),e=>e.rows[1]=e.rows[0],e=>e.rows[0].slope--,
    e=>e.rows[2].n++,e=>e.rows[0].label='other',e=>e.rows[0].unit='kg/mm',e=>e.claims.pop(),
    e=>e.claims[0].text='another question',e=>e.free_text='not accepted']){
    const value=structuredClone(prepared);change(value);
    assert.throws(()=>buildPalmerHostReview(value,'codex',assessments),/Palmer evidence/);
  }
  for(const change of [c=>c.pop(),c=>c.push(c[0]),c=>c[1]=c[0],c=>c[0].assessment='revise',
    c=>c[0].evidence.pop(),c=>c[0].evidence[1]=c[0].evidence[0],c=>c[1].evidence[0]='invented',
    c=>c[0].reason='unsigned prose',c=>c[0].model='guessed']){
    const value=structuredClone(assessments);change(value);
    assert.throws(()=>buildPalmerHostReview(prepared,'codex',value),/both published claims/);
  }
  for(const host of ['Codex','unknown',{},undefined])assert.throws(()=>buildPalmerHostReview(prepared,host,assessments),/host/);
  const review=buildPalmerHostReview(prepared,'chatgpt',assessments);
  for(const change of [r=>r.inference.host='invented',r=>r.inference.model='guessed',r=>r.inference.origin='https://site.example',
    r=>r.reviewer={network:'https://site.example/reviewer'},r=>r.method='augnes_review',r=>delete r.method_revision,
    r=>r.claims[0].before='third-party text',r=>r.claims[1].after='unverified conclusion',r=>r.claims.pop(),
    r=>r.evidence.pop(),r=>r.evidence[0].slope=-300,r=>r.evidence[1]=r.evidence[0],r=>r.next_question='other',
    r=>r.approved=true,r=>r.unit='kg/mm']){
    const value=structuredClone(review);change(value);
    assert.throws(()=>validateEvidenceReview(value),/Invalid research review/);
  }
});
