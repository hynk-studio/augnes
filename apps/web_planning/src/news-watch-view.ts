import { historyIndex } from './news-watch-story';
import { apiSampleQuestion as exercise } from './news-watch-api-sample';
import { newsWatchFields, newsWatchHeading } from './news-watch-format';
import { droughtComparisonPath, droughtDates, droughtQuestion } from './news-watch-drought';
import { newsWatchSentenceReviewPath } from './news-watch-sentence-review';
import { escape } from './page';

export function newsWatchSentenceReview(owner: boolean) {
  return `<details id="news-sentence-review" data-owner="${owner}" data-route="${newsWatchSentenceReviewPath}" hidden>
    <summary>Review statistical sentences</summary>
    <div id="news-sentence-history"></div>
    <p>Check the sentences in Article text against source editions or an archive. Select the decisions to include with your next saved revision.</p>
    <label for="news-sentence-comparison">Source editions</label>
    <select id="news-sentence-comparison"><option value="">Choose a comparison</option></select>
    <div id="news-sentence-custom" hidden>
      <label for="news-sentence-file">Edition pair (.json)</label>
      <input id="news-sentence-file" type="file" accept=".json,application/json" aria-describedby="news-sentence-file-help">
      <p class="hint" id="news-sentence-file-help">Compare sends the two extracts to this project. The request must fit 64 KiB including project identifiers.</p>
      <p id="news-sentence-instructions"></p>
      <details><summary>BLS payroll example</summary><pre id="news-sentence-example"></pre></details>
      <details><summary>Eurostat unemployment example</summary><pre id="news-sentence-eurostat"></pre></details>
    </div>
    <button id="news-sentence-compare" type="button">Compare with article</button>
    <p id="news-sentence-status" role="status" tabindex="-1"></p>
    <div id="news-sentence-claims"></div>
    <button id="news-sentence-apply" type="button" hidden disabled>Stage selected decisions</button>
    <button id="news-sentence-save" type="submit" form="work-form" hidden>Save article</button>
  </details>`;
}

export function newsWatchDialog(deskPrefix: string, projectName: string) {
  const format = escape(JSON.stringify({ heading: newsWatchHeading, fields: newsWatchFields, history: historyIndex }));
  const dateOptions = '<option value="">Choose a map date</option>' +
    droughtDates.map(date => `<option value="${date}">${date}</option>`).join('');
  return `<dialog id="news-watch-dialog" data-desk-prefix="${deskPrefix}" data-draft-format="${format}" aria-labelledby="news-watch-heading">
  <div class="section-heading"><h2 id="news-watch-heading" tabindex="-1">Use a template</h2>
    <p id="news-watch-article-status" role="status"></p>
    <button type="button" id="news-watch-close">Close</button></div>
  <div id="news-watch-picker"><button type="button" id="choose-news-watch">News Watch</button>
    <p>Track a developing story across editions. Each article can reopen the editorial rules it followed.</p></div>
  <p id="news-watch-status" role="status" tabindex="-1"></p>
  <details id="news-drought" hidden><summary>Compare official drought editions</summary>
    <p>Check two archived U.S. Drought Monitor maps and read a draft interpretation with its source tables.</p>
    <form id="news-drought-form" method="dialog" data-route="${droughtComparisonPath}">
      <fieldset><legend>Reporting question</legend>
        <label for="news-drought-question"><input id="news-drought-question" type="checkbox" name="question" value="${droughtQuestion.id}" required>
          ${escape(droughtQuestion.label)}</label>
      </fieldset>
      <label for="news-drought-previous">Previous map date</label>
      <select id="news-drought-previous" name="previous" required>${dateOptions}</select>
      <label for="news-drought-current">Current map date</label>
      <select id="news-drought-current" name="current" required>${dateOptions}</select>
      <button type="submit">Compare editions</button>
    </form>
    <p role="status" id="news-drought-status"></p><div id="news-drought-result"></div>
  </details>
  <form id="news-watch-setup" hidden><fieldset id="news-watch-settings"><legend>Project editorial rules</legend>
    <p>Save a copy of these rules in your project, then draft your first article. Articles include the rules they cite. Keep private operations notes in separate work.</p>
    <label for="news-watch-coverage">Coverage</label><input id="news-watch-coverage" required maxlength="240" value="Public claims and the evidence that could change them">
    <label for="news-watch-language">Edition language</label><input id="news-watch-language" required maxlength="80" value="English">
    <label for="news-watch-editor">Responsible editor</label><input id="news-watch-editor" required maxlength="160" value="Project owner">
    <label for="news-watch-followup">Follow-up condition</label><input id="news-watch-followup" required maxlength="300" value="Recheck when a primary source changes or a promised release is due.">
    <label for="news-watch-standard">Evidence standard</label><textarea id="news-watch-standard" rows="3" required maxlength="700">Attribute each claim. Compare the earlier and later passages, distinguish reported plans from observed actions, and record what readers can independently verify.</textarea>
    <button type="submit" class="primary">Apply News Watch</button></fieldset></form>
  <button type="button" id="news-watch-recheck" hidden>Check saved rules</button>
  <button type="button" id="news-watch-retry" hidden>Retry the same application</button>
  <section id="news-watch-desk" hidden>
    <div class="news-rules">
      <h3 id="news-watch-revision" aria-live="polite"></h3>
      <p id="news-watch-saved-rules" class="note-text"></p>
      <button type="button" id="news-watch-edit">Edit editorial rules</button>
    </div>
    <details id="news-sample" data-id="${exercise.id}">
      <summary>Try a headline · Customer support</summary>
      <p>Fixed retrospective · ${escape(exercise.edition)}. Your choice stays in this dialog.</p>
      <p>${escape(exercise.scope)}. September 2026 · ${exercise.baseline.percent}%.</p>
      <p>${escape(exercise.question)}</p>
      <div id="news-sample-choices">
        <button type="button" value="rise">Rose</button>
        <button type="button" value="fall">Fell</button>
        <button type="button" value="observe">Just show me</button>
      </div>
      <p role="status" id="news-sample-status"></p>
      <div id="news-sample-review" hidden>
        <p class="note-text" id="news-sample-source" translate="no"></p>
        <p id="news-sample-follow" translate="no"></p>
        <button type="button" id="news-sample-use">Preview follow-up draft</button>
      </div>
    </details>
    <form id="news-watch-story" aria-labelledby="news-watch-new">
    <h3 id="news-watch-new">New article in ${escape(projectName)}</h3>
    <label for="news-watch-draft-file">Use a draft file</label><input id="news-watch-draft-file" type="file" accept=".md,.markdown" aria-describedby="news-watch-file-help">
    <p class="hint" id="news-watch-file-help">Optional Markdown file, up to 256 KiB. Preview stays on this device.</p>
    <p role="status" id="news-watch-draft-status"></p><button id="news-watch-draft-clear" type="button" hidden>Remove draft file</button>
    <fieldset id="news-watch-draft-review" hidden disabled><legend>Article notes</legend>
      <p class="hint">Use up to 2,000 characters per note. Save article keeps the full original.</p>
      <details><summary>Read original Markdown</summary><pre id="news-watch-draft-original"></pre></details>
      <label for="news-watch-draft-source">First source</label><textarea rows="2" id="news-watch-draft-source" placeholder="Source, date and passage or link"></textarea>
      <div id="news-watch-reply" hidden><strong translate="no">Unverified AI review</strong><pre dir="auto" translate="no"></pre></div>
      <label for="news-watch-draft-judgment">Current judgment (optional)</label><textarea rows="2" id="news-watch-draft-judgment" aria-describedby="news-watch-judgment-help"></textarea>
      <p class="hint" id="news-watch-judgment-help">A reporting question of up to 2,000 characters stays open alongside your judgment. Longer questions stay in the original file.</p>
      <label for="news-watch-draft-quote"><input type="checkbox" id="news-watch-draft-quote">Quote this judgment from the original draft</label>
      <label for="news-watch-draft-trigger">Next check</label><textarea rows="2" id="news-watch-draft-trigger" placeholder="What would make you revisit this article?"></textarea>
    </fieldset>
    <label for="news-watch-title">Article title</label><input id="news-watch-title" required maxlength="250" placeholder="What question will this article answer?">
    <p class="hint" id="news-watch-action">Create article opens the editor and sends the title and notes to this project for a capacity check. Choose <strong>Save article</strong> there to store the article, any original file and the cited rules.</p>
    <button type="submit" class="primary" aria-describedby="news-watch-action">Create article</button></form></section>
  </dialog>`;
}
