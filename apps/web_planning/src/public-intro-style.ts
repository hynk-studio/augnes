// The introduction is only on the signed-out recipient home.
export const introStyle = `
body > .intro-header {
  display: flex; min-height: clamp(5rem,11svh,7rem); border: 0; gap: .25rem clamp(.75rem,2vw,2rem);
}
.intro-header .intro-controls { margin-inline-start: auto; gap: clamp(.65rem,2vw,2rem); }
.intro-header .header-tools.with-shortcuts { display: flex; margin: 0; }
.intro-header button[popovertarget] {
  padding: 0; background: transparent; color: var(--title); border: 0; font-size: .94rem;
}
.intro-header button[popovertarget]:hover { color: var(--link); text-decoration: underline; }
@supports selector(:popover-open) {
  .intro-header button.header-toggle { display: inline-grid; width: 44px; place-items: center; }
  .intro-header #header-options:not(:popover-open) { display: none; }
  .intro-header #header-options:popover-open {
    position: absolute; inset: clamp(4rem,9svh,6rem) max(var(--gutter), (100vw - var(--page-width)) / 2 + var(--gutter)) auto auto;
  }
}
@supports not selector(:popover-open) {
  .intro-header .intro-controls button { display: none; }
}
.public-page main.public-entry:has(> .entry-intro) { padding-block-start: 0; max-width: 79rem; }
.entry-intro {
  display: grid; grid-template-columns: minmax(0,1.38fr) minmax(0,1fr); column-gap: 7%;
  align-items: start; min-height: min(89svh,57rem); padding-block: clamp(3rem,43svh - 13.875rem,15rem) 4rem;
}
.intro-lead { padding-top: clamp(1rem,3vh,2rem); }
.intro-lead h1 {
  font-size: clamp(2rem,3.8vw,3.35rem); font-weight: 580; letter-spacing: -.057em; line-height: 1.13;
}
.intro-lead p {
  font-size: clamp(1.05rem,1.33vw,1.15rem); line-height: 1.6; color: var(--muted);
  max-width: 46ch; text-wrap: pretty; margin: 1.5rem 0 0;
}
.entry-intro a, .intro-ways a, .intro-panel a {
  display: inline-flex; align-items: center; min-height: 44px; text-decoration: none; font-weight: 500;
}
:is(.entry-intro,.intro-ways,.intro-panel) a:not([data-task],.action-link):hover { text-decoration: underline; }
.intro-jump { display: flex; flex-wrap: wrap; margin-top: 1.25rem; gap: 0 1.6rem; }
.intro-jump a { gap: .5rem; }
.intro-jump a::after { content: '↓' / ''; }
.intro-jump .intro-review { font-weight: 650; color: var(--selected); }
.intro-jump .intro-review::after { content: '→' / ''; }
[dir=rtl] .intro-jump .intro-review::after { content: '←' / ''; }
.entry-intro nav { border-top: 1px solid var(--line); }
.entry-intro [data-task] {
  width: 100%; gap: clamp(.9rem,1.6vw,1.5rem); padding: 1.5rem .25rem;
  min-height: 6.4rem; border-bottom: 1px solid var(--line); color: var(--title);
}
.intro-mark { width: 3.5rem; flex-shrink: 0; color: var(--trace); }
.mark-explore { color: var(--link); }
.mark-start { color: var(--selected); }
.entry-intro strong { display: block; font: 580 clamp(1.25rem,1.64vw,1.42rem)/1.32 var(--heading); letter-spacing: -.033em; }
.entry-intro strong + span { display: block; color: var(--muted); font-size: .97rem; font-weight: 400; margin-top: .2rem; }
.entry-intro [data-task]:is(:hover,:focus-visible) strong { text-decoration: underline; color: var(--link); }
.intro-extra, .intro-switch, .intro-links, .way-links, .way-links nav {
  display: flex; flex-wrap: wrap; align-items: center; gap: 0 1.25rem;
}
.intro-extra, .intro-switch { justify-content: space-between; margin-top: .75rem; font-size: .93rem; }
:is(.intro-extra,.intro-switch) a { color: var(--muted); }
.intro-ways { padding-bottom: 1rem; }
.intro-ways :is(h2,h3), #activities { scroll-margin-top: 1.5rem; }
.intro-ways h2 { margin-bottom: 1.5rem; }
.intro-ways > section {
  display: grid; grid-template-columns: minmax(0,2fr) minmax(0,3fr); gap: .55rem 8%;
  padding-block: 1.5rem; border-top: 1px solid var(--line);
}
.intro-ways h3 { margin: .5rem 0 0; font-weight: 600; }
.intro-ways .hint { margin: .4rem 0; font-size: .97rem; max-width: 43ch; }
.way-links { align-content: start; font-size: .95rem; }
.way-links [type="application/json"] { color: var(--muted); font-size: .89rem; }
.intro-activities { border-top: 1px solid var(--line); }

@container entry (max-width: 47rem) {
  .entry-intro {
    grid-template-columns: minmax(0,1fr); gap: clamp(1.25rem,4vh,3rem); align-content: start;
    max-width: 34rem; margin-inline: auto; padding-block: clamp(1.5rem,5svh,3.75rem) 3rem;
  }
  .intro-lead { padding-top: 0; }
  .intro-lead h1 { font-size: clamp(1.7rem,8.6vw,3rem); }
  .intro-lead p { margin-top: 1rem; font-size: 1rem; line-height: 1.5; }
  .intro-jump { margin-top: .55rem; }
  .entry-intro [data-task] { min-height: 5.5rem; padding: 1.2rem 0; gap: 1rem; }
  .intro-mark { width: 2.8rem; }
  .entry-intro strong + span { font-size: .92rem; line-height: 1.4; }
  .intro-ways > section { grid-template-columns: minmax(0,1fr); gap: .3rem; padding-block: 1rem; }
  .intro-ways h3 { margin-top: .15rem; }
  .intro-ways .hint { max-width: 58ch; }
  .way-links nav { width: 100%; }
}
@media (max-width: 42rem) {
  body > .intro-header { min-height: 4rem; gap: .35rem; padding-block: .5rem; }
  .intro-header .brand-logo, .intro-header .brand-logo img { width: clamp(4.5rem,24vw,7.5rem); }
  .intro-header .intro-controls > :is(a,button) { padding: 0; font-size: .88rem; }
  .intro-extra { gap: 0 .65rem; font-size: .87rem; }
}
@media (max-width: 22rem) {
  body > .intro-header { column-gap: .2rem; }
  .intro-header .intro-controls { gap: .65rem; }
  .intro-header .intro-controls > :is(a,button) { font-size: .81rem; }
  .intro-header .brand-logo, .intro-header .brand-logo img { width: 4.4rem; }
  .intro-jump { gap: 0 1rem; font-size: .93rem; }
}
@media (max-width: 32rem) and (max-height: 45rem) {
  .entry-intro { padding-top: 1rem; gap: 1rem; }
  .intro-lead p { margin-top: .75rem; line-height: 1.42; }
  .intro-jump { margin-top: .25rem; }
  .entry-intro [data-task] { padding-block: .85rem; min-height: 4.6rem; }
}
@media (max-width: 24rem) and (max-height: 41rem) {
  .entry-intro { padding-top: .85rem; gap: .75rem; }
  .entry-intro [data-task] { padding-block: .6rem; }
}
@container entry (max-width: 21rem) {
  .intro-jump { column-gap: .85rem; }
  .intro-jump a { text-wrap: balance; }
  .entry-intro [data-task] { gap: .75rem; }
  .intro-mark { width: 2.25rem; }
  .intro-lead p { font-size: .95rem; }
  .entry-intro strong + span { font-size: .875rem; }
}

html:has(.intro-panel:modal) { overflow: hidden; }
dialog.intro-panel {
  background: var(--surface); color: var(--ink); padding: 1.25rem 1.75rem;
  width: min(39rem,94%); max-width: none; max-height: 92dvh; overflow: auto; overscroll-behavior: contain;
  border: 1px solid var(--line); border-radius: .65rem; box-shadow: 0 1rem 5rem #25254138;
}
.intro-panel::backdrop { background: rgb(29 30 55 / 36%); }
.intro-panel-head, .intro-panel h2 { display: flex; gap: .8rem; align-items: center; }
.intro-panel-head { justify-content: space-between; margin-bottom: 1rem; }
.intro-panel h2 { font-size: 1.45rem; margin: 0; }
.intro-panel .intro-mark { width: 2.85rem; }
.intro-panel .intro-close { width: 44px; padding: 0; border: 0; display: grid; place-items: center; flex-shrink: 0; }
.intro-panel .intro-switch { border-top: 1px solid var(--line); padding-top: .5rem; gap: 0 .8rem; }
.intro-panel .intro-links { gap: .5rem 1rem; }
.intro-panel .hint { line-height: 1.45; }
.intro-demo { border-top: 1px solid var(--line); margin-top: 1rem; padding-top: .6rem; }
.intro-demo h3 { margin: .25rem 0 .75rem; }
.intro-panel .fold-plate { padding: 1rem; margin-bottom: .35rem; }
.intro-demo .fold-line { grid-template-columns: minmax(0,1fr) minmax(0,1.25fr) minmax(0,1fr); }
.intro-demo [data-output] p { font-size: .92rem; margin: .8rem 0; }
.intro-cases { display: flex; gap: .5rem; }
.intro-cases button {
  flex: 1; padding: .5rem .25rem; font-size: .89rem; background: transparent; border-color: #8c90af; color: inherit;
}
.intro-cases button[aria-pressed=true] { background: #d2d4ff; color: #262738; font-weight: 650; }
.intro-cases button:hover { text-decoration: underline; }
.intro-question { text-align: center; font-size: .89rem; }
.intro-question svg { max-height: 7rem; margin-bottom: .5rem; }
.intro-panel label { display: block; margin: 1.25rem 0 .45rem; font-weight: 600; }
.intro-panel textarea { display: block; resize: vertical; }
.intro-project { margin-top: .75rem; font-size: .94rem; }
.intro-project p { margin: 0; color: var(--muted); }
#intro-status:empty { display: none; }
.entry-return a {
  width: 100%; flex-direction: column; align-items: start; padding: .8rem 0; border-top: 1px solid var(--line);
}
.entry-return .return-note { color: var(--muted); font-size: .94rem; font-weight: 400; }
@media (max-width: 43rem) {
  dialog.intro-panel {
    inset: auto 0 0; margin: 0; width: 100%; max-height: 96dvh;
    padding: .75rem 1rem max(.75rem,env(safe-area-inset-bottom)); border-radius: .8rem .8rem 0 0;
  }
  .intro-panel .intro-switch { font-size: .88rem; }
  .intro-panel h2 { font-size: 1.22rem; gap: .5rem; }
  .intro-panel .intro-mark { width: 2.25rem; }
  .intro-panel-head { margin-bottom: .75rem; }
  .intro-panel .fold-plate { padding: .75rem; }
  .intro-cases { gap: .35rem; }
  .intro-panel .intro-cases button { padding: .4rem .15rem; font-size: .84rem; }
  .intro-cases button:nth-child(2) { flex: 1.32; }
}
/* Allow translated labels to wrap without moving their actions off screen. */
.intro-header .intro-controls { min-width: 0; flex-wrap: nowrap; }
.intro-header .language-trigger { white-space: nowrap; flex-shrink: 0; }
:lang(ko):is(.intro-header,.entry-intro,.intro-ways,.intro-panel) { word-break: keep-all; overflow-wrap: anywhere; }
.intro-header .intro-agent, .intro-panel button, .entry-intro a, .way-links a {
  white-space: normal; overflow-wrap: anywhere; min-width: 0;
}
.intro-header .intro-agent { text-align: center; line-height: 1.25; }
.intro-header .header-tools, .intro-header .wordmark { flex-shrink: 0; }
.intro-lead h1 { text-wrap: balance; }
:lang(ar):is(.intro-lead h1,.entry-intro strong,.intro-panel h2,.intro-ways h3) {
  letter-spacing: normal; line-height: 1.4;
}
.intro-demo .fold-line > div { overflow-wrap: anywhere; }
.intro-header:dir(rtl) #header-options:popover-open { left: var(--gutter); right: auto; }
@media (max-width: 42rem) {
  .intro-header .intro-controls { gap: .55rem; flex: 1; justify-content: end; }
  .intro-header .intro-controls > .intro-agent { max-width: 8rem; }
}
@media (prefers-reduced-motion: no-preference) {
  .intro-mark { transition: scale .2s ease; }
  .entry-intro [data-task]:is(:hover,:focus-visible) .intro-mark { scale: 1.1; }
  .intro-panel:modal .fold-plate svg { animation: intro-trace .42s ease-out; }
  @keyframes intro-trace { from { clip-path: inset(0 100% 0 0); } to { clip-path: inset(0); } }
}
@media (forced-colors: active) {
  .intro-cases button[aria-pressed=true] { outline: 2px solid Highlight; }
}
`;
