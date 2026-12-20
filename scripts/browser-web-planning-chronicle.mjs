import assert from 'node:assert/strict';

// Use the six saved Cedar Hall revisions from the returned-file journey.
// The late answer to request 3 must keep its original basis at revision 2.
export async function checkWorkChronicle(c,wait,requests){
  const state=()=>c.eval("JSON.stringify([location.href,inputEpoch,dirty,work,saved.fingerprint,$('goal').value,returnEdited])");
  const before=await state(),start=requests.length;
  const press=selector=>c.eval(`document.querySelector(${JSON.stringify('#work-chronicle '+selector)}).click()`);
  const snapshot=()=>c.eval("JSON.parse($('work-chronicle').querySelector('.ch-agent pre').textContent)");
  await c.eval("$('open-chronicle').click()");
  await wait(()=>c.eval("!!document.querySelector('#work-chronicle [data-mark=\"6\"]')"),'saved events');
  await press('.ch-views button:nth-child(2)');
  assert.deepEqual(await c.eval("Array.from(document.querySelectorAll('.ch-route button'),b=>b.dataset.step)"),['2','3','6']);
  assert.equal(await c.eval("document.querySelector('.ch-compare select').value"),'2');
  const diff=await c.eval("document.querySelector('.ch-diff').innerText");
  assert.match(diff,/32 guest places/);
  assert.match(diff,/Room limit 24/);

  await press('#chronicle-actions button:last-child');
  await press('[data-step="3"]');
  const request=await snapshot();
  assert.equal(request.selected.revision,3);
  assert.equal(request.through.revision,6);
  assert.equal(request.referenced_by[0].revision,6);
  await press('[data-tick="3"]');
  const past=await snapshot();
  assert.deepEqual(past.referenced_by,[]);
  assert.equal(past.through.revision,3);
  await press('#chronicle-actions button:first-child');
  assert.doesNotMatch(await c.eval("$('work-chronicle').textContent"),/Late plan|Room limit 24|loading door|Venue update/);
  assert.equal(await c.eval("document.querySelectorAll('.ch-results button').length"),3);
  await press('#chronicle-close');
  assert.equal(await c.eval("$('chronicle-content').childElementCount+$('chronicle-actions').childElementCount"),0);
  assert.equal(await state(),before);
  assert.deepEqual(requests.slice(start).filter(r=>r.method!=='GET'&&!r.path.endsWith('/capacity')).map(r=>r.path),[]);
  assert.equal(requests.slice(start).filter(r=>r.path.endsWith('/history')).length,1);

  // Model-only fixtures. Identical clocks do not merge saves. A comparison
  // retained by a later edit or request must not become another decision.
  const outcome=await c.eval(`(async()=>{
    const {chronicleModel}=await import('/work-chronicle.mjs');
    const rows=Array.from({length:128},(_,i)=>({work_id:'one',revision:i+1,fingerprint:'f'+(i+1),
      predecessor:i?'f'+i:null,recorded_at:'2026-10-01T12:00:00.000Z',definition:{goal:'Edit'},sources:[]}));
    const ref=n=>({work_id:'one',revision:n,fingerprint:'f'+n});
    const review={target:ref(1),source:{...ref(1),work_id:'another'},rationale:'One comparison'};
    for(const r of rows.slice(1))r.relations={materials:[],review};
    rows[3].exchange={kind:'request',message:'Next question'};
    rows[4].exchange={kind:'return',basis:{...ref(4),fingerprint:'mismatch'},message:'Not the same snapshot',
      contributor:{principal_ref:'participant'}};
    rows[5].return_use={returned:ref(5),request:ref(4),request_basis:ref(3),source_head:ref(5),
      contributor:{principal_ref:'supplier'},decision:'adapted',rationale:'Keep the limit'};
    rows[6].return_reassessment={use:ref(6),previous:null,evidence:{ref:ref(5),source_head:ref(6)},decision:'retained'};
    const model=chronicleModel(rows.at(-1),rows);
    const events=model.read(128,128).visible;
    const refused=action=>{try{action();return false;}catch{return true;}};
    const wrongProject=structuredClone(rows);
    wrongProject[1].project_id='unrelated';
    return {count:events.length,comparisons:events.filter(e=>e.comparison).map(e=>e.n),
      title:events[3].title,foreign:events[1].links[0].target,mismatched:events[4].links[0].target,
      ownPath:model.read(7,7).path.map(e=>e.n),later:model.read(6,6).following.length,
      supplier:events[5].attribution.material_contributor,participant:events[4].attribution.return_contributor,
      outside:refused(()=>model.read(4,5)),mixed:refused(()=>chronicleModel(rows.at(-1),wrongProject)),
      stale:refused(()=>chronicleModel(rows.at(-2),rows))};
  })()`);
  assert.deepEqual(outcome,{count:128,comparisons:[2],title:'Next question',foreign:null,mismatched:null,
    ownPath:[5,6,7],later:0,supplier:'supplier',participant:'participant',outside:true,mixed:true,stale:true});
}
