import { appearanceHead } from './web-appearance';
import { escape } from './page';
import { newsWatchPath as path, publicFooter, publicHeader } from './public-shell';
import { newsWatchHeading as heading, newsWatchFields as fields } from './news-watch-format';
import client from './public-news-watch-draft.js.txt?raw';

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
  filename: 'news-watch-edition-1.md',
  instructions: 'Save the Markdown locally and replace the three bracketed prompts. Reopen the file when the next check comes due.',
  markdown: article(field => `[${field.prompt}]`),
  continue_in_project: continuation,
};

const scriptPath = path + '.js';
const draftPage = `<!doctype html><html lang="en"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1"><title>Draft your first News Watch edition · Augnes</title>
  ${appearanceHead}<link rel="stylesheet" href="/auth/style.css"><link rel="alternate" type="text/markdown" href="${newsWatchDraft.template_url}">
  <script defer src="${scriptPath}"></script></head><body class="public-page">${publicHeader({recipient:true,active:'news'})}
  <main id="main" tabindex="-1" class="news-watch-draft">
  <p class="record-context">News Watch / Edition 1</p>
  <h1>Draft your first News Watch edition</h1>
  <p class="public-lead">Start with your own question and a dated source. No account is needed. <a href="${newsWatchDraft.template_url}" download="${newsWatchDraft.filename}">Download the blank Markdown template</a> to use your own editor.</p>
  <div class="edition-layout">
  <form id="edition" method="dialog" data-filename="${newsWatchDraft.filename}">
    <fieldset disabled aria-label="Edition draft">
    ${fields.map(({name, label, prompt}) => `<label for="${name}">${label}</label>
      <p class="hint" id="${name}-hint">${escape(prompt)}</p>
      <textarea id="${name}" name="${name}" aria-describedby="${name}-hint" rows="4" required></textarea>`).join('\n')}
    <p class="hint">All three fields are required. Download your draft before leaving this page.</p>
    <div class="public-actions"><button class="primary" type="submit">Download my draft</button>
      <code>${newsWatchDraft.filename}</code></div>
    <p role="status" id="draft-status"></p>
    </fieldset>
  </form>
  <aside aria-label="Using your edition">
  <section class="record-evidence" aria-labelledby="preview-title">
    <h2 id="preview-title">Markdown template</h2>
    <pre id="edition-preview" translate="no">${article(field => `<span data-field="${field.name}">[${escape(field.prompt)}]</span>`)}</pre>
    <p>Keep the download and rename it for the story and date. The blank and completed files share a name.
      This page won’t reopen your draft or send it to a project.</p>
  </section>
  <section class="record-handoff"><h2>Pick it up in Augnes</h2>
  <p>When the source changes, open the file in your editor and compare the two editions.
    <a href="https://github.com/hynk-studio/augnes/blob/main/docs/NEWS_WATCH.md#compare-two-archived-drought-maps">See a drought map comparison on GitHub</a>.</p>
  <p id="project-instructions">${escape(continuation.instructions)}</p>
  <p><a id="continue-in-project" href="${continuation.url}" aria-describedby="project-instructions">Continue in a project</a> · <a href="${continuation.guide_url}">Read the steps for using your draft</a></p>
  </section></aside></div>
  </main>${publicFooter()}</body></html>`;

export function newsWatchDraftResponse(request: Request, url: URL, headers: Record<string,string>) {
  if (![path, newsWatchDraft.template_url, scriptPath].includes(url.pathname)) return;
  if (request.method !== 'GET' && request.method !== 'HEAD')
    return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET, HEAD' } });
  const responseHeaders = new Headers(headers);
  let body = draftPage;
  if (url.pathname === newsWatchDraft.template_url) {
    responseHeaders.set('Content-Type', 'text/markdown; charset=utf-8');
    responseHeaders.set('Content-Disposition', `attachment; filename="${newsWatchDraft.filename}"`);
    body = newsWatchDraft.markdown;
  } else if (url.pathname === scriptPath) {
    responseHeaders.set('Content-Type', 'text/javascript; charset=utf-8');
    body = client;
  } else {
    responseHeaders.set('Content-Type', 'text/html; charset=utf-8');
    responseHeaders.set('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'");
    responseHeaders.set('Link', `<${newsWatchDraft.template_url}>; rel="alternate"; type="text/markdown"`);
  }
  return new Response(request.method === 'HEAD' ? null : body, { headers: responseHeaders });
}
