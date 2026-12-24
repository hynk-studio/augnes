// Owner-only additions to the private workspace stylesheet.
export const listingEditorStyle = `
#listing-management { padding-inline: 0; }
#listing-management .recipient-work { padding-inline: clamp(1rem,4vw,3rem); }
#listing-management .listing-address { display: block; margin-block: .2rem 1.1rem; }
#listing-preview { min-height: 0; margin-block: 1rem 2rem; padding-block: var(--gap); border-block: 1px solid var(--line); }
#listing-preview > .project-home { width: min(100%, var(--page-width)); margin-inline: auto; padding-inline: var(--gutter); }
#listing-editor > details > summary { width: 100%; font: 600 1.05rem/1.45 var(--heading); letter-spacing: -.02em; }
#listing-editor > details > summary span { font: 400 .9rem/1.55 var(--body); color: var(--muted); }
#listing-editor :is(input,textarea,select):not([type=checkbox]) { display: block; margin-top: .32rem; font-weight: 400; }
#listing-editor .listing-row, #listing-editor .listing-copy {
  border: 1px solid var(--line); background: var(--sheet); padding: .3rem clamp(.75rem,2.8vw,1.25rem);
}
#listing-editor .listing-row[open] { padding-block-end: 1rem; }
#listing-editor .listing-row > summary { width: 100%; }
#listing-editor .listing-row:has([name$=".remove"]:checked) > summary { color: var(--warning-line); text-decoration: line-through; }
#listing-editor .listing-row label:has(input[type=checkbox]) {
  display: flex; align-items: center; min-height: 44px; margin: 0; font-weight: 400; cursor: pointer;
}
#listing-editor .listing-row fieldset { margin-block: 1rem .3rem; }
#listing-editor .listing-row legend { padding: 0; font-weight: 600; }
#listing-editor .listing-row label:has([name$=".remove"]) { color: var(--warning-line); margin-top: .65rem; }
#listing-editor .listing-copy section { border-block-start: 1px solid var(--line); padding-block: .75rem; }
#listing-editor .listing-copy p { margin-block: .25rem .8rem; }
#listing-editor .listing-copy button { margin-bottom: .5rem; }
#listing-editor .listing-copy .actions { margin-bottom: 0; }
#listing-editor .listing-copy .hint { margin-bottom: .3rem; }
#listing-editor .listing-copy:has(:focus-visible) { border-color: var(--focus); }
#listing-choose, #listing-editor [data-main-result] { margin-block: .25rem .6rem; }
#listing-confirm { padding-top: 1.25rem; border-top: 1px solid var(--line); }
`;
