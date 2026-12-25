import { loungeActivities, seed } from './public-activities';
import { dot, graphic, ice, iris, paper, pink, repeat, round } from './fold-graphics';

function twoClips() {
  return repeat(2, side => {
    const x = side ? 217 : 116, y = side ? 84 : 40;
    const lines = repeat(22, i => {
      const high = round(y + (i / 21 - .5) * 122);
      return `M13 ${y}C${x-41} ${y} ${x-52} ${high} ${x} ${y}S${x+52} ${y} 335 ${y}`;
    });
    return `<path stroke="${side ? ice : iris}" opacity=".56" d="${lines}"/>
      <path stroke="${pink}" stroke-width="1.6" d="M${x} ${y-26}v52"/>` + dot(x,y,paper,3);
  }) + `<path stroke="${pink}" stroke-dasharray="3 5" d="M116 41L217 84"/>`;
}

function beats() {
  return repeat(seed.length, i => {
    const x = 24 + 43 * i, tap = seed[i] === '1';
    const color = i === 3 ? pink : tap ? ice : iris;
    const lines = repeat(13, j => `M${x-19} 62Q${x} ${round(62+(j/12-.5)*(tap ? 176 : 52))} ${x+19} 62`);
    return `<path stroke="${color}" opacity=".79" d="${lines}"/>` + dot(x,62,color);
  });
}

// A schematic of leaving one group out. No observed values are encoded.
function prediction() {
  const points = Array.from({length: 19}, (_, i) => {
    const angle = i * 2.4, r = 15 + Math.sqrt(i) * 15;
    return {x:round(159+Math.cos(angle)*r*1.65), y:round(60+Math.sin(angle)*r*.7)};
  });
  const lines = points.slice(1).map(({x,y}, i) => {
    const parent = points[Math.floor(i/2)];
    return `M${x} ${y}L${parent.x} ${parent.y}`;
  }).join('');
  return `<path d="${lines}" stroke="${iris}" opacity=".52"/>`
    + points.map(({x,y}, i) => dot(x,y,i === 0 ? pink : i%2 ? ice : iris, i === 0 ? 6 : 2.45)).join('')
    + `<circle cx="${points[0].x}" cy="60" r="15" stroke="${pink}" stroke-dasharray="3 4"/>`;
}

const drawings = {watch: twoClips(), play: beats(), check: prediction()};
export function activityDrawing(id: typeof loungeActivities[number]['id']) {
  return graphic(348,124,drawings[id]);
}

// Use the same listing identities as the exercise itself. Never assign
// unrelated directory results an activity on the basis of their position.
export function relatedActivity(project: {id: string; result_url?: string | null}) {
  if (!project.result_url) return;
  return loungeActivities.find(activity => 'listing' in activity
    ? project.id === activity.listing.id && project.result_url === activity.listing.result_url
    : project.result_url === activity.material);
}
