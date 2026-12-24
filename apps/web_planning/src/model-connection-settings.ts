import {escape} from './page';

export function modelConnectionSettings(siteModel: string | null, mode: 'review' | 'preferences' = 'review'): string {
  const preferences = mode === 'preferences';
  return `<details id="model-connections" data-model-connections="${mode}"
    data-site-model="${escape(siteModel)}"${preferences ? ' open' : ''}>
    <summary>${preferences ? 'Preference for this tab' : 'Model connection'}</summary>
    <fieldset id="model-connection-fields" hidden disabled>
      <legend class="sr-only">Model for this tab</legend>
      <label for="model-connection-kind">${preferences ? 'Connection' : 'Connection for this page'}</label>
      <select id="model-connection-kind">
        <option value="site">${siteModel ? 'Site default' : 'No model · browser only'}</option>
        <option value="direct">My model API</option>
        <option value="otari">Otari</option>
      </select>
      <div id="model-connection-personal" hidden>
        <div id="model-connection-otari-fields" hidden>
          <label for="model-connection-region">Otari service</label>
          <select id="model-connection-region">
            <option value="us">Hosted · US</option><option value="eu">Hosted · EU</option>
            <option value="custom">Self-hosted Otari</option>
          </select>
        </div>
        <div id="model-connection-base-fields">
          <label for="model-connection-url">API base URL</label>
          <input id="model-connection-url" type="url" placeholder="https://your-gateway.example/v1"
            autocomplete="off" autocapitalize="none" spellcheck="false" aria-describedby="model-connection-url-help">
          <p id="model-connection-url-help" class="hint">Your public HTTPS endpoint must allow browser requests from this site.</p>
          <details><summary>Configured API origins</summary><ul id="model-connection-origins"></ul></details>
        </div>
        <label for="model-connection-model">Model ID</label>
        <input id="model-connection-model" type="text" autocomplete="off" autocapitalize="none"
          spellcheck="false" maxlength="128" aria-describedby="model-connection-model-help">
        <p id="model-connection-model-help" class="hint">Choose a model that supports streaming tool calls.</p>
        ${preferences ? '' : `
          <div id="model-connection-oauth" hidden>
            <button type="button" id="model-connection-connect-otari">Connect with Otari</button>
            <button type="button" id="model-connection-cancel" hidden>Cancel authorization</button>
            <p class="hint">Disconnecting clears this page’s access. You can
              <a href="https://otari.ai/dashboard#/keys" target="_blank" rel="noopener noreferrer">manage or revoke the key in Otari</a>.</p>
          </div>
          <label id="model-connection-key-label" for="model-connection-key">Connection key</label>
          <input id="model-connection-key" data-agent-check="key" type="password" autocomplete="off" autocapitalize="none"
            spellcheck="false" disabled aria-describedby="model-connection-key-help">
          <p id="model-connection-key-help" class="hint">Use a key with a spending limit. It stays in memory for this page. This tab can remember the model and gateway.</p>`}
      </div>
      <p id="model-connection-destination" class="hint"></p>
      <div class="actions" hidden>
        <button type="button" id="model-connection-apply"${preferences ? '' : ' data-agent-check="key-save"'} aria-describedby="model-connection-destination">${preferences ? 'Save preference' : 'Use this connection'}</button>
        <button type="button" id="model-connection-revert" hidden>Cancel changes</button>
        <button type="button" id="model-connection-disconnect" hidden>Disconnect</button>
      </div>
    </fieldset>
    <p id="model-connection-status" role="status">Enable JavaScript or reload for model settings and browser checks.</p>
  </details>`;
}
