export const trendStyle = `
.at-enter { display: inline-flex; min-height: 44px; align-items: center; font-weight: 600; }
.at-controls, .at-spans, .at-order, .at-key { display: flex; align-items: center; flex-wrap: wrap; }
.at-controls { justify-content: space-between; gap: .6rem; }
.at-controls .ax-date strong { line-height: 44px; }
.at-spans > *, .at-order a {
  min-height: 44px; display: inline-flex; align-items: center; justify-content: center;
  font-size: .91rem; padding-inline: .85rem; color: var(--link); text-decoration: none;
}
.at-spans { border: 1px solid var(--line); background: var(--sheet); }
.at-spans > span { color: var(--muted); opacity: .72; }
.at-spans a:hover, .at-order a:hover, .at-list a:hover { background: var(--soft); text-decoration: underline; }
.at-spans [aria-current], .at-order [aria-current] { box-shadow: inset 0 -3px var(--selected); background: var(--chosen); color: var(--selected); font-weight: 600; }
.at-order a:last-child { margin-left: auto; text-decoration: underline; font-size: .86rem; }
.aw-trends .at-events { border-block: 1px solid var(--line); padding: 0; margin: .8rem 0 .65rem; }
.at-events summary { width: 100%; font-weight: 600; color: var(--link); }
.at-events .at-month { padding: .5rem 0; display: grid; grid-template-columns: 6rem 1fr; border-top: 1px solid var(--line); gap: .55rem; }
.at-month h3 { font-size: .94rem; margin: .75rem 0; }
.at-month ul, .at-list ul, .at-detail ul { list-style: none; padding: 0; margin: 0; }
.at-month li { display: grid; grid-template-columns: 6.2rem 1fr minmax(6rem,auto); gap: .65rem; align-items: center; }
.at-month a { padding-block: .65rem; min-height: 44px; }
.at-month time, .at-source { font-size: .86rem; color: var(--muted); }
.at-source { text-align: end; }
.at-list, .at-detail { border: 1px solid var(--line); background: var(--sheet); font-variant-numeric: tabular-nums; }
.at-row, .at-point { display: grid; align-items: center; gap: .7rem; min-height: 56px; padding: .48rem 1rem;
  color: var(--ink); text-decoration: none; font-size: .91rem; border-top: 1px solid var(--line); }
.at-row { grid-template-columns: minmax(0,1fr) 13% 11rem 6.1rem 9.5rem 7.4rem; }
.at-row > :nth-child(n+2) { text-align: end; }
.at-row > :nth-child(2) { text-align: center; }
.at-name { color: var(--title); }
.at-head { min-height: 38px; font-size: .84rem; color: var(--muted); background: var(--soft); border: none; }
.at-row:target { background: var(--soft); box-shadow: inset 4px 0 var(--selected); }
.aw-trends [data-dir=up] { --movement: var(--link); }
.aw-trends [data-dir=down] { --movement: var(--selected); }
.at-path { color: var(--movement,var(--muted)); display: block; width: 100%; }
.at-path polyline { fill: none; stroke: currentColor; stroke-width: 2; stroke-linejoin: round; }
.at-path circle { fill: currentColor; }
.at-path .at-turn { fill: var(--sheet); stroke: currentColor; stroke-width: 2.5; }
.at-path line { stroke: var(--line); }
.at-delta { color: var(--movement,var(--muted)); }
.at-pattern { font-size: .86rem; color: var(--muted); }
.at-rank b { min-width: 2.2rem; display: inline-block; }
.at-detail { max-width: 48rem; margin: 1.2rem auto; padding: 1rem 1.4rem; }
.at-key { justify-content: space-between; gap: .4rem; color: var(--muted); }
.at-key:first-child { font-size: clamp(1.12rem,2.25vw,1.6rem); color: var(--title); letter-spacing: -.03em; margin-bottom: .25rem; }
.at-chart { padding: 1rem 1.25rem; }
.at-chart > div { display: flex; justify-content: space-between; font-size: .85rem; color: var(--muted); }
.at-point { grid-template-columns: .7fr 1fr .6fr 1.2fr 4rem; padding: 0; min-height: 44px; }
.at-point > :nth-child(n+2) { text-align: end; }
.at-point a { min-height: 44px; line-height: 44px; }
.at-mark { color: var(--muted); }
.at-mark strong { color: var(--selected); }
@media(max-width: 67rem) {
  .at-row { grid-template-columns: minmax(0,1fr) 12% 9.8rem 5.7rem 7.4rem 6.8rem;
    font-size: .84rem; padding-inline: .75rem; gap: .4rem; }
  .at-pattern { font-size: .8rem; }
  .at-rank b { min-width: 1.7rem; }
}
@media(max-width: 56rem) {
  .at-controls { display: grid; grid-template-columns: 1fr 1fr; }
  .at-controls .ax-date { grid-column: 1/-1; }
  .at-controls .public-actions { width: 100%; }
  .at-spans > *, .at-controls .public-actions .action-link { flex: 1 0 auto; justify-content: center; padding-inline: .35rem; }
  .at-row { grid-template-columns: minmax(0,1fr) 17% 10rem 6rem; min-height: 70px; padding-block: .65rem;
    grid-template-areas: 'name spark values delta' 'pattern spark rank rank'; row-gap: .15rem; }
  .at-head { display: none; }
  .at-list li:first-child > a { border-top: 0; }
  .at-name { grid-area: name; font-size: .93rem; }
  .at-spark { grid-area: spark; }
  .at-endpoints { grid-area: values; }
  .at-delta { grid-area: delta; }
  .at-rank { grid-area: rank; }
  .at-row .at-pattern { grid-area: pattern; text-align: left; }
}
@media(max-width: 46rem) {
  .at-enter { justify-self: center; }
  .ax-controls:has(.at-enter) { grid-template-columns: 1fr auto; }
  .ax-controls:has(.at-enter) .ax-date { grid-column: 1/-1; }
  .ax-controls:has(.at-enter) .at-enter { order: 3; font-size: .83rem; }
  .at-month li { grid-template-columns: 1fr auto; gap: 0 .4rem; }
  .at-month .at-event { grid-column: 1/-1; grid-row: 1; }
  .at-month li + li { border-top: 1px solid var(--line); }
  .at-month time, .at-source { font-size: .8rem; }
  .at-events .at-month { display: block; }
  .at-month h3 { margin: .35rem 0; }
}
@media(max-width: 38rem) {
  .at-controls { grid-template-columns: 1fr; gap: .4rem; }
  .at-controls .ax-date { justify-content: space-between; }
  .at-controls .ax-date strong { margin: auto; }
  .at-order a { padding-inline: .62rem; }
  .at-order a:last-child { padding-right: 0; }
  .at-row { grid-template-columns: minmax(0,1fr) 6.6rem; gap: .25rem .35rem;
    grid-template-areas: 'name spark' 'values delta' 'pattern rank'; padding: .65rem .85rem; }
  .at-row .at-endpoints { text-align: start; }
  .at-spark { width: 100%; }
  .at-spark .at-path { height: 30px; }
  .at-detail { padding: .9rem .75rem .3rem; }
  .at-point { grid-template-columns: 2.1rem 4.1rem 2rem 1fr 3rem; font-size: .81rem; gap: .25rem; }
  .at-chart { padding: 1rem .1rem; }
  .at-chart > div { font-size: .78rem; }
  .at-key:first-child { font-size: 1rem; }
  .at-key { font-size: .88rem; }
}
@media(max-width: 23rem) {
  .aw-compare .ax-controls:has(.at-enter) .action-link { padding-inline: .25rem; font-size: .78rem; }
  .at-events summary { font-size: .86rem; }
  .at-row { padding-inline: .55rem; }
  .at-name { font-size: .86rem; }
  .at-key:first-child { font-size: .88rem; }
  .at-order a, .at-order a:last-child { padding-inline: .3rem; font-size: .78rem; }
  .at-point { font-size: .77rem; grid-template-columns: 1.7rem 3.7rem 1.8rem 1fr 2.6rem; }
}
`;
