export const penguinCasePath = '/research/palmer-penguins';

export const penguinCaseStyle = `
.penguin-case { max-width: 48rem; margin-inline: auto; }
.penguin-case table { width: 100%; border-collapse: collapse; margin-block: 1.5rem; }
.penguin-case th, .penguin-case td { text-align: start; vertical-align: top; padding: .5rem; border-bottom: 1px solid var(--line); }
.penguin-case h2 { margin-top: 2rem; }
.penguin-case ol { padding-inline-start: 1.5rem; }
.penguin-case li + li { margin-top: .5rem; }`;

export const penguinCaseHtml = `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Why the penguin trend reverses · Augnes</title>
<link rel="stylesheet" href="/auth/style.css">
</head><body>
<header><a class="wordmark" href="/">augnes</a></header>
<main class="penguin-case">
  <h1>Why the penguin trend reverses</h1>
  <p>Do penguins with deeper bills tend to be heavier? Among 333 birds with recorded sex,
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
  </ol>
</main></body></html>`;
