import { foldMark } from './fold-graphics';
import type { Environment } from './access';
import { escape } from './page';
import { findingKinds, resourceKinds, type ProjectMilestone, type ProjectResource } from './project-overview';
import { staticNavigation } from './public-navigation';
import type { PublicProject, ProjectPreview, QuestionEvidence } from './public-project';
import { publicHeader, publicFooter, publicMeta } from './public-shell';
import { publicOrigin } from './recipient-origins';

// Only public labels and the stable path belong in shared previews. Keep
// search terms, pagination tokens and participation URLs out of the metadata.
export function sharedPageMeta(env:Environment,path:string,title:string,description:string) {
  const url=escape(publicOrigin(env)+path);
  return `<meta name="description" content="${escape(description)}">
    <link rel="canonical" href="${url}">
    <meta property="og:type" content="website"><meta property="og:site_name" content="Augnes">
    <meta property="og:title" content="${escape(title)}"><meta property="og:description" content="${escape(description)}">
    <meta property="og:url" content="${url}">`;
}

// Keep a separated middle dot with the preceding word in visible titles.
export function projectTitle(name:string) {
  return escape(name).replaceAll(' · ', '&nbsp;· ');
}

export function shortText(value:string,limit=160) {
  const words=value.replace(/\s+/gu,' ').trim();
  const chars=[...words];
  if(chars.length<=limit)return words;
  const text=chars.slice(0,limit).join('');
  const space=text.lastIndexOf(' ');
  return (space>limit*0.65?text.slice(0,space):text)+'…';
}

function external(url:string) {
  return url.startsWith('/')?'Augnes':escape(new URL(url).hostname);
}

// Shared by project, request and owner preview. A result link needs no
// additional resource record. Adding one supplies a label and access terms.
export function projectResources(resources:ProjectResource[],result:string|null) {
  const fallback=result && !resources.some(r=>r.url===result);
  if(!fallback && !resources.length)return '';
  return `<ul class="project-resources">
    ${resources.map(r=>`<li id="resource-${r.id}" tabindex="-1">
      <span class="resource-kind">${resourceKinds[r.kind]}</span>
      <div><a href="${escape(r.url)}" rel="noreferrer">${escape(r.label)}</a>
      <p class="hint">${[escape(r.format),escape(r.version),external(r.url)].filter(Boolean).join(' · ')}</p>
      ${r.directions?`<p class="note-text">${escape(r.directions)}</p>`:''}
      ${r.terms?`<p class="resource-terms"><strong>Use</strong> · ${escape(r.terms)}</p>`:''}</div></li>`).join('')}
    ${fallback?`<li><span class="resource-kind">Result</span><div><a href="${escape(result)}" rel="noreferrer">Open public result</a>
      <p class="hint">${external(result)}</p></div></li>`:''}
  </ul>`;
}

export function reviewLink(entry:PublicProject['related_history']) {
  return entry?`<p class="project-review"><a href="${escape(entry.url)}">Review history ${String(entry.position).padStart(2,'0')} · ${escape(entry.title)}</a></p>`:'';
}

// Keep the finding, the owner's decision and the limits separate. Unlinked
// project resources (including the main result) are never step citations.
export function reviewReading(project:Pick<QuestionEvidence['project'],'revision'|'related_history'>,
  review:Pick<QuestionEvidence,'entry'|'url'>,resources:ProjectResource[],pinned=false) {
  const {entry}=review;
  const sources=entry.resources.map(id=>resources.find(r=>r.id===id)!);
  const finding=entry.finding?findingKinds[entry.finding]:'Observation';
  const note=(label:string,body:string,fallback='')=>body?`<h3>${label}</h3><p class="note-text">${escape(body)}</p>`:
    fallback?`<h3>${label}</h3><p>${escape(fallback)}</p>`:'';
  return `<section id="selected-entry" class="question-reading" aria-labelledby="entry-title" tabindex="-1">
    <div class="reading-heading">
      <p class="record-context">${foldMark('prior')}Selected by the project owner · Listing revision ${project.revision}${entry.date?' · '+dateLabel(entry.date):''}</p>
      <h2 id="entry-title">${escape(entry.title)}</h2>
    </div>
    <div class="reading-notes">
      <div>${note(finding,entry.observation,'No observation supplied.')}
        ${note(foldMark('recorded')+'Decision',entry.decision)}</div>
      <div>${note('Limits',entry.limits,'The owner did not specify limits.')}
        ${note(foldMark('question')+'Next question',entry.next_question)}</div>
    </div>
    ${entry.question || entry.work?`<details><summary>Question and work</summary>
      ${note('Question',entry.question)}${note('Work',entry.work)}</details>`:''}
    ${sources.length?`<div class="step-sources"><strong>Sources for this entry</strong>
      ${sources.map(r=>`<a href="#resource-${r.id}">${escape(r.label)}</a>`).join('')}</div>`:
      `<p class="hint">${entry.finding==='owner_checked'?'The source link is no longer available here.':'No public sources are linked to this entry.'}</p>`}
    <div class="reading-links"><a href="${escape(project.related_history.url)}">View current project history</a>
      ${pinned?'':`<a href="${escape(review.url)}">Open this revision</a>`}</div>
  </section>`;
}

export function questionEvidencePage(value:QuestionEvidence,env:Environment,recipient:boolean) {
  const {project,request,resources}=value;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    ${publicMeta}<title>${escape(request.title)} · Evidence · Augnes</title>
    <link rel="alternate" type="application/json" href="${escape(value.json_url)}">
    <link rel="stylesheet" href="/public-projects/style.css">
    </head><body class="public-page">${publicHeader({surface:'participate', env, recipient, active:'explore-section'})}
    <main id="main" tabindex="-1" class="public-record public-request">
      <nav class="project-path" aria-label="Evidence navigation">
        <a href="${escape(project.project_url)}" translate="no">${escape(project.name)}</a>
        <a href="${escape(request.request_url)}">Current request</a>
        <a type="application/json" href="${escape(value.json_url)}">Evidence JSON</a>
      </nav>
      <h1 translate="no">${projectTitle(request.title)}</h1>
      <p class="note-text">${escape(request.need)}</p>
      ${reviewReading(project,value,resources,true)}
      ${resources.length?`<section class="project-section"><div><h2>Entry sources</h2>
        <p class="hint">Check each source for its version and reuse terms.</p></div>${projectResources(resources,null)}</section>`:''}
      <section class="record-handoff"><h2>${foldMark('source')}Evidence in the published request</h2>
        <p class="note-text">${escape(request.evidence)}</p>
        <h3>What to return</h3><p class="note-text">${escape(request.expected_return)}</p>
        <h3>Who decides</h3><p class="note-text">${escape(request.checking_use)}</p>
        <div class="public-actions"><a class="action-link" href="${escape(request.request_url)}#request-terms">Check current return terms</a>
          <a href="${escape(request.request_json_url)}" type="application/json">Request JSON</a></div>
      </section>
      <p class="hint">This link works only while the request is open and this listing revision is current. External sources can change.</p>
      <details><summary>Publication and listing</summary>
        <p>Publication fingerprint <code>${escape(request.publication_fingerprint)}</code></p>
        <p>Checked <time>${escape(value.observed_at)}</time> · Publication ends <time>${escape(new Date(request.expires).toISOString())}</time></p>
        <a href="${escape(project.project_json_url)}" type="application/json">Current project JSON</a>
      </details>
      <p class="hint">${escape(value.boundary)}</p>
    </main>${publicFooter()}</body></html>`;
}

function historyItem(item:ProjectMilestone,index:number,resources:ProjectResource[],last:boolean,focusId?:string) {
  const notes=[
    ['Question',item.question],['Work',item.work],[item.finding?findingKinds[item.finding]:'Observation',item.observation],
    ['Decision',item.decision],['Limits',item.limits],['Next question',item.next_question],
  ].filter(([,value])=>value);
  const sources=item.resources.map(id=>resources.find(r=>r.id===id)!);
  const marker=item.date?`<time datetime="${item.date}">${item.date}</time>`:`<span>${String(index+1).padStart(2,'0')}</span>`;
  const label=marker+escape(item.title)+(focusId?' <strong class="review-tag">For this request</strong>':'');
  const row=focusId?`<li id="${escape(focusId)}" tabindex="-1" class="review-entry">`:'<li>';
  if(!notes.length && !sources.length)return `${row}<div id="step-${index+1}" tabindex="-1" class="step-title">${label}</div></li>`;
  return `${row}<details${index===0 || last || focusId?' open':''} id="step-${index+1}" tabindex="-1">
    <summary>${label}</summary>
    ${notes.length?`<dl>${notes.map(([label,value])=>`<dt>${label}</dt><dd class="note-text">${escape(value)}</dd>`).join('')}</dl>`:''}
    ${item.finding==='owner_checked' && !sources.length?'<p class="hint">The source link is no longer available here.</p>':''}
    ${sources.length?`<div class="step-sources"><strong>Sources</strong>${sources.map(r=>`<a href="#resource-${r.id}">${escape(r.label)}</a>`).join('')}</div>`:''}
  </details></li>`;
}

function dateLabel(value:string) {
  return `<time datetime="${escape(value)}">${escape(value.slice(0,10))}</time>`;
}

function projectBody(p:PublicProject|ProjectPreview) {
  const {open_request:request,resources,history}=p;
  const result=p.result_url;
  const primary=resources.find(r=>r.url===result);
  const material=projectResources(resources,result);
  const goal=p.goal && p.goal!==p.purpose ? p.goal : '';
  const introduction=shortText(goal,160);
  const rest=introduction!==goal && [...goal].length>160;
  // Carry the directory's highlighted finding, or its status fallback, into the detail.
  const facts=[['Project goal',rest?goal:''],['Background',p.background],
    [foldMark('source')+'What we found',p.highlight],['What remains uncertain',p.uncertainty],
    [foldMark('question')+'Next question',p.next_question],
    ['From the open request',!p.highlight && !p.uncertainty ? request?.evidence??'':'']].filter(([,value])=>value);
  const links=p.assistant_connections;
  const share='project_json_url' in p;
  const review=share && p.next_actions.find(action=>action.action==='read_question_evidence');
  const title=share?'h1':'h2';
  const namedResult=primary?.kind==='app'?'Try the app':'Open public result';
  return `<div class="project-home">
  <div class="project-intro">
    <div>
      <${title}>${projectTitle(p.name)}</${title}>
      <p class="project-purpose note-text">${escape(p.purpose)}</p>
      ${goal?`<p class="project-status"><strong>Goal</strong> · ${escape(introduction)}${rest?' <a href="#project-overview">Full goal</a>':''}</p>`:''}
      ${p.status?`<p class="project-status">${p.highlight?'':foldMark('source')}<strong>Current status</strong> · ${escape(p.status)}</p>`:''}
      <div class="public-actions">
        ${result?`<a class="action-link" href="${escape(result)}" rel="noreferrer">${namedResult}</a>`:''}
        ${material && resources.length?'<a href="#evidence">Evidence</a>':''}
        ${'private_note' in p && p.private_note?`<a href="${escape(p.private_note.url)}">Leave a note</a>`:''}
        ${history.length?`<a href="#history">History <span class="result-count">${history.length}</span></a>`:''}
      </div>
    </div>
    ${request?`<section class="project-question" aria-labelledby="question-title">
      <p class="project-label">${foldMark('question')}Open for contributions</p>
      <h2 id="question-title">${projectTitle(request.title)}</h2>
      <p class="request-reason">${escape(shortText(request.reason,200))}</p>
      ${reviewLink(p.related_history)}
      ${review?`<p><a href="${escape(review.url)}">Read evidence for this revision</a></p>`:''}
      <div class="public-actions"><a class="action-link" href="${escape(request.request_url)}">Read request and terms</a>
      <a href="#participate">How to take part</a></div>
    </section>`:p.request_status==='check_public_site'?`<aside class="project-availability" data-request-status="check_public_site">
      <p>Request selected. The public site checks whether it can accept offers. Check the shared page after publishing.</p>
    </aside>`:`<aside class="project-availability">
      <p>${p.request_status==='unavailable'?'We could not confirm whether a request is open.':'No open request listed.'}</p>
      <a href="/explore?open=1">Find open questions</a></aside>`}
  </div>
  ${facts.length?`<section class="project-section" aria-labelledby="project-overview">
    <div><h2 id="project-overview">Project overview</h2>
      <p class="hint">In the owner’s words</p></div>
    <dl class="project-facts">${facts.map(([label,value])=>`<dt>${label}</dt><dd class="note-text">${escape(value)}</dd>`).join('')}</dl>
    </section>`:''}
  ${material?`<section class="project-section" id="evidence" tabindex="-1">
    <div><h2>${foldMark('source')}${resources.length?'Evidence and results':'Public result'}</h2>
    <p class="hint">Selected by the owner. Check each source for reuse terms.</p></div>${material}</section>`:''}
  ${history.length?`<section class="project-section" id="history" tabindex="-1">
    <div><h2>${foldMark('prior')}Work history</h2><p class="hint">${history.every(item=>item.date)?'Earliest first':'In the owner’s sequence'}</p>
      ${history.length>2?`<a href="#step-${history.length}">Jump to the last entry</a>`:''}</div>
    <ol class="project-timeline">${history.map((step,index)=>historyItem(step,index,resources,
      !p.related_history && index===history.length-1,p.related_history?.position===index+1?p.related_history.id:undefined)).join('')}</ol></section>`:''}
  ${request?`<section class="project-section" id="participate" tabindex="-1">
    <div><h2>How to take part</h2><p class="hint">The owner reviews offers. Public reading grants no private access.</p>
      ${links?`<a href="${links.html}">Connect an assistant</a>`:''}</div>
    <div class="project-participation"><h3>${escape(request.title)}</h3><p class="note-text">${escape(request.need)}</p>
    <dl><dt>What to return</dt><dd class="note-text">${escape(request.expected_return)}</dd>
    <dt>Who decides</dt><dd class="note-text">${escape(request.checking_use)}</dd></dl>
    <p class="hint">${request.intake.sign_in==='registered_agent'?'Requires an eligible agent registration.':
      request.intake.sign_in==='verified_email'?'Use your verified email to apply or check a previous offer.':'Use the account accepted by the application page to apply or resume.'}</p>
    ${request.return_routes.applicant?`<p class="hint">${escape(request.return_routes.applicant.after_approval)}</p>`:''}
    <div class="public-actions"><a class="action-link" href="${escape(request.request_url)}#request-apply">${request.intake.sign_in==='registered_agent'?'Check agent requirements':'Apply or check an offer'}</a>
    <a href="${escape(request.request_json_url)}" type="application/json">Request JSON</a></div></div>
  </section>`:''}
  <section class="project-section project-source" id="project-source" tabindex="-1">
    <div><h2>About this page</h2>
      ${links && !request?`<a href="${links.html}">Connect an assistant</a>`:''}</div>
    <div>${share?`<p>Listed ${dateLabel(p.listed_at)}${p.updated_at && p.updated_at!==p.listed_at?' · Updated '+dateLabel(p.updated_at):''} · Listing revision ${p.revision}</p>`:''}
      <p class="hint">${escape(p.boundary)}</p>
      ${p.keywords?`<p class="hint">Keywords · ${escape(p.keywords)}</p>`:''}
    </div>
  </section></div>`;
}

export function projectPreview(p:ProjectPreview) {
  return projectBody(p);
}

export function publicProjectPage(p:PublicProject,env:Environment,recipient:boolean) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    ${publicMeta}<title translate="no">${escape(p.name)} · Augnes</title>
    ${sharedPageMeta(env,p.project_url,p.name,p.purpose)}
    <link rel="alternate" type="application/json" href="${p.project_json_url}">
    <link rel="stylesheet" href="/public-projects/style.css">
    </head><body class="public-page">${publicHeader({surface:'participate', env, recipient, active:'explore-section'})}
    <main id="main" tabindex="-1" class="public-project">
      <nav class="project-path" aria-label="Project navigation">
        <a data-back-to-results hidden href="/public-projects">Back to results</a>
        <a href="/public-projects">Public projects</a>
        <a type="application/json" href="${p.project_json_url}">Project JSON</a>
      </nav>
      ${projectBody(p)}
    </main>${publicFooter()}${staticNavigation}</body></html>`;
}
