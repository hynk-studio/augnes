import { skins } from './appearance';

// A single stylesheet, embedded by the local layout and the web CSS endpoints.
// Default and no-script rendering are always Light, independent of the OS palette.
export const skinStyle = `
:root, [data-sample="light"] .appearance-swatch {
  color-scheme: light;
  --paper: #f1f1f4; --surface: #fcfcfe; --ink: #313249; --muted: #595c72;
  --title: #464760; --link: #535ba6; --focus: #5455b0; --soft: #e7e9f6;
  --action: #464760; --action-ink: #fcfcfe; --action-hover: #393d6a;
  --control-line: #73778e; --line: #c9cbd9;
  --desk: #282938; --desk-ink: #f1f1f4; --desk-muted: #c5c8db;
  --desk-line: #535568; --desk-link: #b4bef4;
  --rose: #e6aec7; --selected: #824060; --chosen: #efdee8;
  --observation: #83dce8; --inspected: #33384b; --trace: #176775;
  --confirmed: #c6dfa1; --success: #405e25;
  --warning: #f8eedc; --warning-line: #82561b; --error: #9b3342;
  --canvas: var(--paper); --rail: var(--paper); --sheet: var(--surface);
  --well: var(--desk); --press: var(--action); --rise: none; --recess: none;
  --heading: Sora, "IBM Plex Sans KR", system-ui, sans-serif;
  --body: Geist, "IBM Plex Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", system-ui, sans-serif;
  --mono: "IBM Plex Mono", ui-monospace, Consolas, monospace;
}
:root[data-skin="ink"], :root[data-skin="blue"], [data-sample="ink"] .appearance-swatch {
  color-scheme: dark;
  --paper: #212330; --surface: #2d2f41; --ink: var(--desk-ink); --title: var(--ink);
  --muted: var(--desk-muted); --line: #51546b; --control-line: #969bb5;
  --link: var(--desk-link); --focus: #c4c2ff; --soft: #373b58;
  --selected: var(--rose); --chosen: #412f44; --trace: var(--observation);
  --success: var(--confirmed); --warning: #403629; --warning-line: #efca8d; --error: #ffadba;
  --action: #c2c7fa; --action-ink: #202238; --action-hover: #dadcff;
}
:root[data-skin="blue"], [data-sample="blue"] .appearance-swatch {
  --paper: #273239; --surface: #303d45; --ink: #eef4f7; --muted: #c1d1da;
  --link: #a7dbf8; --focus: #c6c7ff; --soft: #344d5e;
  --line: #526875; --control-line: #8ca9b9;
  --action: #a0d4ee; --action-ink: #07131b; --action-hover: #c3e8fa;
  --chosen: #483643; --selected: #ffc6dd; --trace: #8de6ea;
  --desk: #14242c; --desk-line: #435c69; --desk-link: var(--link);
  --desk-ink: #eef4f7; --desk-muted: var(--muted); --inspected: #23424e;
  --canvas: radial-gradient(ellipse at 64% 0%, #ffffff0e, transparent 54%),
    linear-gradient(148deg, #3a454c, #2d383f 46%, #20292f);
  --rail: linear-gradient(150deg, #242f36, #182028 70%);
  --sheet: linear-gradient(155deg, #3b4850, var(--surface) 86%);
  --well: linear-gradient(150deg, #1e333e, #11222c);
  --press: linear-gradient(#acdcf4, #77b6db);
  --rise: inset 0 1px #e1f0f829, 0 8px 18px #00060b33, inset 0 -1px #00050a66;
  --recess: inset 0 2px 5px #00050a4d, inset 0 -1px #e1f0f80e;
}

/* Fold marks accompany words, never replace a label or imply authorization. */
.fold-mark {
  display: inline-block; width: 1.4em; height: 1.4em; margin-inline-end: .38em;
  vertical-align: -.36em; flex: none; color: var(--link); pointer-events: none;
}
.fold-mark.fold-source { color: var(--trace); }
.fold-mark:is(.fold-open,.fold-question,.fold-recorded) { color: var(--selected); }
:is(.action-link,button.primary,.blank-state-primary-action,[data-augnes-primary-action]) .fold-mark {
  color: inherit;
}

/* The browser default gray can disappear inside a dark field. */
:where(input, textarea)::placeholder { color: var(--muted); opacity: 1; }

/* The same compact trigger and native dialog on both surfaces. */
button.appearance-button, .appearance-button .appearance-current { display: none; }
:root[data-skin] button.appearance-button {
  display: inline-flex; align-items: center; justify-content: center; gap: .5rem;
  padding: .4rem .15rem; min-height: 44px; max-width: 100%;
  border: 0; border-radius: 0; box-shadow: none; background: transparent;
  color: var(--title); font: 500 .925rem/1.35 var(--body); cursor: pointer;
  overflow-wrap: anywhere;
}
:root[data-skin] button.appearance-button:hover { color: var(--link); background: var(--soft); }
${skins.map(([value]) => `:root[data-skin="${value}"] .appearance-button [data-current="${value}"]`).join(', ')} {
  display: block; position: absolute; width: 1px; height: 1px;
  clip-path: inset(50%); overflow: hidden; white-space: nowrap;
}
.appearance-swatch {
  display: inline-block; flex: none; width: 1.1rem; height: 1.1rem;
  box-sizing: border-box; border-radius: 50%; border: 1px solid var(--control-line);
  background: linear-gradient(125deg, var(--paper) 45%, var(--action) 46% 76%, var(--selected) 77%);
}
dialog.appearance-dialog {
  box-sizing: border-box; margin: auto; width: min(24rem, 100% - 2rem);
  max-width: none; max-height: calc(100dvh - 2rem); overflow: auto; overscroll-behavior: contain;
  padding: clamp(1rem, 4vw, 1.6rem); background: var(--sheet); color: var(--ink);
  font: 1rem/1.4 var(--body); text-align: start; overflow-wrap: anywhere;
  border: 1px solid var(--line); box-shadow: 0 1rem 4rem #08111e38;
}
dialog.appearance-dialog::backdrop { background: #10142693; }
dialog.appearance-dialog h2 { margin: 0 0 1rem; color: var(--title); font: 600 1.25rem/1.3 var(--heading); letter-spacing: -.03em; }
dialog.appearance-dialog fieldset { display: grid; gap: .3rem; margin: 0; padding: 0; min-width: 0; border: 0; }
dialog.appearance-dialog label {
  display: grid; grid-template-columns: auto minmax(0,1fr) auto; align-items: center;
  column-gap: .85rem; min-height: 44px; padding: .8rem; margin: 0;
  font: inherit; color: inherit; cursor: pointer;
}
dialog.appearance-dialog label:hover { background: var(--soft); }
dialog.appearance-dialog label:has(:checked) { background: var(--chosen); }
dialog.appearance-dialog label:has(:focus-visible),
:root button.appearance-button:focus-visible, dialog.appearance-dialog button:focus-visible {
  outline: 3px solid var(--focus); outline-offset: 2px;
}
/* A single focus ring encompasses the whole clickable row. */
dialog.appearance-dialog label:has(:focus-visible) input:focus-visible { outline: none; }
dialog.appearance-dialog strong { font-weight: 620; }
dialog.appearance-dialog small { display: block; font-size: .9rem; color: var(--muted); }
dialog.appearance-dialog .appearance-swatch { width: 1.8rem; height: 1.8rem; }
dialog.appearance-dialog input { margin: 0; width: 1.15rem; height: 1.15rem; accent-color: var(--selected); }
dialog.appearance-dialog p { margin: 1rem 0; font: 400 .9rem/1.5 var(--body); color: var(--muted); }
dialog.appearance-dialog button {
  padding: .5rem 1rem; min-height: 44px; min-width: 6rem; max-width: 100%;
  color: var(--ink); background: var(--surface); border: 1px solid var(--control-line);
  font: 550 .96rem/1.4 var(--body); cursor: pointer;
}
dialog.appearance-dialog button:hover { background: var(--soft); }
@media (max-width: 23rem) {
  dialog.appearance-dialog label { padding: .6rem .35rem; column-gap: .45rem; }
  dialog.appearance-dialog .appearance-swatch { width: 1rem; height: 1rem; }
}
@media (forced-colors: active) {
  dialog.appearance-dialog, :root[data-skin] button.appearance-button { border: 1px solid ButtonText; }
  .appearance-swatch { display: none; }
  dialog.appearance-dialog label { grid-template-columns: minmax(0,1fr) auto; }
}
`;
