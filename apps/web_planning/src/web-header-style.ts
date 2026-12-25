// Keep the current destination distinct from keyboard focus and hover. A mark
// outside the text flow doesn't add a border or change a row's height.
const selected = `:is(.site-header nav, .explore-views, .connection-mode, .study-nav, .connection-paths, .conversation-filter, .talk-nav) a[aria-current]`;
const settings = '.header-tools:has(#header-options [aria-current]) .header-toggle';

export const headerStyle = `
${selected}, ${settings} {
  position: relative; color: var(--selected); font-weight: 650; text-decoration: none;
}
${selected}::after, ${settings}::after {
  content: ""; position: absolute; inset-block-end: 3px; left: 50%; transform: translateX(-50%);
  width: .78rem; height: .4rem; clip-path: polygon(0 50%,50% 0,100% 50%,50% 100%);
  background: linear-gradient(to bottom, currentColor 50%, color-mix(in srgb,currentColor 60%,transparent) 50%);
  pointer-events: none;
}
body > .site-header {
  padding-block: .85rem; gap: .25rem clamp(1rem,2.5vw,3rem); font-weight: 500;
}
.site-header .brand-logo, .site-header .brand-logo img { width: clamp(7.5rem,11vw,9.5rem); }
.site-header nav, .site-header #header-options {
  display: flex; flex-wrap: wrap; align-items: center; gap: .25rem clamp(.5rem,1.45vw,1.6rem);
}
.site-header nav a {
  display: inline-flex; align-items: center; justify-content: center; margin: 0;
  min-height: 44px; padding: .4rem .25rem; color: var(--title); text-decoration: none; font-size: .94rem;
}
.site-header nav a:not([aria-current]):hover { color: var(--link); background: transparent; }
.site-header .header-tools { margin-inline-start: auto; }
.site-header #header-options {
  position: static; margin: 0; padding: 0; border: 0; color: inherit; background: none;
  width: auto; max-width: 100%; overflow: visible;
}
.site-header .header-toggle { display: none; }
@media (width > 56em) {
  /* Let the optional signed-in shortcuts wrap as one group. */
  .site-header .with-shortcuts { display: contents; }
  .site-header .header-tools > a, .site-header #header-options { margin-inline-start: auto; }
}
@media (max-width: 56em) {
  body > .site-header {
    display: grid; grid-template-columns: minmax(0,1fr) auto; gap: 0 .5rem; padding-block: .4rem .2rem;
    reading-flow: grid-rows;
  }
  .site-header .wordmark { justify-self: start; max-width: 100%; }
  .site-header .brand-logo, .site-header .brand-logo img { width: clamp(5.5rem,30vw,7.6rem); max-width: 100%; }
  .site-header .header-main {
    grid-area: 2 / 1 / 3 / -1; display: grid; grid-auto-flow: column;
    grid-auto-columns: minmax(min-content,1fr); gap: 0;
  }
  .site-header:not(.public-header) .header-main { grid-auto-columns: auto; }
  .site-header .header-tools { grid-area: 1 / 2; gap: .4rem; }
  .site-header nav a { padding-inline: .12rem; font-size: .9rem; text-align: center; overflow-wrap: anywhere; }
  @supports not selector(:popover-open) {
    .site-header .header-tools { grid-area: 2 / 1 / 3 / -1; }
    .site-header .header-main { grid-row: 3; }
  }
  @supports selector(:popover-open) {
    .site-header button.header-toggle {
      display: inline-grid; place-items: center; width: 44px; height: 44px;
      padding: 0; border: 0; color: var(--title); background: transparent; box-shadow: none;
    }
    .site-header .header-toggle:is(:hover,:focus-visible), .header-tools:has(:popover-open) .header-toggle {
      color: var(--link);
    }
    .site-header #header-options:not(:popover-open),
    :root:not([data-skin]) .header-toggle:has(+ #header-options .appearance-button:only-child) { display: none; }
  }
}
.site-header #header-options:popover-open {
  position: absolute; inset: calc(.4rem + 44px) var(--gutter, 1rem) auto auto;
  display: grid; gap: 0; width: min(14rem,100% - 2rem); padding: .5rem;
  max-height: calc(100dvh - 4rem); overflow: auto;
  border: 1px solid var(--line); background: var(--surface); box-shadow: 0 .6rem 2rem #14162f22;
}
.site-header #header-options:popover-open :is(a,button.appearance-button) {
  justify-content: start; min-height: 44px; padding: .5rem .75rem; text-align: start;
}
.site-header #header-options:popover-open a:hover { background: var(--soft); }
.site-header #header-options:popover-open a[aria-current]::after { inset: 50% .55rem auto auto; transform: translateY(-50%); }
@media (forced-colors: active) {
  ${selected}, ${settings} { text-decoration: underline; }
  ${selected}::after, ${settings}::after { background: CanvasText; }
}
`;
