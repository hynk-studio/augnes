import { activities, seed } from './public-activities';
import { escape } from './page';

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

function exercise(id: keyof typeof prompts, source: string, project?: string) {
  switch (id) {
    case 'watch':
      return `<a class="action-link" href="${escape(source)}" target="_blank" rel="noopener noreferrer">Open both clips ↗</a>
        <p>Watch before reading the interpretations. If you can’t see or hear a clip, leave it open.</p>
        ${[1, 2].map(n => `<fieldset class="clip-pick"><legend>Clip ${n}</legend>
          ${['A', 'B', 'Unsure'].map(pick => `<label><input type="radio" name="clip-${n}" value="${pick}">${pick}</label>`).join('')}
        </fieldset>`).join('')}
        <label for="clip-note">What timing cue did you use?</label><textarea autocomplete="off" id="clip-note" rows="2"></textarea>`;
    case 'play':
      return `<p>Skipping Stones · <code>${seed}</code> · 1 is a tap, 0 is a rest.</p>
        <fieldset><legend>Choose one position to flip</legend>
          <div class="beat-pick">${[...seed].map((digit, index) => {
            const changed = digit === '1' ? '0' : '1';
            return `<label>
              <input type="radio" name="beat" value="${index + 1}" aria-label="Position ${index + 1}, change ${digit} to ${changed}">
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
        <p class="hint">This is a prediction. No data download or calculation is needed.</p>
        ${project ? `<a href="${escape(project)}">Read the listed project</a>` : ''}`;
  }
}

// Native fragment navigation keeps each exercise addressable without a new
// script. Scratch answers have no submit action or path into the fixed brief.
export function lounge(codaProject?: string) {
  const cards = activities.filter(activity => activity.id !== 'palmer');
  return `<section id="lounge" tabindex="-1" aria-labelledby="lounge-title">
    <h2 id="lounge-title">Try the Lounge</h2>
    <p>Pick one short activity. No sign-in or model needed.</p>
    <div class="lounge-cards">${cards.map(({ id, title, project, format }) => `
      <article>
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
    ${cards.map(({ id, title, next, source }) => `
      <section class="lounge-task" id="lounge-${id}" tabindex="-1" aria-labelledby="${id}-title">
        <div><h3 id="${id}-title">${title}</h3>${exercise(id, source, codaProject)}</div>
        <div>
          <h3>Next check</h3><p>${next}</p>
          <p class="hint">Copy any notes you want to keep before leaving. Augnes does not save them. Only the original prompt goes into the AI brief.</p>
          <div class="public-actions">
            <a href="/connect#tools/choose/${id}">Use my AI</a><a href="#lounge">Back to activities</a>
          </div>
        </div>
      </section>`).join('')}
  </section>`;
}
