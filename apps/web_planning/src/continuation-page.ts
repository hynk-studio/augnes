import { foldTemplates } from './fold-graphics';
import { appearanceHead } from './web-appearance';
import { sharedHomeEnabled, type Access } from './access';
import { escape } from './page';
import { questionFields } from './follow-up-questions';

const conditionLabels = {
  edition:'Source edition or release', period:'Period', as_of:'Reference date or time', region:'Region',
  unit:'Unit', denominator:'Denominator', correction:'Correction',
};
import { workspaceHeader, type WorkspaceEntry } from './workspace-home';
export function continuationPage(s:Access,csrf:string,id:string,mode:'manage'|'continue'|'read-only',entry:WorkspaceEntry) {
  const manage=mode==='manage',readOnly=mode==='read-only';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="csrf-token" content="${escape(csrf)}"><meta name="workspace" content="${s.workspace_id}"><meta name="project" content="${s.project_id}"><meta name="continuation-id" content="${id}"><meta name="continuation-mode" content="${mode}"><title>${manage?'Share work':readOnly?'Read shared work':'Continue shared work'} · Augnes</title>${appearanceHead}<link rel="stylesheet" href="/style.css"><script src="/continuation.js" defer></script></head><body>${foldTemplates}
  ${workspaceHeader(s.signout,entry,false,false,'sharing')}<main id="continuation-view"${manage?'':' class="recipient-work"'}>
  <nav aria-label="Work navigation"><a href="/projects">${!manage && sharedHomeEnabled(s.env)?'Shared work':'Your projects'}</a></nav>
  ${manage?`<h1 id="sharing-title">Sharing and access</h1>
    <a href="/?project=${s.project_id}#work=${id}" target="_blank" rel="noopener">Open saved work (new tab)</a>
    <p id="sharing-archive" class="archive-label" hidden></p>`:''}
  <p id="status" role="status" aria-live="polite" tabindex="-1"></p>
  ${manage?'<button id="refresh">Read current work</button><p>Open each complete saved record to inspect its purpose and limits, source status, relationships, judgments and next actions. References to other work do not grant access to it.</p>':''}
  <section id="work-context">${manage?'':'<h1>Shared work</h1>'}</section>
  ${manage?`<div id="sharing-options" hidden><p>Both permissions include this work’s complete history, attached files and reference metadata. You choose whether the recipient can also append attributed updates. The recipient cannot change your purpose or selected material, erase work, grant access, or open other work. Other participants' recorded updates are part of this disclosure.</p>
  ${sharedHomeEnabled(s.env)?'<p>The recipient can sign in with this email and find the work on their home page.</p>':''}
  <details id="question-editor"><summary>Prepare a follow-up question</summary>
  <form id="question-form"><fieldset id="question-fields" disabled>
  <label for="question-previous">Saved question</label><select id="question-previous"></select><small id="question-target-status" role="status"></small>
  <label for="question-text">Question for the next person</label><textarea id="question-text" maxlength="500" required></textarea>
  <label for="question-revision">Work revision the question refers to</label><select id="question-revision" required></select>
  <label for="question-source">Original source note</label><select id="question-source"></select>
  <p>Record the details this question depends on. Enter “Unknown” when a relevant value is missing.</p>
  ${questionFields.map(field=>`<label for="question-${field}">${conditionLabels[field]}</label><input id="question-${field}" maxlength="500">`).join('')}
  <p>Saving adds a question to this work. Its recipients can reopen the cited revision. Replacing a question preserves its earlier version in history.</p>
  <button type="submit" id="question-save">Save follow-up question</button></fieldset></form></details>
  <form id="grant-form"><fieldset id="grant-fields" disabled><label for="recipient">${sharedHomeEnabled(s.env)?'Recipient email':'Admitted sign-in email'}</label><input type="email" id="recipient" required>
  <label for="obligation">Purpose of sharing or work to carry forward</label><textarea id="obligation" required maxlength="500"></textarea>
  <label for="expires">Access ends</label><input type="datetime-local" id="expires" aria-describedby="expiry-hint" required>
  <small id="expiry-hint">Choose a future time within 90 days.</small>
  <label for="grant-permission">Permission</label><select id="grant-permission"><option value="continue">Read and add updates</option><option value="read-only">Read only</option></select>
  <div id="update-allowance"><label for="max-updates">Maximum saved updates</label><input id="max-updates" type="number" min="1" max="20" value="3" required></div>
  <label><input id="disclosure" type="checkbox" required>I permit this sign-in to read this entire work history and its files.</label></fieldset><button id="grant-submit" disabled>Share work</button></form></div>
  <button id="grant-reconcile" hidden>Check the pending delegation</button><div id="grants"></div><button id="grants-more" hidden>More delegations</button>`:
  `${readOnly?'':`<form id="update-form"><h2>Record an update</h2><p>Your report is attributed to your sign-in. This permission grants no model calls, external actions, subdelegation or new execution budget.</p>
  <fieldset id="update-fields" disabled><label for="report">What you found or did, with its basis and limits</label><textarea id="report" maxlength="500" required></textarea>
  <details id="review-citation" hidden><summary>Cite reviewed revisions</summary>
  <label for="cite-proposal">Recipient proposal</label><select id="cite-proposal"></select>
  <label for="cite-decision">Owner decision on a returned file</label><select id="cite-decision"></select>
  <button id="insert-citation" type="button" disabled>Insert citation into report</button>
  <small id="citation-status" role="status"></small></details>
  <details id="decision-handoff"><summary>Record a decision handoff</summary><p>Accepting records your sign-in and the assigned obligation. A subsequent judgment and its delivery each take a separate update.</p>
  <label for="handoff-kind">Event</label><select id="handoff-kind"><option value="">Ordinary update</option><option value="accept">I accept the assigned obligation for a revision</option><option value="decision">Report a subsequent decision</option><option value="delivery">Record observed delivery of a decision</option></select>
  <fieldset id="handoff-fields" hidden disabled>
  <label for="handoff-ref" id="handoff-ref-label">Revision</label><select id="handoff-ref" required></select>
  <label for="handoff-cutoff">Judgment or delivery as of (local time)</label><input type="datetime-local" step="any" id="handoff-cutoff" required>
  <label for="handoff-source">Original source for this observation</label><input id="handoff-source" maxlength="500" required>
  <label for="handoff-available">Source first available (local time, leave blank if unknown)</label><input type="datetime-local" step="any" id="handoff-available">
  <label id="handoff-authority-field">Who holds the decision authority, and within what limits?<input id="handoff-authority" maxlength="500" required></label>
  <fieldset id="handoff-accept" hidden disabled>
  <label for="handoff-target">What changed or needs a decision?</label><input id="handoff-target" maxlength="500" required>
  <label for="handoff-review-kind">Recheck</label><select id="handoff-review-kind"><option value="event">When an event occurs</option><option value="at">At a given time</option></select>
  <label id="handoff-event-field">Triggering event<input id="handoff-event" maxlength="500" required></label>
  <label id="handoff-time-field" hidden>Next check (local time)<input type="datetime-local" step="any" id="handoff-time" required disabled></label></fieldset>
  <fieldset id="handoff-decision" hidden disabled><label for="handoff-outcome">Reported judgment</label><select id="handoff-outcome" required><option value="">Choose a result</option><option value="updated">Changed</option><option value="maintained">Maintained</option><option value="unknown">Still unknown</option></select></fieldset>
  <fieldset id="handoff-delivery" hidden disabled><label for="handoff-to">Who received this reported decision?</label><input id="handoff-to" maxlength="500" required></fieldset>
  </fieldset></details>
  <label for="next-action">Next meaningful action / remaining obligation</label><textarea id="next-action" maxlength="500" required></textarea></fieldset><button id="update-submit" disabled>Save attributed update</button></form>
  <button id="resolve" hidden>Check the pending save</button>`}
  <button id="refresh">Read current work</button> <a id="setup" href="/api/continuation/${id}/setup">Download this continuation setup</a>`}
  </main></body></html>`;
}
