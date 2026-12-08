export function modelConnectionSettings(mode: 'review' | 'preferences' = 'review'): string {
  const preferences = mode === 'preferences';
  return `<details id="model-connections" data-model-connections="${mode}"${preferences ? ' open' : ''}>
    <summary>Model connection</summary>
    <fieldset id="model-connection-fields" hidden disabled>
      <legend>Model for this tab</legend>
      <label for="model-connection-kind">Connection</label>
      <select id="model-connection-kind">
        <option value="site">Augnes default</option>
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
        ${preferences ? '<p>Your model preference follows this tab. Authorize the connection on the page where you use it.</p>' : `
          <div id="model-connection-oauth" hidden>
            <button type="button" id="model-connection-connect-otari">Connect with Otari</button>
            <button type="button" id="model-connection-cancel" hidden>Cancel authorization</button>
            <p class="hint">Disconnecting clears this page’s access. You can
              <a href="https://otari.ai/dashboard#/keys" target="_blank" rel="noopener noreferrer">manage or revoke the key in Otari</a>.</p>
          </div>
          <label id="model-connection-key-label" for="model-connection-key">Connection key</label>
          <input id="model-connection-key" type="password" autocomplete="off" autocapitalize="none"
            spellcheck="false" disabled aria-describedby="model-connection-key-help">
          <p id="model-connection-key-help" class="hint">Use a key with a spending limit. It is held in memory for this page.</p>`}
      </div>
      <p id="model-connection-destination"></p>
      <div class="actions">
        <button type="button" id="model-connection-apply">${preferences ? 'Save preference' : 'Use this connection'}</button>
        <button type="button" id="model-connection-disconnect" hidden>${preferences ? 'Clear preference' : 'Disconnect and use Augnes default'}</button>
      </div>
    </fieldset>
    <p id="model-connection-status" role="status" aria-live="polite"></p>
    <noscript>Enable JavaScript to choose a model connection.</noscript>
  </details>`;
}
