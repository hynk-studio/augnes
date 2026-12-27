import { locales, messages, translate } from '../../../design/i18n/catalogue.mjs';

export type CopyKey = keyof typeof messages;
const escape = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

// Always render useful English HTML for script-free readers. A message can
// replace a marked leaf, never an entire link group or user-supplied record.
export function copy(key: CopyKey) {
  return `<span data-copy="${key}">${escape(messages[key])}</span>`;
}

export function aria(key: CopyKey) {
  return `data-label="${key}" aria-label="${escape(messages[key])}"`;
}

// Ship only navigation on other pages. These inert templates have no user data.
function dictionary(home: boolean) {
  const keys = (Object.keys(messages) as CopyKey[]).filter(key =>
    home || key.startsWith('nav.') || key === 'home.explore' || key === 'ways.setup');
  const rows = Object.fromEntries(locales.map(({tag}) => [tag, keys.map(key => translate(tag, key))]));
  // Text content in a template needs no attribute quoting.
  return JSON.stringify({ keys, rows }).replaceAll('&', '&amp;').replaceAll('<', '&lt;');
}

const navigation = dictionary(false);
const introduction = dictionary(true);

export function languagePicker(home = false) {
  return `<button type="button" class="language-trigger" lang="en" popovertarget="intro-language" hidden>Language</button>
    <div id="intro-language" popover hidden role="group" ${aria('nav.language')}>
      <strong>${copy('nav.language')}</strong>
      <div class="language-list">${locales.map(({tag, name, dir}) =>
        `<button type="button" lang="${tag}" dir="${dir}" data-locale="${tag}" aria-pressed="${tag === 'en'}">${name}</button>`
      ).join('')}</div>
      <p>${copy('nav.scope')}</p><p role="status"></p>
    </div>
    <template id="site-copy">${home ? introduction : navigation}</template>`;
}
