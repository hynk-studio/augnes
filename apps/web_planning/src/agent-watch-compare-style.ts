export const comparisonStyle = `
.public-page main.aw-compare { max-width: 74rem; font-variant-numeric: tabular-nums; }
.aw-reading .ax-next { display:flex; gap:0 1.5rem; flex-wrap:wrap; margin:-.45rem 0 .75rem;
  border-block:1px solid var(--line); font-size:.92rem; }
.ax-next a { display:inline-flex; align-items:center; min-height:44px; font-weight:600; }
@media(max-width:43rem) {
  .aw-reading .ax-next { justify-content:space-between; gap:.25rem; font-size:.83rem; margin-bottom:.5rem; }
}
.ax-controls, .ax-date, .ax-filters, .ax-filters a, .ax-date > :is(span,a) {
  display: flex; align-items: center; justify-content: center;
}
.ax-controls { justify-content: space-between; gap: .55rem; flex-wrap: wrap; }
.ax-date { gap: .45rem; align-items: flex-start; }
.ax-date > :is(span,a) { width: 44px; height: 44px; border: 1px solid var(--line);
  background: var(--sheet); text-decoration: none; font-size: 1.3rem; }
.ax-date > span { color: var(--muted); opacity: .62; }
.ax-date details { margin: 0; padding: 0; border: 0; text-align: center; }
.ax-date summary { margin: auto; font-weight: 600; padding-inline: .4rem; font-size: 1rem; }
.ax-date ul, .ax-list ul { margin: 0; padding: 0; list-style: none; }
.ax-date ul { background: var(--surface); border: 1px solid var(--line); max-height: 18rem; overflow-y: auto; }
.ax-date li, .ax-date li a { font-size: .9rem; line-height: 44px; }
.ax-date li a { display: block; }
.ax-date li a[aria-current] { background: var(--chosen); color: var(--selected); font-weight: 600; }
.ax-filters { justify-content: flex-start; margin-block: 1.25rem .6rem; border-block: 1px solid var(--line); }
.ax-filters a { gap: .55rem; min-height: 52px; padding: .3rem 1.2rem;
  text-decoration: none; color: var(--muted); font-size: .93rem; }
.ax-filters a:last-child { margin-inline-start: auto; }
.ax-filters a[aria-current] { box-shadow: inset 0 -3px var(--selected); background: var(--chosen); color: var(--selected); }
.ax-filters b { font-size: 1.2rem; }
.ax-filters [data-choice=down] b, [data-direction=down] { --change: var(--selected); }
.ax-filters [data-choice=up] b, [data-direction=up] { --change: var(--link); }
.ax-filters b { color: var(--change,var(--title)); }
.public-page .ax-guide { font-size: .88rem; color: var(--muted); max-width: none; margin: .7rem 0; }
.ax-list { background: var(--sheet); border: 1px solid var(--line); }
.ax-list li { border-top: 1px solid var(--line); }
.ax-row { display: grid; grid-template-columns: minmax(0,1.15fr) 12rem minmax(0,1fr) 7rem 1rem;
  gap: .8rem; align-items: center; padding: .6rem 1.1rem; min-height: 48px;
  text-align: right; color: var(--ink); font-size: .93rem; text-decoration: none; }
.ax-row > :first-child { text-align: left; }
.ax-row .ax-scale { display: flex; justify-content: space-between; min-width: 0; }
.ax-row line { stroke: var(--control-line); }
.ax-row :is(rect,path) { fill: var(--change,var(--muted)); }
.ax-name { font-weight: 600; color: var(--title); }
.ax-values { color: var(--muted); }
.ax-values strong { color: var(--ink); font-weight: 500; }
.ax-values > span, .ax-values strong { display: inline-block; min-width: 5rem; text-align: right; }
.ax-values > span { text-align: left; }
.ax-delta { color: var(--change,var(--muted)); font-weight: 650; }
.ax-delta small { font-weight: 500; }
.ax-peer { font-size: .83rem; text-align: left; color: var(--change); grid-column: 1 / -1; grid-row: 2; }
.ax-row:has(.ax-peer) { row-gap: 0; }
.ax-mark { color: var(--selected); margin-left: .4rem; white-space: nowrap; }
.ax-open { font-size: 1.25rem; line-height: 1; color: var(--link); }
.ax-header { font-weight: 500; min-height: 38px; font-size: .86rem; background: var(--soft); color: var(--muted); }
.ax-header > :nth-child(2) { text-align: center; }
.ax-empty { padding: 1rem; }
.ax-date a:hover, .ax-filters a:hover, a.ax-row:is(:target,:hover,:focus-visible) { background: var(--soft); }
a.ax-row:is(:target,:hover,:focus-visible) .ax-name { text-decoration: underline; }
a.ax-row:target { box-shadow: inset 4px 0 var(--selected); }
@media(max-width: 58rem) {
  .ax-row { grid-template-columns: minmax(0,1fr) 10rem minmax(0,.75fr) 6.1rem .6rem;
    font-size: .85rem; padding-inline: .8rem; gap: .6rem; }
  .ax-values > span,.ax-values strong { min-width: 4.1rem; }
}
@media(max-width: 46rem) {
  .ax-controls { display: grid; grid-template-columns: 1fr; }
  .ax-date { justify-content: space-between; }
  .ax-controls .public-actions { flex: 1; }
  .ax-controls .public-actions .action-link { flex: 1 1 auto; justify-content: center; }
  .ax-filters { margin-top: .9rem; }
  .ax-filters a { flex: 1 0 auto; flex-direction: column; padding: .35rem 0; gap: 0; font-size: .8rem; }
  .ax-filters b { font-size: 1.03rem; }
  .public-page .ax-guide { font-size: .8rem; }
  .ax-header { display: none; }
  .ax-list li:first-child { border-top: 0; }
  .ax-row { grid-template-columns: minmax(0,1fr) 6.1rem .6rem; gap: .18rem .4rem;
    padding: .7rem .8rem; grid-template-areas: 'name delta open' 'values bar open'; }
  .ax-name { grid-area: name; }
  .ax-values { grid-area: values; font-size: .83rem; text-align: left; }
  .ax-values > span,.ax-values strong { min-width: 0; }
  .ax-delta { grid-area: delta; }
  .ax-row .ax-scale { grid-area: bar; height: 21px; }
  .ax-row .ax-peer { grid-area: peer; font-size: .79rem; padding-top: .15rem; }
  .ax-row:has(.ax-peer) { grid-template-areas: 'name delta open' 'values bar open' 'peer peer open'; }
  .ax-open { grid-area: open; }
}
@media(max-width: 23rem) {
  .ax-row { padding-inline: .5rem; grid-template-columns: minmax(0,1fr) 5.25rem .45rem; font-size: .81rem; }
  .ax-values { font-size: .77rem; }
  .ax-date summary { font-size: .91rem; }
}
`;
