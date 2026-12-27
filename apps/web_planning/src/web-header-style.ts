// Weight distinguishes the current destination even when colors look alike.
// The compact settings button uses the weight of its icon instead of text.
const selected = `:is(.site-header nav, .explore-views, .connection-mode, .study-nav, .connection-paths, .conversation-filter, .talk-nav) a[aria-current]`;
const settings = '.site-header .header-tools .header-toggle[aria-current=true]';

export const headerStyle = `
${selected}, ${settings} {
  color: var(--selected); font-weight: 650; text-decoration: none;
}
${settings} svg { stroke-width: 2.4; }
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
/* Nested in the compact settings popover, and directly on the home page. */
.site-header .language-trigger {
  color: var(--title); background: transparent; border: 0; font: inherit;
  font-size: .94rem; min-height: 44px; padding: .4rem .25rem;
}
.site-header #header-options:popover-open .language-trigger { text-align: start; padding: .5rem .75rem; }
.site-header .language-trigger:hover { color: var(--link); text-decoration: underline; }
.site-header #intro-language {
  position: fixed; inset: 0; margin: auto; width: min(25rem,100% - 1.5rem);
  max-height: calc(100dvh - 2rem); overflow: auto; padding: .9rem;
  border: 1px solid var(--line); border-radius: .75rem; box-shadow: 0 .6rem 2rem #14162f22;
  color: var(--ink); background: var(--surface); text-align: start;
}
#intro-language .language-list {
  display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: .2rem;
  margin-block: .65rem; padding-block: .5rem; border-block: 1px solid var(--line);
}
#intro-language .language-list button {
  font: inherit; padding: .45rem; min-height: 44px; text-align: start; border: 1px solid transparent;
  color: var(--title); background: transparent; overflow-wrap: anywhere; white-space: normal;
}
#intro-language .language-list button:hover { background: var(--soft); }
#intro-language .language-list button[aria-pressed=true] {
  border-color: var(--selected); color: var(--selected); font-weight: 650; background: var(--chosen);
}
#intro-language p { margin: .35rem 0 0; color: var(--muted); font-size: .88rem; }
#intro-language p:empty { display: none; }
.site-header:dir(rtl) #header-options:popover-open { left: var(--gutter,1rem); right: auto; }
.site-header .header-main a, .site-header .header-tools > a { min-width: 0; overflow-wrap: anywhere; }
@media (forced-colors: active) {
  ${selected} { text-decoration: underline; }
}
`;
