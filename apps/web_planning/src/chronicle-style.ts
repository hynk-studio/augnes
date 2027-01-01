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
/* The editor's focus bar adds width. In a narrow preview that can
   rewrap the heading and move a button between pointer down and up. */
#work-chronicle :is(h2,h3)[tabindex="-1"]:focus {
  border-inline-start: 0; padding-inline-start: 0; outline: 2px solid var(--focus); outline-offset: 3px;
}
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
.ch-picker { max-width: 53rem; margin: auto; padding: clamp(.8rem,2vw,1.6rem); background: var(--sheet); border: 1px solid var(--line); }
.ch-results { display: grid; margin-top: .75rem; }
.ch-overview, .ch-foot { justify-content: space-between; gap: .75rem; flex-wrap: wrap; }
.ch-title { min-width: 0; flex: 1 1 19rem; }
.ch-title .ch-code { color: var(--trace); }
.ch-goal { font: 600 clamp(1.1rem,2.4vw,1.65rem)/1.3 var(--heading); letter-spacing: -.035em; margin-top: .25rem; }
.ch-time { background: var(--surface); border: 1px solid var(--line); flex: 1 1 18rem; max-width: 26rem; }
.ch-time input { width: 100%; min-height: 32px; min-width: 0; border: 0; padding: 0; accent-color: var(--selected); cursor: pointer; }
#work-chronicle .ch-time button { min-width: 44px; flex: none; }
#work-chronicle .ch-time button:not(:last-child) { font-size: 1.5rem; line-height: 1; }
.ch-plot { margin: 1.2rem 0 1rem; background: var(--sheet); border: 1px solid var(--line); box-shadow: var(--rise); }
.ch-scroll { overflow-x: auto; position: relative; scroll-padding-inline-start: 8rem; }
.ch-strip { width: max-content; min-width: 100%; }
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
#work-chronicle :is(.ch-tabs,.ch-modes,.ch-views) button[aria-pressed=true] { color: var(--selected); background: var(--chosen); font-weight: 650; }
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
#work-chronicle [hidden] { display: none !important; }
#work-chronicle[aria-busy=true] :is(#chronicle-content,.ch-project) { visibility: hidden; }
.ch-clock { flex: 1 1 24rem; max-width: 26rem; }
.ch-panel-title, .ch-option, .ch-chosen, .ch-tabs, .ch-periods, .ch-axis-tools, .ch-modes, .ch-timing {
  display: flex; align-items: center; flex-wrap: wrap; gap: .5rem;
}
.ch-panel-title { margin-bottom: 1rem; }
.ch-panel-title h2 { margin: 0 auto 0 0; font-size: 1.25rem; }
.ch-chosen { margin-block: .75rem; }
#work-chronicle .ch-chosen button, .ch-fixed { background: var(--soft); text-align: left; padding: .3rem .7rem; font-size: .85rem; }
.ch-fixed { color: var(--muted); }
.ch-options { margin-top: .55rem; }
.ch-option { border-top: 1px solid var(--line); padding: .3rem 0; }
.ch-option label, .ch-compose .ch-pin { display: flex; align-items: center; margin: 0; gap: .5rem; flex: 1 1 14rem; padding: .5rem; cursor: pointer; }
.ch-option label:hover { background: var(--soft); }
.ch-option label:has(:checked) { background: var(--chosen); color: var(--selected); }
.ch-option label small,.ch-row-name small { display: block; color: var(--muted); font-weight: 450; }
.ch-compose { max-width: 38rem; margin: auto; }
.ch-compose .ch-output-proof { display:block; overflow-wrap:anywhere; margin:.4rem 0; }
.ch-compose h2 { margin: 0; }
.ch-compose .ch-pin { margin: 1rem 0 .5rem; background: var(--soft); }
.ch-compose [role=alert] { color: var(--error); }
.ch-compose .ch-panel-title { justify-content: end; margin: 1rem 0 0; }
.ch-periods, .ch-modes, .ch-tabs { gap: .2rem; }
.ch-periods select, .ch-modes input, .ch-tabs select { width: auto; min-width: 0; min-height: 44px; font-size: .9rem; }
.ch-tabs select { max-width: 15rem; }
.ch-modes { margin-top: .4rem; justify-content: space-between; }
.ch-modes input { flex: 1 1 9rem; }
#work-chronicle .ch-periods button { font-size: 1.45rem; min-width: 44px; line-height: 1; }
.ch-axis-tools { justify-content: space-between; padding: .55rem .7rem; border-bottom: 1px solid var(--line); }
.ch-calendar { --names: 12rem; --cell: max(48px,3.125rem); scroll-padding-inline-start: var(--names); }
.ch-calendar.ch-precise { --cell: max(96px,6.25rem); }
.ch-calendar .ch-row { grid-template-columns: var(--names); grid-auto-columns: minmax(var(--cell),1fr); }
.ch-calendar .ch-row:not(:first-child) { min-height: 3.1rem; }
#work-chronicle .ch-row-name {
  flex-direction: column; justify-content: center; align-items: start; background: var(--surface); color: var(--ink); text-align: left;
  font-size: .9rem; line-height: 1.32; padding: .35rem .9rem; border-inline-end: 1px solid var(--line); overflow: hidden;
}
.ch-row-name span, .ch-row-name small { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
#work-chronicle .ch-row-name[aria-current] { color: var(--selected); background: var(--chosen); font-weight: 650; }
#work-chronicle .ch-calendar .ch-tick { white-space: pre-line; font-size: .76rem; }
.ch-decision { width: 1rem; height: .95rem; background: var(--success); clip-path: polygon(50% 0,100% 100%,0 100%); }
.ch-count { position: absolute; top: .15rem; right: .22rem; font: 600 .75rem/1.1 var(--mono); color: var(--ink); background: var(--surface); padding: .08rem; }
#work-chronicle .ch-related { background-color: color-mix(in srgb,var(--observation) 15%,transparent); }
.ch-reports { margin: 1rem 0; padding: .75rem 1rem; border-left: .3rem solid var(--warning-line); background: var(--warning); }
.ch-reports h3 { color: var(--warning-line); margin: 0 0 .35rem; }
.ch-timing { grid-column: 1 / -1; align-items: start; gap: 1rem; }
.ch-timing .ch-field { flex: 1 1 8rem; margin: 0; }
.ch-timing .ch-value { font: .85rem/1.45 var(--mono); }
.ch-open { display: block; padding: .6rem; font-size: .9rem; font-weight: 550; text-decoration: none; }
.ch-open:hover { background: var(--soft); }
.ch-article, .ch-rail, .ch-agent, .ch-more, .ch-compare, .ch-compare select { min-width: 0; }

.ch-evidence { grid-column: 1 / -1; background: var(--sheet); border: 1px solid var(--line); border-inline-start: .24rem solid var(--trace); min-width: 0; }
.ch-evidence .ch-hint { margin: .25rem 0 0; }
.ch-check, .ch-proof-head, .ch-proof-actions { display: flex; align-items: center; justify-content: space-between; gap: .75rem; flex-wrap: wrap; }
.ch-check { padding: .75rem 1rem; }
.ch-check + .ch-check { border-top: 1px solid var(--line); }
.ch-check > div { flex: 1 1 13rem; }
.ch-check strong { font-size: .94rem; }
.ch-check .ch-value { font-size: .9rem; }
.ch-check .ch-go { flex: 1 1 12rem; min-width: 0; }
#work-chronicle :is(.ch-find,.ch-follow,.ch-include,.ch-copy,.ch-close-proof) { min-height: 44px; white-space: normal; }
#work-chronicle .ch-unchecked { margin-top: .5rem; border: 1px solid var(--line); }
#work-chronicle .ch-unchecked[aria-pressed=true] { background: var(--chosen); color: var(--selected); }
.ch-selection-label { grid-column: 1 / -1; margin-top: .6rem; color: var(--selected); }
#ch-uses-target { margin-top: .55rem; }
.ch-pin-uses, .ch-file-uses { display:grid; min-width:0; overflow-wrap:anywhere; gap:.4rem; padding:.7rem 0; border-top:1px solid var(--line); }
.ch-pin-uses:focus-within, .ch-file-uses:focus-within { border-color:var(--trace); }
.ch-file-links, .ch-file-uses > div, .ch-file-pair { min-width:0; }
.ch-file-uses:focus, .ch-file-pair:focus { outline:2px solid var(--focus); outline-offset:2px; }
.ch-file-name { font-weight:650; overflow-wrap:anywhere; }
.ch-file-label { display:block; color:var(--trace); font-size:.85rem; margin:.5rem 0 .25rem; }
.ch-file-pair { border-inline-start:3px solid var(--observation); margin-bottom:.65rem; }
#work-chronicle .ch-file-pair .ch-go {
  grid-template-columns:minmax(0,1fr); border:0; margin:0; min-height:44px;
  padding:.45rem .7rem; white-space:normal; overflow-wrap:anywhere;
}
#work-chronicle .ch-file-pair .ch-go:first-child { background:var(--paper); }
#work-chronicle .ch-file-pair .ch-go:first-child:hover { background:var(--soft); }
#work-chronicle .ch-file-pair .ch-go + .ch-go { font-size:.82rem; }
#work-chronicle .ch-file-jump { min-height:44px; }
.ch-pin-uses .ch-value { font:inherit; }
.ch-statement-jump { margin-top:.5rem; }
.ch-find-pins,.ch-statement-jump { white-space:normal; max-width:100%; }
.ch-preview { padding: .9rem 1.1rem 1rem; border-inline-start-color: var(--success); }
.ch-proof-head { border-bottom: 1px solid var(--line); padding-bottom: .4rem; margin-bottom: .85rem; }
.ch-proof-head > .ch-hint { flex-basis: 100%; margin: 0 0 .3rem; }
.ch-proof-head h3 { margin: 0; font-size: 1.12rem; display: flex; align-items: center; gap: .55rem; }
.ch-proof-head h3::before { content:''; width: .7rem; height: .7rem; border: 2px solid var(--trace); background: var(--observation); }
.ch-proof-grid { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 1.5rem; }
.ch-proof-grid .ch-code { color: var(--trace); display: block; }
.ch-proof-grid .ch-field { margin-top: .65rem; }
.ch-proof-text { font-weight: 580; line-height: 1.45; margin: .4rem 0; }
.ch-proof-grid h4 { margin: 0; font-size: .97rem; }
.ch-changes { display: grid; align-content: start; gap: .45rem; font-size: .9rem; }
.ch-changes .ch-value { font-size: inherit; }
.ch-review,.ch-reply { padding: .6rem .75rem; background: var(--soft); border-inline-start: .18rem solid var(--observation); }
.ch-review { border-color: var(--rose); }
.ch-changes .ch-response-ref > summary { color: var(--trace); font: 500 .76rem/1.5 var(--mono); padding: .3rem 0; }
.ch-response-ref[open] { margin-bottom: .55rem; }
.ch-more > :is(.ch-review,.ch-reply) { margin-top: .45rem; }
.ch-proof-actions { margin-top: .75rem; gap: .35rem; justify-content: start; }
.ch-multi .ch-preview { padding: .65rem .75rem; }
.ch-multi .ch-proof-grid { grid-template-columns: minmax(0,1fr); gap: .75rem; }
.ch-multi .ch-proof-head { gap: .15rem; }
@media(max-width:48rem) {
  .ch-proof-grid { grid-template-columns: minmax(0,1fr); gap: .75rem; }
  .ch-preview,.ch-check { padding: .65rem .75rem; }
  .ch-proof-head { gap: .15rem; }
  .ch-proof-head h3 { font-size: 1rem; }
  .ch-proof-actions > .primary,.ch-check > .primary { width: 100%; }
  .ch-proof-actions { gap: .25rem; }
}
.ch-flip { display: none; }
.ch-title .ch-help { display: inline-block; margin-right: .7rem; }
.ch-history { display: flex; align-items: center; flex-wrap: wrap; }
.ch-history .ch-hint { margin: .4rem 0; }
.ch-timeline, .ch-section, .ch-step, .ch-snapshot, .ch-row-name * { min-width: 0; }
.ch-situation { padding: 0 .2rem; }
.ch-situation summary { font: 600 1rem var(--heading); }
.ch-situation .ch-hint { margin: 0 0 .5rem; font-size: .8rem; }
.ch-snapshot { display: grid; grid-template-columns: 3fr 2fr; align-items: start; gap: .5rem; border-top: 1px solid var(--line); }
.ch-snapshot .ch-step { padding: .5rem 0; font-size: .87rem; }
.ch-snapshot .ch-step .ch-value { font: 400 .87rem/1.45 var(--body); }
.ch-step .ch-field strong { font-size: .76rem; }
#work-chronicle .ch-snapshot > button { border-color: transparent; color: var(--ink); margin: 0; font-size: .87rem; }
#work-chronicle .ch-snapshot > [aria-current=true] { border-color: var(--selected); background: var(--chosen); }
.ch-multi .ch-overview { gap: .5rem; }
.ch-multi .ch-title { flex: 1 1 13rem; }
.ch-multi .ch-goal { margin: 0; font-size: 1.33rem; font-variant-numeric: tabular-nums; }
.ch-multi .ch-clock { flex: 1 1 21rem; }
.ch-multi .ch-selected { margin: .7rem 0 1rem; }
.ch-multi .ch-headline { font-size: 1.16rem; line-height: 1.38; }
.ch-multi .ch-reading, .ch-multi .ch-pair { grid-template-columns: minmax(0,1fr); gap: .75rem; }
.ch-multi .ch-agent { padding: .9rem; }
.ch-multi .ch-agent pre { font-size: .8rem; padding: .5rem; }
.ch-multi .ch-reading :is(.ch-article,.ch-rail) { background: transparent; padding: 0; border: 0; }
.ch-multi .ch-rail { gap: .25rem; }
.ch-multi .ch-rail h3 { margin-top: .5rem; }
.ch-multi .ch-timing { gap: .5rem; }
.ch-multi .ch-timing .ch-field { flex: 1 1 7.5rem; }
.ch-multi .ch-timing .ch-value { font-size: .8rem; }
.ch-multi .ch-timing .ch-field:last-child { flex: 1 1 12rem; }
.ch-multi .ch-more { font-size: .9rem; border-top: 1px solid var(--line); }
.ch-multi .ch-article, .ch-multi .ch-value { font-size: .94rem; }
.ch-multi .ch-article h3 { font-size: 1rem; }
.ch-multi .ch-views { gap: .1rem; justify-content: space-between; }
#work-chronicle.ch-multi .ch-views button { font-size: .84rem; padding-inline: .38rem; }
.ch-multi .ch-options { max-width: 100%; }
.ch-reports .ch-report + .ch-report { margin-top: 1rem; }
.ch-reports .ch-hint { margin: .2rem 0 0; }
.ch-calendar { max-height: 26rem; scroll-padding-block-start: 3.25rem; }
.ch-calendar .ch-ticks { position: sticky; top: 0; z-index: 2; }
@media (min-width: 68rem) {
  #work-chronicle.ch-multi { --edge: max(1.3rem,(100% - 90rem)/2); }
  .ch-multi #chronicle-content { max-width: 92.6rem; padding: 1.25rem 1.3rem 3rem; }
  .ch-multi .ch-stage { display: grid; grid-template-columns: minmax(0,1.9fr) minmax(22.75rem,1fr); align-items: start; gap: clamp(.95rem,1.65vw,1.7rem); }
  #work-chronicle.ch-multi[data-perspective="Outlook"] .ch-stage {
    grid-template-columns: minmax(0,1fr) minmax(0,1.06fr);
  }
  .ch-multi .ch-section {
    position: sticky; top: 4.8rem; max-height: calc(100dvh - 6rem); overflow-y: auto; scroll-padding-top: 4.25rem;
    background: var(--sheet); border: 1px solid var(--line); padding: 0 1rem 1.3rem;
  }
  .ch-multi .ch-views { position: sticky; top: 0; z-index: 2; background: var(--sheet); padding-block: .35rem; }
  .ch-multi .ch-axis-tools { padding: .35rem .5rem; }
  .ch-multi .ch-calendar { --names: clamp(8.5rem,13vw,12rem); }
  .ch-multi .ch-plot { margin-top: .9rem; }
  .ch-multi .ch-foot { gap: .3rem; padding: .5rem .75rem; }
  .ch-multi .ch-legend { gap: .8rem; }
  .ch-multi .ch-foot .ch-help { font-size: .76rem; }
  .ch-multi .ch-tabs select { max-width: 12rem; }
}
@media (max-width: 67.999rem) {
  .ch-flip { display: inline-block; }
  .ch-multi .ch-reading :is(.ch-article,.ch-rail) { background: var(--sheet); padding: .9rem; border: 1px solid var(--line); }
  .ch-multi .ch-views { margin-top: 1rem; justify-content: space-around; }
  .ch-multi .ch-selected { margin-top: .45rem; }
}
@media (max-width: 48rem) {
  #work-chronicle { scroll-padding-top: 6.4rem; }
  .ch-bar { padding: .1rem .65rem; gap: .15rem; }
  .ch-project { display: none; }
  .ch-bar strong { font-size: .94rem; padding-left: .55rem; }
  #work-chronicle button:not(.primary,.ch-cell,.ch-tick) { font-size: .83rem; padding-inline: .5rem; }
  #work-chronicle .ch-bar button:not(.primary) { padding-inline: .32rem; font-size: .79rem; }
  #chronicle-content { padding: .8rem .8rem 3rem; }
  .ch-calendar { --names: clamp(6.5rem,30vw,9rem); }
  #work-chronicle .ch-row-name { padding: .3rem .55rem; }
  .ch-clock { max-width: none; }
  .ch-modes, .ch-tabs { gap: 0; }
  .ch-multi .ch-clock { flex-basis: 100%; }
  .ch-multi .ch-title { display: flex; align-items: baseline; flex-wrap: wrap; column-gap: .4rem; }
  .ch-multi .ch-title .ch-goal { font-size: 1rem; }
  .ch-snapshot { display: block; padding-block: .3rem; }
  .ch-snapshot .ch-step { padding: .1rem .65rem .4rem; }
  .ch-multi .ch-foot .ch-legend { justify-content: space-between; width: 100%; font-size: .74rem; gap: .3rem; }
  .ch-multi .ch-foot .ch-legend span { gap: .28rem; }
  #chronicle-actions { width: 100%; justify-content: space-between; }
  .ch-multi .ch-timing .ch-field { flex-basis: 7rem; }
  .ch-modes input { padding: .25rem; flex: 1 1 7.6rem; font-size: .81rem; }
  .ch-axis-tools { gap: .25rem; padding: .4rem; }
  .ch-axis-tools .ch-tabs, .ch-periods { justify-content: space-between; width: 100%; }
  .ch-axis-tools select { padding: .3rem; font-size: .83rem; }
  .ch-axis-tools .ch-tabs select { flex: 1 1 6rem; }
  .ch-periods select { margin-right: auto; }
  .ch-legend { flex-wrap: wrap; }
  .ch-option { gap: .1rem; }
  .ch-title .ch-code { font-size: .69rem; }
  .ch-time { max-width: none; }
  .ch-plot { margin: .75rem 0 .45rem; }
  .ch-scroll { scroll-padding-inline-start: var(--names,5.5rem); }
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
#work-chronicle:has(.ch-basket:not([hidden])), .ch-section:has(.ch-basket:not([hidden])) { scroll-padding-bottom: 5.25rem; }
.ch-basket:not([hidden]) {
  position: sticky; bottom: 0; z-index: 2; display: flex; flex-wrap: wrap; align-items: center; gap: .45rem;
  padding: .45rem .65rem max(.45rem,env(safe-area-inset-bottom)); margin-top: .6rem; border-top: 2px solid var(--trace);
  background: var(--sheet); box-shadow: 0 -.4rem 1rem color-mix(in srgb,var(--ink) 7%,transparent);
}
#work-chronicle .ch-basket button { min-height:44px; padding-inline:.7rem; font-size:.86rem; }
@media(max-width:23.5rem) {
  #work-chronicle .ch-basket button { padding-inline:.38rem; font-size:.8rem; }
  .ch-basket:not([hidden]) { gap:.2rem; padding-inline:.3rem; }
}
#work-chronicle .ch-basket .ch-show-picks { color:var(--trace); font-weight:650; margin-right:auto; padding-inline:.2rem; }
#work-chronicle .ch-jump-cases { color:var(--selected); padding-inline:.4rem; }
#work-chronicle .ch-basket .ch-show-picks::after { content:' ▴'; }
.ch-basket p:empty, .ch-decision-editor p:empty { display:none; }
.ch-basket > .ch-hint { width:100%; margin:0; }
#work-chronicle .ch-pick { margin:.45rem 0; font-size:.88rem; border:1px solid var(--line); color:var(--link); overflow-wrap:anywhere; max-width:100%; }
#work-chronicle .ch-pick[aria-pressed=true] { font-weight:650; color:var(--selected); background:var(--chosen); border-color:var(--selected); }
.ch-unassigned { padding:.7rem 1rem; border-top:1px solid var(--line); overflow-wrap:anywhere; }
.ch-claim+.ch-claim { border-top:2px solid var(--trace); }
.ch-claim-title { padding:.85rem 1rem; background:var(--soft); }
.ch-claim-title h3 { margin:.3rem 0; font-size:1.02rem; font-weight:600; white-space:pre-wrap; }
.ch-basis-edit { padding:1rem 0; margin-top:.7rem; border-top:1px solid var(--line); }
.ch-basis-edit .ch-value { margin-top:.3rem; }
.ch-decision-editor .ch-compose { max-width:42rem; }
.ch-decision-editor .ch-more { margin-block:.45rem; }
.ch-decision-editor label { display:block; margin-block:.6rem; }
.ch-basis-edit label { display:inline-block; vertical-align:top; width:calc(50% - .5rem); margin-inline-end:.5rem; }
#work-chronicle .ch-basis-edit select { min-height:44px; width:100%; }
@media(max-width:38rem){ .ch-basis-edit label { width:100%; } }
#work-chronicle .ch-amend { color:var(--trace); }
.ch-impact {
  grid-column: 1 / -1; padding: .8rem 1rem; background: var(--sheet);
  border-block: 1px solid var(--line); min-width: 0;
}
.ch-impact .ch-proof-head { margin-bottom: .4rem; }
.ch-impact .ch-hint { margin-block: .35rem; font-size: .875rem; }
.ch-case { border-top: 1px solid var(--line); margin: 0; }
.ch-case > summary { padding: .75rem 0; cursor: pointer; font-size: .9rem; }
.ch-case > summary strong { color:var(--selected); margin-inline-end:.7rem; }
.ch-case:is([data-state="reviewed"],[data-state="already_linked"]) > summary strong { color:var(--success); }
.ch-snippet { display:block; margin-block:.25rem 0; color:var(--ink); font-weight:500; }
.ch-case-body { padding:.25rem .75rem .75rem; border-left:3px solid var(--observation); }
.ch-case-body .ch-field,.ch-case-body .ch-go { margin:0 0 .65rem; }
.ch-use-count:not(:empty) { display:block; color:var(--trace); font-weight:600; margin-top:.35rem; }
.ch-indirect { margin:0 0 .85rem; padding:.45rem .75rem .7rem; background:color-mix(in srgb,var(--observation) 10%,var(--sheet)); border-radius:.4rem; }
#work-chronicle .ch-indirect .ch-go { background:var(--sheet); }
.ch-indirect .ch-go small { display:block; color:var(--muted); }
#work-chronicle .ch-indirect button { max-width:100%; white-space:normal; overflow-wrap:anywhere; text-align:left; }
#work-chronicle :is(.ch-use-check,.ch-jump-replies) { color:var(--link); background:var(--sheet); box-shadow:inset 0 -2px var(--observation); text-align:left; overflow-wrap:anywhere; }
.ch-update-choices { display:grid; gap:.35rem; margin-top:.5rem; }
#work-chronicle .ch-record-review { margin-top:.6rem; }
.ch-case-queue .ch-impact { border:0; padding:0; }
.ch-case-pages { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:.25rem; }
.ch-case-queue .ch-proof-actions { margin-top:.25rem; }
#work-chronicle .ch-next-open { color:var(--selected); background:var(--chosen); }
@media(max-width:25rem) {
  #work-chronicle .ch-case-pages button { padding-inline:.3rem; font-size:.8rem; }
}
.ch-case-queue pre, .ch-register pre { white-space:pre-wrap; overflow-wrap:anywhere; font-size:.82rem; }
.ch-case-group .ch-case { margin:.35rem 0; }
.ch-case-group .ch-case > summary { color:var(--ink); font-family:inherit; font-weight:500; }
.ch-review-queue { margin:.5rem .55rem .3rem 0; }
#work-chronicle .ch-review-all { padding-inline:.55rem; font-size:.83rem; color:var(--trace); background:var(--sheet); box-shadow:inset 0 -2px var(--observation); }
#work-chronicle .ch-review-all::after { content:' →'; }
@media(max-width:38rem){
  .ch-impact { padding-inline:.78rem; }
  .ch-case-body { padding-inline:.65rem 0; }
  .ch-basket:not([hidden]) { gap:.28rem; }
  #work-chronicle .ch-basket button { padding-inline:.4rem; font-size:.79rem; }
  #work-chronicle .ch-basket:has(.ch-amend:not([hidden])) .ch-show-picks { font-size:.76rem; }
  .ch-basket:has(.ch-amend:not([hidden])) { padding-inline:.25rem; gap:.2rem; }
  #work-chronicle .ch-basket .ch-show-picks { font-size:.8rem; }
}
@media(max-width:25rem){
  .ch-basket:has(.ch-amend:not([hidden])) > .ch-reset-picks { display:none; }
  #work-chronicle .ch-basket button { padding-inline:.25rem; }
}
@media (forced-colors: active) {
  .ch-circle, .ch-square, .ch-diamond, .ch-decision { border: 2px solid ButtonText; }
  .ch-views button[aria-pressed=true] { border-bottom: 3px solid Highlight; }
}

#work-chronicle .ch-register-open { font-size:.84rem; background:var(--soft); color:var(--trace); }
#work-chronicle .ch-register :is(button,summary), #work-chronicle .ch-question-edit select { min-height:44px; }
.ch-register h3,.ch-register h4,.ch-question-edit p { margin-block:.45rem; }
@media(max-width:25rem){
  .ch-register .ch-panel-title { gap:.3rem; }
  .ch-register .ch-panel-title h2 { font-size:1.05rem; }
  #work-chronicle .ch-register .ch-panel-title button { padding-inline:.35rem; }
}
#work-chronicle .ch-register .ch-decision-row {
  width:100%; text-align:left; display:grid; gap:.35rem; border-top:1px solid var(--line); padding:1rem .4rem;
}
.ch-register .ch-decision-row strong { color:var(--ink); font-size:1rem; }
.ch-register .ch-needs { color:var(--selected); font-weight:650; }
#work-chronicle .ch-register-link { padding-inline:0; text-align:left; }
.ch-register :is(.ch-more,.ch-question-step,.ch-register-source) { margin-block:.65rem; }
.ch-register .ch-question, .ch-question-edit { padding:.9rem 1rem; margin:.6rem 0; background:var(--soft); border-left:3px solid var(--observation); }
.ch-question :is(.ch-field,.ch-question-step),.ch-question-edit .ch-field { margin:.6rem 0; }
.ch-register .ch-question-step { border-top:1px solid var(--line); padding-block:.5rem; }
.ch-filter-questions[aria-pressed=true] { box-shadow:inset 0 -3px var(--observation); }
.ch-terms-editor { margin:.8rem 0; padding:.15rem 1rem .5rem; border-left:3px solid var(--trace); background:var(--soft); }
#work-chronicle .ch-terms-editor select { display:block; width:100%; min-height:44px; }
.ch-terms-editor .ch-hint { margin:.65rem 0; }
.ch-terms-state { padding:.65rem .85rem; background:var(--soft); border-left:3px solid var(--trace); }
.ch-terms-state .ch-field { margin:.35rem 0; }
.ch-terms-state .ch-read-reason { margin-block:.4rem; }
.ch-terms-state .ch-read-reason summary { line-height:1.55; }
#work-chronicle .ch-check-addition { color:var(--link); background:var(--sheet); text-align:left; margin-top:.35rem; }
#work-chronicle .ch-check-addition:enabled:hover { background:var(--chosen); }
.ch-applied { margin:.3rem 0 .6rem; padding-inline-start:1.3rem; }
.ch-applied li::marker { color:var(--trace); }
#work-chronicle .ch-register .ch-register-check { display:block; text-align:left; background:var(--sheet); color:var(--link); border-left:3px solid var(--selected); margin:.55rem 0; }
#work-chronicle .ch-register .ch-register-check:hover { background:var(--chosen); }
.ch-question > strong { display:block; margin-block:.35rem; }
.ch-question-list { margin:1rem 0; }
.ch-question-list h3 { font-size:1rem; }
.ch-omit .ch-pin .ch-value { display:block; }
.ch-omit .ch-pin:has(input:checked), .ch-question-list .ch-pin:has(input:checked) { background:var(--chosen); }
.ch-decision-editor [hidden] { display:none !important; }
.ch-trials,.ch-trial { min-width:0; overflow-wrap:anywhere; margin-bottom:.85rem; }
.ch-trials h3 { margin:0 0 .65rem; }
.ch-trial-summary { display:block; color:var(--trace); margin:.55rem 0; }
.ch-trial .ch-field { margin:.5rem 0; }
.ch-trial-pair { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,14rem),1fr)); gap:.5rem; }
.ch-trial-pair .ch-field { background:var(--soft); padding:.65rem; }
.ch-trial-step { border:0; border-top:1px solid var(--line); padding:.6rem 0 0; min-width:0; margin:1rem 0; }
.ch-trial-step legend { font-weight:650; padding-inline-end:.7rem; color:var(--trace); }
.ch-trial-pin { padding:.2rem .8rem; background:var(--soft); margin-block:.7rem; overflow-wrap:anywhere; }
#work-chronicle :is(.ch-trial-step,.ch-trial,.ch-trials) :is(button,select,input,textarea,summary) {
  min-width:0; max-width:100%; min-height:44px; white-space:normal; overflow-wrap:anywhere;
}
#work-chronicle .ch-trial-step :is(input,select,textarea) { width:100%; box-sizing:border-box; }
#work-chronicle .ch-trial-step textarea { white-space:pre-wrap; }
.ch-trial-step summary,.ch-trial summary { padding-block:.7rem; }
.ch-outlook {
  container-type:inline-size; grid-column:1/-1; min-width:0; padding:1rem 1.2rem;
  background:var(--sheet); border:1px solid var(--line);
}
.ch-forecast-head, .ch-forecast-filters, .ch-forecast-actions { display:flex; flex-wrap:wrap; gap:.35rem; align-items:center; }
.ch-forecast-head { justify-content:space-between; }
.ch-forecast-head h3, .ch-outlook .ch-hint { margin-block:.4rem; }
.ch-forecast-head > *, .ch-forecast-actions > * { min-width:0; }
.ch-forecast-filters { border-bottom:1px solid var(--line); }
#work-chronicle .ch-outlook button { min-height:44px; white-space:normal; }
#work-chronicle .ch-forecast-filters button[aria-pressed=true],
#work-chronicle .ch-forecast-decisions[aria-pressed=true] {
  color:var(--selected); box-shadow:inset 0 -3px var(--selected); font-weight:650;
}
#work-chronicle .ch-forecast-row {
  display:grid; grid-template-columns:minmax(0,1fr) auto; gap:.3rem .75rem; align-items:center;
  width:100%; text-align:left; border-bottom:1px solid var(--line); padding:.75rem .5rem;
}
.ch-forecast-row .ch-code, .ch-forecast-line { grid-column:1/-1; }
.ch-forecast-line { color:var(--ink); font-weight:400; }
#work-chronicle .ch-forecast-row[aria-current] { background:var(--chosen); color:var(--selected); }
.ch-forecast-detail { border-top:1px solid var(--line); padding-top:.75rem; scroll-margin-top:.4rem; }
.ch-forecast-time { border-bottom:1px solid var(--line); }
.ch-forecast-time .ch-hint:empty, .ch-forecast-results { display:none; }
#work-chronicle .ch-forecast-time button { padding-inline:.55rem; }
.ch-forecast-time button:first-child { color:var(--selected); }
.ch-forecast-menu summary { scroll-margin-top:1rem; }
.ch-outlook-status { background:var(--soft); color:var(--trace); font-weight:600; font-size:.82rem; padding:.3rem .55rem; }
.ch-outlook-pair { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:.6rem; margin:.8rem 0; }
.ch-expectation, .ch-finding, .ch-outlook-original { padding:.8rem 1rem; background:var(--soft); border-left:3px solid var(--trace); }
.ch-finding { border-color:var(--observation); }
.ch-expectation .ch-go { margin-top:.8rem; border-top:1px solid var(--line); }
.ch-finding .ch-hint + .ch-field { margin-top:.6rem; }
@media (min-width:68rem) {
  .ch-multi .ch-outlook { border:0; padding:.4rem; }
  .ch-multi .ch-forecast-detail { scroll-margin-top:0; }
}
.ch-outlook .ch-field, .ch-outlook-original .ch-field { margin:0; }
.ch-outlook .ch-field + .ch-field, .ch-outlook-original .ch-field + .ch-field { margin-top:.55rem; }
.ch-forecast-actions { margin-top:.4rem; }
.ch-forecast-actions button, .ch-outlook .ch-more > summary { text-align:left; }
.ch-forecast-menu { padding:.7rem .85rem; background:var(--chosen); }
.ch-forecast-menu summary, .ch-forecast-history > summary { font-weight:650; }
.ch-outlook .ch-forecast-history > summary { min-height:44px; padding-block:.75rem; color:var(--trace); }
.ch-forecast-updates h4 { margin-block:1rem .6rem; scroll-margin-top:3rem; }
.ch-forecast-updates h4 .ch-code { display:block; margin-top:.3rem; font-weight:400; }
.ch-timeline-scope { grid-column:1/-1; padding-top:.75rem; border-top:2px solid var(--line); color:var(--selected); }
.ch-forecast-entry { padding:.85rem 0 .6rem; border-top:1px solid var(--line); }
.ch-forecast-entry > .ch-value { margin:.45rem 0; }
.ch-forecast-entry .ch-forecast-head { justify-content:start; gap:.65rem; }
.ch-forecast-entry .ch-forecast-head .ch-code { color:var(--trace); font-weight:600; }
.ch-outlook .ch-more .ch-value { font:inherit; }
.ch-outlook-editor :is(select,input,textarea) { min-width:0; }
.ch-outlook-editor :is(input,textarea)[readonly] { color:var(--muted); }
@container (max-width:32rem) {
  .ch-outlook-pair { grid-template-columns:minmax(0,1fr); }
  #work-chronicle .ch-forecast-time button { padding-inline:.4rem; }
  .ch-forecast-results { display:inline-flex; align-items:center; }
  #work-chronicle .ch-outlook button { font-size:.84rem; padding-inline:.42rem; }
  .ch-forecast-filters { gap:.1rem; }
  .ch-expectation, .ch-finding { padding:.65rem .8rem; }
}
@media(max-width:30rem){
  .ch-outlook { padding:.7rem; }
  #work-chronicle .ch-forecast-row { grid-template-columns:minmax(0,1fr); justify-items:start; }
}

/* The historical handoff names each work by its admitted goal. */
#work-chronicle:has(.ch-brief) .ch-project { display:none; }
#work-chronicle .ch-brief-open { background:var(--chosen); color:var(--selected); font-weight:650; }
.ch-brief .ch-panel-title { gap:.35rem; margin-bottom:.4rem; }
.ch-brief .ch-hint { margin:.25rem 0; }
.ch-brief pre { white-space:pre-wrap; overflow-wrap:anywhere; font:.8rem/1.5 var(--mono); max-height:48dvh; overflow:auto; }
.ch-brief-overview { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,18rem),1fr)); gap:.5rem; margin-block:.85rem; }
#work-chronicle .ch-brief-card {
  display:grid; align-content:start; gap:.2rem; min-width:0; text-align:start; padding:.7rem .9rem;
  border-inline-start:3px solid var(--trace); background:var(--soft); color:var(--ink); line-height:1.42;
}
.ch-brief-card strong { color:var(--trace); }
.ch-brief-card span { font-weight:400; }
#work-chronicle .ch-brief-card:hover { background:var(--chosen); }
.ch-brief-group { margin-top:1.35rem; }
.ch-brief-group h3 { font:600 1.06rem/1.4 var(--heading); margin:0 0 .4rem; }
.ch-brief-item { padding:.75rem 0; border-top:1px solid var(--line); }
.ch-brief-item p { margin:.2rem 0; white-space:pre-line; }
.ch-brief-item .ch-code { color:var(--trace); }
.ch-brief-links, .ch-brief-nav { display:flex; flex-wrap:wrap; align-items:center; gap:.35rem; }
.ch-brief-links { margin-top:.5rem; }
#work-chronicle .ch-brief-source { padding:.4rem .6rem; font-size:.84rem; background:var(--soft); }
@media(max-width:32rem){
  .ch-brief { padding:.7rem; }
  .ch-brief .ch-panel-title h2 { font-size:1.05rem; }
  #work-chronicle .ch-brief button, #work-chronicle .ch-brief-open { min-height:2.75rem; padding-inline:.5rem; }
  .ch-brief summary { padding-block:.6rem; }
  .ch-brief-overview { gap:.35rem; }
}
`;
