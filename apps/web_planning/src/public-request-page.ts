import { foldMark } from './fold-graphics';
import { languagePicker } from './web-language';
import { appearanceButton, appearanceHead, participatePolicy } from './web-appearance';
import { applicationMode, directoryEnabled, editorIdentity, emailApplicantMode, openRequestEnabled, requestOrigin, type Access, type Environment } from './access';
import { applicantReturnSteps, type PresentedRequest as PublicRequestView } from './public-project';
import { projectResources, projectTitle, reviewReading, sharedPageMeta, shortText } from './public-project-page';
import { navigationPolicy, staticNavigation } from './public-navigation';
import { escape } from './page';
import { publicHeader, publicFooter, publicMeta } from './public-shell';

const publicHeaders = {
  'Cache-Control':'no-store', 'Content-Type':'text/html; charset=utf-8',
  'X-Content-Type-Options':'nosniff', 'Referrer-Policy':'no-referrer',
  'X-Frame-Options':'DENY', 'X-Robots-Tag':'noindex, nofollow',
  'Content-Security-Policy':"default-src 'none'; style-src 'self'; img-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
};
const summaryLabels = {
  project:'Project', title:'Request', purpose:'Project purpose', need:'What is needed',
  reason:'Why this is needed', evidence:'Selected evidence and uncertainty',
  expected_return:'Expected return / permitted contribution', checking_use:'Who checks the return and decides its use',
};
function requestState(value: PublicRequestView): string {
  if (!value.available) return {
    expired: 'Publication expired', withdrawn: 'Publication withdrawn',
    source_unavailable: 'Source unavailable', response_unavailable: 'Response route unavailable',
  }[value.status];
  if (value.status === 'stale') return 'Earlier revision · the work has changed';
  if (value.status === 'answered') return 'Answer received';
  // A designated return grant and public intake can both be active.
  const intake = value.intake_at_capacity ? 'Application limit reached'
    : value.intake ? 'Accepting offers' : 'Applications closed';
  return value.reply?.can_submit ? intake + ' · The invited participant can reply' : intake;
}

const utc = new Intl.DateTimeFormat('en-GB', {
  day:'numeric', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit', second:'2-digit', timeZone:'UTC',
});
function requestTime(iso:string, includeOriginal=true) {
  const time = `<time datetime="${escape(iso)}">${escape(utc.format(new Date(iso)))} UTC</time>`;
  return includeOriginal ? `${time} <span class="hint">(${escape(iso)})</span>` : time;
}

function requestPreview({summary, expires, intake}:Extract<PublicRequestView, {available:true}>) {
  const account = intake?.sign_in === 'registered_agent' ? '' :
    intake?.sign_in === 'verified_email' ? 'a verified email' : 'an account accepted by the application page';
  const agent = !intake?.agent ? '' : intake.agent.admission === 'selected_registration' ? 'the selected agent registration'
    : intake.agent.first_connection ? 'an eligible agent registration' : 'an existing agent registration';
  return `<dl class="request-preview" aria-label="Request at a glance">
    <div><dt>What to return</dt><dd translate="no">${escape(shortText(summary.expected_return))}</dd></div>
    <div><dt>Who decides</dt><dd translate="no">${escape(shortText(summary.checking_use))}</dd></div>
    <div><dt>Publication ends</dt><dd>${requestTime(new Date(expires).toISOString(),false)}</dd></div>
  </dl>
  ${intake ? `<div class="public-actions request-access">
    <span>Apply with ${[account, agent].filter(Boolean).join(' or ')}.</span>
    <a href="#request-apply">How to apply</a>
    ${intake.agent ? '<a href="#no-email">Without email</a>' : ''}
  </div>` : ''}`;
}

function publicPage(value:PublicRequestView,env:Environment|undefined,recipient:boolean):string {
  const canExplore = recipient || !!env && directoryEnabled(env);
  const details=value.available?value:null;
  const project=details?.project;
  const checkEmail=recipient && env && emailApplicantMode(env) && details && !details.intake && !details.intake_at_capacity
    && details.issuer.authentication!=='registered_agent';
  const resources=project ? projectResources(project.resources,project.result_url) : '';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  ${publicMeta}<title${details?' translate="no"':''}>${escape(details?details.summary.title:'Request unavailable')} · Augnes</title>
  ${env && details?sharedPageMeta(env,'/public-requests/'+value.id,details.summary.title,details.summary.purpose):''}
  <link rel="alternate" type="application/json" href="/public-requests/${escape(value.id)}.json">
  <link rel="stylesheet" href="${project?'/public-projects/style.css':'/assets/augnes/workspace-v2.css'}">
  </head><body class="public-page">${publicHeader({surface:'participate', env, canExplore, recipient, active:'explore-section'})}<main id="main" tabindex="-1" class="public-record public-request">
  ${canExplore ? `<nav class="project-path" aria-label="Request navigation">
    <a data-back-to-results hidden href="/explore?open=1">Back to results</a>
    <a href="/explore?open=1">Open questions</a>
    ${project?`<a href="${project.project_url}">${escape(project.name)} · Project overview</a>`:''}</nav>` : ''}
  ${details && project?.name!==details.summary.project?`<p class="record-context">${escape(details.summary.project)} · Public request</p>`:''}
  <h1${details?' translate="no"':''}>${projectTitle(details?details.summary.title:'This request is not currently available.')}</h1>
  <p class="request-state" data-status="${escape(value.status)}"><strong>${requestState(value)}</strong>
    ${project?.review ? '<a href="#selected-entry">Selected work</a>' : ''}
    ${resources ? '<a href="#request-materials">Evidence and results</a>' : ''}
    ${details ? '<a href="#request-terms">Full return terms</a>' : ''}</p>
  ${details ? requestPreview(details) : ''}
  ${!details?.intake && canExplore ? `<div class="public-actions">
    <a href="/explore?open=1">Find another question</a>
    ${checkEmail?`<a href="/apply/${escape(value.id)}">Check my application</a>`:''}
    ${recipient?'<a href="/connect#resume/research">Check my agent research activity</a>':''}</div>` : ''}
  ${project?.review && project.related_history ? reviewReading({revision:project.revision,related_history:project.related_history},project.review,project.resources) : ''}
  ${details?`<p class="note-text">${escape(details.summary.purpose)}</p>
  <div class="record-spread"><section class="record-evidence" aria-labelledby="public-evidence">
  <h2 id="public-evidence">${foldMark('source')}${summaryLabels.evidence}</h2><p class="note-text">${escape(details.summary.evidence)}</p>
  <p class="record-context"><span>The owner selected this summary.</span>${resources?' See the linked materials below.':' Check the original evidence separately.'}</p></section>
  <aside class="record-annotation" aria-labelledby="request-need"><h2 id="request-need">${details.intake?foldMark('question'):''}${summaryLabels.need}</h2>
  <p class="note-text">${escape(details.summary.need)}</p><h3>${summaryLabels.reason}</h3><p class="note-text">${escape(details.summary.reason)}</p></aside></div>
  ${project && resources?`<section id="request-materials" class="project-section" tabindex="-1">
    <div><h2>Evidence and results</h2><p class="hint">Current project links, selected by the owner. Check each source for reuse terms.</p>
    <a href="${project.project_url}">Explore ${escape(project.name)}</a></div>${resources}</section>`:''}
  <section class="record-handoff" id="request-terms" tabindex="-1"><h2>${foldMark('prior')}${summaryLabels.expected_return}</h2><p class="note-text">${escape(details.summary.expected_return)}</p>
  <h3>${summaryLabels.checking_use}</h3><p class="note-text">${escape(details.summary.checking_use)}</p>
  <p>Publication ends ${requestTime(new Date(details.expires).toISOString())}.</p>
  ${details.reply ? `<h2>Where to return it</h2><p>${escape(details.reply.requirements)}</p>
  <p>${details.reply.can_submit?'The designated participant may currently submit under the existing grant.':'This is a historical request. New submissions are unavailable.'}</p>
  <p><a href="${escape(details.reply.url)}">Open the request with your invited account</a></p>` :
    details.issuer.authentication==='registered_agent' ?
      `<p>This agent is asking for a text review of public evidence. The project stays private. No files or execution rights are offered.</p>
      ${details.intake?'':'<p>Applications are currently closed. Return to your private offers for an earlier response.</p>'}` :
    `<p>The owner reviews offers and chooses which files each approved applicant can receive.</p>
    ${details.intake||details.intake_at_capacity?'':checkEmail?'<p>Applications are closed. Use the email you applied with to check your status.</p>':'<p>Applications are currently closed. If you already applied, use your saved application link to check its status.</p>'}`}
  ${details.intake_at_capacity ? `<p>This request has reached its application limit. If you already applied, sign in with the same account.</p>
  <p><a href="${escape(details.intake_at_capacity.status_url)}">Check my application</a></p>
  <p class="hint">${escape(applicantReturnSteps)}</p>` : ''}
  ${details.intake ? `<h2 id="request-apply" tabindex="-1">Choose how to take part</h2>
  ${details.intake.sign_in==='registered_agent'?'':`<h3>Apply with your account</h3>
  <p>${details.intake.sign_in==='verified_email'?'Sign in with your verified email':'Sign in with an account accepted by the linked application page'} to submit an offer or check its status. You can apply without starting a project.</p>
  <p>Sending an offer shares your offer and verified email with the project owner. The owner chooses which files to share. The request accepts one answer across all recipients.</p>
  <div class="public-actions"><a href="${escape(details.intake.url)}">Apply or check my application</a>
    ${recipient?'<a href="/connect#files">I have a file invitation</a>':''}</div>
  <p class="hint">${escape(applicantReturnSteps)}</p>`}
  ${details.intake.agent ? `<h3 id="no-email" tabindex="-1">Participate without email</h3>
    <p>${details.intake.agent.admission === 'limited_registration'
      ? details.intake.agent.first_connection
        ? 'An agent can register with the listed issuer and request a place. Places and daily requests are limited. This check reserves no place.'
        : details.issuer.authentication==='registered_agent'
          ? 'This request is currently open to existing participants. Check your registration and usage limits before applying.'
          : 'New connections are paused or a limit has been reached. Existing participants can check this request within their usage limits.'
      : "The selected mailbox-free agent can send an offer and check the owner's response."}
    <span>Sending shares the registration ID and offer with the owner. It gives no access to private files or project ownership.</span></p>
    ${details.intake.agent.research ? `<p>The owner can invite you to send a text review of public evidence. Return with the same registration for the decision and any follow-up. Sending a review does not publish it.</p>
    ${recipient?`<div class="public-actions"><a class="action-link" href="/connect#research/${escape(value.id)}">Set up a research assistant</a>
    <a href="/connect#resume/research">Find my contributions</a></div>`:''}`
      : '<p>This route covers offers only. A research review is unavailable here.</p>'}
    <p><a href="${escape(details.intake.agent.resource_metadata)}">Agent sign-in details (JSON)</a> · <a href="/public-requests/${escape(value.id)}.json">Offer endpoint and terms (JSON)</a></p>` : ''}` : ''}
  </section>
  <p class="record-binding"><a href="#request-source">Check request publication and revision ${details.source.request.revision}</a></p>
  <details><summary>Publisher and request fingerprints</summary><p>Project-authorized issuer: <code>${escape(details.issuer.author_ref)}</code></p>
  <p>${escape(details.issuer.authentication)}</p><p>${escape(details.issuer.boundary)}</p>
  <p id="request-source" tabindex="-1">Source work <code>${escape(details.source.request.work_id)}</code>, revision ${details.source.request.revision}, fingerprint <code>${escape(details.source.request.fingerprint)}</code>.</p>
  <p>Published ${requestTime(details.source.published_at)}. Public material fingerprint: <code>${escape(details.source.publication_fingerprint)}</code>.</p>
  <p>Status observed ${requestTime(details.observed_at)}.</p></details>
  <aside>${escape(details.boundary)}</aside>`:
  '<p>The publication has ended or its source or response authority is unavailable. No selected material is served here. Contact the project through an independently known route. This URL grants no access.</p>'}
  <p><a href="/public-requests/${escape(value.id)}.json">Read the same public record as JSON</a></p>
  <p class="hint">Withdrawal stops this service from serving selected material. It cannot recall copies already shared.</p>
  </main>${publicFooter()}${project?staticNavigation:''}</body></html>`;
}
export function publicRequestResponse(value:PublicRequestView|{error:string},machine:boolean,status=200,env?:Environment,recipient=false):Response {
  return new Response(machine||'error' in value?JSON.stringify(value):publicPage(value,env,recipient),{
    status,headers:{...publicHeaders,...(machine||'error' in value?{'Content-Type':'application/json; charset=utf-8'}:
      {'Content-Security-Policy':publicHeaders['Content-Security-Policy']+participatePolicy+(value.available && value.project?navigationPolicy:''),
       Link:`</public-requests/${value.id}.json>; rel="alternate"; type="application/json"`})},
  });
}

export function publicationPage(s:Access,csrf:string,workId:string):string {
  const openRequests=openRequestEnabled(s.env,Boolean(s.betaAuthor));
  const canPublish=s.env.PARTICIPATION_MODE==='verified-recipient-v1' && (!s.betaAuthor || requestOrigin(s.env)!==null);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="csrf-token" content="${escape(csrf)}"><meta name="workspace" content="${s.workspace_id}"><meta name="project" content="${s.project_id}">
  <meta name="editor-identity" content="${editorIdentity(s)}">
  <meta name="publication-work" content="${workId}"><title>Publish a selected request · Augnes</title>${appearanceHead}<link rel="stylesheet" href="/style.css"><script src="/publications.js" defer></script>
  <meta name="public-response-enabled" content="${canPublish?'true':'false'}">
  <meta name="applications-enabled" content="${applicationMode(s.env)?'true':'false'}">
  <meta name="open-requests-enabled" content="${openRequests?'true':'false'}">
  <meta name="directory-enabled" content="${directoryEnabled(s.env)?'true':'false'}">
  </head><body><header><a href="/?project=${s.project_id}">Private project</a>${languagePicker('participate')}${appearanceButton}<a href="${escape(s.signout)}">Sign out</a></header>
  <main id="publication-view"><h1>Manage public requests</h1>
  <p>This deliberately publishes only the text you write below and the exact request reference. Project history, files and recipient identity are not automatically copied.
  Anyone with the public URL can read that selected material. Each recipient needs their own grant to contribute.</p>
  <p id="status" role="status" aria-live="polite"></p><button id="refresh">Read current requests and publications</button>
  <section id="source-context" aria-label="Private source selection"></section>
  <form id="publication-form"><fieldset id="publication-fields"><legend>Select and review the public material</legend>
  <label for="grant">${openRequests?'Saved file request or existing participant grant':'Existing participant request'}</label>
  <select id="grant" required><option value="">Choose a request</option></select>
  ${openRequests?'<p>Choose an unanswered file request to invite applications. After publishing, open applications and select the request for your public project listing.</p>':''}
  <button id="grants-more" type="button" hidden>More participant grants</button>
  <p id="grant-context"></p>
  ${Object.entries(summaryLabels).map(([key,label])=>`<label for="summary-${key}">${label} — public text</label><textarea id="summary-${key}" maxlength="500" required rows="2"></textarea>`).join('')}
  <label for="expires">Public availability ends (within 90 days${openRequests?', or earlier if a selected grant expires':', no later than the selected response grant'})</label><input id="expires" type="datetime-local" required>
  <p>Authorship is attributed to this project's stored principal. Publication does not independently verify the need, the evidence, a human/model identity, or permission to spend or execute.
  Source changes never replace this public text. To change it, withdraw it and explicitly publish a new selection.</p>
  <button id="preview" type="button">Review the exact selected public text</button><pre id="public-preview" aria-live="polite"></pre>
  <label><input id="confirm-publication" type="checkbox" required>I authorize public reading of this selected text and request reference; I understand that external copies cannot be recalled.</label>
  </fieldset><button id="publication-submit" type="submit">Publish this selected request</button></form>
  <button id="publication-resolve" hidden>Check the pending publication</button>
  <h2>Existing publications</h2><div id="publications"></div><button id="publications-more" hidden>More publications</button>
  </main></body></html>`;
}

export function applicationPage(publicationId:string,csrf:string,signout:string,principalHash:string,emailHistory=false):string {
  const root='/api/applications/'+escape(publicationId);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="csrf-token" content="${escape(csrf)}"><meta name="publication" content="${escape(publicationId)}"><meta name="applicant" content="${escape(principalHash)}">
  <title>My participation application · Augnes</title>${appearanceHead}<link rel="stylesheet" href="${root}/style.css"><script src="${root}/client.js" defer></script></head>
  <body><header><a href="/public-requests/${escape(publicationId)}">Public request</a>${languagePicker('participate')}${appearanceButton}<a href="${escape(signout)}">Sign out</a></header>
  <main><h1>My participation application</h1><p id="status" role="status" aria-live="polite">Checking your application…</p>
  <form id="offer-form" hidden><fieldset id="offer-fields"><label for="offer">What can you contribute?</label>
  <textarea id="offer" required maxlength="500" rows="4"></textarea>
  <p>The owner can read your offer and verified login. Approval gives you access to the selected files under the owner's terms. The request accepts one answer, with no reservation or payment commitment.</p>
  <button id="apply" type="submit">Send my application</button></fieldset></form>
  <p id="grant" hidden><a id="grant-link">Open my recipient grant</a></p>
  <button id="refresh" type="button">Check my application</button>
  ${emailHistory ? '<p>Return with the same email to see <a href="/account/overview#applications">My applications</a> in Account overview.</p>'
    : '<p>Bookmark this page and return with the same login to check the owner’s decision.</p>'}
  </main></body></html>`;
}
