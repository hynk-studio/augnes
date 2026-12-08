import { penguinReviewSection } from './agentic-review-ui';
import { modelOriginsMeta, modelSettingsPath } from './model-connection-policy';
import { brandLogo } from './workspace-brand';
import { projectEntryEnabled, type Environment } from './access';
import {sourceRevision as penguinEdition} from './palmer-review-basis.mjs';

const penguinQuestion = 'Do penguins with deeper bills tend to be heavier?';
const penguinData = 'https://raw.githubusercontent.com/allisonhorst/palmerpenguins/' + penguinEdition + '/inst/extdata/penguins.csv';

interface ResearchCase {
  path:string; label:string; title:string; question?:string; finding:string; evidenceLabel:string;
  introduction:string; caption:string; columns:[string,string];
  observations:{id:string; label:string; result:string; note:string}[];
  initialObservation:string; source:string; nextTitle:string; next:string; decision?:string;
}

// Only these published examples are available through the signed-out reader.
const cases:ResearchCase[] = [
  {
    path: '/research/openrefine-recipes',
    label: 'OpenRefine recipe compatibility',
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
    label: 'Palmer penguin measurements',
    title: 'Why the penguin trend reverses',
    question: penguinQuestion,
    finding: 'Across 333 birds, those with deeper bills tended to weigh less. Within each of the six groups defined by species and sex, those with deeper bills tended to weigh more.',
    evidenceLabel: 'See the penguin results and source data',
    introduction:`${penguinQuestion} The field measurements come from Kristen Gorman and the Palmer Station Long Term Ecological Research team.`,
    caption:'Change in fitted body mass per additional millimetre of bill depth', columns:['Birds compared','Slope (g/mm)'],
    observations:[
      {id:'all-birds',label:'All 342 measured birds together',result:'−191.64',
        note:'This pooled fit uses all birds with both measurements, including the nine without a recorded sex. The slopes compare different birds.'},
      {id:'recorded-sex',label:'333 birds with recorded sex together',result:'−193.01',
        note:'Dropping the nine birds without a recorded sex barely moved the pooled slope. Its direction stayed negative.'},
      {id:'six-groups',label:'The same 333, grouped by species and sex',result:'+54.31 to +193.82 across six groups',
        note:'With the same birds, grouping by species and sex reversed the direction in every group.'},
    ],
    initialObservation:'six-groups', source:`<a href="${penguinData}">Versioned measurements (CSV)</a> · commit <code>${penguinEdition.slice(0,8)}</code>`,
    decision:`<h2>What changed in the published result?</h2>
  <p>In a controlled Augnes study, the editors expanded the analysis from three species
  to six species-by-sex groups. Birch, the editor chosen for publication, also reran
  a contributor’s check of the nine missing sex labels. All six slopes stayed positive
  in all 512 assignments. Both editors using ordinary files independently recovered that result.
  <a href="https://github.com/hynk-studio/augnes/issues/1690#issuecomment-7014565131">Read the editorial decision</a>
  or <a href="https://github.com/hynk-studio/augnes/issues/1633#issuecomment-7014538724">inspect the published tables</a>.</p>
  <p>A community contributor independently calculated the two pooled fits and six group
  fits. Augnes reran the submitted code and matched all eight counts and slopes at the
  published precision. The separate 512-assignment check was part of the editorial study.
  <a href="https://discuss.huggingface.co/t/can-your-data-agent-separate-the-effect-of-dropping-rows-from-the-effect-of-grouping-the-same-penguins-by-species-and-sex/192256">See the community submission and rerun</a>.</p>`,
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
    label: 'Stories260K neuron predictions',
    title: 'Can a neuron description beat a last-word rule?',
    finding: 'Both predictors got 58 of 72 predictions right on the held-out prompts. The project kept the simpler last-word rule as its reference.',
    evidenceLabel: 'See the Stories260K scores and replay instructions',
    introduction:'Both predictors estimated whether each of three units would activate above its median on 24 held-out prompts.',
    caption:'Predictions on the held-out prompts', columns:['Predictor','Correct predictions'],
    observations:[
      {id:'designated',label:'Designated text-based predictor',result:'58 of 72',
        note:'The text-based predictor tied the last-word rule on total correct predictions. Their errors differed across units.'},
      {id:'last-word',label:'Last-word rule',result:'58 of 72',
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

export function findPublicStudies(query:string) {
  const terms=query.split(' ').filter(Boolean);
  return cases.filter(study=>{
    const text=[study.label,study.title,study.question,study.finding,study.caption,...study.observations.map(row=>row.label+' '+row.result)]
      .join(' ').normalize('NFKC').toLowerCase();
    return terms.every(term=>text.includes(term));
  }).map(study=>({url:study.path,subject:study.label,question:study.title,finding:study.finding}));
}

export function publicHeader(env?:Environment,canExplore=true,onExplore=false):string {
  const workspace=env && !projectEntryEnabled(env)?'/':'/projects';
  return `<header><a class="wordmark" href="/">${brandLogo}</a><nav class="participant-nav" aria-label="Main navigation">
    <a href="${workspace}">Workspace</a>${canExplore?' <a href="/explore"'+(onExplore?' aria-current="page"':'')+'>Explore</a>':''} <a href="${modelSettingsPath}">Model settings</a></nav></header>`;
}
export const publicBrowseHeader = publicHeader();

function researchSection(heading: string, otherExamples: typeof publicResearchExamples, lead = '') {
  return `<section aria-labelledby="public-research">
    <h2 id="public-research" tabindex="-1">${heading}</h2>
    ${lead}
    <ul aria-label="Other public research questions">${otherExamples.map(item => `<li><a href="${item.url}">${item.question}</a> · ${item.subject}</li>`).join('')}</ul>
    <p><a href="https://github.com/hynk-studio/augnes/issues/1632">Browse the research portfolio</a></p>
  </section>`;
}

function publishedCase(path:string) {
  const selected=cases.find(item=>item.path===path);
  if(!selected)throw new Error('Unknown public research example: '+path);
  return selected;
}

export function studySpecimen(path:string) {
  const study=publishedCase(path);
  const cited=study.observations.findIndex(row=>row.id===study.initialObservation);
  const start=Math.max(0,cited-1);
  return {subject:study.label,caption:study.caption,columns:study.columns,
    observations:study.observations.slice(start,start+2).map(({label,result})=>({label,result})),
    source_url:study.path+'#observation-'+study.initialObservation};
}

export function renderSpecimen(sample:ReturnType<typeof studySpecimen>):string {
  return `<figure class="public-specimen"><figcaption>${sample.subject}</figcaption>
    <table><caption>${sample.caption}</caption><thead><tr>${sample.columns.map(label=>'<th scope="col">'+label+'</th>').join('')}</tr></thead>
    <tbody>${sample.observations.map(row=>'<tr><th scope="row">'+row.label+'</th><td>'+row.result+'</td></tr>').join('')}</tbody></table>
    <a href="${sample.source_url}">Read the cited observation</a></figure>`;
}

export function renderPublicResearch(featuredPath: string) {
  const selected=publishedCase(featuredPath);
  const featuredResearchExample = { url: selected.path, question: selected.question ?? selected.title, finding: selected.finding };
  const otherExamples = publicResearchExamples.filter(item => item.url !== selected.path);
  const featuredEvidenceLink = `<a href="${selected.path}">${selected.evidenceLabel}</a>`;
  const specimen=renderSpecimen(studySpecimen(featuredPath));
  const publicResearchHome = researchSection('Public research examples', otherExamples, `
  <p class="record-context">${selected.label}</p><h3>${selected.title}</h3>
  <p>${selected.question && selected.question!==selected.title?selected.question+' ':''}${featuredResearchExample.finding}</p>
  <p>${featuredEvidenceLink}</p>`);
  const morePublicResearch = researchSection('More public research examples', otherExamples);
  return { featuredResearchExample, featuredEvidenceLink, publicResearchHome, morePublicResearch, specimen };
}

export const { featuredResearchExample, featuredEvidenceLink, publicResearchHome, morePublicResearch, specimen:publicSpecimen } =
  renderPublicResearch('/research/palmer-penguins');

function researchPage(study:ResearchCase,env:Environment) {
  const rows = study.observations.map(item => `<tr><th scope="row"><a id="observation-${item.id}" href="#note-${item.id}">${item.label}</a></th><td>${item.result}</td></tr>`).join('');
  const notes = study.observations.map(item => `<details name="observation"${item.id===study.initialObservation?' open':''}>
    <summary>${item.label}</summary><p id="note-${item.id}" tabindex="-1">${item.note}</p>
    <a href="#observation-${item.id}">Return to this observation</a></details>`).join('');
  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
${study.path==='/research/palmer-penguins' ? modelOriginsMeta(env) : ''}
<title>${study.title} · Augnes</title>
<link rel="stylesheet" href="/auth/style.css">
</head><body>
${publicHeader(env)}
<main class="research-case public-record"><p class="record-context">${study.label} · Published research</p>
<h1>${study.title}</h1><p>${study.introduction}</p>
<div class="record-spread">
  <section class="record-evidence" aria-label="Published evidence"><table><caption>${study.caption}</caption>
    <thead><tr><th scope="col">${study.columns[0]}</th><th scope="col">${study.columns[1]}</th></tr></thead><tbody>${rows}</tbody></table>
    <p class="record-binding">${study.source}</p></section>
  <aside class="record-annotation" aria-label="Interpretation"><h2>Interpretation</h2>${notes}</aside>
</div>
${study.path==='/research/palmer-penguins'?penguinReviewSection(env,penguinEdition):''}
<section class="record-handoff"><h2>${study.nextTitle}</h2>${study.next}</section>
${study.decision?'<section>'+study.decision+'</section>':''}
</main></body></html>`;
}

export const publicResearchPages = new Map(cases.map(study => [study.path,(env:Environment)=>researchPage(study,env)]));

export const publicResearchStyle = `
.research-case table{width:100%;border-collapse:collapse}
.research-case caption{text-align:start;margin-bottom:.65rem}
.research-case th,.research-case td{text-align:start;vertical-align:top;padding:.45rem .35rem;overflow-wrap:anywhere}
.research-case tbody th{font-weight:400}
.research-case .record-annotation details{margin:.4rem 0;padding:.25rem 0}
.research-case .record-annotation details p{margin:.25rem 0}
.research-case :target{outline:2px solid currentColor;outline-offset:2px}
.research-case ol{padding-inline-start:1.5rem}
.research-case li+li{margin-top:.5rem}
#review-study{margin-block:1.5rem;padding-block:1rem;border-block:1px solid var(--line)}
#review-proposals>div+div{margin-top:.75rem}
#review-selection{margin-block:1rem}
#review-selection legend,#review-followup dt{font-weight:600}
#review-followup dd{margin:0 0 .5rem}
#review-consent{max-width:min(32rem,calc(100% - 2rem));overflow-wrap:anywhere;background:var(--surface);color:var(--ink);border:1px solid var(--line)}
#review-study [hidden]{display:none}`;
