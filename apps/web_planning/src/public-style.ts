import { startStyle } from './agent-watch-start-style';
import { listStyle } from './agent-watch-list-style';
import { followStyle } from './agent-watch-follow-style';
import { highlightStyle } from './agent-watch-highlight-style';
import { sourceStyle } from './agent-watch-source-style';
import { trendStyle } from './agent-watch-trend-style';
import { comparisonStyle } from './agent-watch-compare-style';
import { introStyle } from './public-intro-style';
import { publicFoldStyle } from './fold-style';
import { projectStyle } from './public-project-style';
import { sharedStyle } from './workspace-style';

// Public pages share the workspace tokens, local fonts and native controls.
// Keep catalogue and review layouts out of the private editor stylesheet.
export const publicStyle = sharedStyle + projectStyle + `
.public-page {
  container: page / inline-size;
  --page-width: 90rem;
  --gutter: clamp(1rem, 4.5vw, 4.5rem);
  --gap: clamp(1.5rem, 4vw, 4rem);
  --inset: clamp(1rem, 2.3vw, 2rem);
  font-family: var(--body);
  font-size: 1rem;
  font-synthesis: none;
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  overflow-wrap: anywhere;
}
.public-page :is(main, .public-header, .public-footer) {
  width: min(100%, var(--page-width)); margin-inline: auto; padding-inline: var(--gutter);
}
.public-page main { flex: 1; padding-block: clamp(1.5rem, 3.2vw, 3rem) var(--gap); }
.public-page :is(h1,h2,h3,h4) { font-family: var(--heading); color: var(--title); text-wrap: balance; }
.public-page h1 { font-size: clamp(1.875rem, 3.2vw, 2.875rem); line-height: 1.15; letter-spacing: -.045em; margin: 0; }
.public-page h2 { font-size: clamp(1.25rem, 1.65vw, 1.5rem); margin: 0 0 .8rem; letter-spacing: -.032em; }
.public-page h3 { font-size: 1.05rem; margin-block: 1rem .5rem; }
.public-page p { max-width: 75ch; }
.public-page:lang(ko) { word-break: keep-all; overflow-wrap: anywhere; }
.public-page:lang(ar) :is(h1, h2, h3, h4) { line-height: 1.45; letter-spacing: normal; }
.public-page:dir(rtl) :is(code,pre,#tool-brief textarea,.research-case td,#review-draft,#review-next,#review-recheck,.record-annotation details,.record-evidence tbody,.nw-scroll > h2,.nw-scroll > p:not(.nw-note),.nw-question strong,.nw-result strong,.nw-link strong,[data-offer-question]) { direction: ltr; text-align: left; }
.public-page a { text-decoration-thickness: 1px; text-underline-offset: .18em; }
.public-page a:is(:hover,:focus-visible) { text-decoration-thickness: 2px; }
.public-page :focus-visible, #review-save:target:focus { outline: 3px solid var(--focus); outline-offset: 3px; }
/* A fragment can focus a reading position as tall as the whole study. Mark
   its title or row instead. Controls inside keep their own focus ring. */
.public-page :is(main,section,h2,h3,p,table,tbody,tr,#review-current,#review-selection,#review-file-claims)[tabindex="-1"]:focus {
  outline: none;
}
.public-page :is(
  main:is(:focus,:target) h1,
  section:is(:focus,:target) > h2:first-child,
  .feature-bench:is(:focus,:target) .feature-copy h2,
  #review-study:is(:focus,:target) #review-heading,
  #compare:is(:focus,:target) legend, #evidence:is(:focus,:target) caption,
  :is(h2,h3,p)[tabindex="-1"]:is(:focus,:target),
  table:is(:focus,:target) caption,
  #review-current:is(:focus,:target) > strong,
  #review-selection:is(:focus,:target) #review-proposals > :first-child label,
  #review-file-claims:is(:focus,:target) > :first-child
) {
  position: relative;
  &::after {
    content: ''; position: absolute; inset-block-start: .15em; inset-inline-start: var(--arrival-offset, -.6rem);
    height: 1.1em; border-inline-start: 3px solid var(--focus); pointer-events: none;
  }
}
.public-page :is(tr,tbody):is(:target,:focus) th[scope=row] {
  text-decoration: underline var(--focus) 2px; text-underline-offset: .2em;
}
.public-page a:target:not(:focus-visible) { text-decoration: underline 2px; }
.public-page :is(button,input,textarea,select,[data-model-connections]), .action-link { border-radius: 0; }
.public-page :is(button, .action-link) {
  font-size: .95rem; font-weight: 500; padding: .68rem 1rem; line-height: 1.35;
}
.public-page :is(.primary,.action-link) { font-weight: 600; }
.public-page main.aw-reading { max-width: 66rem; line-height: 1.55; padding-top: clamp(.4rem,1.25vw,1.1rem); }
.aw-reading > nav:first-child { margin: 0 0 1.25rem; border-bottom: 1px solid var(--line); font-size: .93rem; }
.aw-reading > nav:first-child strong { margin-inline-end: auto; }
.public-page .aw-reading h1 { font-size: clamp(1.6rem,3vw,2.4rem); line-height: 1.25; }
.aw-reading .aw-intro { color: var(--muted); margin: .35rem 0 1rem; }
.aw-reading > section { margin-block-start: 1.7rem; padding-block-start: 1.4rem; border-top: 1px solid var(--line); }
.aw-toolbar, .aw-steps nav, .aw-legend { display: flex; align-items: center; justify-content: space-between; gap: .5rem; }
.aw-toolbar > a { padding-block: .65rem; font-size: .94rem; }
.aw-toolbar .public-actions { margin: 0; gap: 0; }
.aw-toolbar .public-actions .action-link { padding-inline: .95rem; box-shadow: none; border: 1px solid var(--control-line); }
.aw-toolbar .public-actions .action-link:not([aria-current]) { background: var(--sheet); color: var(--title); }
.aw-toolbar .action-link + .action-link { margin-left: -1px; }
.aw-toolbar .public-actions .action-link[aria-current], .aw-reading tr[aria-current] {
  background: var(--chosen); color: var(--selected); box-shadow: inset 3px 0 var(--selected);
}
.aw-toolbar .public-actions .action-link[aria-current] { position: relative; border-color: var(--selected); }
.aw-toolbar .action-link:hover { text-decoration: underline; }
.aw-card { --edge: clamp(.9rem,2vw,1.6rem); background: var(--sheet); border: 1px solid var(--line);
  margin-top: .8rem; padding: 0 var(--edge); font-variant-numeric: tabular-nums; }
.aw-figures { display: grid; grid-template-columns: 1fr 1fr 1.15fr; text-align: center;
  color: var(--muted); padding: 1.05rem 0; font-size: .94rem; }
.aw-figures div + div { border-inline-start: 1px solid var(--line); }
.aw-figures strong { display: block; color: var(--title); font: 600 clamp(1.35rem,3vw,2rem)/1.35 var(--heading); letter-spacing: -.04em; }
.aw-figures div:last-child strong { color: var(--selected); }
.aw-history { border-top: 1px solid var(--line); }
.aw-legend { margin-top: .75rem; font-size: .9rem; color: var(--muted); flex-wrap: wrap; }
.aw-legend b { font-weight: 600; color: var(--title); }
.aw-chart { --axis: 2.8rem; --depth: clamp(10rem,16vw,13.5rem); position: relative; padding-left: var(--axis); padding-bottom: 44px; }
.aw-chart svg { display: block; }
.aw-plot, .aw-axis { height: var(--depth); width: 100%; color: var(--link); }
.aw-axis { position: absolute; top: 0; left: 0; width: calc(var(--axis) - .3rem); }
.aw-axis text { fill: var(--muted); text-anchor: end; font-size: .8rem; }
.aw-grid line { stroke: var(--line); stroke-dasharray: 3 4; }
.aw-band { fill: var(--chosen); opacity: .54; }
.aw-edge line, .aw-active line { stroke: currentColor; stroke-width: 2.4; stroke-linecap: round; }
.aw-edge line { opacity: .83; }
.aw-plot circle { fill: var(--surface); stroke: currentColor; stroke-width: 2.25; }
.aw-plot text { fill: currentColor; text-anchor: middle; font-size: .86rem; font-weight: 600; }
.aw-active { color: var(--selected); }
.aw-active line { stroke-width: 4; }
.aw-active circle { fill: currentColor; stroke: var(--surface); stroke-width: 2; }
.aw-months { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0,1fr);
  position: absolute; inset: 0 0 0 var(--axis); text-align: center; font-size: .95rem; }
.aw-months > * { display: flex; flex-direction: column; justify-content: flex-end; }
.aw-months > span, .aw-months a span { line-height: 44px; }
.aw-months > span { color: var(--muted); }
.aw-months a { text-decoration: none; font-weight: 600; }
.aw-months a[aria-current] span { color: var(--selected); background: var(--chosen); box-shadow: inset 0 -3px var(--selected); }
.aw-months a:is(:hover,:focus-visible) { background: color-mix(in srgb, var(--link) 8%, transparent); text-decoration: underline; }
.aw-steps { border-top: 1px solid var(--line); position: relative; font-size: .94rem; padding-block: .25rem; }
.aw-steps nav { position: absolute; inset: .25rem 0 auto; pointer-events: none; }
.aw-steps nav > * { min-height: 44px; display: inline-flex; align-items: center; pointer-events: auto; font-weight: 600; }
.aw-steps nav span { color: var(--muted); opacity: .68; }
.aw-steps details { margin: 0; border: 0; }
.aw-steps summary { width: fit-content; text-align: center; margin: auto; font-weight: 500; color: var(--link); cursor: pointer; }
.aw-steps ol { list-style: none; padding: 0; margin: 0; }
.aw-steps li { display: flex; align-items: center; min-height: 44px; border-top: 1px solid var(--line); gap: .85rem; }
.aw-steps li > :first-child { margin-inline-end: auto; }
.aw-steps li > :last-child { text-align: right; min-width: 6rem; }
.aw-steps a { padding-block: .65rem; min-height: 44px; }
.aw-steps [aria-current] { font-weight: 700; color: var(--selected); }
.aw-hold { background: var(--warning); color: var(--warning-line); padding: .6rem; font-size: .9rem; }
.aw-split { margin-top: 1.1rem; color: var(--title); font-weight: 600; border-inline-start: 3px solid var(--selected); padding-inline-start: .8rem; }
.aw-table { overflow-x: auto; font-variant-numeric: tabular-nums; }
.aw-table table { width: 100%; border-collapse: collapse; }
.aw-table :is(th, td) { text-align: end; padding: .65rem; border-bottom: 1px solid var(--line); white-space: nowrap; }
.public-page .aw-reading .aw-table th:first-child { padding-inline-start: .55rem; text-align: start; white-space: normal; }
.aw-reading #copy-status:empty { display: none; }
.aw-reading textarea { display: block; margin: 1rem 0 .6rem; width: 100%; padding: .65rem; overflow-wrap: anywhere;
  field-sizing: content; min-height: 6rem; }
@media (min-width: 42.01rem) and (max-height: 810px) {
  .aw-chart { --depth: 10rem; }
  .aw-reading > nav:first-child { margin-bottom: .75rem; }
  .aw-figures { padding-block: .8rem; }
}
@media (max-width: 42rem) {
  .aw-reading > nav:first-child { margin-bottom: .85rem; gap: .65rem; }
  .aw-plot text { display: none; }
  .aw-card { --edge: .65rem; }
  .aw-legend, .aw-months, .aw-steps { font-size: .84rem; }
  .aw-chart { --axis: 2rem; --depth: 9rem; }
  .aw-axis text { font-size: .74rem; }
  .aw-figures { font-size: .84rem; padding-block: .9rem; }
  .aw-figures strong { font-size: clamp(.94rem,4.8vw,1.4rem); }
  .aw-steps li { gap: .35rem; }
  .aw-steps li > :last-child { min-width: 4.7rem; }
  .aw-reading .aw-table :is(th, td) { padding: .55rem .3rem; font-size: .88rem; }
  .aw-toolbar .public-actions .action-link { padding: .5rem .63rem; font-size: .89rem; }
  .aw-reading .aw-intro { font-size: .9rem; }
}
@media (max-width: 30rem) {
  .aw-table thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .aw-table :is(table,tbody) { display: block; }
  .aw-table tr { display: grid; grid-template-columns: 1fr 1fr 1.15fr; }
  .aw-reading .aw-table tr th { grid-column: 1 / -1; border: 0; padding-bottom: .18rem; }
  .aw-reading .aw-table tr td { text-align: center; padding: .2rem 0 .7rem; font-weight: 600; }
  .aw-table td::before { content: attr(data-label); display: block; font-size: .8rem; font-weight: 400; }
}
@media (max-width: 23rem) {
  .aw-reading > nav:first-child { font-size: .83rem; gap: .5rem; }
  .aw-toolbar .public-actions .action-link { font-size: .82rem; padding-inline: .45rem; }
  .aw-toolbar > a, .aw-figures, .aw-legend, .aw-steps { font-size: .77rem; }
  .aw-card { --edge: .48rem; }
  .aw-chart { --depth: 8.25rem; }
}
${comparisonStyle}
${trendStyle}
${sourceStyle}
${highlightStyle}
${followStyle}
${listStyle}
${startStyle}
.public-page .hint, .public-page .record-context { font-size: .9rem; }
.public-page :is(input,textarea,select) { min-width: 0; }
.public-page input[type=checkbox] { flex-shrink: 0; width: 1.1rem; height: 1.1rem; margin: 0 .6rem 0 0; accent-color: var(--selected); }
.public-page :is(input,textarea):user-invalid { outline: 2px solid var(--warning-line); }
.public-page summary { min-height: 44px; padding: .6rem .25rem; }
.public-page details { padding: 0; }
.public-page details[open] > summary { color: var(--title); }
.public-actions, .public-title, .public-footer nav { display: flex; align-items: center; flex-wrap: wrap; }
.public-actions { gap: .5rem 1rem; margin-top: 1rem; }
.public-actions a, .action-link, .public-header a, .public-footer a, .public-title > a {
  display: inline-flex; align-items: center; min-height: 44px;
}
.public-title { gap: .5rem 1.5rem; justify-content: space-between; }
.public-title > a:not(.action-link) { font-size: .9rem; }
.public-page .public-lead { font-size: 1.0625rem; margin: .7rem 0 1.5rem; }
.study-source { margin: -.85rem 0 1.5rem; font-size: .94rem; }
.public-page .public-message, .public-page .model-settings-page { max-width: 52rem; margin-block: clamp(1rem, 7vh, 5rem); }
.public-message h1 { margin-bottom: 1rem; }
.public-message form, .public-entry form[method=post] { margin: 1.2rem 0; }
.application-context { padding: var(--inset); background: var(--soft); border-inline-start: 3px solid var(--selected); }
.application-context p { margin: .4rem 0; }
.application-context a, #resume-web a { display: inline-flex; min-height: 44px; align-items: center; }

.public-page .public-footer { font-size: .9rem; padding-block: 1.2rem; }
.public-footer nav { gap: .25rem 1.75rem; }
.public-footer a { color: var(--muted); text-decoration: none; font-weight: 500; }
.public-footer a:hover { color: var(--link); background: var(--soft); }
.public-footer a:last-child { margin-inline-start: auto; }

/* Entry and discovery */
.public-entry { container: entry / inline-size; }
.public-split, .explore-catalog, .edition-layout, .review-intro, #review-results, .review-scope {
  display: grid; grid-template-columns: minmax(0, 1.18fr) minmax(0, 1fr); gap: 1.5rem var(--gap);
}
.tool-links { display: flex; flex-wrap: wrap; gap: .5rem; margin-block: .45rem .75rem; }
.tool-links a {
  display: inline-flex; gap: .45rem; align-items: center; padding: .5rem .8rem; min-height: 44px;
  text-decoration: none; font-size: .94rem; font-weight: 600; border: 1px solid var(--line); background: var(--sheet);
}
.tool-links svg { width: 1.15rem; height: 1.15rem; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linejoin: round; stroke-linecap: round; }
.tool-links a:is(:hover,:focus-visible) { background: var(--chosen); border-color: currentColor; color: var(--selected); }
.entry-choice { padding-top: var(--inset); border-top: 1px solid var(--line); }
.study-list li > a, .feature-action a {
  display: inline-block; max-width: 100%; min-height: 44px; text-decoration: none;
}
/* Keep the arrow on the last line with the words that name its action. */
.study-list li > a::after, .feature-action a::after { content: ' →' / ''; }
.entry-lounge {
  display: flex; flex-wrap: wrap; gap: .25rem 1.1rem; margin-top: .65rem; padding: .65rem 1rem;
  background: var(--soft); align-items: center; text-decoration: none; min-height: 44px;
}
.entry-lounge:hover strong { text-decoration: underline; }
.entry-lounge > span { color: var(--muted); font-size: .93rem; }
.study-list li > a:hover { color: var(--selected); background: var(--soft); }
.feature-action a:hover { color: var(--observation); }
.public-split { padding-block: var(--gap); }
.public-split + .public-split, .study-method { border-top: 1px solid var(--line); }
.study-list { list-style: none; padding: 0; margin: .4rem 0; }
.study-list li { padding-block: .9rem 1.35rem; }
.study-list li + li { border-top: 1px solid var(--line); padding-top: 1.45rem; }
.study-list .record-context { display: block; margin: 0; font-size: .9rem; letter-spacing: .015em; }
.study-list li > a { padding-block: .55rem; font: 600 1.125rem/1.4 var(--heading); letter-spacing: -.02em; }
.study-list p { margin-block: .1rem; max-width: 58ch; }
.study-options { display: flex; flex-wrap: wrap; gap: 0 1.3rem; font-size: .95rem; }
.study-options a { padding-block: .65rem; }
/* Slow stylesheet delivery can start the shared color transition from
   browser defaults at first paint. Keep hover and focus instant on Explore. */
.explore-page :is(header nav a, button:enabled, .action-link) { transition: none; }
.search-pending:empty { margin: 0; }
.search-tools { display: flex; align-items: baseline; flex-wrap: wrap; gap: .5rem 1.4rem; margin: 1.5rem 0; }
.search-tools .explore-search { flex: 1 1 32rem; max-width: 50rem; }
.search-tools:has(+ .explore-jumps) { margin-block: .85rem .5rem; }
.explore-jumps { display: flex; flex-wrap: wrap; column-gap: clamp(1rem, 5vw, 2rem); border-block: 1px solid var(--line); }
.explore-jumps a, #review-current strong a { display: inline-flex; align-items: center; min-height: 44px; text-decoration: none; }
.explore-jumps a { font-size: .94rem; font-weight: 600; }
.explore-jumps a::after, #review-current strong a::after { content: '↓' / ''; margin-inline-start: .35em; color: var(--selected); }
.explore-jumps a:hover, #review-current strong a:hover { text-decoration: underline; }
.explore-jumps .explore-beat { display: none; }
.explore-catalog h2[tabindex] { scroll-margin-top: 1rem; }
@container entry (min-width: 55rem) {
  .explore-browse:has(.explore-jumps + .public-actions) {
    display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr); column-gap: var(--gap);
  }
  .explore-browse:has(.explore-jumps) .public-actions { grid-area: 1 / 2 / 3 / 3; align-self: start; }
  .explore-browse:has(.explore-jumps) .search-tools { margin-top: 0; }
}
.explore-search { min-width: 0; }
.explore-search label { margin: .3rem 0; }
.search-line { display: flex; gap: .55rem; align-items: stretch; }
.search-line input { flex: 1; min-height: 44px; }
.search-line .primary { flex-shrink: 0; max-width: 45%; }
.search-filter, #review-proposals label { display: flex; align-items: center; padding-block: .45rem; min-height: 44px; cursor: pointer; }
.explore-search .search-filter { font-weight: 400; font-size: .94rem; }
.explore-catalog { align-items: start; }
@container page (width > 50rem) {
  .explore-catalog { grid-template-rows: auto 1fr; }
  .explore-catalog > section[aria-labelledby="study-results"] { grid-row: span 2; }
}
.explore-catalog:not(:has(#study-results)) { display: block; max-width: 55rem; }
.result-count { font: 400 .95rem var(--mono); color: var(--muted); margin-inline-start: .4rem; }
.public-page .context-note { padding-block: 1.2rem; }
.public-page .context-note > :first-child { margin: 0; }
.public-page .context-note > p:last-child { margin-bottom: 0; }
.notice, .request-state { margin: 1rem 0; border-inline-start: 3px solid var(--selected); padding: .8rem 1.1rem; background: var(--soft); }
.notice strong, .notice a { display: block; }
.notice.warning { background: var(--warning); border-color: var(--warning-line); }
.public-directory > section, .public-directory .search-tools { max-width: 56rem; }
.explore-views { display: flex; flex-wrap: wrap; gap: .25rem 1.4rem; margin-block: 1rem; border-bottom: 1px solid var(--line); }
.explore-views a { display: inline-flex; align-items: center; min-height: 44px; font-weight: 500; text-decoration: none; }
.explore-page .explore-history {
  display: inline-flex; align-items: center; gap: .85rem; padding: .55rem .9rem;
  border: 1px solid var(--line); border-radius: .65rem; background: var(--surface); text-decoration: none;
}
:dir(rtl) .explore-history span[aria-hidden] { transform: scaleX(-1); }
.explore-history:hover { border-color: currentColor; }
.explore-history svg { flex: none; color: var(--selected); }
.explore-history strong { font: 600 1rem var(--heading); }
.explore-history small { display: block; font-size: .86rem; color: var(--muted); }
.explore-history span[aria-hidden] { margin-inline-start: auto; font-size: 1.25rem; }
@container entry (width < 34rem) {
  .explore-page .explore-history { width: 100%; padding-inline: .6rem; gap: .55rem; }
  .explore-jumps .explore-beat {
    display: grid; flex-basis: 100%; grid-template-columns: minmax(0,1fr) clamp(5.125rem,25vw,6.5625rem) auto;
    gap: .7rem; min-height: 4.25rem; padding-block: .6rem; border-top: 1px solid var(--line);
    font-size: 1.025rem; line-height: 1.35; letter-spacing: -.01em;
  }
  .explore-beat small {
    display: block; margin-top: .125rem; font-size: .875rem; font-weight: 400; letter-spacing: normal; color: var(--muted);
  }
  .explore-beat .fold-plate { padding-block: .125rem; }
  .explore-jumps .explore-beat::after { margin-inline-start: 0; font-size: 1.25rem; }
  .explore-views { gap: .1rem .85rem; font-size: .9rem; }
  .questions-view .explore-views { margin-block: .5rem; }
  .questions-view .search-tools {
    display: grid; grid-template-columns: minmax(0,1fr); gap: .55rem; align-items: end; margin-block: .85rem 1rem;
  }
  .questions-view .search-tools:has(> a) { grid-template-columns: minmax(0,1fr) fit-content(32%); }
  .questions-view .search-tools > a { display: inline-flex; align-items: center; min-height: 44px; font-size: .9rem; }
  .questions-view .search-line button { padding-inline: .5rem; }
  .questions-view .explore-views + p { margin-block: .5rem; }
}
.open-question { color: var(--title); font-size: 1.05rem; }

/* The Lounge shares Explore. Only the requested exercise opens. */
#lounge {
  position: relative; margin-block: 1.8rem var(--gap);
  --lounge-sky-width: clamp(10.5rem, 23cqi, 15.5rem);
}
#lounge h2 { margin-bottom: .35rem; }
@media screen and (forced-colors: none) {
  @container entry (width >= 17rem) {
    #lounge h2 { margin-inline-end: calc(var(--lounge-sky-width) + .5rem); }
  }
}
#lounge > p { margin-block: 0 1rem; color: var(--muted); }
.lounge-sky {
  position: absolute; inset-inline-end: 0; top: 0;
  width: var(--lounge-sky-width); height: auto; pointer-events: none; user-select: none;
  color: var(--link); --lounge-gold: #ad670e; opacity: .68;
}
:root:is([data-skin=ink], [data-skin=blue]) .lounge-sky {
  color: color-mix(in srgb, var(--link), white 38%); --lounge-gold: #ffdfa1; opacity: .83;
}
/* Only the full-size sky reaches the introduction when readers widen text spacing. */
@media screen and (forced-colors: none) {
  @container entry (width >= 37rem) {
    #lounge > .lounge-sky + p { margin-inline-end: calc(var(--lounge-sky-width) + .5rem); }
  }
}
@container entry (width < 37rem) {
  #lounge { --lounge-sky-width: min(29cqi, 6.75rem); }
  .lounge-sky polyline { stroke-width: 1.6; }
  .lounge-stars circle { r: 2.15px; }
  .lounge-sky path { stroke: currentColor; stroke-width: .22; stroke-linejoin: round; }
}
@container entry (width < 17rem) {
  .lounge-sky { display: none; }
}
@media (forced-colors: active), print {
  .lounge-sky { display: none; }
}
.lounge-cards { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 1rem; }
.lounge-cards article { display: flex; flex-direction: column; min-width: 0; padding: 0 1.35rem 1.28rem; background: var(--sheet); }
.lounge-kind { display: flex; align-items: center; gap: .6rem; font-size: .9rem; color: var(--muted); }
.lounge-kind svg { width: 1.2rem; height: 1.2rem; flex-shrink: 0; fill: none; stroke: var(--selected); stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
#lounge h3 { margin: .65rem 0 .35rem; font-size: 1.15rem; }
.lounge-cards p { margin: 0 0 .85rem; }
.lounge-cards .public-actions { margin-top: auto; }
.lounge-task:not(:target) { display: none; }
.lounge-task {
  display: grid; grid-template-columns: minmax(0,1.5fr) minmax(0,1fr); gap: 1.25rem var(--gap);
  padding: var(--inset); border: 1px solid var(--line); border-top: 3px solid var(--selected);
  margin-top: 1rem; background: var(--sheet);
}
.lounge-task .action-link { margin-top: .5rem; }
.lounge-task .clip-pick { margin-block: .5rem; }
.result-copy { margin-top: .75rem; }
.result-header {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
  gap: .4rem .75rem; margin-bottom: .5rem;
}
#lounge .result-header h3 { margin: 0; }
.result-copy label { display: flex; align-items: center; min-height: 44px; cursor: pointer; }
.result-copy pre {
  margin: .5rem 0 .8rem; padding: .85rem; white-space: pre-wrap; overflow-wrap: anywhere;
  max-height: min(50vh, 26rem); overflow-y: auto;
  background: var(--soft); color: var(--ink); font: inherit; font-size: .93rem; user-select: all;
}
.result-copy [role=status]:empty { margin: 0; }
.result-copy [role=status]:not(:empty) { margin: .5rem 0; color: var(--selected); }
.clip-pick label { display: inline-flex; align-items: center; min-width: 44px; min-height: 44px; padding-inline-end: clamp(.35rem, 2cqi, 1.2rem); margin: 0; cursor: pointer; }
.clip-pick output { margin-inline-start: .55rem; }
.beat-signal {
  max-width: 33rem; padding: .45rem .65rem; margin-top: .45rem;
}
.beat-signal svg { height: clamp(3.5rem, 12cqi, 5rem); }
.beat-signal g { color: var(--trace); }
.beat-signal g[data-digit="0"] { color: var(--link); }
.beat-signal use { transform-origin: center; transform-box: fill-box; }
.beat-signal [data-digit="0"] use { transform: scaleY(.295); }
.beat-signal g.changed { color: var(--selected); stroke-width: 1.5; }
.beat-signal .changed circle { r: 4px; }
@media (prefers-reduced-motion: no-preference) {
  .beat-signal .changed use { transition: transform 150ms; }
}
.beat-signal output { display: flex; align-items: center; flex-wrap: wrap; justify-content: space-between; gap: .25rem; font-size: .9rem; }
.beat-signal code { color: inherit; background: none; padding: 0; letter-spacing: .08em; }
.beat-pick + button { margin-top: .5rem; }
/* Keep beat positions aligned with the original code and SVG in RTL. */
.beat-pick { direction: ltr; display: grid; grid-template-columns: repeat(8,minmax(44px,1fr)); gap: .4rem; max-width: 33rem; margin-top: .6rem; }
.beat-pick label {
  display: grid; place-items: center; min-height: 48px; position: relative; margin: 0; cursor: pointer;
  font: 1.2rem var(--mono); border: 1px solid var(--control-line);
}
.public-page .beat-pick input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; margin: 0; cursor: pointer; }
.beat-pick label:has(:focus-visible) { outline: 3px solid var(--focus); outline-offset: 2px; }
.beat-pick label:has(:checked) { color: var(--selected); background: var(--chosen); border: 2px solid; }
.beat-pick :checked + span, .beat-pick input:not(:checked) ~ strong { display: none; }
@container entry (width < 53rem) {
  .lounge-cards, .lounge-task { grid-template-columns: minmax(0,1fr); }
  .lounge-cards article { padding: 0 1rem 1rem; }
}
@container entry (width < 28rem) {
  .beat-pick { grid-template-columns: repeat(4,minmax(0,1fr)); }
}

/* The guide is independent of search results. Native radios work without scripts. */
.collaboration-guide { margin-block: var(--gap); }
.collaboration-guide > summary { font: 600 1.125rem/1.4 var(--heading); }
#collaboration { scroll-margin-top: 4rem; }
.guide-intro { display: flex; align-items: center; flex-wrap: wrap; justify-content: space-between; gap: .8rem; margin: .35rem 0 1.2rem; }
.guide-intro p { margin: 0; color: var(--muted); }
.guide-mode { display: none; grid-template-columns: 1fr 1fr; border: 1px solid var(--line); }
.guide-mode label {
  cursor: pointer; margin: 0; position: relative; display: flex; justify-content: center; align-items: center;
  min-height: 44px; padding-inline: 1rem; font: 550 .94rem var(--body); color: var(--muted);
}
.guide-mode input { position: absolute; opacity: 0; }
.guide-mode label:hover { background: var(--soft); }
.guide-mode label:has(:checked) { color: var(--trace); background: var(--sheet); box-shadow: inset 0 -3px; }
.guide-mode label:has(:focus-visible) { outline: 2px solid var(--focus); outline-offset: -2px; }
.collaboration-options { display: grid; gap: 0 var(--inset); }
.collaboration-options label {
  display: flex; gap: .8rem; align-items: center; min-height: 44px; cursor: pointer;
  margin: 0; padding: .7rem 1rem; border-top: 1px solid var(--line);
  font: 400 .94rem/1.4 var(--body); color: var(--muted);
}
.collaboration-options label:hover { background: var(--soft); }
.collaboration-options label:has(:checked) { background: var(--sheet); box-shadow: inset 3px 0 var(--trace); }
.collaboration-options label:has(:focus-visible) { outline: 2px solid var(--focus); outline-offset: -2px; }
.collaboration-options label strong {
  display: block; font: 600 1rem/1.5 var(--heading); letter-spacing: -.02em; color: var(--title);
}
.public-page .collaboration-options input { margin: 0; accent-color: var(--trace); }
.collaboration-flow {
  --a: var(--observation); --b: var(--confirmed);
  margin: 0; padding: 1.35rem var(--inset); min-width: 0; color: var(--desk-ink); background: var(--well);
  display: grid; grid-template-columns: minmax(0,1fr); align-content: space-between; box-shadow: var(--rise);
}
.collaboration-options label:has(input:not(:checked)) + figure { display: none; }
.collaboration-flow figcaption {
  margin-bottom: 1.25rem; display: flex; align-items: center; flex-wrap: wrap; gap: .25rem .85rem;
  font: 550 1.06rem/1.4 var(--heading); letter-spacing: -.02em;
}
.collaboration-flow small, .shared-result strong {
  color: var(--desk-muted); font: .78rem/1.45 var(--mono); text-transform: uppercase; letter-spacing: .075em;
}
.collaboration-flow small { padding-right: .85rem; border-right: 1px solid var(--desk-line); }
.collaboration-flow figcaption span { display: none; }
.project-pair, .linked-pairs { display: grid; grid-template-columns: repeat(2, minmax(0,1fr)); }
.project-pair { text-align: center; line-height: 1.4; text-wrap: balance; }
.project-pair > div { padding-inline: .6rem; }
.project-pair strong { display: block; color: var(--a); font: 600 .95rem/1.4 var(--heading); margin-bottom: .25rem; }
.project-pair strong::before {
  content: ''; display: inline-block; border: .26em solid; margin-right: .55em;
  vertical-align: .12em; border-radius: 50%;
}
.project-pair > div + div strong { color: var(--b); }
.project-pair > div + div strong::before { border-radius: 0; transform: rotate(45deg); }
.shared-result {
  margin-inline: 8%; padding: .85rem 1rem; background: var(--inspected); text-align: center;
  border: 1px solid var(--desk-line); text-wrap: balance; font: 550 1.14rem/1.4 var(--heading);
}
.shared-result strong { display: block; margin-bottom: .32rem; }
/* Only the paths stretch. The arrowheads stay the same size at every width. */
.project-branches { --end: 44%; position: relative; margin-block: .5rem .25rem; }
.project-branches svg { display: block; width: 100%; height: 2.2rem; fill: none; stroke: var(--a); stroke-width: 1.7; }
.project-branches path { vector-effect: non-scaling-stroke; stroke-linecap: round; }
.project-branches path + path { stroke: var(--b); }
.project-branches::before, .project-branches::after {
  content: ''; position: absolute; bottom: 0; width: .44rem; height: .44rem;
  border: solid var(--a); border-width: 0 2px 2px 0; left: var(--end); transform: translateX(-50%) rotate(45deg);
}
.project-branches::after { left: calc(100% - var(--end)); border-color: var(--b); }
:is(.shared-result + .project-branches, .decisions .project-branches) { --end: 25%; margin-block: .25rem .55rem; }
:is(.shared-result + .project-branches, .decisions .project-branches) svg { transform: scaleY(-1); }
.collaboration-flow p {
  display: flex; align-items: center; gap: .7rem; max-width: none; margin: 1.35rem 0 0; padding-top: 1rem;
  border-top: 1px solid var(--desk-line); color: var(--desk-muted); line-height: 1.4;
}
.collaboration-flow p span { flex: none; width: 1.3rem; border: 1px solid; border-radius: 50%; text-align: center; font: .85rem/1.2rem var(--mono); }
.linked-pairs > div { display: grid; grid-template-rows: subgrid; grid-row: span 3; }
.linked-pairs > div:first-child { --b: var(--a); }
.linked-pairs > div + div { --a: var(--b); }
.linked-pairs .shared-result { font: 500 1rem/1.4 var(--body); margin-inline: 3%; background: transparent; }
.linked-pairs .shared-result strong { color: var(--a); }
.linked-flow > .shared-result { margin-inline: 16%; }
.decisions > div { grid-row: span 2; }
@supports selector(label:has(:checked)) {
  .guide-mode { display: grid; }
  .guide-intro:has([value="pair"]:checked) ~ .linked-flow,
  .guide-intro:has([value="network"]:checked) + .collaboration-options { display: none; }
  @container entry (width < 55rem) {
    .collaboration-options { grid-template-columns: repeat(auto-fit, minmax(min(100%, 8.5rem), 1fr)); column-gap: .5rem; }
    .collaboration-options label { padding: .6rem .4rem; gap: .45rem; }
    .collaboration-options label strong { font-size: .91rem; line-height: 1.35; }
    .collaboration-options label strong + span { display: none; }
    .collaboration-flow { order: 1; grid-column: 1 / -1; }
    .collaboration-flow figcaption span { display: block; width: 100%; font: 400 .94rem/1.4 var(--body); letter-spacing: 0; color: var(--desk-muted); }
  }
  @container entry (min-width: 55rem) {
    .collaboration-options { grid-template-columns: minmax(19rem, 2fr) minmax(0, 3fr); }
    .collaboration-options label { grid-column: 1; }
    .collaboration-flow { grid-column: 2; grid-row: 1 / 8; }
  }
}
@container entry (width < 40rem) {
  .linked-flow small { width: 100%; border: 0; }
  .linked-pairs > div { grid-row: span 4; }
  .decisions > div { grid-row: span 3; }
  .linked-pairs .project-pair { grid-row: span 2; grid-template-columns: 1fr; grid-template-rows: subgrid; }
  .linked-pairs .project-pair > div + div { padding-top: .85rem; }
  .linked-pairs .project-branches { width: 2px; justify-self: center; height: 1.4rem; background: var(--a); --end: 50%; }
  .linked-pairs .project-branches svg, .linked-pairs .project-branches::after { display: none; }
  .linked-pairs .shared-result { padding: .65rem .4rem; font-size: .93rem; }
  .linked-flow > .shared-result { margin-inline: 0; }
}
@container entry (max-width: 29rem) {
  .guide-mode { width: 100%; }
  .guide-mode label { padding-inline: .4rem; }
  .collaboration-flow { padding: .95rem; font-size: .94rem; }
  .collaboration-flow figcaption { font-size: .96rem; margin-bottom: 1rem; }
  .collaboration-flow small { font-size: .72rem; }
  .project-pair > div { padding-inline: .3rem; }
  .project-pair strong { font-size: .88rem; }
  .shared-result { font-size: 1rem; padding-inline: .5rem; margin-inline: 0; }
}
@container entry (width < 21rem) {
  .collaboration-flow small { width: 100%; border: 0; }
  .project-pair strong { font-size: .85rem; letter-spacing: -.02em; }
}

/* The guide keeps one public route and its setup in the same reading order. */
.connection-guide { container: guide / inline-size; }
.connection-mode { display: flex; flex-wrap: wrap; gap: 0 clamp(.7rem, 3vw, 1.5rem); border-bottom: 1px solid var(--line); }
.connection-mode a { display: inline-flex; align-items: center; min-height: 44px; padding-block: .6rem; text-decoration: none; font-weight: 500; }
.connection-mode a:not([aria-current]):hover, .explore-views a:not([aria-current]):hover { color: var(--title); }
#guide-lead { color: var(--muted); margin-block: 1rem 1.5rem; }
.connection-guide [hidden] { display: none; }
#tool-guide .public-split { padding: 0; row-gap: 1rem; }
#tool-choice h2 { margin-bottom: 0; }
#tool-private .public-actions { margin: 0; }
#tool-choice > p:last-child { margin-bottom: 0; }
@container guide (width >= 47rem) {
  #tool-guide .public-split:has(#tool-brief:not([hidden])) {
    grid-template-columns: minmax(0,.85fr) minmax(0,1.15fr); grid-template-rows: auto 1fr;
  }
  #tool-brief { grid-column: 2; grid-row: 1 / 3; }
}
#tool-brief, #tool-routes { padding: var(--inset); background: var(--soft); }
#tool-choice label { display: block; font-weight: 600; margin-bottom: .35rem; }
#brief-activity { width: 100%; max-width: 25rem; min-height: 44px; }
#tool-brief textarea { width: 100%; min-height: 16rem; field-sizing: content; max-height: 28rem; resize: vertical; font: 1rem/1.5 var(--body); }
#brief-scope { margin: .6rem 0 .85rem; color: var(--title); font-weight: 500; }
#tool-brief [role=status] { margin-block: .65rem; color: var(--selected); }
#tool-brief .public-actions, #tool-routes .public-actions { margin-top: .3rem; }
#tool-routes p { margin-block: .5rem; }
@container guide (width < 47rem) {
  #tool-guide .public-split { grid-template-columns: minmax(0,1fr); }
  .connection-mode { font-size: .9rem; }
  #tool-guide .public-actions { gap: .25rem .85rem; }
  #tool-guide h2 { font-size: 1.15rem; }
  #tool-brief h2 { margin-bottom: .4rem; }
}
.connection-layout { display: grid; grid-template-columns: minmax(15rem, 1fr) minmax(0, 2fr); gap: var(--gap); align-items: start; }
.connection-paths { display: grid; border-top: 1px solid var(--line); }
.connection-paths a {
  display: block; padding: 1rem; text-decoration: none; color: var(--title); font-weight: 600;
  border-bottom: 1px solid var(--line);
}
.connection-paths span, .connection-questions span { display: block; color: var(--muted); font-size: .9rem; font-weight: 400; }
.connection-paths a:hover { color: var(--link); background: var(--soft); }
.connection-layout > div { min-width: 0; max-width: 48rem; }
#resume-choices .public-actions { margin-top: .5rem; }
#resume-web { margin-block: .5rem; }
#resume-choices h3:last-child { margin-top: 1.5rem; padding-top: 1rem; border-top: 1px solid var(--line); }
.connection-layout :is(#connection-status,#copy-status,#return-status):empty { margin: 0; }
.connection-questions { padding: 0; list-style: none; }
.connection-questions li { padding: 1rem 0; border-top: 1px solid var(--line); }
.connection-questions a { display: inline-block; padding: .55rem 0; font: 600 1.05rem/1.5 var(--heading); }
.connection-question { padding: var(--inset); background: var(--sheet); border-top: 2px solid var(--selected); }
.connection-question h3 { margin-top: .3rem; }
#connection-options > button { margin: .65rem 1rem .65rem 0; }
#connection-options details { margin: .25rem 0; }
.connection-reference, #host-setup { margin-top: 1.5rem; border-top: 1px solid var(--line); }
#host-setup { padding-top: 1.25rem; }
#host, #return-task { width: 100%; max-width: 24rem; min-height: 44px; }
#return-guide .setup-step pre { font: inherit; }
#return-guide li { margin-bottom: .55rem; }
#return-guide details { margin: .25rem 0; }
.setup-step {
  display: grid; grid-template-columns: minmax(0,1fr) auto; gap: .75rem; align-items: center;
  margin-block: 1rem; padding: 1rem; border: 1px solid var(--line); background: var(--sheet);
}
.setup-step h3 { margin: 0; font-size: 1rem; }
.setup-step pre { grid-row: 2; grid-column: 1/-1; margin: 0; white-space: pre-wrap; word-break: break-word; user-select: all; }
.setup-step button { grid-row: 1; grid-column: 2; }
@container guide (width < 47rem) {
  .connection-layout { grid-template-columns: minmax(0,1fr); gap: 1.5rem; }
  .connection-paths { grid-template-columns: repeat(2, minmax(0,1fr)); }
  .connection-paths a { padding: .6rem .5rem .6rem 1rem; font-size: .93rem; }
  .connection-paths span { font-size: .82rem; }
  .connection-layout dl { grid-template-columns: minmax(0,1fr); gap: 0; }
  .connection-layout dd { margin: 0 0 .6rem; }
  .setup-step { padding: .75rem; }
}

/* Study navigation uses the outer margin only when it can fit the whole index. */
.public-page:has(.study-nav) { container-name: page study; }
.public-page main:has(.study-nav) { padding-block-start: 0; }
.study-nav {
  display: flex; align-items: baseline; gap: 0 1.8rem; flex-wrap: wrap;
  margin-bottom: 1.5rem; background: var(--paper); border-block-end: 1px solid var(--line);
}
.study-nav > span, .study-nav button { font-size: .875rem; font-weight: 500; color: var(--muted); }
.study-nav button { display: none; }
#study-links { display: flex; flex-wrap: wrap; gap: 0 .35rem; }
#study-links a {
  position: relative; display: inline-flex; align-items: center; gap: .35rem;
  min-height: 3rem; padding-inline: .62rem; font-size: .925rem; text-decoration: none;
}
#study-links a:not([aria-current]) { font-weight: 500; color: var(--title); }
#study-links a:first-child::before { content: '↑' / ''; }
#study-links a:focus-visible { outline-offset: -3px; }
#study-links a:not([aria-current]):hover { color: var(--link); }
@media (min-height: 25rem) {
  /* Reserve space before the deferred review controls reveal the sticky bar. */
  .study-nav ~ * { --study-inset: calc(3rem + 1px); }
  .research-case :is(a,button,summary,input,textarea,select,[tabindex],[id]):not(.study-nav *) {
    scroll-margin-block-start: calc(1.45rem + var(--study-inset, 0px));
  }
  /* The review has its own top padding. Keep the preceding disclosure clear of the sticky bar. */
  #review-study { scroll-margin-block-start: var(--study-inset, 0px); }
  /* Leave the disclosure control visible when the chart opens its table. */
  #published-fits { scroll-margin-block-start: calc(4.5rem + var(--study-inset, 0px)); }
  .public-page .study-nav :is(a,button) { scroll-margin: 0; }
  .study-nav:has(button:not([hidden])) { position: sticky; top: 0; z-index: 2; }
}
@media (min-height: 32rem) {
  @container study (min-width: 108rem) {
    .study-nav ~ * { --study-inset: 0px; }
    .study-nav:has(button:not([hidden])) { top: 2rem; }
    .study-nav {
      float: left; display: block; width: 10.75rem; margin: 3rem 0 0 -12rem;
      border: 0; border-inline-start: 1px solid var(--line);
    }
    .study-nav > span { display: block; padding: 0 0 .65rem 1rem; }
    #study-links { display: grid; }
    #study-links a { min-height: 2.75rem; padding-inline: 1rem .25rem; }
    .study-nav + .record-context { padding-block-start: 3rem; }
  }
}
@container study (max-width: 58rem) {
  /* Let the disclosure push content below its last link. Scroll anchoring
     would otherwise keep that content behind the expanded index. */
  .research-case:has(.study-nav button:not([hidden])) { overflow-anchor: none; }
  .study-nav { margin-block-end: 1rem; }
  .study-nav > span { display: none; }
  .public-page .study-nav button {
    display: flex; align-items: center; gap: .65rem; text-align: start;
    width: 100%; min-height: 3rem; padding: .45rem .25rem; background: var(--paper); border: 0;
  }
  .study-nav button:focus-visible { outline-offset: -3px; }
  #study-location { margin-inline-start: auto; font-weight: 600; color: var(--link); }
  .study-nav button::after {
    content: ''; flex: none; margin: -.25rem .25rem 0 0; width: .55rem; height: .55rem;
    border: solid var(--link); border-width: 0 2px 2px 0; transform: rotate(45deg);
  }
  .study-nav button[aria-expanded=true]::after { transform: rotate(225deg); margin-top: .2rem; }
  .study-nav button:not([hidden])[aria-expanded=false] + #study-links { display: none; }
  #study-links { width: 100%; display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 0 .8rem; padding-bottom: .5rem; }
  .study-nav button:not([hidden]) + #study-links { max-block-size: 55dvh; overflow-y: auto; }
  #study-links a { min-height: 2.75rem; padding-inline: .25rem; }
}

/* Published evidence. The two readings use the same observations and axes. */
.feature-bench, .comparison-bench, .public-specimen, .review-table, .public-page .record-evidence {
  --title: var(--desk-ink); --ink: var(--desk-ink); --muted: var(--desk-muted); --line: var(--desk-line);
  --link: var(--desk-link); --focus: var(--desk-link); --selected: var(--accent); --trace: var(--observation);
  background: var(--well); color: var(--ink); box-shadow: var(--rise); border-radius: 0;
}
.feature-bench, .comparison-bench {
  display: grid; position: relative; grid-template-columns: minmax(0,1.65fr) minmax(18rem,1fr);
}
.feature-copy { grid-area: 1 / 2; align-self: center; padding: var(--inset); }
.feature-copy h2 { font-size: clamp(1.5rem, 2.25vw, 2.15rem); line-height: 1.25; }
.feature-copy .record-context, .public-page main > .record-context { margin: 0 0 .85rem; }
.feature-copy p:last-child { margin-bottom: 0; }
.feature-action a { display: inline-block; padding-block: .6rem; font-weight: 600; }
.public-specimen { margin: 0; padding: var(--inset); min-width: 0; }
.public-specimen figcaption { color: var(--muted); font-size: .9rem; }
.feature-bench .public-specimen { grid-area: 1 / 1; border-inline-end: 1px solid var(--line); }
.feature-bench figcaption { display: flex; flex-wrap: wrap; gap: .45rem 1rem; justify-content: space-between; margin-top: 1rem; }
.palmer-chart { min-width: 0; font-size: .9rem; }
.plot-label, .plot-key { display: flex; align-items: baseline; flex-wrap: wrap; justify-content: space-between; gap: .3rem 1rem; }
.plot-label span, .plot-y, .plot-x { font: .84rem/1.3 var(--mono); color: var(--muted); }
.plot-grid { display: grid; grid-template-columns: max-content minmax(0, 1fr); align-items: stretch; gap: .4rem .7rem; margin-top: .5rem; }
.plot-grid svg { width: 100%; height: auto; aspect-ratio: 600 / 280; }
.plot-grid path { vector-effect: non-scaling-stroke; fill: none; }
.grid-lines { stroke: var(--desk-line); stroke-width: 1; }
.plot-marks path { stroke: var(--desk-muted); stroke-width: 1; fill-opacity: .8; }
.plot-marks .filled { fill: var(--desk-muted); }
.pooled-fit { stroke: var(--desk-ink); stroke-width: 2; stroke-dasharray: 6 5; }
.group-fits { stroke: var(--accent); stroke-width: 2.6; --inspect-width: 3.6; }
.plot-y, .plot-x { display: flex; align-items: center; justify-content: space-around; }
.plot-y { flex-direction: column; }
.plot-x, .plot-axis { grid-column: 2; text-align: center; }
.plot-x > span { flex: 1; }
.plot-axis { color: var(--muted); }
.plot-key { justify-content: flex-start; padding-top: .8rem; margin-top: .85rem; border-top: 1px solid var(--line); color: var(--muted); font-size: .85rem; }
.plot-key span { display: inline-flex; align-items: center; gap: .45rem; }
.plot-key .trend-key { gap: .45rem 1rem; flex-wrap: wrap; }
.plot-key a { display: inline-flex; align-items: center; min-height: 2rem; }
.plot-key a:is(:hover,:focus-visible) { color: var(--observation); }
/* The six fixed paths keep their original coordinates in every reading. */
.palmer-chart:has(.plot-key a:is(:hover,:focus-visible)) path[data-species] { opacity: .6; }
.palmer-chart:has(a[data-species=adelie]:is(:hover,:focus-visible)) path[data-species=adelie],
.palmer-chart:has(a[data-species=chinstrap]:is(:hover,:focus-visible)) path[data-species=chinstrap],
.palmer-chart:has(a[data-species=gentoo]:is(:hover,:focus-visible)) path[data-species=gentoo] {
  opacity: 1; stroke: var(--observation); stroke-width: var(--inspect-width, 1.9);
}
.line-key { width: 1.65rem; border-top: 3px solid var(--accent); }
.line-key.pooled { border-top: 2px dashed var(--desk-ink); }
.comparison-bench { grid-template-areas: "chart modes" "chart reading"; grid-template-rows: auto 1fr; }
.comparison-bench .palmer-chart { grid-area: chart; padding: var(--inset); border-inline-end: 1px solid var(--line); align-self: center; }
.plot-mode { grid-area: modes; margin: var(--inset); margin-bottom: 0; border-bottom: 1px solid var(--line); }
.plot-mode legend { padding: 0; color: var(--muted); }
.plot-mode div { display: flex; flex-wrap: wrap; gap: 0 1rem; }
.plot-mode a { display: inline-flex; align-items: center; min-height: 44px; }
.plot-mode label { display: inline-flex; align-items: center; gap: .55rem; min-height: 44px; position: relative; cursor: pointer; padding-block: .55rem; margin: 0; font-weight: 600; }
.public-page .plot-mode input {
  min-height: 0; width: 1.1rem; height: 1.1rem; padding: 0; margin: 0; flex-shrink: 0;
  border: 1px solid var(--desk-muted); border-radius: 50%; background: transparent; appearance: none;
}
.public-page .plot-mode input:checked { background: var(--selected); border-color: var(--selected); box-shadow: inset 0 0 0 3px var(--desk); }
.plot-mode label:has(:checked) { color: var(--selected); }
.plot-mode label:hover { background: var(--inspected); }
.plot-reading { grid-area: reading; align-self: center; padding: .88rem var(--inset) var(--inset); }
.plot-reading .measure { margin-right: .4rem; font: 400 clamp(1.65rem,2.6vw,2.3rem)/1.3 var(--mono); color: var(--selected); }
.plot-reading p { margin-block: .7rem 1rem; }
.comparison-bench:has([value=groups]:checked) .pooled-reading,
.comparison-bench:has([value=pooled]:checked) :is(.group-reading,.group-fits,.plot-group-label,.group-key) { display: none; }
.comparison-bench:has([value=pooled]:checked) .pooled-fit { stroke: var(--selected); stroke-width: 3; }
.comparison-bench:has([value=pooled]:checked) .line-key.pooled { border-color: var(--selected); }
@media (prefers-reduced-motion: no-preference) {
  .palmer-chart path[data-species], .pooled-fit { transition: stroke 140ms, stroke-width 140ms, opacity 140ms; }
  .comparison-bench .measure { animation: read-fit 160ms ease-out; }
}
@keyframes read-fit { from { color: var(--desk-ink); } }

/* Tables, source annotations and the local review */
.public-page :is(.record-spread, .study-method) { margin-top: clamp(2rem, 3.3vw, 3.25rem); }
.public-page .edition-layout { margin-top: 1.6rem; }
.news-watch-draft .public-title { margin-bottom: .55rem; }
.news-watch-draft .record-context { margin: 0; }
@container page (width <= 28rem) {
  .news-watch-draft .public-title { gap: 0 .5rem; }
  .public-page .news-watch-draft .public-lead { margin-bottom: 1rem; }
  .news-watch-draft .fold-archive { margin-block: 1rem; }
  .news-watch-draft .edition-layout { margin-top: 1rem; }
}
.public-page .record-annotation { padding: 0; border: 0; }
.public-page .record-annotation details { border: 0; }
.public-page .record-annotation details:not([open]):hover { background: var(--surface); }
.public-page :is(.record-spread, .study-method, .edition-layout, .review-intro, #review-results, .review-scope) > * { min-width: 0; }
.public-page .record-evidence { padding: var(--inset); }
.public-page .record-evidence :focus-visible { outline-color: var(--focus); }
.public-page :is(.published-fits,.study-method,.record-context,#review-saved-source,#review-file-source) code {
  font: .84rem/1.55 var(--mono); overflow-wrap: anywhere; user-select: all;
}
.public-page table { width: 100%; border-collapse: collapse; line-height: 1.5; }
.public-page caption { text-align: start; margin-bottom: .8rem; }
.public-page th, .public-page td { padding: .7rem .4rem; text-align: start; vertical-align: top; border-bottom: 1px solid var(--line); }
.public-page th { font-weight: 500; }
.public-page thead th { font-size: .875rem; color: var(--muted); }
.public-page tr > :first-child { padding-inline-start: 0; }
.public-page tr > :last-child { padding-inline-end: 0; }
.public-page .measurements tr > :not(:first-child) { text-align: end; }
.measurements td { font: .94rem/1.55 var(--mono); font-variant-numeric: tabular-nums; }
.measurements td:not(:last-child), .measurements:has(th:nth-child(3)) td { white-space: nowrap; }
.public-specimen table + a, .public-page .record-binding { display: inline-block; margin-block: 1rem 0; }
.public-page .record-annotation details { margin: 0; padding-inline: .9rem; }
.record-context [data-back-to-results]:not([hidden]) {
  display: inline-flex; align-items: center; min-height: 44px; margin-inline-end: 1.25rem;
}
.record-spread .record-evidence a[id^="observation-"] { display: inline-block; min-height: 24px; }
/* Keep the row's neighbours or the note heading above the fragment when possible. */
.research-case .record-spread :is(a[id^="observation-"],p[id^="note-"]) {
  scroll-margin-block-start: calc(var(--study-inset, 0px) + min(22vh, 9rem));
}
.record-spread .record-evidence tr:has([aria-current]),
.record-spread:not([data-linked]) .record-evidence tr:has(a:target) {
  background: var(--inspected); color: var(--observation);
}
.record-spread .record-evidence a[aria-current],
.record-spread:not([data-linked]) .record-evidence a:target {
  color: var(--observation); text-decoration: none; font-weight: 650;
}
.record-spread .record-evidence a[aria-current]::before,
.record-spread:not([data-linked]) .record-evidence a:target::before {
  content: '▸ ' / '';
}
.record-spread .record-evidence tr:has([aria-current]) td { font-weight: 600; }
.record-spread[data-linked] .record-annotation details[open] { background: var(--soft); }
.record-spread:not([data-linked]) details:has(:target) { background: var(--soft); }
.public-page .record-annotation details[open] { padding-bottom: 1rem; }
.public-page .record-annotation details p { margin: .1rem 0 .5rem; }
.public-page .record-annotation details[open] > summary { color: var(--selected); }
.public-page .record-annotation summary { width: 100%; padding-block: .8rem; font-size: 1rem; }
.published-values { display: grid; gap: 1rem var(--gap); align-items: start; grid-template-columns: minmax(0, 1fr); }
.published-values > * { min-width: 0; }
.published-source h3 { margin-top: 0; }
.published-source code { display: block; }
.published-source p:has(code) { color: var(--muted); font-size: .9rem; }
.published-fits tbody:target { background: var(--soft); }
.published-fits[open] { padding-bottom: 1rem; }
.public-page .record-handoff { margin-top: 1.5rem; padding-top: 1.5rem; }
.study-method { display: grid; gap: 1rem var(--gap); grid-template-columns: repeat(auto-fit,minmax(min(100%,26rem),1fr)); padding-block: var(--inset); }
.study-method .record-handoff { padding: 0; margin: 0; border-top: 0; }
.study-finding { font-size: 1.125rem; padding-left: 1rem; border-inline-start: 3px solid var(--selected); }
.research-case ol { padding-inline-start: 1.4rem; }
.research-case li + li { margin-top: .5rem; }
#review-study {
  border-top: 1px solid var(--line); padding-block: var(--inset) .6rem;
  margin-top: max(var(--inset), var(--study-inset, 0px));
}
#review-study [hidden] { display: none; }
/* Account for the controls and handoff while the local receipt is read. */
@media (scripting: enabled) and (min-width: 50rem) {
  #review-study:has(#review-interactive[hidden]) .review-intro { min-block-size: 17rem; margin-block-end: 16rem; }
}
.review-scope p { margin-block: 0 1rem; }
.review-scope strong { display: block; margin-bottom: .25rem; }
.review-intro { padding: var(--inset); background: var(--sheet); box-shadow: var(--rise); }
.review-intro h3 { margin-top: 0; }
#review-status:empty, #review-receipt:empty, #draft-status:empty { margin: 0; }
#review-status:not(:empty), #draft-status:not(:empty) { padding: .7rem 1rem; margin-top: .85rem; }
#review-status[data-state=verified] { background: var(--desk); color: var(--confirmed); }
#review-status[data-state=warning] { background: var(--warning); color: var(--warning-line); }
#review-jump { display: inline-flex; align-items: center; min-height: 44px; font-weight: 600; }
#review-status[data-state=verified]::before, #review-receipt[data-state=saved]::before { content: '✓ ' / ''; }
#review-receipt { color: var(--muted); margin-block: .75rem; }
#review-receipt[data-state=saved], #review-file-status[data-state=match] { color: var(--success); font-weight: 500; }
#review-receipt[data-state=warning] {
  padding: .7rem 1rem; color: var(--ink); background: var(--warning); border-inline-start: 3px solid var(--warning-line);
}
#review-results { align-items: start; margin-block: 1.4rem; row-gap: .75rem; }
@container page (width > 50rem) {
  #review-results { grid-template-rows: auto 1fr; row-gap: 0; }
  #review-current { grid-column: 2; }
  #review-results .review-table { grid-area: 1 / 1 / 3 / 2; }
}
#review-results .review-table { padding: .5rem var(--inset); margin: 0; border: none; }
#review-results .review-table[open] { padding-bottom: var(--inset); }
.review-table summary { font-size: 1.05rem; margin-bottom: .5rem; }
#review-current, #review-proposals > div > div:first-child {
  display: flex; flex-wrap: wrap; gap: .15rem .75rem; align-items: baseline; justify-content: space-between;
}
#review-current { row-gap: 0; }
#review-current strong { font: 600 1.05rem/1.4 var(--heading); color: var(--title); }
#review-counts { margin: 0; width: 100%; font-size: .92rem; font-variant-numeric: tabular-nums; }
#review-counts span { display: inline-block; }
#review-guidance, #review-file-guidance {
  width: 100%; margin: .25rem 0 0; color: var(--muted); font-size: .94rem;
}
#review-guidance a, #review-file-guidance a { font-weight: 600; display: inline-block; padding-block: .25rem; }
#review-guidance { margin-top: 0; }
#review-guidance a { display: inline-flex; align-items: center; min-height: 44px; }
#review-guidance[inert] { visibility: hidden; }
#review-return { border-inline-start: 3px solid var(--selected); padding-left: .8rem; }
#review-state { font-weight: 500; font-size: .9rem; color: var(--muted); }
#review-study:has(#review-saved:not([hidden])) #review-state[data-state=unsaved], #review-proposals [id^=change-] {
  font-weight: 600; font-size: .9rem; color: var(--selected);
}
#review-state[data-state=unchanged] { color: var(--success); }
#review-state:is([data-state=incomplete],[data-state=unknown],[data-state=download]) { color: var(--warning-line); }
#review-save-help:empty { display: none; }
#review-proposals > div { margin-block: .8rem; padding: .3rem .9rem .75rem; background: var(--surface); }
#review-proposals > div:has(:checked) { background: var(--chosen); }
#review-proposals label { margin: 0; font-weight: 600; }
#review-proposals input { width: max(24px, 1.2rem); height: max(24px, 1.2rem); }
#review-proposals p { margin: 0 0 .45rem; }
#review-proposals [id^=change-]:empty { display: none; }
.claim-evidence { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: .15rem .7rem; }
.claim-evidence a, #review-fits a {
  display: inline-flex; align-items: center; gap: .35rem;
  min-height: 2rem; text-decoration: none; font-weight: 500;
}
#review-proposals .claim-evidence a { font-size: .9rem; scroll-margin-block-start: min(24rem,55vh); }
.claim-evidence a::before { content: '↖' / ''; }
#review-fits a::after { content: '↘' / ''; }
#review-fits tbody th { padding-block: .45rem; }
#review-fits tbody tr[data-related] { background: var(--inspected); }
#review-fits tr[data-related] th { position: relative; }
#review-fits tr[data-related] th::before {
  content: ''; position: absolute; inset: 0 auto 0 -.65rem; width: 3px; background: var(--observation);
}
#review-fits tr[data-related] a { color: var(--observation); }
#review-proposals .claim-evidence a[data-related] { color: var(--trace); }
#review-proposals .claim-evidence a[data-related]::before { font-weight: 700; }
#review-fits a:is(:hover,:focus-visible), .claim-evidence a:is(:hover,:focus-visible,[data-related=fit]) {
  text-decoration: underline;
}
#review-results:has([data-related]) a:target:not(:focus,[data-related]),
#review-fits tr:target:not(:focus) th { text-decoration: none; }
#review-selection { scroll-margin-block-start: calc(4rem + var(--study-inset, 0px)); }
#review-followup { margin-block: .75rem 1rem; grid-template-columns: max-content minmax(0,1fr); gap: .5rem 1rem; font-size: 1rem; }
#review-followup dt { color: var(--title); font-weight: 600; }
#review-followup dd { margin: 0; }
/* Scope :has() to the common parent so WebKit updates the published
   follow-up when a matching saved review or file opens and closes. */
.review-handoff:has(#review-file[open] #review-file-record:not([hidden]) [data-study-followup],
  #review-saved:not([hidden]) details[open] [data-study-followup]) #review-followup { display: none; }
/* If both open copies repeat this edition, keep the one beside the file comparison. */
#review-interactive:has(#review-file[open] #review-file-record:not([hidden]) [data-study-followup])
  #review-saved-next[data-study-followup] { display: none; }
@media (prefers-reduced-motion: no-preference) {
  #review-proposals > div, #review-fits tbody tr { transition: background-color 150ms; }
  #review-proposals > [data-restored]:has(:checked) { animation: restored-claim 800ms ease-out; }
}
@keyframes restored-claim {
  from { background-color: color-mix(in srgb, var(--accent) 32%, var(--paper)); }
  to { background-color: var(--chosen); }
}
#review-consent { max-width: min(32rem,calc(100% - 2rem)); max-height: 90dvh; background: var(--surface); color: var(--ink); border: 1px solid var(--line); }
#review-consent::backdrop { background: rgb(18 20 35 / .65); }
#successor {
  color: var(--ink); background: var(--surface); border: 1px solid var(--line);
  width: min(64rem, calc(100% - 1.5rem)); max-width: none; max-height: 92dvh;
  padding: clamp(.9rem, 3vw, 2rem); overscroll-behavior: contain; overflow-wrap: anywhere;
}
#successor::backdrop { background: rgb(18 20 35 / .65); }
#successor .public-title { border-bottom: 1px solid var(--line); padding-bottom: .65rem; margin-bottom: 1rem; }
#successor .public-title strong { color: var(--link); }
#successor :is(h3,p) { margin-block: .5rem .8rem; }
#successor select { width: 100%; }
.successor-columns { display: grid; gap: 1.2rem; align-items: start; }
.successor-columns > div { min-width: 0; }
.successor-columns > div:first-child { background: var(--soft); padding: 1rem; }
#successor-claims { padding-left: 1.2rem; }
#successor-claims li + li { margin-top: .75rem; }
#successor-claims small { display: block; }
#successor table { width: 100%; font-size: .9rem; font-variant-numeric: tabular-nums; }
#successor :is(td,th) { text-align: right; padding: .4rem .2rem; border-bottom: 1px solid var(--line); }
#successor tr > :first-child { text-align: left; }
#successor [data-counterexample] { background: var(--chosen); color: var(--selected); font-weight: bold; }
#successor [data-counterexample] th { border-inline-start: .2rem solid var(--selected); padding-left: .5rem; }
#successor-status:focus { outline-offset: 2px; }
#successor-status:focus::after { display: none; }
#successor-status:not(:empty) { border-left: .2rem solid var(--link); padding: .45rem .7rem; }
#successor-status[data-state=warning] { background: var(--warning); border-color: var(--warning-line); }
.successor-choice { display: flex; gap: .6rem; align-items: baseline; padding-block: .8rem; }
@media (min-width: 48rem) { .successor-columns { grid-template-columns: 4fr 5fr; } }
.review-handoff { margin-top: clamp(2rem,4vw,3.5rem); display: grid; gap: 1.75rem var(--gap); align-items: start; }
.review-handoff > * { min-width: 0; }
.review-handoff h3 { margin: 0; font-size: 1.2rem; }
.review-continue { background: var(--sheet); box-shadow: var(--rise); padding: var(--inset); }
#review-interactive { padding-block: .4rem; }
#review-draft-info, #review-origin, #review-transfer, #review-file-transfer { color: var(--muted); font-size: .93rem; }
#review-transfer:empty, #review-file-transfer:empty { display: none; }
#review-file-continue { display: block; margin-block: 1rem; }
#review-confirm { border-color: transparent; color: var(--link); background: transparent; }
#review-confirm:enabled:hover { background: var(--soft); }
#review-save:disabled { background: var(--soft); border-color: transparent; color: var(--muted); }
#review-save:disabled:not([aria-busy]) { cursor: default; }
#review-results:has(#review-state[data-state=unchanged]) #review-save { color: var(--success); background: transparent; padding-inline: 0; }
#review-results:has(#review-state[data-state=unchanged]) #review-save::before { content: '✓ ' / ''; }
@container study (min-width: 54rem) {
  .published-values, .review-scope, .review-intro, #review-results, .study-method,
  .review-handoff:has(#review-interactive:not([hidden])) { grid-template-columns: minmax(0,1.25fr) minmax(0,1fr); }
}
.review-handoff details { margin-block: .55rem; border: 0; }
.review-handoff summary { padding-inline: 0; font-weight: 600; }
.review-handoff p { margin-block: .55rem; }
.review-continue p:last-child, #review-download-status { font-size: .9rem; color: var(--muted); }
#review-saved > p:empty { margin: 0; }
#review-saved-claims { margin-block: .35rem 1rem; padding-inline-start: 1.35rem; }
#review-saved-claims li + li { margin-top: .6rem; }
#review-saved-next strong, #review-saved-links > strong { display: block; color: var(--title); }
#review-saved-links > strong { margin-block: .85rem .25rem; }
#review-saved-links a { font-size: .9rem; }
#review-saved-links a::before { content: '↓' / ''; }
#review-saved details details > summary { font-weight: 500; color: var(--link); }
#review-saved-claims details { margin: 0; font-size: .9rem; }
#review-saved-meta p { font-size: .93rem; }
#review-file > summary, #review-project > summary { color: var(--link); }
#review-file-input {
  margin-block: .4rem 1.25rem;
  scroll-margin-block-start: min(68vh, calc(15rem + var(--study-inset, 0px)));
}
#review-file-input:focus-visible { outline-offset: -3px; }
#review-study .public-title h2 { margin: 0; }
#review-study .public-title { margin-bottom: 1rem; }
#review-study .public-title a { min-height: 44px; }
#review-file-status:is([data-state=warning],[data-state=partial]) {
  padding: .55rem .8rem; border-inline-start: 3px solid var(--warning-line); background: var(--warning); font-weight: 500;
}
#review-file-guidance:has(a[href^="#file-fit-"]) {
  white-space: pre-line; color: var(--ink); font-variant-numeric: tabular-nums;
}
#review-file-guidance:has(a[href^="#file-fit-"])::first-line { font-weight: 600; }
#review-file-guidance:has(a[href^="#file-fit-"]) a { display: block; width: fit-content; }
#review-file-meta { margin-block: .25rem .5rem; }
#review-file-meta summary { font-weight: 500; }
#review-file-meta p { font-size: .93rem; }
#review-study .record-values { margin-block: .5rem 1rem; }
#review-file-evidence caption { position: absolute; clip-path: inset(50%); width: 1px; height: 1px; }
.record-values td { font: .9rem/1.5 var(--mono); font-variant-numeric: tabular-nums; }
.record-values tr > :not(:first-child) { text-align: end; }
.record-values span { display: block; }
:is(#review-saved-evidence, #review-file-evidence) table { table-layout: fixed; }
/* A citation can land on the last row, far from its column headings. */
@container study (min-width: 18rem) {
  :is(#review-fits, #review-saved-evidence, #review-file-evidence) thead {
    position: sticky; top: var(--study-inset, 0px); z-index: 1;
    background: var(--paper); box-shadow: 0 1px var(--line);
  }
  #review-fits thead { background: var(--desk); }
  #review-fits a, #review-fits tr {
    scroll-margin-block-start: calc(4.7rem + var(--study-inset, 0px));
  }
  #review-file-evidence tr { scroll-margin-block-start: calc(2.85rem + var(--study-inset, 0px)); }
  #review-saved-evidence tr { scroll-margin-block-start: calc(4.5rem + var(--study-inset, 0px)); }
}
#review-file-evidence th span { font-size: .875rem; color: var(--muted); }
#review-file-evidence [data-comparison=match] th span { color: var(--success); }
#review-file-evidence [data-comparison=mismatch] { background: var(--warning); }
#review-file-evidence [data-comparison=mismatch] th span { color: var(--warning-line); font-weight: 600; }
#review-file-evidence [data-comparison=unverified] td:last-child { font: .875rem/1.5 Geist, system-ui, sans-serif; color: var(--muted); }
#review-file-input::file-selector-button { padding: .5rem .7rem; margin-inline-end: .7rem; }
#review-file-claims { padding-inline-start: 1.25rem; }
#review-file-claims a { display: inline-block; padding-block: .15rem; }
.public-page [data-model-connections] { margin: .8rem 0; padding: .25rem .9rem; }
#review-agent [data-model-connections] { margin: 0; padding: 0; border: 0; }
.public-page [data-model-connections] > summary { font-weight: 500; }
#draft-jump, #draft-return { display: none; }
@container page (max-width: 50rem) {
  #draft-jump {
    display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
    gap: .25rem .75rem; font-size: .94rem; color: var(--muted); font-variant-numeric: tabular-nums;
  }
  #draft-jump:not([hidden]) + .edition-layout { margin-top: .5rem; }
  #draft-progress { display: none; }
  #draft-preview, #draft-return {
    min-height: 44px; padding-inline: .5rem; color: var(--link);
    background: none; border-color: transparent; box-shadow: none; text-decoration: underline;
    text-underline-offset: .18em;
  }
  #draft-return { display: inline-block; padding-inline-start: 0; }
  #draft-return:not([hidden]) + #edition-preview { margin-top: .5rem; }
}
#edition-preview { font: .9rem/1.5 var(--mono); white-space: pre-wrap; margin: 1.25rem 0; }
#edition-preview .prompt { color: var(--muted); }
#edition-preview .editing {
  color: var(--observation); background: var(--inspected);
  box-decoration-break: clone; -webkit-box-decoration-break: clone;
  box-shadow: -.35rem 0 var(--inspected), -.55rem 0 var(--observation);
}
#edition label:has(+ .hint + textarea:focus) { color: var(--link); }
#draft-status:not(:empty), #draft-origin { background: var(--soft); color: var(--ink); }
#draft-origin { padding: .75rem 1rem; width: fit-content; }
#draft-state { font-size: .94rem; color: var(--muted); }
#draft-state[data-state=unsaved] { font-weight: 550; color: var(--selected); }
#draft-capacity { padding: .75rem 1rem; background: var(--warning); color: var(--warning-line); }
#draft-leave {
  max-width: min(31rem, 100% - 2rem); max-height: calc(100dvh - 2rem); padding: clamp(1rem, 3vw, 1.75rem);
  background: var(--sheet); color: var(--ink); border: 1px solid var(--line); box-shadow: 0 1rem 4rem #08111e38;
}
#draft-leave::backdrop { background: #10142693; }
#draft-leave h2 { margin: 0 0 .7rem; }
#draft-name { font-size: .85rem; color: var(--muted); }
.edition-layout .record-handoff { border: 0; }
#draft-status:not(:empty)::before { content: '↓ ' / ''; }
#edition-preview + p { font-size: .94rem; border-top: 1px solid var(--line); margin-bottom: 0; padding-top: 1rem; }
#edition label { margin-block: 1rem 0; font-weight: 600; }
#edition label:first-child { margin: 0; }
#edition .hint { margin-block: .2rem .5rem; }
#edition textarea {
  display: block; margin: .5rem 0 1rem; field-sizing: content;
  min-height: calc(3lh + 1.2rem); max-height: max(10lh, 50vh); overflow-wrap: anywhere;
}
@media (scripting: none) {
  #edition { display: none; }
  .edition-layout { display: block; max-width: 46rem; }
}
.request-state { display: flex; flex-wrap: wrap; align-items: center; gap: 0 1.2rem; }
.request-state a { display: inline-flex; align-items: center; min-height: 44px; }
.request-preview {
  grid-template-columns: repeat(auto-fit, minmax(min(18rem,100%),1fr)); gap: .85rem var(--inset); font-size: 1rem;
}
.request-preview dt { color: var(--title); font-weight: 650; margin-bottom: .25rem; }
.request-access { margin: 0 0 1rem; padding-block: .4rem; border-block: 1px solid var(--line); }
.public-request .record-handoff { max-width: 76ch; }
.public-request .record-handoff h2:not(:first-child) { margin-top: 1.5rem; }

@media (max-width: 62rem) {
  .comparison-bench, .feature-bench { grid-template-columns: minmax(0, 1.35fr) minmax(17rem,1fr); }
  .comparison-bench .palmer-chart { border: 0; }
}
/* Follow the text size as well as the viewport when the reader zooms. */
@container page (max-width: 50rem) {
  .public-split, .edition-layout, .explore-catalog, .review-intro,
  #review-results, .review-scope, .public-page .record-spread { grid-template-columns: minmax(0,1fr); }
  /* Leave the last sticky table heading above the viewport when skipping the fits. */
  #review-selection { scroll-margin-block-start: var(--study-inset, 0px); }
  .review-scope { gap: 0; }
}
@media (max-width: 50rem) {
  .feature-bench { display: flex; flex-direction: column; }
  .feature-bench .public-specimen { border-inline-end: 0; padding-top: .25rem; }
  .comparison-bench { grid-template-columns: minmax(0,1fr); grid-template-areas: "modes" "chart" "reading"; }
  .comparison-bench .trend-key, .comparison-bench .plot-key > span:last-child { flex-basis: 100%; }
  .plot-reading { border-top: 1px solid var(--line); }
  .plot-reading .measure { display: inline; }
  .plot-mode label { font-size: .94rem; }
  .public-page main { padding-top: 1.25rem; }
  .public-page .model-settings-page { margin-top: 0; }
  .public-footer a:last-child { margin-inline-start: 0; }
}
@media (max-width: 36rem) {
  .public-title { gap: .6rem; }
  .public-title .action-link { margin-top: .35rem; }
  #review-study > .public-title { gap: 0; margin-bottom: .5rem; }
  .review-scope p { font-size: .9375rem; line-height: 1.45; margin-bottom: .625rem; }
  .plot-mode div { gap: 0 .6rem; }
  .plot-grid { gap: .3rem .4rem; }
  .plot-key { gap: .25rem .8rem; }
  .plot-x, .plot-y, .plot-key { font-size: .8125rem; }
  .public-page :is(td,th) { font-size: .875rem; padding: .55rem .25rem; }
  .public-page .measurements td { font-size: .84rem; }
  .public-page .measurements th { line-height: 1.35; }
  .public-page .measurements th:nth-child(2) { white-space: nowrap; }
  .public-page .measurements th:last-child { min-width: 4.25rem; }
  #review-fits a { min-height: 2.5rem; }
  #review-fits td { vertical-align: middle; }
  #review-proposals > div { padding-inline: .65rem .5rem; }
  .claim-evidence { gap: .15rem .5rem; }
  .claim-evidence a { min-height: 2.5rem; }
  #review-followup { grid-template-columns: 1fr; gap: .3rem; }
  #review-followup dt + dd:not(:last-child) { margin-bottom: .5rem; }
  .public-page .record-values td { font-size: .8125rem; }
  #review-file-evidence thead th { font-size: .8125rem; }
  .public-footer nav { gap: .25rem 1rem; }
  .public-page dl { grid-template-columns: minmax(0,1fr); }
}
@media (max-width: 23rem) {
  .claim-evidence { grid-template-columns: 1fr; }
}
/* Text-only zoom can leave less than one column even on a phone. */
@container study (max-width: 18rem) {
  .study-nav button span:first-child { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  #study-location { margin-inline: 0 auto; }
  #study-links, .claim-evidence { grid-template-columns: 1fr; }
  #review-followup { grid-template-columns: 1fr; }
  #review-results .review-table, .published-fits { overflow-x: auto; }
  /* At high text zoom a single numeric value can be wider than one
     third of the page. Repeat the column labels with each comparison. */
  #review-file-evidence thead { position: absolute; clip-path: inset(50%); width: 1px; height: 1px; }
  #review-file-evidence tbody tr { display: grid; border-bottom: 1px solid var(--line); padding-block: .4rem; }
  #review-file-evidence tr > :is(th,td) { padding: .15rem .25rem; border: 0; text-align: start; }
  #review-file-evidence th span { display: inline; }
  #review-file-evidence td::before {
    display: block; content: attr(data-column) / ''; font: 500 .8125rem/1.4 Geist, system-ui, sans-serif;
    color: var(--muted);
  }
  #review-file-evidence td span { display: inline; }
}
/* At high text zoom, keep the row link and both numbers in view together. */
@container study (max-width: 14rem) {
  .public-page .research-case { --gutter: .25rem; --arrival-offset: -.22rem; }
  #review-results .review-table { padding-inline: .25rem; }
  :is(#review-fits,#published-fits) tr > :not(:first-child) { padding-inline-start: .125rem; }
  :is(#review-fits,#published-fits) tr > :not(:last-child) { padding-inline-end: .125rem; }
  :is(#review-fits,#published-fits) th:last-child { min-width: auto; }
  #review-fits a { text-decoration: underline; }
  #review-fits a::after { content: none; }
}
@media (forced-colors: active) {
  .public-page :is(a,button,summary,input,textarea,select,[tabindex]):focus-visible { outline-color: Highlight; }
  .public-page :is(.action-link,button:enabled) { border-color: ButtonText; }
  .public-page :is(.feature-bench,.comparison-bench,.review-table,.record-evidence,.review-intro) {
    outline: 1px solid CanvasText; outline-offset: -1px;
  }
  .public-page a:not(.action-link) { text-decoration: underline; }
  .plot-mode label:has(:checked) { text-decoration: underline; }
  .public-page .plot-mode input { appearance: auto; }
  .guide-mode input { position: static; opacity: 1; }
  .guide-mode label:has(:checked) { outline: 2px solid Highlight; outline-offset: -2px; }
  @container entry (width < 40rem) {
    .linked-pairs .project-branches { background: CanvasText; }
  }
  .project-branches path, .project-branches path + path { stroke: CanvasText; }
  .plot-grid .plot-marks path, .grid-lines, .pooled-fit, .group-fits { stroke: CanvasText; }
  .plot-grid .plot-marks .filled { fill: CanvasText; }
  #review-fits tr[data-related] th, #review-proposals > div[data-related], #edition-preview .editing { outline: 2px dashed Highlight; }
}
` + publicFoldStyle + introStyle;
