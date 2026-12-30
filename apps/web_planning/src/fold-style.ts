// The plate always uses the high-contrast desk palette, including in Light.
// A compact figure keeps the same numbers in a separate, legible line.
export const foldStyle = `
.fold-plate {
  --trace: #8ae2ed; --link: #bcb9ff; --selected: #ffc0dc; --muted: #c9cbe1;
  --line: #56576f; --focus: var(--trace);
  background: radial-gradient(#c1c4ff22 .7px, transparent .91px) 0 0 / 14px 14px, #262738;
  color: #f5f4ff; min-width: 0; overflow-wrap: anywhere;
}
.fold-drawing { display: block; width: 100%; height: auto; font-family: var(--mono); }
.fold-line {
  display: grid; grid-template-columns: minmax(0,1fr) minmax(0,3.6fr) minmax(0,1fr);
  gap: .6rem; align-items: center; container: fold / inline-size;
}
.fold-line > div { text-align: center; font: .82rem/1.4 var(--body); color: var(--muted); }
.fold-line b {
  display: block; font: 400 clamp(1.25rem,5.2cqi,2.15rem)/1.15 var(--mono);
  letter-spacing: -.055em; color: var(--link); margin-bottom: .2rem;
}
.fold-line > div:last-of-type b { color: var(--trace); }
.fold-line svg { max-height: 9rem; }
.fold-sum, .fold-sample .fold-join { display: none; }
@container fold (max-width: 32rem) {
  .fold-sample text { display: none; }
  .fold-sample .fold-join { display: block; }
  .fold-sum { display: block; grid-column: 1/-1; text-align: center; color: #dddff5; font: clamp(.72rem,3.75cqi,.86rem)/1.4 var(--mono); }
}
/* Saved work, returned files and the selected Chronicle reading. */
.fold-summary {
  display: flex; flex-wrap: wrap; gap: .4rem 1rem; margin-block: 1rem; padding-block: .68rem;
  color: var(--title); font: 550 .86rem/1.45 var(--body); border-block: 1px solid var(--line);
}
.record-pick .fold-mark { color: var(--observation); }
.record-pick .fold-prior { color: var(--desk-link); }
.record-pick :is(.fold-question,.fold-recorded) { color: var(--rose); }
.fold-flow { margin: .5rem 0 1rem; padding: .9rem; }
.fold-flow .fold-line { grid-template-columns: minmax(0,1fr) minmax(0,2fr) minmax(5rem,1fr); }
.fold-flow .fold-line b { font-size: clamp(1.1rem,4cqi,1.6rem); }
.fold-flow[data-step=gap] .fold-line > div:first-child b { color: var(--trace); }
.fold-flow[data-step=gap] .fold-line > div:last-child b { color: var(--selected); }
.fold-flow .fold-drawing { max-height: 7rem; }
.fold-flow .fold-line > div:last-child b { overflow-wrap: anywhere; }
@container fold (width < 25rem) {
  .fold-flow .fold-line > div { font-size: .74rem; }
  .fold-flow .fold-line > div:last-child b { font-size: .9rem; }
}
@media (forced-colors: active) {
  .fold-plate { border: 1px solid CanvasText; }
  .fold-plate .fold-drawing, .fold-plate .fold-drawing path { stroke: CanvasText; }
  .fold-plate .fold-drawing :is(text,circle) { fill: CanvasText; stroke: none; }
}
`;

export const publicFoldStyle = `
/* A single link for the measurement example, above the two entry routes. */
.fold-cover {
  display: block; padding: 1rem clamp(1rem,2vw,1.9rem) .9rem;
  text-decoration: none; color: #f5f4ff;
}
.fold-cover:hover { background-color: #303148; }
.fold-cover > :is(:first-child,:last-child) {
  display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: .25rem .75rem;
}
.fold-cover > div:first-child span { font: .76rem/1.3 var(--mono); color: var(--muted); }
.fold-cover > div:last-child { font-size: .83rem; color: var(--muted); margin-top: .25rem; }
.fold-cover .fold-line { grid-template-columns: minmax(3rem,1fr) minmax(0,4.6fr) minmax(3rem,1fr); }
.fold-cover .fold-line b { font-size: clamp(1.65rem,7.4cqi,3rem); }
.fold-cover .fold-line > div { font-size: .9rem; }
.fold-cover .fold-drawing { max-height: 8.7rem; }
.fold-stars { font-weight: 450; color: var(--selected); margin-inline-end: .6rem; }
.fold-recheck {
  display: flex; align-items: center; min-height: 44px; border-top: 1px solid var(--line);
  padding-top: 1rem; color: var(--trace); font-size: .92rem; text-decoration: none;
}
.fold-recheck:hover { text-decoration: underline; }
.lounge-cards:has(.fold-activity) { gap: 1px; background: var(--line); border-bottom: 1px solid var(--line); }
.fold-activity { padding: .25rem 1.1rem; margin: 0 -1.35rem 1.18rem; }
.fold-activity svg { max-height: 8.3rem; }
.project-heading {
  display: grid; grid-template-columns: minmax(0,1fr) min(32%,10.5rem); align-items: start; gap: 1rem;
}
.public-page .project-heading :is(h2,h3) { margin: 0; }
.fold-related { display: grid; align-items: center; min-height: 44px; padding: .25rem .6rem; }
.public-page .project-card > .fold-related { width: min(100%, 14rem); margin-top: .85rem; }
.project-card .open-question {
  color: var(--selected); background: var(--chosen); padding: .75rem .95rem;
  font-weight: 500; border-inline-start: 2px solid var(--selected);
}
.project-card .project-status { color: var(--muted); }
#lounge:has(#lounge-watch:target) article:has(a[href="#lounge-watch"]),
#lounge:has(#lounge-play:target) article:has(a[href="#lounge-play"]),
#lounge:has(#lounge-check:target) article:has(a[href="#lounge-check"]) {
  box-shadow: inset 0 -3px 0 var(--selected);
}
@container entry (width < 53rem) {
  .fold-activity { margin-inline: -1rem; }
  .fold-activity svg { max-height: 6.6rem; }
}
@container entry (width < 33rem) {
  .fold-cover { font-size: .84rem; }
  .fold-cover .fold-line { gap: .3rem; margin: .65rem 0 .5rem; }
  .fold-cover > div:last-child { font-size: .75rem; border-top: 1px solid var(--line); padding-top: .45rem; }
  .fold-cover .fold-line > div { font-size: .78rem; }
  .project-heading { grid-template-columns: minmax(0,1fr); gap: .5rem; }
  .fold-related svg { max-height: 5.5rem; }
}

/* The measured values stay in the plot, evidence table and status text. */
.fold-groups {
  text-align: center; color: var(--desk-muted); font: .8rem/1.5 var(--mono);
  padding-bottom: .9rem; margin-bottom: .9rem; border-bottom: 1px solid var(--line);
}
.fold-groups svg { max-height: 7.75rem; }
.fold-groups [role=group] {
  display: grid; grid-template-columns: repeat(auto-fit,minmax(min(100%,2.5rem),1fr));
  gap: .32rem; margin: .45rem 0;
}
.public-page #compare .fold-groups button {
  display: grid; place-items: center; background: transparent; color: var(--desk-ink);
  padding: .28rem .1rem; border: 1px solid var(--desk-line); border-radius: 0;
  font: 500 1rem/1.25 var(--mono); box-shadow: none;
}
.fold-groups button span { font: 500 .75rem/1.2 var(--body); }
.public-page #compare .fold-groups button:is(:hover,[aria-pressed=true]) {
  color: var(--observation); border-color: currentColor; background: var(--inspected);
}
#compare .fold-dim { opacity: .21; }
#compare .group-fits .fold-chosen { stroke: var(--observation); stroke-width: 3.6; }
#compare:has([value=pooled]:checked) .fold-groups { display: none; }
.fold-review, .fold-study {
  display: grid; grid-template-columns: minmax(0,1.25fr) minmax(0,1fr);
  align-items: center; margin: 1rem 0; min-width: 0;
}
.fold-review { gap: var(--inset); padding: 1.3rem var(--inset); }
.fold-review > div:last-child { border-inline-start: 1px solid var(--line); padding-inline-start: var(--inset); }
.fold-review p, .fold-study p { margin: .4rem 0; font-size: .94rem; line-height: 1.5; }
.fold-review a { color: var(--trace); font-size: .92rem; }
.fold-review .fold-line { grid-template-columns: 4.8rem minmax(0,1fr) 4.8rem; }
.fold-study { background: var(--sheet); align-items: stretch; margin-block: 1.4rem 2rem; }
.fold-study > div { padding: var(--inset); min-width: 0; align-content: center; }
.fold-study strong { display: block; margin-top: .5rem; font: 560 clamp(1.2rem,1.8vw,1.7rem)/1.28 var(--heading); letter-spacing: -.04em; }
.fold-study .fold-line { grid-template-columns: 4rem minmax(0,1fr) 4.5rem; }
.fold-score { display: flex; justify-content: space-between; align-items: baseline; gap: .4rem; flex-wrap: wrap; }
.fold-score span { font-family: var(--mono); }
.fold-blocks { display: flex; gap: min(.25vw,2px); height: 1.35rem; margin: .6rem 0 1rem; }
.fold-blocks i { flex: 1; background: var(--link); }
.fold-blocks:nth-of-type(4) i { background: var(--trace); }
.fold-blocks i.miss, .fold-blocks:nth-of-type(4) i.miss { background: #50526a; }
.fold-study small { color: var(--muted); }

/* Keep the full published finding for readers without scripting, print or CSS. */
@media screen {
  :is(.fold-study,.fold-cases:has([data-run]:not([hidden]))) + .study-finding {
    position: absolute; width: 1px; height: 1px; clip-path: inset(50%); overflow: hidden;
  }
}
.fold-strip {
  display: flex; align-items: center; flex-wrap: wrap; gap: .75rem 1rem;
  padding: 1rem 1.2rem; margin: 1.3rem 0; background: var(--sheet); border-block: 1px solid var(--line);
}
.fold-archive > a { min-height: 44px; font-weight: 550; }
.fold-archive > a:first-child { flex: 1 1 13rem; }
.fold-archive > a + a { display: inline-flex; align-items: center; }
.fold-archive small { display: block; font-size: .86rem; color: var(--muted); font-weight: 400; }
.fold-dates { color: var(--trace); display: flex; align-items: center; gap: .6rem; flex: 1.45 1 18rem; font: .76rem var(--mono); }
.fold-dates svg { min-width: 0; max-width: 9rem; }
.fold-dates span { flex: none; }
.fold-dates b { display: block; font: 400 1.35rem var(--mono); color: var(--title); }
.fold-progress { float: inline-end; font: .9rem var(--mono); margin-block: .3rem; color: var(--observation); }
.fold-relay { padding: 1.3rem; margin: calc(-1 * var(--inset)) calc(-1 * var(--inset)) 1.5rem; }
.fold-relay .fold-line { grid-template-columns: 4rem minmax(0,1fr) 4rem; }
.fold-relay b { font: 500 1.35rem var(--mono); }
.fold-relay .fold-line > div:first-child b { color: var(--trace); }
.fold-relay .fold-line > div:last-child b { color: var(--selected); }
.fold-transfer { padding: 1.15rem; background: var(--sheet); border-block: 1px solid var(--line); }
.fold-transfer strong { color: var(--selected); font-weight: 550; }
.fold-transfer p { margin: .15rem 0 .8rem 1.85rem; }
.fold-model span { color: var(--muted); font-size: .9rem; }
@container page (width <= 50rem) {
  .fold-review, .fold-study { grid-template-columns: minmax(0,1fr); }
  .fold-review > div:last-child { border: 0; border-top: 1px solid var(--line); padding: 1rem 0 0; }
  .fold-review svg { max-height: 6rem; }
  .fold-model { display: grid; gap: .25rem; }
}
@container page (width <= 28rem) {
  :is(.fold-review,.fold-study) .fold-line { grid-template-columns: repeat(2,minmax(0,1fr)); }
  :is(.fold-review,.fold-study) .fold-drawing { grid-area: 2 / 1 / 3 / -1; }
  .fold-review .fold-sum { grid-row: 3; }
}
@media (forced-colors: active) {
  #compare .fold-dim { opacity: 1; }
  #compare .group-fits .fold-chosen { stroke: Highlight; }
  #compare .fold-groups button[aria-pressed=true] { outline: 2px solid Highlight; }
  .fold-blocks { display: none; }
}
`;
