import { publicFooter, publicHeader, newsWatchStartPath } from './public-shell';
import { appearanceHead } from './web-appearance';
import { inboxPath, states } from './news-watch-queue';
import graph from './news-watch-ai-history.json';

export function inboxPage(owner:boolean) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Link reviews · News Watch · Augnes</title>${appearanceHead}
    <link rel="stylesheet" href="${inboxPath}.css">
    <script defer src="${inboxPath}.js"></script></head><body class="public-page">
    ${publicHeader({surface:'inbox', recipient:!owner,canExplore:!owner,active:'news'})}
    <main id="main" class="nw-inbox" tabindex="-1">
      <div class="nw-line"><a href="${owner?'/':newsWatchStartPath}">← ${owner?'Workspace':'AI history'}</a>
        <span>News Watch / ${graph.asOf}</span></div>
      <h1>Link reviews</h1>
      <p id="intro">Read the target passage before making a decision. Only publisher-approved links appear on the graph.</p>
      <p id="status" role="status" aria-live="polite">Opening the inbox…</p>
      <noscript>JavaScript is required to review proposals.</noscript>
      <details id="import" hidden>
        <summary>Send a saved proposal</summary>
        <p>Choose a local JSON file to preview it. Only send public evidence. Review notes are visible to the contributor and editors.</p>
        <input type="file" id="file" accept=".json,application/json" aria-label="Proposal file">
        <pre id="preview"></pre>
        <button class="primary" id="send" disabled>Send for review</button>
      </details>
      <nav id="filters" aria-label="Review status">
        ${[...states,'all'].map(s=>`<a href="?state=${s}" data-status="${s}">${s[0].toUpperCase()+s.slice(1)}</a>`).join('')}
      </nav>
      <section id="items" aria-label="Link proposals"></section>
      <a id="more" hidden>More proposals →</a>
      <template id="editor">
        <form>
          <label>Decision<select required name="action"><option value="">Choose an action</option></select></label>
          <fieldset hidden><legend>Revised proposal</legend>
            <label>Relationship<select name="type">${[...new Set(graph.edges.map(e=>e.type))].sort().map(t=>`<option value="${t}">${t}</option>`).join('')}</select></label>
            <label>Passage in the target source<textarea name="locator" maxlength="300" rows="3"></textarea></label>
            <label>What does it establish?<textarea name="reason" maxlength="1500" rows="5"></textarea></label>
          </fieldset>
          <label>Review note<textarea name="note" maxlength="800" rows="3" required placeholder="Explain the evidence and your decision. The contributor can read this."></textarea></label>
          <label hidden class="nw-consent"><input type="checkbox" name="confirm"><span></span></label>
          <button class="primary" disabled>Record decision</button>
        </form>
      </template>
    </main>${publicFooter()}</body></html>`;
}
