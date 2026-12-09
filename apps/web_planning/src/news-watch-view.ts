export function newsWatchDialog(deskPrefix: string) {
  return `<dialog id="news-watch-dialog" data-desk-prefix="${deskPrefix}" aria-labelledby="news-watch-heading">
  <div class="section-heading"><h2 id="news-watch-heading" tabindex="-1">Use a template</h2><button type="button" id="news-watch-close">Close</button></div>
  <div id="news-watch-picker"><button type="button" id="choose-news-watch">News Watch</button>
    <p>Track a developing story across editions. Each article can reopen the editorial rules it followed.</p></div>
  <p id="news-watch-status" role="status" tabindex="-1"></p>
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
  <section id="news-watch-desk" hidden><h3 id="news-watch-revision"></h3><p id="news-watch-saved-rules" class="note-text"></p>
    <button type="button" id="news-watch-edit">Edit editorial rules</button>
    <form id="news-watch-story"><label for="news-watch-title">Article title</label><input id="news-watch-title" required maxlength="250" placeholder="What question will this article answer?">
    <p class="hint">The draft will cite the rules shown above. Write your article, then choose Save article.</p>
    <button type="submit" class="primary">Create article</button></form></section>
  </dialog>`;
}
