export const sourceStyle=`
.as-enter, .as-info a, .as-heading a, .as-context a, .as-empty a {
  display: inline-flex; min-height: 44px; align-items: center;
}
.as-enter { font-weight: 600; margin: -.7rem 0 .35rem; }
.aw-sources { font-variant-numeric: tabular-nums; }
.as-info, .as-heading { display: flex; flex-wrap: wrap; align-items: center; gap: 0 1.25rem;
  border-block: 1px solid var(--line); margin-top: .8rem; font-size: .92rem; }
.as-info details { margin: 0 auto 0 0; border: 0; padding: 0; }
.as-info details[open] { flex-basis: 100%; }
.as-info details[open] ~ a { margin-right: 1rem; }
.as-info summary { color: var(--link); font-weight: 600; min-height: 44px; }
.as-caption, .as-kicker { color: var(--muted); font-size: .86rem; margin: .8rem 0 .35rem; }
.as-kicker { font-weight: 600; color: var(--selected); }
.as-filters { display: flex; gap: .65rem; }
.as-filters > * { display: flex; justify-content: center; align-items: center; gap: .6rem;
  min-height: 46px; padding: .35rem .95rem; text-decoration: none; color: var(--muted); font-size: .93rem; }
.as-filters b { font-size: 1.12rem; }
.as-filters > [aria-current] { color: var(--selected); background: var(--chosen); box-shadow: inset 0 -3px currentColor; }
.as-filters a:hover, a.as-row:hover, a.as-row:focus-visible, a.as-row:target { background: var(--soft); }
a.as-row:hover .as-name, .as-filters a:hover { text-decoration: underline; }
a.as-row:target { box-shadow: inset 4px 0 var(--selected); }
.as-table { border: 1px solid var(--line); background: var(--sheet); }
.as-table ul { margin: 0; list-style: none; padding: 0; }
.as-row { display: grid; grid-template-columns: minmax(0,1.42fr) repeat(3,1fr) 6rem; gap: .75rem;
  padding: .68rem 1rem; min-height: 56px; align-items: center; color: var(--title); text-decoration: none;
  border-top: 1px solid var(--line); font-size: .93rem; }
.as-head { border-top: 0; background: var(--soft); color: var(--muted); min-height: 38px; font-size: .86rem; padding-block: .45rem; }
.as-head > :not(:first-child), .as-result { text-align: right; }
.as-cell { display: flex; align-items: center; justify-content: flex-end; gap: .35rem; }
.as-cell b { font-size: .92rem; min-width: 4.65rem; text-align: end; white-space: nowrap; }
.as-result { color: var(--muted); font-size: .86rem; }
.as-result[data-pattern=split] { color: var(--selected); font-weight: 600; }
.as-plot { display: block; width: 100%; }
.as-cell .as-plot { min-width: 0; max-width: 5.4rem; }
.aw-sources [data-dir] { color: var(--movement,var(--muted)); }
.as-plot circle { fill: currentColor; }
.as-plot line { stroke: currentColor; stroke-width: 1.6; }
.as-empty { padding: .3rem 1rem; }
.as-heading { margin: .5rem 0; justify-content: space-between; border: 0; }
.as-heading strong { color: var(--title); font-size: 1.1rem; }
.as-panels, .as-context { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 1px;
  border: 1px solid var(--line); background: var(--line); }
.as-panel, .as-context > div { background: var(--sheet); padding: 1rem 1.2rem; }
.as-panel { display: grid; grid-template-columns: auto 1fr; gap: .35rem; align-items: center; }
.as-panel b { text-align: end; }
.as-panel span, .as-panel svg { grid-column: 1/-1; }
.as-panel span { font-size: .91rem; color: var(--muted); }
.as-panel svg { margin-top: .8rem; border-bottom: 1px solid var(--line); }
.as-panel line { stroke-width: 2.2; }
.aw-sources .as-months { margin: 1rem 0; width: 100%; border-collapse: collapse; }
.aw-sources .as-months :is(th,td) { white-space: nowrap; color: var(--ink); text-align: right; padding: .6rem; border-bottom: 1px solid var(--line); }
.aw-sources .as-months th:first-child { text-align: left; }
.aw-sources .as-months thead { background: var(--soft); }
.as-context { grid-template-columns: repeat(2,minmax(0,1fr)); margin: 1.15rem 0; }
.as-context h3 { margin: 0; font-size: 1.1rem; }
.as-context p { font-size: .92rem; color: var(--muted); }
.as-context dl { display: flex; justify-content: space-between; flex-wrap: wrap; gap: .65rem;
  margin: .8rem 0 0; border-top: 1px solid var(--line); padding-block: .9rem .4rem; }
.as-context dl > div { flex: 1 0 auto; }
.as-context dt { font-size: .85rem; color: var(--muted); }
.as-context dd { margin: .2rem 0; color: var(--title); font-weight: 600; }
.aw-sources code { overflow-wrap: anywhere; word-break: break-all; white-space: normal; font-size: .83rem; }
@media(max-width: 60rem) {
  .as-row { font-size: .85rem; padding-inline: .7rem; gap: .55rem; grid-template-columns: minmax(0,1.45fr) repeat(3,1fr) 5rem; }
  .as-cell b { font-size: .84rem; min-width: 4rem; }
  .as-result { font-size: .81rem; }
  .as-panel, .as-context > div { padding: .9rem; font-size: .9rem; }
  .as-context dl > div { flex-basis: 26%; }
}
@media(max-width: 50rem) {
  .as-cell svg { display: none; }
  .as-row { grid-template-columns: minmax(0,1fr) repeat(3,6rem) 5.2rem; }
  .as-panel { grid-template-columns: 1fr; }
  .as-panel b { text-align: left; }
  .as-panel span { font-size: .82rem; }
}
@media(max-width: 40rem) {
  .as-filters { gap: 0; }
  .as-filters > * { flex: 1 0 auto; flex-direction: column; gap: 0; padding: .35rem .15rem; font-size: .81rem; }
  .as-caption { font-size: .81rem; margin: .6rem 0 .25rem; }
  .as-info { font-size: .83rem; gap: .1rem .8rem; }
  .as-row { grid-template-columns: repeat(3,minmax(0,1fr)); grid-template-areas: 'name name status' 'api code chat';
    padding: .7rem .75rem; gap: .28rem; }
  .as-name { grid-area: name; font-size: .95rem; }
  .as-result { grid-area: status; }
  .as-cell { justify-content: start; }
  .as-cell b { min-width: 0; font-size: .89rem; }
  .as-cell[data-key=chat] { justify-content: end; }
  .as-cell[data-key=code] { justify-content: center; }
  .as-head { position: sticky; top: 0; z-index: 1; min-height: 36px; padding-block: .35rem; grid-template-areas: none; }
  .as-head > span:first-child, .as-head > span:last-child { display: none; }
  .as-head > span:nth-child(2) { text-align: left; }
  .as-head > span:nth-child(3) { text-align: center; }
  .as-heading { gap: .5rem; }
  .as-heading strong { font-size: .97rem; }
  .as-context, .as-panels { grid-template-columns: 1fr; }
  .as-panel { grid-template-columns: 1fr 36%; padding: .7rem .8rem; gap: .1rem; }
  .as-panel b { grid-row: 2; font-size: 1.03rem; }
  .as-panel span { grid-column: 1; }
  .as-panel svg { grid-column: 2; grid-row: 1/4; margin: 0; }
  .as-panel line { stroke-width: 3.3; }
  .as-panel circle { r: 5px; }
  .aw-sources .as-months :is(th,td) { padding: .6rem .3rem; font-size: .85rem; }
  .as-info details[open] ~ a { margin-right: 0; }
  .as-context dl > div { flex-basis: 26%; }
  a.as-row { scroll-margin-top: 40px; }
}
@media(max-width: 23rem) {
  .aw-sources .aw-intro { font-size: .86rem; margin-bottom: .5rem; }
  .aw-sources .as-info summary { font-size: .81rem; }
  .as-row { padding-inline: .55rem; }
  .as-name { font-size: .88rem; }
  .as-info { font-size: .76rem; gap: 0 .5rem; margin-top: .28rem; }
  .as-caption { margin-top: .25rem; }
  .as-cell b { font-size: .82rem; }
  .as-head, .as-filters > * { font-size: .76rem; }
  .aw-sources .as-months :is(th,td) { padding-inline: .2rem; font-size: .77rem; }
  .as-panel { grid-template-columns: 1fr 35%; }
}
`;
