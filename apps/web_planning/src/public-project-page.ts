import type { Environment } from './access';
import { escape } from './page';
import { findingKinds, resourceKinds, type ProjectMilestone, type ProjectResource } from './project-overview';
import { staticNavigation } from './public-navigation';
import type { PublicProject, ProjectPreview } from './public-project';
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
  const facts=[['Project goal',rest?goal:''],['Background',p.background],['What we found',p.highlight],['What remains uncertain',p.uncertainty],
    ['Next question',p.next_question],
    ['From the open request',!p.highlight && !p.uncertainty ? request?.evidence??'':'']].filter(([,value])=>value);
  const links=p.assistant_connections;
  const share='project_json_url' in p;
  const title=share?'h1':'h2';
  const namedResult=primary?.kind==='app'?'Try the app':'Open public result';
  return `<div class="project-home">
  <div class="project-intro">
    <div>
      <${title}>${escape(p.name)}</${title}>
      <p class="project-purpose note-text">${escape(p.purpose)}</p>
      ${goal?`<p class="project-status"><strong>Goal</strong> · ${escape(introduction)}${rest?' <a href="#project-overview">Full goal</a>':''}</p>`:''}
      ${p.status?`<p class="project-status"><strong>Current status</strong> · ${escape(p.status)}</p>`:''}
      <div class="public-actions">
        ${result?`<a class="action-link" href="${escape(result)}" rel="noreferrer">${namedResult}</a>`:''}
        ${material && resources.length?'<a href="#evidence">Evidence</a>':''}
        ${history.length?`<a href="#history">History <span class="result-count">${history.length}</span></a>`:''}
      </div>
    </div>
    ${request?`<section class="project-question" aria-labelledby="question-title">
      <p class="project-label">Open for contributions</p>
      <h2 id="question-title">${escape(request.title)}</h2>
      <p class="request-reason">${escape(shortText(request.reason,200))}</p>
      ${reviewLink(p.related_history)}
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
    <div><h2>${resources.length?'Evidence and results':'Public result'}</h2>
    <p class="hint">Selected by the owner. Check each source for reuse terms.</p></div>${material}</section>`:''}
  ${history.length?`<section class="project-section" id="history" tabindex="-1">
    <div><h2>Work history</h2><p class="hint">${history.every(item=>item.date)?'Earliest first':'In the owner’s sequence'}</p>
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
    ${publicMeta}<title>${escape(p.name)} · Augnes</title>
    ${sharedPageMeta(env,p.project_url,p.name,p.purpose)}
    <link rel="alternate" type="application/json" href="${p.project_json_url}">
    <link rel="stylesheet" href="/public-projects/style.css">
    </head><body class="public-page">${publicHeader({env,recipient})}
    <main id="main" tabindex="-1" class="public-project">
      <nav class="project-path" aria-label="Project navigation">
        <a data-back-to-results hidden href="/public-projects">Back to results</a>
        <a href="/public-projects">Public projects</a>
        <a type="application/json" href="${p.project_json_url}">Project JSON</a>
      </nav>
      ${projectBody(p)}
    </main>${publicFooter()}${staticNavigation}</body></html>`;
}
