import { foldMark } from './fold-graphics';
import type { Environment } from './access';
import { escape } from './page';
import { publicOrigin } from './recipient-origins';

// Only the public catalogue supplies these paths. Never reuse a visit URL,
// a directory listing, a sign-in return path or text from a visitor.
export function resultCopy(env:Environment, activity:{id:string; project:string; result:string; path:string},
  hint:string, option?:{id:string; label:string}) {
  const {id,project,result,path} = activity;
  const url = new URL(path,publicOrigin(env)).href;
  return `<div class="result-copy" hidden data-activity="${escape(url)}" data-title="${escape(project + ' · ' + result)}">
    ${option ? `<label><input type="checkbox" id="${option.id}" autocomplete="off">${escape(option.label)}</label>` : ''}
    <h3 id="${id}-preview">${foldMark('prior')}Copy preview</h3>
    <p class="hint result-hint">${escape(hint)}</p>
    <pre tabindex="0" aria-labelledby="${id}-preview" hidden></pre>
    <button type="button" class="primary" disabled aria-describedby="${id}-privacy">Copy my result</button>
    <p role="status"></p>
    <p class="hint" id="${id}-privacy">Only the preview is copied. The link opens the activity without your answers. Copying does not save or submit them.</p>
  </div>`;
}
