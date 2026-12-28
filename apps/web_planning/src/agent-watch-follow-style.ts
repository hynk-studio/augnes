export const followStyle=`
.aw-highlights h1:has(+.af-link) { display: inline; margin-inline-end: .8rem; }
.aw-highlights .af-link { display: inline-flex; align-items: center; min-height: 44px;
  font-weight: 600; font-size: .94rem; vertical-align: .2rem; }
.aw-follow { font-variant-numeric: tabular-nums; }
.af-recap { background: var(--sheet); border: 1px solid var(--line); margin: 1rem 0 .75rem;
  padding: .35rem 1rem 1rem; font-size: .98rem; }
.af-stats, .af-filters, .af-filters a, .af-guide, .af-proof nav, .af-alt {
  display: flex; align-items: center; justify-content: space-between;
}
.af-stats { flex-wrap: wrap; gap: 0 .9rem; margin-bottom: .25rem; }
.af-stats a, .af-guide a, .af-proof a, .af-list p a, .aw-follow #methods a {
  display: inline-flex; align-items: center; min-height: 44px;
}
.af-stats a { font-weight: 650; gap: .22rem; }
.af-stats > span { display: inline-flex; gap: .6rem; align-items: center; color: var(--muted); }
.af-stats b { font-size: 1.35rem; color: var(--title); }
.af-stats > span:first-of-type b { color: var(--link); }
.af-stats > span:nth-of-type(2) b { color: var(--selected); }
.af-recap svg { display: block; fill:var(--line); }
.af-recap rect:nth-child(2) { fill: var(--link); }
.af-recap rect:last-child { fill: var(--selected); }
.af-filters { justify-content: start; border-bottom: 1px solid var(--line); }
.af-filters a { min-width: 44px; min-height: 48px; padding: .4rem 1.2rem; gap: .65rem; color: var(--muted);
  font-size: .95rem; justify-content: center; text-decoration: none; }
.af-filters a:hover { background:var(--soft); text-decoration: underline; }
.af-filters [aria-current] { color:var(--selected); background:var(--chosen); box-shadow: inset 0 -3px currentColor; }
.af-filters b { font-size: 1.17rem; }
.af-guide { gap: .5rem; font-size: .88rem; color:var(--muted); }
.af-guide a { flex: 0 0 auto; }
.af-list { background: var(--sheet); border: 1px solid var(--line); }
.af-list > p { margin-inline: 1rem; }
.af-caption { background: var(--soft); padding: .48rem 1rem; border-bottom: 1px solid var(--line);
  position: sticky; top: 0; z-index: 1; font-size: .89rem; font-weight: 600; }
.af-row { padding: .9rem 1.1rem 0; scroll-margin-top: 3rem; }
.af-row + .af-row { border-top: 1px solid var(--line); }
.af-row:target, .af-row:focus-within { background: var(--surface); box-shadow: inset 4px 0 var(--selected); }
.af-grid { display: grid; align-items: center; grid-template-columns: minmax(0,1.6fr) repeat(3,minmax(0,1fr)); gap: 1rem; }
.af-title h2 { font-size: 1.08rem; line-height: 1.35; margin: 0 0 .24rem; }
.af-title div { color: var(--muted); font-size: .91rem; }
.af-product { display: grid; text-align: end; grid-template-columns: 1fr auto; align-items: center; gap: 0 .5rem; }
.af-product > span, .af-product small { color:var(--muted); grid-column: 2; font-size: .81rem; }
.af-product svg { grid-column: 1; grid-row: 1/4; justify-self: end; max-width: 5.6rem; }
.af-product b { font-size: 1rem; white-space: nowrap; }
.af-product small strong { color: var(--selected); }
.aw-follow .af-more { border: none; margin: 0; }
.aw-follow .af-more summary { min-height: 44px; width: 100%; padding: .7rem 0; font-size: .85rem; color: var(--link);
  list-style-position: inside; }
.af-more summary > span:last-child { margin-inline-start: .9rem; color: var(--selected); }
.af-proof { background: var(--soft); padding: 1rem 1.2rem .6rem; font-size: .92rem; margin-bottom: .9rem; }
.af-proof h3 { margin: 0 0 .55rem; font-size: .97rem; letter-spacing: -.015em; }
.af-pair { display: grid; grid-template-columns: 1fr 1fr; gap: .85rem 2.6rem; margin-bottom: 1.25rem; }
.af-pair ul { padding: 0; list-style: none; margin: 0; }
.af-pair li { display: flex; justify-content: space-between; gap: 0 .5rem; padding-block: .2rem; }
.af-pair b { text-align: end; color: var(--title); }
.af-proof table { border-collapse: collapse; width: 100%; font-size: .88rem; }
.af-proof thead th { white-space: nowrap; }
.af-proof tbody th { overflow-wrap: normal; }
.af-proof :is(td,th) { padding: .4rem; border-bottom: 1px solid var(--line); text-align: end; }
.af-proof :is(td,th):first-child { text-align: start; padding-left: 0; }
.af-proof p { font-size: .85rem; margin: .45rem 0; color: var(--muted); }
.af-proof nav, .af-alt { flex-wrap: wrap; gap: 0 1.25rem; justify-content: start; }
.af-alt { border-top: 1px solid var(--line); font-size: .87rem; }
@media(max-width: 58rem){
  .af-grid { gap: .6rem; }
  .af-product { grid-template-columns: 1fr; }
  .af-product > span, .af-product small { grid-column: 1; }
  .af-product svg { grid-row: 2; width: 4.6rem; margin-block: .25rem; }
  .af-filters a { padding-inline: .75rem; flex: 1; }
}
@media(max-width: 46rem){
  .af-filters a { flex-direction: column; gap: 0; font-size: .82rem; padding: .3rem .1rem; }
  .af-filters b { font-size: 1.02rem; }
  .af-stats { font-size: .88rem; }
  .af-stats b { font-size: 1.15rem; }
  .af-pair { grid-template-columns: 1fr; }
}
@media(max-width: 40rem){
  .aw-highlights h1:has(+.af-link) { margin-inline-end: .4rem; }
  .aw-highlights .af-link { font-size: .82rem; }
  .aw-follow > nav:first-child { margin-bottom: .5rem; }
  .af-recap { margin: .5rem 0; padding: 0 .7rem .62rem; font-size: .85rem; }
  .af-stats { font-size: .8rem; margin-bottom: .4rem; gap: 0 .5rem; }
  .af-stats > * { flex-direction: column; justify-content: center; line-height: 1.4; }
  .af-stats > span, .af-stats a { gap: .15rem; }
  .af-stats a { padding-top: .2rem; }
  .af-guide { font-size: .79rem; line-height: 1.35; }
  .af-caption { padding: .35rem .68rem; font-size: .8rem; }
  .af-row { padding: .65rem .75rem 0; }
  .af-grid { grid-template-columns: repeat(3,minmax(0,1fr)); gap: .5rem .2rem; }
  .af-title { grid-column: 1/-1; }
  .af-title h2 { font-size: .98rem; margin-bottom: .12rem; }
  .af-title div { font-size: .82rem; }
  .af-product[data-key=api] { text-align: start; }
  .af-product[data-key=code] { text-align: center; }
  .af-product[data-key=api] svg { justify-self: start; }
  .af-product[data-key=code] svg { justify-self: center; }
  .af-product svg { width: 4.25rem; }
  .af-product b { font-size: .9rem; }
  .af-product small, .af-product > span { font-size: .77rem; }
  .af-more summary > span:last-child { margin-inline-start: .45rem; }
  .aw-follow .af-more summary { font-size: .8rem; }
  .af-proof { padding: .8rem .7rem; font-size: .84rem; }
  .af-proof table { font-size: .8rem; }
  .af-proof :is(td,th) { padding: .32rem .15rem; }
  .af-proof nav, .af-alt { gap: .15rem .8rem; }
}
@media(max-width: 23rem){
  .aw-highlights .af-link { font-size: .77rem; }
  .aw-highlights h1:has(+.af-link) { font-size: 1.28rem; }
  .af-stats { font-size: .75rem; gap: 0 .2rem; margin-bottom: .2rem; }
  .af-recap { margin: .32rem 0; padding: 0 .5rem .4rem; }
  .af-filters a { padding-block: .12rem; line-height: 1.35; }
  .af-stats b { font-size: 1rem; }
  .af-title div,.af-guide,.af-filters a,.af-product > span,.af-product small,.aw-follow .af-more summary { font-size: .75rem; }
  .af-row { padding: .45rem .55rem 0; }
  .af-product svg { width: 3.6rem; }
  .af-grid { gap: .25rem .1rem; }
  .af-proof { padding: .6rem .46rem; }
  .af-proof table { font-size: .76rem; }
}
`;
