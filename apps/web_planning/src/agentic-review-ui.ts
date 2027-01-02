import { foldMark } from './fold-graphics';
import { palmerReview } from './fold-research';
import {projectEntryEnabled, type Environment} from './access';
import { reviewConfiguration, studyPath } from './agentic-review-site';
import { modelConnectionSettings } from './model-connection-settings';
import { escape } from './page';
import { draftClaims, nextQuestion, recheckWhen } from './palmer-review-basis.mjs';
import { penguinData } from './palmer-plot';
import { palmerActivity } from './public-activities';
import { resultCopy } from './public-result';
import { localTransfer, newsWatchPath } from './public-shell';

export function penguinReviewSection(env:Environment, sourceRevision:string, recipient:boolean, hasPlot:boolean) {
  const {model,peerUrl}=reviewConfiguration(env);
  return `<section id="review-study" tabindex="-1" aria-labelledby="review-heading" data-revision="${escape(sourceRevision)}"
    data-csv="${escape(penguinData)}" data-model="${escape(model??'')}" data-peer="${escape(peerUrl??'')}">
    <div class="public-title"><h2 id="review-heading">${foldMark('source')}Review the claims against the measurements</h2>
      <a href="#review-file-input" id="resume-link" hidden>Open review JSON ↓</a></div>
    <div class="review-scope">
      <p><strong>In this browser</strong> Check two draft claims against the original CSV. Compare two pooled slopes and six group slopes.</p>
      <p><strong>In the published study</strong> A contributor proposed a separate test for the nine missing sex labels. <a href="#editorial-review">See how the editors used all 512 assignments</a>.</p>
    </div>
    <div class="review-intro">
      <div><h3>Original editor · demo role</h3>
        <ol id="review-draft">${draftClaims.map(claim => `<li data-claim-id="${claim.id}">${escape(claim.text)}</li>`).join('')}</ol>
        <div id="review-actions" hidden>
          <p id="review-choice" hidden></p>
          <p id="review-return" hidden></p>
          <div class="public-actions">
            <button id="review-recover" type="button" aria-describedby="review-return" hidden>Recover unsaved selection</button>
            <button id="review-resume" class="primary" type="button" aria-describedby="review-choice" hidden>Resume saved selection</button>
            <button id="review-check" class="primary" type="button" aria-describedby="review-cost">Check in this browser</button>
          </div>
          <p id="review-cost" class="hint">Free. No account, model or API key needed.</p>
          <p id="review-status" role="status" aria-live="polite"></p>
          <a id="review-jump" href="#review-current" hidden>Review your selection ↓</a>
          <p id="successor-intro">Would the result hold for every pair of species?</p>
          <button id="successor-example" type="button" aria-describedby="sample-note">Try a sample handoff</button>
          <p class="hint" id="sample-note">Take over two checked claims and test a new one. This leaves your own review untouched.</p>
          <button id="successor-start" type="button" hidden>Switch to successor</button>
        </div>
      </div>
      <p id="review-fallback">If the review controls don’t load, <a href="#repeat">repeat the comparison from the CSV</a>.</p>
      <div id="review-agent" hidden>
        <h3>${foldMark('open')}Optional agent review</h3>
        ${modelConnectionSettings(model)}
        <p id="review-route" role="status">Loading model options. Browser checks need no model.</p>
        <div id="review-model-option">
          ${peerUrl?'<p>The browser asks before contacting the reviewing site.</p>':''}
          <button id="review-ask" type="button" data-agent-check="start" aria-describedby="review-route" disabled>Review with an agent</button></div>
        <details id="review-run" hidden><summary>Agent activity</summary><ol id="review-events"></ol></details>
        <button type="button" id="review-local" hidden>Continue with the local comparison</button>
      </div>
    </div>
    ${hasPlot ? palmerReview : ''}
    <div id="review-results" hidden>
      <div id="review-current" role="group" aria-label="Current review" aria-describedby="review-counts review-guidance" tabindex="-1">
        <strong><a href="#review-selection">Choose claims</a></strong><span id="review-state"></span>
        <p id="review-counts" role="status" aria-atomic="true"></p>
        <p id="review-guidance"></p>
      </div>
      <details open class="review-table"><summary>Recalculated measurements</summary>
        <table id="review-fits" class="measurements"><caption>Body mass change per additional millimetre of bill depth</caption>
          <thead><tr><th scope="col">Birds compared</th><th scope="col">Birds</th><th scope="col">Slope (g/mm)</th></tr></thead><tbody></tbody></table>
      </details>
      <div>
        <fieldset id="review-selection" tabindex="-1" aria-label="Claims to save"><div id="review-proposals"></div></fieldset>
        <p id="review-save-help" class="hint"></p>
        <button id="review-save" type="button" class="primary" aria-describedby="review-save-help">Save review</button>
        ${recipient ? `<details id="review-copy">
          <summary>Copy selected claims</summary>
          ${resultCopy(env,palmerActivity,'Complete the check and select at least one claim.',
            {id:'include-evidence',label:'Include the CSV edition and cited measurements'})}
        </details>` : ''}
      </div>
    </div>
    <div class="review-handoff">
      <div id="review-interactive" hidden>
        <h3 id="resume-review" tabindex="-1">${foldMark('prior')}Saved review and files</h3>
        <p id="review-receipt" role="status" tabindex="-1"></p>
        <button id="resume-here" class="primary" type="button" aria-describedby="review-receipt" hidden>Resume saved selection</button>
        <a id="start-review" href="#review-study">Check the two claims</a>
        <div id="review-saved" hidden>
          <details>
            <summary id="review-saved-title">View saved review</summary>
            <ol id="review-saved-claims" aria-label="Saved claims"></ol>
            <p id="review-saved-next"></p>
            <div id="review-saved-links"></div>
            <details id="review-saved-values">
              <summary>All recorded measurements</summary>
              <div id="review-saved-evidence"></div>
            </details>
            <details id="review-saved-meta">
              <summary>Source, method and reviewer</summary>
              <p id="review-saved-source"></p><p id="review-saved-method"></p>
            </details>
          </details>
          <div class="public-actions">
            <button id="successor-saved" type="button" class="primary" hidden>Test a new claim as successor</button>
            <button id="review-download" type="button" aria-describedby="review-download-scope">Download review JSON</button>
            <button id="review-confirm" type="button">Check saved version</button>
          </div>
          <p id="review-download-scope" class="hint" hidden></p>
          <p>Send the saved JSON with this <a href="${studyPath}#review-file-input">link to open the file</a>.</p>
          <p role="status" id="review-download-status"></p></div>
        <details id="review-file"><summary>Open a review file</summary>
          <p id="review-file-scope">Read only. Your choices and saved review stay intact. The check covers measurements.
            The wording and reviewer’s identity remain unverified.</p>
          <label for="review-file-input">Review JSON from a previous session</label>
          <input type="file" id="review-file-input" accept="application/json,.json" aria-describedby="review-file-scope">
          <p id="review-file-status" role="status" tabindex="-1"></p>
          <button id="successor-file" type="button" class="primary" hidden>Switch to successor with this file</button>
          <p id="review-file-guidance" hidden></p>
          <button id="review-file-retry" type="button" hidden>Retry measurement check</button>
          <div id="review-file-record" hidden>
            <details id="review-file-meta"><summary>Source, method and reviewer</summary>
              <p id="review-file-source" tabindex="-1"></p><p id="review-file-method"></p><p id="review-file-reviewer"></p>
            </details>
            <div id="review-file-evidence"></div><ul id="review-file-claims" tabindex="-1" aria-label="Claims in the file"></ul><p id="review-file-next"></p>
            ${recipient ? '<button type="button" id="review-file-continue" hidden>Draft from the file’s claims and question in a new tab</button><p id="review-file-transfer" role="status"></p>' : ''}
            <a href="#review-study">Make your own comparison</a></div></details>
        <dialog id="review-consent" aria-labelledby="review-consent-title"><h3 id="review-consent-title">Allow this external contact?</h3>
          <p id="review-consent-purpose"></p><p id="review-consent-destination"></p>
          <p>Only the public draft and recalculated measurements are used for the review.</p>
          <div class="actions"><button id="review-deny" type="button">Decline</button>
          <button id="review-allow" type="button">Allow once</button><button id="review-allow-run" type="button">Allow for this review</button></div></dialog>
      </div>
      <div class="review-continue">
        <h3>Follow the next question</h3>
        ${recipient ? '<p id="review-origin" class="record-context">Published study</p>' : ''}
        <dl id="review-followup"><dt>${foldMark('question')}Next question</dt><dd id="review-next">${escape(nextQuestion)}</dd>
          <dt>Recheck when</dt><dd id="review-recheck">${escape(recheckWhen)}</dd></dl>
        ${recipient?`<p id="review-draft-info">Check the claims and select one to carry this question into News Watch, or start a blank Markdown draft in a new tab.</p>
        <div class="public-actions">
          <button id="review-continue" type="button" class="primary" aria-describedby="review-origin review-draft-info" hidden>Continue with this question</button>
          <a id="review-blank" href="${newsWatchPath}" target="_blank" rel="noopener">Start a blank draft</a>
        </div>
        <p role="status" id="review-transfer"></p>`:''}
        ${projectEntryEnabled(env)?`<details id="review-project"><summary>Take a review into an existing project</summary>
          <p>You need permission to edit the saved work. Reviews don’t sync to your account.</p>
          <ol><li>Choose the original review JSON or the follow-up JSON. The follow-up includes both reviews.</li>
            <li>Open your <a href="/projects">workspace</a> and choose a saved project. If you’re new, create and save a project first.
              Under Files for the next saved revision,
              choose <strong>Attach a research review</strong> and select the file.</li>
            <li>Check the preview, choose <strong>Add review to this draft</strong>, then save the next revision.
              This adds source material. The project owner decides what to adopt.</li></ol>
          <p>To request a new comparison, use <strong>Review Palmer with your own agent</strong> in the same section.</p>
          <p>Moving to an installed copy of Augnes? Use <strong>Download complete work</strong> in the project.
            The local importer accepts selected current text and Markdown attachments. The review JSON itself opens here in a browser.
            ${localTransfer}.</p>
        </details>`:''}
        <p><a href="/agentic/agent-manifest.json" type="application/json">Agent network definition</a></p>
      </div>
    </div>
    <dialog id="successor" aria-labelledby="successor-heading">
      <div class="public-title">
        <strong>Demo role · Successor</strong>
        <form method="dialog"><button type="submit">Back to editor</button></form>
      </div>
      <h2 id="successor-heading" tabindex="-1" autofocus>Does the finding still hold?</h2>
      <p id="successor-origin"></p>
      <div class="successor-columns">
        <div>
          <h3>${foldMark('prior')}What you inherited</h3>
          <p id="successor-source"></p>
          <ol id="successor-claims"></ol>
          <details id="successor-basis"><summary>${foldMark('source')}All eight fits and the method</summary>
            <div id="successor-fits"></div><p id="successor-method"></p>
          </details>
        </div>
        <div>
          <h3>${foldMark('question')}Test a new claim</h3>
          <label for="successor-question">What changed?</label>
          <select id="successor-question"></select>
          <p id="successor-claim"></p>
          <div class="public-actions">
            <button id="successor-local" type="button" class="primary" aria-describedby="successor-cost" disabled>Check in this browser</button>
            <button id="successor-ask" type="button" aria-describedby="successor-route" disabled>Ask the agent</button>
          </div>
          <p class="hint" id="successor-cost">Browser checks are free and use no model.</p>
          <p class="hint" id="successor-route"></p>
          <p id="successor-status" role="status" tabindex="-1"></p>
          <div id="successor-result" hidden>
            <h3 id="successor-verdict"></h3>
            <p id="successor-finding"></p>
            <div id="successor-rows"></div>
            <p id="successor-next"></p>
            <label class="successor-choice"><input type="checkbox" id="successor-choose"><span id="successor-choice"></span></label>
            <button id="successor-download" type="button" class="primary" disabled>Download follow-up JSON</button>
            <p class="hint" id="successor-export" role="status">This file includes the original review. Reopen it with Open review JSON on this page.</p>
            <div class="public-actions" id="successor-handoff" hidden>
              <button type="button" id="successor-reopen">Open a review file</button>
              ${projectEntryEnabled(env)?'<button type="button" id="successor-project">Take a review into an existing project</button>':''}
            </div>
          </div>
        </div>
      </div>
      <p class="hint">The original review stays unchanged. Only the public question and measurements go to the selected model.
        <a href="/agentic/followup/agent-manifest.json" target="_blank" rel="noopener">Successor network</a></p>
    </dialog>
    <script type="module" src="/agentic/review-ui.js"></script>
  </section>`;
}
