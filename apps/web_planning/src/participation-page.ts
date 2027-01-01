import { languagePicker } from './web-language';
import { appearanceButton, appearanceHead } from './web-appearance';
import type { Access } from './access';
import { workspaceMasthead } from './web-header';
import { escape } from './page';
import { brandLogo } from './workspace-brand';
export function participantPage(csrf:string,id:string,a:Access,toolSession:string|null) {
  const root='/api/participation/'+id;
  const signout = `<a id="signout" href="${escape(a.signout)}" data-copy="nav.signout">Sign out</a>`;
  const header = a.publicParticipant
    ? workspaceMasthead({explore:true, modelSettings:false}, signout, false, '', 'participate')
    : `<header><span class="wordmark">${brandLogo}</span>${languagePicker('participate')}${appearanceButton}${signout}</header>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="csrf-token" content="${csrf}"><meta name="participation" content="${id}"><title>File request · Augnes</title>${appearanceHead}<link rel="stylesheet" href="${root}/style.css"><script src="${root}/client.js" defer></script></head><body>
${header}
${a.local?'<p class="local-banner">Disposable local fixture · simulated separate email principal</p>':''}
<main id="main" class="participant-work"><h1>Contribute to this request</h1><p id="status" role="status">Reading the permitted request…</p>
${toolSession?`<section id="participant-tools" data-session="${toolSession}" hidden><label><input type="checkbox" id="participant-tools-enable"> Let my browser agent read this request</label><p>The agent can read the brief, selected text files, your return status and feedback shared with you on this page.</p><p id="participant-tools-status" role="status"></p></section>`:''}
<section id="request"><h2>Selected originals and brief</h2><p id="brief"></p><p id="conditions"></p><p id="identity"></p><div id="files"></div></section>
${a.publicParticipant?'':`<details><summary>Use a local or agent client</summary><p>Use your own existing Cloudflare Access login for this origin. This setup grants no access by itself and contains no credential.</p><a href="${root}/setup" download>Download participant setup</a></details>`}
<section id="cooperation" hidden><h2>Work in your own project</h2><p>Keep selected shared originals and their conditions in a project you own. Author your own purpose and judgments there. Where the disclosed terms permit reuse, a selected method can serve your different task. Returning selected saved files here is a separate choice. Your other work stays private.</p>
<button id="load-projects" type="button">Choose my project</button><select id="own-project" aria-label="Your project"></select><button id="more-projects" type="button" hidden>More projects</button>
<form id="retain-form"><fieldset id="retain-fields"><legend>Start your own work from selected material</legend><div id="retain-files"></div><p>Select the method together with its necessary conditions and permitted supporting material. Retained work supports up to 8 files, 256 KiB each and 512 KiB together. Larger originals remain available through the permitted request reader.</p>
<label>Title for your work<input id="own-title" required maxlength="500"></label><label>Your next step<input id="own-next" required maxlength="500" aria-describedby="own-next-hint"></label>
<p id="own-next-hint">Your next step also becomes your first success criterion. You can edit the two separately in the saved work.</p>
<div id="retain-preview" class="record-handoff" hidden>
<h3>Review starting material</h3>
<p id="retain-count" role="status" aria-atomic="true"></p>
<div id="retain-selection"></div>
<details id="retain-details"><summary>Exact starting work and selection</summary><div id="retain-identities"></div></details>
<p>Returning selected saved files here is a separate choice.</p>
</div>
<button id="retain" type="submit" aria-describedby="retain-count">Keep selected originals in my project</button></fieldset></form>
<p id="retained-link"></p><button id="load-own-works" type="button">Read my saved contribution work</button><div id="own-works"></div><button id="more-own-works" type="button" hidden>More contribution work</button>
<form id="project-return-form"><label>Saved contribution work<select id="own-work" aria-label="Saved contribution work"></select></label><fieldset id="project-return-fields"><legend>Return selected saved results</legend><div id="result-files"></div>
<label>What did you learn or change?<textarea id="project-message" required maxlength="500"></textarea></label><label>Suggested next action<input id="project-next" required maxlength="500"></label>
<label><input id="share-project-source" type="checkbox" required>Share these files and their project author and exact work/revision identifiers with the requester.</label><button id="project-send" type="submit">Send selected saved results</button></fieldset></form></section>
<form id="return"><fieldset id="fields"><legend>Send your return</legend><p>One answer is allowed. The owner checks it and decides how to use it.</p>
<label for="message">What did you change or learn?<textarea id="message" required maxlength="500"></textarea></label>
<label for="upload">Returned files<input id="upload" type="file" multiple></label><p>Choose files you edited on your device. Only the files you send go back with your message. Up to 8 files, 6 MiB each and 7 MiB together.</p>
<label for="review">Or write a review as review.md<textarea id="review" rows="5"></textarea></label>
<fieldset id="edit" hidden><legend>Replace one passage in the selected original</legend><p id="edit-name"></p><label for="find">Exact original passage<textarea id="find"></textarea></label><label for="replacement">Replacement<textarea id="replacement"></textarea></label>
<p id="edit-switch" role="status" hidden>Finish the current edit or cancel it before editing another original. Canceling clears both passage fields.</p>
<button id="cancel-edit" type="button" aria-describedby="edit-switch">Cancel passage edit</button></fieldset>
<label for="next">Suggested next action<input id="next" required maxlength="500"></label>
<fieldset id="return-choice" class="usage-notice" hidden disabled aria-describedby="return-choice-help">
<legend>Which files should go with your answer?</legend>
<p id="return-choice-help">Choose one option. Keep a copy of anything else you need before sending. The form clears when the return is confirmed.</p>
<label><input id="return-files" type="radio" name="return-source" required>Only my uploaded files</label>
<label><input id="return-review" type="radio" name="return-source" required>Only my written review (review.md)</label>
<label><input id="return-edit" type="radio" name="return-source" required>Only my edited copy of the original</label>
</fieldset>
<p>A private recovery copy of your return is kept in this browser until the save is confirmed. Keep a downloaded copy before closing if access may end.</p>
<p id="return-preview" class="note-text" role="status" aria-atomic="true"></p>
<button id="send" type="submit" class="primary" aria-describedby="return-preview">Send return</button></fieldset></form>
<section id="recovery" hidden><h2>Pending returns in this browser</h2><p>Each return has its own recovery copy. Select and check its outcome before another submission.</p><label for="pending-choice">Pending return<select id="pending-choice"></select></label><pre id="pending-summary"></pre><button id="check">Check this save</button><button id="retry" hidden>Retry this exact save</button><button id="recover">Download recovery copy</button><button id="release" hidden>Keep recovery copy and release stale draft</button><button id="correct" hidden>Download and edit rejected draft</button></section>
<section><h2>Your saved return</h2><div id="returned"></div></section><section><h2>Feedback shared by the owner</h2><p>Only committed decisions with deliberately shared feedback appear here. No feedback does not mean rejection.</p><div id="feedback"></div><button id="more" hidden>More shared feedback</button></section><button id="refresh">Refresh request and feedback</button>
</main></body></html>`;
}

// No server material or save action: only this recipient's existing local draft.
export function participantRecoveryPage(id:string) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="participation" content="${id}"><title>Recover pending return · Augnes</title>
${appearanceHead}<link rel="stylesheet" href="/assets/augnes/workspace-v2.css"><script src="/api/participation/${id}/recovery.js" defer></script></head>
<body class="public-page"><header class="public-header">${brandLogo}${languagePicker('participate')}${appearanceButton}</header>
<main class="public-message"><h1>Request access is unavailable</h1>
<p>You can no longer read the request, originals or feedback here. This page cannot confirm whether your return was saved.</p>
<p class="notice warning" id="recovery-status" role="status">Checking this browser for your pending return…</p>
<label for="pending-choice" hidden>Pending return<select id="pending-choice"></select></label>
<pre id="pending-summary"></pre>
<button class="primary" id="recover" hidden>Download local recovery copy</button>
<p class="hint">Keep any copy private. It comes only from this browser and cannot restore access or submit a return. Ask the owner to check the original request key before submitting a replacement.</p>
</main></body></html>`;
}
