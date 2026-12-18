import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { projectOk } from './web-planning-project-checks.mjs';

// Exercise the public reader from a second, initially unlisted owner in the
// directory's disposable D1. All design material is synthetic.
export async function checkPublicProject({server,owner,otherPublication,ownerForm,createInvitations,manage,
  usePublic,usePrivate,publicBindings,publicOrigin,passed}) {
  const {session,project,saved}=owner;
  const {linked,linkOnly}=await createInvitations(owner);
  const original={name:'Stream house',purpose:'Fit a reading room above the creek.',keywords:'terrace',
    publication_id:linked.id,result_url:null};
  const source={id:'r1',kind:'document',label:'Section through the terrace',url:'https://drawings.example.org/set?edition=2#south',
    format:'PDF',version:'2',terms:'Review only',directions:'See sheet S2.'};
  const entry={title:'Terrace revision',finding:'owner_checked',date:'2026-10-08',question:'How much overhang?',work:'Shortened the slab.',
    observation:'Less shadow.',decision:'Retain a view of the creek.',limits:'Winter glare untested.',next_question:'Check winter light.',
    resources:['r1']};
  const overview={goal:'Keep the reading room bright.',background:'The banks are steep.',status:'Sketch review',
    highlight:'Kept the view.',uncertainty:'Seasonal shading.',next_question:'How much winter light reaches the desk?',
    resources:[source],history:[entry,{...entry,date:'2026-09-03',title:'First model',finding:'tentative',decision:'<em>Draft</em>',resources:[]}]};
  const edit=(revision,listing)=>manage(server,session,revision,listing);
  const get=(path,origin=server.origin,init)=>server.mf.dispatchFetch(origin+path,init);
  const read=async (path,origin)=>{
    const response=await get(path,origin);
    assert.equal(response.status,200,path);
    assert.equal(response.headers.get('set-cookie'),null);
    assert.match(response.headers.get('cache-control'),/no-store/);
    assert.match(response.headers.get('x-robots-tag'),/noindex, nofollow/);
    return response.headers.get('content-type').includes('application/json')?response.json():response.text();
  };
  const brief='/public-requests/'+linked.id;
  const other='/public-requests/'+linkOnly.id;
  const selected=await read(brief+'.json');
  assert(!selected.project);
  const form=await ownerForm(server,owner,'save');
  const preview={...original,action:'preview',result_url:'',goal:overview.goal,background:'',status:'',highlight:'',
    uncertainty:'',next_question:''};
  assert.equal((await form.submit({...preview,publication_id:otherPublication})).status,422);
  const seen=await form.submit(preview);
  assert.equal(seen.status,200);
  const previewHtml=await seen.text();
  const visitor=previewHtml.split('id="listing-preview"')[1]?.split('<form')[0];
  assert(visitor?.includes(overview.goal) && visitor.includes(selected.summary.title));
  assert(visitor.includes(original.keywords), 'the owner must see the published keywords inside the visitor preview');
  assert.deepEqual((await session.request('/api/project-listing')).data,{revision:0,listing:null});
  assert.deepEqual((await read('/public-projects.json?q=Stream')).projects,[]);

  for(const change of [
    {project_id:project.project_id},{history:[{...entry,work_id:saved.work_id}]},
    {resources:[{...source,url:'https://viewer.example.net/report?token=not-public'}]},
    {resources:[{...source,url:server.origin+'/?project='+project.project_id}]},
    {resources:[{...source,kind:'untyped'}]}, {resources:[source,source]}, {resources:[]},
    {history:[{...entry,finding:'certified'}]},{history:[{...entry,work:''}]},
    {history:[{...entry,resources:[]}]},{history:[{...entry,observation:''}]},
    {history:[{...entry,resources:['r1','r1']}]},{history:[{...entry,date:'2026-02-29'}]},
    {history:[{...entry,decision:'owner@example.test'}]},{resources:[{...source,directions:'/Users/private/notes.txt'}]},
    {history:Array(17).fill(entry)},{history:Array(16).fill({...entry,work:'x'.repeat(425),limits:'y'.repeat(425),
      decision:'z'.repeat(425),observation:'w'.repeat(425)})},
  ])assert.equal((await edit(0,{...original,overview:{...overview,...change}})).status,422);
  assert.equal((await edit(0,{...original,purpose:'x'.repeat(32_768)})).status,413);
  assert.equal((await edit(0,{...original,updated_at:'2025-01-01'})).status,422);
  const material={...original,overview};
  const published=await edit(0,material);
  assert.equal(published.status,200);
  const state=await published.json();
  assert.deepEqual(state,{revision:1,listing:material});
  assert.deepEqual(await (await edit(0,material)).json(),state);
  assert.equal((await form.submit(preview)).status,409);
  const [card]=(await read('/public-projects.json?q=stream')).projects;
  const path=card.project_url,json=card.project_json_url;
  assert.equal(path,'/public-projects/'+card.id);
  assert.equal(json,path+'.json');
  assert.equal(card.highlight,overview.highlight);
  assert(!JSON.stringify(card).includes(source.url));
  const head=await get(path,server.origin,{method:'HEAD'});
  assert.equal(head.status,200);
  assert.equal(await head.text(),'');
  assert.equal(head.headers.get('link'),`<${json}>; rel="alternate"; type="application/json"`);
  assert.equal((await get(path,server.origin,{method:'POST'})).status,405);
  assert.equal((await get(path,server.origin,{headers:{origin:'https://visitor.example.org'}})).status,403);
  assert.equal((await get(json+'?utm_source=outside')).status,404);
  assert.equal((await get(path+'?utm_source=outside')).status,200);
  assert.equal((await get('/public-projects/'+randomUUID())).status,404);
  const now=await read(json), page=await read(path);
  assert.equal(now.schema,'augnes.public-project.v1');
  assert.equal(now.updated_at,now.listed_at);
  assert.equal(now.assistant_connections,null);
  assert.deepEqual(now.resources,[source]);
  assert.deepEqual(now.history,[overview.history[1],entry]);
  assert.equal(now.open_request.checking_use,selected.summary.checking_use);
  assert.equal(now.open_request.expected_return,selected.summary.expected_return);
  assert(page.includes('&lt;em&gt;Draft&lt;/em&gt;') && !page.includes('<em>Draft</em>'));
  assert(page.includes('href="#resource-r1"') && page.includes(source.url) && page.includes('rel="canonical"'));
  for(const value of [project.project_id,project.name,saved.work_id,linkOnly.id,'recipe.txt','designated-reader@example.test'])
    assert(!page.includes(value) && !JSON.stringify(now).includes(value));
  assert(!('project' in await read(other+'.json')));
  const linkedRead=await read(brief+'.json');
  assert.deepEqual(linkedRead.source,selected.source);
  const {applicant}=linkedRead.project.return_routes;
  assert.equal(applicant.offer_and_status_url,linkedRead.intake.url);
  assert(applicant.after_approval);
  assert.deepEqual(linkedRead.project.return_routes,now.open_request.return_routes);
  assert(!linkedRead.project.return_routes.agent);
  assert.deepEqual(linkedRead.project.resources,[source]);
  const linkedPage=await get(brief);
  const linkedHtml=await linkedPage.text();
  assert(linkedHtml.includes(source.url));
  const scripts=[...linkedHtml.matchAll(/<script (data-appearance|data-reading)>([\s\S]*?)<\/script>/g)];
  assert.deepEqual(scripts.map(match=>match[1]),['data-appearance','data-reading']);
  const allowed=scripts.map(([, ,body])=>`'sha256-${createHash('sha256').update(body).digest('base64')}'`);
  const policy=linkedPage.headers.get('content-security-policy').split(';').map(s=>s.trim());
  assert.deepEqual(policy.filter(s=>s.startsWith('script-src')),['script-src '+allowed.join(' ')]);
  assert(policy.includes("default-src 'none'") && policy.includes("form-action 'none'"));
  passed('project overview: read-only preview, owner selection, material limits, public scope, ordering and direct evidence');

  await usePublic(publicBindings);
  const mirrored=await read(json,publicOrigin);
  assert.equal(mirrored.assistant_connections.json,'/assistant-connections.json');
  assert.equal(mirrored.open_request.intake.url,publicBindings.PUBLIC_PROJECT_REQUEST_ORIGIN+'/apply/'+linked.id);
  assert.equal((await read(brief+'.json',publicOrigin)).project.project_json_url,json);
  await usePublic({...publicBindings,PUBLIC_RECIPIENT_ORIGIN:publicOrigin,PUBLIC_RECIPIENT_LEGACY_ORIGIN:new URL(source.url).origin});
  const hidden=await read(json,publicOrigin);
  assert.deepEqual(hidden.resources,[]);
  assert.deepEqual(hidden.history.at(-1).resources,[]);
  assert.equal(hidden.history.at(-1).finding,'owner_checked');
  assert(!(await read(path,publicOrigin)).includes(source.url));
  assert(!JSON.stringify(await read(brief+'.json',publicOrigin)).includes(source.url));
  await usePublic({...publicBindings,PUBLIC_PROJECT_DIRECTORY_MODE:''});
  assert([401,403,404].includes((await get(path,publicOrigin)).status));
  await usePrivate();
  const legacyEdit=await edit(1,{...original,name:'Stream house study'});
  assert.deepEqual((await legacyEdit.json()).listing.overview,overview);
  assert.equal((await read(json)).revision,2);
  const changed={...original,publication_id:linkOnly.id,overview:{...overview,resources:[{...source,url:'https://drawings.example.org/v3'}]}};
  assert.equal((await edit(2,changed)).status,200);
  assert(!('project' in await read(brief+'.json')));
  assert.equal((await read(other+'.json')).project.project_url,path);
  assert(!JSON.stringify(await read(json)).includes(source.url));
  assert(!((await read(other)).includes(source.url)));
  await projectOk(session,'/api/work/'+saved.work_id+'/public-requests/revoke',{publication_id:linkOnly.id});
  const tombstone=await read(other+'.json');
  assert.equal(tombstone.status,'withdrawn');
  assert(!('project' in tombstone));
  const kept=await read(json);
  assert.equal(kept.open_request,null);
  assert.deepEqual(kept.resources,changed.overview.resources);
  assert.equal((await edit(3,{...original,overview:null})).status,200);
  assert.deepEqual((await read(json)).resources,[]);
  assert.equal((await edit(4,null)).status,200);
  assert.equal((await get(path)).status,404);
  assert.equal((await get(json)).status,404);
  const unlinked=await read(brief+'.json');
  assert(!unlinked.project && unlinked.intake);
  assert.equal((await edit(5,{...original,publication_id:null})).status,200);
  assert.equal((await read(json)).project_url,path);
  assert.equal((await read(json)).open_request,null);
  assert.equal((await edit(6,null)).status,200);
  passed('project overview: paired ingress, reclassified links, legacy edits, relinking, independent withdrawals and republication');
}
