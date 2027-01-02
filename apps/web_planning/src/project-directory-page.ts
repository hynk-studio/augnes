import { foldMark } from './fold-graphics';
import { activityDrawing, relatedActivity } from './fold-activities';
import type { Environment } from './access';
import { escape } from './page';
import { projectTitle, sharedPageMeta, shortText } from './public-project-page';
import { staticNavigation } from './public-navigation';
import type { readDirectory } from './project-directory';
import { publicFooter, publicHeader, publicMeta } from './public-shell';
import { featuredEvidenceLink, morePublicResearch } from './public-research';

type Directory = Awaited<ReturnType<typeof readDirectory>>;
export const intakeMessages = {
  open: 'At least one listed request is accepting contributions.',
  none_listed: 'No listed requests are accepting contributions.',
  unavailable: 'We could not check which listed requests are open.',
};
function resultsUrl(path: string, params: URLSearchParams): string {
  const query = params.toString();
  return escape(query ? path + '?' + query : path);
}

export function hasDirectorySelection(params: URLSearchParams): boolean {
  return Boolean(params.get('q')?.trim() || params.has('open') || params.has('cursor'));
}

export function publicSearch(destination: '/explore' | '/public-projects', label: string, query: string, open: boolean, includeFilter: boolean) {
  const explore = destination === '/explore';
  const id = explore ? 'explore-query' : 'directory-query';
  return `<form action="${destination}" method="get" role="search" aria-label="${explore ? 'Search public work' : 'Search public projects'}" class="explore-search">
    <label for="${id}">${label}</label>
    <div class="search-line">
      <input id="${id}" type="search" dir="auto" name="q" value="${escape(query)}" maxlength="120">
      <button class="primary" type="submit">Search</button>
    </div>
    ${explore && includeFilter && open ? '<input type="hidden" name="open" value="1">' :
      includeFilter ? `<label class="search-filter"><input type="checkbox" name="open" value="1"${open ? ' checked' : ''}>Only projects with an open contribution request</label>` : ''}
  </form>`;
}

export const directorySearchLabel = 'Project name, purpose, keywords or open question';

export function directorySearch(query = '', open = false):string {
  return publicSearch('/public-projects', directorySearchLabel, query, open, true);
}

export function directoryItems(projects: Directory['projects'], {
  heading='h2', withActivities=false, questionsFirst=false, note, intakeUnavailable=false,
}: {heading?:'h2'|'h3'; withActivities?:boolean; questionsFirst?:boolean;
    note?:(project:Directory['projects'][number])=>string; intakeUnavailable?:boolean} = {}): string {
  return projects.map(project => {
    const activity=withActivities && relatedActivity(project);
    const current=project.highlight || project.status;
    const question=project.request_title && project.request_title!==project.name ? project.request_title : project.open_question;
    const app=project.appAction;
    // Project text can be identical to a translated control. Never use it as a display key.
    const context=`<span class="sr-only" translate="no"> · <bdi>${escape(project.name)}</bdi></span>`;
    const title=`<${heading}><a href="${project.project_url}">${projectTitle(project.name)}</a></${heading}>`;
    const drawing=activity ? `<a class="fold-plate fold-related" href="${activity.path}" aria-label="${activity.title} in the Lounge">${activityDrawing(activity.id)}</a>` : '';
    const purpose=`<p translate="no" dir="auto">${escape(shortText(project.purpose,260))}</p>`;
    const status=current?`<p class="project-status">${foldMark('source')}<strong>${project.highlight?'Highlight':'Status'}</strong> · <bdi translate="no">${escape(shortText(current))}</bdi></p>`:'';
    const sharedQuestion=question===project.purpose;
    const prompt=intakeUnavailable?'':!question?'<p class="hint">No open request listed.</p>':
      sharedQuestion && !questionsFirst?`<p class="open-question">${foldMark('question')}<strong>Open for contributions</strong></p>`:
      `<p class="open-question">${foldMark('question')}<strong>Open question</strong> · <bdi translate="no">${escape(shortText(question,sharedQuestion?260:160))}</bdi></p>`;
    const actions=`<div class="public-actions">
        ${app && project.result_url?`<a${app.label.length<=48?' translate="no" dir="auto"':''} class="action-link" href="${escape(project.result_url)}" rel="noreferrer">${escape(app.label.length<=48?app.label:'Try the app')}${context}</a>`:''}
        ${app && app.history?`<a href="${project.project_url}#history">View project history${context}</a>`:''}
        ${project.request_url?`<a${app?'':' class="action-link"'} href="${escape(project.request_url)}">Read request and terms${context}</a>`:''}
        ${project.result_url && !app?`<a href="${escape(project.result_url)}" rel="noreferrer">Open public result${context}</a>`:''}
        <small class="hint">Listed <time translate="no" dir="ltr" datetime="${escape(project.listed_at)}">${escape(project.listed_at.slice(0,10))}</time></small>
      </div>`;
    const header=drawing && !questionsFirst?`<div class="project-heading">${title}${drawing}</div>`:title;
    return `<article class="context-note project-card">
      ${header}
      ${note?.(project)??''}
      ${questionsFirst ? prompt + actions + (sharedQuestion?'':purpose) + status + drawing : purpose + status + prompt + actions}
    </article>`;
  }).join('');
}

export function directoryPage(data: Directory|null, params: URLSearchParams, canStartProject: boolean, env: Environment, recipient = false): string {
  const query = params.get('q') ?? '';
  const open = params.get('open') === '1';
  const filtered = hasDirectorySelection(params);
  const openOnly = open && !query.trim() && !params.has('cursor');
  const title = open ? 'Contribution requests' : 'Public projects';
  const description = open ? 'Read each brief without signing in. Check who can take part and what the owner will receive.'
    : 'Open a project to explore its purpose, work history and public results. Follow an open question to contribute.';
  const firstRequest = openOnly ? data?.projects[0] : undefined;
  const showResearch = !data || (!data.projects.length && (!filtered || openOnly));
  let emptyMessage = 'No projects are listed yet. ' + intakeMessages.none_listed;
  if (filtered) emptyMessage = openOnly ? intakeMessages.none_listed : 'No projects match this selection.';
  if (!data) emptyMessage = open ? intakeMessages.unavailable : 'Public projects could not be loaded.';
  const jsonUrl = resultsUrl('/public-projects.json', params);
  const next = new URLSearchParams(params);
  if (data?.next) next.set('cursor', data.next);
  const entries = directoryItems(data?.projects ?? [], {questionsFirst:open});
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  ${publicMeta}<title>${title} · Augnes</title><link rel="stylesheet" href="/public-projects/style.css">
  ${sharedPageMeta(env,open?'/public-projects?open=1':'/public-projects',title,description)}
  <link rel="alternate" type="application/json" href="${jsonUrl}"></head>
  <body class="public-page">${publicHeader({env, recipient, active:'explore-section', surface:'explore'})}
  <main id="main" tabindex="-1" class="public-directory">
  <p class="record-context"><a href="/explore" data-copy="home.explore">Explore</a> / <span>Project directory</span></p>
  <div class="public-title"><h1>${title}</h1><a href="${jsonUrl}" type="application/json">Results JSON</a></div>
  ${!filtered?`<p class="public-lead">${description}</p>`:''}
  ${firstRequest?.request_url?`<p class="public-lead">${intakeMessages.open}
    <a href="${firstRequest.project_url}" translate="no" dir="auto">${escape(firstRequest.name)}</a> · <a href="${firstRequest.request_url}">Read the open request</a></p>`:''}
  ${!entries ? `<div class="notice${data ? '' : ' warning'}"><strong>${emptyMessage}</strong>
    ${!data ? `<a href="${resultsUrl('/public-projects',params)}">Try loading the directory again</a>` : ''}</div>` : ''}
  ${showResearch ? `<p>${featuredEvidenceLink}</p>` : ''}
  <div class="search-tools">${directorySearch(query,open)}
  ${filtered ? '<p><a href="/public-projects">Show all projects</a></p>' : ''}
  </div>
  ${entries && data ? `<section aria-label="Listed projects">
    <p class="record-context">${data.next || params.has('cursor') ? '<span>Showing ' + data.projects.length + ' on this page.</span> ' : ''}${query.trim() ? 'Name matches first, then matches in the purpose, keywords or open question.' : 'Newest listings first.'}</p>${entries}
    ${data.next ? `<p><a rel="next" href="${resultsUrl('/public-projects', next)}">Next projects</a></p>` : ''}
  </section>` : ''}
  ${showResearch ? morePublicResearch : ''}
  ${canStartProject ? '<p><a href="/projects">Sign in with email to start a project</a></p>' : ''}
  </main>${publicFooter()}${staticNavigation}</body></html>`;
}
