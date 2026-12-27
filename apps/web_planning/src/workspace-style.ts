import { headerStyle } from './web-header-style';
import { listingEditorStyle } from './project-listing-style';
import { chronicleStyle } from './chronicle-style';
import { foldStyle } from './fold-style';
import { skinStyle } from '../../../design/skins';
import { workspaceAssetRoot } from './workspace-brand';

// Fonts, navigation, form controls and record reading are shared with public pages.
export const sharedStyle = `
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
${skinStyle}
${foldStyle}
:root { --accent: var(--rose); --green: var(--link); }
*, *::before, *::after { box-sizing: border-box; }
/* The English fallback remains visible without the head initializer or a picker. */
html[data-language-pending]:has(#site-copy) body { visibility: hidden; }
body { margin: 0; min-height: 100vh; background: var(--canvas) fixed; color: var(--ink); font: 1rem/1.55 var(--body); }
a { color: var(--link); text-underline-offset: .2em; }
header { display: flex; align-items: center; flex-wrap: wrap; gap: .6rem 1.25rem; padding: .7rem clamp(1rem,4vw,3rem); border-bottom: 1px solid var(--line); }
header > :last-child:not(:only-child) { margin-inline-start: auto; }
header div { font-size: .9rem; overflow-wrap: anywhere; }
header div a { margin-inline-start: .7rem; }
.wordmark { display: inline-flex; align-items: center; gap: .5rem; text-decoration: none; }
.wordmark span { font-size: .9rem; }
:root:not([data-skin=blue],[data-skin=ink]) .brand-logo img:last-child,
:root:is([data-skin=blue],[data-skin=ink]) .brand-logo img:first-child { display: none; }
:root[data-skin=blue] body > header { background: var(--rail); box-shadow: var(--rise); }
.brand-logo, .brand-logo img { display: block; width: 6rem; height: auto; }
header nav, .participant-nav { display: flex; flex-wrap: wrap; align-items: center; gap: .35rem .8rem; }
header nav a { padding: .32rem .15rem; }
${headerStyle}
main { min-width: 0; padding: clamp(1rem,3vw,2rem) clamp(1rem,4vw,3rem); }
.record-context { color: var(--muted); font-size: .88rem; }
h1, h2, h3, h4 { color: var(--ink); font-family: var(--heading); line-height: 1.35; font-weight: 600; letter-spacing: -.025em; overflow-wrap: anywhere; }
h1, #editor-title { margin: .35rem 0 .65rem; font-size: 1.25rem; }
h2, .saved-context h2 { margin: 1.35rem 0 .5rem; font-size: 1.125rem; }
h3 { margin: .85rem 0 .3rem; font-size: 1rem; }
h4 { font-size: .95rem; }
p { margin-block: .55rem; }
.eyebrow, .hint, #saved-label, .local-banner, footer { font-size: .82rem; color: var(--muted); }
button, input, textarea, select { font: inherit; color: var(--ink); }
button, input, textarea, select { border: 1px solid var(--control-line); border-radius: 0; background: var(--surface); }
button { padding: .44rem .75rem; min-height: 44px; max-width: 100%; cursor: pointer; overflow-wrap: anywhere; }
button:hover { background: var(--soft); }
button.primary, .action-link {
  background: var(--press); box-shadow: var(--rise); color: var(--action-ink); border: 1px solid var(--action);
  font-weight: 600; text-decoration: none; min-width: 0;
}
:is(button.primary:enabled,.action-link):is(:hover,:focus-visible) {
  background: var(--action-hover);
}
button:disabled { opacity: 1; background: var(--soft); color: var(--muted); border-color: var(--line); cursor: not-allowed; }
button[aria-busy=true] { cursor: progress; border-style: dashed; border-color: var(--control-line); }
:is(button:enabled,.action-link):active { filter: brightness(.93); }
@media (prefers-reduced-motion: no-preference) {
  :is(header nav a,button:enabled,.action-link) { transition: background-color 130ms, color 130ms; }
  :is(button,a):active { transition: none; }
}
input, textarea, select { max-width: 100%; width: 100%; padding: .48rem .65rem; }
input:is([type=checkbox],[type=radio]) { flex-shrink: 0; width: 1.1rem; height: 1.1rem; margin: 0 .55rem 0 0; accent-color: var(--selected); }
:is(input:not([type=checkbox],[type=radio]),textarea,select):focus { border-color: var(--focus); }
summary::marker { color: var(--link); }
summary:hover { color: var(--link); background-color: var(--soft); }
:is(.review-table,.record-evidence) summary:hover { background: var(--inspected); }
:is(a,button,summary,input,textarea,select,[tabindex]) { scroll-margin-block: 1rem; }
textarea { resize: vertical; }
:root[data-skin=blue] :is(input:not([type=checkbox],[type=radio]),select,textarea) {
  background: var(--desk); box-shadow: var(--recess);
}
:root[data-skin=blue] button:not(.primary,.appearance-button):enabled {
  border-radius: .32rem;
}
:where(:root[data-skin=blue]) button:enabled:where(:not(.primary,.appearance-button,:hover,[aria-current=true],[aria-pressed=true])) {
  background-image: linear-gradient(#ffffff0b, transparent); box-shadow: inset 0 1px #e1f0f821;
}
@media (forced-colors: active) {
  :root[data-skin] .brand-logo { forced-color-adjust: none; background: var(--paper); }
}
fieldset { border: 0; margin: 0; padding: 0; min-width: 0; }
label { display: block; font-weight: 500; margin: 1rem 0 .32rem; }
details { margin: .95rem 0; border-top: 1px solid var(--line); padding-top: .6rem; }
summary { width: fit-content; max-width: 100%; cursor: pointer; font-size: .92rem; font-weight: 500; min-height: 44px; padding-block: .6rem; overflow-wrap: anywhere; }
dl { display: grid; grid-template-columns: minmax(6rem,9rem) minmax(0,1fr); gap: .32rem .75rem; font-size: .92rem; }
dt { color: var(--muted); }
dd { margin: 0; overflow-wrap: anywhere; }
code, pre { font-family: var(--mono); font-size: .87em; overflow-wrap: anywhere; }
pre { white-space: pre-wrap; }
:focus-visible { outline: 3px solid var(--focus); outline-offset: 3px; }
.skip { position: absolute; inset-block-start: -6rem; inset-inline-start: .7rem; }
.skip:focus { top: .5rem; padding: .5rem .7rem; background: var(--surface); z-index: 2; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
[hidden] { display: none!important; }
.actions { display: flex; gap: .55rem; flex-wrap: wrap; margin: 1rem 0; }
.note-text { white-space: pre-wrap; overflow-wrap: anywhere; }
.context-note { border-top: 1px solid var(--line); padding: .6rem 0; }
body > footer { border-top: 1px solid var(--line); padding: 1.1rem 4vw; }
.record-spread { display: grid; grid-template-columns: minmax(0,1.35fr) minmax(0,1fr); align-items: start; gap: clamp(.85rem,3vw,2rem); }
.record-spread > * { min-width: 0; }
.record-source, .record-evidence { margin: 0; padding: clamp(.8rem,2vw,1.25rem); background: var(--well); box-shadow: var(--rise); color: var(--desk-ink); overflow-wrap: anywhere; }
:is(.record-source,.record-evidence) :is(h2,h3,h4) { color: var(--desk-ink); margin-top: 0; }
:is(.record-source,.record-evidence) :is(small,dt,caption) { color: var(--desk-muted); }
:is(.record-source,.record-evidence) a { color: var(--desk-link); }
:is(.record-source,.record-evidence) :focus-visible { outline-color: var(--desk-link); }
.record-note, .record-annotation { padding-inline-start: .95rem; border-inline-start: 1px solid var(--control-line); overflow-wrap: anywhere; }
:is(.record-note,.record-annotation) :first-child { margin-top: 0; }
.record-binding { margin-block: .65rem; }
.record-handoff { color: var(--ink); margin: 1rem 0 0; padding: .75rem 0 0; border-top: 1px solid var(--line); overflow-wrap: anywhere; }
.record-handoff :is(h2,h3,h4):first-child { margin-top: 0; }
@media (pointer: coarse) {
  button, summary, select, input:not([type=checkbox],[type=radio]), header a { min-height: 44px; }
  header a { display: inline-flex; align-items: center; }
}
`;

export const style = sharedStyle + listingEditorStyle + chronicleStyle + `
body { overflow-wrap: anywhere; }
body > header { max-width: 90rem; margin-inline: auto; gap: .35rem clamp(1rem,3vw,3rem); }
.brand-logo, .brand-logo img { width: 8rem; }
header a { display: inline-flex; align-items: center; min-height: 44px; color: var(--title); font-size: .94rem; text-decoration: none; }
header:not(.site-header) a:not(.wordmark,[aria-current]):hover { color: var(--link); background: var(--soft); }
header nav a { padding-inline: .5rem; }
header > .appearance-button { margin-inline-start: auto; }
header > .appearance-button + a:last-child { margin-inline-start: 0; }
main, header, nav, dl, dt, form, label, input, textarea, select, .editor-heading > div { min-width: 0; }
h1, h2, h3, h4 { color: var(--title); }
h1 { font-size: clamp(1.5rem,3vw,2.125rem); letter-spacing: -.04em; }
h2 { font-size: 1.25rem; }
summary, button { font-size: .94rem; line-height: 1.35; font-weight: 500; }
summary { color: var(--link); }
details[open] > summary { color: var(--title); }
button.primary { padding-inline: 1rem; }
input[type=file] { overflow: hidden; }
input[type=file]::file-selector-button { font: inherit; margin-inline-end: .6rem; }
:where(input,textarea,select)[aria-invalid=true], :user-invalid { border-color: var(--warning-line); }
.hint, #saved-label, .eyebrow { font-size: .9rem; }
:is(h1,h2,h3,h4)[tabindex="-1"]:is(:focus,:target) { outline: 0; border-inline-start: 3px solid var(--focus); padding-inline-start: .55rem; }
:is(#context-view,.record-workspace,main)[tabindex="-1"]:focus-visible { outline: 0; box-shadow: inset 0 3px var(--focus); }
/* A fresh read starts at the viewport edge. Keep the focus line clear of the source surface. */
#context-view:not(:empty) { scroll-margin-block-start: 0; padding-block-start: 3px; }
.project-heading, .project-line, .edit-heading, #work-sections {
  display: flex; align-items: center; flex-wrap: wrap; gap: .25rem 1rem;
}
.project-heading, .edit-heading { justify-content: space-between; }
.project-heading h2, .edit-heading h2 { margin: 0; }
.project-heading:has(~ #projects:empty) a { display: none; }
#project-status:focus { outline: 2px solid var(--focus); outline-offset: 4px; }
.project-heading a, .project-line a { display: inline-flex; align-items: center; min-height: 44px; font-size: .925rem; }
.plan-fields { display: grid; grid-template-columns: repeat(auto-fit,minmax(min(100%,22rem),1fr)); column-gap: 2rem; }
#project-entry > section { margin-top: 1.75rem; }
#project-creation { margin-top: 1.25rem; }
#project-creation > summary { font: 600 1.125rem/1.4 var(--heading); }
#project-creation p { max-width: 68ch; }
#project-visibility { margin: .75rem 0; }
#project-visibility legend { font-weight: 600; padding: 0; }
.visibility-options { display: grid; grid-template-columns: repeat(auto-fit,minmax(min(100%,17rem),1fr)); gap: .65rem; margin-top: .45rem; }
.visibility-options label { display: flex; align-items: baseline; gap: .15rem; padding: .8rem; margin: 0; cursor: pointer; border: 1px solid var(--control-line); }
.visibility-options .hint { display: block; margin-top: .22rem; font-weight: 400; }
.visibility-options label:has(:checked) { background: var(--soft); border-color: var(--selected); box-shadow: inset 3px 0 var(--selected); }
.visibility-options label:focus-within { outline: 2px solid var(--focus); outline-offset: 2px; }
#project-create textarea { display: block; min-height: 4.5rem; }
#project-templates { margin-bottom: 0; border: 0; padding: 0; }
#project-submit { margin-block: 1rem; }
#project-filter { display: flex; flex-wrap: wrap; align-items: end; gap: .5rem .85rem; margin-block: .9rem; }
#project-filter label { margin: 0; flex: 1 1 15rem; min-width: 0; font-size: .925rem; }
#project-filter label:first-child { flex-basis: 18rem; max-width: 32rem; }
#project-filter input, #project-filter select, #work-state { display: block; margin-top: .28rem; min-height: 44px; font-weight: 400; }
#project-filter #project-state-label { flex: 1 1 9rem; }
#project-matches { flex: 1 0 100%; margin-block: 0; }
#project-matches:empty { display: none; }
#projects li:has(> .archive-project) { display: flex; align-items: center; flex-wrap: wrap; column-gap: .75rem; }
#projects li:has(> .archive-project) > * { max-width: 100%; }
#projects li:has(> .archive-project) > :is(a:first-child,span,div,details[open]) { flex-basis: 100%; }
#projects li:has(> .archive-project) > details { margin-block: 0; }
#projects li:has(> .archive-project) > details > summary { padding-block: .65rem; }
#projects .archive-project { margin-inline-start: auto; padding-inline: 0; border-color: transparent; color: var(--link); background: transparent; }
#projects .archive-project:hover { text-decoration: underline; }
.archive-label { color: var(--selected); font-size: .9rem; font-weight: 600; }
#projects :is(.archive-label,.project-size) { display: block; margin-top: .22rem; }
#projects .project-size { color: var(--muted); font-size: .9rem; }
#work-list .archive-label { color: var(--selected); }
#work-list .slot-label, #work-list .archive-label { padding-inline-start: .85rem; }
#project-usage, #account-usage { container-type: inline-size; }
.usage-measures { display: grid; grid-template-columns: repeat(auto-fit,minmax(min(100%,12rem),1fr)); gap: .85rem 1.3rem; margin-block: .75rem; }
.usage-measures > div { display: flex; flex-direction: column; min-width: 0; }
.usage-measures dd { flex: 1; display: flex; flex-direction: column; align-items: start; font-variant-numeric: tabular-nums; }
.usage-measures strong { text-wrap: balance; font: 600 1.02rem/1.45 var(--heading); letter-spacing: -.015em; }
.usage-measures dt, .usage-measures small { color: var(--muted); font-size: .88rem; }
.usage-measures [data-level=near], .usage-measures [data-level=full] { color: var(--warning-line); --meter-fill: var(--warning-line); }
@supports (grid-template-rows: subgrid) {
  .usage-measures > div, .usage-measures dd {
    display: grid; grid-row: span 5; grid-template-rows: subgrid; row-gap: 0; align-items: start;
  }
  .usage-measures dd { grid-row: span 4; }
}
.usage-measures meter { width: 100%; height: .4rem; display: block; background: var(--line); border: 0; margin-block: .35rem 0; }
.usage-measures meter::-webkit-meter-bar { background: var(--line); border: 0; height: .4rem; }
.usage-measures meter::-webkit-meter-optimum-value { background: var(--meter-fill,var(--trace)); }
.usage-measures meter::-moz-meter-bar { background: var(--meter-fill,var(--trace)); }
.usage-notice { margin: .6rem 0; padding: .5rem .7rem; color: var(--ink); background: var(--warning); border-inline-start: 3px solid var(--warning-line); font-size: .94rem; }
.usage-help p { max-width: 74ch; }
.usage-notice > span { display: block; }
.usage-measures p { margin: .4rem 0 0; }
#work-state-label { margin-top: .5rem; font-size: .9rem; }
#work-archive-state { margin-block: .4rem; color: var(--muted); font-size: .925rem; }
#work-archive-state:focus { outline: 2px solid var(--focus); outline-offset: 4px; }
#work-usage .hint { margin-block: .3rem; }
#work-usage a { display: inline-block; padding-block: .2rem; }
/* Archiving never hides acknowledgements, access records, exact downloads,
   history or erasure. A late read also leaves local drafts in view. */
#main:has(#editor[data-archived]) #search-view :is(button,p)[data-work-edit],
#main:has(#editor[data-archived]:not([data-keep-draft])) #search-view details[data-work-edit],
#editor[data-archived] :is(button[data-work-edit],p[data-work-edit],.record-editor > button,#exchange-new,
    #news-watch-context button,#news-sentence-apply,#news-sentence-save,[data-release-evidence],
    #branch-open,#incorporation-preview,#reassessment-save,#return-commit,#exchange-submit,#save,#other-history) { display: none; }
#editor[data-archived]:not([data-keep-draft]) :is([data-work-edit],[data-jump="edit-title"],[data-jump="files-title"],
    #work-form,#return-fields,#reassessment-fields,#release-wait-compose,#branch-form,
    #target-review,#material-choices,#file-review,[for="comparison-rationale"],#comparison-rationale,
    [for="comparison-next"],#comparison-next,#directions > p:first-of-type) { display: none; }
#editor[data-archived] #work-archive-state { color: var(--selected); font-weight: 600; }
#editor[data-archived][data-keep-draft] :is(#save-state,#return-prepare,#reassessment-preview-button) { display: none; }
#editor[data-archived] #exchange-panel > .hint { display: none; }
.lifecycle-dialog {
  width: min(32rem, 100% - 2rem); max-height: calc(100dvh - 2rem);
  padding: clamp(1rem,4vw,1.6rem); background: var(--sheet); box-shadow: var(--rise);
  color: var(--ink); border: 1px solid var(--line); overflow-wrap: anywhere;
}
.lifecycle-dialog::backdrop { background: #10142693; }
.lifecycle-dialog h2 { margin: 0 0 .75rem; }
.lifecycle-dialog strong { display: block; max-height: 25dvh; overflow: auto; }
.lifecycle-dialog button { margin: .65rem .65rem 0 0; }
@container (min-width: 17rem) and (max-width: 52rem) {
  :is(#project-usage,#account-usage) > .usage-measures { grid-template-columns: repeat(2,minmax(0,1fr)); gap: .65rem 1rem; }
}
@media (max-width: 34em) {
  #project-filter label:first-child { flex: 1 0 100%; }
  #project-filter #project-state-label { flex: 1 1 8rem; }
}
@container (max-width: 17rem) {
  .usage-measures { grid-template-columns: minmax(0,1fr); }
}
#projects .note-text > small { display: block; color: var(--muted); }
#projects :is(code,small) { font-size: .86rem; }
#projects .project-resume { font-size: .9rem; display: inline-flex; align-items: center; min-height: 44px; }
.account-overview ul { list-style: none; padding: 0; }
.account-overview .context-note h3 { font-size: 1.12rem; margin-top: .3rem; }
.account-overview dd { white-space: pre-wrap; }
.account-overview dd a { font-weight: 600; }
.account-overview .context-note { padding-block: 1rem; }
.account-overview .context-note:last-child { padding-bottom: 0; }
.account-overview .context-note dl { grid-template-columns: minmax(min(12rem,33%), 12rem) minmax(0,1fr); }
.participant-work { max-width: 60rem; margin-inline: auto; }
.participant-work :is(#conditions,#identity,#files article > p:first-child,#returned article > p:first-child) {
  color: var(--muted); font-size: .925rem;
}
.participant-work #brief { font: 500 1.125rem/1.5 var(--heading); }
.participant-work #return, .participant-work #returned article, .participant-work #feedback > * {
  border-top: 1px solid var(--line); padding-block-start: 1rem; margin-block-start: 1.25rem;
}
.participant-work #return > fieldset > legend { font: 600 1.25rem/1.4 var(--heading); }
.participant-work #send { margin-block: .65rem; }
:is(.participant-work,#exchange-panel,#file-selection,#history-tools) button { margin: .3rem .5rem .3rem 0; }
:is(#work-list,#exchange-list,.participant-work,#file-selection,#history-view) pre {
  padding: .9rem; background: var(--well); box-shadow: var(--rise); color: var(--desk-ink); line-height: 1.6;
}

/* Keep work identity and section navigation independent of the citation URL. */
.project-line { font-size: .925rem; color: var(--muted); }
.project-line strong { margin-inline-end: auto; font: 600 1rem/1.4 var(--heading); color: var(--title); }
.project-line a { font-size: inherit; }
.project-line button, #work-sections button, #refresh-list, #projects-refresh, #new-story, .note-heading button {
  background: transparent; color: var(--link); padding-inline: .125rem; border-color: transparent;
}
:is(.project-line,#work-sections) button:enabled:hover, :is(#refresh-list,#projects-refresh,#new-story,.note-heading button):enabled:hover {
  background: var(--soft); color: var(--title);
}
#continue-project[aria-current=true] { color: var(--selected); font-weight: 600; }
#work-list > li > button { display: block; width: 100%; background: transparent; border: 0; border-inline-start: 3px solid transparent; }
#work-list > li > button:hover { background: var(--soft); }
#work-list button[aria-current=true] { color: var(--selected); background: var(--chosen); border-inline-start-color: currentColor; font-weight: 600; }
#work-list { padding: .4rem; margin-inline: -.4rem; }
#work-list time { margin-inline-start: .85rem; }
#list-state { font-size: .875rem; color: var(--muted); margin-bottom: 0; }
#search-results button + button { display: block; margin-block-start: .65rem; }
#work-sections { column-gap: clamp(.75rem,2.5vw,2rem); border-bottom: 1px solid var(--line); margin-top: .25rem; }
#editor:has(#exchange-panel[hidden]) [data-jump="exchange-title"], #editor:has(#history-tools[hidden]) [data-jump="history-tools"] { display: none; }
#editor-title { font-size: clamp(1.375rem,2.1vw,1.875rem); line-height: 1.24; letter-spacing: -.035em; margin-block: .95rem .45rem; }
#save-state { align-self: center; font-size: .9rem; color: var(--success); }
#work-form > .actions { scroll-margin-block: 1rem; }
:is(#save-state,#saved-label).draft { color: var(--selected); font-weight: 600; }
#editor:has(#uncertain:not([hidden])) :is(#save-state,#saved-label) { color: var(--warning-line); }
#status.read-error { border-inline-start: 3px solid var(--warning-line); background: var(--warning); padding-inline: .8rem; color: var(--ink); }
#status.sr-only { padding: 0; margin: 0; }
#editor, #work-form { container-type: inline-size; }
#exchange-panel, #work-form, #directions { margin-block: 2rem; }
#work-form { border-top: 1px solid var(--line); padding-top: 1rem; }
#work-form > .hint, #work-form .hint { max-width: 72ch; }
#exchange-title { margin-bottom: .4rem; }
#exchange-list:empty { display: none; }
#exchange-list { margin-block: .7rem; }
#exchange-list > article, #return-decisions > article { padding-block: .85rem; border-top: 1px solid var(--line); }
#exchange-panel [data-return-decision] h4 { margin: .6rem 0 .3rem; color: var(--selected); }
#exchange-panel [data-current-use] > :first-child { font-weight: 600; }
#exchange-panel [data-return-decision] p { margin-block: .25rem; }
#exchange-panel [data-return-decision] details { border: 0; margin: .25rem 0; padding: 0; }
#exchange-panel [data-return-decision] details p { font: .85rem/1.5 var(--mono); }
#exchange-panel :is(fieldset,legend), .participant-work :is(fieldset,legend) { max-width: 100%; }
#exchange-panel legend { font: 600 1.1rem/1.4 var(--heading); }
#return-inspector { margin-block: 1.5rem; }
#return-views .checking-views { visibility: hidden; }
#return-views .view-columns { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr)); gap: .8rem; margin-block: .75rem; }
#return-views .view-columns .view-columns { grid-template-columns: repeat(auto-fit, minmax(min(100%, 10rem), 1fr)); }
#return-views .view-columns > div { min-width: 0; padding: .8rem; border-inline-start: 3px solid var(--selected); background: var(--soft); }
#return-views .saved-comparison .view-columns > div:first-child { border-color: var(--trace); }
#return-views .saved-comparison small { color: var(--muted); font-weight: 500; }
#return-views .saved-comparison ol { margin: .45rem 0 0; padding-inline-start: 1.35rem; }
#return-views .saved-comparison li:only-child { list-style: none; margin-inline-start: -1.35rem; }
#return-views .saved-comparison li + li { margin-block-start: .45rem; }
#return-views :is(h5,strong) { display: block; margin: .8rem 0 .35rem; font-size: 1rem; }
#return-views :is(p, details) { margin-block: .5rem; }
#return-views [role=status] { font-size: .9rem; color: var(--muted); }
#return-views pre { max-height: 18rem; overflow: auto; white-space: pre-wrap; }
#return-basis p[tabindex]:focus, #return-decisions:focus { outline: 2px solid var(--focus); outline-offset: .2rem; }
#return-basis, #return-preview { background: var(--surface); padding: 1rem; }
#return-fields { margin-block: 1rem; }
#local-handoff { border: 0; margin-block-start: 0; padding: 0; }
#local-handoff li { margin-bottom: .55rem; max-width: 70ch; }
#erase { color: var(--warning-line); }
#history-tools > summary, #changes > summary { font-weight: 600; }
#files-title { margin-top: 1.5rem; }
#draft-capacity { margin-top: 1.5rem; }
#work-form :is(.note,.note-metadata,.definition-grid) > * { min-width: 0; }
.note-heading h4 { margin: .25rem 0; }
.note-heading .note-draft { flex-basis: 100%; }
.note :is(label,details) { margin-top: .4rem; }
.note details { padding: 0; border: 0; margin-bottom: .25rem; }
.note :is(textarea,input,select) { display: block; }
.note-metadata { grid-template-columns: repeat(auto-fit,minmax(min(100%,12rem),1fr)); gap: .5rem 1rem; }
@container (min-width: 46rem) {
  #notes .note { display: grid; grid-template-columns: minmax(0,1.2fr) minmax(0,1fr); column-gap: 1.5rem; align-items: start; }
  .note > * { grid-column: 1 / -1; }
  .note > :nth-child(2) { grid-column: 1; }
  .note > :nth-child(3) { grid-column: 2; }
}
@container (max-width: 33rem) {
  .definition-grid { grid-template-columns: minmax(0,1fr); gap: 0; }
}
.layout { display: grid; grid-template-columns: minmax(min(15rem,30%),22%) minmax(0,1fr); max-width: 88rem; margin: auto; }
[data-skin=blue] .layout > nav { background: var(--rail); }
[data-skin=blue] :is(#return-basis, #return-preview) { background: var(--sheet); box-shadow: var(--rise);
}
.layout > nav { min-width: 0; padding: 1.4rem 1.2rem; border-right: 1px solid var(--line); }
.layout > nav ul { list-style: none; padding: 0; }
.layout > nav li { margin: 0 0 .65rem; }
.layout > nav li button { max-width: 100%; text-align: start; white-space: normal; overflow-wrap: anywhere; }
#work-navigation { margin: 0; padding: 0; border: 0; }
@media (width > 52em) { #work-navigation[open] > summary { display: none; } }
#project-entry { max-width: 68rem; margin-inline: auto; overflow-wrap: anywhere; }
#project-entry > p { max-width: 72ch; }
#projects { list-style: none; display: grid; grid-template-columns: repeat(auto-fit,minmax(min(100%,23rem),1fr)); gap: .85rem 1.75rem; margin: .8rem 0; padding: 0; }
#projects > li { min-width: 0; align-self: start; border-top: 1px solid var(--line); padding-block: .65rem; }
#projects > li > a:first-child { display: inline-block; margin-inline-end: .65rem; font: 600 1rem/1.45 var(--heading); }
#projects > li > a + a { font-size: .9rem; }
#projects details { margin: .3rem 0; padding: 0; border: 0; }
#projects summary { padding-block: .3rem; }
h1.workspace-welcome-title { font-size: clamp(2.125rem,5vw,2.875rem); line-height: 1.1; letter-spacing: -.055em; max-width: 18ch; margin-block: .65rem; }
.intro p { color: var(--muted); }
.definition-grid { display: grid; grid-template-columns: repeat(auto-fit,minmax(min(100%,16rem),1fr)); gap: 1.15rem; }
.note-metadata { display: grid; }
.section-heading, .editor-heading, .note-heading, .nav-heading { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .55rem 1rem; }
.section-heading { margin: 1.5rem 0 .8rem; }
.section-heading p { margin: 0; color: var(--muted); font-size: .85rem; }
.note { border-top: 1px solid var(--line); padding: .55rem 0 1.2rem; }
.callout { padding: .8rem 1rem; border-inline-start: 3px solid var(--warning-line); background: var(--warning); margin: 1rem 0; }
.callout button { margin: .25rem .25rem .25rem 0; }
#file-selection, .saved-context li, .file-copy-attribution, .relation-preview, #file-choices { overflow-wrap: anywhere; }
.saved-context { margin: 1.25rem 0; padding: clamp(.8rem,2vw,1.35rem); background: var(--soft); border-radius: 4px; }
.local-banner { margin: 0; padding: .35rem 4vw; color: var(--ink); background: var(--warning); }
#status { padding: .5rem 0; color: var(--link); }

/* The saved material and its review share one reading position. */
.record-workspace { container: saved-record / inline-size; min-width: 0; margin-block: 1rem; }
.record-resume { padding: .25rem 0; margin-bottom: 1rem; overflow-wrap: anywhere; }
.resume-steps { display: grid; grid-template-columns: repeat(auto-fit,minmax(min(100%,20rem),1fr)); gap: 0 1.5rem; }
.resume-steps > * { min-width: 0; }
.resume-steps h3 { color: var(--muted); }
.resume-steps dl { display: block; }
.resume-steps dd + dt { margin-top: .25rem; }
.record-resume h2 { margin: 0; }
.record-resume h3 { margin: .8rem 0 .15rem; font-size: 1rem; }
.record-resume p { margin: .25rem 0; white-space: pre-wrap; }
.record-resume a + a { margin-inline-start: .7rem; }
.resume-file > :is(a,button) { margin-inline-end: .7rem; }
.record-mast { display: flex; align-items: baseline; flex-wrap: wrap; justify-content: space-between; gap: .25rem .85rem; margin-bottom: .55rem; }
.record-passages { list-style: none; padding: 0; margin: .4rem 0; }
.record-passages > li + li { margin-top: .3rem; }
.record-pick { display: block; width: 100%; border: 0; border-inline-start: 2px solid transparent; border-radius: 0; padding: .4rem .55rem; text-align: start; background: transparent; color: var(--desk-ink); white-space: pre-wrap; }
.record-pick:hover { background: var(--inspected); }
.record-pick[aria-pressed=true] { border-inline-start-color: var(--observation); background: var(--inspected); }
.record-pick[aria-pressed=true] strong, .record-pick:hover strong { color: var(--observation); }
.record-note h3 { color: var(--trace); }
.record-editor > button { margin-block: .45rem; }
.record-working { color: var(--selected); background: var(--chosen); padding: .75rem; }
.record-working h4 { margin: 0; color: inherit; }
.record-source { border-radius: 0; }
.record-pick strong, .record-pick .note-text { display: block; }
.record-pick strong, .record-source .record-mast small { color: var(--desk-muted); font-size: .82rem; }
.record-pick .note-text { margin-top: .16rem; }
.record-note dl { display: block; margin: .5rem 0; }
.record-note dl > div { margin-block: .35rem; }
.record-note dt, .record-log dt { font-size: .83rem; }
.record-note a { display: inline-block; margin-block: .3rem; }
.record-note button + button { margin-inline-start: .35rem; }
.record-log { display: grid; grid-template-columns: repeat(auto-fit,minmax(min(100%,10.5rem),1fr)); gap: .55rem 1.25rem; margin: .45rem 0; }
.record-log dd, .record-log dt { min-width: 0; }
@container saved-record (max-width: 36rem) {
  .record-spread { grid-template-columns: minmax(0,1fr); }
  .record-log { grid-template-columns: minmax(0,1fr); }
  .record-log > div { display: grid; grid-template-columns: minmax(0,32%) minmax(0,1fr); gap: .5rem; align-items: baseline; }
}
@media (max-width: 52em) {
  main { padding: 1rem; }
  #editor-title { font-size: 1.3rem; }
  body > header { padding-block: .4rem; gap: 0 .75rem; }
  header a, .project-line a, .project-line button, #work-sections button { font-size: .875rem; }
  .project-line, #work-sections { gap: 0 .6rem; }
  .project-line strong { flex-basis: 100%; }
  .account-overview .context-note dl { grid-template-columns: minmax(0,1fr); }
  #projects { gap: 0; }
  #projects > li > a:first-child { display: flex; min-height: 44px; align-items: center; }
  #work-list { padding: .4rem; }
  .brand-logo, .brand-logo img { width: 6.75rem; }
  header { gap: .4rem .7rem; padding: .55rem 1rem; }
  .layout { display: block; }
  .layout > nav { padding: .2rem 1rem; border-right: 0; border-bottom: 1px solid var(--line); }
  #work-navigation > summary { min-height: 44px; padding-block: .6rem; }
  .definition-grid, .record-spread { grid-template-columns: minmax(0,1fr); }
  .definition-grid, .note-metadata { gap: 0; }
  .section-heading { align-items: flex-start; }
  dl { grid-template-columns: minmax(0,1fr); gap: .1rem; }
  dd + dt { margin-top: .4rem; }
}

#exchange-panel{overflow-wrap:anywhere;min-width:0}#exchange-panel select{max-width:100%}#exchange-panel button{max-width:100%;white-space:normal}
.return-references{margin-block:.45rem}.return-references summary{cursor:pointer}.return-references table{width:100%;border-collapse:collapse;table-layout:fixed}.return-references caption{text-align:left;color:var(--muted)}.return-references th,.return-references td{text-align:left;vertical-align:top;padding:.4rem;border-bottom:1px solid var(--line)}
#recording-review { margin: 1rem 0; padding: clamp(.8rem,2vw,1.25rem); background: var(--surface); border-top: 3px solid var(--selected); overflow-wrap: anywhere; }
#recording-review summary { color: var(--selected); font-family: var(--heading); font-size: 1.1rem; }
.recording-columns { display: grid; gap: 1.25rem; grid-template-columns: repeat(auto-fit,minmax(min(100%,19rem),1fr)); }
.recording-columns > div { min-width: 0; }
#recording-screen video { display: block; margin-top: .65rem; width: 100%; max-height: 52vh; background: var(--ink); }
#recording-images button { margin: .65rem .5rem 0 0; }
#recording-preview p { padding: .75rem; white-space: pre-wrap; background: var(--soft); }
#recording-preview details { margin-bottom: .8rem; font-size: .8rem; }
#recording-preview summary { font-size: .85rem; }
canvas[data-original-png]{display:block;max-width:100%;height:auto;margin-block:.75rem}
#search-view,#search-results{overflow-wrap:anywhere;min-width:0}#search-view select{max-width:100%}#search-results{padding-left:1rem}#search-results small{display:block}#search-results p{white-space:pre-wrap}#search-results button{white-space:normal}#search-view .note-text{white-space:pre-wrap}
#history-view{overflow-wrap:anywhere;min-width:0}#history-view select{max-width:100%}#history-view summary{min-height:44px}
#messages .recipient-work { max-width: 45rem; }
#messages .conversation-privacy { padding: .75rem 1rem; background: var(--soft); border-inline-start: 3px solid var(--link); }
#messages .conversation-filter { display: flex; flex-wrap: wrap; gap: .5rem 1.25rem; margin-top: 1.5rem; }
#messages .conversation-filter a { display: inline-flex; align-items: center; min-height: 44px; padding: .65rem .1rem; text-decoration: none; }
#messages .conversation-filter a:not([aria-current]):hover { text-decoration: underline; }
#messages article { border-top: 1px solid var(--line); padding-block: 1.25rem; scroll-margin-top: 1rem; }
#messages article h2 { margin-top: 0; }
#messages article:target { border-color: var(--link); }
#messages form > a { display: inline-block; margin: .5rem; }
#messages time { color: var(--muted); font-variant-numeric: tabular-nums; }
#messages textarea, #messages select { margin-top: .45rem; }
.recipient-work{max-width:54rem;margin-inline:auto;overflow-wrap:anywhere}
.recipient-work h1{max-width:none}.recipient-work h2{margin:1.75rem 0 .5rem}.recipient-work h3{margin:.85rem 0 .25rem}
.recipient-work #limits{padding:.75rem 1rem;border-left:3px solid var(--green);background:var(--soft)}
.recipient-work #work-context p{margin:.35rem 0;white-space:pre-wrap}.recipient-work small{display:block;color:var(--muted)}
.recipient-work #work-context a,.recipient-work #setup{display:inline-block;min-height:44px;padding:.55rem 0;margin-right:1rem}
.recipient-work summary{min-height:44px;padding:.6rem 0;cursor:pointer}.recipient-work #saved-history{border-top:1px solid var(--line);margin-top:1rem}
#work-list>li{min-width:0;overflow-wrap:anywhere}#work-list time,#work-list small{display:block;font-size:.82rem;color:var(--muted)}
#release-wait-results{overflow-wrap:anywhere}#release-wait-results button{margin:.5rem .5rem .25rem 0}#release-wait-compose{margin:1rem 0}#release-wait-compose>summary{cursor:pointer;font-weight:600}
#work-list details{margin:4px 0}#work-list summary{cursor:pointer;color:var(--green);padding:10px 0;min-height:44px}#work-list .list-record{margin:8px 0;padding-left:10px;border-left:2px solid var(--line)}#work-list p{margin:4px 0;white-space:pre-wrap}
@media(max-width:52em){#work-list{display:block;max-height:42vh;overflow:auto}#work-list:has(details[open]){max-height:none}#work-list>li{max-width:none}}
#news-watch-dialog { width: min(46rem, calc(100% - 2rem)); max-height: 88dvh; padding: 0 clamp(1rem, 3vw, 2rem) 1.5rem; color: var(--ink); background: var(--surface); overflow-wrap: anywhere; border: 1px solid var(--line); border-radius: .65rem; }
#news-watch-dialog::backdrop { background: rgb(27 29 43 / .6); }
#news-watch-dialog .section-heading { margin: 0; background: var(--surface); padding-block: .85rem; }
@media (max-width: 37em) {
  #news-watch-dialog .section-heading { display: grid; grid-template-columns: 1fr auto; gap: 0 .7rem; }
  #news-watch-close { grid-area: 1 / 2 / 3; }
}
@media (min-width: 23em) and (min-height: 38em) {
  #news-watch-dialog { scroll-padding-top: 5rem; }
  #news-watch-dialog .section-heading { position: sticky; top: 0; z-index: 1; }
}
#news-watch-article-status:empty { display: none; }
#news-watch-article-status.edited { color: var(--selected); font-weight: 600; }
#news-watch-dialog h2 { margin: 0; }
#news-watch-dialog legend { font-weight: 600; }
#news-watch-dialog form { margin-block-start: 1rem; }
#news-watch-setup button, #news-drought-form button { margin-top: .8rem; }
#news-watch-dialog :is(#news-drought, #news-watch-draft-review details) { border: 0; padding: 0; margin-block: 0 .4rem; }
#news-watch-dialog .news-rules { background: var(--soft); padding: 1rem; }
#news-watch-revision { margin-top: 0; }
#news-watch-saved-rules, #news-watch-draft-status { font-size: .925rem; }
#news-watch-draft-review { margin-block-start: 1.5rem; }
#news-watch-story label { margin-top: .65rem; }
#news-watch-story label[for=news-watch-draft-quote] { display: flex; align-items: center; }
#news-watch-story textarea { display: block; field-sizing: content; min-height: 4rem; max-height: 11rem; line-height: 1.45; }
#news-watch-story .hint { margin-block: .35rem; }
#news-watch-story h3 { margin-top: 1.5rem; font-size: 1.1rem; }
#news-watch-story .primary { margin-top: .65rem; }
.news-watch-context { display: flex; flex-wrap: wrap; gap: .65rem 1rem; align-items: center; margin-block: 1rem; }
#news-drought-result table :is(th,td):last-child { text-align: end; }
#news-sentence-review { overflow-wrap: anywhere; }
#news-sentence-review .record-evidence { margin-block: .65rem; }
#news-sentence-review :is(#news-sentence-compare,#news-sentence-apply) { margin-block-start: .65rem; }

/* Keep the writing direction of a record independent of the controls around it. */
:is(#project-entry,#private-view) :is(input:not([type]),textarea,.note-text,[data-work-id],#editor-title,.resume-steps p),
#work-chronicle :is(.ch-goal,.ch-headline,.ch-value) { unicode-bidi: plaintext; }
:is(#project-entry,#private-view,#work-chronicle):dir(rtl) :is(pre,code,time) {
  direction: ltr; unicode-bidi: isolate; text-align: start;
}
@media (width > 52em) {
  #private-view:dir(rtl) > nav { border-right: 0; border-inline-end: 1px solid var(--line); }
}
#work-chronicle:dir(rtl) .ch-bar strong {
  border-left: 0; border-inline-start: 1px solid var(--line); padding-left: 0; padding-inline-start: .65rem;
}
#work-chronicle:dir(rtl) #chronicle-actions { margin-left: 0; margin-inline-start: auto; }
#work-chronicle:dir(rtl) .ch-row > :first-child { left: auto; inset-inline-start: 0; }
#work-chronicle :is(#chronicle-actions,.ch-views,.ch-legend) { flex-wrap: wrap; }
#work-chronicle :is(#chronicle-actions,.ch-views) button { min-height: 44px; }
@media (max-width: 38rem) {
  #work-chronicle:not(:lang(en)) :is(#chronicle-actions,.ch-views) button { flex: 1 1 auto; }
  #work-chronicle:not(:lang(en)) .ch-strip > .ch-row:not(.ch-calendar *) { grid-template-columns: 7.25rem; }
  #work-chronicle:not(:lang(en)) .ch-lane { hyphens: auto; }
  #project-entry #projects summary { min-height: 44px; padding-block: .65rem; }
}
`;
