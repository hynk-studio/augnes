import type { StoryActivity } from './public-intro-activity';
import { createHash } from 'node:crypto';
import { messages } from '../../../design/i18n/catalogue.mjs';
import { aria, copy, languagePicker, type CopyKey } from './web-language';
import { dot, graphic, repeat, round, separateStep } from './fold-graphics';
import { recipeFlow, runs } from './fold-research';
import type { publicEntry } from './project-directory-http';
import { setupLink, transferLink, newsWatchStartPath, publicEntryPath } from './public-shell';
import { headerTools } from './web-header';
import { brandLogo } from './workspace-brand';
import { palmerIllustration, roleIcon } from './public-intro-palmer';
import { featuredStory } from './public-intro-story';
import client from './public-intro.js.txt?raw';

type Entry = Awaited<ReturnType<typeof publicEntry>>;
type Task = 'explore' | 'start' | 'resume';

// Only the signed-out home has this additional reader script. No interpolated content.
export const introPolicy = " 'sha256-" + createHash('sha256').update(client).digest('base64') + "'";

export function introHeader() {
  const shortcuts = `<a href="/explore">${copy('home.explore')}</a><a href="${newsWatchStartPath}">News Watch</a>
    <a href="/connect">${copy('nav.connect')}</a><a href="/projects">${copy('nav.workspace')}</a>`;
  return `<a class="skip" href="#main" data-copy="nav.skip">Skip to content</a>
    <header class="public-header site-header intro-header" id="top">
      <a class="wordmark" href="/" aria-current="page">${brandLogo}</a>
      <nav class="intro-controls" ${aria('nav.start')}>
        <a class="intro-agent" href="#agents">${copy('home.agentGuide')}</a>
        ${languagePicker('home')}
      </nav>
      ${headerTools('', 'link', shortcuts, 'home')}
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

function option(task: Task, title: CopyKey, href: string, hint: string) {
  // A real link is available with scripts off, in new tabs and in machine readers.
  return `<a data-task="${task}" href="${href}" aria-labelledby="title-${task}" aria-describedby="hint-${task}">
    ${mark(task)}<span><strong data-copy="${title}" id="title-${task}">${messages[title]}</strong><span id="hint-${task}">${hint}</span></span></a>`;
}

function panel(task: Task, title: string, body: string) {
  return `<dialog class="intro-panel" id="intro-${task}" aria-labelledby="${task}-title">
    <div class="intro-panel-head">
      <h2 id="${task}-title" tabindex="-1" autofocus>${task==='resume'?'':mark(task)}${title}</h2>
      <button type="button" class="intro-close" ${aria('home.close')}>
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M5 5l14 14M5 19 19 5" stroke="currentColor" stroke-width="1.8"/></svg>
      </button>
    </div>${body}
    <nav class="intro-switch" ${aria('home.other')}>
      <a href="#with-ai">${copy('home.withAI')}</a><a href="#agents">${copy('home.asAgent')}</a><a href="#your-work">${copy('home.computer')}</a>
    </nav>
  </dialog>`;
}

// Reuse the published conditions and the corresponding evidence links.
function recipeExample() {
  const labels: CopyKey[] = ['demo.full','demo.missing','demo.single'];
  const summaries: CopyKey[] = ['demo.complete','demo.stopped','demo.limited'];
  return `<div class="intro-demo">
    <p class="hint">${copy('demo.example')}</p><h3>${copy('demo.what')}</h3>
    <div class="fold-plate">
      <div role="status" aria-atomic="true">${runs.map((run,i) => `
        <div data-output="${run.id}"${run.id === 'missing-column' ? '' : ' hidden'}>
          <div class="fold-line"><div><b>${run.inputs}</b>${copy('demo.columns')}</div>
            ${recipeFlow(!run.outputs)}<div><b>${run.outputs}</b>${copy('demo.steps')}</div></div>
          <p data-copy="${summaries[i]}">${run.text}</p>
        </div>`).join('')}
      </div>
      <div class="intro-cases" role="group" ${aria('demo.compare')}>
        ${runs.map((run,i) => `<button type="button" data-case="${run.id}" aria-pressed="${run.id==='missing-column'}">${copy(labels[i])}</button>`).join('')}
      </div>
    </div>
    ${runs.map(run => `<a data-source="${run.id}" href="/research/openrefine-recipes#observation-${run.id}"${run.id==='missing-column'?'':' hidden'}>${copy('demo.observation')}</a>`).join('')}
  </div>`;
}

export function introduction(entry: Entry, activity?: StoryActivity) {
  const open = entry.open_requests?.status === 'open';
  const browse = open ? '/explore?open=1' : '/explore';
  const project = entry.requester_enrollment?.start_url;
  const startTitle = project ? 'home.startProject' : 'home.startQuestion';
  const draft = entry.news_watch.html;
  const study = entry.evidence_review.study;
  const story = featuredStory(browse, activity);
  const heading = story ? 'h2' : 'h1';
  return `<div class="entry-intro">
    <nav ${aria('home.choose')}>
      ${option('explore','home.explore',browse,open?copy('home.find'):copy('home.browse'))}
      ${option('start',startTitle,project || draft,project?copy('home.draft'):copy('home.guest'))}
      ${option('resume','home.resume',entry.private_work.url,copy('home.reopen'))}
    </nav>
    <div class="intro-extra intro-jump">
      <a href="#ways">${copy('home.ways')}</a><a href="#with-ai">${copy('home.withAI')}</a>
    </div>
    ${story}
    <div class="intro-extra">
      <a href="#activities">${copy('home.more')}</a><a href="#invited">${copy('home.invited')}</a>
    </div>
    <div class="intro-lead">
      <${heading} data-copy="home.hero">${messages['home.hero']}</${heading}>
      <p>${copy('home.lead')}</p>
      <div class="intro-world">
        ${palmerIllustration}
        <a href="${newsWatchStartPath}">News Watch</a>
        <a href="${study}">Palmer penguins</a>
        <a href="#agents">${copy('home.agentGuide')}</a>
      </div>
      <div class="intro-case">
        <span>${copy('palmer.changeTheSpeciesMix')}</span>
        <h2 id="palmer-question" tabindex="-1">${copy('palmer.doPenguinsWithDeeperBillsTendToBe')}</h2>
      </div>
      <div class="intro-roles" role="group" aria-labelledby="palmer-question">
        <a class="intro-personal" href="${study}#model-connections">
          ${roleIcon('personal')}<span><strong>${copy('home.useAI')}</strong>${copy('palmer.optionalAgentReview')}</span></a>
        <a class="intro-agent-route" href="#agents">
          ${roleIcon('agent')}<span><strong>${copy('ways.agents')}</strong>${copy('palmer.agentNetworkDefinition')}</span></a>
        <a class="intro-review" href="${study}#review-study">
          ${roleIcon('reader')}<span><strong>${copy('home.review')}</strong>${copy('palmer.checkInThisBrowser')}</span></a>
      </div>
    </div>
  </div>
  ${panel('explore',copy('home.explore'),`
    <div class="intro-links">
      <a class="action-link" aria-describedby="browse-help" href="${browse}">${open?copy('home.open'):copy('home.public')}</a>
      ${open?`<a href="/explore">${copy('home.all')}</a>`:''}
      <a href="${study}#review-study">${copy('home.review')}</a>
    </div>
    <p class="hint" id="browse-help">${open?copy('home.apply'):copy('home.read')}</p>
    ${recipeExample()}`)}
  ${panel('start',copy(startTitle),`
    <div class="fold-plate intro-question">${separateStep}<span>${copy('start.steps')}</span></div>
    <label for="intro-question">${copy('start.ask')}</label>
    <textarea rows="2" maxlength="2000" id="intro-question" aria-describedby="draft-help" dir="auto" placeholder="Does the pattern hold in a new dataset?"></textarea>
    <p id="draft-help" class="hint">${copy('start.help')}</p>
    <div class="intro-links">
      <a href="${draft}" class="action-link" id="intro-draft">${copy('start.open')}</a>
      <button type="button" class="primary" hidden id="intro-send">${copy('start.send')}</button>
      <button type="button" id="intro-fill">${copy('start.fill')}</button>
    </div>
    <p class="hint" id="intro-status" role="status"></p>
    <a hidden id="intro-manual" href="${draft}" target="_blank" rel="noopener">${copy('start.blank')}</a>
    <div class="intro-project">
      ${project?`<a aria-describedby="project-help" data-copy="start.private" href="${project}">${messages['start.private']}</a>
        <p data-copy="start.verify" id="project-help">Verified email required. Places are limited. Drafts are separate.</p>`:
        `<a href="#private-work">${copy('start.existing')}</a>`}
    </div>`)}
  ${panel('resume',copy('home.resume'),`
    <nav class="entry-return" ${aria('resume.work')}>
      <a href="${study}#resume-review">${copy('resume.find')}<span class="return-note">${copy('resume.file')}</span></a>
      <a href="${entry.private_work.url}">${copy('resume.private')}<span class="return-note">${copy('resume.login')}</span></a>
      <a href="/connect#resume">${copy('resume.assistant')}<span class="return-note">${copy('resume.receipt')}</span></a>
    </nav>`)}
  <script data-intro>${client}</script>`;
}

function way(id: string, label: string, note: string, links: string) {
  return `<section aria-labelledby="${id}"><div><h3 id="${id}" tabindex="-1">${label}</h3><p class="hint"${id==='with-ai'?' id="tools-help"':''}>${note}</p></div>
    <div class="way-links">${links}</div></section>`;
}
export function waysToWork(entry: Entry) {
  return `<section class="intro-ways" aria-labelledby="ways">
    <h2 id="ways" tabindex="-1">${copy('home.ways')}</h2>
    ${way('browser-work',copy('ways.browser'),copy('ways.public'),`
      <a href="${entry.evidence_review.study}#review-study">${copy('home.review')}</a>
      <a href="${entry.news_watch.html}">${copy('ways.start')}</a>
      <a href="${entry.evidence_review.study}#resume-review">${copy('resume.find')}</a>
      <a href="#private-work">${copy('ways.signIn')}</a>`)}
    ${way('with-ai',copy('home.withAI'),copy('ways.copy'),`
      <nav class="entry-tools" ${aria('home.useAI')} aria-describedby="tools-help">
        <a href="/connect#tools/chatgpt">ChatGPT</a><a href="/connect#tools/codex">Codex CLI</a>
        <a href="/connect#tools">${copy('ways.tools')}</a>
      </nav><a href="/connect">${copy('ways.connect')}</a>`)}
    ${way('agents',copy('ways.agents'),copy('ways.guide'),`
      <nav aria-label="Palmer penguins">
        <a href="${entry.evidence_review.manifest}" type="application/json">Palmer · ${copy('palmer.agentNetworkDefinition')} (JSON)</a>
        <a href="/agentic/followup/agent-manifest.json" type="application/json">Palmer · ${copy('palmer.successorNetwork')} (JSON)</a>
        <a href="${entry.evidence_review.study}#review-study">${copy('home.review')}</a>
      </nav>
      <nav ${aria('ways.guides')}>
        <a href="/connect#files">${copy('ways.files')}</a><a href="/connect#research">${copy('ways.research')}</a>
        <a href="/connect#projects">${copy('ways.project')}</a><a href="/connect#resume">${copy('ways.check')}</a>
      </nav><nav ${aria('ways.resources')}>
        <a href="${publicEntryPath}" type="application/json">${copy('ways.entry')}</a>
        <a href="/explore.json" type="application/json">${copy('ways.results')}</a>
        <a href="${entry.assistant_connections.url}" type="application/json">${copy('ways.connections')}</a>
      </nav>`)}
    ${way('your-work',copy('home.computer'),copy('ways.local'),`
      <a href="${entry.news_watch.template_url}" download="${entry.news_watch.filename}">${copy('ways.template')}</a>
      ${setupLink(true)}${transferLink(true)}`)}
  </section>`;
}
