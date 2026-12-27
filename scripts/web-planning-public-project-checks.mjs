import { dictionaries } from '../apps/web_planning/src/web-language-packs.ts';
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
    resources:[source],history:[{...entry,request_focus:true},{...entry,date:'2026-09-03',title:'First model',finding:'tentative',decision:'<em>Draft</em>',resources:[]}]};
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
    uncertainty:'',next_question:'',request_history:'1',history_request:linked.id,
    'history.1.title':entry.title,'history.1.date':'','history.1.work':entry.work,'history.1.question':'',
    'history.1.observation':'','history.1.decision':'','history.1.limits':'','history.1.next_question':''};
  assert.equal((await form.submit({...preview,publication_id:otherPublication})).status,422);
  const seen=await form.submit(preview);
  assert.equal(seen.status,200);
  const previewHtml=await seen.text();
  const visitor=previewHtml.split('id="listing-preview"')[1]?.split('<form')[0];
  assert(!visitor.includes('fold-recorded'), 'a preview with no decision must not imply one');
  assert(visitor?.includes(overview.goal) && visitor.includes(selected.summary.title));
  assert(visitor.includes('href="#review-'+linked.id+'"') && visitor.includes('For this request'));
  assert(previewHtml.includes('<option value="1" selected>1 · '+entry.title));
  assert(visitor.includes(original.keywords), 'the owner must see the published keywords inside the visitor preview');
  assert.deepEqual((await session.request('/api/project-listing')).data,{revision:0,listing:null});
  assert.deepEqual((await read('/public-projects.json?q=Stream')).projects,[]);

  for(const change of [
    {project_id:project.project_id},{history:[{...entry,work_id:saved.work_id}]},
    {resources:[{...source,url:'https://viewer.example.net/report?token=not-public'}]},
    {resources:[{...source,url:server.origin+'/?project='+project.project_id}]},
    {resources:[{...source,kind:'untyped'}]}, {resources:[source,source]}, {resources:[]},
    {history:[{...entry,request_focus:false}]},{history:[overview.history[0],overview.history[0]]},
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
  const id='review-'+linked.id, url=path+'#'+id;
  assert.deepEqual(now.related_history,{id,position:2,title:entry.title,url,resource_ids:['r1']});
  assert(now.next_actions.some(a=>a.action==='review_history_entry' && a.url===url));
  for (const kind of ['source','question','prior']) assert(page.includes('fold-mark fold-'+kind), kind);
  assert(page.includes('href="'+url+'"') && page.includes('id="'+id+'"'));
  assert(page.includes('<details open id="step-2"') && page.includes('For this request'));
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
  assert.deepEqual(linkedRead.project.related_history,now.related_history);
  const review=path+'/v/1/review/'+linked.id, reviewJson=review+'.json';
  assert.deepEqual(linkedRead.project.review,{url:review,json_url:reviewJson,entry});
  assert.deepEqual(now.next_actions.find(a=>a.action==='read_question_evidence'),
    {action:'read_question_evidence',url:review,json_url:reviewJson});
  assert(page.includes('href="'+review+'"'));
  const exact=await read(reviewJson), reading=await read(review);
  assert.equal(exact.schema,'augnes.question-evidence.v1');
  assert.equal(exact.url,review);
  assert.equal(exact.json_url,reviewJson);
  assert.equal(exact.project.revision,now.revision);
  assert.deepEqual(exact.project.related_history,now.related_history);
  assert.equal(exact.request.publication_fingerprint,selected.source.publication_fingerprint);
  assert.equal(exact.request.request_json_url,brief+'.json');
  assert.deepEqual(exact.entry,entry);
  assert.deepEqual(exact.resources,[source]);
  assert(reading.includes('href="'+reviewJson+'"') && reading.includes('href="'+brief+'#request-terms"'));
  const evidenceHead=await get(review,server.origin,{method:'HEAD'});
  assert.equal(await evidenceHead.text(),'');
  assert.equal(evidenceHead.headers.get('link'),`<${reviewJson}>; rel="alternate"; type="application/json"`);
  assert.equal((await get(reviewJson,server.origin,{method:'POST'})).status,405);
  for(const mismatch of [review.replace(linked.id,linkOnly.id),reviewJson.replace('/v/1/','/v/2/'),
    reviewJson.replace(card.id,randomUUID()),review+'?edition=1']) {
    const denied=await get(mismatch);
    assert.equal(denied.status,404);
    assert(!(await denied.text()).includes(entry.limits));
  }
  assert.deepEqual(linkedRead.project.return_routes,now.open_request.return_routes);
  assert(!linkedRead.project.return_routes.agent);
  assert.deepEqual(linkedRead.project.resources,[source]);
  const linkedPage=await get(brief);
  const linkedHtml=await linkedPage.text();
  assert(linkedHtml.includes(source.url) && linkedHtml.includes('href="'+url+'"'));
  assert(linkedHtml.includes('href="'+review+'"'));
  for(const html of [linkedHtml,reading]) {
    const selectedEntry=html.split('id="selected-entry"')[1].split('</section>')[0];
    for (const kind of ['prior','recorded','question']) assert(selectedEntry.includes('fold-mark fold-'+kind),kind);
    for(const text of [entry.question,entry.work,entry.observation,entry.decision,entry.limits,entry.next_question,
      'href="#resource-r1"','id="resource-r1"',source.terms,source.url])assert(html.includes(text),text);
  }
  for(const text of ['First model','Draft',linkOnly.id,project.project_id,'recipe.txt','designated-reader@example.test'])
    for(const output of [reading,JSON.stringify(exact),linkedHtml,JSON.stringify(linkedRead)])assert(!output.includes(text),text);
  for(const text of ['My participation application','Check my application','Open my recipient grant','Send return'])
    assert(applicant.after_approval.includes(text) && page.includes(text) && linkedHtml.includes(text));
  for (const html of [page,linkedHtml,reading]) {
    assert(html.includes('data-surface="participate"'));
    for (const {integrity} of dictionaries.participate.packs.values()) assert(html.includes(integrity));
  }
  const scripts=[...linkedHtml.matchAll(/<script (data-appearance|data-reading)>([\s\S]*?)<\/script>/g)];
  assert.deepEqual(scripts.map(match=>match[1]),['data-appearance','data-reading']);
  const allowed=scripts.map(([, ,body])=>`'sha256-${createHash('sha256').update(body).digest('base64')}'`);
  const policy=linkedPage.headers.get('content-security-policy').split(';').map(s=>s.trim());
  assert.deepEqual(policy.filter(s=>s.startsWith('script-src')),['script-src '+allowed[0]+dictionaries.participate.policy+' '+allowed[1]]);
  assert(policy.includes("default-src 'none'") && policy.includes("form-action 'none'"));
  passed('question evidence: same selected entry on brief and revision, exact source and public scope, read-only routes');
  passed('project overview: read-only preview, owner selection, material limits, public scope, ordering and direct evidence');

  await usePublic(publicBindings);
  const mirrored=await read(json,publicOrigin);
  assert.equal(mirrored.assistant_connections.json,'/assistant-connections.json');
  assert.equal(mirrored.open_request.intake.url,publicBindings.PUBLIC_PROJECT_REQUEST_ORIGIN+'/apply/'+linked.id);
  assert.deepEqual((await read(reviewJson,publicOrigin)).entry,entry);
  assert.equal((await read(brief+'.json',publicOrigin)).project.project_json_url,json);
  const grant={id:card.id,revision:1};
  const searchBindings={...publicBindings,PUBLIC_RECIPIENT_ORIGIN:publicOrigin,PUBLIC_SEARCH_ORIGIN:publicOrigin,
    PUBLIC_SEARCH_PROJECTS:JSON.stringify([grant])};
  const sitemap=async()=> (await get('/sitemap.xml',publicOrigin)).text();
  const robots=async(route,method='GET')=>(await get(route,publicOrigin,{method})).headers.get('x-robots-tag');
  await usePublic(searchBindings);
  for(const method of ['GET','HEAD'])assert.equal(await robots(path,method),'index, follow');
  const approvedMap=await sitemap();
  assert(approvedMap.includes('<loc>'+publicOrigin+path+'</loc>'));
  for(const value of [linked.id,linkOnly.id,project.project_id,saved.work_id,source.url,original.name])
    assert(!approvedMap.includes(value));
  for(const route of [json,brief,review,reviewJson,other,path+'?utm_source=friend','/public-projects','/explore?q=stream'])
    for(const method of ['GET','HEAD'])assert.equal(await robots(route,method),'noindex, nofollow',route);
  const others=(await read('/public-projects.json',publicOrigin)).projects.filter(item=>item.id!==card.id);
  assert(others.length);
  assert.equal(await robots('/explore'),'noindex, nofollow');
  assert(!approvedMap.includes('<loc>'+publicOrigin+'/explore</loc>'));
  for(const item of others)assert(!approvedMap.includes(item.id));
  const all=[grant,...others.map(({id,revision})=>({id,revision}))];
  await usePublic({...searchBindings,PUBLIC_SEARCH_PROJECTS:JSON.stringify(all)});
  assert.equal(await robots('/explore'),'index, follow');
  assert((await sitemap()).includes('<loc>'+publicOrigin+'/explore</loc>'));
  for(const invalid of ['broken',JSON.stringify([grant,grant]),JSON.stringify([{...grant,revision:'1'}]),
      `[{"id":"${card.id}","revision":2,"revision":1}]`]) {
    await usePublic({...searchBindings,PUBLIC_SEARCH_PROJECTS:invalid});
    assert.equal(await robots(path),'noindex, nofollow');
    assert(!(await sitemap()).includes(path));
  }
  await usePublic({...publicBindings,PUBLIC_RECIPIENT_ORIGIN:publicOrigin,PUBLIC_RECIPIENT_LEGACY_ORIGIN:new URL(source.url).origin});
  const hidden=await read(json,publicOrigin);
  assert.deepEqual(hidden.resources,[]);
  assert.deepEqual(hidden.related_history.resource_ids,[]);
  assert.deepEqual(hidden.history.at(-1).resources,[]);
  assert.equal(hidden.history.at(-1).finding,'owner_checked');
  assert(!(await read(path,publicOrigin)).includes(source.url));
  assert(!JSON.stringify(await read(brief+'.json',publicOrigin)).includes(source.url));
  const filtered=await read(reviewJson,publicOrigin);
  assert.deepEqual(filtered.entry.resources,[]);
  assert.deepEqual(filtered.resources,[]);
  for(const output of [JSON.stringify(filtered),await read(review,publicOrigin),await read(brief,publicOrigin)])
    for(const text of [source.url,source.label,source.directions,'#resource-r1'])assert(!output.includes(text));
  await usePublic({...publicBindings,PUBLIC_PROJECT_DIRECTORY_MODE:''});
  assert([401,403,404].includes((await get(path,publicOrigin)).status));
  await usePrivate();
  const legacyEdit=await edit(1,{...original,name:'Stream house study'});
  assert.deepEqual((await legacyEdit.json()).listing.overview,overview);
  assert.equal((await get(review)).status,404);
  assert.equal((await get(reviewJson)).status,404);
  const updated=(await read(brief+'.json')).project.review;
  assert.equal(updated.url,review.replace('/v/1/','/v/2/'));
  assert.equal((await read(updated.json_url)).project.revision,2);
  assert.equal((await read(json)).revision,2);
  await usePublic(searchBindings);
  assert.equal(await robots(path),'noindex, nofollow');
  assert(!(await sitemap()).includes(path));
  await usePrivate();
  const relinked=await edit(2,{...original,publication_id:linkOnly.id});
  assert.equal((await relinked.json()).listing.overview.history[0].request_focus,undefined);
  assert(!('related_history' in await read(json)));
  assert.equal((await get(updated.url)).status,404);
  assert(!('review' in (await read(other+'.json')).project));
  assert.equal((await get(path+'/v/3/review/'+linkOnly.id)).status,404);
  const chosen={...overview.history[1],limits:'',date:'',observation:'Only one sample.'};
  const changed={...original,publication_id:linkOnly.id,overview:{...overview,history:[{...chosen,request_focus:true},entry],
    resources:[{...source,url:'https://drawings.example.org/v3'}]}};
  assert.equal((await edit(3,changed)).status,200);
  assert(!('project' in await read(brief+'.json')));
  assert.equal((await read(other+'.json')).project.project_url,path);
  const next=(await read(other+'.json')).project.review;
  const replacement=await read(next.json_url), changedReading=await read(next.url);
  assert.deepEqual(replacement.entry,chosen);
  assert.deepEqual(replacement.resources,[]);
  assert(changedReading.includes('&lt;em&gt;Draft&lt;/em&gt;') && !changedReading.includes('<em>Draft</em>'));
  for(const output of [JSON.stringify(replacement),changedReading])
    for(const text of [source.label,entry.limits,entry.observation,entry.title])assert(!output.includes(text),text);
  assert(!JSON.stringify(await read(json)).includes(source.url));
  assert(!((await read(other)).includes(source.url)));
  await projectOk(session,linkOnly.intake,{operation_id:randomUUID(),expected_version:1,enabled:false});
  assert.equal((await get(next.json_url)).status,404);
  assert(!('project' in await read(other+'.json')));
  await projectOk(session,linkOnly.intake,{operation_id:randomUUID(),expected_version:2,enabled:true});
  assert.deepEqual((await read(next.json_url)).entry,chosen);
  await projectOk(session,'/api/work/'+saved.work_id+'/public-requests/revoke',{publication_id:linkOnly.id});
  const tombstone=await read(other+'.json');
  assert.equal(tombstone.status,'withdrawn');
  assert.equal((await get(next.json_url)).status,404);
  assert.equal((await get(next.url)).status,404);
  passed('question evidence: paired visibility, removed links, listing revision, relink without focus, withdrawal and unrelated sources');
  assert(!('project' in tombstone));
  const kept=await read(json);
  assert.equal(kept.open_request,null);
  assert(!('related_history' in kept) && !JSON.stringify(kept).includes('request_focus'));
  assert(!JSON.stringify(kept).includes(linkOnly.id) && !(await read(path)).includes('For this request'));
  assert.deepEqual(kept.resources,changed.overview.resources);
  assert.equal((await edit(4,{...original,overview:null})).status,200);
  assert.deepEqual((await read(json)).resources,[]);
  assert.equal((await edit(5,null)).status,200);
  assert.equal((await get(path)).status,404);
  assert.equal((await get(json)).status,404);
  const unlinked=await read(brief+'.json');
  assert(!unlinked.project && unlinked.intake);
  assert.equal((await edit(6,{...original,publication_id:null})).status,200);
  assert.equal((await read(json)).project_url,path);
  assert.equal((await read(json)).open_request,null);
  assert.equal((await edit(7,null)).status,200);
  const app={...source,kind:'app',label:'Play the two clips and write a handoff',url:'https://review.example.org/'};
  const demo={...material,result_url:app.url,overview:{...overview,resources:[app]}};
  assert.equal((await edit(8,demo)).status,200);
  await usePublic(publicBindings);
  const referral='/explore?ref=producthunt&utm_source=producthunt&q=stream';
  const featured=await read(referral,publicOrigin);
  const play=featured.indexOf(`class="action-link" href="${app.url}" rel="noreferrer">${app.label}`);
  const history=featured.indexOf(`href="${path}#history"`);
  const request=featured.indexOf(`href="${brief}"`);
  assert(play>0 && history>play && request>history);
  assert.equal(featured,await read('/explore?q=stream',publicOrigin));
  assert(!featured.includes('Open public result'));
  const questions=await read('/explore?open=1&q=stream',publicOrigin);
  assert(questions.includes(`class="action-link" href="${brief}"`) && !questions.includes(app.label));
  const exploreCard=(await read('/explore.json?q=stream',publicOrigin)).directory.projects[0];
  assert.deepEqual(exploreCard,(await read('/public-projects.json?q=stream',publicOrigin)).projects[0]);
  assert(!('appAction' in exploreCard));
  await usePrivate();
  assert.equal((await edit(9,null)).status,200);
  assert(!(await read('/explore?q=stream')).includes(app.url));
  await usePublic({...searchBindings,PUBLIC_SEARCH_PROJECTS:JSON.stringify([{...grant,revision:9}])});
  assert(!(await sitemap()).includes(path));
  assert.equal((await get(path,publicOrigin)).status,404);
  await usePrivate();
  passed('discovery: exact approved revision, mixed catalog, invalid grants, mutation and withdrawal');
  passed('Explore: public app before history and request, unchanged open questions and JSON, withdrawal removes the app');
  passed('project overview: paired ingress, reclassified links, legacy edits, relinking, independent withdrawals and republication');
}
