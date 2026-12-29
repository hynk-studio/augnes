export const startStyle = `
.aw-directory { font-variant-numeric:tabular-nums; }
.aw-directory>p { color:var(--muted); margin:.5rem 0 1.2rem; font-size:.98rem; }
.awq-jumps { display:none; }
.awq h2 { margin-block-start:1.5rem; }
.awq-series { color:var(--link); margin:.75rem auto 0; width:100%; max-width:32rem; }
.awq-series svg { display:block; width:100%; font-size:13px; font-weight:550; overflow:visible; }
.awq-series :is(div,figcaption),.awq-date { color:var(--muted); font-size:.81rem; }
.awq-series :is(div,figcaption) { display:flex; flex-wrap:wrap; justify-content:space-between; gap:.1rem .7rem; }
.awq-series figcaption { border-top:1px solid var(--line); margin-top:.35rem; padding-top:.35rem; color:var(--ink); }
.awq-topics { display:flex; flex-wrap:wrap; gap:.25rem 1.6rem; border-bottom:1px solid var(--line); padding-bottom:.75rem; }
.awq-topics a { display:flex; align-items:center; gap:.5rem; min-height:44px; }
.awq-topics b { font:600 1.6rem var(--heading); color:var(--change,var(--title)); }
.awq-secondary { margin-block:1.4rem; }
.awq-secondary>p { color:var(--muted); font-size:.94rem; margin-bottom:.5rem; font-weight:600; }
.az-box.awq-compare { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:1rem; align-items:center; }
.awq-compare strong { color:var(--title); font:600 clamp(1.25rem,2.2vw,1.55rem)/1.4 var(--heading); }
.awq-compare p { margin:.65rem 0 0; font-size:.94rem; }
.awq details summary { cursor:pointer; color:var(--link); padding:.8rem 0; font-weight:600; }
.awq .awq-gap { background:var(--chosen); }
.awq table { font-size:.88rem; }
@media(max-width:60rem) {
 .awq table thead { position:absolute; width:1px; height:1px; overflow:hidden; clip-path:inset(50%); }
 .awq :is(table,tbody,tr) { display:block; }
 .awq table tr { padding-block:.55rem; border-bottom:1px solid var(--control-line); }
 .awq table th,.awq table td { display:flex; justify-content:space-between; gap:.5rem; padding:.22rem; }
 .awq table td::before { content:attr(data-label); color:var(--muted); }
}
@media(max-width:48rem) {
 .awq-jumps { display:flex; flex-wrap:wrap; align-items:center; gap:0 .9rem; font-size:.92rem; }
 .awq-jumps a { display:inline-flex; align-items:center; min-height:44px; font-weight:600; }
 .az-box.awq-compare { grid-template-columns:minmax(0,1fr); gap:0; }
 .awq-topics { gap:.12rem .92rem; }
 .awq-topics b { font-size:1.3rem; }
}
.awd-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:1.25rem; }
.awd-item { --tone:var(--link); display:flex; flex-direction:column; padding:clamp(.9rem,2vw,1.4rem);
 border:1px solid var(--line); border-top:4px solid var(--tone); background:var(--sheet); min-width:0; }
.awd-item:only-child { grid-column:1/-1; }
.awd-item#model-access { --tone:var(--selected); }
.awd-meta { color:var(--tone); font-weight:600; font-size:.88rem; }
.aw-reading .awd-item h2 { margin:.25rem 0 0; font-size:clamp(1.12rem,2vw,1.36rem); line-height:1.35; }
.awd-change { display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:.12rem .5rem;
 margin:.7rem 0; font-weight:500; }
.awd-change small { display:block; font-size:.84rem; color:var(--muted); }
.awd-change strong { font:600 clamp(1.3rem,2.3vw,1.65rem)/1.4 var(--heading); color:var(--title); letter-spacing:-.025em; }
.awd-bar { display:grid; grid-template-columns:2.8rem minmax(2rem,1fr) auto 4.2rem; align-items:center; gap:.65rem;
 text-align:right; line-height:2rem; font-size:.93rem; }
.awd-bar span:first-child { text-align:left; }
.awd-bar svg { display:block; color:var(--tone); }
.awd-bar:first-child svg { opacity:.66; }
.awd-item p { font-size:.91rem; margin:.65rem 0; color:var(--muted); }
.awd-item .awd-basis { margin-bottom:0; padding:.5rem .7rem; color:var(--ink); background:var(--chosen); }
.awd-basis a { display:block; padding-block:.25rem; font-weight:600; }
.awd-item .awd-paused { color:var(--ink); padding:.4rem .7rem; background:var(--warning); margin-bottom:0; }
.awd-item details { margin:0; font-size:.9rem; }
.awd-item summary { cursor:pointer; padding-left:0; }
.awd-item ul { margin:.1rem 0 .9rem; padding-left:1.25rem; }
.awd-links { display:flex; align-items:center; gap:0 1.1rem; flex-wrap:wrap; margin-top:auto; border-top:1px solid var(--line); }
.awd-links a { display:inline-flex; align-items:center; min-height:44px; font-size:.94rem; font-weight:550; }
.awd-links a:first-child { font-weight:700; }
.aw-directory .az { border-top:1px solid var(--line); margin-top:1.5rem; padding-top:1rem; }
.aw-directory .az h2 { margin:0; }
@media(max-width:52rem) {
 .awd-grid { grid-template-columns:minmax(0,1fr); gap:1rem; }
 .awd-change { font-size:.95rem; margin:.42rem 0; }
 .awd-links { gap:0 .85rem; }
 .awd-links a { font-size:.9rem; }
}
@media(max-width:25rem) {
 .awd-bar { grid-template-columns:2.4rem minmax(1rem,1fr) auto 3.8rem; font-size:.86rem; gap:.38rem; }
 .awd-links { gap:0 .65rem; }
 .awd-links a { font-size:.83rem; }
 .awd-item p { font-size:.88rem; }
}
.az { font-variant-numeric: tabular-nums; --pad:clamp(.85rem,2vw,1.55rem); }
.az .az-tag { margin:0; font-size:.9rem; font-weight:650; color:var(--selected); }
.az-line, .az-actions, .az-counts { display:flex; align-items:center; flex-wrap:wrap; gap:.25rem 1.25rem; }
.az-line { gap:0 .8rem; margin-bottom:.4rem; font-size:.91rem; }
.az-line .az-tag { margin-right:auto; }
.aw-directory #model-access { scroll-margin-top:1rem; }
.az-search { display:flex; flex-wrap:wrap; gap:.4rem .8rem; align-items:center; color:var(--muted); font-size:.9rem; padding:.5rem 0; }
.az-search input { padding:.55rem; font:inherit; color:var(--ink); background:var(--sheet); border:1px solid var(--control-line); min-height:44px; max-width:100%; }
.aw-reading .al-baseline { font-size:.88rem; margin:.55rem 0; color:var(--muted); }
.aw-reading :is(#citation,#fixed-url)::selection { background:var(--ink); color:var(--sheet); }
.az-line a:not([hidden]), .az-actions a, .az-counts a, .az-note>a, .az>a.hint { display:inline-flex; min-height:44px; align-items:center; }
.az .az-lead { color:var(--muted); margin:.55rem 0 1.15rem; }
.az-box { display:block; border:1px solid var(--line); background:var(--sheet); padding:var(--pad); }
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
.az-move strong { color:var(--link); font-size:1.18rem; }
.az-move b { font-size:1.22rem; }
.az a:hover strong,.az-counts a:hover { text-decoration:underline; }
.az-actions { margin:.4rem 0 1rem; }
.az-actions details { padding:0; margin:0 auto 0 0; border:none; }
.az-actions details[open] { flex-basis:100%; }
.az-actions summary,.az-actions a { font-weight:600; }
.az-index { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,13rem),1fr)); }
.az-index a { padding:.35rem; border-bottom:1px solid var(--line); font-size:.9rem; }
.az-note { margin-block:1rem; border-left:3px solid var(--selected); padding-left:1rem; }
.az-note h2 { margin:.28rem 0; font-size:1.2rem; }
.az-bases { display:flex; gap:.35rem 1rem; flex-wrap:wrap; }
.az-bases b { white-space:nowrap; }
.az-bases span { display:flex; gap:.2rem .5rem; flex-wrap:wrap; justify-content:space-between; }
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
 .az-note h2 { font-size:1.08rem; }
 .az-quarter { grid-template-columns:2.5rem minmax(1.5rem,1fr) 3.5rem 4.1rem; gap:.5rem; font-size:.9rem; }
 .az table { font-size:.88rem; }
}
@media(max-width:23rem) {
 .az-actions,.az-counts { font-size:.82rem; gap:0 .65rem; }
 .az-counts a { font-size:.78rem; }
}
`;
