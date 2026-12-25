import { activityDrawing } from './fold-activities';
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

function exercise(activity: typeof loungeActivities[number]) {
  switch (activity.id) {
    case 'watch':
      return `<a class="action-link" data-clips="${escape(activity.material)}" href="${escape(activity.material)}" target="_blank" rel="noopener noreferrer">Open both clips ↗</a>
        <p>Watch before reading the interpretations. If you can’t see or hear a clip, leave it open.</p>
        ${[1, 2].map(n => `<fieldset class="clip-pick"><legend>Clip ${n}</legend>
          ${['A', 'B', 'Unsure'].map(pick => `<label><input type="radio" autocomplete="off" name="clip-${n}" value="${pick}">${pick}</label>`).join('')}
        </fieldset>`).join('')}
        <label for="clip-note">What timing cue did you use?</label><textarea autocomplete="off" id="clip-note" rows="2"></textarea>`;
    case 'play':
      return `<p>Skipping Stones · <code>${seed}</code> · 1 is a tap, 0 is a rest.</p>
        <fieldset><legend>Choose one position to flip</legend>
          <div class="beat-pick">${[...seed].map((digit, index) => {
            const changed = digit === '1' ? '0' : '1';
            return `<label>
              <input type="radio" autocomplete="off" name="beat" value="${index + 1}" aria-label="Position ${index + 1}, change ${digit} to ${changed}">
              <span aria-hidden="true">${digit}</span><strong aria-hidden="true">${changed}</strong>
            </label>`;
          }).join('')}</div>
        </fieldset>
        <label for="beat-title">New title</label><input id="beat-title" autocomplete="off" type="text" maxlength="100">`;
    case 'check':
      return `<p>Dialogue Transfer v0.2 · 168 of 723 codas came from one recording group.
          What would make you narrow a claim about timing if that group were left out?</p>
        <label for="claim-note">My prediction</label>
        <textarea autocomplete="off" id="claim-note" rows="3" placeholder="If … then I would limit the claim to …"></textarea>
        <p class="hint">This is a prediction. No data download or calculation is needed.</p>`;
  }
}

// Native fragment navigation and scratch fields also work without scripting.
export function lounge(env:Environment, projects:Awaited<ReturnType<typeof readDirectory>>['projects'],talk=false) {
  return `<section id="lounge" tabindex="-1" aria-labelledby="lounge-title">
    <h2 id="lounge-title">Try the Lounge</h2>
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
          <a class="action-link" href="#lounge-${id}">Try here<span class="sr-only"> · ${title}</span></a>
          <a href="/connect#tools/choose/${id}">Use my AI<span class="sr-only"> · ${title}</span></a>
        </div>
      </article>`).join('')}
    </div>
    ${talk?'<p><a class="action-link" href="/lounge/talk">Join a conversation</a> · Talk about anything. Anyone can read. Posting requires an invitation.</p>':''}
    ${loungeActivities.map(activity => {
      const {id, title, next} = activity;
      const listing = 'listing' in activity && activity.listing;
      const project = listing && projects.find(p => p.id === listing.id && p.result_url === listing.result_url);
      return `
      <section class="lounge-task" id="lounge-${id}" tabindex="-1" aria-labelledby="${id}-title">
        <div>
          <h3 id="${id}-title">${title}</h3>${exercise(activity)}
          ${resultCopy(env,activity,hints[id],id === 'watch' ? {id:'include-cue',label:'Include my timing cue'} : undefined)}
          ${talk?`<p><a href="/lounge/talk?activity=${id}">Discuss in the Lounge</a> · Only the public activity link goes with you.</p>`:''}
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
