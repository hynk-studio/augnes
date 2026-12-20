export const chronicleStyle = `
#work-sections #open-chronicle { color: var(--trace); font-weight: 650; }
#open-chronicle::before { content: '◆'; font-size: .75em; margin-right: .45rem; }
html:has(#work-chronicle[open]) { overflow: hidden; }
#work-chronicle {
  --edge: max(1rem, (100% - 72rem) / 2);
  position: fixed; inset: 0; padding: 0; margin: 0; border: 0; color: var(--ink);
  background: var(--canvas) fixed; width: 100%; max-width: none; height: 100%; max-height: none;
  overflow: auto; overscroll-behavior: contain; overflow-wrap: anywhere; scroll-padding-block: 5rem 1rem;
}
#work-chronicle::backdrop { background: var(--paper); }
#work-chronicle button:where(:not(.primary)) { border: 0; padding: .45rem .8rem; background: transparent; font-size: .9rem; font-weight: 550; color: var(--link); }
#work-chronicle button:disabled { color: var(--muted); opacity: .65; }
#work-chronicle button:not(.primary):enabled:hover { background-color: var(--soft); }
#work-chronicle button:focus-visible { outline-offset: -3px; }
.ch-bar, #chronicle-actions, .ch-overview, .ch-foot, .ch-legend, .ch-time, .ch-views, .ch-legend span {
  display: flex; align-items: center;
}
.ch-bar {
  position: sticky; top: 0; z-index: 4; padding: .45rem var(--edge); background: var(--surface);
  border-bottom: 1px solid var(--line); gap: 1rem; flex-wrap: wrap;
}
.ch-bar strong { font: 600 1.13rem var(--heading); border-left: 1px solid var(--line); padding-left: 1.35rem; }
.ch-project { color: var(--muted); font-size: .9rem; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; max-width: 30%; }
#chronicle-actions { margin-left: auto; }
#chronicle-actions button[aria-pressed=true], #chronicle-actions button[aria-expanded=true] { color: var(--selected); background: var(--chosen); }
#chronicle-content { max-width: 74rem; margin: auto; padding: 1.35rem 1rem 4rem; }
.ch-code, .ch-lane, #work-chronicle .ch-tick { font: 500 .76rem/1.5 var(--mono); color: var(--muted); }
.ch-picker { position: sticky; top: 3.8rem; z-index: 3; padding: 1rem; background: var(--sheet); border: 1px solid var(--control-line); }
.ch-results { display: grid; max-height: 40dvh; overflow: auto; margin-top: .75rem; }
.ch-overview, .ch-foot { justify-content: space-between; gap: .75rem; flex-wrap: wrap; }
.ch-title { min-width: 0; flex: 1 1 19rem; }
.ch-title .ch-code { color: var(--trace); }
.ch-goal { font: 600 clamp(1.1rem,2.4vw,1.65rem)/1.3 var(--heading); letter-spacing: -.035em; margin-top: .25rem; }
.ch-time { background: var(--surface); border: 1px solid var(--line); flex: 1 1 18rem; max-width: 26rem; }
.ch-time input { width: 100%; min-width: 0; border: 0; padding: 0; accent-color: var(--selected); cursor: pointer; }
#work-chronicle .ch-time button { min-width: 44px; flex: none; }
#work-chronicle .ch-time button:not(:last-child) { font-size: 1.5rem; line-height: 1; }
.ch-plot { margin: 1.2rem 0 1rem; background: var(--sheet); border: 1px solid var(--line); box-shadow: var(--rise); }
.ch-scroll { overflow-x: auto; position: relative; scroll-padding-inline-start: 8rem; }
.ch-row { display: grid; grid-auto-flow: column; grid-template-columns: 8rem; grid-auto-columns: minmax(44px,1fr); }
.ch-row > :first-child { position: sticky; left: 0; z-index: 1; background: var(--surface); display: flex; align-items: center; padding: 0 1rem; border-right: 1px solid var(--line); }
.ch-row:first-child > :first-child { background: var(--rail); }
#work-chronicle .ch-tick { background: var(--rail); font-size: .85rem; padding: 0; }
#work-chronicle .ch-tick[aria-current=true] { background: var(--chosen); color: var(--selected); font-weight: 650; }
.ch-lane { font: 550 .9rem var(--body); color: var(--ink); }
#work-chronicle .ch-cell {
  display: grid; place-items: center; position: relative; min-height: 44px; padding: 0;
  background: linear-gradient(var(--line),var(--line)) center / 100% 1px no-repeat;
}
#work-chronicle .ch-column { background-color: color-mix(in srgb,var(--chosen) 56%,transparent); }
#work-chronicle .ch-cut { box-shadow: inset -2px 0 var(--selected); }
.ch-square, .ch-circle, .ch-diamond { width: .9rem; height: .9rem; display: inline-block; }
.ch-square { background: var(--observation); border: 2px solid var(--trace); }
.ch-circle { background: var(--link); border-radius: 50%; }
.ch-diamond { background: var(--rose); border: 2px solid var(--selected); transform: rotate(45deg); box-shadow: 0 0 0 4px var(--chosen); }
.ch-foot { border-top: 1px solid var(--line); padding: .55rem 1rem; }
.ch-legend { color: var(--muted); font-size: .8rem; gap: 1.2rem; }
.ch-legend span { gap: .45rem; }
.ch-help { color: var(--muted); font-size: .8rem; }
.ch-legend i { width: .6rem; height: .6rem; box-shadow: none; }
.ch-views { gap: .45rem; border-bottom: 1px solid var(--line); }
#work-chronicle .ch-views button { color: var(--muted); padding-inline: 1.1rem; }
#work-chronicle .ch-views button[aria-pressed=true] { color: var(--selected); box-shadow: inset 0 -3px var(--selected); font-weight: 650; }
.ch-route:not([hidden]) { display: flex; align-items: center; flex-wrap: wrap; gap: .2rem; margin-top: .9rem; color: var(--muted); }
.ch-route > span { white-space: nowrap; }
#work-chronicle .ch-route button { padding: .5rem .65rem; background-color: var(--sheet); border-block-end: 2px solid var(--observation); font-size: .83rem; }
#work-chronicle .ch-route button[aria-current] { color: var(--selected); background: var(--chosen); border-color: var(--selected); }
.ch-selected { margin: 1.1rem 0; }
.ch-selected .ch-code { display: block; color: var(--selected); margin-bottom: .3rem; }
.ch-headline { white-space: pre-wrap; font-size: clamp(1.05rem,1.85vw,1.35rem); }
.ch-reading { display: grid; grid-template-columns: minmax(0,2fr) minmax(0,1fr); gap: 1rem; align-items: start; }
.ch-article, .ch-rail, .ch-agent { background: var(--sheet); padding: 1.25rem 1.5rem; border: 1px solid var(--line); }
.ch-agent { grid-column: 1 / -1; background: var(--desk); color: var(--desk-ink); }
.ch-agent .ch-code, .ch-agent .ch-hint { color: var(--desk-muted); }
.ch-agent pre { max-height: 40dvh; overflow: auto; color: inherit; }
.ch-field + .ch-field, .ch-note { margin-top: 1rem; }
.ch-field strong { color: var(--trace); display: block; font-size: .84rem; margin-bottom: .18rem; }
.ch-value { white-space: pre-wrap; }
.ch-hint { color: var(--muted); font-size: .87rem; }
.ch-rail { display: grid; gap: .45rem; padding: 1rem; }
.ch-rail h3 { font-size: .95rem; margin: .25rem 0; }
#work-chronicle .ch-go { display: grid; width: 100%; gap: .2rem; text-align: left; border-inline-start: 3px solid var(--observation); margin-bottom: .45rem; }
.ch-rail .primary { margin-bottom: .35rem; }
.ch-more { margin: .5rem 0 0; padding-top: .1rem; }
.ch-more summary { color: var(--link); }
.ch-more .ch-value { font: .8rem/1.6 var(--mono); }
.ch-compare { display: grid; grid-template-columns: minmax(0,1fr); margin-top: 1.25rem; font-size: .9rem; gap: .5rem; }
.ch-pair { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: .5rem; margin-top: .5rem; }
.ch-pair > .ch-field { background: var(--soft); padding: .8rem; margin-top: 0; }
.ch-pair > .ch-field:last-child { background: var(--chosen); }
@media (max-width: 48rem) {
  #work-chronicle { scroll-padding-top: 6.4rem; }
  .ch-bar { padding: .1rem .65rem; gap: .15rem; }
  .ch-project { display: none; }
  .ch-bar strong { font-size: .94rem; padding-left: .55rem; }
  #work-chronicle button:not(.primary,.ch-cell,.ch-tick) { font-size: .83rem; padding-inline: .5rem; }
  #work-chronicle .ch-bar button:not(.primary) { padding-inline: .32rem; font-size: .79rem; }
  #chronicle-content { padding: .8rem .8rem 3rem; }
  .ch-picker { top: 5.85rem; }
  .ch-title .ch-code { font-size: .69rem; }
  .ch-time { max-width: none; }
  .ch-plot { margin: .75rem 0 .45rem; }
  .ch-scroll { scroll-padding-inline-start: 5.5rem; }
  .ch-row { grid-template-columns: 5.5rem; }
  .ch-row > :first-child { padding: 0 .6rem; font-size: .8rem; }
  .ch-foot { padding: .5rem .6rem; gap: .3rem; }
  .ch-foot .ch-help { order: 1; width: 100%; font-size: .75rem; }
  .ch-legend { gap: .75rem; }
  .ch-views { gap: 0; justify-content: space-between; }
  #work-chronicle .ch-views button:not(.primary) { padding-inline: .2rem; font-size: clamp(.74rem,3.4vw,.875rem); }
  .ch-reading, .ch-pair { grid-template-columns: minmax(0,1fr); }
  .ch-article, .ch-rail, .ch-agent { padding: 1rem; }
  .ch-selected { margin: .7rem 0; }
}
@media (forced-colors: active) {
  .ch-circle, .ch-square, .ch-diamond { border: 2px solid ButtonText; }
  .ch-views button[aria-pressed=true] { border-bottom: 3px solid Highlight; }
}
`;
