import { locales } from '../../../design/i18n/catalogue.mjs';
import { workflowCopy } from './web-workflow-copy';

export const language = String.raw`// Only the UI preference lives in storage. Each non-English choice loads one integrity-checked local dictionary.
// Run in the head, before the first body text can paint. A slow dictionary
// must not leave useful links or forms inaccessible. A late load may still
// finish normally, subject to the same selection generation as a click.
(() => {
  const storage = 'augnes.web.language.v1';
  const root = document.documentElement;
  let timer;
  function reveal() {
    clearTimeout(timer);
    root.removeAttribute('data-language-pending');
  }
  try {
    const supported = ${JSON.stringify(locales.slice(1).map(({tag}) => tag))};
    if (root.showPopover && supported.includes(localStorage.getItem(storage))) {
      timer = setTimeout(reveal, 600);
      root.setAttribute('data-language-pending', '');
    }
  } catch { /* English HTML remains readable when storage is blocked. */ }

  document.addEventListener('DOMContentLoaded', setup);

  function setup() {
    const picker = document.getElementById('intro-language');
    const trigger = document.querySelector('.language-trigger');
    if (!picker || !trigger) return reveal();
    const template = document.getElementById('site-copy');
    const surface = template.dataset.surface;
    const {keys, values} = JSON.parse(template.content.textContent);
    const options = [...picker.querySelectorAll('[data-locale]')];
    const home = document.querySelector('.entry-intro');
    const hero = home?.querySelector('h1');
    const original = hero && Array.from(hero.childNodes, node => node.cloneNode(true));
    let temporary = false;
    let current = 'en';
    let text;
  ${workflowCopy}

    function set(element, key) {
      if (element && text[key]) element.textContent = text[key];
    }

    function appearance() {
      const dialog = document.querySelector('dialog.appearance-dialog');
      if (!dialog) return;
      dialog.lang = current;
      dialog.dir = picker.dir;
      set(dialog.querySelector('h2'), 'nav.appearance');
      set(dialog.querySelector('button'), 'nav.done');
      for (const [i, sample] of dialog.querySelectorAll('[data-sample]').entries()) {
        const key = 'nav.' + sample.dataset.sample;
        set(sample.querySelector('strong'), key);
        set(sample.querySelector('small'), ['nav.silver','nav.deep','nav.sky'][i]);
        sample.querySelector('input').setAttribute('aria-label', text[key]);
      }
      const status = dialog.querySelector('[role=status]');
      set(status, status.hasAttribute('data-temporary') ? 'nav.temporary' : 'nav.saved');
    }

    function apply(selected, data) {
      current = selected.dataset.locale;
      text = Object.fromEntries(keys.map((key, i) => [key, data.common[i]]));
      for (const item of options) item.setAttribute('aria-pressed', String(item === selected));
      for (const root of document.querySelectorAll('.site-header,.public-footer,.skip[data-copy],#intro-language')) {
        root.lang = current;
        root.dir = selected.dir;
      }
      if (home || workflow) {
        document.documentElement.lang = current;
        document.documentElement.dir = selected.dir;
        if (home) document.title = text['home.title'];
        translateWorkflow(data.body);
      }
      for (const node of document.querySelectorAll('[data-copy]')) {
        // Retain the deliberate line break in the original English heading.
        if (node === hero && current === 'en') node.replaceChildren(...original);
        else set(node, node.dataset.copy);
      }
      for (const node of document.querySelectorAll('[data-label]')) {
        if (text[node.dataset.label]) node.setAttribute('aria-label', text[node.dataset.label]);
      }
      for (const node of document.querySelectorAll('.site-header [data-current]')) {
        set(node, 'nav.' + node.dataset.current);
      }
      set(document.querySelector('.site-header .header-main a[href="/explore"]'), 'home.explore');
      set(document.querySelector('.site-header .header-tools > a'), 'nav.workspace');
      const toggle = document.querySelector('.header-toggle');
      if (toggle) toggle.title = toggle.getAttribute('aria-label');
      trigger.title = text['nav.language'] + ' · ' + selected.textContent;
      picker.querySelector('[role=status]').textContent = temporary ? text['nav.temporary'] : '';
      appearance();
      if (home) document.dispatchEvent(new CustomEvent('augnes-language', {detail:text}));
    }
    const english = { common:values, body:[] };
    const cache = new Map([['en', english]]);
    const status = picker.querySelector('[role=status]');
    let generation = 0;
    function load(selected) {
      const {locale, source, integrity} = selected.dataset;
      if (cache.has(locale)) return cache.get(locale);
      const result = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        const finish = () => {
          clearTimeout(timer);
          script.remove();
          const data = script.augnesCopy;
          if (data?.tag === locale && data.common.length === keys.length) resolve(data);
          else reject(new Error('language_unavailable'));
        };
        const timer = setTimeout(finish, 10000);
        script.integrity = integrity;
        script.referrerPolicy = 'no-referrer';
        script.src = source;
        script.onload = script.onerror = finish;
        document.head.append(script);
      }).catch(error => { cache.delete(locale); throw error; });
      cache.set(locale, result);
      return result;
    }
    async function choose(selected, persist) {
      const id = ++generation;
      picker.setAttribute('aria-busy','true');
      let data;
      try { data = await load(selected); }
      catch {
        if (id === generation) {
          reveal();
          status.textContent = text['nav.unavailable'];
          picker.removeAttribute('aria-busy');
        }
        return;
      }
      if (id !== generation) return;
      if (persist) {
        try { localStorage.setItem(storage, selected.dataset.locale); temporary = false; }
        catch { temporary = true; }
      }
      apply(selected, data);
      reveal();
      picker.removeAttribute('aria-busy');
      if (persist && !temporary && picker.matches(':popover-open')) {
        picker.hidePopover();
        trigger.focus({preventScroll:true});
      }
    }
    function restore() {
      if (temporary) return;
      let saved;
      try { saved = localStorage.getItem(storage); }
      catch { temporary = true; }
      choose(options.find(item => item.dataset.locale === saved) || options[0], false);
    }
    apply(options[0], english);
    picker.hidden = trigger.hidden = !picker.showPopover;
    if (picker.showPopover) restore();
    else reveal();
    picker.addEventListener('click', event => {
      const button = event.target.closest('[data-locale]');
      if (button) choose(button, true);
    });
    document.addEventListener('augnes-appearance', appearance);
    window.addEventListener('pageshow', event => { if (event.persisted) restore(); });
    window.addEventListener('storage', event => { if (event.key === storage || event.key === null) restore(); });
  }
})();
`;
