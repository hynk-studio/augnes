import { foldPaths, type FoldMarkKind } from '../../../design/fold';

// Inline SVG is independent of script, font and image loading. Only the fixed
// paths and numbers below enter it. Personal text stays in the existing DOM.
export function foldMark(kind: FoldMarkKind) {
  // Whitespace between SVG tags would change the host heading’s textContent.
  return `<svg aria-hidden="true" focusable="false" class="fold-mark fold-${kind}"
    viewBox="0 0 32 32" width="22" height="22" stroke="currentColor" stroke-width="1.8"
    stroke-linecap="round" stroke-linejoin="round" fill="${kind === 'recorded' ? 'currentColor' : 'none'}"><path d="${foldPaths[kind]}"/></svg>`;
}

export const round = (n: number) => Math.round(n * 10) / 10;
export const repeat = (n: number, draw: (i: number) => string) =>
  Array.from({length: n}, (_, i) => draw(i)).join('');
export const graphic = (width: number, height: number, shapes: string) =>
  `<svg class="fold-drawing" aria-hidden="true" focusable="false" viewBox="0 0 ${width} ${height}"
    fill="none" stroke-linecap="round">${shapes}</svg>`;
export const dot = (x: number, y: number, color: string, size = 2.5) =>
  `<circle cx="${x}" cy="${y}" r="${size}" fill="${color}"/>`;
export const iris = '#b8b5ff', ice = '#84e4ee', pink = '#f8b1cf', paper = '#e4e5fc';

// A gap marks a separate step. Even a connected ribbon expresses only the
// relationship named alongside it, never the quality of a result.
function ribbon(gap: boolean) {
  return graphic(500, 142, repeat(2, side => {
    const start = side ? 495 : 5, dir = side ? -1 : 1;
    const stop = 250 - dir * (gap ? 22 : 4);
    const color = gap ? (side ? pink : ice) : (side ? ice : iris);
    const lines = repeat(41, i => {
      const y = (i / 40 - .5) * 151;
      return `M${start} 71C${start+dir*86} 71 ${start+dir*88} ${round(71+y*1.55)} ${start+dir*155} ${round(71+y*.56)}S${stop-dir*19} ${round(71+y*.37)} ${stop} ${round(71+(gap ? y*.38 : 0))}`;
    });
    return `<path stroke="${color}" opacity=".68"${gap && side ? ' stroke-dasharray="2 3"' : ''} d="${lines}"/>`
      + dot(start, 71, color)
      + (gap ? `<path stroke="${color}" stroke-width="1.8" d="M${stop} 36v70"/>` : '');
  }) + (gap ? '' : `<path stroke="${paper}" stroke-width="1.8" d="M242 64l7 7-7 7m9-14 7 7-7 7"/>`));
}

export const separateStep = ribbon(true);
const linkedStep = ribbon(false);

// Templates are inert. Existing clients clone the relevant glyphs only when
// they have a record to show. No content or indicators are stored in the data.
export const foldTemplates = (Object.keys(foldPaths) as FoldMarkKind[])
  .map(kind => `<template id="fold-${kind}">${foldMark(kind)}</template>`).join('')
  + `<template id="fold-gap">${separateStep}</template><template id="fold-link">${linkedStep}</template>`;
