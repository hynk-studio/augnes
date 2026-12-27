import { dictionaries } from '../apps/web_planning/src/web-language-packs.ts';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { headBinding, hash } from '../apps/web_planning/src/contract.ts';
import { buildCloudflarePlanning } from './build-web-planning.mjs';
import { accessSimulation } from './web-planning-local-runtime.mjs';
import { projectInput, projectOk, projectSession } from './web-planning-project-checks.mjs';

const clientId='client_recipientfixture', publicOrigin='https://recipient.example.test';
const issuer='https://api.workos.com/';
const sessionName='__Host-augnes-recipient';
const cookiePair=header=>header.split(';')[0];
export { clientId as fixtureClientId, issuer as fixtureIssuer, fixtureProvider };
function fixtureProvider(knownUsers = []) {
  const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});
  const jwk={...publicKey.export({format:'jwk'}),alg:'RS256',kid:'fixture',use:'sig'};
  const codes=new Map(),refreshes=new Map(),userIds=new Map(knownUsers),calls=[];
  function tokens(person,expired) {
    const now=Math.floor(Date.now()/1000);
    const payload={iss:issuer,sub:person.id,sid:person.sid,auth_time:now-60,iat:now-60,exp:now+(expired?-20:300)};
    const encode=object=>Buffer.from(JSON.stringify(object)).toString('base64url');
    const unsigned=encode({alg:'RS256',kid:jwk.kid})+'.'+encode(payload);
    const refresh=randomUUID();refreshes.set(refresh,person);
    return {user:{object:'user',id:person.id,email:person.email,email_verified:person.verified,
      created_at:'2025-01-01T00:00:00Z',updated_at:'2025-01-01T00:00:00Z'},authentication_method:'MagicAuth',
      access_token:unsigned+'.'+sign('RSA-SHA256',Buffer.from(unsigned),privateKey).toString('base64url'),refresh_token:refresh};
  }
  const provider={calls, codeExchangeCount:0, issue(challenge,email,{verified=true,expire=false,ended=false}={}) {
    const code=randomUUID();
    const identity=email.toLowerCase();
    if(!userIds.has(identity))userIds.set(identity,'user_'+randomUUID());
    codes.set(code,{challenge,person:{email,verified,expire,ended,id:userIds.get(identity),sid:'session_'+randomUUID()}});
    return code;
  },async fetch(request) {
    const url=new URL(request.url);calls.push(request.method+' '+url.pathname);
    assert.equal(url.origin,'https://api.workos.com');
    if(url.pathname==='/sso/jwks/'+clientId && request.method==='GET')return Response.json({keys:[jwk]});
    assert.equal(url.pathname,'/user_management/authenticate');assert.equal(request.method,'POST');
    const body=await request.json();assert.equal(body.client_id,clientId);
    assert.equal(body.client_secret,undefined);
    if(body.grant_type==='refresh_token'){
      const person=refreshes.get(body.refresh_token);refreshes.delete(body.refresh_token);
      return person && !person.ended?Response.json(tokens(person,false)):Response.json({error:'invalid_grant'},{status:400});
    }
    assert.equal(body.grant_type,'authorization_code');
    provider.codeExchangeCount++;
    const entry=codes.get(body.code);codes.delete(body.code);
    if(!entry || createHash('sha256').update(body.code_verifier).digest('base64url')!==entry.challenge)
      return Response.json({error:'invalid_grant'},{status:400});
    return Response.json(tokens(entry.person,entry.person.expire));
  }};
  return provider;
}
export async function checkRecipientSignIn({server,root,passed}) {
  const artifact=path.join(root,'recipient-artifact');
  await buildCloudflarePlanning(artifact,{recipient:true});
  const script=await readFile(path.join(artifact,'worker.js'),'utf8');
  const config=JSON.parse(await readFile(path.join(artifact,'wrangler.json'),'utf8'));
  assert.equal(config.name,'web-augnes-recipient');assert.equal(config.workers_dev,false);assert.equal(config.routes,undefined);
  const recipient='new-recipient@example.test', provider=fixtureProvider();
  const privateBindings={...server.env,PROJECT_ENTRY_MODE:'admitted-private-v1',PROJECT_ADMITTED_EMAILS:'[]',
    PUBLIC_SUCCESSION_MODE:'verified-email-home-v1',PUBLIC_RECIPIENT_ORIGIN:publicOrigin};
  const publicBindings={...privateBindings,APP_ORIGIN:publicOrigin,WORKOS_CLIENT_ID:clientId,WORKOS_ISSUER:issuer,WORKOS_COOKIE_PASSWORD:randomUUID()+randomUUID()};
  const privateWorker=()=>server.setOptions({script:server.code,access:accessSimulation,bindings:privateBindings});
  const publicWorker=()=>server.setOptions({script,access:undefined,bindings:publicBindings,outboundService:req=>provider.fetch(req)});
  const getAt=(origin,route,cookie='',init={})=>server.mf.dispatchFetch(origin+route,{redirect:'manual',...init,
    headers:{...(cookie?{cookie}:{}),...init.headers}});
  const get=(route,cookie='',init={})=>getAt(publicOrigin,route,cookie,init);
  const post=(route,cookie='')=>get(route,cookie,{method:'POST',headers:{origin:publicOrigin}});
  async function begin(next='/',origin=publicOrigin) {
    const r=await getAt(origin,'/auth/login?next='+encodeURIComponent(next),'',{method:'POST',headers:{origin}});
    assert.equal(r.status,303);const location=new URL(r.headers.get('location'));
    assert.equal(location.origin,'https://api.workos.com');assert.equal(location.searchParams.get('provider'),'authkit');
    assert.equal(location.searchParams.get('client_id'),clientId);
    assert.equal(location.searchParams.get('redirect_uri'),origin+'/auth/callback');assert.equal(location.searchParams.get('code_challenge_method'),'S256');
    const [set]=r.headers.getSetCookie();assert.match(set,/^__Host-wos-auth-verifier-/);
    for(const flag of ['Path=/','Secure','HttpOnly','SameSite=Lax'])assert(set.includes(flag));
    assert.doesNotMatch(set,/;\s*Domain=/i);
    return {origin,cookie:cookiePair(set),state:location.searchParams.get('state'),challenge:location.searchParams.get('code_challenge')};
  }
  const callback=(flow,code,cookie=flow.cookie)=>getAt(flow.origin,'/auth/callback?'+new URLSearchParams({state:flow.state,code}),cookie);
  async function signedIn(email,options={},next='/',origin=publicOrigin) {
    const flow=await begin(next,origin);const r=await callback(flow,provider.issue(flow.challenge,email,options));
    assert.equal(r.status,303);assert.equal(r.headers.get('location'),next);
    const cookies=r.headers.getSetCookie();
    const marker=cookies.find(value=>value.startsWith('__Host-augnes_workspace_'));
    assert.equal(Boolean(marker),next!=='/');
    assert.equal(cookies.length,marker?3:2);
    assert(cookies.some(value=>value.startsWith(flow.cookie.split('=')[0]+'=;') && value.includes('Max-Age=0')));
    const session=cookies.find(value=>value.startsWith(sessionName+'='));
    for(const flag of ['Path=/','HttpOnly','Secure','SameSite=Lax'])assert(session.includes(flag));
    assert.doesNotMatch(session,/;\s*Domain=/i);
    assert(!session.includes(email));
    return [session,marker].filter(Boolean).map(cookiePair).join('; ');
  }
  await publicWorker();
  const countWorkspaces=async()=>(await server.db.prepare('SELECT count(*) n FROM web_planning_workspace').first()).n;
  const before=await countWorkspaces();
  const home=await get('/'),homeHtml=await home.text();
  assert.match(homeHtml,/Sign in with email/);
  // Require exactly the scripts bound to each reader. Only unfiltered
  // recipient Explore needs the separate local result preview and copy.
  const [initializer, source] = homeHtml.match(/<script data-appearance>([^]*?)<\/script>/);
  const digest = createHash('sha256').update(source).digest();
  const assetPath = '/assets/augnes/appearance-' + digest.toString('hex').slice(0,16) + '.js';
  const appearance = `<script src="${assetPath}"></script>`;
  const onlyReaderScripts = (response, html, surface, ...scripts) => {
    const policy = response.headers.get('content-security-policy').split(';').map(d => d.trim());
    assert(policy.includes("default-src 'none'"));
    assert(html.includes(`id="site-copy" data-surface="${surface}"`));
    const allowed = dictionaries[surface].policy;
    const hashes = scripts.map(script => " 'sha256-" + script.digest.toString('base64') + "'").join('');
    assert.deepEqual(policy.filter(d => d.startsWith('script-src')),
      ["script-src 'sha256-" + digest.toString('base64') + "'" + allowed + hashes]);
    assert(html.includes(initializer));
    let rest = html.replace(initializer,'');
    for (const {inline} of scripts) {
      assert(rest.includes(inline));
      rest = rest.replace(inline,'');
    }
    assert.doesNotMatch(rest, /<script\b/i);
  };
  const intro = await readFile(new URL('../apps/web_planning/src/public-intro.js.txt',import.meta.url),'utf8');
  onlyReaderScripts(home, homeHtml, 'home', {inline:`<script data-intro>${intro}</script>`, digest:createHash('sha256').update(intro).digest()});
  assert.doesNotMatch(home.headers.get('content-security-policy'),/connect-src/);
  for (const path of ['/projects','/account/overview','/auth/logout','/auth/callback?error=access_denied']) {
    const prompt = await get(path);
    assert.equal(prompt.status, path.startsWith('/auth/callback') ? 400 : 200);
    onlyReaderScripts(prompt, await prompt.text(), 'account');
  }
  const icon = '/favicon.ico';
  assert(homeHtml.includes(`rel="icon" href="${icon}"`));
  const mark = await get(icon);
  assert.equal(mark.status,200);
  assert.equal(mark.headers.get('content-type'),'image/x-icon');
  assert.equal(mark.headers.get('set-cookie'),null);
  const ico = Buffer.from(await mark.arrayBuffer());
  assert.equal(ico.readUInt16LE(2),1);
  const sizes = Array.from({length:ico.readUInt16LE(4)}, (_,i) => {
    const entry = i * 16 + 6;
    assert.equal(ico[entry],ico[entry+1]);
    const start = ico.readUInt32LE(entry + 12);
    assert(start + ico.readUInt32LE(entry + 8) <= ico.length);
    assert.equal(ico.readUInt32BE(start + 16), ico[entry]);
    assert.equal(ico.readUInt32BE(start + 20), ico[entry]);
    return ico[entry];
  });
  assert(sizes.includes(16) && sizes.includes(32));
  const headIcon = await get(icon,'',{method:'HEAD'});
  assert.equal(headIcon.status,200);
  assert.equal(await headIcon.text(),'');
  assert.equal((await get(icon+'?x=1')).status,404);
  assert.equal((await post(icon)).status,405);
  assert.equal((await get(icon,'',{headers:{origin:'https://elsewhere.example'}})).status,403);
  const asset = await get(assetPath);
  assert.equal(asset.status,200);
  assert.match(asset.headers.get('content-type'), /^text\/javascript/);
  assert.equal(asset.headers.get('set-cookie'),null);
  assert.equal(await asset.text(),source);
  assert.equal((await get(assetPath+'?skin=ink')).status,404);
  assert.equal((await post(assetPath)).status,405);
  const alternate=home.headers.get('link')?.match(/^<([^>]+)>; rel="alternate"; type="application\/json"$/)?.[1];
  assert(alternate && homeHtml.includes(`rel="alternate" type="application/json" href="${alternate}"`));
  const index=await get(alternate);
  assert.equal(index.status,200);assert.equal(index.headers.get('set-cookie'),null);
  assert.equal(index.headers.get('link'),'</explore.json>; rel="search"; type="application/json"');
  const publicEntry=await index.json();
  assert.equal(publicEntry.access,'public_read');assert.equal(publicEntry.directory,null);assert.equal(publicEntry.requester_enrollment,null);
  assert.equal(publicEntry.private_work.url,'/#private-work');
  const draft = publicEntry.news_watch;
  assert(homeHtml.includes(`href="${draft.html}"`));
  assert(homeHtml.includes(`href="${draft.template_url}" download="${draft.filename}"`));
  const editor = await get(draft.html);
  assert.equal(editor.status, 200);
  assert.equal(editor.headers.get('set-cookie'), null);
  const editorHtml = await editor.text();
  assert(editorHtml.includes(`href="${draft.template_url}" download="${draft.filename}"`));
  assert.equal(draft.continue_in_project.url, publicEntry.private_work.url);
  assert(editorHtml.includes(`href="${draft.continue_in_project.url}"`));
  assert(editorHtml.includes(`href="${draft.continue_in_project.guide_url}"`));
  const blank = await get(draft.template_url);
  assert.equal(blank.status, 200);
  assert.match(blank.headers.get('content-type'), /^text\/markdown/);
  assert.equal(blank.headers.get('content-disposition'), `attachment; filename="${draft.filename}"`);
  assert.equal(await blank.text(), draft.markdown);
  assert.equal([...draft.markdown.matchAll(/^## .+\n\n\[.+\]$/gm)].length, 3);
  for (const route of [draft.html, draft.template_url]) {
    const head = await get(route, '', {method:'HEAD'});
    assert.equal(head.status, 200);
    assert.equal(await head.text(), '');
    assert.equal((await post(route)).status, 405);
  }
  // Reading, starting a check and resuming a review are distinct targets.
  const cases=[...homeHtml.matchAll(/href="(\/research\/[^"?#]+)"/g)].map(match=>match[1]);
  assert(cases.length>1 && new Set(cases).size===cases.length);
  const featured=publicEntry.featured_example.url;
  for (const hash of ['#review-study','#resume-review']) assert(homeHtml.includes(`href="${featured}${hash}"`));
  assert.deepEqual([featured,...publicEntry.examples.map(item=>item.url).filter(path=>path!==featured)],cases);
  for(const item of publicEntry.examples)assert(homeHtml.includes(item.question) && homeHtml.includes(item.subject));
  const explore=await get('/explore'),exploreHtml=await explore.text();
  const [inline, reading] = exploreHtml.match(/<script data-reading>([^]*?)<\/script>/);
  const navigation = {inline, digest:createHash('sha256').update(reading).digest()};
  const copy = await readFile(new URL('../apps/web_planning/src/public-result.js.txt',import.meta.url),'utf8');
  const exercises = await readFile(new URL('../apps/web_planning/src/public-lounge.js.txt',import.meta.url),'utf8');
  const client = `(() => {\n  'use strict';\n${copy}\n${exercises}\n})();`;
  const lounge = {inline:`<script>${client}</script>`, digest:createHash('sha256').update(client).digest()};
  onlyReaderScripts(explore, exploreHtml, 'explore', navigation, lounge);
  assert.doesNotMatch(explore.headers.get('content-security-policy'),/connect-src/);
  const filtered = await get('/explore?q=neuron');
  assert.equal(filtered.status,200);
  onlyReaderScripts(filtered, await filtered.text(), 'explore', navigation);
  // Empty filtered results retain search navigation without the Lounge client.
  const empty = await get('/explore?open=1');
  assert.equal(empty.status,200);
  assert.equal(empty.headers.get('content-security-policy'),filtered.headers.get('content-security-policy'));
  onlyReaderScripts(empty, await empty.text(), 'explore', navigation);
  const readingPath = '/assets/augnes/reading-' + navigation.digest.toString('hex').slice(0,16) + '.js';
  const readingScript = `<script src="${readingPath}"></script>`;
  const readingAsset = await get(readingPath);
  assert.equal(readingAsset.status,200);
  assert.equal(readingAsset.headers.get('set-cookie'),null);
  assert.equal(await readingAsset.text(),reading);
  assert.equal((await get(readingPath+'?q=x')).status,404);
  assert.equal((await post(readingPath)).status,405);
  assert.equal(explore.status,200);assert.equal(explore.headers.get('set-cookie'),null);
  assert.equal(explore.headers.get('link'),'</explore.json>; rel="alternate"; type="application/json"');
  assert.equal((await get('/explore','',{method:'HEAD'})).status,200);
  assert.equal((await post('/explore')).status,405);
  // The verified reader remembers routes even on sites without a directory.
  const exploreMarkup = exploreHtml.replace(inline, '');
  assert(!exploreMarkup.includes('/public-projects'));
  assert(exploreMarkup.includes('href="'+alternate+'"'));
  const exploreIndex = await get('/explore.json');
  assert.equal(exploreIndex.status,200);
  const catalogue = await exploreIndex.json();
  assert.equal(catalogue.directory,null);
  assert.equal(catalogue.project_overview,null);
  assert.equal(catalogue.search.open_requests_template,null);
  assert(exploreHtml.includes('<a href="/projects">Workspace</a>'));
  for(const path of cases)assert(exploreHtml.includes('href="'+path+'"'));
  const searched=await (await get('/explore.json?q=neuron')).json();
  assert.deepEqual(searched.studies.map(study=>study.url),['/research/stories260k']);
  assert.equal(searched.directory,null);
  assert.deepEqual((await (await get('/explore.json?open=1')).json()).studies,[]);
  assert.equal(await (await get(alternate,'',{method:'HEAD'})).text(),'');
  assert.equal((await post(alternate)).status,405);
  for(const path of cases) {
    const publicCase=await get(path),caseHtml=await publicCase.text();
    assert.equal(publicCase.status,200);
    assert.equal(publicCase.headers.get('set-cookie'),null);
    assert.equal(publicCase.headers.get('referrer-policy'),'no-referrer');
    const reviewModule = '<script type="module" src="/agentic/review-ui.js"></script>';
    const interactive = path === publicEntry.evidence_review.study;
    if (interactive) {
      assert(caseHtml.includes(reviewModule) && caseHtml.includes(appearance) && caseHtml.includes(readingScript));
      assert.match(publicCase.headers.get('content-security-policy'), /(?:^|;\s*)script-src 'self'(?:;|$)/);
    } else onlyReaderScripts(publicCase,caseHtml,'nav',navigation);
    let rest = interactive ? caseHtml.replace(reviewModule, '').replace(appearance, '').replace(readingScript,'')
      : caseHtml.replace(initializer, '').replace(inline,'');
    if (interactive) {
      // The native close control in Palmer's successor dialog has no
      // destination or inputs. Keep rejecting every submitting form.
      const close = rest.match(/<dialog id="successor"[^>]*>(?:(?!<\/dialog>)[\s\S])*?(<form method="dialog"><button type="submit">[^<]+<\/button><\/form>)/);
      assert(close);
      rest = rest.replace(close[1],'');
    }
    assert.doesNotMatch(rest, /<script\b|<form\b|csrf-token/i, path);
    assert.equal(await (await get(path,sessionName+'=invalid')).text(),caseHtml);
    // Only the public agent manifest entry document supports discovery
    // with a caller Origin. It still grants no browser CORS or session.
    const discovery = await get(path,'',{headers:{origin:'https://elsewhere.example'}});
    assert.equal(discovery.status,interactive ? 200 : 403,path);
    assert.equal(discovery.headers.get('access-control-allow-origin'),null);
    assert.equal(discovery.headers.get('set-cookie'),null);
    if (interactive) assert.equal(await discovery.text(),caseHtml);
    const head=await get(path,'',{method:'HEAD'});
    assert.equal(head.status,200);assert.equal(await head.text(),'');
  }
  const [casePath]=cases;
  assert.equal((await get('/research/'+randomUUID())).status,401);
  const unsupported=await post(casePath);
  assert.equal(unsupported.status,405);assert.equal(unsupported.headers.get('allow'),'GET, HEAD');
  assert.equal((await get(casePath+'?project='+server.env.PROJECT_ID)).status,401);
  assert(!(await (await get('/continue/'+randomUUID())).text()).includes(casePath));
  assert.equal((await get('/continue/'+randomUUID())).headers.get('link'),null);
  assert(!(await (await get('/auth/callback?error=access_denied')).text()).includes(casePath));
  assert.equal(provider.calls.length,0);
  assert.equal(home.headers.get('referrer-policy'),'same-origin','the sign-in form must send its Origin on POST');
  assert.equal((await get('/auth/style.css')).status,200);
  assert.equal((await get('/api/shared-work','',{headers:{'Cf-Access-Authenticated-User-Email':recipient,'oai-authenticated-user-email':recipient}})).status,401);
  assert.equal((await get('/auth/login','',{method:'POST',headers:{origin:'https://elsewhere.example'}})).status,403);
  assert.equal((await post('/auth/login?next=https://elsewhere.example')).status,400);
  const pending=await begin(), code=provider.issue(pending.challenge,recipient);
  assert.equal((await callback(pending,code,'')).status,400);
  assert.equal((await callback({...pending,state:pending.state+'x'},code)).status,400);
  assert.equal(provider.calls.length,0,'a callback without its matching verifier never exchanges a code');
  const priorSession=await signedIn(recipient), unverified=await begin();
  const refused=await callback(unverified,provider.issue(unverified.challenge,recipient,{verified:false}),priorSession+'; '+unverified.cookie);
  assert.equal(refused.status,403);
  const sessionChanges=refused.headers.getSetCookie().filter(value=>value.startsWith(sessionName+'='));
  assert.equal(sessionChanges.length,1);
  assert(sessionChanges[0].includes('Max-Age=0'), 'a refused identity clears the previous session');
  assert.match(await refused.text(), /Start a new sign-in/);
  const session=await signedIn(recipient.toUpperCase());
  const first=await get('/',session);assert.equal(first.status,200);assert.match(await first.text(),/No work has been shared/);
  assert.deepEqual(await (await get('/api/shared-work',session)).json(),{items:[],next:null});
  assert.equal(await countWorkspaces(),before);
  const publicOwner=await signedIn(server.env.OWNER_EMAIL);
  assert.doesNotMatch(await (await get('/projects',publicOwner)).text(),/Create a project|csrf-token/);
  for(const route of ['/api/projects','/?project='+server.env.PROJECT_ID,'/api/works','/public-requests/'+randomUUID(),'/apply/'+randomUUID()])
    assert.equal((await get(route,publicOwner)).status,404,route);
  assert.equal((await post('/api/projects',publicOwner)).status,404);
  passed('public recipient: browser-bound PKCE, verified email, empty home, no owner or operator capabilities');

  await privateWorker();
  const created=await projectOk(await projectSession(server,'A'),'/api/projects',projectInput('A')),project=created.project;
  const owner=await projectSession(server,'A',project),grants='/api/work/'+project.continuation_work_id+'/continuation';
  const grant=await projectOk(owner,grants+'/create',{grant_id:randomUUID(),recipient,expected:headBinding(created.saved),
    obligation:'Confirm the date',expires:Date.now()+3600000,max_updates:2,confirm:'share-this-work-history'});
  const page='/continue/'+grant.id,api='/api/continuation/'+grant.id;
  assert.equal(grant.link,publicOrigin+page);
  await publicWorker();
  const shared=await (await get('/api/shared-work',session)).json();assert.deepEqual(shared.items.map(item=>item.work_id),[created.saved.work_id]);
  assert.deepEqual(await (await get('/api/shared-work',publicOwner)).json(),{items:[],next:null});
  assert.equal((await get(api,publicOwner)).status,403);
  const reentered=await signedIn(recipient,{},page);
  const entry=await get(page,reentered),csrf=(await entry.text()).match(/name="csrf-token" content="([^"]+)"/)[1];
  const cookies=reentered+'; '+cookiePair(entry.headers.get('set-cookie'));
  const report={workspace_id:project.workspace_id,project_id:project.project_id,request_key:randomUUID(),expected:headBinding(created.saved),
    report:'Confirmed the date by email.',next_action:'Send the notice.'};
  const write=await get(api+'/save',cookies,{method:'POST',headers:{origin:publicOrigin,'x-web-planning-project':project.project_id,
    'x-csrf-token':csrf,'content-type':'application/json'},body:JSON.stringify(report)});
  const saved=await write.json();assert.equal(write.status,200,JSON.stringify(saved));
  assert.equal(saved.saved.continuation.principal_ref,hash(recipient));
  assert.equal((await (await get(api,session)).json()).saved.fingerprint,saved.saved.fingerprint);

  const refreshable=await signedIn(recipient,{expire:true});
  const beforeRefresh=provider.codeExchangeCount;
  const renewed=await get('/api/shared-work',refreshable);
  assert.equal(provider.codeExchangeCount,beforeRefresh,'refreshing a session uses no authorization code');
  assert.equal(renewed.status,200);const rotated=renewed.headers.getSetCookie().find(v=>v.startsWith(sessionName+'='));
  assert(rotated && cookiePair(rotated)!==refreshable);assert.equal((await get(api,cookiePair(rotated))).status,200);
  const expired=await signedIn(recipient,{expire:true,ended:true});
  assert.equal((await get(api,expired)).status,401);assert.match(await (await get('/',expired)).text(),/Sign in with email/);
  const fresh=await signedIn(recipient);assert.equal((await get(api,fresh)).status,200);
  const logout=await post('/auth/logout',fresh);assert.equal(logout.status,303);
  const logoutURL=new URL(logout.headers.get('location'));assert.equal(logoutURL.origin,'https://api.workos.com');
  assert.equal(logoutURL.searchParams.get('return_to'),publicOrigin+'/');assert(logout.headers.getSetCookie()[0].includes('Max-Age=0'));
  await privateWorker();await projectOk(owner,grants+'/revoke',{grant_id:grant.id});
  await publicWorker();assert.deepEqual(await (await get('/api/shared-work',session)).json(),{items:[],next:null});
  assert.equal((await get(api,session)).status,403);
  assert.match(await (await get('/',reentered)).text(),/<h1>Your workspace<\/h1>/);
  passed('public recipient: private owner shares an existing work, recipient saves and reopens it, session refresh/expiry and re-entry, logout and revocation');

  await privateWorker();
  const request={grant_id:randomUUID(),recipient,expected:headBinding(saved.saved),obligation:'Read the confirmed date',
    expires:Date.now()+3600000,max_updates:0,confirm:'share-this-work-history'};
  const readGrant=await projectOk(owner,grants+'/create',request),readApi='/api/continuation/'+readGrant.id;
  assert.equal(readGrant.role,'read-work-v1');
  assert.deepEqual(await projectOk(owner,grants+'/create',request),readGrant);
  assert.equal((await owner.request(grants+'/create',{...request,max_updates:1})).status,409);
  await publicWorker();
  assert.deepEqual((await (await get('/api/shared-work',session)).json()).items.map(i=>i.grant_id),[readGrant.id]);
  assert.equal((await get(readApi,publicOwner)).status,403);
  const readEntry=await get('/continue/'+readGrant.id,session),html=await readEntry.text();
  assert.equal(readEntry.status,200);assert.match(html,/name="continuation-mode" content="read-only"/);
  assert.doesNotMatch(html,/id="update-form"/);
  const readContext=await (await get(readApi,session)).json();
  assert.equal(readContext.role,'read-work-v1');assert.equal(readContext.remaining_updates,0);
  assert.deepEqual(readContext.history,[created.saved,saved.saved]);
  const readCookies=session+'; '+cookiePair(readEntry.headers.get('set-cookie'));
  const denied=await get(readApi+'/save',readCookies,{method:'POST',headers:{origin:publicOrigin,
    'x-csrf-token':html.match(/name="csrf-token" content="([^"]+)"/)[1],'x-web-planning-project':project.project_id,
    'content-type':'application/json'},body:JSON.stringify({...report,expected:headBinding(saved.saved),request_key:randomUUID()})});
  assert.equal(denied.status,403);assert.equal((await denied.json()).error,'continuation_read_only');
  assert.deepEqual(await (await get(readApi,session)).json(),readContext);
  await privateWorker();await projectOk(owner,grants+'/revoke',{grant_id:readGrant.id});
  await publicWorker();assert.deepEqual(await (await get('/api/shared-work',session)).json(),{items:[],next:null});
  assert.equal((await get(readApi,session)).status,403);
  passed('read-only public sharing: scoped discovery, complete history and no edit form; authenticated save refused without changing a revision, unrelated email and revoked grants denied');
  await checkRecipientOriginMigration({server,script,publicBindings,provider,getAt,begin,callback,signedIn});
  passed('recipient domain migration: both public origins, host-bound sign-in and pending legacy callback, working old session and rejected third origins');
}

async function checkRecipientOriginMigration({server,script,publicBindings,provider,getAt,begin,callback,signedIn}) {
  const primary='https://augnes.com', legacy='https://augnes-recipient-1712.hynk1240.workers.dev';
  const settings={...publicBindings,APP_ORIGIN:primary,PUBLIC_RECIPIENT_ORIGIN:primary,PUBLIC_PROJECT_REQUEST_ORIGIN:primary,
    PUBLIC_REQUEST_MODE:'selected-public-request-v1',REQUEST_APPLICATION_MODE:'verified-email-applicant-v1',
    PUBLIC_PROJECT_DIRECTORY_MODE:'owner-listed-v1',PARTICIPATION_MODE:'verified-recipient-v1',
    PUBLIC_BETA_MODE:'capped-email-v1',BETA_ENROLLMENT:'paused',BETA_AUTHOR_LIMIT:'10'};
  const configure=overrides=>server.setOptions({script,access:undefined,bindings:{...settings,...overrides},outboundService:r=>provider.fetch(r)});
  await configure({APP_ORIGIN:legacy,PUBLIC_RECIPIENT_ORIGIN:legacy,PUBLIC_PROJECT_REQUEST_ORIGIN:legacy});
  const oldSession=await signedIn('existing-reader@example.test',{},'/projects',legacy);
  const pending=await begin('/projects',legacy);
  assert.equal((await getAt(primary,'/')).status,403);
  await configure({PUBLIC_RECIPIENT_LEGACY_ORIGIN:legacy});
  assert.equal((await getAt(legacy,'/api/shared-work',oldSession)).status,200);
  const completed=await callback(pending,provider.issue(pending.challenge,'existing-reader@example.test'));
  assert.equal(completed.status,303);
  assert.equal(completed.headers.get('location'),'/projects');
  const application='/apply/'+randomUUID();
  for(const origin of [primary,legacy]){
    const home=await getAt(origin,'/');
    assert.equal(home.status,200);
    assert.match(home.headers.get('Link'),/<\/public-entry\.json>/);
    const entry=await (await getAt(origin,'/public-entry.json')).json();
    assert.equal(entry.access,'public_read');
    const search=await (await getAt(origin,'/explore.json?q=neuron')).json();
    assert.deepEqual(search.studies.map(study=>study.url),['/research/stories260k']);
    const manifest=await (await getAt(origin,'/agentic/agent-manifest.json')).json();
    assert.equal(manifest.llm_router.base_url,origin+'/agentic/inference/v1');
    const applicant=await getAt(origin,application);
    assert.equal(applicant.status,200);
    assert((await applicant.text()).includes('/auth/login?next='+encodeURIComponent(application)));
    const session=await signedIn('returning-reader@example.test',{},'/projects',origin);
    assert.equal((await getAt(origin,'/api/shared-work',session)).status,200);
    const logout=await getAt(origin,'/auth/logout',session,{method:'POST',headers:{origin}});
    assert.equal(new URL(logout.headers.get('location')).searchParams.get('return_to'),origin+'/');
    const other=origin===primary?legacy:primary;
    assert.equal((await getAt(origin,'/auth/login','',{method:'POST',headers:{origin:other}})).status,403);
    assert.equal((await getAt(origin,'/public-entry.json','',{headers:{origin:other}})).status,403);
  }
  assert.equal((await getAt('https://unlisted.example','/','',{headers:{'x-forwarded-host':'augnes.com'}})).status,403);
  for(const overrides of [
    {PUBLIC_RECIPIENT_LEGACY_ORIGIN:legacy+'/'}, {PUBLIC_RECIPIENT_LEGACY_ORIGIN:legacy+'/path'},
    {PUBLIC_RECIPIENT_LEGACY_ORIGIN:'https://*.workers.dev'}, {PUBLIC_RECIPIENT_LEGACY_ORIGIN:legacy.replace('https:','http:')},
    {PUBLIC_RECIPIENT_LEGACY_ORIGIN:legacy,PUBLIC_RECIPIENT_ORIGIN:'https://other.example'},
    {PUBLIC_RECIPIENT_LEGACY_ORIGIN:legacy,PUBLIC_PROJECT_REQUEST_ORIGIN:'https://other.example'},
    {PUBLIC_RECIPIENT_LEGACY_ORIGIN:legacy,REQUEST_APPLICATION_MODE:'verified-applicant-v1',PUBLIC_PROJECT_REQUEST_ORIGIN:legacy},
  ]){
    await configure(overrides);
    assert.equal((await getAt(legacy,'/')).status,403);
    assert.equal((await getAt(primary,'/public-entry.json')).status,200);
  }
}
