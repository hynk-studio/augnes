import { newsWatchMarkdown } from './news-watch-format';
import { escape } from './page';

// Fixed exercises for the private project editor. Nothing here reads a project
// record, the Agent Watch register or the current version of a publisher page.
const sample = 'Anthropic Economic Index v1.0, September → October 2026. Global first-party API request–response pairs excluding Claude Code.';
const shares = 'Customer support accounted for 7.49% → 7.38% of the sample. The 20 published topics together accounted for 97.52% → 93.46%.';
const within = (share:number, total:number) => (100 * share / total).toFixed(3) + '%';
const topics = 'Within the 20 topics, the share was about ' + within(7.49,97.52) + ' → ' + within(7.38,93.46) + ' using rounded inputs.';
const api = 'https://huggingface.co/datasets/Anthropic/EconomicIndex/tree/main/v1.0';
const match = 'https://blog.google/innovation-and-ai/products/alphagos-ultimate-challenge/';
const schedule = 'Lee Sedol and AlphaGo were scheduled to play five games in Seoul on March 9, 10, 12, 13 and 15.';

const replays = [
  {
    title: 'Customer support',
    problem: 'Compare the share across months using each denominator. What can you say about the number of requests?\n\n' + sample + ' ' + shares + ' ' + api,
    steps: [
      { id:'sample', label:'Full sample', question:'Did the share of customer support fall across the full API sample?',
        finding:shares, trigger:'Recalculate using just the published topics. Check whether the direction holds.' },
      { id:'topics', label:'Published topics', question:'How did the share of customer support change within the 20 published topics?',
        finding:shares + ' ' + topics, trigger:'Check topic coverage in both months before applying this comparison to the full sample.' },
      { id:'counts', label:'Compare both shares', question:'Did the number of customer support requests fall from September to October 2026?',
        finding:shares + ' ' + topics + ' The two shares move in opposite directions. Neither gives request counts.',
        trigger:'Look for comparable monthly counts or sample totals and unrounded shares before claiming a change in volume.' },
    ].map(step => ({...step, source:sample + ' ' + step.finding + ' Source file 1p_api.csv. ' + api})),
  },
  {
    title: 'AlphaGo in Seoul',
    problem: 'Write one headline each for March 8, 13 and 15, 2016 (Seoul time). Use only entries available by each deadline. Distinguish an update from a correction.\n\nGoogle match log, dated entries on one page. ' + match,
    steps: [
      { id:'march-08', label:'March 8', question:'What could a March 8 edition report about the match in Seoul?',
        finding:schedule, trigger:'Look for the first game report on March 9 before naming a winner.' },
      { id:'march-13', label:'March 13', question:'What changed after the fourth game on March 13?',
        finding:'Lee Sedol won game four. AlphaGo led 3–1 with one game still scheduled.',
        trigger:'Check the March 15 game report before giving the final score.' },
      { id:'march-15', label:'March 15', question:'Did the final score correct the March 8 announcement or add a result?',
        finding:'AlphaGo won the five-game match 4–1. The result updates the earlier schedule.',
        trigger:'Compare the dated entries. Treat a later correction to an earlier fact separately from a new result.' },
    ].map(step => ({...step, source:'Google match log through ' + step.label + ', 2016 (Seoul). Retrospective from dated entries, not a page archive. ' + step.finding + ' ' + match})),
  },
];

export function newsWatchReplays() {
  // The exercise is shared across conditions. Its download never includes a
  // selected step, the interpretation, the article title or any unsaved notes.
  const options = replays.map(({title,problem,steps}) =>
    `<optgroup label="${escape(title)}" data-problem="${escape(problem)}">` +
    steps.map(step => `<option value="${step.id}" data-finding="${escape(step.finding)}"
      data-draft="${escape(newsWatchMarkdown(field => step[field.name]))}">${escape(title)} · ${escape(step.label)}</option>`).join('') +
    '</optgroup>').join('');
  return `<details id="news-replay"><summary>Try a different denominator or deadline</summary>
    <p class="hint">Fixed examples. Nothing is sent or saved when you explore.</p>
    <label for="news-replay-step">Choose a comparison</label>
    <select id="news-replay-step">${options}</select>
    <details id="news-replay-task"><summary>Question and materials only</summary>
      <pre id="news-replay-problem" translate="no"></pre>
      <button type="button" id="news-replay-question">Download question (.txt)</button>
    </details>
    <details id="news-replay-example"><summary>Show finding and example Markdown</summary>
      <p id="news-replay-finding" role="status" translate="no"></p>
      <pre id="news-replay-markdown" translate="no"></pre>
      <button type="button" id="news-replay-download">Download Markdown</button>
    </details>
    <p id="news-replay-status" class="hint" role="status"></p>
    <button type="button" id="news-replay-use" aria-describedby="news-replay-status">Preview in this article</button>
  </details>`;
}
