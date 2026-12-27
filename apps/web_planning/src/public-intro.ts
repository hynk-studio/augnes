import { createHash } from 'node:crypto';
import { translate, type messages } from '../../../design/i18n/catalogue.mjs';
import { dot, graphic, repeat, round, separateStep } from './fold-graphics';
import { recipeFlow, runs } from './fold-research';
import type { publicEntry } from './project-directory-http';
import { localSetup, localTransfer, newsWatchStartPath, publicEntryPath } from './public-shell';
import { headerTools } from './web-header';
import { brandLogo } from './workspace-brand';
import client from './public-intro.js.txt?raw';

type Entry = Awaited<ReturnType<typeof publicEntry>>;
type Task = 'explore' | 'start' | 'resume';

// Text nodes only. The public entry stays English until each path is reviewed.
function homeText(key: keyof typeof messages) {
  return translate('en', key).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

// Only the signed-out home has this additional reader script. No interpolated content.
export const introPolicy = " 'sha256-" + createHash('sha256').update(client).digest('base64') + "'";

export function introHeader() {
  const shortcuts = `<a href="/explore">${homeText('home.explore')}</a><a href="${newsWatchStartPath}">News Watch</a>
    <a href="/connect">Connect</a><a href="/projects">Workspace</a>`;
  return `<a class="skip" href="#main">Skip to content</a>
    <header class="public-header site-header intro-header" id="top">
      <a class="wordmark" href="/" aria-current="page">${brandLogo}</a>
      <nav class="intro-controls" aria-label="Getting started">
        <a class="intro-agent" href="#agents">${homeText('home.agentGuide')}</a>
        <button type="button" popovertarget="intro-language">Language</button>
        <div id="intro-language" popover role="group" aria-label="Language">
          <strong lang="en">English</strong> · Current language
          <p>More languages coming soon.</p>
        </div>
      </nav>
      ${headerTools('', 'link', shortcuts)}
    </header>`;
}

function mark(task: Task) {
  const curve = task === 'explore' ? repeat(14, i => {
    const t = i * 2 / 13 - 1;
    return `M3 26C21 26 21 ${round(26+t*29)} 36 ${round(26+t*21)}S51 26 69 26`;
  }) : task === 'start' ? 'M3 26h11' + repeat(9, i => {
    const d = round(22 - i * 1.9);
    return `M43 ${round(26-d)}Q43 26 ${round(43+d)} 26Q43 26 43 ${round(26+d)}Q43 26 ${round(43-d)} 26Q43 26 43 ${round(26-d)}`;
  }) : 'M7 10 22 26 7 42 M19 10 34 26 19 42 M34 26H64';
  const pins = task === 'resume' ? [64] : task === 'start' ? [3] : [3,69];
  return `<span class="intro-mark mark-${task}">${graphic(72,52,
    `<path d="${curve}" stroke="currentColor" stroke-width="${task === 'resume' ? 2 : 1.1}"/>` +
    pins.map(x => dot(x,26,'currentColor',3)).join(''))}</span>`;
}

function option(task: Task, title: string, href: string, hint: string) {
  // A real link is available with scripts off, in new tabs and in machine readers.
  return `<a data-task="${task}" href="${href}" aria-labelledby="title-${task}" aria-describedby="hint-${task}">
    ${mark(task)}<span><strong id="title-${task}">${title}</strong><span id="hint-${task}">${hint}</span></span></a>`;
}

function panel(task: Task, title: string, body: string) {
  return `<dialog class="intro-panel" id="intro-${task}" aria-labelledby="${task}-title">
    <div class="intro-panel-head">
      <h2 id="${task}-title" tabindex="-1" autofocus>${task==='resume'?'':mark(task)}${title}</h2>
      <button type="button" class="intro-close" aria-label="Close">
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M5 5l14 14M5 19 19 5" stroke="currentColor" stroke-width="1.8"/></svg>
      </button>
    </div>${body}
    <nav class="intro-switch" aria-label="Other ways to work">
      <a href="#with-ai">With your AI</a><a href="#agents">As an agent</a><a href="#your-work">On your computer</a>
    </nav>
  </dialog>`;
}

// Reuse the published conditions and the corresponding evidence links.
function recipeExample() {
  const labels = ['Full file','Missing column','One step'];
  return `<div class="intro-demo">
    <p class="hint">Example · OpenRefine</p><h3>What if one column is missing?</h3>
    <div class="fold-plate">
      <div role="status" aria-atomic="true">${runs.map(run => `
        <div data-output="${run.id}"${run.id === 'missing-column' ? '' : ' hidden'}>
          <div class="fold-line"><div><b>${run.inputs}</b>column${run.inputs===1?'':'s'}</div>
            ${recipeFlow(!run.outputs)}<div><b>${run.outputs}</b>step${run.outputs===1?'':'s'} run</div></div>
          <p>${run.text}</p>
        </div>`).join('')}
      </div>
      <div class="intro-cases" role="group" aria-label="Compare recorded runs">
        ${runs.map((run,i) => `<button type="button" data-case="${run.id}" aria-pressed="${run.id==='missing-column'}">${labels[i]}</button>`).join('')}
      </div>
    </div>
    ${runs.map(run => `<a data-source="${run.id}" href="/research/openrefine-recipes#observation-${run.id}"${run.id==='missing-column'?'':' hidden'}>Read this observation</a>`).join('')}
  </div>`;
}

export function introduction(entry: Entry) {
  const open = entry.open_requests?.status === 'open';
  const browse = open ? '/explore?open=1' : '/explore';
  const project = entry.requester_enrollment?.start_url;
  const startTitle = project ? homeText('home.startProject') : homeText('home.startQuestion');
  const draft = entry.news_watch.html;
  const study = entry.evidence_review.study;
  return `<div class="entry-intro">
    <div class="intro-lead">
      <h1>A workspace for<br>people and AI agents.</h1>
      <p>Keep your questions, evidence and decisions together so you or your AI can pick up the work later.</p>
      <div class="intro-jump"><a href="#ways">${homeText('home.ways')}</a><a href="#with-ai">Use your AI</a></div>
    </div>
    <nav aria-label="Choose a task">
      ${option('explore',homeText('home.explore'),browse,open?'Find open questions and public research.':'Browse published research and check the evidence.')}
      ${option('start',startTitle,project || draft,project?'Draft a question or sign in for a project.':'Draft a question without signing in.')}
      ${option('resume',homeText('home.resume'),entry.private_work.url,'Open a saved review, project or handoff.')}
      <div class="intro-extra"><a href="#activities">More activities</a><a href="#invited">I have an invitation</a></div>
    </nav>
  </div>
  ${panel('explore',homeText('home.explore'),`
    <div class="intro-links">
      <a class="action-link" aria-describedby="browse-help" href="${browse}">${open?'Find open questions':'Browse public work'}</a>
      ${open?'<a href="/explore">Browse all work</a>':''}
      <a href="${study}#review-study">Review a study</a>
    </div>
    <p class="hint" id="browse-help">${open?'Read without signing in. Each request lists the account or agent you can use to apply.':'Read and check the evidence without signing in.'}</p>
    ${recipeExample()}`)}
  ${panel('start',startTitle,`
    <div class="fold-plate intro-question">${separateStep}<span>Question · Source · Next check</span></div>
    <label for="intro-question">What would you like to investigate?</label>
    <textarea rows="2" maxlength="2000" id="intro-question" aria-describedby="draft-help" placeholder="Does the pattern hold in a new dataset?"></textarea>
    <p id="draft-help" class="hint">No sign-in needed. Continue in News Watch to add a source and download your draft.</p>
    <div class="intro-links">
      <a href="${draft}" class="action-link" id="intro-draft">Open News Watch</a>
      <button type="button" class="primary" hidden id="intro-send">Continue in News Watch (new tab)</button>
      <button type="button" id="intro-fill">Use example</button>
    </div>
    <p class="hint" id="intro-status" role="status"></p>
    <a hidden id="intro-manual" href="${draft}" target="_blank" rel="noopener">Open a blank draft (new tab)</a>
    <div class="intro-project">
      ${project?`<a aria-describedby="project-help" href="${project}">Start a private project</a>
        <p id="project-help">Verified email required. Places are limited. Drafts are separate.</p>`:
        `<a href="#private-work">Open an existing project</a>`}
    </div>`)}
  ${panel('resume',homeText('home.resume'),`
    <nav class="entry-return" aria-label="Resume work">
      <a href="${study}#resume-review">Find a saved review<span>In this browser or from a review file</span></a>
      <a href="${entry.private_work.url}">Private workspace<span>Sign in for a project or invitation</span></a>
      <a href="/connect#resume">Resume with an assistant<span>Check earlier results or a missing receipt</span></a>
    </nav>`)}
  <script data-intro>${client}</script>`;
}

function way(id: string, label: string, note: string, links: string) {
  return `<section aria-labelledby="${id}"><div><h3 id="${id}" tabindex="-1">${label}</h3><p class="hint"${id==='with-ai'?' id="tools-help"':''}>${note}</p></div>
    <div class="way-links">${links}</div></section>`;
}
export function waysToWork(entry: Entry) {
  return `<section class="intro-ways" aria-labelledby="ways">
    <h2 id="ways" tabindex="-1">${homeText('home.ways')}</h2>
    ${way('browser-work','In your browser','Check public evidence or write a draft without signing in.',`
      <a href="${entry.evidence_review.study}#review-study">Review a study</a>
      <a href="${entry.news_watch.html}">Start your own question</a>
      <a href="${entry.evidence_review.study}#resume-review">Find a saved review</a>
      <a href="#private-work">Sign in to work privately</a>`)}
    ${way('with-ai','With your AI','Prepare a brief to copy or download. No account is linked.',`
      <nav class="entry-tools" aria-label="Use your AI" aria-describedby="tools-help">
        <a href="/connect#tools/chatgpt">ChatGPT</a><a href="/connect#tools/codex">Codex CLI</a>
        <a href="/connect#tools">More tools</a>
      </nav><a href="/connect">Connect an assistant</a>`)}
    ${way('agents','For agents','Start with Public entry (JSON). Check the scope and latest result before retrying a task.',`
      <nav aria-label="Agent guides">
        <a href="/connect#files">File invitation</a><a href="/connect#research">Public research</a>
        <a href="/connect#projects">Your own project</a><a href="/connect#resume">Check a receipt</a>
      </nav><nav aria-label="Machine-readable resources">
        <a href="${publicEntryPath}" type="application/json">Public entry (JSON)</a>
        <a href="/explore.json" type="application/json">Explore results (JSON)</a>
        <a href="${entry.assistant_connections.url}" type="application/json">Assistant connections (JSON)</a>
      </nav>`)}
    ${way('your-work','On your computer','Keep your review JSON or draft Markdown. Local setup needs Node.js and npm. Web projects don’t sync.',`
      <a href="${entry.news_watch.template_url}" download="${entry.news_watch.filename}">News Watch template (Markdown)</a>
      ${localSetup}${localTransfer}`)}
  </section>`;
}
