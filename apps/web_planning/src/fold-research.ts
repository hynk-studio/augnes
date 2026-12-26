import { dot, foldMark, graphic, ice, iris, paper, pink, repeat, round } from './fold-graphics';
import { palmerRows } from './palmer-plot';
import { sourceRevision, study } from './palmer-review-basis.mjs';

const [measured, pooled, ...groups] = palmerRows;
const sum = groups.map(row => row.n).join(' + ') + ' = ' + pooled.n;

// Each branch identifies a published group. Width is decoration. The counts,
// labels and slopes all come from the same edition as the scatterplot.
function fan(withCounts: boolean) {
  const branches = groups.map(({n,id}, i) => {
    const y = 18 + i * 30;
    const sides = repeat(2, side => {
      const x = side ? 534 : 6, stop = side ? 291 : 249, dir = side ? -1 : 1;
      const color = side ? ice : iris;
      const paths = repeat(13, j => {
        const amplitude = (j/12 - .5) * 53;
        return `M${x} 93C${x+dir*97} ${round(93+amplitude*.22)} ${x+dir*103} ${round(y+(y-93)*.42+amplitude)} ${stop} ${y}`;
      });
      return `<path d="${paths}" stroke="${color}" opacity=".58"/>` + dot(stop,y,color,1.85);
    });
    return `<g data-branch="${id}">${sides}
      ${withCounts ? `<text x="270" y="${y+6}" text-anchor="middle" fill="${paper}" font-size="17">${n}</text>` : ''}
      <path class="fold-join" stroke="${paper}" d="M249 ${y}h42"/></g>`;
  }).join('');
  return graphic(540,186,branches+dot(6,93,iris,4)+dot(534,93,ice,4));
}

const counts = fan(true);
const selector = fan(false);
function sample(left: number, label: string, right: number, unit: string) {
  return `<div class="fold-line fold-sample">
    <div><b>${left}</b>${label}</div>${counts}<div><b>${right}</b>${unit}</div>
    <span class="fold-sum" aria-hidden="true">${sum}</span></div>`;
}

// Callers omit these diagrams when the bundled measurement file fails validation.
export const palmerCover = `<a class="fold-plate fold-cover" href="${study}#compare"
    aria-label="Compare the same ${pooled.n} Palmer penguins together and in ${groups.length} groups">
    <div><strong>${foldMark('source')}Palmer penguins</strong><span>CSV / ${sourceRevision.slice(0,8)}</span></div>
    ${sample(pooled.n, 'birds', groups.length, 'groups')}
    <div><span>One pooled trend ↘</span><span>Six group trends ↗</span></div>
  </a>`;

export const palmerGroups = `<div class="fold-groups" hidden>
    ${selector}
    <div role="group" aria-label="Inspect group size and slope">
      ${groups.map(({id,label,n,slope}) => {
        const [species, sex] = id.split('-');
        return `<button type="button" aria-pressed="false" data-group="${id}"
          aria-label="${label}, ${n} birds" title="${label} · ${n} birds"
          data-reading="${label} · ${n} birds · ${slope>0?'+':''}${slope.toFixed(2)} g/mm"><span>${species[0].toUpperCase()}·${sex[0].toUpperCase()}</span>${n}</button>`;
      }).join('')}
    </div>
    <span role="status">Select a count to inspect its slope.</span>
  </div>`;

export const palmerReview = `<div class="fold-plate fold-review">
  ${sample(measured.n,'measured', pooled.n,'recorded sex')}
  <div><strong>${foldMark('source')}Six groups · one CSV</strong>
    <p>${measured.n-pooled.n} birds have no recorded sex. The grouped comparison leaves them out.</p>
    <a href="#published-fits">See the eight fits →</a>
  </div></div>`;

// The three observed runs, keyed by the real evidence anchors. Selection
// follows the existing link, disclosure, history and keyboard handling.
export const runs = [
  {id:'complete', inputs:2, outputs:2, title:'Complete file', text:'The recipe found both required columns.'},
  {id:'missing-column', inputs:1, outputs:0, title:'Missing review status', text:'The full recipe stopped before changing either column.'},
  {id:'material-only', inputs:1, outputs:1, title:'Material-only recipe', text:'Only the material name is needed. All three names changed.'},
];
export function recipeFlow(stopped: boolean) {
  const paths = repeat(2, side => {
    const lines = repeat(27, i => {
      const y = round(55+(i/26-.5)*118);
      return side ? `M${stopped ? 247 : 211} ${y}C345 ${y} 343 55 460 55` : `M4 55C100 55 116 ${y} 211 ${y}`;
    });
    return `<path opacity=".76" stroke="${side ? stopped ? pink : ice : iris}"${side && stopped?' stroke-dasharray="2 4"':''} d="${lines}"/>`;
  });
  return graphic(465,110,paths);
}
export const recipeRuns = `<div class="fold-cases" aria-live="polite">${runs.map(run =>
  `<div class="fold-study" data-run="${run.id}" hidden>
    <div class="fold-plate"><div class="fold-line">
      <div><b>${run.inputs}</b>input column${run.inputs === 1 ? '' : 's'}</div>
      ${recipeFlow(!run.outputs)}<div><b>${run.outputs}</b>operation${run.outputs === 1 ? '' : 's'} run</div>
    </div></div>
    <div><strong>${run.title}</strong><p>${run.text}</p></div>
  </div>`).join('')}</div>`;

const correct = 58, total = 72;
export const storyScore = `${correct} of ${total}`;
export const predictionScores = `<div class="fold-study">
  <div class="fold-plate">${['Text-based predictor','Last-word rule'].map(name =>
    `<div class="fold-score">${name}<span>${correct} / ${total}</span></div>
    <div class="fold-blocks" aria-hidden="true">${repeat(total, i => i < correct ? '<i></i>' : '<i class="miss"></i>')}</div>`
  ).join('')}<small>Totals only · Individual errors differed across units.</small></div>
  <div>${foldMark('recorded')}Recorded choice<strong>Keep the last-word rule</strong>Same score, simpler reference.</div>
</div>`;
