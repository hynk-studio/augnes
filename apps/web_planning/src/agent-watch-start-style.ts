export const startStyle = `
.az { font-variant-numeric: tabular-nums; --pad:clamp(.85rem,2vw,1.55rem); }
.az .az-tag { margin:0; font-size:.9rem; font-weight:650; color:var(--selected); }
.az-line, .az-actions, .az-counts { display:flex; align-items:center; flex-wrap:wrap; gap:.25rem 1.25rem; }
.az-line { gap:0 .8rem; margin-bottom:.4rem; font-size:.91rem; }
.az-line .az-tag { margin-right:auto; }
.az #model-access { scroll-margin-top:1rem; }
.az-search { display:flex; flex-wrap:wrap; gap:.4rem .8rem; align-items:center; color:var(--muted); font-size:.9rem; padding:.5rem 0; }
.az-search input { padding:.55rem; font:inherit; color:var(--ink); background:var(--sheet); border:1px solid var(--control-line); min-height:44px; max-width:100%; }
.aw-reading .al-baseline { font-size:.88rem; margin:.55rem 0; color:var(--muted); }
.aw-reading :is(#citation,#fixed-url)::selection { background:var(--ink); color:var(--sheet); }
.az-line a:not([hidden]), .az-actions a, .az-counts a, .az-note>a, .az>a.hint { display:inline-flex; min-height:44px; align-items:center; }
.az .az-lead { color:var(--muted); margin:.55rem 0 1.15rem; }
.az-box,.az-models { display:block; border:1px solid var(--line); background:var(--sheet); padding:var(--pad); }
.az-cells { display:grid; grid-template-columns:repeat(20,minmax(0,1fr)); gap:clamp(2px,.35vw,5px); }
.az-cells i { background:var(--change,var(--muted)); height:clamp(1rem,2vw,1.55rem); }
.az-counts { margin:.2rem 0; }
.az-counts a { gap:.5rem; color:var(--muted); text-decoration:none; font-size:.93rem; }
.az-counts b,.az-move b { color:var(--change,var(--title)); font-family:var(--heading); font-size:1.3rem; }
.az-counts a:last-child { margin-left:auto; color:var(--link); font-weight:bold; text-decoration:underline; }
.az-movers { display:flex; flex-wrap:wrap; border-top:1px solid var(--line); }
.az-move { flex:1; display:grid; grid-template-columns:1fr auto; gap:.2rem .6rem; align-items:baseline;
  padding:1rem var(--pad) 0 0; text-decoration:none; color:var(--muted); }
.az-move+.az-move { padding-inline:var(--pad) 0; border-left:1px solid var(--line); }
.az-move strong,.az-move small { grid-column:1/-1; }
.az-move strong,.az-models h2 { color:var(--link); font-size:1.18rem; }
.az-move b { font-size:1.22rem; }
.az a:hover strong,.az a:hover h2,.az-counts a:hover { text-decoration:underline; }
.az-actions { margin:.4rem 0 1rem; }
.az-actions details { padding:0; margin:0 auto 0 0; border:none; }
.az-actions details[open] { flex-basis:100%; }
.az-actions summary,.az-actions a { font-weight:600; }
.az-index { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,13rem),1fr)); }
.az-index a { padding:.35rem; border-bottom:1px solid var(--line); font-size:.9rem; }
.az-note { margin-block:1rem; border-left:3px solid var(--selected); padding-left:1rem; }
.az-note h2,.az-models h2 { margin:.28rem 0; font-size:1.2rem; }
.az-bases { display:flex; gap:.35rem 1rem; flex-wrap:wrap; }
.az-bases b { white-space:nowrap; }
.az-bases span { display:flex; gap:.2rem .5rem; flex-wrap:wrap; justify-content:space-between; }
.az-models { text-decoration:none; color:var(--ink); }
.az-quarter { display:grid; grid-template-columns:3rem minmax(1.5rem,1fr) 4.6rem 5rem; text-align:right; align-items:center; gap:1rem; min-height:40px; }
.az-quarter b { text-align:left; }
.az .hint { color:var(--muted); }
.az table { width:100%; border-collapse:collapse; }
.az :is(th,td) { text-align:right; border-bottom:1px solid var(--line); padding:.5rem; }
.az th:first-child { text-align:left; }
.az code { overflow-wrap:anywhere; }
.aw-reading #fixed-url { width:100%; font:inherit; padding:.55rem; }
.aw-reading [hidden] { display:none !important; }
@media(max-width:44rem){
 .az .az-tag,.az-line a { font-size:.82rem; }
 .az .az-lead { font-size:.92rem; margin:.4rem 0 .75rem; }
 .az-counts { gap:.25rem .8rem; justify-content:space-between; }
 .az-counts a { font-size:.84rem; gap:.25rem; }
 .az-counts b { font-size:1.05rem; }
 .az-movers { display:block; }
 .az-move,.az-move+.az-move { padding:.68rem 0 0; gap:.08rem .35rem; border-left:none; font-size:.9rem; }
 .az-move+.az-move { border-top:1px solid var(--line); margin-top:.65rem; }
 .az-move b,.az-move strong { font-size:1.05rem; }
 .az-move small { font-size:.8rem; }
 .az-actions { font-size:.91rem; gap:0 .75rem; margin-bottom:.6rem; }
 .az-actions summary { padding-inline:0; }
 .az-bases { display:grid; max-width:25rem; }
 .az-note { font-size:.92rem; margin-top:.65rem; }
 .az-note h2,.az-models h2 { font-size:1.08rem; }
 .az-quarter { grid-template-columns:2.5rem minmax(1.5rem,1fr) 3.5rem 4.1rem; gap:.5rem; font-size:.9rem; }
 .az table { font-size:.88rem; }
}
@media(max-width:23rem) {
 .az-actions,.az-counts { font-size:.82rem; gap:0 .65rem; }
 .az-counts a { font-size:.78rem; }
}
`;
