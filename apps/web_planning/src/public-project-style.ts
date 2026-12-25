// The directory, full page, preview and linked request share the same
// typography and evidence rows. Keep all controls in document order.
export const projectStyle = `
.public-page .project-card { padding-block: 1.45rem; }
.project-card :is(h2,h3) a, .project-resources a, .project-path a, .project-home .public-actions a {
  text-decoration: none; font-weight: 600;
}
.public-page .project-card :is(h2,h3) a {
  display: inline-block; font: 620 clamp(1.18rem, 1.5vw, 1.46rem)/1.35 var(--heading);
  letter-spacing: -.025em; min-height: 32px;
}
.project-card :is(h2,h3) a::after, .project-resources a::after {
  content: ' ↗' / ''; font-family: var(--body); font-weight: 400;
}
.project-card :is(h2,h3) a::after { content: ' →' / ''; }
.public-page :is(.project-card,.project-home,.project-resources,.project-path) a:not(.action-link):is(:hover,:focus-visible) {
  text-decoration: underline; text-underline-offset: .2em;
}
.project-card .public-actions { margin-top: .85rem; }
.project-card .public-actions small { margin-inline-start: auto; color: var(--muted); }
.project-card .open-question strong, .project-label { color: var(--selected); }
.project-card .project-status { font-size: .97rem; }
.project-status strong, .resource-kind { color: var(--trace); }
.project-path {
  display: flex; align-items: center; flex-wrap: wrap; gap: 0 1.25rem;
  font-size: .92rem; margin-block: -.5rem 1.15rem;
}
.project-path a { display: inline-flex; align-items: center; min-height: 44px; }
.project-path a[type] { margin-inline-start: auto; font-weight: 500; }
.project-path [data-back-to-results]:not([hidden]) + a { display: none; }
.project-intro, .project-section {
  display: grid; grid-template-columns: minmax(0, 1.45fr) minmax(0, 1fr);
  gap: 1.5rem var(--gap); align-items: start; padding-bottom: var(--gap);
}
.public-page .project-intro > div > :is(h1,h2) {
  font-size: clamp(2.25rem, 4vw, 3.75rem); letter-spacing: -.052em; margin: 0; line-height: 1.12;
}
.public-page .project-purpose { font-size: clamp(1.1rem, 1.38vw, 1.28rem); line-height: 1.48; max-width: 54ch; margin-block: 1rem; }
.project-question { background: var(--sheet); border-inline-start: 4px solid var(--selected); padding: var(--inset); }
.project-question .project-label { margin: 0 0 .65rem; font-weight: 650; font-size: .94rem; }
.project-availability { padding: var(--inset); background: var(--soft); }
.project-availability p { margin-top: 0; }
.project-section {
  grid-template-columns: minmax(0, 1fr) minmax(0, 2.7fr); border-top: 1px solid var(--line);
  padding-block: clamp(1.4rem, 3vw, 2.5rem); scroll-margin-top: 1rem;
}
.project-section > div:first-child p { max-width: 32ch; }
.project-section :is(h2,h3):first-child { margin-top: 0; }
.project-section :is(p,dl):last-child { margin-bottom: 0; }
.project-home dl { margin-top: 0; font-size: 1rem; gap: .85rem 1.35rem; grid-template-columns: minmax(6rem, 9rem) minmax(0,1fr); }
.project-home :is(dd,dt) { max-width: 66ch; }
.project-home dt { font-weight: 600; color: var(--title); }
.project-facts dt:first-child { color: var(--trace); }
.project-resources, .project-timeline { list-style: none; margin: 0; padding: 0; }
.project-resources li {
  display: grid; grid-template-columns: minmax(6rem, 9rem) minmax(0,1fr); gap: .35rem 1.35rem;
  padding-block: 1.05rem; border-bottom: 1px solid var(--line); scroll-margin: 1rem;
}
.project-resources li:first-child { padding-top: 0; }
.project-resources li:last-child { padding-bottom: 0; border: 0; }
.project-resources li:target, .project-timeline details:target { background: var(--soft); outline: .4rem solid var(--soft); }
.resource-kind { font-weight: 600; }
.project-resources a { display: inline-block; min-height: 26px; font-size: 1.05rem; }
.project-resources p { margin: .25rem 0 0; }
.project-resources .resource-terms { font-size: .94rem; color: var(--muted); }
.project-timeline details { margin: 0; border: 0; scroll-margin-top: 1rem; }
.project-review { overflow-wrap: anywhere; }
.project-timeline .review-entry { scroll-margin-top: 1.25rem; background: var(--soft); padding-inline: .75rem; }
.project-timeline .review-tag { display: inline-block; color: var(--selected); font-size: .88rem; }
.project-timeline li + li { border-top: 1px solid var(--line); }
.project-timeline :is(summary,.step-title) {
  width: 100%; font-size: 1.08rem; font-weight: 600; color: var(--title);
  padding-block: .95rem; text-wrap: pretty;
}
.project-timeline :is(summary,.step-title) :is(time,span) { font: .88rem var(--mono); color: var(--muted); padding-inline: .4rem 1.1rem; }
.project-timeline details[open] summary { color: var(--selected); }
.project-timeline dl { margin: .65rem 0 1.25rem; }
.step-sources { display: flex; flex-wrap: wrap; gap: .5rem 1.25rem; margin: .5rem 0 1rem; }
.step-sources a { min-height: 26px; }
.project-participation dl { margin-block: 1rem; }
.project-source p:first-child { margin-top: 0; }
.public-request .project-section { margin-top: var(--gap); padding-bottom: 0; }
.question-reading {
  margin-block: 1.35rem; padding: var(--inset); background: var(--sheet);
  border-block-start: 3px solid var(--trace); scroll-margin-block: 1rem;
}
.reading-heading .record-context { margin: 0 0 .4rem; }
.reading-notes {
  display: grid; grid-template-columns: minmax(0,1.3fr) minmax(0,1fr);
  gap: 1rem var(--inset); padding-block: .65rem 1.25rem;
}
.reading-notes > div + div { padding-inline-start: var(--inset); border-inline-start: 1px solid var(--line); }
.reading-notes h3:first-child { color: var(--trace); margin-top: 0; }
.reading-notes > div + div h3:first-child { color: var(--selected); }
.question-reading .note-text { margin-block: 0; }
.question-reading details { margin-block: 0 .6rem; }
.reading-links, .question-reading .step-sources {
  display: flex; align-items: baseline; flex-wrap: wrap; gap: 0 1.25rem;
  margin: 0; overflow-wrap: anywhere;
}
.question-reading a { display: inline-block; padding-block: .55rem; text-decoration: none; font-weight: 600; }
.question-reading a:is(:hover,:focus-visible) { text-decoration: underline; text-underline-offset: .2em; }
.reading-links { border-top: 1px solid var(--line); padding-top: .35rem; margin-top: .35rem; }
.reading-links > a + a { margin-inline-start: auto; }
.public-request details code { overflow-wrap: anywhere; }
@container page (width <= 52rem) {
  .project-intro, .project-section { grid-template-columns: minmax(0,1fr); gap: 1.2rem; }
  .project-section > div:first-child p { max-width: 65ch; }
  .project-path a[type] { margin-inline-start: 0; }
  .project-card .public-actions small { margin-inline-start: 0; }
}
@container page (width <= 38rem) {
  .reading-notes { grid-template-columns: minmax(0,1fr); }
  .reading-notes > div + div { padding: 1rem 0 0; border: 0; border-top: 1px solid var(--line); }
  .reading-links > a + a { margin-inline-start: 0; }
  .public-directory .search-tools { margin-block: .75rem; gap: 0; }
  .public-directory .search-tools p { margin-block: .1rem; }
  .public-directory .search-tools p a { display: inline-flex; align-items: center; min-height: 36px; }
  .public-directory .record-context { margin-block: .55rem; }
  .public-page .project-card { padding-block: 1rem; }
  .public-page .project-card > p { margin-block: .55rem; }
  .project-home dl, .project-resources li { grid-template-columns: minmax(0,1fr); gap: .2rem; }
  .project-home dd + dt { margin-top: .55rem; }
  .project-card .public-actions small { width: 100%; }
  .project-question { display: flex; flex-direction: column; align-items: start; }
  .project-question .request-reason { order: 1; margin-bottom: 0; }
  .public-page .project-intro .public-actions { gap: .25rem .85rem; margin-top: .4rem; }
  .project-intro .project-status { margin-block: .65rem; }
  .project-intro .project-status strong { font-size: .94rem; }
  .project-timeline summary time { display: inline-block; }
}
`;
