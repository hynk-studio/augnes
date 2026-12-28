export const highlightStyle=`
.ah-link { display: inline-flex; align-items: center; min-height: 44px; font-weight: 600; }
.ah-controls, .ah-guide, .ah-caption, .ah-proof nav, .ah-filters, .ah-filters a {
  display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap;
}
.ah-controls { margin: .7rem 0; gap: .55rem; }
.ah-bases .action-link { min-height: 44px; }
.ah-picks { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); margin: 1.2rem 0;
  background: var(--line); gap: 1px; border: 1px solid var(--line); }
.ah-picks a { min-height: 44px; display: flex; flex-direction: column; gap: .25rem; padding: .85rem 1.15rem;
  font-size: 1.05rem; text-decoration: none; background: var(--sheet); }
.ah-picks span { font-size: .82rem; color: var(--muted); }
.ah-picks a:hover strong, .ah-filters a:hover { text-decoration: underline; }
.ah-picks a:hover, .ah-filters a:hover { background: var(--soft); }
.ah-filters { flex-wrap: nowrap; justify-content: flex-start; border-bottom: 1px solid var(--line); }
.ah-filters a { min-height: 48px; padding: .4rem 1rem; gap: .7rem; color: var(--muted); font-size: .92rem; text-decoration: none; }
.ah-filters a:last-child { margin-inline-start: auto; }
.ah-filters b { font-size: 1.18rem; }
.ah-filters a[aria-current] { color: var(--selected); box-shadow: inset 0 -3px currentColor; background: var(--chosen); }
.ah-guide, .ah-caption { color: var(--muted); gap: 0 .5rem; font-size: .88rem; }
.ah-guide a, .ah-proof a, .aw-highlights #methods a, .ah-results p a { min-height: 44px; display: inline-flex; align-items: center; }
.ah-caption { padding: .5rem .85rem; background: var(--soft); border-bottom: 1px solid var(--line); position: sticky; top: 0; z-index: 1; }
.ah-caption span { color: var(--selected); }
.ah-results { background: var(--sheet); border: 1px solid var(--line); }
.ah-results > p { padding: .55rem 1rem; }
.ah-row { position: relative; padding: .8rem 1.1rem 0; scroll-margin-top: 4.6rem; }
.ah-row + .ah-row { border-top: 1px solid var(--line); }
.ah-row:target, .ah-row:focus-within { background: var(--surface); box-shadow: inset 4px 0 var(--selected); }
.ah-grid { display: grid; grid-template-columns: minmax(0,1.55fr) repeat(3,minmax(0,1fr)); gap: 1rem; align-items: center; }
.ah-topic h2 { font-size: 1.08rem; margin: 0 0 .25rem; line-height: 1.35; }
.ah-topic div { font-size: .9rem; color: var(--ink); }
.ah-cell { display: grid; grid-template-columns: 1fr auto; align-items: center; column-gap: .5rem; font-size: .93rem; }
.ah-cell svg { grid-row: 2/4; width: 100%; max-width: 4rem; justify-self: end; }
.ah-cell line { stroke: currentColor; stroke-width: 1.65; }
.ah-cell circle { fill: currentColor; }
.ah-name { text-align: right; color: var(--muted); font-size: .83rem; grid-column: 1/-1; }
.ah-before, .ah-now { min-width: 4.4rem; text-align: right; white-space: nowrap; }
.ah-now { font-weight: 700; }
.aw-highlights .ah-more { border: none; margin: 0; }
.aw-highlights .ah-more summary { color: var(--link); font-size: .85rem; line-height: 1.5;
  width: 100%; min-height: 44px; list-style-position: inside; padding: .65rem 0; }
.ah-more summary strong { margin-left: .9rem; color: var(--selected); font-weight: 500; }
.ah-proof { padding: .3rem .9rem .55rem; background: var(--soft); font-size: .92rem; margin-bottom: .85rem; }
.ah-proof nav { justify-content: start; gap: 0 1.6rem; }
.ah-proof p { margin: .45rem 0; }
@media(max-width: 54rem) {
  .ah-cell svg { display: none; }
  .ah-grid { grid-template-columns: minmax(0,1fr) repeat(3,6rem); gap: .65rem; }
  .ah-cell { grid-template-columns: 1fr; }
  .ah-filters a { padding-inline: .7rem; font-size: .87rem; }
  .ah-picks a { font-size: .94rem; padding: .65rem .8rem; }
}
@media(max-width: 46rem) {
  .ax-controls:has(.ah-link) .aw-toolbar { grid-column: 1/-1; }
  .ax-controls:has(.ah-link) .at-enter { order: 0; justify-self: end; }
  .ax-controls:has(.ah-link) { grid-template-columns: 1fr 1fr; column-gap: .35rem; }
  .ax-controls .ah-link { justify-self: start; font-size: .85rem; }
  .ah-filters a { flex: 1 1 auto; flex-direction: column; justify-content: center; gap: 0;
    font-size: .82rem; padding: .35rem .1rem; }
  .ah-filters b { font-size: 1.01rem; }
  .ah-guide { display: grid; grid-template-columns: 1fr auto; }
  .ah-caption, .ah-guide { font-size: .82rem; }
  .ah-controls .ah-bases a { padding-inline: .65rem; }
}
@media(max-width: 40rem) {
  .aw-highlights > nav:first-child { margin-bottom: .8rem; }
  .ah-controls { display: grid; grid-template-columns: 1fr; gap: .4rem; margin: .5rem 0; }
  .ah-month { justify-content: space-between; }
  .ah-bases, .ah-bases a { flex: 1; justify-content: center; }
  .ah-bases a { flex-basis: auto; font-size: .88rem; }
  .ah-picks { margin: .5rem 0; }
  .ah-picks a { font-size: .82rem; padding: .35rem .45rem .48rem; gap: .1rem; line-height: 1.4; }
  .ah-picks span, .ah-caption, .ah-name, .ah-guide { font-size: .78rem; }
  .ah-caption { padding: .34rem .65rem; }
  .ah-grid { grid-template-columns: repeat(3,minmax(0,1fr)); gap: .45rem .15rem; }
  .ah-topic { grid-column: 1/-1; }
  .ah-topic h2 { font-size: .99rem; margin: 0 0 .15rem; }
  .ah-topic div, .ah-proof, .ah-cell { font-size: .85rem; }
  .ah-cell > span { text-align: left; }
  .ah-cell[data-key=code] > span { text-align: center; }
  .ah-cell[data-key=chat] > span { text-align: right; }
  .ah-row { padding: .65rem .75rem 0; }
  .ah-more summary strong { margin-left: .6rem; }
  .ah-proof { padding-inline: .65rem; }
  .ah-proof nav { column-gap: .7rem; }
  .as-info:has(.ah-link) { gap: 0 .75rem; }
  .as-info:has(.ah-link) details { margin-right: 0; }
}
@media(max-width: 23rem) {
  .aw-highlights > nav:first-child { margin-bottom: .5rem; gap: .45rem; }
  .ah-filters a, .ah-picks a, .ah-guide, .ah-name, .ah-caption, .ah-picks span { font-size: .75rem; }
  .ah-controls .ah-bases a { padding-inline: .35rem; }
  .ah-picks a { padding: .32rem .25rem; gap: .1rem; line-height: 1.31; }
  .ah-controls, .ah-picks { margin-block: .34rem; }
  .ah-guide { display: flex; }
  .ah-guide span { max-width: 70%; }
  .ah-guide a { font-size: .74rem; }
  .ah-filters a { line-height: 1.3; }
  .aw-highlights .ah-topic h2 { font-size: .92rem; }
  .ah-row { padding: .55rem .6rem 0; }
  .ah-more summary strong, .ah-cell, .ah-topic div { font-size: .81rem; }
}
@media(max-width: 27rem) {
  .as-info:has(.ah-link) { justify-content: space-between; gap: 0 .25rem; }
  .as-info:has(.ah-link) .as-long { display: none; }
}
`;
