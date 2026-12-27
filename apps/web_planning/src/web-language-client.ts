export const language = String.raw`// Only the UI preference lives in storage. No account, URL, cookie or request changes.
document.addEventListener('DOMContentLoaded', () => {
  const picker = document.getElementById('intro-language');
  const trigger = document.querySelector('.language-trigger');
  if (!picker || !trigger) return;
  const storage = 'augnes.web.language.v1';
  const {keys, rows} = JSON.parse(document.getElementById('site-copy').content.textContent);
  const options = [...picker.querySelectorAll('[data-locale]')];
  const home = document.querySelector('.entry-intro');
  const hero = home?.querySelector('h1');
  const original = hero && Array.from(hero.childNodes, node => node.cloneNode(true));
  let temporary = false;
  let current = 'en';
  let text;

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

  function apply(tag) {
    const selected = options.find(item => item.dataset.locale === tag) || options[0];
    current = selected.dataset.locale;
    text = Object.fromEntries(keys.map((key, i) => [key, rows[current][i]]));
    for (const item of options) item.setAttribute('aria-pressed', String(item === selected));
    for (const root of document.querySelectorAll('.site-header,.public-footer,.skip[data-copy],#intro-language')) {
      root.lang = current;
      root.dir = selected.dir;
    }
    if (home) {
      document.documentElement.lang = current;
      document.documentElement.dir = selected.dir;
      document.title = text['home.title'];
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
  function restore() {
    if (temporary) return;
    let saved;
    try { saved = localStorage.getItem(storage); }
    catch { temporary = true; }
    apply(saved);
  }
  restore();
  picker.hidden = trigger.hidden = !picker.showPopover;
  picker.addEventListener('click', event => {
    const button = event.target.closest('[data-locale]');
    if (!button) return;
    try { localStorage.setItem(storage, button.dataset.locale); temporary = false; }
    catch { temporary = true; }
    apply(button.dataset.locale);
    if (!temporary) {
      picker.hidePopover();
      trigger.focus({preventScroll:true});
    }
  });
  document.addEventListener('augnes-appearance', appearance);
  window.addEventListener('pageshow', event => { if (event.persisted) restore(); });
  window.addEventListener('storage', event => { if (event.key === storage || event.key === null) restore(); });
});
`;
