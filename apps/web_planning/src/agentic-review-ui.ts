import {projectEntryEnabled, type Environment} from './access';
import { reviewConfiguration } from './agentic-review-site';
import { modelConnectionSettings } from './model-connection-settings';
import { escape } from './page';

export function penguinReviewSection(env:Environment, sourceRevision:string) {
  const {model,peerUrl}=reviewConfiguration(env);
  return `<section id="review-study" aria-labelledby="review-heading" data-revision="${escape(sourceRevision)}"
    data-model="${escape(model??'')}" data-peer="${escape(peerUrl??'')}">
    <h2 id="review-heading">Review the claims against the measurements</h2>
    <p>Check two sentences from an example editorial draft. You can take the evidence and your reviewed wording into another Augnes work.</p>
    <p>To use your own agent session, open a saved work in your <a href="${projectEntryEnabled(env)?'/projects':'/'}">workspace</a> and choose <strong>Attach a research review → Review Palmer with your own agent</strong>.</p>
    <div id="review-interactive" hidden>
      <ol id="review-draft" aria-label="Example editorial draft"></ol>
      <button id="review-check" class="primary" type="button">Check the claims</button>
      <p id="review-status" role="status" aria-live="polite"></p>
      ${modelConnectionSettings()}
      <div id="review-results" hidden>
        <details open><summary>Recalculated measurements</summary>
          <table id="review-fits"><caption>Body mass change per additional millimetre of bill depth</caption>
            <thead><tr><th scope="col">Birds compared</th><th scope="col">Birds</th><th scope="col">Slope (g/mm)</th></tr></thead><tbody></tbody></table>
        </details>
        <div id="review-model-option"><p id="review-route" aria-live="polite"></p>
          ${peerUrl?'<p>The browser asks before contacting the reviewing site.</p>':''}
          <button id="review-ask" type="button" aria-describedby="review-route" disabled>Ask an agent to review</button></div>
        <details id="review-run" hidden><summary>Agent activity</summary><ol id="review-events"></ol></details>
        <button type="button" id="review-local" hidden>Continue with the local comparison</button>
        <fieldset id="review-selection"><legend>Choose claims for your review file</legend><div id="review-proposals"></div></fieldset>
        <dl id="review-followup"><dt>Next question</dt><dd id="review-next"></dd><dt>Recheck when</dt><dd id="review-recheck"></dd></dl>
        <button id="review-save" type="button" class="primary">Save reviewed comparison</button>
        <span class="hint">Saves on this device.</span>
      </div>
      <p id="review-receipt" role="status"></p>
      <div id="review-saved" hidden><details><summary>Saved review</summary><p id="review-saved-source"></p><ul id="review-saved-claims"></ul><p id="review-saved-next"></p></details>
        <button id="review-download" type="button">Download review JSON</button>
        <p>To keep it with a project, open a saved work and choose <strong>Attach a research review</strong> under Files for the next saved revision.</p></div>
      <details id="review-file"><summary>Open a review file</summary>
        <label for="review-file-input">Review JSON from a previous session</label>
        <input type="file" id="review-file-input" accept="application/json,.json">
        <p id="review-file-status" role="status"></p>
        <div id="review-file-record" hidden><p id="review-file-source"></p><p id="review-file-reviewer"></p>
        <ul id="review-file-claims"></ul><p id="review-file-next"></p></div></details>
      <dialog id="review-consent" aria-labelledby="review-consent-title"><h3 id="review-consent-title">Allow this external contact?</h3>
        <p id="review-consent-purpose"></p><p id="review-consent-destination"></p>
        <p>Only the public draft and recalculated measurements are used for the review.</p>
        <div class="actions"><button id="review-deny" type="button">Decline</button>
        <button id="review-allow" type="button">Allow once</button><button id="review-allow-run" type="button">Allow for this review</button></div></dialog>
    </div>
    <noscript><p>Use the original CSV and the comparison instructions below to check the claims.</p></noscript>
    <p><a href="/agentic/agent-manifest.json" type="application/json">Agent network definition</a></p>
    <script type="module" src="/agentic/review-ui.js"></script>
  </section>`;
}
