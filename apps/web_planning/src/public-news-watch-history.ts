import { inboxPath, type publicGraph } from './news-watch-queue';
import { escape } from './page';
import { publicFooter, publicHeader, newsWatchPath, newsWatchStartPath as path } from './public-shell';
import { appearanceHead } from './web-appearance';
import archive from './news-watch-ai-history.json';
import client from './public-news-watch-history.js.txt?raw';
import style from './public-news-watch-history.css.txt?raw';

const draftPrefix = newsWatchPath + '/from/';
export const aiHistory = { html: path, json: path + '.json', schema: archive.schema, proposal: archive.proposal.schema };
const files = new Map([
  [aiHistory.json, ['application/json', JSON.stringify(archive)]],
  [path + '.js', ['text/javascript', client]],
  [path + '.css', ['text/css', style]],
]);

// An exact path can offer an example, never supply arbitrary draft text.
const records = new Map(archive.nodes.map(node => [node.id, node]));
export function historyDraftSource(pathname: string) {
  if (!pathname.startsWith(draftPrefix)) return;
  const parts = pathname.slice(draftPrefix.length).split('/for/');
  const node = records.get(parts[0]);
  const prompt = archive.questions.find(q => q.id === (parts[1] ?? parts[0]));
  if (!node || parts.length > 2 || (parts.length === 2 && !prompt)) return;
  return {node, prompt};
}

type HistoryNode = typeof archive.nodes[number];

function citation(node: HistoryNode) {
  return `${node.date} · ${node.source} · ${node.title}\n${node.url}\n${node.summary}`
    + (node.additionalUrl ? '\n' + node.additionalUrl : '');
}

// Use only the bundled archive. A question can survive several hops, so the
// selected source and the question source need not share a direct edge.
function draftEvidence(selected: HistoryNode, origin: HistoryNode, selection: string) {
  const lines = [
    citation(selected),
    `AI history through ${archive.asOf} · ${path}#${selection}`,
    `Question source (${origin.id}) · ${citation(origin)}`,
  ];
  const cited = new Set([selected.id, origin.id]);
  const edge = archive.edges.find(e => cited.has(e.from) && cited.has(e.to));
  if (edge) lines.push(`${edge.from} → ${edge.to} · ${edge.type} · ${edge.reason}`);
  for (const group of archive.overlap) {
    if (!group.members.includes(selected.id) && !group.members.includes(origin.id)) continue;
    lines.push(`Shared claim · ${group.claim} (${group.members.join(', ')})`);
    for (const id of group.members) {
      if (cited.has(id)) continue;
      const member = records.get(id)!;
      lines.push(`${id} · ${member.source} · ${member.url}`);
      if (member.additionalUrl) lines.push(member.additionalUrl);
      cited.add(id);
    }
  }
  return lines.join('\n');
}

export function historyExample({node, prompt}: NonNullable<ReturnType<typeof historyDraftSource>>) {
  const selection = node.id + (prompt && prompt.id !== node.id ? '/for/' + prompt.id : '');
  const question = prompt?.question ?? `What changed after “${node.title}”?`;
  const trigger = prompt?.recheck ?? 'When a later release, correction or independent study changes this account.';
  const origin = prompt && prompt.id !== node.id ? records.get(prompt.id) : undefined;
  const source = origin ? draftEvidence(node, origin, selection) : citation(node);
  return `<div class="fold-strip fold-archive">
    <a href="${path}#${selection}" target="_blank" rel="noopener">${escape(node.title)}
      <small>AI history ↗ · ${escape(node.source)} · ${node.date}</small>
      <small data-offer-question>${escape(question)}</small></a>
    <a href="${escape(node.url)}" target="_blank" rel="noreferrer">Read source ↗</a>
    <button type="button" id="draft-example" hidden data-undo="Undo import" data-question="${escape(question)}"
      data-source="${escape(source)}" data-trigger="${escape(trigger)}">Use question and source</button>
  </div>`;
}

type Collection = Awaited<ReturnType<typeof publicGraph>>;
function historyPage(collection:Collection) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>AI history · News Watch · Augnes</title>
  ${appearanceHead}<link rel="stylesheet" href="/auth/style.css">
  <link rel="stylesheet" href="${path}.css">
  <link rel="alternate" type="application/json" href="${aiHistory.json}">
  <script defer src="${path}.js"></script></head>
  <body class="public-page nw-page">${publicHeader({recipient:true, active:'news', surface:'news'})}
  <main id="main" tabindex="-1" class="nw-history" data-draft="${draftPrefix}">
    <div id="nw-fallback">
      <h1>AI history</h1>
      <p>Open the <a href="${aiHistory.json}">full graph (JSON)</a> or start with a question.</p>
        ${archive.questions.map(q => {
          const node = archive.nodes.find(n => n.id === q.id)!;
          return `<h2>${escape(q.question)}</h2><a href="${escape(node.url)}" rel="noreferrer">${escape(node.title)}</a> · <a href="${draftPrefix}${node.id}">Draft from this source</a>`;
        }).join('')}
      <p><a href="${newsWatchPath}">Start a blank draft</a></p>
    </div>
    <div id="nw-app" hidden>
      <div class="nw-toolbar">
        <h1>AI history</h1>
        <div id="nw-finder" role="search">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="M15 15L21 21"/></svg>
          <input type="search" id="nw-search" aria-label="Search sources" placeholder="Title, publisher, year or ID" autocomplete="off" aria-controls="nw-suggest" aria-expanded="false">
          <kbd>/</kbd><div id="nw-suggest" hidden></div>
        </div>
        <button id="nw-filters" aria-haspopup="dialog"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h5m4 0h9M3 17h9m4 0h5"/><circle cx="10" cy="7" r="2"/><circle cx="14" cy="17" r="2"/></svg>Filters<span id="nw-fc"></span></button>
        <div class="nw-toggle" role="group" aria-label="View">
          <button id="nw-web" aria-pressed="true">Graph</button><button id="nw-list" aria-pressed="false">List</button>
        </div>
        <a class="action-link" href="${newsWatchPath}" target="_blank" rel="noopener">Blank draft ↗</a>
      </div>
      <div class="nw-strip">
        <span id="nw-count" role="status"></span>
        <button id="nw-reset" hidden>Reset</button>
        <div id="nw-legend" role="group" aria-label="Filter by topic"></div>
        <button id="nw-info" aria-haspopup="dialog" aria-label="Graph guide" title="Graph guide">?</button>
      </div>
      <div class="nw-body">
        <section id="nw-field" aria-label="Explore the collection">
          <div id="nw-canvas" tabindex="0" role="group" aria-label="Timeline. Use arrows to inspect a source and Enter to open it. Use List for all titles.">
            <svg id="nw-graph" aria-hidden="true"></svg>
            <div id="nw-tip" role="status" hidden></div>
          </div>
          <div id="nw-zoom">
            <button id="nw-zin" aria-label="Zoom in">+</button><button id="nw-zout" aria-label="Zoom out">−</button>
            <button id="nw-home" aria-label="Fit graph" title="Fit graph"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9V3h6M15 3h6v6m0 6v6h-6m-6 0H3v-6"/><circle cx="12" cy="12" r="2"/></svg></button>
          </div>
          <div id="nw-results" hidden></div>
          <div id="nw-empty" hidden>No matching sources. <button id="nw-undo">Reset filters</button></div>
        </section>
        <aside id="nw-panel" aria-label="Source details" hidden></aside>
      </div>
      <div class="nw-foot">
        <span>Follow a question</span>
        <button data-question="c2">Productivity</button>
        <button data-question="b1">MCP adoption</button>
        <button data-question="e1">Coding tests</button>
        ${'inbox' in collection.proposal ? `<a href="${inboxPath}" class="nw-reviews">Reviews</a>` : ''}
        <a href="${aiHistory.json}">Full graph (JSON)</a>
      </div>
    </div>
    <dialog id="nw-menu" aria-labelledby="nw-menu-title">
      <div class="nw-row"><h2 id="nw-menu-title">Filters</h2><button data-dismiss aria-label="Close filters">×</button></div>
      <label>Topic<select id="nw-topic"></select></label>
      <label>Year<select id="nw-time"></select></label>
      <label>Relationship<select id="nw-type"></select></label>
      <p>Combine filters with your search. Open a source to see its direct connections across all topics and years.</p>
      <div class="nw-row"><button id="nw-clear">Clear filters</button><button class="primary" id="nw-apply">Apply</button></div>
    </dialog>
    <dialog id="nw-guide" aria-labelledby="nw-guide-title">
      <div class="nw-row"><h2 id="nw-guide-title">Reading the graph</h2><button data-dismiss aria-label="Close guide">×</button></div>
      <p>Each dot is a dated source. Larger dots have more direct links. Color shows topic. Dashed lines mark comparisons. Gold highlights the selected source and its direct connections.</p>
      <p>Read left to right on wide screens, top to bottom in portrait. Busy years get more room. Positions within a day are editorial.</p>
      <p>Select a source to inspect the evidence or start a draft. Zoom with the controls, wheel or pinch, then drag to pan. Use / for search, arrow keys and Enter on the graph, or switch to List.</p>
      <p>Curated through ${archive.asOf} · <a href="${aiHistory.json}">Open graph JSON</a></p>
    </dialog>
    <dialog id="nw-contribute" aria-labelledby="nw-proposal-title"><div id="nw-form"></div></dialog>
    <script id="nw-data" type="application/json">${JSON.stringify(collection).replaceAll('<','\\u003c')}</script>
  </main>${publicFooter()}</body></html>`;
}

export function historyResponse(request: Request, pathname: string, headers: Record<string,string>, collection:Collection=archive) {
  const file = files.get(pathname);
  if (pathname !== path && !file) return;
  if (request.method !== 'GET' && request.method !== 'HEAD')
    return new Response(null, {status:405, headers:{...headers, Allow:'GET, HEAD'}});
  const response = new Headers(headers);
  response.set('Content-Type', (file ? file[0] : 'text/html') + '; charset=utf-8');
  if (!file) {
    response.set('Link', `<${aiHistory.json}>; rel="alternate"; type="application/json"`);
    const connect='inbox' in collection.proposal ? " connect-src 'self';" : '';
    response.set('Content-Security-Policy', `default-src 'none'; script-src 'self'; style-src 'self';${connect} img-src 'self'; font-src 'self'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'`);
  }
  return new Response(request.method === 'HEAD' ? null : file ? (pathname===aiHistory.json && collection!==archive ? JSON.stringify(collection) : file[1]) : historyPage(collection), {headers:response});
}
