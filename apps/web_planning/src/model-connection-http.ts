import { foldMark } from './fold-graphics';
import { appearanceHead } from './web-appearance';
import type {Environment} from './access';
import {reviewConfiguration, studyPath} from './agentic-review-site';
import {modelOriginsMeta, modelSettingsPath} from './model-connection-policy';
import {modelConnectionSettings} from './model-connection-settings';
import {escape} from './page';
import {publicFooter, publicHeader} from './public-shell';
import {publicStyle} from './public-style';
import session from './model-connection-session.js.txt?raw';
import otari from './model-connection-otari.js.txt?raw';
import settings from './model-connection-settings.js.txt?raw';
import custom from './model-connection-custom.js.txt?raw';
import worker from './model-connection-worker.js.txt?raw';
import panelStyle from './model-connection-style.css.txt?raw';

const base = '/model-connections/';
const scripts = new Map([
  ['session.js', session], ['otari.js', otari], ['settings.js', settings],
  ['custom.js', custom], ['provider-worker.js', worker],
]);
const callbackPath = base + 'otari/callback';
const documentPolicy = "default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; script-src 'self'";
const secureHeaders = {
  'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin',
  'X-Frame-Options': 'DENY', 'X-Web-Planning-Response': '1',
};

export function modelConnectionResponse(request: Request, url: URL, env: Environment, hasStudy: boolean, {recipient = false} = {}): Response | undefined {
  if (url.pathname !== modelSettingsPath && !url.pathname.startsWith(base)) return;
  if (url.origin !== env.APP_ORIGIN) return new Response(null, {status: 403, headers: secureHeaders});
  if (!['GET', 'HEAD'].includes(request.method))
    return new Response(null, {status: 405, headers: {...secureHeaders, Allow: 'GET, HEAD'}});
  const callback = url.pathname === callbackPath;
  if (url.search && !callback) return new Response(null, {status: 404, headers: secureHeaders});
  const headers = new Headers(secureHeaders);
  let body: string | undefined;
  if (callback || url.pathname === modelSettingsPath) {
    headers.set('Content-Type', 'text/html; charset=utf-8');
    headers.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    headers.set('Content-Security-Policy', documentPolicy + (callback ? "; connect-src 'none'" : "; style-src 'self'; img-src 'self'; font-src 'self'"));
    if (callback) {
      // Only the initiating tab can exchange the authorization code with its PKCE verifier.
      body = '<!doctype html><html lang="en"><meta charset="utf-8"><title>Connect Otari · Augnes</title><p>Returning to your model connection…</p><script type="module" src="/model-connections/otari.js"></script></html>';
    } else {
      const model = hasStudy ? reviewConfiguration(env).model : null;
      body = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
        + appearanceHead + modelOriginsMeta(env) + '<title>Model settings · Augnes</title><link rel="stylesheet" href="/model-connections/style.css"></head><body class="public-page">'
        + publicHeader({surface:'settings', env, canExplore:hasStudy, active:'settings', recipient}) + '<main id="main" tabindex="-1" class="public-record model-settings-page"><h1>Model settings</h1>'
        + (hasStudy
          ? '<p class="public-lead">You can <a href="' + studyPath + '#review-study">check the Palmer claims</a> and save a review in your browser without a model.</p>'
          : '<p class="public-lead">This site does not offer the Palmer review. You can still set a preference for this tab.</p>')
        + (hasStudy ? `<div class="fold-strip fold-model">
          <strong>${foldMark('source')}Browser check</strong><span>Included CSV · No model required</span>
          <strong>${foldMark('open')}Agent review</strong><span id="model-choice"></span></div>` : '')
        + '<div class="model-options"><section><h2>Agent review</h2>'
        + '<dl><dt>Site default</dt><dd id="model-connection-site">'
        + (model ? escape(model) + '. Augnes pays, subject to usage limits.' : 'Unavailable here.')
        + '</dd><dt>Personal model</dt><dd id="model-connection-current" aria-live="polite" aria-atomic="true">No key is held on this page.</dd></dl>'
        + (hasStudy ? '<a id="model-connection-study" hidden href="' + studyPath + '#model-connections">Set up agent review on the study page</a>' : '')
        + '</section>' + modelConnectionSettings(model, 'preferences') + '</div>'
        + '<script type="module" src="/model-connections/settings.js"></script></main>' + publicFooter() + '</body></html>';
    }
  } else {
    if (request.headers.get('Origin') && request.headers.get('Origin') !== url.origin)
      return new Response(null, {status: 403, headers});
    if (url.pathname === base + 'style.css') {
      body = publicStyle + panelStyle;
      headers.set('Content-Type', 'text/css; charset=utf-8');
    } else {
      body = scripts.get(url.pathname.slice(base.length));
      headers.set('Content-Type', 'text/javascript; charset=utf-8');
      // The isolated worker can contact one HTTPS API chosen by the user. Its
      // permissions do not extend to the study page or any private workspace.
      if (url.pathname === base + 'provider-worker.js')
        headers.set('Content-Security-Policy', "default-src 'none'; script-src 'self'; connect-src https:");
    }
  }
  if (body === undefined) return new Response(null, {status: 404, headers});
  return new Response(request.method === 'HEAD' ? null : body, {headers});
}
