import { appearanceHead } from './web-appearance';
import { escape } from './page';
import { newsWatchPath as path, publicFooter, publicHeader } from './public-shell';
import { newsWatchHeading as heading, newsWatchFields as fields } from './news-watch-format';
import client from './public-news-watch-draft.js.txt?raw';
import { publicDroughtExample } from './news-watch-drought';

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
  html: path,
  template_url: path + '.md',
  archived_comparison_url: '/news-watch/drought.json',
  filename: 'news-watch-template.md',
  instructions: 'Save the Markdown locally and replace the three bracketed prompts. Reopen the file when the next check comes due.',
  markdown: article(field => `[${field.prompt}]`),
  continue_in_project: continuation,
};

const scriptPath = path + '.js';
const draftPage = (enrollment?:string) => `<!doctype html><html lang="en"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1"><title>News Watch · Augnes</title>
  ${appearanceHead}<link rel="stylesheet" href="/auth/style.css"><link rel="alternate" type="text/markdown" href="${newsWatchDraft.template_url}">
  <script defer src="${scriptPath}"></script></head><body class="public-page">${publicHeader({recipient:true,active:'news'})}
  <main id="main" tabindex="-1" class="news-watch-draft">
  <p class="record-context">News Watch / Edition 1</p>
  <div class="public-title"><h1>Draft a News Watch edition</h1>
    <a href="${newsWatchDraft.template_url}" download="${newsWatchDraft.filename}">Download blank template</a></div>
  <p class="public-lead">Track one question over time. No account or model needed. Download the Markdown to keep your work.</p>
  <p>Try comparing the December 1 and 8, 2026 U.S. Drought Monitor editions.
    <a href="${newsWatchDraft.archived_comparison_url}">Read the archived area tables and source checks (JSON)</a></p>
  <p id="draft-origin" role="status" hidden></p>
  <div class="edition-layout">
  <form id="edition" method="dialog">
    <fieldset disabled aria-label="Edition draft">
    ${fields.map(({name, label, prompt}) => `<label for="${name}">${label}</label>
      <p class="hint" id="${name}-hint">${escape(prompt)}</p>
      <textarea id="${name}" name="${name}" aria-describedby="${name}-hint" rows="4" required></textarea>`).join('\n')}
    <p id="draft-state" role="status">Fill in all three fields. This page does not autosave.</p>
    <div class="public-actions"><button class="primary" type="submit" aria-describedby="draft-state">Download my draft</button>
      <code id="draft-name"></code></div>
    <p role="status" id="draft-status"></p>
    <p role="status" id="draft-capacity" hidden></p>
    </fieldset>
  </form>
  <aside aria-label="Using your edition">
  <section class="record-evidence" aria-labelledby="preview-title">
    <h2 id="preview-title">Markdown template</h2>
    <pre id="edition-preview" translate="no">${article(field => `<span data-field="${field.name}">[${escape(field.prompt)}]</span>`)}</pre>
    <p>Keep the file on your device. When the source changes, open it in your editor to compare editions.</p>
  </section>
  <section class="record-handoff"><h2>Use your file in a project</h2>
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
  if (![path, newsWatchDraft.template_url, newsWatchDraft.archived_comparison_url, scriptPath].includes(url.pathname)) return;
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
    body = draftPage(enrollment);
    responseHeaders.set('Content-Type', 'text/html; charset=utf-8');
    responseHeaders.set('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'");
    responseHeaders.set('Link', `<${newsWatchDraft.template_url}>; rel="alternate"; type="text/markdown"`);
  }
  return new Response(request.method === 'HEAD' ? null : body, { headers: responseHeaders });
}
