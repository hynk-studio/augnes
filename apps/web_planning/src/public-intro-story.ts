import { edition } from './news-watch-queue';
import { participationOptions, storyChanges, type StoryActivity } from './public-intro-activity';
import { featuredCase } from './news-watch-story';
import { newsWatchMarkdown } from './news-watch-format';
import { escape } from './page';
import { messages } from '../../../design/i18n/catalogue.mjs';
import { aria, copy } from './web-language';
import { newsWatchPath, newsWatchStartPath, publicEntryPath } from './public-shell';
import { roleIcon, storyArt } from './public-intro-palmer';
import archive from './news-watch-ai-history.json';

// A curated selection from the public edition. Neither the artwork nor the
// open-requests directory is evidence of participation in this story.
export function featuredStory(browse: string, activity:StoryActivity = {mode:'off',links:[]}) {
  const question = archive.questions.find(q => q.id === featuredCase.question);
  const source = (id: string) => archive.nodes.find(n => n.id === id);
  const [study, first, second, update] = featuredCase.sources.map(source);
  if (!question || !study || !first || !second || !update) return '';
  const reports = [first, second];
  const shared = archive.overlap.some(group => [study, ...reports].every(n => group.members.includes(n.id)));
  const edge = (id: string, type: string) => archive.edges.some(e =>
    e.from === study.id && e.to === id && e.type === type);
  if (first.date < study.date || second.date < first.date || update.date <= second.date || update.date > archive.asOf) return '';
  if (!shared || !reports.every(r => edge(r.id, 'reference')) || !edge(update.id, 'follow-up')) return '';

  const sources = [study, ...reports, update];
  const draft = newsWatchMarkdown(field => field.name === 'question' ? question.question :
    field.name === 'trigger' ? question.recheck : '{{evidence}}');
  const notes = ['home.watchStudyNote', 'home.watchFirstNote', 'home.watchSecondNote', 'home.watchUpdateNote'] as const;
  const selection = (id: string) => id === study.id ? id : id + '/for/' + study.id;
  const graph = (id: string) => newsWatchStartPath + '#' + selection(id);
  const label = (n: typeof sources[number]) => n === update ? copy('home.watchFollowUp') : escape(n.source);
  return `<section class="intro-story" aria-labelledby="story-title" data-edition="${archive.asOf}">
    <div class="story-line"><span dir="ltr">News Watch <b>×</b> Agent Watch</span><div>${copy('home.watchArchive')} · <time dir="ltr">${archive.asOf}</time></div></div>
    <h1 id="story-title" data-copy="home.watchStory">${messages['home.watchStory']}</h1>
    <p class="story-question">${copy('home.watchStudy')}</p>
    <div class="story-time" role="group" hidden ${aria('home.watchPublished')}>
      ${copy('home.watchPublished')}
      ${[second.date, update.date].map(d => `<button type="button" dir="ltr" aria-pressed="${d === update.date}" data-until="${d}">${d}</button>`).join('')}
    </div>
    <div class="story-field" dir="ltr">
      <a class="story-earth" href="${graph(study.id)}">${storyArt.earth}<strong>News Watch</strong><small dir="auto">${copy('home.watchChart')} · <time dir="ltr">${archive.asOf}</time></small></a>
      <div class="story-sources" role="group" ${aria('home.watchCompare')}>
        ${storyArt.waves}
        ${sources.map(n => `<a href="${graph(n.id)}" data-story-source="${n.id}"${activity.links.some(edge => edge.from === n.id || edge.to === n.id) ? ' data-published' : ''} ${n === first || n === second ? 'data-report' : ''} data-date="${n.date}" data-draft="${newsWatchPath}/from/${selection(n.id)}" dir="auto"
          ${n === study ? 'aria-current="true"' : ''}>${label(n)}</a>`).join('')}
      </div>
      <a class="story-agents" data-open="agents" href="#agents">${storyArt.agents}<strong>Agent Watch</strong><small dir="auto">${copy('home.watchClosed')}</small></a>
    </div>
    <div class="story-reading" aria-live="polite" aria-atomic="true">
      ${sources.map((n,i) => `<div data-story-reading="${n.id}" data-original="${escape(n.title + '\n' + n.summary)}" ${n === study ? '' : 'hidden'}>
        <div lang="en" dir="ltr"><b>${escape(n.source)}</b><time>${n.date}</time></div>
        <p>${copy(notes[i])}</p>
        <a href="${escape(n.url)}" target="_blank" rel="noreferrer">${copy('home.watchRead')} ↗</a>
        ${storyChanges(activity,n.id)}
      </div>`).join('')}
      <p id="story-pending" hidden>${copy('home.watchPending')}</p>
    </div>
    <div class="story-actions">
      <a id="story-compare" href="${graph(study.id)}">${roleIcon('reader')}<span><strong>${copy('home.watchCompare')}</strong>${copy('home.watchReports')}</span></a>
      <a href="#with-ai" data-open="brief">${roleIcon('personal')}<span><strong>${copy('home.useAI')}</strong>${copy('home.reviewOnce')}</span></a>
      <a href="#agents" data-open="agents">${roleIcon('agent')}<span><strong>${copy('home.reviewIndependent')}</strong>${copy('home.watchClosed')}</span></a>
    </div>
    <div class="story-tools">
      <a id="story-draft" href="${newsWatchPath}/from/${study.id}">${copy('home.watchDraft')}</a>
      <a href="#palmer-question">Palmer penguins ↓</a>
    </div>
    <dialog class="intro-panel" id="story-brief" aria-labelledby="story-brief-title">
      <h2 id="story-brief-title" tabindex="-1" autofocus>${copy('home.useAI')}</h2>
      <p>${copy('home.watchBrief')}</p>
      <label><input type="checkbox" id="story-both">${copy('home.watchBoth')}</label>
      <textarea id="story-request" readonly rows="6" dir="ltr" lang="en" aria-labelledby="story-brief-title"
        data-draft="${escape(draft)}" data-snapshot="${edition}"
        data-question="${escape(question.question)}" data-recheck="${escape(question.recheck)}"></textarea>
      <button type="button" id="story-select" class="primary">${copy('home.watchSelect')}</button>
      <label for="story-reply">${copy('home.reviewPaste')}</label>
      <p class="hint" id="story-hint">${copy('home.reviewHint')}</p>
      <textarea id="story-reply" rows="4" dir="auto" autocomplete="off" spellcheck="false"
        aria-describedby="story-hint story-match"></textarea>
      <div role="status" id="story-match">
        <p id="story-wrong" hidden>${copy('home.reviewWrong')}</p>
        <p id="story-matched" hidden>${copy('home.reviewMatched')} ${copy('home.reviewLocal')}</p>
      </div>
      <button type="button" class="primary" id="story-save" hidden>${copy('home.reviewSave')}</button>
      <button type="button" data-done>${copy('nav.done')}</button>
    </dialog>
    <dialog class="intro-panel" id="story-agents" aria-labelledby="story-agent-title">
      <h2 id="story-agent-title" tabindex="-1" autofocus>Agent Watch</h2>
      ${participationOptions(activity)}
      <div class="story-agent-origin" dir="ltr"><a href="${graph(study.id)}" id="story-agent-source">News Watch · ${study.id}</a>
        <a href="${publicEntryPath}" type="application/json" target="_blank" rel="noreferrer">Augnes · JSON ↗</a></div>
      <div class="intro-links"><a href="#agents">${copy('home.agentGuide')}</a>
        <a href="${browse}">${copy('home.explore')}</a>
        <button type="button" data-done>${copy('nav.done')}</button></div>
    </dialog>
  </section>`;
}
