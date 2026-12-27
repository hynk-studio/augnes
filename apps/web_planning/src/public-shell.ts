import { readerHead } from './web-appearance';
import { projectEntryEnabled, type Environment } from './access';
import { headerTools } from './web-header';
import { brandLogo } from './workspace-brand';

const repository = 'https://github.com/hynk-studio/augnes';
export const setupLink = (localized = false) => `<a href="${repository}#local-source-setup" rel="noreferrer"${localized?' data-copy="ways.setup"':''}>Set up Augnes locally</a>`;
export const localSetup = setupLink();
export const transferLink = (localized = false) => `<a href="${repository}/blob/main/docs/WEB_EXPORT_NATIVE_HANDOFF.md" rel="noreferrer"${localized?' data-copy="ways.transfer"':''}>How to bring selected files into a local project</a>`;
export const localTransfer = transferLink();

export const publicEntryPath = '/public-entry.json';
export const newsWatchStartPath = '/news-watch/ai-history';
// Direct drafting and transfers (including Palmer) continue to open the editor.
export const newsWatchPath = '/news-watch/first-edition';
export const publicMeta = readerHead;

type Page = 'home' | 'explore' | 'explore-section' | 'connect' | 'news' | 'news-draft' | 'settings' | 'workspace';
type PublicSurface = Exclude<import('./web-language-packs').Surface, 'home'>;
interface Navigation {
  env?: Environment;
  active?: Page;
  recipient?: boolean;
  canExplore?: boolean;
  // Highlighting a menu item never opts records or review notes into translation.
  surface?: PublicSurface;
}

// The recipient Worker alone serves News Watch and the public discovery index.
export function publicHeader({env, active, recipient, surface = 'nav', canExplore = true}: Navigation) {
  const workspace = env && !projectEntryEnabled(env) ? '/' : '/projects';
  const current = (page: Page) => {
    if (page === 'explore' && active === 'explore-section') return ' aria-current="true"';
    if (page === 'news' && active === 'news-draft') return ' aria-current="true"';
    return active === page ? ' aria-current="page"' : '';
  };
  return `<a class="skip" href="#main" data-copy="nav.skip">Skip to content</a>
    <header class="public-header site-header" id="top">
      <a class="wordmark" href="/"${current('home')}>${brandLogo}</a>
      ${canExplore || recipient ? `<nav class="header-main" data-label="nav.public" aria-label="Public work">
        ${canExplore ? `<a href="/explore"${current('explore')}>Explore</a>` : ''}
        ${recipient ? `<a href="${newsWatchStartPath}"${current('news')}>News Watch</a>
          <a href="/connect"${current('connect')} data-copy="nav.connect">Connect</a>` : ''}
      </nav>` : ''}
      ${headerTools(`<a href="${workspace}"${current('workspace')}>Workspace</a>`, active === 'settings' ? 'current' : 'link', '', surface)}
    </header>`;
}

export function publicFooter() {
  return `<footer class="public-footer">
    <nav data-label="nav.resources" aria-label="Resources">
      <a href="https://github.com/hynk-studio/augnes#readme" rel="noreferrer" data-copy="nav.about">About Augnes</a>
      <a href="https://github.com/hynk-studio/augnes/blob/main/apps/web_planning/README.md" rel="noreferrer" data-copy="nav.docs">Documentation</a>
      <a href="https://github.com/hynk-studio/augnes/blob/main/docs/PUBLIC_PARTICIPATION_DESIGN.md#beta-sign-in-help-and-feedback" rel="noreferrer" data-copy="nav.help">Sign-in help</a>
      ${setupLink(true)}
      <a href="#top" data-copy="nav.top">Back to top ↑</a>
    </nav>
  </footer>`;
}

// Preserve JSON for API clients and ordinary fetches, even when reading a page URL.
export function isDocumentRequest(request: Request) {
  return request.method === 'GET' && request.headers.get('Sec-Fetch-Mode') === 'navigate' &&
    request.headers.get('Accept')?.includes('text/html');
}

export function publicErrorPage(status: number, recipient: boolean, surface: 'explore' | 'account' | 'nav' = 'nav') {
  const [title, help] = status === 400
    ? ['This search link is invalid', 'Start a new search or remove the filters. A saved page of results may no longer match your search.']
    : status === 409
    ? ['The request changed during this visit', 'Reload to check the latest public revision before acting.']
    : status === 503
    ? ['This page could not be loaded', 'Try reloading the page. A failed check leaves the result unknown.']
    : status === 404
    ? ['This public link is unavailable', 'Check the address or look for a current listing in Explore.']
    : ['We can’t open this address', 'Check the link. For private work, sign in with the email on your invitation and reopen the original link.'];
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">${publicMeta}
    <title>${title} · Augnes</title><link rel="stylesheet" href="/auth/style.css"></head>
    <body class="public-page">${publicHeader({recipient, surface})}
    <main class="public-message" id="main" tabindex="-1">
      <p class="record-context">HTTP ${status}</p><h1>${title}</h1><p>${help}</p>
      <div class="public-actions"><a class="action-link" href="/explore">Explore public work</a>
      ${status === 401 && recipient ? '<a href="/#private-work">Sign in to your workspace</a>' : ''}
      ${status === 503 || status === 409 ? '<a href="">Try again</a>' : ''}
      <a href="/">Return home</a></div>
    </main>${publicFooter()}</body></html>`;
}
