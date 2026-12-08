import type { Access, Environment } from './access';
import { escape } from './page';
import type { ownerListing, readDirectory } from './project-directory';
import { featuredEvidenceLink, morePublicResearch, publicHeader } from './public-research';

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

export function directorySearch(query = '', open = false):string {
  return `<form action="/public-projects" method="get" role="search" aria-label="Search public projects" class="explore-search">
    <label for="directory-query">Project name, purpose or keywords</label>
    <input type="search" id="directory-query" name="q" value="${escape(query)}" maxlength="120">
    <label><input type="checkbox" name="open" value="1"${open ? ' checked' : ''}>Only projects with an open contribution request</label>
    <div class="actions"><button class="primary" type="submit">Search projects</button></div>
  </form>`;
}

export function directoryItems(projects: Directory['projects'], heading:'h2'|'h3'='h2'): string {
  return projects.map(project => `<article class="context-note">
    <${heading}>${escape(project.name)}</${heading}>
    <p class="note-text">${escape(project.purpose)}</p>
    ${project.keywords ? `<p>Keywords · ${escape(project.keywords)}</p>` : ''}
    <p><small>Listed <time datetime="${escape(project.listed_at)}">${escape(project.listed_at.slice(0, 10))}</time></small></p>
    ${project.result_url ? `<p><a href="${escape(project.result_url)}" rel="noreferrer">Open public result<span class="sr-only"> for ${escape(project.name)}</span></a></p>` : ''}
    <p>${project.request_url
      ? `<a href="${escape(project.request_url)}">View open request<span class="sr-only"> for ${escape(project.name)}</span></a>`
      : 'No open request listed.'}</p>
  </article>`).join('');
}

export function directoryPage(data: Directory|null, params: URLSearchParams, canStartProject: boolean,env:Environment): string {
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
  <title>${title} · Augnes</title><link rel="stylesheet" href="/public-projects/style.css">
  <link rel="alternate" type="application/json" href="${jsonUrl}"></head>
  <body>${publicHeader(env)}
  <main class="recipient-work public-directory"><h1>${title}</h1>
  ${firstRequest?.request_url ? `<p>${intakeMessages.open}</p>
    <p><a href="${escape(firstRequest.request_url)}">Read the open request for ${escape(firstRequest.name)}</a></p>` : ''}
  ${!entries ? `<p>${emptyMessage}</p>` : ''}
  ${showResearch ? `<p>${featuredEvidenceLink}</p>` : ''}
  ${directorySearch(query,open)}
  ${filtered ? '<p><a href="/public-projects">Show all projects</a></p>' : ''}
  ${entries ? `<section aria-label="Listed projects">
    <p>${query.trim() ? 'Name matches first, then matches in the purpose or keywords.' : 'Newest listings first.'}</p>${entries}
    ${data?.next ? `<p><a rel="next" href="${resultsUrl('/public-projects', next)}">Next projects</a></p>` : ''}
  </section>` : ''}
  ${showResearch ? morePublicResearch : ''}
  ${canStartProject ? '<p><a href="/projects">Sign in with email to start your own private project</a></p>' : ''}
  <p><a href="${jsonUrl}">Read these results as JSON</a></p>
  </main></body></html>`;
}

export function listingPage(access: Access, csrf: string, state: OwnerListing, feedback?: ListingFeedback, selectedRequest?:string): string {
  const { listing, revision } = state;
  const fields = feedback?.kind === 'validation' && feedback.draft ? feedback.draft : listing;
  const unsaved = feedback?.kind === 'conflict' ? feedback.draft : null;
  const project = escape(access.project_id);
  const action = '/project-listing/' + project;
  const hidden = `<input type="hidden" name="csrf" value="${escape(csrf)}">
    <input type="hidden" name="revision" value="${escape(revision)}">`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Manage public listing · Augnes</title><link rel="stylesheet" href="/style.css"></head>
  <body><header><a class="note-text" href="/?project=${project}">Back to ${escape(access.projectName || 'project')}</a><a href="${escape(access.signout)}">Sign out</a></header>
  <main class="recipient-work"><h1>Manage public listing</h1>
  <p>${listing ? 'Your project is listed in' : 'Your project is not listed in'} <a href="/public-projects">Public projects</a>.</p>
  ${feedback ? `<p class="callout" role="alert">${escape(feedback.message)}</p>` : ''}
  ${unsaved ? `<details><summary>Compare your unsaved entry</summary>
    <dl><dt>Public name</dt><dd>${escape(unsaved.name)}</dd><dt>Purpose</dt><dd>${escape(unsaved.purpose)}</dd>
    <dt>Keywords</dt><dd>${escape(unsaved.keywords)}</dd><dt>Result link</dt><dd>${escape(unsaved.result_url)}</dd>
    <dt>Request link or ID</dt><dd>${escape(unsaved.publication_id)}</dd></dl></details>` : ''}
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
    <p id="request-hint" class="hint">Paste a public request link from this project on this site, or its ID. The directory links to the request while it accepts applications.</p>
    <p>Review the text and links above. Publishing makes these details searchable by anyone, including through the public JSON feed.</p>
    <button class="primary" type="submit">${listing ? 'Update public listing' : 'Publish listing'}</button>
  </form>
  ${listing ? `<section><h2>Withdraw from the directory</h2>
    <p>Withdrawal removes this entry from the public list and search results.</p>
    <form method="post" action="${action}">${hidden}<input type="hidden" name="action" value="withdraw">
      <button type="submit">Withdraw listing</button></form></section>` : ''}
  </main></body></html>`;
}
