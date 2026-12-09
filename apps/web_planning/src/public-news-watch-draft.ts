import { escape } from './page';
import { publicBrowseHeader } from './public-research';
import client from './public-news-watch-draft.js.txt?raw';

const path = '/news-watch/first-edition';
const heading = '# News Watch · Edition 1';
const fields = [
  { name: 'question', label: 'Reporting question', prompt: 'What question do you want to follow across editions?' },
  { name: 'source', label: 'First source', prompt: 'Give the source title, its date and a link or passage you can find again.' },
  { name: 'trigger', label: 'Next check', prompt: 'What release, correction or observation would make you revisit the question?' },
];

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
};

const scriptPath = path + '.js';
const draftPage = `<!doctype html><html lang="en"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1"><title>Draft your first News Watch edition · Augnes</title>
  <link rel="stylesheet" href="/auth/style.css"><link rel="alternate" type="text/markdown" href="${newsWatchDraft.template_url}">
  <script defer src="${scriptPath}"></script></head><body>${publicBrowseHeader}
  <main class="news-watch-draft"><h1>Draft your first News Watch edition</h1>
  <p>Start with one question, a dated source and a reason to check again. Your draft stays on your device.</p>
  <form id="edition" method="dialog" data-filename="${newsWatchDraft.filename}" hidden>
    ${fields.map(({name, label, prompt}) => `<label for="${name}">${label}</label>
      <p class="hint" id="${name}-hint">${escape(prompt)}</p>
      <textarea id="${name}" name="${name}" aria-describedby="${name}-hint" rows="2" required></textarea>`).join('\n')}
    <div class="actions"><button class="primary" type="submit">Download my draft</button></div>
    <p role="status" id="draft-status"></p>
  </form>
  <template id="article">${article(field => `<span data-field="${field.name}"></span>`)}</template>
  <p><a href="${newsWatchDraft.template_url}" download="${newsWatchDraft.filename}">Download the blank Markdown template</a> to fill it in with your own editor.</p>
  <p><a href="https://github.com/hynk-studio/augnes/blob/main/docs/NEWS_WATCH.md#start-or-resume-a-story">How to continue the story in a project</a></p>
  </main></body></html>`;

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
