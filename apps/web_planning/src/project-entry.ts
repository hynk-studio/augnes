import { loungeActivities } from './public-activities';
import { appearanceHead } from './web-appearance';
import type { Access } from './access';
import { escape } from './page';
import { workspaceHeader, workspaceHeading, type WorkspaceEntry } from './workspace-home';

const fallingwater = loungeActivities.find(activity => activity.id === 'watch');
const visibilityChoice = `<fieldset id="project-visibility">
  <legend>Project visibility</legend>
  <div class="visibility-options">
    <label><input type="radio" id="project-private" name="visibility" value="private" autocomplete="off" checked>
      <span><strong>Private project</strong><span class="hint">Work privately or invite reviewers. You can publish a page later.</span></span></label>
    <label><input type="radio" id="project-public" name="visibility" value="public" autocomplete="off">
      <span><strong>Public project</strong><span class="hint">Choose what appears in Explore. The page goes live when you select Publish listing.</span></span></label>
  </div>
  <p class="hint">Your plan, work history and original files stay private. You choose what to share separately.</p>
</fieldset>`;

export function projectEntryPage(csrf:string,a:Access,entry:WorkspaceEntry,received='',other=''){
  const managed=a.betaAuthor||a.betaPortfolio;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="csrf-token" content="${escape(csrf)}"><title>Projects · Augnes</title>${appearanceHead}<link rel="stylesheet" href="/style.css"><script src="/projects.js" defer></script></head><body>
  <a class="skip" href="#workspace-projects">Skip to your projects</a>${workspaceHeader(a.signout,entry,true,true,'workspace')}
  ${a.local?'<p class="local-banner">Disposable controlled identities · not hosted independent-user adoption</p>':''}
  <main id="project-entry"${a.betaAuthor?' data-beta-author':''}${received?' data-received-work':''}>${workspaceHeading(entry)}
  ${received}
  <section aria-labelledby="workspace-projects">
  <div class="project-heading"><h2 id="workspace-projects" tabindex="-1">Your projects</h2>
    ${entry.accountOverview?'<a href="/account/overview#heading-owned">Find the latest save in each project</a>':''}</div>
  ${managed?'<div id="project-usage" hidden></div>':''}
  <p id="project-status" tabindex="-1" role="status" aria-live="polite"></p>
  <form id="project-filter" role="search" aria-label="Your projects" hidden>
    <label for="project-query">Find a project by name
      <input id="project-query" type="search" aria-controls="projects" maxlength="120" autocomplete="off"></label>
    ${managed?`<label id="project-state-label" hidden>Show projects
      <select id="project-state" aria-controls="projects"><option value="">All</option><option value="active">Active</option><option value="archived">Archived</option></select>
    </label><button type="submit" id="find-projects" hidden>Find projects</button>
    <button id="start-project" type="button" class="primary" hidden>${a.betaAuthor||entry.directory?'New project':'New private project'}</button>`:''}
    <p id="project-matches" class="hint" role="status"></p>
  </form>
  <ul id="projects"></ul><button id="projects-more" hidden>More projects</button><button id="projects-refresh">Refresh projects</button>
  <details id="project-creation"${a.betaAuthor?' hidden':''}><summary>${entry.directory?'Create a project':a.betaAuthor?'Create your private project':'Create a continuing project'}</summary>
  ${a.betaAuthor&&a.lifecycle?'<p>The first work is saved with this project and uses no additional work slot.</p>':''}
  ${a.betaPortfolio&&!a.betaAuthor?'<p>A project created here is separate from your beta projects and uses no beta slots.</p>':''}
  ${entry.directory?'':'<p>Start with a short plan. It stays in this web workspace. You can revise it later or add separate work. No model or collaborator is required.</p>'}
  <form id="project-create"><fieldset id="project-fields">
  ${entry.directory?visibilityChoice:''}
  <details id="project-templates"><summary>Use a template</summary>
  <label for="project-template">Project template</label><select id="project-template"><option value="">No template</option><option value="news-watch">News Watch</option><option value="design-review">Design Review · Fallingwater</option></select>
  <p id="design-template-preview" hidden>Use the two simulated clips from the Fallingwater study kit. Save them under Files and review one at a time.${entry.directory && fallingwater?` <span>Try the public exercise or read the AI brief without sharing project files.</span> <a href="${fallingwater.path}" target="_blank" rel="noopener noreferrer">public exercise</a> · <a href="/connect#tools/choose/${fallingwater.id}" target="_blank" rel="noopener noreferrer">public AI brief</a>`:''}</p>
  <p id="project-template-preview" hidden>Edit the starting plan below. After creating the project, you can save editorial rules and write a first article that cites the edition of the rules it used.</p>
  </details>
  <div class="plan-fields">
    <div><label for="project-name">Project name</label><input id="project-name" required maxlength="120"></div>
    <div><label for="project-purpose">What are you trying to do?</label><textarea id="project-purpose" required maxlength="2000"></textarea></div>
    <div><label for="project-judgment">What do you think so far?</label><textarea id="project-judgment" required maxlength="2000" aria-describedby="judgment-help"></textarea>
      <p id="judgment-help" class="hint">A tentative idea or a reason you’re still unsure is enough.</p></div>
    <div><label for="project-source">What is that based on?</label><input id="project-source" required maxlength="256" aria-describedby="attribution-help">
      <p id="attribution-help" class="hint">Name the source, or credit yourself if it’s your own starting point.</p></div>
    <div><label for="project-unfinished">What is still open?</label><textarea id="project-unfinished" required maxlength="500"></textarea></div>
    <div><label for="project-next">What will you do next?</label><textarea id="project-next" required maxlength="500"></textarea></div>
  </div>
  <label for="project-criterion">First success criterion (optional)</label><textarea id="project-criterion" maxlength="500" aria-describedby="project-criterion-hint"></textarea>
  <p class="hint" id="project-criterion-hint">What evidence would let you judge the result? Leave this blank to use the next action as the first criterion. You can edit it later.</p>
  </fieldset><button type="submit" id="project-submit" class="primary">Create private project</button></form></details>
  </section>${other}</main></body></html>`;
}
