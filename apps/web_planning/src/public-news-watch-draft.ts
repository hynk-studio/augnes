import { dot, foldMark, graphic, repeat, round } from './fold-graphics';
import { appearanceHead } from './web-appearance';
import { escape } from './page';
import { newsWatchPath as path, publicFooter, publicHeader } from './public-shell';
import { newsWatchHeading as heading, newsWatchFields as fields } from './news-watch-format';
import client from './public-news-watch-draft.js.txt?raw';
import { publicDroughtExample } from './news-watch-drought';
import { aiHistory, historyDraftSource, historyExample, historyResponse } from './public-news-watch-history';

const continuation = {
  url: '/#private-work',
  guide_url: 'https://github.com/hynk-studio/augnes/blob/main/docs/NEWS_WATCH.md#bring-a-local-draft-into-a-project',
  input: 'A completed Markdown file on your device',
  required_access: 'Permission to create work in the selected project',
  instructions: 'Sign in and choose a project where you can create work. Use the draft link beside its name or open Use a template → News Watch. Select your Markdown file, review it and save the article with its original attached.',
};

function article(value: (field: typeof fields[number]) => string) {
  return heading + '\n\n' + fields.map(field => `## ${field.label}\n\n${value(field)}`).join('\n\n') + '\n';
}

export const newsWatchDraft = {
  goal: 'Track a story across editions',
  start_url: aiHistory.html,
  html: path,
  template_url: path + '.md',
  archived_comparison_url: '/news-watch/drought.json',
  ai_history: aiHistory,
  filename: 'news-watch-template.md',
  instructions: 'Save the Markdown locally and replace the three bracketed prompts. Reopen the file when the next check comes due.',
  markdown: article(field => `[${field.prompt}]`),
  continue_in_project: continuation,
};

const fieldMarks = {question:'question', source:'source', trigger:'prior'} as const;

function archivedEditions() {
  const result = publicDroughtExample();
  const {comparison} = result;
  if (!comparison) return `<p><a href="${newsWatchDraft.archived_comparison_url}">Read the archived area tables and source checks (JSON)</a></p>`;
  const {previous,current} = comparison;
  const edition = (row: typeof previous) =>
    `<span>${row.map_date}<b>${row.d1_plus_percent.toFixed(2)}%</b></span>`;
  const lines = repeat(19, i => 'M2 10C55 10 77 '+round(36+(i/18-.5)*55)+' 139 36');
  const drawing = graphic(142,46,`<path stroke="currentColor" opacity=".62" d="${lines}"/>`
    + dot(2,10,'currentColor') + dot(139,36,'currentColor'));
  const source = `${comparison.source} · ${comparison.geography} · ${comparison.measure}. `
    + `${previous.map_date}: ${previous.d1_plus_percent.toFixed(2)}%. ${current.map_date}: ${current.d1_plus_percent.toFixed(2)}%.`;
  return `<div class="fold-strip fold-archive">
    <a href="${newsWatchDraft.archived_comparison_url}" aria-label="U.S. Drought Monitor · CONUS area · D1 or worse · Archived tables and source checks (JSON)">
      ${foldMark('prior')}U.S. Drought Monitor<small>CONUS area · D1 or worse · JSON</small></a>
    <div class="fold-dates">${edition(previous)}${drawing}${edition(current)}</div>
    <button type="button" id="draft-example" hidden
      data-question="${escape(result.question.label)}" data-source="${escape(source)}"
      data-trigger="Check the next weekly area table for the same region and drought threshold.">Use archived example</button>
  </div>`;
}

const scriptPath = path + '.js';
const draftPage = (enrollment?:string, source?:ReturnType<typeof historyDraftSource>) => `<!doctype html><html lang="en"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1"><title>News Watch · Augnes</title>
  ${appearanceHead}<link rel="stylesheet" href="/auth/style.css"><link rel="alternate" type="text/markdown" href="${newsWatchDraft.template_url}">
  <script defer src="${scriptPath}"></script></head><body class="public-page">${publicHeader({recipient:true,active:'news-draft',surface:'news'})}
  <main id="main" tabindex="-1" class="news-watch-draft">
  <div class="public-title"><p class="record-context">Edition 1</p>
    <a href="${newsWatchDraft.template_url}" download="${newsWatchDraft.filename}">Download blank template</a></div>
  <h1>Draft a News Watch edition</h1>
  <p class="public-lead">Track one question over time. No account or model needed. Download the Markdown to keep your work.
    <a href="${aiHistory.html}" target="_blank" rel="noopener">Explore AI history ↗</a></p>
  ${source ? historyExample(source) : archivedEditions()}
  <p id="draft-origin" role="status" hidden></p>
  <div id="draft-jump" hidden>
    <span id="draft-count" role="status"></span>
    <button type="button" id="draft-preview" aria-controls="edition-preview">Preview</button>
  </div>
  <div class="edition-layout">
  <form id="edition" method="dialog">
    <fieldset disabled aria-label="Edition draft">
    ${fields.map(({name, label, prompt}) => `<label for="${name}">${foldMark(fieldMarks[name])}${name==='trigger'?'Recheck when':label}</label>
      <p class="hint" id="${name}-hint">${escape(prompt)}</p>
      <textarea id="${name}" name="${name}" dir="auto" aria-describedby="${name}-hint" rows="4" required></textarea>`).join('\n')}
    <p id="draft-state" role="status">Fill in all three fields. This page does not autosave.</p>
    <div class="public-actions"><button class="primary" type="submit" aria-describedby="draft-state">Download my draft</button>
      <code id="draft-name"></code></div>
    <p role="status" id="draft-status"></p>
    <p role="status" id="draft-capacity" hidden></p>
    </fieldset>
  </form>
  <aside aria-label="Using your edition">
  <section class="record-evidence" aria-labelledby="preview-title">
    <span class="fold-progress" id="draft-progress"></span><h2 id="preview-title" tabindex="-1">Markdown template</h2>
    <button type="button" id="draft-return" hidden>Back to editing</button>
    <pre id="edition-preview" translate="no">${article(field => `<span data-field="${field.name}">[${escape(field.prompt)}]</span>`)}</pre>
    <p>Keep the file on your device. When the source changes, open it in your editor to compare editions.</p>
  </section>
  <section class="record-handoff"><h2>${foldMark('prior')}Use your file in a project</h2>
    <p id="project-instructions">Sign in, choose a project you can edit and select your downloaded file. Nothing here transfers automatically.</p>
    ${enrollment ? '<p class="hint">'+escape(enrollment)+'</p>' : ''}
    <p><a id="continue-in-project" href="${continuation.url}" aria-describedby="project-instructions">Open project sign-in</a></p>
    <details><summary>How to import and save an article</summary>
      <ol><li>Choose <strong>Use draft in</strong> beside your project, or open <strong>Use a template → News Watch</strong>.</li>
        <li>Apply the editorial rules if needed. Under <strong>Use a draft file</strong>, select your Markdown and review the notes.</li>
        <li><strong>Create article</strong> prepares the editor. Choose <strong>Save article</strong> to keep the article and original together.</li></ol>
      <p>The original must fit within 256 KiB. Individual notes can contain up to 2,000 characters. <a href="${continuation.guide_url}">Full import guide</a></p>
    </details>
  </section></aside></div>
  <dialog id="draft-leave" aria-labelledby="leave-heading" aria-describedby="leave-warning">
    <h2 id="leave-heading">Leave this draft?</h2>
    <p id="leave-warning">Your latest changes are only on this page. Project sign-in won’t transfer them.</p>
    <div class="public-actions"><button type="button" class="primary" id="keep-draft" autofocus>Keep editing</button>
      <button type="button" id="leave-draft">Leave without downloading</button></div>
  </dialog>
  </main>${publicFooter()}</body></html>`;

export function newsWatchDraftResponse(request: Request, url: URL, headers: Record<string,string>, enrollment?:string) {
  const source = historyDraftSource(url.pathname);
  if (!source && ![path, newsWatchDraft.template_url, newsWatchDraft.archived_comparison_url, scriptPath].includes(url.pathname))
    return historyResponse(request, url.pathname, headers);
  if (request.method !== 'GET' && request.method !== 'HEAD')
    return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET, HEAD' } });
  const responseHeaders = new Headers(headers);
  let body: string;
  if (url.pathname === newsWatchDraft.archived_comparison_url) {
    responseHeaders.set('Content-Type','application/json; charset=utf-8');
    body = JSON.stringify(publicDroughtExample());
  } else if (url.pathname === newsWatchDraft.template_url) {
    responseHeaders.set('Content-Type', 'text/markdown; charset=utf-8');
    responseHeaders.set('Content-Disposition', `attachment; filename="${newsWatchDraft.filename}"`);
    body = newsWatchDraft.markdown;
  } else if (url.pathname === scriptPath) {
    responseHeaders.set('Content-Type', 'text/javascript; charset=utf-8');
    body = client;
  } else {
    body = draftPage(enrollment, source);
    responseHeaders.set('Content-Type', 'text/html; charset=utf-8');
    responseHeaders.set('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'");
    responseHeaders.set('Link', `<${newsWatchDraft.template_url}>; rel="alternate"; type="text/markdown"`);
  }
  return new Response(request.method === 'HEAD' ? null : body, { headers: responseHeaders });
}
