export const storyStyle = `
.intro-story {
  text-align: center; padding-block: .35rem .4rem; border-bottom: 1px solid var(--line);
  background: radial-gradient(ellipse 14% 38% at 13% 46%,color-mix(in srgb,var(--link) 8%,transparent),transparent),
              radial-gradient(ellipse 14% 38% at 87% 46%,color-mix(in srgb,var(--trace) 9%,transparent),transparent);
}
.intro-story [hidden], .intro-story[data-early] .story-update { display: none !important; }
.story-line, .story-tools { display: flex; justify-content: space-between; align-items: center; gap: .5rem; font-size: .88rem; }
.story-line { color: var(--muted); }
.story-line > span { color: var(--link); font-size: .75rem; font-weight: 700; text-transform: uppercase; letter-spacing: .1em; }
.story-line b { color: var(--trace); margin: 0 .3rem; }
.story-line time, .story-field time { white-space: nowrap; }
.intro-story h1 { font: 620 clamp(1.8rem,3.45vw,2.9rem)/1.15 var(--heading); text-wrap: balance; letter-spacing: -.045em; margin: .45rem 0; }
.intro-story h1:lang(ar) { line-height: 1.45; letter-spacing: normal; }
.story-question { margin: 0 auto .65rem; color: var(--muted); text-wrap: balance; }
.story-time { display: flex; align-items: center; justify-content: center; gap: .4rem; color: var(--muted); font-size: .92rem; flex-wrap: wrap; }
.intro-story .story-time button, .story-sources a {
  border: 1px solid var(--line); border-radius: 2rem; padding: .45rem .95rem;
  color: var(--link); background: var(--surface); font-size: .91rem; min-height: 44px;
}
.story-time button[aria-pressed=true] { font-weight: 650; color: var(--link); background: color-mix(in srgb,var(--link) 10%,var(--surface)); border-color: currentColor; }
.story-field { display: grid; grid-template-columns: 26% 48% 26%; align-items: start; margin: .35rem auto .65rem; }
.story-field > a { display: flex; flex-direction: column; color: var(--link); }
.story-field > .story-agents { color: var(--trace); }
.story-field > a svg, .story-sources { height: clamp(11rem,24svh,15rem); width: 100%; }
.story-field > a strong { font-size: 1.06rem; font-weight: 650; letter-spacing: -.015em; }
.story-field > a small { font-size: .88rem; color: var(--muted); }
.story-sources { position: relative; }
.story-sources svg { width: 100%; height: 100%; }
.intro-story .story-sources a { min-width: 44px; }
.story-sources a {
  position: absolute; left: 26%; top: 18.5%; transform: translate(-50%,-50%); width: max-content; max-width: 45%;
  font-weight: 600; line-height: 1.1; justify-content: center; box-shadow: 0 .24rem 1rem #4339990d;
}
.story-sources a::before { content: ''; margin-inline-end: .42rem; width: .42rem; height: .42rem; flex: none; border-radius: 50%; background: currentColor; }
.story-sources a:first-of-type { left: 50%; top: 50%; }
.story-sources a:nth-of-type(3) { top: 81.5%; }
.story-sources a:last-of-type { left: 82%; top: 50%; max-width: 35%; color: var(--trace); }
.story-sources a[aria-current], .story-actions #story-compare { color: var(--surface); background: var(--link); border-color: var(--link); }
.story-reading {
  background: var(--surface); padding: .8rem 1.25rem; border: 1px solid var(--line); border-radius: 1rem;
  box-shadow: 0 .4rem 1.6rem #49389708; text-align: start;
}
.story-reading > div { display: grid; grid-template-columns: auto minmax(0,1fr) auto; align-items: center; gap: 1.25rem; }
.story-reading time { display: block; font-size: .86rem; color: var(--muted); }
.story-reading p { margin: 0; border-inline-start: 1px solid var(--line); padding-inline-start: 1.25rem; font-size: .94rem; line-height: 1.42; }
.story-reading a { font-weight: 600; gap: .3rem; font-size: .95rem; }
.intro-story:not([data-early]) [data-published]::after {
  content: ''; position: absolute; top: 1px; right: 4px; border: 2px solid var(--surface);
  width: .75rem; height: .75rem; border-radius: 50%; background: var(--trace);
}
.story-changes { grid-column: 1/-1; border-top: 1px solid var(--line); overflow-wrap: anywhere; }
.story-changes summary { cursor: pointer; font-weight: 600; line-height: 1.4; padding: .75rem 0; }
.story-changes time { display: inline; margin-inline-start: .5rem; }
.story-changes > div { padding-bottom: .5rem; white-space: normal; }
.intro-story[data-early] .story-changes { display: none; }
.story-actions { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: .75rem; margin: .75rem auto .2rem; }
.story-actions a {
  gap: .8rem; padding: .85rem 1.15rem; text-align: start;
  color: var(--title); background: var(--surface); border: 1px solid var(--line); border-radius: .9rem;
}
.story-actions a:hover, .story-sources a:hover { border-color: currentColor; }
.story-actions svg { width: 1.6rem; flex: none; }
.story-actions strong { font-size: 1.12rem; }
.story-actions strong + span { font-size: .88rem; line-height: 1.34; }
#story-compare strong + span { color: inherit; }
.intro-story dialog { text-align: start; }
#story-brief label { display: flex; align-items: center; gap: .6rem; min-height: 44px; }
#story-brief label[for] { font-weight: 600; margin-top: .75rem; }
#story-brief .hint { margin: 0; }
#story-brief textarea[readonly] { font-size: .9rem; }
#story-wrong { color: var(--selected); }
#story-matched, .story-access { color: var(--trace); }
.story-agent-origin { display: flex; justify-content: space-between; gap: .3rem; flex-wrap: wrap; border-block: 1px solid var(--line); }
#story-brief textarea { width: 100%; display: block; margin: .5rem 0 1rem; }
@container entry (max-width: 47rem) {
  .intro-story { padding-top: .55rem; }
  .intro-story h1 { font-size: clamp(1.52rem,6vw,2rem); margin: .7rem auto .35rem; }
  .story-question { font-size: .93rem; }
  .story-line { font-size: .78rem; }
  .story-line > span { font-size: .66rem; letter-spacing: .045em; }
  .story-line b { margin: 0; }
  .story-time { gap: .25rem; font-size: .82rem; }
  .intro-story .story-time button { font-size: .82rem; padding-inline: .58rem; }
  .story-field { grid-template-columns: 1fr 1fr; margin-top: .4rem; }
  .story-field > a svg { height: clamp(7rem,30vw,9.75rem); }
  .story-field > a strong { font-size: 1rem; }
  .story-field > a small { font-size: .79rem; }
  .story-sources { grid-row: 2; grid-column: 1/-1; height: 9rem; margin-top: .25rem; }
  .story-sources a { font-size: .83rem; padding: .3rem .45rem; left: 23%; }
  .story-sources a:last-of-type { left: 82%; max-width: 35%; }
  .story-sources a::before { display: none; }
  .story-time > span { line-height: 1.16; }
  .story-time { display: grid; grid-template-columns: auto auto auto; }
  .story-reading { overflow-wrap: anywhere; padding: .65rem .9rem .8rem; }
  .story-reading > div { grid-template-columns: minmax(0,1fr) auto; gap: .35rem; }
  .story-reading p { border: 0; padding: 0; grid-row: 2; grid-column: 1/-1; font-size: .91rem; }
  .story-actions { gap: .5rem; grid-template-columns: minmax(0,1fr); }
  .story-actions a { padding: .75rem 1rem; }
  .story-actions strong { font-size: 1.04rem; }
}
@container entry (max-width: 20rem) {
  .story-time { grid-template-columns: auto auto; }
  .story-time > span { grid-column: 1/-1; }
}
@media (forced-colors: active) {
  .story-sources a[aria-current], .story-time button[aria-pressed=true] { outline: 2px solid Highlight; }
}
`;
