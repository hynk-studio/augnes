export const listStyle=`
.aw-follow h1:has(+.al-link) { display:inline; margin-right:1rem; }
.aw-follow .al-link { display:inline-flex; align-items:center; min-height:44px; vertical-align:.17rem; font-size:.94rem; font-weight:600; }
.aw-list { font-variant-numeric:tabular-nums; }
.aw-list [hidden] { display:none !important; }
.aw-list :is(a,button) { display:inline-flex; align-items:center; min-height:44px; }
.aw-list h1:has(+.al-actions) { display:inline-flex; align-items:center; min-height:44px; }
.al-actions, .al-device, .al-window, .al-review, .al-caption, .al-pair nav {
  display:flex; align-items:center; gap:0 1rem; flex-wrap:wrap; justify-content:space-between; }
.al-actions { float:right; font-size:.91rem; }
.aw-list .al-actions .al-save { font:inherit; color:var(--sheet); background:var(--link); border:1px solid var(--link);
  padding:.4rem .9rem; font-weight:600; cursor:pointer; }
.aw-list .al-actions .al-save:hover { text-decoration:underline; }
.al-device { clear:both; justify-content:end; font-size:.84rem; color:var(--muted); }
.aw-list .al-clear { font:inherit; color:var(--link); background:none; text-decoration:underline; border:0; padding:0; cursor:pointer; }
.al-device .al-manual { width:100%; }
.al-device .al-message:empty { display:none; }
.al-device .al-message:not(:empty) { flex-basis:100%; text-align:end; }
.al-options { display:grid; grid-template-columns:auto auto 1fr; gap:.5rem; margin:.8rem 0; align-items:start; }
.al-options .aw-toolbar { justify-content:end; }
.al-options details:not([open]) > :not(summary) { display:none; }
.al-options details { margin:0; border:none; }
.al-options summary { background:var(--sheet); border:1px solid var(--control-line); font-weight:600; font-size:.94rem;
  color:var(--link); min-height:44px; line-height:1.4; width:100%; list-style-position:inside; text-align:center; }
.al-options details > summary { padding:.6rem .85rem; }
.al-options details[open] summary { background:var(--soft); }
.al-options summary b { margin-left:.4rem; color:var(--selected); }
.al-options:has(#choose[open]) { grid-template-columns:auto 1fr; }
.al-options #choose[open] { grid-column:1/-1; }
.al-options #choose[open] summary { text-align:left; }
.al-edit { border:1px solid var(--line); border-top:0; padding:.45rem .8rem; background:var(--sheet); font-size:.91rem; }
.al-edit p { margin:.25rem 0 .6rem; color:var(--muted); }
.al-edit nav { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:1px; background:var(--line); border:1px solid var(--line); }
.al-edit nav > * { display:flex; min-height:44px; align-items:center; gap:.35rem; background:var(--sheet);
  text-decoration:none; padding:.42rem .55rem; color:var(--ink); }
.al-edit nav > :is([aria-current],[aria-disabled]) { color:var(--selected); background:var(--chosen); font-weight:600; }
.al-edit nav > a:hover { text-decoration:underline; }
.al-edit > a { font-weight:600; }
.al-month { position:relative; }
.al-month nav { position:absolute; z-index:3; width:100%; background:var(--sheet); border:1px solid var(--control-line); }
.al-month a { width:100%; justify-content:center; text-decoration:none; }
.al-month a[aria-current] { color:var(--selected); background:var(--chosen); font-weight:600; }
.al-month a:hover { text-decoration:underline; }
.al-recap, .al-board, .al-pair { background:var(--sheet); border:1px solid var(--line); }
.al-window { padding:0 1rem; min-height:44px; color:var(--muted); font-size:.91rem; }
.al-window strong { color:var(--title); font-size:1.04rem; }
.al-counts { display:grid; grid-template-columns:repeat(5,1fr); border-top:1px solid var(--line); }
.al-counts div { display:flex; align-items:center; justify-content:center; gap:0 .9rem; color:var(--muted); padding:.65rem 0; font-size:.92rem; }
.al-counts div + div { border-left:1px solid var(--line); }
.al-counts b { color:var(--title); font-size:1.46rem; }
.al-counts div:first-child b { color:var(--link); }
.al-counts div:nth-child(4) b { color:var(--selected); }
.al-review:is([data-state=untracked],[data-state=current]):has(.al-resume:not([hidden])) > span { display:none; }
.al-review .al-check { margin-left:auto; }
.al-review { color:var(--muted); font-size:.87rem; }
.aw-list [data-state=corrected] { color:var(--selected); font-weight:600; }
.al-caption { background:var(--soft); border-bottom:1px solid var(--line); padding:0 1rem; font-size:.88rem;
  position:sticky; top:0; z-index:1; }
.al-row { padding:.9rem 1.1rem 0; scroll-margin-top:3rem; }
.al-row + .al-row { border-top:1px solid var(--line); }
.al-row:target,.al-row:focus-within { background:var(--surface); box-shadow:inset 4px 0 var(--selected); }
.al-grid { display:grid; grid-template-columns:1.45fr repeat(3,minmax(0,1fr)); gap:.7rem; align-items:center; }
.al-title h2 { font-size:1.1rem; line-height:1.35; margin:0 0 .25rem; }
.al-title span { font-size:.88rem; color:var(--selected); }
.al-product { font-size:.89rem; text-align:right; }
.al-product span { color:var(--muted); white-space:nowrap; }
.al-product > span { font-size:.81rem; }
.al-product .as-plot { max-width:4.5rem; margin:.18rem 0 .18rem auto; }
.al-product b { font-size:1rem; }
.al-row .al-more { margin:0; border:0; }
.al-row .al-more summary { font-size:.87rem; width:100%; list-style-position:inside; color:var(--link); }
.al-proof { background:var(--soft); padding:.3rem 1rem; margin-bottom:1rem; font-size:.9rem; }
.al-proof > a { margin-right:1rem; }
.al-update { display:grid; grid-template-columns:9rem 1fr; gap:.5rem; align-items:baseline; border-bottom:1px solid var(--line); }
.al-update dl { margin:.6rem 0; display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:.65rem; }
.al-update dd { margin:0; }
.al-update dt { font-weight:600; color:var(--title); }
.al-pair { padding:.8rem 1rem; margin-top:.7rem; }
.al-pair h2 { margin:0; font-size:1.05rem; }
.al-pair nav { justify-content:start; }
.al-pair code { word-break:break-all; }
@media(max-width:55rem){
  .al-product div span { display:block; }
  .al-edit nav { grid-template-columns:repeat(3,minmax(0,1fr)); }
}
@media(max-width:43rem){
  .al-options,.al-options:has(#choose[open]) { grid-template-columns:1fr 1fr; gap:.35rem; margin:.45rem 0; }
  .al-options .aw-toolbar,.al-options:has(#choose[open]) .al-month { grid-column:1/-1; }
  .al-bases, .al-bases a { flex:1; justify-content:center; }
  .al-bases a { flex-basis:auto; }
  .al-edit nav { grid-template-columns:repeat(2,minmax(0,1fr)); }
  .al-counts div { flex-direction:column; font-size:.82rem; padding:.25rem 0; }
  .al-counts b { font-size:1.1rem; }
  .al-grid { grid-template-columns:repeat(3,minmax(0,1fr)); gap:.45rem .12rem; }
  .al-title { grid-column:1/-1; }
  .al-title h2 { font-size:1rem; margin:0; }
  .al-title span, .al-product { font-size:.82rem; }
  .al-product[data-key=api] { text-align:start; }
  .al-product[data-key=code] { text-align:center; }
  .al-product b { font-size:.91rem; }
  .al-product[data-key=api] .as-plot { margin-left:0; }
  .al-product[data-key=code] .as-plot { margin-inline:auto; }
  .al-update { display:block; padding-block:.25rem; }
  .al-update dl { margin:0 0 .5rem; grid-template-columns:1fr; }
  .al-update dl div { display:grid; grid-template-columns:4.35rem 1fr; gap:.3rem; }
  .al-row { padding:.6rem .75rem 0; }
  .al-proof { font-size:.84rem; padding:.25rem .6rem; }
  .al-actions,.al-review,.al-caption,.al-window,.al-window strong,.al-device,.al-options summary { font-size:.83rem; gap:0 .65rem; }
  .al-caption,.al-window { padding-inline:.65rem; }
  .aw-list > nav:first-child { margin-bottom:.45rem; }
  .al-edit { font-size:.82rem; padding:.35rem; }
}
@media(max-width:23rem){
  .aw-list h1:has(+.al-actions) { font-size:1.35rem; }
  .al-options details > summary,.aw-list .al-save { padding-inline:.35rem; }
  .aw-list .al-actions .al-save { padding-inline:.55rem; }
  .al-edit nav > * { padding:.35rem; }
  .al-row { padding:.4rem .56rem 0; }
  .al-options { margin:.27rem 0; }
  .al-product .as-plot { max-width:3.6rem; margin-block:.1rem; }
  .al-device { font-size:.76rem; }
  .al-counts div { padding-block:.14rem; }

  .al-review,.al-window,.al-window strong,.al-actions,.al-caption,.al-product,.al-product > span,.al-counts div { font-size:.75rem; }
  .al-caption,.al-window { padding-inline:.45rem; }
  .al-actions,.al-review,.al-window { gap:0 .4rem; }
  .al-grid { gap:.25rem .1rem; }
  .al-options .al-bases a { font-size:.82rem; }
}
.au-review,.au-next,.au-heading,.au-jump { display:flex; justify-content:space-between; gap:0 .6rem;
  flex-wrap:wrap; align-items:center; }
.au-context,.au-review,.au-next,.au-note { color:var(--muted); font-size:.91rem; }
.au-review { margin:.3rem 0 .6rem; }
.au-jump { justify-content:start; gap:.4rem; margin-bottom:.7rem; }
.au-jump a { justify-content:center; background:var(--soft); min-width:3.5rem; border:1px solid var(--line); }
.aw-list > .au-month { padding-block-start:0; margin-block-start:0; }
.au-month,.au-empty { border:1px solid var(--line); background:var(--sheet); margin:0 0 .8rem; }
.au-month:target { outline:2px solid var(--link); }
.au-heading,.au-note { background:var(--soft); padding:0 1rem .6rem; }
.au-heading { padding-top:.8rem; padding-bottom:.15rem; }
.au-heading strong { color:var(--selected); font-size:.92rem; }
.au-empty { padding:1rem; }
.aw-list :is(.au-heading,.au-empty) h2 { font-size:1.15rem; margin:0; }
.au-item { display:grid; align-items:center; padding:.4rem 1rem .75rem; gap:.5rem;
  grid-template-columns:2.8fr repeat(3,minmax(0,1fr)); border-top:1px solid var(--line); }
.au-item:focus-within { box-shadow:inset 4px 0 var(--link); }
.au-item h3 { margin:0; font-size:1.03rem; }
.au-signals { display:flex; color:var(--muted); flex-wrap:wrap; gap:.2rem .8rem; font-size:.86rem; }
.au-move { text-align:right; }
.au-move span,.au-move b[data-dir=none] { display:block; color:var(--muted); font-size:.82rem; }
.au-move b { font-size:1.1rem; }
.au-move b[data-dir=up] { color:var(--link); }
.au-move b[data-dir=down] { color:var(--selected); }
.au-next a { font-weight:600; }
@media(max-width:43rem) {
  .au-heading,.au-note,.au-item { padding-inline:.74rem; }
  .au-item { grid-template-columns:repeat(3,minmax(0,1fr)); gap:.55rem .1rem; padding-top:.15rem; }
  .au-item > div:first-child { grid-column:1/-1; }
  .au-context,.au-review,.au-next,.au-signals,.au-note { font-size:.83rem; }
  .au-move[data-key=api] { text-align:left; }
  .au-move[data-key=code] { text-align:center; }
  .au-move span { font-size:.77rem; }
  .au-move b { font-size:1rem; }
  .aw-list .al-caption { font-size:.79rem; gap:0 .4rem; }
}
`;
