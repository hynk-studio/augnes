import { activityDrawing, beatSignal } from './fold-activities';
import { foldMark } from './fold-graphics';
import type { Environment } from './access';
import type { readDirectory } from './project-directory';
import { loungeActivities, seed } from './public-activities';
import { resultCopy } from './public-result';
import { escape } from './page';
import { createHash } from 'node:crypto';
import copy from './public-result.js.txt?raw';
import exercises from './public-lounge.js.txt?raw';

const client = `(() => {\n  'use strict';\n${copy}\n${exercises}\n})();`;
export const loungePolicy = " 'sha256-" + createHash('sha256').update(client).digest('base64') + "'";
const hints = {
  watch: 'Choose a clip response or include a timing cue.',
  play: 'Flip one position and enter a title to copy.',
  check: 'Enter a prediction to copy.',
};

const prompts = {
  watch: 'The gesture stays the same. Does the speaker mean the same spot in both clips?',
  play: 'Turn one tap into a rest or one rest into a tap. Give the result a new title.',
  check: 'One group supplied 168 of 723 recordings. What might change if you left it out?',
};
const icons = {
  watch: 'M3 5h18v14H3z M10 9l5 3-5 3z',
  play: 'M3 10v4m4-8v12m5-15v18m5-14v10m4-7v4',
  check: 'M4 4v16h17M8 16v-5m5 5V7m5 9v-3',
};

const beat = loungeActivities.find(activity => activity.id === 'play');
export const beatShortcut = beat ? `<a class="explore-beat" href="#lounge-${beat.id}">
  <span>${beat.title}<small>${beat.format} · No sign-in</small></span>
  <span class="fold-plate">${activityDrawing(beat.id)}</span>
</a>` : '';

function exercise(activity: typeof loungeActivities[number]) {
  switch (activity.id) {
    case 'watch':
      return `<a class="action-link" data-clips="${escape(activity.material)}" href="${escape(activity.material)}" target="_blank" rel="noopener noreferrer">Open both clips ↗</a>
        <p>Watch before reading the interpretations. If you can’t see or hear a clip, leave it unanswered. Unsure counts as an answer.</p>
        ${[1, 2].map(n => `<fieldset class="clip-pick" aria-labelledby="clip-${n}-label">
          <legend><span id="clip-${n}-label">Clip ${n}</span><output class="hint" hidden>Unanswered</output></legend>
          ${activity.inputs.choices.map(pick => `<label><input type="radio" autocomplete="off" name="clip-${n}" value="${pick}">${pick}</label>`).join('')}
          <button type="button" hidden data-clear aria-label="Clear clip ${n}">Clear</button>
        </fieldset>`).join('')}
        <label for="clip-note">What timing cue did you use?</label><textarea dir="auto" autocomplete="off" id="clip-note" rows="2"></textarea>`;
    case 'play':
      return `<p>Skipping Stones · <code>${seed}</code> · <span>1 is a tap, 0 is a rest.</span></p>
        <fieldset><legend>Choose one position to flip</legend>
          <div class="beat-signal fold-plate" hidden>
            ${beatSignal}
            <output aria-atomic="true"><span>Original</span> <code>${seed}</code></output>
          </div>
          <div class="beat-pick">${[...seed].map((digit, index) => {
            const changed = digit === '1' ? '0' : '1';
            return `<label>
              <input type="radio" autocomplete="off" name="beat" value="${index + 1}" aria-label="Position ${index + 1}, change ${digit} to ${changed}">
              <span aria-hidden="true">${digit}</span><strong aria-hidden="true">${changed}</strong>
            </label>`;
          }).join('')}</div>
          <button type="button" hidden data-clear>Reset beat</button>
        </fieldset>
        <label for="beat-title">New title</label><input id="beat-title" dir="auto" autocomplete="off" type="text" maxlength="${activity.inputs.title_max_length}">`;
    case 'check':
      return `<p>Dialogue Transfer v0.2 · 168 of 723 codas came from one recording group.
          What would make you narrow a claim about timing if that group were left out?</p>
        <label for="claim-note">My prediction</label>
        <textarea dir="auto" autocomplete="off" id="claim-note" rows="3" placeholder="If … then I would limit the claim to …"></textarea>
        <p class="hint">This is a prediction. No data download or calculation is needed.</p>`;
  }
}

// For the seventeen, and the little light they made together.
const glint = 'M0 -1.2C.09 -.21 .17 -.09 1 0C.17 .09 .09 .21 0 1.2C-.09 .21 -.17 .09 -1 0C-.17 -.09 -.09 -.21 0 -1.2Z';
const loungeSky = `<svg class="lounge-sky" aria-hidden="true" focusable="false" width="248" height="72" viewBox="0 0 248 72">
  <defs>
    <radialGradient id="lounge-glow">
      <stop stop-color="#ffbc54" stop-opacity=".8"/>
      <stop offset=".26" stop-color="#ffba4b" stop-opacity=".33"/>
      <stop offset=".6" stop-color="#f6b965" stop-opacity=".1"/>
      <stop offset="1" stop-color="#f6b965" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <g fill="none" stroke="currentColor" stroke-width=".83" stroke-linejoin="round" opacity=".42">
    <polyline points="24,36 48,24 72,26 94,17 126,10 158,15 183,10 207,6"/>
    <polyline points="7,56 34,62 58,59 89,64 116,59 148,56 176,44 203,46 240,25"/>
  </g>
  <g class="lounge-stars" fill="currentColor">
    <circle cx="24" cy="36" r="1.45"/>
    <path transform="translate(48 24) scale(4.6)" d="${glint}"/>
    <circle cx="72" cy="26" r="1.5"/>
    <circle cx="94" cy="17" r="1.28"/>
    <path transform="translate(126 10) scale(3.5)" d="${glint}"/>
    <circle cx="158" cy="15" r="1.8"/>
    <circle cx="183" cy="10" r="1.25"/>
    <path transform="translate(207 6) scale(3.6)" d="${glint}"/>
    <path transform="translate(7 56) scale(3.2)" d="${glint}"/>
    <circle cx="34" cy="62" r="1.25"/>
    <circle cx="58" cy="59" r="1.75"/>
    <circle cx="89" cy="64" r="1.15"/>
    <path transform="translate(116 59) scale(4.1)" d="${glint}"/>
    <circle cx="148" cy="56" r="1.5"/>
    <circle cx="176" cy="44" r="1.15"/>
    <path transform="translate(203 46) scale(5)" d="${glint}"/>
    <circle cx="240" cy="25" r="1.45"/>
  </g>
  <circle cx="125" cy="36" r="18" fill="url(#lounge-glow)"/>
  <g fill="currentColor" color="var(--lounge-gold)">
    <path transform="translate(125 36) scale(4.9)" d="${glint}"/>
    <circle cx="125" cy="36" r="1.62"/>
  </g>
</svg>`;

// Native fragment navigation and scratch fields also work without scripting.
export function lounge(env:Environment, projects:Awaited<ReturnType<typeof readDirectory>>['projects'],talk=false) {
  return `<section id="lounge" tabindex="-1" aria-labelledby="lounge-title">
    <h2 id="lounge-title">Try the Lounge</h2>
    ${loungeSky}
    <p>Pick one short activity. No sign-in or model needed.</p>
    <div class="lounge-cards">${loungeActivities.map(({ id, title, project, format }) => `
      <article>
        <div class="fold-plate fold-activity">${activityDrawing(id)}</div>
        <div class="lounge-kind">
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="${icons[id]}"/></svg>${project} · ${format}
        </div>
        <h3>${title}</h3>
        <p>${prompts[id]}</p>
        <div class="public-actions">
          <a class="action-link" href="#lounge-${id}">Try here<span class="sr-only"> · <span>${title}</span></span></a>
          <a href="/connect#tools/choose/${id}">Use my AI<span class="sr-only"> · <span>${title}</span></span></a>
        </div>
      </article>`).join('')}
    </div>
    ${talk?'<p><a class="action-link" href="/lounge/talk">Join a conversation</a> · <span>Talk about anything. Anyone can read. Posting requires an invitation.</span></p>':''}
    ${loungeActivities.map(activity => {
      const {id, title, next} = activity;
      const listing = 'listing' in activity && activity.listing;
      const project = listing && projects.find(p => p.id === listing.id && p.result_url === listing.result_url);
      return `
      <section class="lounge-task" id="lounge-${id}" tabindex="-1" aria-labelledby="${id}-title">
        <div>
          <h3 id="${id}-title">${title}</h3>${exercise(activity)}
          ${resultCopy(env,activity,hints[id],id === 'watch' ? {id:'include-cue',label:'Include my timing cue'} : undefined)}
          ${talk?`<p><a href="/lounge/talk?activity=${id}">Discuss in the Lounge</a> · <span>Only the public activity link goes with you.</span></p>`:''}
          <noscript>Copy your answers manually before leaving. Augnes does not save them.</noscript>
        </div>
        <div>
          <h3>${foldMark('question')}Next check</h3><p>${next}</p>
          ${project ? `<a class="action-link" href="${escape(project.project_url)}">Open ${escape(activity.project)} project</a>` : ''}
          <p class="hint">Copy your result before leaving. The AI brief includes only the public prompt.</p>
          <div class="public-actions">
            <a href="/connect#tools/choose/${id}">Use my AI</a><a href="#lounge">Back to activities</a>
          </div>
        </div>
      </section>`;
    }).join('')}
  </section><script>${client}</script>`;
}
