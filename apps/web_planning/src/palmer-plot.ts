import { hash } from './contract';
import { publishedPalmerRows, sourceHash, sourceRevision, study } from './palmer-review-basis.mjs';

export const penguinData = 'https://raw.githubusercontent.com/allisonhorst/palmerpenguins/' + sourceRevision + '/inst/extdata/penguins.csv';

// The JS record is inferred from mixed arrays. Narrow it here, leaving the
// published module (also used by standalone review readers) byte-for-byte intact.
export const palmerRows = publishedPalmerRows().map(({ id, label, n, slope }) => {
  if (typeof id !== 'string' || typeof label !== 'string' || typeof n !== 'number' || typeof slope !== 'number') {
    throw new Error('Invalid published Palmer row');
  }
  return { id, label, n, slope };
});

type Point = { x: number; y: number; group: string };
export const palmerSpecies = [
  {id:'adelie', label:'Adélie', symbol:'○', shape:'circle'},
  {id:'chinstrap', label:'Chinstrap', symbol:'△', shape:'triangle'},
  {id:'gentoo', label:'Gentoo', symbol:'□', shape:'square'},
];
const px = (x: number) => ((x - 12) * 60).toFixed(1);
const py = (y: number) => ((6500 - y) * .07).toFixed(1);

// Draw only the fixed published edition. A different file cannot inherit its fits.
// Use one path per group, with the published slope through its sample centroid.
export function renderPalmerPlot(csv: string) {
  if (hash(csv) !== 'sha256:' + sourceHash) return '';
  const birds: Point[] = [];
  for (const line of csv.trimEnd().split('\n').slice(1)) {
    const [species, , , depth, , mass, sex] = line.split(',');
    if (depth !== 'NA' && mass !== 'NA' && sex !== 'NA') {
      birds.push({x:Number(depth), y:Number(mass), group:species.toLowerCase() + '-' + sex});
    }
  }
  const [, pooled, ...groups] = palmerRows;
  const trend = (points: Point[], slope: number) => {
    const xs = points.map(p => p.x);
    const intercept = points.reduce((sum, p) => sum + p.y - slope * p.x, 0) / points.length;
    const at = (x: number) => px(x) + ',' + py(slope * x + intercept);
    return `M${at(Math.min(...xs))}L${at(Math.max(...xs))}`;
  };
  if (birds.length !== pooled.n) return '';
  let marks = '', fits = '';
  for (const row of groups) {
    const points = birds.filter(bird => bird.group === row.id);
    if (points.length !== row.n) return '';
    const shape = row.id.startsWith('adelie-') ? 'm-2.6,0a2.6,2.6 0 1,0 5.2,0a2.6,2.6 0 1,0 -5.2,0z'
      : row.id.startsWith('chinstrap-') ? 'm0,-3.4l3.2,5.8h-6.4z' : 'm-2.5,-2.5h5v5h-5z';
    const d = points.map(({x,y}) => 'M'+px(x)+','+py(y)+shape).join('');
    const species = row.id.split('-')[0];
    marks += `<path class="${row.id.endsWith('-male') ? 'filled' : 'open'}" data-species="${species}" d="${d}"/>`;
    fits += `<path data-species="${species}" data-fit="${row.id}" d="${trend(points, row.slope)}"/>`;
  }
  return `<div class="palmer-chart">
    <div class="plot-label">Body mass (g)<span>n = ${pooled.n}</span></div>
    <div class="plot-grid" role="img" aria-labelledby="plot-summary">
      <span class="sr-only" id="plot-summary">Scatterplot of bill depth in millimetres against body mass in grams for ${pooled.n} birds with recorded sex. The dashed pooled trend slopes down.<span class="plot-group-label"> Each of the six group trends slopes up.</span></span>
      <div class="plot-y" aria-hidden="true"><span>6,000</span><span>5,000</span><span>4,000</span><span>3,000</span></div>
      <svg viewBox="0 0 600 280" aria-hidden="true" focusable="false">
        <path class="grid-lines" d="M0 35h600M0 105h600M0 175h600M0 245h600M60 0v280M180 0v280M300 0v280M420 0v280M540 0v280"/>
        <g class="plot-marks">${marks}</g>
        <path class="pooled-fit" d="${trend(birds, pooled.slope)}"/>
        <g class="group-fits">${fits}</g>
      </svg>
      <div class="plot-x" aria-hidden="true"><span>13</span><span>15</span><span>17</span><span>19</span><span>21</span></div>
      <div class="plot-axis">Bill depth (mm)</div>
    </div>
    <div class="plot-key">
      <span class="trend-key"><span class="group-key"><i class="line-key"></i>Group trends</span>
        <span><i class="line-key pooled"></i>Pooled trend</span></span>
      ${palmerSpecies.map(({id,label,symbol,shape}) =>
        `<a href="${study}#published-${id}" data-species="${id}" aria-label="${label}, ${shape} markers. See both published fits">${symbol} ${label}</a>`).join('')}
      <span>Open = female · Filled = male</span>
    </div>
  </div>`;
}
