import assert from 'node:assert/strict';
import { advancedClock } from './web-planning-history-checks.mjs';
import { authorizeApplicant } from '../apps/web_planning/src/access.ts';
import { APPLICATION_LIMITS, submitApplication } from '../apps/web_planning/src/request-applications.ts';

// The original recipient exercises return/check/use in the surrounding journey.
// This applicant receives a different, deliberately selected ordinary grant.
export async function browserApplications({publisher,visitor,newContext,local,management,link,grant,click,set,settled,wait,navigate,barrier,checks}) {
  const origin = local.origin, publication = link.split('/').at(-1);
  const applicationUrl = origin + '/apply/' + publication;
  const ownerApi = '/api/work/' + management.split('/').at(-1) + '/public-requests/' + publication + '/applications';
  const row = `document.querySelector('#publications a[href="' + new URL(${JSON.stringify(link)}).href + '"]').parentElement`;
  const selected = action => row + '.querySelector(' + JSON.stringify('[data-action="' + action + '"]') + ')';
  async function action(tab, name) { await tab.eval(selected(name) + '.click()'); await settled(tab); }
  async function signIn(session, existing) {
    const tab = existing ?? await newContext();
    await tab.send('Network.setCookie',{name:'web_planning_local',value:session,url:origin,httpOnly:true,sameSite:'Strict'});
    return tab;
  }
  async function applicantPage(tab) {
    await navigate(tab, applicationUrl);
    await wait(() => tab.eval("typeof current !== 'undefined' && !!current && !busy"), 'applicant status read');
  }
  async function openGrant(tab) {
    await tab.eval("document.getElementById('grant-link').click()");
    await wait(() => tab.eval("typeof state !== 'undefined' && !!state && !busy"), 'ordinary approved recipient page');
  }
  await action(publisher,'review-applications');
  await action(publisher,'toggle-intake');
  await navigate(visitor,link + '.json');
  const published=JSON.parse(await visitor.eval('document.body.innerText'));
  assert.equal(published.intake.schema,'augnes.public-request-intake.v1');
  assert.equal(published.intake.url,applicationUrl);
  await navigate(visitor,link);
  assert.equal(await visitor.eval(`document.querySelector('a[href="${applicationUrl}"]').textContent`),'Apply or check my application');
  assert.equal(await visitor.eval('document.scripts.length + document.forms.length'),0);

  const applicant=await signIn(local.env.LOCAL_APPLICANT_SESSION);
  await applicantPage(applicant);
  const offer='I can check the entrance wording against the booking.';
  await set(applicant,'offer',offer);
  const apply=await barrier(applicant,'/api/applications/'+publication+'/apply');
  await click(applicant,'apply'); await apply.wait(); await apply.release('disconnect');
  const locator=await applicant.eval('JSON.parse(sessionStorage.getItem(locatorKey))');
  assert.deepEqual(Object.keys(locator).sort(),['digest','operation_id']);
  assert.equal(await applicant.eval("document.getElementById('offer-form').hidden"),true);
  await applicantPage(applicant);
  assert.equal(await applicant.eval('current.application.id'),locator.operation_id);
  assert.equal(await applicant.eval('current.application.status'),'pending');
  assert.equal(await applicant.eval('sessionStorage.getItem(locatorKey)'),null);

  const other=await signIn(local.env.LOCAL_OTHER_SESSION);
  await applicantPage(other);
  assert.equal(await other.eval('current.application'),null);
  assert.equal(await other.eval('document.body.innerText.includes('+JSON.stringify(offer)+')'),false);
  assert.equal(await other.eval("document.getElementById('grant').hidden"),true);

  const app=row+'.querySelector('+JSON.stringify('[data-application-id="'+locator.operation_id+'"]')+')';
  const decisions = [], refused = [], expires = Date.now() + 1800000;
  async function prepareApproval(brief='Verify the entrance in the notice.', existing) {
    const owner=await signIn(local.env.LOCAL_SESSION,existing);
    if (!existing) owner.handlers.push(({method,params}) => {
      if (method === 'Network.requestWillBeSent' && params.request.url === origin+ownerApi+'/decide')
        decisions.push(JSON.parse(params.request.postData).operation_id);
      if (method === 'Network.responseReceived' && params.response.status === 403)
        refused.push(new URL(params.response.url).pathname);
    });
    await navigate(owner,management);
    await wait(()=>owner.eval("typeof current!=='undefined'&&!!current&&!busy"),'fresh publication owner');
    await action(owner,'review-applications');
    assert.equal(await owner.eval(app+'.querySelector("h3").textContent'),local.env.LOCAL_APPLICANT_LOGIN);
    assert.equal(await owner.eval(app+'.innerText.includes('+JSON.stringify(offer)+')'),true);
    assert.equal(await owner.eval(app+'.querySelectorAll("input[name=file]:checked").length'),0);
    await owner.eval(`(()=>{const form=${app}.querySelector('form'),files=form.querySelectorAll('input[name=file]');
      if(files.length!==2 || !files[0].parentElement.textContent.includes('notice.md'))throw Error('missing owner file selection');
      files[0].click();form.elements.brief.value=${JSON.stringify(brief)};
      form.elements.next_action.value='Return your checked correction.';
      const expiry=new Date(${expires});
      form.elements.expires.value=new Date(expiry.getTime()-expiry.getTimezoneOffset()*60000).toISOString().slice(0,16);
    })()`);
    return owner;
  }
  // Only the issuance clock is old. Both authenticated tabs use the real
  // Worker, current source and live applicant when their tokens expire.
  let first, owner;
  await local.setOptions({script:advancedClock(local.code,-2)});
  try {
    first=await prepareApproval('Check the exact entrance name.');
    owner=await prepareApproval();
  } finally { await local.setOptions({script:local.code}); }
  const approvalFields = `(()=>{const form=${app}.querySelector('form');return {
    selection:[...form.querySelectorAll('input[name=file]')].map(input=>input.checked),
    brief:form.elements.brief.value,terms:form.elements.next_action.value,expires:form.elements.expires.value};})()`;
  const original = await owner.eval(approvalFields), firstOriginal = await first.eval(approvalFields);
  const pendingKey = `'augnes-owner-application:'+scope.workspace_id+':'+scope.project_id+':${publication}:${locator.operation_id}'`;
  const pendingApproval = (tab=owner) => tab.eval('JSON.parse(sessionStorage.getItem('+pendingKey+'))');
  await action(first,'approve');
  const firstPending = await pendingApproval(first);
  assert.deepEqual(decisions,[firstPending.operation_id]);
  // In the other tab the approval does not reach D1. Only its readback
  // encounters the stale token.
  owner.beforeRequest={method:'POST',path:ownerApi+'/decide',unavailable:true};
  await action(owner,'approve');
  const pending = await pendingApproval();
  assert.deepEqual(Object.keys(pending).sort(),['digest','operation_id']);
  assert.equal(await owner.eval(selected('approve')+'===null'),true);
  const terms = await owner.eval(app+'.querySelector("[name=original-terms]").value');
  for (const text of ['notice.md',original.brief,original.terms]) assert(terms.includes(text));
  assert(!terms.includes('budget-private.txt'));
  await action(owner,'check-decision');
  assert.deepEqual(refused,[ownerApi+'/decide',ownerApi+'/resolve']);
  assert.deepEqual(await Promise.all([first,owner].map(tab=>tab.eval('({lost,drafts:applicationDrafts.size})'))),
    [{lost:false,drafts:1},{lost:false,drafts:1}],'expired first approval and expired readback retain terms in the same document');
  for (const [tab,operation,fields] of [[first,firstPending,firstOriginal],[owner,pending,original]]) {
    assert.deepEqual(await pendingApproval(tab),operation);
    assert.deepEqual(await tab.eval(approvalFields),fields);
    assert.deepEqual(await tab.eval('Object.values(sessionStorage).map(s=>JSON.parse(s))'),[operation]);
    assert.equal(await tab.eval('localStorage.length'),0);
    assert.deepEqual(await tab.eval('indexedDB.databases()'),[]);
  }
  assert.deepEqual(decisions,[firstPending.operation_id,pending.operation_id]);
  assert.notEqual(firstPending.operation_id,pending.operation_id);
  assert.notEqual(firstPending.digest,pending.digest);
  checks.push('Two owner sessions with expired tokens recover only the original private approval in each tab. First submission and unconfirmed lookup send no automatic approval.');

  const stale = tab => tab.eval("document.querySelector('meta[name=csrf-token]').content='obsolete'");
  await stale(first);
  first.beforeRequest={method:'GET',path:ownerApi,unavailable:true};
  await action(first,'check-decision');
  assert(await first.eval("!lost && applicationDrafts.size===1 && !$('publication-view').checkVisibility() && !document.querySelector('[name=original-terms]')"));
  // A second token refusal must wait for the owner, never recurse.
  first.beforeRequest={method:'POST',path:ownerApi+'/resolve',response:{status:403,error:'csrf_required'}};
  async function checkAgain() {
    await first.eval("document.querySelector('[data-action=check-decision]').click()");
    await settled(first);
  }
  await checkAgain();
  assert(await first.eval("!lost && applicationDrafts.size===1 && !$('publication-view').checkVisibility()"));
  await checkAgain();
  assert.deepEqual(await first.eval(approvalFields),firstOriginal);
  assert.deepEqual(await pendingApproval(first),firstPending);
  assert.deepEqual(decisions,[firstPending.operation_id,pending.operation_id]);
  await owner.eval(app+'.querySelector("form").elements.brief.value="Changed disclosure"');
  await action(owner,'approve');
  assert.deepEqual(await pendingApproval(),pending);
  assert.equal((await local.db.prepare('SELECT decision FROM web_planning_request_application WHERE application_id=?')
    .bind(locator.operation_id).first()).decision,null);
  await action(owner,'restore-terms');
  assert.deepEqual(await owner.eval(approvalFields),original);
  assert.equal(await owner.eval('window.dispatchEvent(new Event("beforeunload",{cancelable:true}))'),false,'warn while the private copy is available');
  // Hold a real response across a principal change, page exit or locator
  // replacement. None may reveal the draft when the check finally returns.
  const explicit = [firstPending.operation_id,pending.operation_id];
  let tab;
  for (const event of ['switch','signout','pagehide','operation','digest']) {
    tab=await prepareApproval('Verify this selection.',tab);
    await stale(tab);
    const held=['switch','signout'].includes(event) ? await barrier(tab,ownerApi+'/decide',403) : await barrier(tab,ownerApi);
    await tab.eval(selected('approve')+'.click()');
    await held.wait();
    const operation=await pendingApproval(tab);
    if (event==='switch') await tab.send('Network.setCookie',{name:'web_planning_local',value:local.env.LOCAL_OTHER_SESSION,url:origin,httpOnly:true,sameSite:'Strict'});
    if (event==='signout') await tab.send('Network.deleteCookies',{name:'web_planning_local',url:origin});
    if (event==='pagehide') await tab.eval("window.dispatchEvent(new PageTransitionEvent('pagehide'))");
    if (event==='operation' || event==='digest') {
      const changed=event==='operation' ? {operation_id:crypto.randomUUID()} : {digest:'0'.repeat(64)};
      await tab.eval(`sessionStorage.setItem(${pendingKey},JSON.stringify(${JSON.stringify({...operation,...changed})}))`);
    }
    await held.release();
    assert(await tab.eval("lost && !applicationDrafts.size && !$('publications').childElementCount"),event);
    explicit.push(operation.operation_id);
    assert.deepEqual(decisions,explicit);
    // Reuse just this disposable context for the next independent denial.
    await tab.eval('sessionStorage.removeItem('+pendingKey+')');
  }
  checks.push('A temporary read failure hides the terms until an explicit check. Switching accounts, signing out, leaving the page or changing the operation or digest clears private drafts even with a delayed response.');
  owner.beforeRequest={method:'POST',path:ownerApi+'/resolve',response:{status:401,error:'access_denied'}};
  await action(owner,'check-decision');
  assert(await owner.eval("lost && !applicationDrafts.size && !document.getElementById('publications').childElementCount"));
  assert.deepEqual(await pendingApproval(),pending);
  await navigate(owner,management);
  await wait(()=>owner.eval("typeof current!=='undefined'&&!!current&&!busy"),'reauthenticated publication owner');
  await action(owner,'review-applications');
  assert.equal(await owner.eval(selected('approve')+'===null'),true);
  assert.equal(await owner.eval(app+'.querySelector("[name=original-terms]")===null'),true);
  await action(owner,'check-decision');
  assert.deepEqual(await owner.eval(approvalFields),{selection:[false,false],brief:'',terms:'',expires:''});
  await owner.eval(`(()=>{const form=${app}.querySelector('form'),copy=${JSON.stringify(original)};
    form.querySelector('input[name=file]').click();form.elements.brief.value=copy.brief;
    form.elements.next_action.value=copy.terms;form.elements.expires.value=copy.expires;
  })()`);
  owner.beforeRequest={method:'POST',path:ownerApi+'/decide',unavailable:true};
  await action(owner,'approve');
  assert.deepEqual(await pendingApproval(),pending);
  await action(owner,'check-decision');
  assert.deepEqual(await owner.eval(approvalFields),original);
  // The second tab wins after the first tab's negative lookup but before
  // its fresh application list. Lose the actual acknowledgement as well.
  const approve=await barrier(owner,ownerApi+'/decide');
  first.beforeRequest={method:'GET',path:ownerApi,run:async()=>{
    await owner.eval(selected('approve')+'.click()'); await approve.wait(); await approve.release('disconnect');
  }};
  await stale(first);
  await action(first,'check-decision');
  assert.equal(first.beforeRequest,null);
  assert.equal(await first.eval(app+'.innerText.includes("approved")'),true);
  assert.equal(await first.eval(selected('check-decision')+'===null'),true);
  assert(await first.eval("!applicationDrafts.size && !document.querySelector('[name=original-terms], [data-action=approve]')"));
  assert.deepEqual(await pendingApproval(first),firstPending);
  await stale(owner);
  assert.deepEqual(await pendingApproval(),pending);
  assert.equal((await local.db.prepare('SELECT decision_operation_id FROM web_planning_request_application WHERE application_id=?')
    .bind(locator.operation_id).first()).decision_operation_id,pending.operation_id);
  await action(owner,'check-decision');
  assert.equal(await pendingApproval(),null);
  assert.deepEqual(decisions,[...explicit,pending.operation_id,pending.operation_id]);
  assert.equal(await owner.eval(app+'.querySelector("[name=original-terms]")===null'),true);
  assert.equal(await owner.eval(app+'.innerText.includes("approved")'),true);
  checks.push('Unobserved owner decision retains private terms in the page, rejects changed replay, clears text on access loss, and reconciles the same operation after a lost acknowledgement');
  const refresh = await barrier(owner,ownerApi);
  await owner.eval(selected('toggle-intake')+'.click()');
  await refresh.wait(); await refresh.release('unavailable');
  assert.match(await owner.eval("document.getElementById('status').textContent"),/Applications are closed.*Refresh participation applications/);
  assert.equal(await owner.eval(selected('toggle-intake')+'===null'),true,'no stale change control after confirmed close');
  await action(owner,'review-applications');
  assert.equal(await owner.eval(selected('toggle-intake')+'.textContent'),'Open applications');

  const fresh=await signIn(local.env.LOCAL_APPLICANT_SESSION);
  await applicantPage(fresh);
  assert.equal(await fresh.eval('current.application.status'),'approved');
  const recipientLink=await fresh.eval("document.getElementById('grant-link').href");
  assert.notEqual(recipientLink,grant.link);
  await openGrant(fresh);
  assert.deepEqual(await fresh.eval('state.items[0].files.map(file=>file.name)'),['notice.md']);
  assert.equal(await fresh.eval("document.body.innerText.includes('budget-private.txt')"),false);
  assert.equal(await fresh.eval('state.can_submit'),true);
  await action(owner,'toggle-intake');
  assert.equal(await owner.eval(selected('toggle-intake')+'.textContent'),'Close applications');
  checks.push('Anonymous application link; isolated applicant and unrelated reader; read-only recovery of lost offer and owner approval; explicit single-file disclosure; fresh login uses separate recipient grant after intake closes');

  // The approved offer still counts. Fill the remaining places with distinct
  // local principals, then return through the same public link.
  for(let i=1;i<APPLICATION_LIMITS.perPublication;i++){
    const access=await authorizeApplicant(new Request(applicationUrl),{...local.env,DB:local.db},
      {login:'reader-'+i+'@example.test',localFixture:true},publication);
    await submitApplication(access,{operation_id:crypto.randomUUID(),publication_fingerprint:published.source.publication_fingerprint,
      offer:'I can check the notice.'});
  }
  await navigate(visitor,link);
  assert.equal(await visitor.eval(`document.querySelector('a[href="${applicationUrl}"]').textContent`),'Check my application');
  await applicantPage(other);
  assert.equal(await other.eval("document.getElementById('offer-form').hidden && !current.application"),true);
  await applicantPage(applicant);
  assert.equal(await applicant.eval("document.getElementById('grant-link').href"),recipientLink);
  await action(owner,'review-applications');
  assert.equal(await owner.eval(selected('toggle-intake')+'.textContent'),'Pause approvals');
  await action(owner,'toggle-intake');
  assert.equal(await owner.eval(selected('toggle-intake')+'.textContent'),'Resume approvals');
  await action(owner,'toggle-intake');
  assert.equal(await owner.eval(selected('toggle-intake')+'.textContent'),'Pause approvals');
  checks.push('At capacity the direct brief offers only a status check, the applicant recovers the grant, the outsider cannot apply and the owner controls approvals');

  return async function checkApplicantAfterAnswer() {
    await navigate(fresh,recipientLink);
    await wait(()=>fresh.eval("typeof state!=='undefined'&&!!state&&!busy"),'applicant observes answered request');
    assert.equal(await fresh.eval('state.can_submit'),false);
    assert.equal(await fresh.eval('state.items.length'),1,'another recipient’s return stays private');
    assert.equal(await fresh.eval("document.getElementById('fields').disabled"),true);
    checks.push('Original recipient answered the shared request; approved applicant sees only its one selected source and the closed return control');
  };
}
