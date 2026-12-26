import { escape } from './page';
import { publicFooter, publicHeader, newsWatchPath } from './public-shell';
import { appearanceHead } from './web-appearance';
import archive from './news-watch-ai-history.json';
import client from './public-news-watch-history.js.txt?raw';
import style from './public-news-watch-history.css.txt?raw';

const path = '/news-watch/ai-history';
const draftPrefix = newsWatchPath + '/from/';
export const aiHistory = { html: path, json: path + '.json', schema: archive.schema };
const files = new Map([
  [aiHistory.json, ['application/json', JSON.stringify(archive)]],
  [path + '.js', ['text/javascript', client]],
  [path + '.css', ['text/css', style]],
]);

// An exact path can offer an example, never supply arbitrary draft text.
const examples = new Map(archive.nodes.map(node => [draftPrefix + node.id, node]));
export function historyDraftSource(pathname: string) {
  return examples.get(pathname);
}

export function historyExample(node: typeof archive.nodes[number]) {
  const prompt = archive.questions.find(q => q.id === node.id);
  const question = prompt?.question ?? `What changed after “${node.title}”?`;
  const trigger = prompt?.recheck ?? 'When a later release, correction or independent study changes this account.';
  const source = `${node.date} · ${node.source} · ${node.title}\n${node.url}\n${node.summary}`
    + (node.additionalUrl ? '\n' + node.additionalUrl : '');
  return `<div class="fold-strip fold-archive">
    <a href="${path}#${node.id}" target="_blank" rel="noopener">${escape(node.title)}
      <small>AI history · ${escape(node.source)} · ${node.date}</small></a>
    <button type="button" id="draft-example" hidden data-question="${escape(question)}"
      data-source="${escape(source)}" data-trigger="${escape(trigger)}">Use this source</button>
  </div>`;
}

function historyPage() {
  const {nodes, edges} = archive;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>AI history · News Watch · Augnes</title>
  ${appearanceHead}<link rel="stylesheet" href="/auth/style.css">
  <link rel="stylesheet" href="${path}.css">
  <link rel="alternate" type="application/json" href="${aiHistory.json}">
  <script defer src="${path}.js"></script></head>
  <body class="public-page">${publicHeader({recipient:true, active:'news'})}
  <main id="main" tabindex="-1" class="nw-history" data-draft="${draftPrefix}">
    <div class="nw-heading">
      <div><a href="${newsWatchPath}">News Watch</a><h1>AI history</h1></div>
      <div class="nw-stats">As of ${archive.asOf} · <a href="${aiHistory.json}">Full graph (JSON)</a></div>
    </div>
    <div id="nw-tools" hidden>
      <button id="nw-map" aria-haspopup="dialog">
        <span><strong>Explore timeline →</strong>${nodes.length} sources · ${edges.length} links</span>
        <svg aria-hidden="true" id="nw-overview" viewBox="0 0 810 112" preserveAspectRatio="none"></svg>
        <span class="nw-years">${nodes[0].date.slice(0,4)} – ${nodes[nodes.length-1].date.slice(0,4)}</span>
      </button>
      <div class="nw-search" role="search">
        <input type="search" id="nw-search" aria-label="Search all sources" placeholder="Title, publisher, year or ID" autocomplete="off">
        <select id="nw-topic" aria-label="Filter sources by topic"></select>
        <button id="nw-all">All sources</button>
      </div>
    </div>
    <div class="nw-body">
      <nav id="nw-questions" aria-label="Questions and topics" hidden></nav>
      <section id="nw-panel" aria-label="Source explorer" tabindex="-1">
        <p>Choose a starting question in the interactive view, or follow a source below. The full graph includes every dated record and link.</p>
        ${archive.questions.map(q => {
          const node = nodes.find(n => n.id === q.id)!;
          return `<h2>${escape(q.question)}</h2><a href="${escape(node.url)}" rel="noreferrer">${escape(node.title)}</a> · <a href="${draftPrefix}${node.id}">Draft from this source</a>`;
        }).join('')}
      </section>
    </div>
    <dialog id="nw-timeline" aria-labelledby="nw-map-title">
      <div class="nw-map-head">
        <h2 id="nw-map-title">AI timeline</h2>
        <select id="nw-year" aria-label="Jump to year"></select>
        <button id="nw-close">Close</button>
      </div>
      <p id="nw-legend"></p>
      <div id="nw-scroll" tabindex="0" role="region" aria-label="Sources in date order">
        <div id="nw-network"></div>
      </div>
    </dialog>
    <script id="nw-data" type="application/json">${JSON.stringify(archive).replaceAll('<','\\u003c')}</script>
  </main>${publicFooter()}</body></html>`;
}

export function historyResponse(request: Request, pathname: string, headers: Record<string,string>) {
  const file = files.get(pathname);
  if (pathname !== path && !file) return;
  if (request.method !== 'GET' && request.method !== 'HEAD')
    return new Response(null, {status:405, headers:{...headers, Allow:'GET, HEAD'}});
  const response = new Headers(headers);
  response.set('Content-Type', (file ? file[0] : 'text/html') + '; charset=utf-8');
  if (!file) {
    response.set('Link', `<${aiHistory.json}>; rel="alternate"; type="application/json"`);
    response.set('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'");
  }
  return new Response(request.method === 'HEAD' ? null : file ? file[1] : historyPage(), {headers:response});
}
