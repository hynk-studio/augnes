import {projectEntryEnabled, type Environment} from './access';
import { reviewConfiguration, studyPath } from './agentic-review-site';
import { modelConnectionSettings } from './model-connection-settings';
import { escape } from './page';
import { draftClaims } from './palmer-review-basis.mjs';

export function penguinReviewSection(env:Environment, sourceRevision:string) {
  const {model,peerUrl}=reviewConfiguration(env);
  return `<section id="review-study" tabindex="-1" aria-labelledby="review-heading" data-revision="${escape(sourceRevision)}"
    data-model="${escape(model??'')}" data-peer="${escape(peerUrl??'')}">
    <div class="public-title"><h2 id="review-heading">Review the claims against the measurements</h2>
      <a href="#resume-review" id="resume-link" hidden>Review files ↓</a></div>
    <div class="review-scope">
      <p><strong>In this browser</strong> Check two draft claims against the original CSV. This calculates two pooled fits and six group fits without a model.</p>
      <p><strong>In the published study</strong> Editors also tried all 512 ways of assigning the nine missing sex labels. <a href="#editorial-review">Read that separate check</a>.</p>
    </div>
    <div class="review-intro">
      <div><h3>Example draft to check</h3>
        <ol id="review-draft">${draftClaims.map(claim => '<li>' + escape(claim.text) + '</li>').join('')}</ol>
        <div id="review-actions" hidden>
          <p id="review-choice" hidden></p>
          <div class="public-actions">
            <button id="review-resume" class="primary" type="button" aria-describedby="review-choice" hidden>Resume saved selection</button>
            <button id="review-check" class="primary" type="button">Check the claims</button>
          </div>
          <p id="review-status" role="status" aria-live="polite"></p>
        </div>
      </div>
      <p id="review-fallback">If the review controls don’t load, <a href="#repeat">repeat the comparison from the CSV</a>.</p>
      <div id="review-agent" hidden>
        <h3>Optional agent review</h3>
        ${modelConnectionSettings()}
        <div id="review-model-option" hidden><p id="review-route" aria-live="polite"></p>
          ${peerUrl?'<p>The browser asks before contacting the reviewing site.</p>':''}
          <button id="review-ask" type="button" aria-describedby="review-route" disabled>Ask an agent to review</button></div>
        <details id="review-run" hidden><summary>Agent activity</summary><ol id="review-events"></ol></details>
        <button type="button" id="review-local" hidden>Continue with the local comparison</button>
      </div>
    </div>
    <div id="review-interactive" hidden>
      <div id="review-results" hidden>
        <details open class="review-table"><summary>Recalculated measurements</summary>
          <a class="skip" href="#review-selection">Skip to claim selection</a>
          <table id="review-fits" class="measurements"><caption>Body mass change per additional millimetre of bill depth</caption>
            <thead><tr><th scope="col">Birds compared</th><th scope="col">Birds</th><th scope="col">Slope (g/mm)</th></tr></thead><tbody></tbody></table>
        </details>
        <div>
          <div id="review-current" role="group" aria-label="Current review" tabindex="-1">
            <strong>Current review</strong><span id="review-state"></span>
            <p id="review-counts" role="status" aria-atomic="true"></p>
          </div>
          <fieldset id="review-selection" tabindex="-1"><legend>Choose at least one claim to save</legend><div id="review-proposals"></div></fieldset>
          <dl id="review-followup"><dt>Next question</dt><dd id="review-next"></dd><dt>Recheck when</dt><dd id="review-recheck"></dd></dl>
          <p id="review-save-help" class="hint">Saving keeps all eight fits and only the claims you select. It updates the latest review in this browser. The published study and project records stay unchanged.</p>
          <button id="review-save" type="button" class="primary" aria-describedby="review-save-help">Save reviewed comparison</button>
        </div>
      </div>
      <h3 id="resume-review" class="handoff-title" tabindex="-1">View or share a review</h3>
      <p id="review-receipt" role="status"></p>
      <div id="review-saved" hidden><details><summary id="review-saved-title">View saved review</summary><p id="review-saved-source"></p><div id="review-saved-evidence"></div><ul id="review-saved-claims"></ul><p id="review-saved-next"></p></details>
        <button id="review-download" type="button">Download review JSON</button>
        <p role="status" id="review-download-status"></p>
        <p>The file contains the saved selection shown above. To hand it over, send the JSON and this <a href="${studyPath}#review-file-input">link to open the file</a>.</p></div>
      <details id="review-file"><summary>Open a review file</summary>
        <p>Opening a file leaves your saved review unchanged. Even a review of one claim can include all eight fits. Only measurements are checked here. The file reports wording and authorship.</p>
        <label for="review-file-input">Review JSON from a previous session</label>
        <input type="file" id="review-file-input" accept="application/json,.json">
        <p id="review-file-status" role="status"></p>
        <button id="review-file-retry" type="button" hidden>Retry measurement check</button>
        <div id="review-file-record" hidden><p id="review-file-source"></p><p id="review-file-reviewer"></p>
        <div id="review-file-evidence"></div><ul id="review-file-claims"></ul><p id="review-file-next"></p></div></details>
      <dialog id="review-consent" aria-labelledby="review-consent-title"><h3 id="review-consent-title">Allow this external contact?</h3>
        <p id="review-consent-purpose"></p><p id="review-consent-destination"></p>
        <p>Only the public draft and recalculated measurements are used for the review.</p>
        <div class="actions"><button id="review-deny" type="button">Decline</button>
        <button id="review-allow" type="button">Allow once</button><button id="review-allow-run" type="button">Allow for this review</button></div></dialog>
    </div>
    <p>To keep the file with a project, open a saved work in your <a href="${projectEntryEnabled(env)?'/projects':'/'}">workspace</a>.
      Choose <strong>Attach a research review</strong> under Files for the next revision. You can also choose <strong>Review Palmer with your own agent</strong> there.</p>
    <p><a href="/agentic/agent-manifest.json" type="application/json">Agent network definition</a></p>
    <script type="module" src="/agentic/review-ui.js"></script>
  </section>`;
}
