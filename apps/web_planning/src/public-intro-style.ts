import { storyStyle } from './public-intro-story-style';

// The introduction is only on the signed-out recipient home.
export const introStyle = `
body > .intro-header {
  display: flex; min-height: clamp(4rem,8svh,5rem); border: 0; gap: .25rem clamp(.75rem,2vw,2rem);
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
.entry-intro { padding-block: 0 4rem; max-width: 70rem; margin-inline: auto; }
.intro-lead { text-align: center; padding-top: clamp(1rem,3svh,2.25rem); }
.intro-lead > :is(h1,h2) { font: 580 clamp(1.5rem,2.6vw,2.1rem)/1.14 var(--heading); letter-spacing: -.05em; }
.intro-lead p { color: var(--muted); line-height: 1.5; margin: .8rem auto 0; text-wrap: balance; }
.intro-world {
  display: grid; grid-template-columns: 30% 40% 30%; max-width: 54rem; margin: 1rem auto;

}
.intro-world svg { display: block; width: 5rem; height: auto; grid-column: 1/-1; margin-inline: auto; }
.entry-intro .intro-world a { justify-content: center; font-size: .92rem; line-height: 1.25; font-weight: 600; }
.intro-world a:nth-of-type(2) { color: var(--title); }
.intro-world a:last-child { color: var(--trace); }
.intro-case > span { color: var(--trace); font-size: .86rem; font-weight: 650; }
.intro-case h2 { font: 600 clamp(1.28rem,2vw,1.75rem)/1.25 var(--heading); margin: .35rem 0 1rem; text-wrap: balance; }
.entry-intro a, .intro-ways a, .intro-panel a {
  display: inline-flex; align-items: center; min-height: 44px; text-decoration: none; font-weight: 500;
}
:is(.entry-intro,.intro-ways,.intro-panel) a:not([data-task],.action-link):hover { text-decoration: underline; }
.intro-roles, .entry-intro nav { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: .85rem; }
.intro-roles { margin-bottom: 1.3rem; }
.intro-roles a {
  --accent: var(--link); gap: .85rem; text-align: start; padding: 1rem; color: var(--accent);
  border: 1px solid var(--line); border-radius: 1rem; background: var(--surface);
}
.intro-roles .intro-personal { --accent: var(--selected); }
.intro-roles .intro-review { --accent: var(--trace); }
.intro-roles a:is(:hover,:focus-visible) { border-color: var(--accent); }
.intro-roles svg {
  flex: 0 0 2.6rem; width: 2.6rem; height: 2.6rem; padding: .62rem;
  border-radius: 50%; background: color-mix(in srgb, currentColor 9%, transparent);
}
.intro-roles a::after { content: '→' / ''; margin-inline-start: auto; }
.intro-roles a:dir(rtl)::after { content: '←' / ''; }
.intro-roles strong { color: var(--title); }
.entry-intro .intro-roles strong + span { font-size: .88rem; }
.entry-intro nav { border-top: 1px solid var(--line); row-gap: 0; }
.intro-extra { grid-column: 1/-1; }
.entry-intro .intro-extra { margin-top: 0; justify-content: center; column-gap: 2rem; }
.entry-intro [data-task] {
  width: 100%; gap: .75rem; padding: .55rem .25rem; justify-content: center;
  min-height: 3.5rem; border-bottom: 1px solid var(--line); color: var(--title);
}
.entry-intro [data-task] strong + span { display: none; }
.intro-mark { width: 2.5rem; flex-shrink: 0; color: var(--trace); }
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
  .entry-intro { max-width: 34rem; padding-bottom: 3rem; }
  .intro-lead > :is(h1,h2) { font-size: clamp(1.55rem,6vw,2.35rem); }
  .intro-lead p { margin-top: .7rem; font-size: .95rem; }
  .intro-world { margin: 1rem auto .6rem; }
  .entry-intro .intro-world a { font-size: .83rem; }
  .intro-case { text-align: start; }
  .intro-case h2 { margin: .25rem 0 .8rem; }
  .intro-roles { grid-template-columns: minmax(0,1fr); }
  .intro-roles { gap: .6rem; }
  .intro-roles a { padding: .7rem .95rem; }
  .intro-roles strong { font-size: 1.08rem; }
  .entry-intro nav { column-gap: .45rem; }
  .entry-intro [data-task] { justify-content: center; min-height: 44px; padding: .4rem 0; text-align: center; }
  .entry-intro [data-task] strong { font-size: .94rem; text-wrap: balance; }
  .entry-intro [data-task] :is(.intro-mark,strong + span) { display: none; }
  .entry-intro .intro-extra { display: grid; column-gap: .45rem; grid-template-columns: repeat(2,minmax(0,1fr)); }
  .intro-extra a { justify-content: center; }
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
  .intro-roles a { gap: .65rem; padding-inline: .65rem; }
}
/* Retain the task bar, three routes and help on short screens. */
@media (max-height: 46rem) {
  body > .intro-header { min-height: 4rem; padding-block: .45rem; }
  .intro-lead { padding-top: .8rem; }
  .intro-lead > :is(h1,h2) { font-size: clamp(1.25rem,3vw,2rem); }
  .intro-lead p { display: none; }
  .intro-world { margin-block: .55rem .15rem; max-width: 36rem; }
  .intro-case h2 { font-size: clamp(1.1rem,2vw,1.4rem); margin-block: .12rem .65rem; }
  .intro-roles { margin-block: .3rem; gap: .38rem; }
  .intro-roles a { padding-block: .38rem; }
  .intro-roles svg { flex-basis: 2rem; width: 2rem; height: 2rem; padding: .42rem; }
  .intro-extra { margin-top: .4rem; }
  .entry-intro [data-task] { padding-block: .4rem; min-height: 44px; }
  @container entry (max-width: 47rem) {
    .entry-intro .intro-roles strong + span { display: none; }
    .intro-roles strong { font-size: 1rem; }
    .intro-world { max-width: 23rem; }
  }
}
@container entry (max-width: 21rem) {
  .intro-roles { column-gap: .85rem; }
  .intro-roles a { text-wrap: balance; }
  .entry-intro [data-task] strong { font-size: .86rem; }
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
.intro-lead > :is(h1,h2) { text-wrap: balance; }
:lang(ar):is(.intro-lead > :is(h1,h2),.entry-intro strong,.intro-panel h2,.intro-ways h3) {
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
${storyStyle}
`;
