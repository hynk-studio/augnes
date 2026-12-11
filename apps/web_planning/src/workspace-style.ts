import { workspaceAssetRoot } from './workspace-brand';

export const style = `
@font-face {
  font-family: Sora; font-style: normal; font-weight: 100 800; font-display: swap;
  src: url("${workspaceAssetRoot}sora.woff2") format("woff2");
}
@font-face {
  font-family: Geist; font-style: normal; font-weight: 100 900; font-display: swap;
  src: url("${workspaceAssetRoot}geist.woff2") format("woff2");
}
@font-face {
  font-family: "IBM Plex Mono"; font-style: normal; font-weight: 400; font-display: swap;
  src: url("${workspaceAssetRoot}ibm-plex-mono.woff2") format("woff2");
}
:root {
  color-scheme: light dark;
  --ink: #34364b; --muted: #55586b; --line: #c8cad4; --paper: #f0eff2; --surface: #faf9fb;
  --link: #454862; --green: var(--link); --soft: #e7e7ee; --action: #454862; --action-ink: #fff;
  --warning: #f6ecd6; --warning-line: #956b27; --control-line: #838698; --focus: #166675;
  --selected: #454862; --desk: #282a3a; --desk-ink: #f0eff2; --desk-muted: #c1c4d5;
  --desk-line: #595d71; --desk-link: #9ccbfa; --observation: #66e6f2;
  --mono: "IBM Plex Mono", ui-monospace, Consolas, monospace;
}
@media (prefers-color-scheme: dark) {
  :root {
    --ink: #f0eff2; --muted: #c1c4d5; --line: #484b5f; --paper: #212330; --surface: #292b3b;
    --link: #9ccbfa; --soft: #333548; --action: #454862; --action-ink: #f0eff2;
    --warning: #3d342b; --warning-line: #d7ad6c; --control-line: #777d96; --focus: #66e6f2; --selected: #e2aac0;
  }
}
*, *::before, *::after { box-sizing: border-box; }
body { margin: 0; background: var(--paper); color: var(--ink); font: 16px/1.55 Geist, system-ui, sans-serif; }
a { color: var(--link); text-underline-offset: .2em; }
header { display: flex; align-items: center; flex-wrap: wrap; gap: .6rem 1.25rem; padding: .7rem clamp(1rem,4vw,3rem); border-bottom: 1px solid var(--line); }
header > :last-child:not(:only-child) { margin-inline-start: auto; }
header div { font-size: .9rem; overflow-wrap: anywhere; }
header div a { margin-inline-start: .7rem; }
.wordmark { display: inline-flex; align-items: center; gap: .5rem; text-decoration: none; }
.wordmark span { font-size: .9rem; }
.brand-logo, .brand-logo img { display: block; width: 6rem; height: auto; }
header nav, .workspace-nav, .participant-nav { display: flex; flex-wrap: wrap; align-items: center; gap: .35rem .8rem; }
header nav a { padding: .32rem .15rem; }
header [aria-current="page"] { color: var(--selected); font-weight: 600; text-decoration: underline; }
main { min-width: 0; padding: clamp(1rem,3vw,2rem) clamp(1rem,4vw,3rem); }
.layout { display: grid; grid-template-columns: minmax(15rem,22%) minmax(0,1fr); max-width: 88rem; margin: auto; }
.layout > nav { min-width: 0; padding: 1.4rem 1.2rem; border-right: 1px solid var(--line); }
.layout > nav ul { list-style: none; padding: 0; }
.layout > nav li { margin: 0 0 .65rem; }
.layout > nav li button { max-width: 100%; text-align: start; white-space: normal; overflow-wrap: anywhere; }
#work-navigation { margin: 0; padding: 0; border: 0; }
@media (min-width: 721px) { #work-navigation[open] > summary { display: none; } }
#project-entry, .public-entry, .public-directory, .public-record { max-width: 68rem; margin-inline: auto; overflow-wrap: anywhere; }
.public-entry > p, .public-record > p, #project-entry > p { max-width: 72ch; }
.news-watch-draft { max-width: 48rem; margin-inline: auto; }
.record-context { color: var(--muted); font-size: .88rem; }
.explore-search { max-width: 44rem; margin-block: 1rem; }
.explore-search label { margin-block: .45rem .25rem; }
.explore-search .actions { margin: .55rem 0; }
.entry-feature { display: grid; grid-template-columns: minmax(0,1fr) minmax(0,.95fr); gap: clamp(1rem,4vw,3.4rem); align-items: start; margin: .35rem 0 1.45rem; }
.entry-feature > * { min-width: 0; }
.entry-routes { display: flex; flex-wrap: wrap; align-items: baseline; gap: .35rem 1rem; list-style: none; padding: 0; margin: .85rem 0; }
.entry-routes > li { min-width: 0; }
.entry-routes a { display: inline-flex; align-items: center; min-height: 44px; font-size: .92rem; }
.entry-routes > li:first-child > a { border-radius: .45rem; padding: .45rem .8rem; background: var(--action); color: var(--action-ink); font-weight: 600; text-decoration: none; }
.entry-routes > li:first-child > a:hover { background: #393b52; }
.entry-routes #request-status { max-width: 32ch; color: var(--muted); font-size: .85rem; }
.public-entry ul[aria-label="Other public research questions"] { list-style: none; display: grid; grid-template-columns: repeat(auto-fit,minmax(min(100%,15rem),1fr)); gap: .75rem 1.35rem; padding: .7rem 0 0; margin: .6rem 0; border-top: 1px solid var(--line); }
.public-specimen { margin: 0; padding: clamp(1rem,2.3vw,1.6rem); border-radius: .5rem; background: var(--desk); color: var(--desk-ink); overflow-wrap: anywhere; }
.public-specimen :is(h2,h3,strong) { color: var(--desk-ink); }
.public-specimen :is(figcaption,dt,small) { color: var(--desk-muted); }
.public-specimen a { color: var(--desk-link); }
.public-specimen :focus-visible { outline-color: var(--observation); }
.public-specimen dl { margin-block: .65rem; }
.public-specimen dd { font-family: var(--mono); }
.public-specimen table { width: 100%; border-collapse: collapse; text-align: start; }
.public-specimen caption { text-align: start; margin-block: .4rem; }
.public-specimen :is(th,td) { padding: .3rem .45rem .3rem 0; text-align: start; vertical-align: top; border-bottom: 1px solid var(--desk-line); }
.public-specimen td { font-family: var(--mono); }
.explore-catalog { max-width: 68rem; margin-inline: auto; overflow-wrap: anywhere; }
.public-entry > .public-specimen { max-width: 44rem; margin-block-start: 1.5rem; }
.explore-catalog :is(ul,ol):not(.entry-routes), #projects { list-style: none; display: grid; grid-template-columns: repeat(auto-fit,minmax(min(100%,17rem),1fr)); gap: .85rem 1.75rem; margin: .8rem 0; padding: 0; }
.explore-catalog li, #projects > li { min-width: 0; align-self: start; }
.explore-catalog li > .record-context { display: block; }
#projects > li { border-top: 1px solid var(--line); padding-block: .65rem; }
#projects > li > a:first-child { display: inline-block; margin-inline-end: .65rem; font: 600 1rem/1.45 Sora,system-ui,sans-serif; }
#projects > li > a + a { font-size: .9rem; }
#projects details { margin: .3rem 0; padding: 0; border: 0; }
#projects summary { padding-block: .3rem; }
h1, h2, h3, h4 { color: var(--ink); font-family: Sora, system-ui, sans-serif; line-height: 1.35; font-weight: 600; letter-spacing: -.025em; overflow-wrap: anywhere; }
h1, #editor-title { margin: .35rem 0 .65rem; font-size: 1.25rem; }
h2, .saved-context h2 { margin: 1.35rem 0 .5rem; font-size: 1.125rem; }
h3 { margin: .85rem 0 .3rem; font-size: 1rem; }
h4 { font-size: .95rem; }
h1.workspace-welcome-title { font-size: clamp(2.125rem,5vw,2.875rem); line-height: 1.1; letter-spacing: -.055em; max-width: 18ch; margin-block: .65rem; }
p { margin-block: .55rem; }
.eyebrow, .hint, #saved-label, .local-banner, footer { font-size: .82rem; color: var(--muted); }
.intro p { color: var(--muted); }
button, input, textarea, select { font: inherit; color: var(--ink); }
button, input, textarea, select { border: 1px solid var(--control-line); border-radius: .35rem; background: var(--surface); }
button { padding: .44rem .75rem; min-height: 44px; max-width: 100%; cursor: pointer; overflow-wrap: anywhere; }
button:hover { background: var(--soft); }
button:disabled { opacity: .6; cursor: default; }
.primary { background: var(--action); color: var(--action-ink); font-weight: 600; min-width: 7rem; }
.primary:hover { background: #393b52; }
input, textarea, select { max-width: 100%; width: 100%; padding: .48rem .65rem; }
input[type=checkbox] { width: auto; margin-inline-end: .5rem; }
textarea { resize: vertical; }
fieldset { border: 0; margin: 0; padding: 0; min-width: 0; }
label { display: block; font-weight: 500; margin: 1rem 0 .32rem; }
details { margin: .95rem 0; border-top: 1px solid var(--line); padding-top: .6rem; }
summary { width: fit-content; max-width: 100%; cursor: pointer; font-size: .92rem; font-weight: 500; min-height: 34px; overflow-wrap: anywhere; }
dl { display: grid; grid-template-columns: minmax(6rem,9rem) minmax(0,1fr); gap: .32rem .75rem; font-size: .92rem; }
dt { color: var(--muted); }
dd { margin: 0; overflow-wrap: anywhere; }
code, pre { font-family: var(--mono); font-size: .87em; overflow-wrap: anywhere; }
pre { white-space: pre-wrap; }
:focus-visible { outline: 2px solid var(--focus); outline-offset: 3px; }
.skip { position: absolute; inset-block-start: -6rem; inset-inline-start: .7rem; }
.skip:focus { top: .5rem; padding: .5rem .7rem; background: var(--surface); z-index: 2; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
[hidden] { display: none!important; }
.definition-grid, .note-metadata { display: grid; grid-template-columns: 1fr 1fr; gap: 1.15rem; }
.section-heading, .editor-heading, .note-heading, .nav-heading { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .55rem 1rem; }
.section-heading { margin: 1.5rem 0 .8rem; }
.section-heading p { margin: 0; color: var(--muted); font-size: .85rem; }
.note { border-top: 1px solid var(--line); padding: .55rem 0 1.2rem; }
.actions { display: flex; gap: .55rem; flex-wrap: wrap; margin: 1rem 0; }
.callout { padding: .8rem 1rem; border-inline-start: 3px solid var(--warning-line); background: var(--warning); margin: 1rem 0; }
.callout button { margin: .25rem .25rem .25rem 0; }
#file-selection, .saved-context li, .file-copy-attribution, .relation-preview, #file-choices { overflow-wrap: anywhere; }
.note-text { white-space: pre-wrap; overflow-wrap: anywhere; }
.context-note { border-top: 1px solid var(--line); padding: .6rem 0; }
.saved-context { margin: 1.25rem 0; padding: clamp(.8rem,2vw,1.35rem); background: var(--soft); border-radius: 4px; }
.local-banner { margin: 0; padding: .35rem 4vw; color: var(--ink); background: var(--warning); }
#status { padding: .5rem 0; color: var(--link); }
body > footer { border-top: 1px solid var(--line); padding: 1.1rem 4vw; }

/* The saved material and its review share one reading position. */
.record-workspace { container: saved-record / inline-size; min-width: 0; margin-block: 1rem; }
.record-resume { border-inline-start: 3px solid var(--action); background: var(--surface); padding: .75rem 1rem; margin-bottom: 1rem; overflow-wrap: anywhere; }
.record-resume h2 { margin: 0; }
.record-resume h3 { margin: .8rem 0 .15rem; font-size: 1rem; }
.record-resume p { margin: .25rem 0; white-space: pre-wrap; }
.record-resume a + a { margin-inline-start: .7rem; }
.resume-file > :is(a,button) { margin-inline-end: .7rem; }
.record-spread { display: grid; grid-template-columns: minmax(0,1.35fr) minmax(0,1fr); align-items: start; gap: clamp(.85rem,3vw,2rem); }
.record-spread > * { min-width: 0; }
.record-source, .record-evidence { margin: 0; padding: clamp(.8rem,2vw,1.25rem); background: var(--desk); color: var(--desk-ink); border-radius: 4px; overflow-wrap: anywhere; }
:is(.record-source,.record-evidence) :is(h2,h3,h4) { color: var(--desk-ink); margin-top: 0; }
:is(.record-source,.record-evidence) :is(small,dt,caption) { color: var(--desk-muted); }
:is(.record-source,.record-evidence) a { color: var(--desk-link); }
:is(.record-source,.record-evidence) :focus-visible { outline-color: var(--observation); }
.record-mast { display: flex; align-items: baseline; flex-wrap: wrap; justify-content: space-between; gap: .25rem .85rem; margin-bottom: .55rem; }
.record-passages { list-style: none; padding: 0; margin: .4rem 0; }
.record-passages > li + li { margin-top: .3rem; }
.record-pick { display: block; width: 100%; border: 0; border-inline-start: 2px solid transparent; border-radius: 0; padding: .4rem .55rem; text-align: start; background: transparent; color: var(--desk-ink); white-space: pre-wrap; }
.record-pick:hover { background: #37394c; }
.record-pick[aria-pressed=true] { border-inline-start-color: var(--observation); background: #35384c; }
.record-pick strong, .record-pick .note-text { display: block; }
.record-pick strong, .record-mast small { color: var(--desk-muted); font-size: .82rem; }
.record-pick .note-text { margin-top: .16rem; }
.record-note, .record-annotation { padding-inline-start: .95rem; border-inline-start: 1px solid var(--control-line); overflow-wrap: anywhere; }
:is(.record-note,.record-annotation) :first-child { margin-top: 0; }
.record-note dl { display: block; margin: .5rem 0; }
.record-note dl > div { margin-block: .35rem; }
.record-note dt, .record-log dt { font-size: .83rem; }
.record-note a { display: inline-block; margin-block: .3rem; }
.record-note button + button { margin-inline-start: .35rem; }
.record-binding { margin-block: .65rem; }
.record-handoff { color: var(--ink); margin: 1rem 0 0; padding: .75rem 0 0; border-top: 1px solid var(--line); overflow-wrap: anywhere; }
.record-handoff :is(h2,h3,h4):first-child { margin-top: 0; }
.record-handoff :is(h2,h3,h4):first-child::before { content: ''; display: inline-block; margin-inline-end: .4rem; width: .55rem; height: .55rem; background: var(--selected); clip-path: polygon(0 0,100% 0,0 100%); }
.record-log { display: grid; grid-template-columns: repeat(auto-fit,minmax(min(100%,10.5rem),1fr)); gap: .55rem 1.25rem; margin: .45rem 0; }
.record-log dd, .record-log dt { min-width: 0; }
@container saved-record (max-width: 36rem) {
  .record-spread { grid-template-columns: minmax(0,1fr); }
  .record-log { grid-template-columns: minmax(0,1fr); }
  .record-log > div { display: grid; grid-template-columns: minmax(6rem,29%) minmax(0,1fr); gap: .5rem; align-items: baseline; }
}
@media (max-width: 720px) {
  main { padding: 1rem; }
  h1, #editor-title { font-size: 1.1875rem; }
  .brand-logo, .brand-logo img { width: 4.9rem; }
  header { gap: .4rem .7rem; padding: .55rem 1rem; }
  .layout { display: block; }
  .layout > nav { padding: .2rem 1rem; border-right: 0; border-bottom: 1px solid var(--line); }
  #work-navigation > summary { min-height: 44px; padding-block: .6rem; }
  .definition-grid, .note-metadata, .record-spread { grid-template-columns: minmax(0,1fr); }
  .entry-feature { grid-template-columns: minmax(0,1fr); }
  .definition-grid, .note-metadata { gap: 0; }
  .section-heading { align-items: flex-start; }
  dl { grid-template-columns: minmax(0,1fr); gap: .1rem; }
  dd + dt { margin-top: .4rem; }
}
@media (pointer: coarse) {
  button, summary, select, input:not([type=checkbox]), header a { min-height: 44px; }
  header a { display: inline-flex; align-items: center; }
}

#exchange-panel{overflow-wrap:anywhere;min-width:0}#exchange-panel select{max-width:100%}#exchange-panel button{max-width:100%;white-space:normal}
.return-references{margin-block:.45rem}.return-references summary{cursor:pointer}.return-references table{width:100%;border-collapse:collapse;table-layout:fixed}.return-references caption{text-align:left;color:var(--muted)}.return-references th,.return-references td{text-align:left;vertical-align:top;padding:.4rem;border-bottom:1px solid var(--line)}
canvas[data-original-png]{display:block;max-width:100%;height:auto;margin-block:.75rem}
#search-view,#search-results{overflow-wrap:anywhere;min-width:0}#search-view select{max-width:100%}#search-results{padding-left:1rem}#search-results small{display:block}#search-results p{white-space:pre-wrap}#search-results button{white-space:normal}#search-view .note-text{white-space:pre-wrap}
#history-view{overflow-wrap:anywhere;min-width:0}#history-view select{max-width:100%}#history-view summary{min-height:44px}
.recipient-work{max-width:54rem;margin-inline:auto;overflow-wrap:anywhere}
.recipient-work h1{max-width:none}.recipient-work h2{margin:1.75rem 0 .5rem}.recipient-work h3{margin:.85rem 0 .25rem}
.recipient-work #limits{padding:.75rem 1rem;border-left:3px solid var(--green);background:var(--soft)}
.recipient-work #work-context p{margin:.35rem 0;white-space:pre-wrap}.recipient-work small{display:block;color:var(--muted)}
.recipient-work #work-context a,.recipient-work #setup{display:inline-block;min-height:44px;padding:.55rem 0;margin-right:1rem}
.recipient-work summary{min-height:44px;padding:.6rem 0;cursor:pointer}.recipient-work #saved-history{border-top:1px solid var(--line);margin-top:1rem}
#work-list>li{min-width:0;overflow-wrap:anywhere}#work-list time,#work-list small{display:block;font-size:.82rem;color:var(--muted)}
#release-wait-results{overflow-wrap:anywhere}#release-wait-results button{margin:.5rem .5rem .25rem 0}#release-wait-compose{margin:1rem 0}#release-wait-compose>summary{cursor:pointer;font-weight:600}
#work-list details{margin:4px 0}#work-list summary{cursor:pointer;color:var(--green);padding:10px 0;min-height:44px}#work-list .list-record{margin:8px 0;padding-left:10px;border-left:2px solid var(--line)}#work-list p{margin:4px 0;white-space:pre-wrap}
@media(max-width:720px){#work-list{display:block;max-height:42vh;overflow:auto}#work-list:has(details[open]){max-height:none}#work-list>li{max-width:none}}
#news-watch-dialog { width: min(36rem, calc(100% - 2rem)); max-height: 88dvh; padding: clamp(1rem, 3vw, 2rem); color: var(--ink); background: var(--surface); border: 1px solid var(--line); border-radius: .65rem; }
#news-watch-dialog::backdrop { background: rgb(27 29 43 / .6); }
#news-watch-dialog h2 { margin: 0; }
#news-watch-dialog legend { font-weight: 600; }
#news-watch-dialog form { margin-block-start: 1rem; }
#news-watch-dialog form button { margin-block-start: .8rem; }
#news-watch-saved-rules { white-space: pre-wrap; overflow-wrap: anywhere; }
.news-watch-context { display: flex; flex-wrap: wrap; gap: .65rem 1rem; align-items: center; margin-block: 1rem; }
#news-drought-result table :is(th,td):last-child { text-align: end; }
#news-sentence-review { overflow-wrap: anywhere; }
#news-sentence-review .record-evidence { margin-block: .65rem; }
#news-sentence-review :is(#news-sentence-compare,#news-sentence-apply) { margin-block-start: .65rem; }
`;
