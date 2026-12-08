const penguinQuestion = 'Do penguins with deeper bills tend to be heavier?';

// Only these published examples are available through the signed-out reader.
const cases = [
  {
    path: '/research/openrefine-recipes',
    label: 'OpenRefine recipe compatibility',
    title: 'What happens when a recipe needs a missing column?',
    finding: 'With the review-status column missing, the full recipe ran neither operation. Running the material-name operation on its own lowercased all three names.',
    evidenceLabel: 'Inspect the OpenRefine inputs and observed exports',
    body: `<p>An OpenRefine recipe cleaned two columns in a sample catalog. When a new
      export omitted the review status, could the recipe still clean the material names?</p>
    <h2>What the test found</h2>
    <p>In a controlled test on OpenRefine 3.10.0, the full recipe ran both operations
      on the complete file. With the status column missing, zero operations ran. Applying
      the material-only operation changed all three names to lowercase.
      <a href="https://github.com/hynk-studio/augnes/issues/1637#issuecomment-7044820529">Inspect the inputs, recipe and observed exports</a>.</p>
    <h2>Try it in OpenRefine</h2>
    <p>Import the two three-row fixtures separately. Compare the history after running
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
    body: `<p>${penguinQuestion} Among 333 birds with recorded sex,
  the answer changes depending on how you group the same birds. The field measurements
  come from Kristen Gorman and the Palmer Station Long Term Ecological Research team.</p>
  <table>
    <caption>Change in fitted body mass per additional millimetre of bill depth</caption>
    <thead><tr><th scope="col">Birds compared</th><th scope="col">Slope (g/mm)</th></tr></thead>
    <tbody>
      <tr><th scope="row">All 342 measured birds together</th><td>−191.64</td></tr>
      <tr><th scope="row">333 birds with recorded sex together</th><td>−193.01</td></tr>
      <tr><th scope="row">The same 333, grouped by species and sex</th><td>+54.31 to +193.82 across six groups</td></tr>
    </tbody>
  </table>
  <p>Dropping nine rows barely moved the pooled slope. Splitting the remaining sample
  into groups reversed its direction in every group. The slopes compare different birds.</p>

  <h2>What changed in the published result?</h2>
  <p>In a controlled Augnes study, the editors expanded the analysis from three species
  to six species-by-sex groups. Birch, the editor chosen for publication, also reran
  a contributor’s check of the nine missing sex labels. All six slopes stayed positive
  in all 512 assignments. Both editors using ordinary files independently recovered that result.
  <a href="https://github.com/hynk-studio/augnes/issues/1690#issuecomment-7014565131">Read the editorial decision</a>
  or <a href="https://github.com/hynk-studio/augnes/issues/1633#issuecomment-7014538724">inspect the published tables</a>.</p>
  <p>A community contributor independently calculated the two pooled fits and six group
  fits. Augnes reran the submitted code and matched all eight counts and slopes at the
  published precision. The separate 512-assignment check was part of the editorial study.
  <a href="https://discuss.huggingface.co/t/can-your-data-agent-separate-the-effect-of-dropping-rows-from-the-effect-of-grouping-the-same-penguins-by-species-and-sex/192256">See the community submission and rerun</a>.</p>

  <h2>Repeat the comparison</h2>
  <ol>
    <li>Open the <a href="https://raw.githubusercontent.com/allisonhorst/palmerpenguins/8957207b78d6ccd1b4654a9dd9c9041b657478ab/inst/extdata/penguins.csv">versioned measurements (CSV)</a>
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
    body: `<p>The Stories260K project compared a text-based predictor with a simple rule
      that used only the final word. Both predicted whether each of three units would
      activate above its median on 24 held-out prompts.</p>
    <h2>What the test found</h2>
    <p>The designated predictor and the last-word rule each got 58 of 72 predictions
      right. Their errors differed across units. The project retained the simpler rule
      as its reference for this test.
      <a href="https://github.com/hynk-studio/augnes/issues/1634#issuecomment-7006509035">Compare the scores and decision</a>.</p>
    <h2>Try the predictor</h2>
    <p>Use the <a href="https://github.com/hynk-studio/augnes/issues/1687#issuecomment-7006498660">public archive and replay instructions</a>
      to check the sealed submissions or run the predictor on your own text without model weights.
      Recalculating the held-out scores requires the project's original evaluation kit.</p>`,
  },
];

export const publicResearchExamples = cases.map(({ path, label, title }) => ({
  url: path, subject: label, question: title,
}));

function researchSection(heading: string, otherExamples: typeof publicResearchExamples, lead = '') {
  return `<section aria-labelledby="public-research">
    <h2 id="public-research" tabindex="-1">${heading}</h2>
    ${lead}
    <ul aria-label="Other public research questions">${otherExamples.map(item => `<li><a href="${item.url}">${item.question}</a> · ${item.subject}</li>`).join('')}</ul>
    <p><a href="https://github.com/hynk-studio/augnes/issues/1632">Browse the research portfolio</a></p>
  </section>`;
}

export function renderPublicResearch(featuredPath: string) {
  const selected = cases.find(item => item.path === featuredPath);
  if (!selected) throw new Error('Unknown public research example: ' + featuredPath);
  const featuredResearchExample = { url: selected.path, question: selected.question ?? selected.title, finding: selected.finding };
  const otherExamples = publicResearchExamples.filter(item => item.url !== selected.path);
  const featuredEvidenceLink = `<a href="${selected.path}">${selected.evidenceLabel}</a>`;
  const publicResearchHome = researchSection('Public research examples', otherExamples, `
  <h3>${featuredResearchExample.question}</h3>
  <p>${featuredResearchExample.finding}</p>
  <p>${featuredEvidenceLink}</p>`);
  const morePublicResearch = researchSection('More public research examples', otherExamples);
  return { featuredResearchExample, featuredEvidenceLink, publicResearchHome, morePublicResearch };
}

export const { featuredResearchExample, featuredEvidenceLink, publicResearchHome, morePublicResearch } =
  renderPublicResearch('/research/palmer-penguins');

export const publicResearchPages = new Map(cases.map(({ path, title, body }) => [
  path, `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} · Augnes</title>
<link rel="stylesheet" href="/auth/style.css">
</head><body>
<header><a class="wordmark" href="/">augnes</a></header>
<main class="research-case"><h1>${title}</h1>
${body}
</main></body></html>`,
]));

export const publicResearchStyle = `
.research-case { max-width: 48rem; margin-inline: auto; }
.research-case table { width: 100%; border-collapse: collapse; margin-block: 1.5rem; }
.research-case th, .research-case td { text-align: start; vertical-align: top; padding: .5rem; border-bottom: 1px solid var(--line); }
.research-case h2 { margin-top: 2rem; }
.research-case ol { padding-inline-start: 1.5rem; }
.research-case li + li { margin-top: .5rem; }`;
