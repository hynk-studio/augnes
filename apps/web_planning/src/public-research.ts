import { foldMark } from './fold-graphics';
import { palmerGroups, predictionScores, recipeRuns, storyScore } from './fold-research';
import { sharedPageMeta } from './public-project-page';
import { interactiveNavigation, staticNavigation } from './public-navigation';
import { appearanceHead } from './web-appearance';
import { penguinReviewSection } from './agentic-review-ui';
import { reviewDiscovery } from './agentic-review-site';
import { modelOriginsMeta } from './model-connection-policy';
import { publicFooter, publicHeader, publicMeta } from './public-shell';
import type { Environment } from './access';
import { palmerRows, palmerSpecies, penguinData } from './palmer-plot';
import {sourceRevision as penguinEdition, sourceHash, study as penguinPath} from './palmer-review-basis.mjs';

const penguinQuestion = 'Do penguins with deeper bills tend to be heavier?';

interface ResearchCase {
  path:string; label:string; tab:string; title:string; question?:string; finding:string; evidenceLabel:string;
  introduction:string; caption:string; columns:[string,string];
  observations:{id:string; label:string; result:string; note:string}[];
  initialObservation:string; source:string; nextTitle:string; next:string; decision?:string;
}

// Only these published examples are available through the signed-out reader.
const cases:ResearchCase[] = [
  {
    path: '/research/openrefine-recipes',
    label: 'OpenRefine recipe compatibility', tab: 'OpenRefine recipes',
    title: 'What happens when a recipe needs a missing column?',
    finding: 'With the review-status column missing, the full recipe ran neither operation. Running the material-name operation on its own lowercased all three names.',
    evidenceLabel: 'Inspect the OpenRefine inputs and observed exports',
    introduction:'An OpenRefine recipe cleaned two columns in a sample catalog. A later export omitted the review status.',
    caption:'Recipe history and cell changes in OpenRefine 3.10.0', columns:['Fixture and recipe','Observed outcome'],
    observations:[
      {id:'complete',label:'Complete file, full recipe',result:'Both operations ran',
        note:'The complete three-row file supplies both columns the recipe needs.'},
      {id:'missing-column',label:'Missing status, full recipe',result:'Neither operation ran',
        note:'Removing the review-status column also prevented the material-name operation from running in the full recipe.'},
      {id:'material-only',label:'Missing status, material-only recipe',result:'All three names lowercased',
        note:'The material-name operation ran on the same reduced file when applied on its own.'},
    ],
    initialObservation:'missing-column', source:'<a href="https://github.com/hynk-studio/augnes/issues/1637#issuecomment-7044820529">Inspect the inputs, recipe and observed exports</a>',
    nextTitle:'Try it in OpenRefine',
    next:`<p>Import the two three-row fixtures separately. Compare the history after running
      the full recipe and the material-only recipe. Record which operations ran and
      which cells changed. You can share your result in the
      <a href="https://github.com/hynk-studio/augnes/issues/1637">file-format workstream</a>.</p>`,
  },
  {
    path: '/research/palmer-penguins',
    label: 'Palmer penguin measurements', tab: 'Palmer penguins',
    title: 'Why the penguin trend reverses',
    question: penguinQuestion,
    finding: 'Across 333 birds, those with deeper bills tended to weigh less. Within each of the six groups defined by species and sex, those with deeper bills tended to weigh more.',
    evidenceLabel: 'Read the full penguin study',
    introduction:`Field measurements from Kristen Gorman and the Palmer Station Long Term Ecological Research team, 2007–2009.`,
    caption:'Change in fitted body mass per additional millimetre of bill depth', columns:['Birds compared','Slope (g/mm)'],
    observations:[
      {id:'all-birds',label:'All 342 measured birds together',result:'−191.64',
        note:'This pooled fit uses all birds with both measurements, including the nine without a recorded sex. The slopes compare different birds.'},
      {id:'recorded-sex',label:'333 birds with recorded sex together',result:'−193.01',
        note:'Dropping the nine birds without a recorded sex barely moved the pooled slope. Its direction stayed negative.'},
      {id:'six-groups',label:'The same 333, grouped by species and sex',result:'+54.31 to +193.82 across six groups',
        note:'Grouping the same birds by species and sex reversed the direction in every group. These fits combine 2007–2009. Check each year separately before drawing a conclusion about that year.'},
    ],
    initialObservation:'six-groups', source:`<a data-study-csv href="${penguinData}">Original CSV</a> · revision <code>${penguinEdition.slice(0,8)}</code>`,
    decision:`<h2 id="editorial-review" tabindex="-1">What changed in the published result?</h2>
  <p>${foldMark('recorded')}<strong>Editorial decision.</strong> The editors broadened the finding from three species
  to six groups by species and sex. Two internal agent contributors also asked a question
  outside the brief. Could the nine missing sex labels reverse any group trend?</p>
  <p>Birch, the editor chosen for publication, reran the contributed code and published the
  ranges for all six slopes. They stayed positive in all 512 possible assignments.
  The two comparison editors reached the same conclusion independently in this controlled study.
  <a href="https://github.com/hynk-studio/augnes/issues/1690#issuecomment-7014565131">Read the editorial decision</a>
  or <a href="https://github.com/hynk-studio/augnes/issues/1633#issuecomment-7014538724">inspect the published tables</a>.</p>
  <p><strong>Independent reproduction.</strong>
  <a href="https://discuss.huggingface.co/t/can-your-data-agent-separate-the-effect-of-dropping-rows-from-the-effect-of-grouping-the-same-penguins-by-species-and-sex/192256/4">@nootxlm (1OF1 Research)</a>
  recalculated the two pooled fits and six group fits. Augnes reran the submitted code and matched
  all eight counts and slopes at the published precision. The 512 assignments were a separate editorial check.</p>
  <p><strong>Follow-up.</strong> We <a href="https://discuss.huggingface.co/t/can-your-data-agent-separate-the-effect-of-dropping-rows-from-the-effect-of-grouping-the-same-penguins-by-species-and-sex/192256/9">asked about changing the species mix</a>.
  Augnes calculated the three species-pair fits in the successor view. The community reproduction above covers the original eight fits.</p>`,
    nextTitle:'Repeat the comparison',
    next:`<ol>
    <li>Open the <a href="${penguinData}">versioned measurements (CSV)</a>
    in your spreadsheet or analysis tool. Fit body mass in grams against bill depth in
    millimetres with an intercept, using rows with both measurements.</li>
    <li>Drop rows with missing sex and repeat the fit. Keep those same rows and fit
    each species-by-sex group separately. Which step changes the sign?</li>
    <li>Compare your counts and slopes with the
    <a href="https://github.com/hynk-studio/augnes/issues/1633#issuecomment-7057186092">eight-fit replay and plotting code</a>.
    You can keep your result privately or use your GitHub account to
    <a href="https://github.com/hynk-studio/augnes/issues/1633">report a discrepancy</a>.</li>
  </ol>`,
  },
  {
    path: '/research/stories260k',
    label: 'Stories260K neuron predictions', tab: 'Stories260K predictions',
    title: 'Can a neuron description beat a last-word rule?',
    finding: `Both predictors got ${storyScore} predictions right on the held-out prompts. The project kept the simpler last-word rule as its reference.`,
    evidenceLabel: 'See the Stories260K scores and replay instructions',
    introduction:'Both predictors estimated whether each of three units would activate above its median on 24 held-out prompts.',
    caption:'Predictions on the held-out prompts', columns:['Predictor','Correct predictions'],
    observations:[
      {id:'designated',label:'Designated text-based predictor',result:storyScore,
        note:'The text-based predictor tied the last-word rule on total correct predictions. Their errors differed across units.'},
      {id:'last-word',label:'Last-word rule',result:storyScore,
        note:'Using only the final word matched the total score. The project kept this simpler rule as its reference.'},
    ],
    initialObservation:'last-word', source:'<a href="https://github.com/hynk-studio/augnes/issues/1634#issuecomment-7006509035">Compare the scores and decision</a>',
    nextTitle:'Try the predictor',
    next:`<p>Use the <a href="https://github.com/hynk-studio/augnes/issues/1687#issuecomment-7006498660">public archive and replay instructions</a>
      to check the sealed submissions or run the predictor on your own text without model weights.
      Recalculating the held-out scores requires the project's original evaluation kit.</p>`,
  },
];

export const publicResearchExamples = cases.map(({ path, label, title }) => ({
  url: path, subject: label, question: title,
}));

// Index only the published text. Keep the existing Explore study projection stable.
export const studySearchIndex = cases.map(study=>({
  study:{url:study.path,subject:study.label,question:study.title,finding:study.finding},
  text:[study.question??study.title,study.finding,study.caption],
  observations:study.observations.map(row=>({id:row.id,text:row.label+' '+row.result})),
  initial:study.initialObservation,
  edition:study.path===penguinPath ? penguinEdition : undefined,
}));

function researchSection(heading: string, otherExamples: typeof publicResearchExamples, anchor = 'public-research') {
  return `<section aria-labelledby="${anchor}">
    <h2 id="${anchor}" tabindex="-1">${heading}</h2>
    <ul class="study-list" aria-label="Other public research questions">${otherExamples.map(item =>
      `<li><span class="record-context">${foldMark('source')}${item.subject}</span><a href="${item.url}">${item.question}</a></li>`).join('')}</ul>
    <p><a href="https://github.com/hynk-studio/augnes/issues/1632">Browse the research portfolio</a></p>
  </section>`;
}

function publishedCase(path:string) {
  const selected=cases.find(item=>item.path===path);
  if(!selected)throw new Error('Unknown public research example: '+path);
  return selected;
}

export function studySpecimen(path:string,observation?:string) {
  const study=publishedCase(path);
  const cited=study.observations.findIndex(row=>row.id===(observation??study.initialObservation));
  const start=Math.max(0,cited-1);
  return {subject:study.label,caption:study.caption,columns:study.columns,
    observations:study.observations.slice(start,start+2).map(({label,result})=>({label,result})),
    source_url:study.path+'#observation-'+study.observations[cited].id};
}

export function renderSpecimen(sample:ReturnType<typeof studySpecimen>):string {
  return `<figure class="public-specimen"><figcaption>${sample.subject}</figcaption>
    <table${sample.source_url.startsWith(penguinPath+'#') ? ' class="measurements"' : ''}><caption>${sample.caption}</caption><thead><tr>${sample.columns.map(label=>'<th scope="col">'+label+'</th>').join('')}</tr></thead>
    <tbody>${sample.observations.map(row=>'<tr><th scope="row">'+row.label+'</th><td>'+row.result+'</td></tr>').join('')}</tbody></table>
    <a href="${sample.source_url}">Read the cited observation</a></figure>`;
}

export function renderPublicResearch(featuredPath: string) {
  const selected=publishedCase(featuredPath);
  const featuredResearchExample = { url: selected.path, question: selected.question ?? selected.title, finding: selected.finding };
  const otherExamples = publicResearchExamples.filter(item => item.url !== selected.path);
  const featuredEvidenceLink = `<a href="${selected.path}">${selected.evidenceLabel}</a>`;
  const sample = studySpecimen(featuredPath);
  const specimen = renderSpecimen(sample);
  const featured = `<div class="feature-copy">
    <p class="record-context">${foldMark('source')}${selected.label}</p>
    <h2 id="feature-question">${featuredResearchExample.question}</h2>
    <p>${featuredResearchExample.finding}</p>
    <p class="feature-action">${featuredEvidenceLink}</p>
    ${selected.path === penguinPath ? `<a class="fold-recheck" href="${penguinPath}#review-study">${foldMark('question')}Would both claims survive a recheck?</a>` : ''}
  </div>`;
  const morePublicResearch = researchSection('More public research examples', otherExamples);
  const otherStudies = researchSection('More research', otherExamples, 'more-research');
  return { featuredResearchExample, featuredEvidenceLink, otherStudies, morePublicResearch, specimen,
    workbench(plot: string) {
      const evidence = plot && selected.path === penguinPath
        ? `<figure class="public-specimen">${plot}
            <figcaption><span>${selected.title}</span>
              <a href="${sample.source_url}">Read the cited observation</a></figcaption>
          </figure>` : specimen;
      return `<section class="feature-bench" id="public-research" tabindex="-1" aria-labelledby="feature-question">${featured}${evidence}</section>`;
    } };
}

export const { featuredResearchExample, featuredEvidenceLink, otherStudies, morePublicResearch, workbench } =
  renderPublicResearch(penguinPath);

function studyNavigation(hasPlot: boolean) {
  return `<nav class="study-nav" aria-label="Study sections">
    <span>On this page</span>
    <button type="button" aria-controls="study-links" aria-expanded="false" hidden><span>On this page</span> <span id="study-location"></span></button>
    <div id="study-links">
      <a href="#top" aria-label="Overview, back to top">Overview</a>
      ${hasPlot ? '<a href="#compare">Compare</a>' : ''}
      <a href="#evidence">Evidence</a>
      <a href="#review-study">Review</a>
      <a href="#review-current" hidden>Your selection</a>
      <a href="#resume-review" hidden>Review files</a>
      <a href="#repeat">Sources</a>
    </div>
  </nav>`;
}

function comparisonBench(plot: string) {
  if (!plot) return '<p class="notice warning">The plot is unavailable. Use the published observations and source below.</p>';
  const [, pooled, ...groups] = palmerRows;
  return `<section id="compare" class="comparison-bench" tabindex="-1" aria-label="Published comparison">
    <fieldset class="plot-mode">
      <legend>Compare the same ${pooled.n} birds</legend>
      <div>
        <label><input type="radio" name="trend" value="pooled" aria-describedby="pooled-trend">All together</label>
        <label><input type="radio" name="trend" value="groups" aria-describedby="group-trends" checked>By species and sex</label>
      </div>
      <a href="#published-fits">See all eight published fits</a>
    </fieldset>
    ${plot}
    <div class="plot-reading">
      ${palmerGroups}
      <div class="group-reading"><span class="measure">${groups.filter(row=>row.slope>0).length} / ${groups.length}</span>
        <strong> groups slope up</strong>
        <p id="group-trends">Within each group, birds with deeper bills tended to weigh more. Pooling the same birds reverses the trend.</p></div>
      <div class="pooled-reading"><span class="measure">${pooled.slope.toFixed(2).replace('-', '−')}</span> <strong>g/mm</strong>
        <p id="pooled-trend">Across all ${pooled.n} birds, the fitted body mass falls as bill depth increases. This compares different birds.</p></div>
    </div>
  </section>`;
}

function publishedFits() {
  const rows = (fits: typeof palmerRows) => fits.map(row=>`<tr data-evidence-id="${row.id}"><th scope="row">${row.label}</th><td>${row.n}</td>
    <td>${row.slope > 0 ? '+' : ''}${row.slope.toFixed(2).replace('-', '−')}</td></tr>`).join('');
  return `<details class="published-fits"><summary>Published fits and source revision</summary>
    <div class="published-values">
      <table class="measurements" id="published-fits" tabindex="-1">
        <caption>Published change in body mass per additional millimetre of bill depth</caption>
        <thead><tr><th scope="col">Birds compared</th><th scope="col">Birds</th><th scope="col">Slope (g/mm)</th></tr></thead>
        <tbody>${rows(palmerRows.slice(0,2))}</tbody>
        ${palmerSpecies.map(({id,label})=>`<tbody id="published-${id}" tabindex="-1" aria-label="${label}">
          ${rows(palmerRows.filter(row=>row.id.startsWith(id+'-')))}</tbody>`).join('')}
      </table>
      <div class="published-source">
        <h3>Source and method</h3>
        <p>The chart uses the 333 birds with recorded sex. Each line uses the published slope rounded to two decimal places and passes through the mean of its sample.</p>
        <p><a href="#repeat">How to repeat the calculation</a></p>
        <p>CSV revision <code>${penguinEdition}</code></p>
        <p>SHA-256 <code>${sourceHash}</code></p>
      </div>
    </div>
  </details>`;
}

function researchPage(study:ResearchCase, env:Environment, recipient:boolean, plot:string) {
  const palmer = study.path === penguinPath;
  const rows = study.observations.map(item => `<tr><th scope="row"><a id="observation-${item.id}" href="#note-${item.id}">${item.label}</a></th><td>${item.result}</td></tr>`).join('');
  const notes = study.observations.map(item => `<details open>
    <summary>${item.label}</summary><p id="note-${item.id}" tabindex="-1">${item.note}</p>
    <a href="#observation-${item.id}">Return to this observation</a></details>`).join('');
  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">${palmer ? appearanceHead : publicMeta}
${palmer ? modelOriginsMeta(env) + `<link rel="agent-manifest" href="${reviewDiscovery.manifest}">` : ''}
<title>${study.tab} · Augnes</title>
${recipient ? sharedPageMeta(env,study.path,study.title,study.introduction) : ''}
<link rel="stylesheet" href="/auth/style.css">
</head><body class="public-page">
${publicHeader({env, recipient, surface:palmer ? 'palmer' : 'nav', active:'explore-section'})}
<main id="main" tabindex="-1" class="research-case public-record">
${palmer ? studyNavigation(Boolean(plot)) : ''}
<p class="record-context"><a data-back-to-results hidden>← Back to results</a>
  <a href="/explore">Explore</a> / Published research / ${study.label}</p>
<div class="public-title"><h1>${study.question ?? study.title}</h1>
${palmer?`<div class="public-actions"><a href="#review-study" class="action-link">Review the two claims ↓</a>
  <a id="open-study-file" href="#review-file-input" hidden>Open a review file</a></div>`:''}</div>
<p class="public-lead">${study.introduction}</p>
${palmer ? `<p class="study-source">${foldMark('prior')}${study.source} · <a href="/agentic/penguins.csv" download="penguins.csv">Download the CSV used here</a></p>` : ''}
${palmer ? comparisonBench(plot) : `${study.path === '/research/openrefine-recipes' ? recipeRuns :
  study.path === '/research/stories260k' ? predictionScores : ''}
  <p class="study-finding">${study.finding}</p>`}
<div class="record-spread" data-initial="${study.initialObservation}">
  <section class="record-evidence" aria-label="Published evidence"${palmer ? ' id="evidence" tabindex="-1"' : ''}><table${palmer ? ' class="measurements"' : ''}><caption>${study.caption}</caption>
    <thead><tr><th scope="col">${study.columns[0]}</th><th scope="col">${study.columns[1]}</th></tr></thead><tbody>${rows}</tbody></table>
    ${palmer ? '' : `<p class="record-binding">${study.source}</p>`}</section>
  <aside class="record-annotation" aria-label="Interpretation"><h2>${foldMark('source')}Interpretation</h2>${notes}</aside>
</div>
${palmer ? publishedFits() + penguinReviewSection(env,penguinEdition,recipient,Boolean(plot)) : ''}
<div class="study-method">
  <section class="record-handoff" id="repeat" tabindex="-1"><h2>${foldMark('source')}${study.nextTitle}</h2>${study.next}</section>
  ${study.decision?'<section>'+study.decision+'</section>':''}
</div>
<nav class="public-actions" aria-label="Explore studies"><a data-back-to-results hidden>← Back to results</a>
  <a href="/explore">Explore all studies</a></nav>
</main>${publicFooter()}${palmer ? interactiveNavigation : staticNavigation}</body></html>`;
}

export const publicResearchPages = new Map(cases.map(study =>
  [study.path, (env:Environment, recipient = false, plot = '') => researchPage(study,env,recipient,plot)]));
