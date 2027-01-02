import { dot, graphic, repeat, round } from './fold-graphics';

// A fixed illustration, independent of readers, activity counts or results.
const penguin = '<ellipse cx="36" cy="61" rx="22" ry="3" fill="#565db2" opacity=".14"/><path d="M23 22Q24 8 36 8Q50 8 49 23Q55 29 59 45Q53 47 50 42Q51 58 39 59L30 59Q20 57 21 40Q18 46 12 46Q16 30 23 22" fill="#313f72"/><path d="M21 32Q24 17 34 21Q42 24 44 34Q56 60 33 58Q18 57 21 32" fill="#fefefe"/><path d="M28 29Q30 37 43 34L42 28L33 24" fill="#ffd492"/><path d="M35 24L54 20L39 28Z" fill="#e98c43"/><circle cx="37" cy="18" r="2.6" fill="white"/><circle cx="38" cy="18" r="1.1" fill="black"/><path d="M28 57l-8 4h13l1-4M40 57l1 4h12l-9-5" fill="#f4a84e"/>';

function globe() {
  const grid = repeat(3, i => `<ellipse rx="${18 + 19*i}" ry="67"/>`) +
    repeat(5, i => {
      const y = (i-2)*23, x = round(Math.sqrt(67**2 - y**2));
      return `<path d="M-${x} ${y}Q0 ${y+12} ${x} ${y}"/>`;
    });
  return `<g transform="translate(105 94) rotate(13)" color="var(--link)">
    <g stroke="currentColor"><circle r="75" opacity=".22" stroke-dasharray="1 5"/>
      <circle r="67" fill="currentColor" fill-opacity=".055" opacity=".75"/>
      <g opacity=".19">${grid}</g></g>
    <defs><pattern id="earth-dots" patternUnits="userSpaceOnUse" width="3.2" height="3.2">
      ${dot(1.6,1.6,'currentColor',1.15)}</pattern></defs>
    <path fill="url(#earth-dots)" opacity=".86" d="M-59 -22l9 -16 14 -8 13 4 5 -4 10 8 -13 8 -1 9 -8 3 -6 12 6 8 -9 -3 -8 -14zM-28 4l13 3 14 12 -9 12 -7 17 -7 4 1 -22 -11 -10zM-20 -51l16 -7 3 10 -12 9zM-2 -16l7 -13 12 -3 4 -9 19 -3 11 12 9 20 -14 -3 -9 12 -6 10 -7 -14 -8 2 -4 -7 -6 2zM0 -4l18 4 10 12 -9 6 -5 20 -8 4 -4 -18 -11 -4 -2 -14zM40 20l13 -6 3 14 -13 5 -10 -5z"/>
    <g stroke="currentColor" transform="rotate(-31)" opacity=".49">
      ${repeat(3,i => `<ellipse rx="${91+i*4}" ry="${22+i*3}" stroke-width=".6"/>`)}</g>
    ${dot(-80,36,'currentColor',4)}${dot(47,-43,'var(--selected)',4)}</g>`;
}

function constellation() {
  return `<g transform="translate(105 94)" color="var(--trace)">
    <g stroke="currentColor"><circle r="75" opacity=".32" stroke-dasharray="1 5"/>
      <circle r="67" fill="currentColor" fill-opacity=".055" opacity=".8"/>
      ${repeat(6, i => `<ellipse rx="67" ry="34" transform="rotate(${30*i})" opacity=".23"/>`)}
      <ellipse rx="92" ry="24" transform="rotate(19)" opacity=".65"/>
      <path d="M-43 -13 24 -50 48 17 -21 48Z M-43 -13 48 17 M-21 48 24 -50" opacity=".7"/></g>
    ${repeat(18,i => {
      const angle = i * 2.4, r = 40 + i * 1.45;
      return dot(round(r*Math.sin(angle)),round(r*Math.cos(angle)),i%3?'currentColor':'var(--link)',1.55);
    })}
    <path fill="#ca467e" opacity=".78" d="M-43 -13 24 -50 -15 -5 -21 48Z"/>
    <path fill="var(--link)" opacity=".76" d="M24 -50 48 17 -21 48 21 10Z"/>
    <path fill="currentColor" opacity=".55" d="M24 -50 -15 -5 4 1 21 10Z"/>
    <circle r="10" fill="var(--surface)" stroke="currentColor"/>
    ${[[-43,-13],[24,-50],[48,17],[-21,48],[-84,-26],[75,37],[0,0]].map(([x,y],i) =>
      dot(x,y,i%2?'var(--link)':'currentColor',i===6?6:3.5)).join('')}</g>`;
}

// The two branches are reports on the same study. The separate right
// ribbon is its follow-up, never a flow of participants to Agent Watch.
function ribbon(endX: number, endY: number, color: string) {
  return `<g stroke="${color}">${repeat(11, i => {
    const d = (i-5)*8;
    return `<path d="M250 100 C${(250+endX)/2} ${100-d} ${(250+endX)/2} ${endY+d} ${endX} ${endY}"
      stroke-width="1.2" opacity=".63"/>`;
  })}</g>`;
}

export const storyArt = {
  earth: graphic(210,188,globe()),
  agents: graphic(210,188,constellation()),
  waves: graphic(500,200,
    ribbon(130,37,'var(--link)') + ribbon(130,163,'var(--link)') +
    `<g class="story-update">${ribbon(412,100,'var(--trace)')}</g>`
  ).replace('<svg ', '<svg preserveAspectRatio="none" '),
};

export const palmerIllustration = graphic(72,66,penguin);

export function roleIcon(role: 'personal' | 'agent' | 'reader') {
  const paths = {
    personal: '<path d="M2 12Q12 -2 22 12Q12 26 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    agent: '<path d="M12 2 21 7V17L12 22 3 17V7ZM3 7 12 12 21 7M12 12V22"/>',
    reader: '<circle cx="12" cy="7" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  };
  return graphic(24,24,`<g stroke="currentColor" stroke-width="1.65" stroke-linejoin="round">${paths[role]}</g>`);
}
