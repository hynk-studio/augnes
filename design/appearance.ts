// Shared by the server-rendered local shell and the two web bundles.
// Everything interpolated here is a build-time constant, never a URL or project value.
export const skins = [
  ['light', 'Light', 'Silver paper and indigo'],
  ['ink', 'Ink', 'Deep indigo for reading'],
  ['blue', 'Blue', 'Layered slate and sky blue'],
] as const;

export const appearanceButton = `<button class="appearance-button" type="button" aria-haspopup="dialog">
  <span aria-hidden="true" class="appearance-swatch"></span><span data-copy="nav.appearance">Appearance</span>${skins.map(([value, name]) =>
    `<span class="appearance-current" data-current="${value}"> ${name}</span>`).join('')}
</button>`;

const options = skins.map(([value, name, detail]) => `
  <label data-sample="${value}">
    <span aria-hidden="true" class="appearance-swatch"></span>
    <span><strong>${name}</strong><small>${detail}</small></span>
    <input type="radio" name="augnes-skin" value="${value}" aria-label="${name}">
  </label>`).join('');

// The web header has one set of options, inline or in a native popover.
const webOptions = `
    document.addEventListener('DOMContentLoaded', () => {
      const options = document.getElementById('header-options');
      const toggle = document.querySelector('.header-toggle');
      if (!options?.hidePopover || !toggle) return;
      const close = () => {
        if (options.matches(':popover-open')) options.hidePopover();
      };
      new ResizeObserver(() => {
        if (!toggle.getClientRects().length) close();
      }).observe(toggle);
      options.addEventListener('click', event => {
        if (event.target.closest('a')) close();
      });
      document.addEventListener('focusin', event => {
        if (event.target !== toggle && !options.contains(event.target)) close();
      });
    });`;

// Run before paint. Event delegation survives local route transitions without
// re-rendering an editor. The dialog belongs to the browser, outside work forms.
export function appearanceScript(surface: 'web' | 'local') {
  const markup = `<h2 id="appearance-title">Appearance</h2>
    <fieldset aria-labelledby="appearance-title">${options}</fieldset>
    <p role="status"></p>
    <button type="button">Done</button>`;
  return `(() => {
    const key = "augnes.${surface}.appearance.v1";
    const choices = ${JSON.stringify(skins.map(([value]) => value))};
    const root = document.documentElement;
    const help = "Applies only in this browser at this ${surface === 'web' ? 'site' : 'local address'}.";
    let panel, temporary = false;

    function apply(value) {
      const skin = choices.includes(value) ? value : 'light';
      root.dataset.skin = skin;
      if (!panel) return;
      for (const input of panel.querySelectorAll('input')) input.checked = input.value === skin;
      panel.querySelector('[role=status]').textContent = temporary
        ? 'This page only. Your browser could not save this setting.' : help;
      ${surface === 'web' ? `panel.querySelector('[role=status]').toggleAttribute('data-temporary', temporary);
      document.dispatchEvent(new Event('augnes-appearance'));` : ''}
    }
    function read() {
      try { apply(localStorage.getItem(key)); }
      catch { temporary = true; apply('light'); }
    }
    read();${surface === 'web' ? webOptions : ''}
    window.addEventListener('pageshow', event => {
      if (event.persisted && !temporary) read();
    });
    window.addEventListener('storage', event => {
      if (!temporary && (event.key === key || event.key === null)) read();
    });
    document.addEventListener('click', event => {
      const button = event.target.closest?.('button.appearance-button');
      if (!button || panel) return;
      panel = document.createElement('dialog');
      panel.className = 'appearance-dialog';
      panel.setAttribute('aria-labelledby','appearance-title');
      panel.innerHTML = ${JSON.stringify(markup)};
      panel.addEventListener('change', event => {
        const value = event.target.value;
        try { localStorage.setItem(key, value); temporary = false; }
        catch { temporary = true; }
        apply(value);
      });
      panel.querySelector('button').addEventListener('click', () => panel.close());
      panel.addEventListener('close', () => {
        panel.remove();
        panel = null;
        // A pending read can replace the local shell while this dialog is open.
        const target = button.isConnected && button.getClientRects().length ? button
          : Array.from(document.querySelectorAll('button.appearance-button${surface === 'web' ? ', .header-toggle' : ''}')).find(el => el.getClientRects().length);
        target?.focus({preventScroll:true});
      });
      document.body.append(panel);
      apply(root.dataset.skin);
      panel.querySelector('input:checked').autofocus = true;
      panel.showModal();
    });
  })();`;
}
