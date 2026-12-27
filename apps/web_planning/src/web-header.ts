import type { Surface } from './web-language-packs';
import { languagePicker } from './web-language';
import { modelSettingsPath } from './model-connection-policy';
import { appearanceButton } from './web-appearance';
import { brandLogo } from './workspace-brand';

// Keep a single copy of each permitted destination. The same options sit inline
// on wide screens and open from the gear on compact screens.
export function headerTools(workspace: string, model: 'link' | 'current' | 'hidden', more = '', surface: Surface = 'nav') {
  const label = more ? 'Settings and more' : 'Settings';
  // The compact trigger identifies the current section. Its description comes
  // from the page link even when the native popover is closed.
  const section = model === 'current' ? ' aria-current="true" aria-describedby="header-model-settings"' : '';
  return `<nav class="header-tools${more?' with-shortcuts':''}" data-label="nav.workspace" aria-label="Workspace">
    ${workspace}
    <button type="button" class="header-toggle" data-label="${more?"nav.more":"nav.settings"}" aria-label="${label}" title="${label}" popovertarget="header-options"${section}>
      <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round">
        <path d="M10 2h4l.6 2.5q1.1.4 2 1.1l2.4-.8 2 3.5-1.9 1.8q.3 1.9 0 3.8l1.9 1.8-2 3.5-2.4-.8q-.9.7-2 1.1L14 22h-4l-.6-2.5q-1.1-.4-2-1.1l-2.4.8-2-3.5 1.9-1.8q-.3-1.9 0-3.8L3 8.3l2-3.5 2.4.8q.9-.7 2-1.1Z"/>
        <circle cx="12" cy="12" r="3.4"/>
      </svg>
    </button>
    <div id="header-options" popover role="group" data-label="${more?"nav.more":"nav.settings"}" aria-label="${label}">
      ${more}${surface === 'home' ? '' : languagePicker(surface)}${appearanceButton}
      ${model === 'hidden' ? '' : `<a id="header-model-settings" href="${modelSettingsPath}"${model==='current'?' aria-current="page"':''} data-copy="nav.models">Model settings</a>`}
    </div>
  </nav>`;
}

export type WorkspaceLinks = {
  explore: boolean;
  accountOverview?: boolean;
  conversations?: boolean;
  operator?: boolean;
  modelSettings?: boolean;
};

export function workspaceMasthead(entry: WorkspaceLinks, signoutLink: string,
    current: boolean | 'account-overview', extra = '', surface: 'nav' | 'account' | 'workspace' | 'editor' | 'participate' | 'sharing' = 'nav') {
  const more = `${entry.conversations?'<a href="/conversations" data-copy="nav.chats">My conversations</a>':''}
    ${entry.operator?'<a href="/operator-inbox" data-copy="nav.inbox">Operator inbox</a>':''}${extra}`.trim();
  return `<header class="site-header">
    <a href="/" class="wordmark" data-label="nav.brand" aria-label="Augnes workspace">${brandLogo}</a>
    <nav class="header-main" data-label="nav.main" aria-label="Main navigation">
      ${entry.accountOverview?`<a href="/account/overview"${current==='account-overview'?' aria-current="page"':''} data-copy="nav.account">Account overview</a>`:''}
      ${entry.explore?'<a href="/explore">Explore</a>':''}
      ${signoutLink}
    </nav>
    ${headerTools(`<a href="/"${current===true?' aria-current="page"':''}>Workspace</a>`,
      entry.modelSettings === false ? 'hidden' : 'link', more, surface)}
  </header>`;
}
