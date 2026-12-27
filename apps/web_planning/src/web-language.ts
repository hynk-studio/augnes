import { dictionaries, type Surface } from './web-language-packs';
import { workspaceAssetRoot } from './workspace-brand';
import { locales, messages } from '../../../design/i18n/catalogue.mjs';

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

export function languagePicker(surface: Surface = 'nav') {
  const { packs, english } = dictionaries[surface];
  const asset = (tag: string) => {
    const pack = packs.get(tag);
    return pack ? ` data-source="${workspaceAssetRoot}${pack.source}" data-integrity="${pack.integrity}"` : '';
  };
  return `<button type="button" class="language-trigger" lang="en" popovertarget="intro-language" hidden>Language</button>
    <div id="intro-language" popover hidden role="group" ${aria('nav.language')}>
      <strong>${copy('nav.language')}</strong>
      <div class="language-list">${locales.map(({tag, name, dir}) =>
        `<button type="button" lang="${tag}" dir="${dir}" data-locale="${tag}"${asset(tag)} aria-pressed="${tag === 'en'}">${name}</button>`
      ).join('')}</div>
      <p>${copy('nav.scope')}</p><p role="status"></p>
    </div>
    <template id="site-copy" data-surface="${surface}">${english}</template>`;
}
