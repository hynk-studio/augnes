import { appearanceButton, appearanceHead } from './web-appearance';
import type { Access, Environment } from './access';
import { escape } from './page';
import type { ownerListing, readDirectory } from './project-directory';
import { publicFooter, publicHeader, publicMeta } from './public-shell';
import { featuredEvidenceLink, morePublicResearch } from './public-research';

type Directory = Awaited<ReturnType<typeof readDirectory>>;
type OwnerListing = Awaited<ReturnType<typeof ownerListing>>;
export const intakeMessages = {
  open: 'At least one listed request is accepting contributions.',
  none_listed: 'No listed requests are accepting contributions.',
  unavailable: 'We could not check which listed requests are open.',
};
export interface ListingFeedback {
  kind: 'validation' | 'conflict';
  message: string;
  draft?: NonNullable<OwnerListing['listing']>;
}

function resultsUrl(path: string, params: URLSearchParams): string {
  const query = params.toString();
  return escape(query ? path + '?' + query : path);
}

export function hasDirectorySelection(params: URLSearchParams): boolean {
  return Boolean(params.get('q')?.trim() || params.has('open') || params.has('cursor'));
}

export function publicSearch(destination: '/explore' | '/public-projects', label: string, query: string, open: boolean, hasDirectory: boolean) {
  const explore = destination === '/explore';
  const id = explore ? 'explore-query' : 'directory-query';
  return `<form action="${destination}" method="get" role="search" aria-label="${explore ? 'Search public work' : 'Search public projects'}" class="explore-search">
    <label for="${id}">${label}</label>
    <div class="search-line">
      <input id="${id}" type="search" name="q" value="${escape(query)}" maxlength="120">
      <button class="primary" type="submit">Search</button>
    </div>
    ${explore && hasDirectory && open ? '<input type="hidden" name="open" value="1">' :
      hasDirectory ? `<label class="search-filter"><input type="checkbox" name="open" value="1"${open ? ' checked' : ''}>Only projects with an open contribution request</label>` : ''}
  </form>`;
}

export function directorySearch(query = '', open = false):string {
  return publicSearch('/public-projects', 'Project name, purpose or keywords', query, open, true);
}

export function directoryItems(projects: Directory['projects'], heading:'h2'|'h3'='h2'): string {
  return projects.map(project => `<article class="context-note">
    <${heading}>${escape(project.name)}</${heading}>
    ${project.open_question ? `<p class="note-text open-question"><strong>Open request</strong> · ${escape(project.open_question)}</p>` : ''}
    ${project.purpose===project.open_question?'':`<p class="note-text">${escape(project.purpose)}</p>`}
    ${project.keywords ? `<p>Keywords · ${escape(project.keywords)}</p>` : ''}
    <p><small>Listed <time datetime="${escape(project.listed_at)}">${escape(project.listed_at.slice(0, 10))}</time></small></p>
    <div class="public-actions">${project.request_url
      ? `<a class="action-link" href="${escape(project.request_url)}">Read request and terms<span class="sr-only"> for ${escape(project.name)}</span></a>`
      : '<span>No open request listed.</span>'}
      ${project.result_url ? `<a href="${escape(project.result_url)}" rel="noreferrer">Open public result<span class="sr-only"> for ${escape(project.name)}</span></a>` : ''}</div>
  </article>`).join('');
}

export function directoryPage(data: Directory|null, params: URLSearchParams, canStartProject: boolean, env: Environment, recipient = false): string {
  const query = params.get('q') ?? '';
  const open = params.get('open') === '1';
  const filtered = hasDirectorySelection(params);
  const openOnly = open && !query.trim() && !params.has('cursor');
  const title = open ? 'Contribution requests' : 'Public projects';
  const firstRequest = open ? data?.projects[0] : undefined;
  const showResearch = !data || (!data.projects.length && (!filtered || openOnly));
  let emptyMessage = 'No projects are listed yet. ' + intakeMessages.none_listed;
  if (filtered) emptyMessage = openOnly ? intakeMessages.none_listed : 'No projects match this selection.';
  if (!data) emptyMessage = open ? intakeMessages.unavailable : 'Public projects could not be loaded.';
  const jsonUrl = resultsUrl('/public-projects.json', params);
  const next = new URLSearchParams(params);
  if (data?.next) next.set('cursor', data.next);
  const entries = directoryItems(data?.projects ?? []);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  ${publicMeta}<title>${title} · Augnes</title><link rel="stylesheet" href="/public-projects/style.css">
  <link rel="alternate" type="application/json" href="${jsonUrl}"></head>
  <body class="public-page">${publicHeader({env, recipient})}
  <main id="main" tabindex="-1" class="public-directory">
  <p class="record-context"><a href="/explore">Explore</a> / Project directory</p>
  <div class="public-title"><h1>${title}</h1><a href="${jsonUrl}" type="application/json">Read these results as JSON</a></div>
  <p class="public-lead">Read each brief without signing in. Check who can take part and what the owner will receive.</p>
  ${firstRequest?.request_url ? `<p>${intakeMessages.open}</p>
    <p><a href="${escape(firstRequest.request_url)}">Read the open request for ${escape(firstRequest.name)}</a></p>` : ''}
  ${!entries ? `<div class="notice${data ? '' : ' warning'}"><strong>${emptyMessage}</strong>
    ${!data ? `<a href="${resultsUrl('/public-projects',params)}">Try loading the directory again</a>` : ''}</div>` : ''}
  ${showResearch ? `<p>${featuredEvidenceLink}</p>` : ''}
  <div class="search-tools">${directorySearch(query,open)}
  ${filtered ? '<p><a href="/public-projects">Show all projects</a></p>' : ''}
  </div>
  ${entries && data ? `<section aria-label="Listed projects">
    <p class="record-context">${data.next || params.has('cursor') ? 'Showing ' + data.projects.length + ' on this page. ' : ''}${query.trim() ? 'Name matches first, then matches in the purpose or keywords.' : 'Newest listings first.'}</p>${entries}
    ${data.next ? `<p><a rel="next" href="${resultsUrl('/public-projects', next)}">Next projects</a></p>` : ''}
  </section>` : ''}
  ${showResearch ? morePublicResearch : ''}
  ${canStartProject ? '<p><a href="/projects">Sign in with email to start your own private project</a></p>' : ''}
  </main>${publicFooter()}</body></html>`;
}

export function listingPage(access: Access, csrf: string, state: OwnerListing, feedback?: ListingFeedback, selectedRequest?:string, archived=false): string {
  const { listing, revision } = state;
  const fields = feedback?.kind === 'validation' && feedback.draft ? feedback.draft : listing;
  const unsaved = archived || feedback?.kind === 'conflict' ? feedback?.draft : null;
  const project = escape(access.project_id);
  const action = '/project-listing/' + project;
  const hidden = `<input type="hidden" name="csrf" value="${escape(csrf)}">
    <input type="hidden" name="revision" value="${escape(revision)}">`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Manage public listing · Augnes</title>${appearanceHead}<link rel="stylesheet" href="/style.css"></head>
  <body><header><a class="note-text" href="/?project=${project}">Back to ${escape(access.projectName || 'project')}</a>${appearanceButton}<a href="${escape(access.signout)}">Sign out</a></header>
  <main class="recipient-work"><h1>Manage public listing</h1>
  <p>${listing ? 'Your project is listed in' : 'Your project is not listed in'} <a href="/public-projects">Public projects</a>.</p>
  ${feedback ? `<p class="callout" role="alert">${escape(feedback.message)}</p>` : ''}
  ${unsaved ? `<details><summary>Compare your unsaved entry</summary>
    <dl><dt>Public name</dt><dd>${escape(unsaved.name)}</dd><dt>Purpose</dt><dd>${escape(unsaved.purpose)}</dd>
    <dt>Keywords</dt><dd>${escape(unsaved.keywords)}</dd><dt>Result link</dt><dd>${escape(unsaved.result_url)}</dd>
    <dt>Request link or ID</dt><dd>${escape(unsaved.publication_id)}</dd></dl></details>` : ''}
  ${archived ? '<p class="callout">Archived projects are read-only. Reactivate the project in <a href="/projects">Your projects</a> before publishing. Reactivation keeps the project private.</p>' : `
  <form method="post" action="${action}">
    ${hidden}<input type="hidden" name="action" value="save">
    <label for="listing-name">Public project name</label>
    <input id="listing-name" name="name" required maxlength="120" value="${escape(fields?.name)}">
    <label for="listing-purpose">Public purpose</label>
    <textarea id="listing-purpose" name="purpose" required maxlength="500" rows="3">${escape(fields?.purpose)}</textarea>
    <label for="listing-keywords">Keywords (optional)</label>
    <input id="listing-keywords" name="keywords" maxlength="240" value="${escape(fields?.keywords)}">
    <label for="listing-result">Public result link (optional)</label>
    <input id="listing-result" name="result_url" inputmode="url" autocapitalize="none" spellcheck="false"
      maxlength="1000" value="${escape(fields?.result_url)}" aria-describedby="result-hint">
    <p id="result-hint" class="hint">Use a public HTTPS link or a published Augnes research example.</p>
    <label for="listing-request">Published request link or ID (optional)</label>
    <input id="listing-request" name="publication_id" autocapitalize="none" spellcheck="false"
      maxlength="1000" value="${escape(selectedRequest??fields?.publication_id)}" aria-describedby="request-hint">
    <p id="request-hint" class="hint">Paste a public request link from this project on this site, or its ID. The directory shows the public question and link while the request accepts applications.</p>
    <p>Review the text and links above. Publishing makes these details searchable by anyone, including through the public JSON feed.</p>
    <button class="primary" type="submit">${listing ? 'Update public listing' : 'Publish listing'}</button>
  </form>`}
  ${listing ? `<section><h2>Withdraw from the directory</h2>
    <p>Withdrawal removes this entry from the public list and search results.</p>
    <form method="post" action="${action}">${hidden}<input type="hidden" name="action" value="withdraw">
      <button type="submit">Withdraw listing</button></form></section>` : ''}
  </main></body></html>`;
}
