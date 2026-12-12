import type { Access } from './access';
import { escape } from './page';
import { workspaceHeader, workspaceHeading, type WorkspaceEntry } from './workspace-home';

export function projectEntryPage(csrf:string,a:Access,entry:WorkspaceEntry,received='',other=''){
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="csrf-token" content="${escape(csrf)}"><title>Your workspace · Augnes</title><link rel="stylesheet" href="/style.css"><script src="/projects.js" defer></script></head><body>
  ${workspaceHeader(a.signout,entry,true)}
  ${a.local?'<p class="local-banner">Disposable controlled identities · not hosted independent-user adoption</p>':''}
  <main id="project-entry"${a.betaAuthor?' data-beta-author':''}${received?' data-received-work':''}>${workspaceHeading(entry)}
  ${received}
  <section aria-labelledby="workspace-projects"><h2 id="workspace-projects" tabindex="-1">Your projects</h2>
  <p id="project-status" role="status" aria-live="polite"></p><ul id="projects"></ul><button id="projects-more" hidden>More projects</button><button id="projects-refresh">Refresh projects</button>
  <details id="project-creation"${a.betaAuthor?' hidden':''}><summary>${a.betaAuthor?'Create your private project':'Create a continuing project'}</summary><p>${a.betaAuthor?'Save the purpose and next step for your first work item. You can then open a file request from that work.':'This starts ordinary authored work, not accepted truth or execution authority. You can also keep standalone tasks inside any selected project.'}</p>
  <form id="project-create"><fieldset id="project-fields">
  <details id="project-templates"><summary>Use a template</summary>
  <label for="project-template">Project template</label><select id="project-template"><option value="">No template</option><option value="news-watch">News Watch</option></select>
  <p id="project-template-preview" hidden>Edit the starting plan below. After creating the project, you can save editorial rules and write a first article that cites the edition of the rules it used.</p>
  </details>
  <label for="project-name">Project name</label><input id="project-name" required maxlength="120">
  <label for="project-purpose">Continuing purpose</label><textarea id="project-purpose" required maxlength="2000"></textarea>
  <label for="project-judgment">Current judgment (your interpretation)</label><textarea id="project-judgment" required maxlength="2000"></textarea>
  <label for="project-source">Source / attribution for that judgment</label><input id="project-source" required maxlength="256">
  <label for="project-unfinished">Unfinished work or open question</label><textarea id="project-unfinished" required maxlength="500"></textarea>
  <label for="project-next">Next meaningful action</label><textarea id="project-next" required maxlength="500"></textarea>
  <label for="project-criterion">First success criterion (optional)</label><textarea id="project-criterion" maxlength="500" aria-describedby="project-criterion-hint"></textarea>
  <p class="hint" id="project-criterion-hint">What evidence would let you judge the result? Leave this blank to use the next action as the first criterion. You can edit it later.</p>
  </fieldset><button type="submit" id="project-submit">Create private project</button></form></details>
  </section>${other}</main></body></html>`;
}
