import { startStyle } from './agent-watch-start-style';
import { listStyle } from './agent-watch-list-style';
import { followStyle } from './agent-watch-follow-style';
import { highlightStyle } from './agent-watch-highlight-style';
import { sourceStyle } from './agent-watch-source-style';
import { trendStyle } from './agent-watch-trend-style';
import { comparisonStyle } from './agent-watch-compare-style';

export const watchStyle = `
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
`;
