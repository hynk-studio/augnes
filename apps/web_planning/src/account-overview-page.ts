import { appearanceHead } from './web-appearance';
import type { AccountOverview, AccountOverviewItem } from './account-overview';
import { accountOverviewSections, type AccountOverviewSection } from './account-overview-query';
import { escape } from './page';
import { workspaceHeader, type WorkspaceEntry } from './workspace-home';

const sections = {
  owned: { heading: 'Your projects', empty: 'No projects on this page.', more: 'More projects' },
  shared: { heading: 'Shared with you', empty: 'No shared work on this page.', more: 'More shared work' },
  requests: { heading: 'File requests for you', empty: 'No file requests on this page.', more: 'More file requests' },
} satisfies Record<AccountOverviewSection, { heading: string; empty: string; more: string }>;

const roles: Record<AccountOverviewItem['role'], string> = {
  owner: 'Project owner', shared_reader: 'Reader', shared_contributor: 'Contributor', participant: 'Invited participant',
};

const statuses: Record<AccountOverviewItem['status'], string> = {
  saved: 'Continuing plan saved', no_continuing_work: 'No continuing plan', continuing_work_unavailable: 'Continuing plan unavailable',
  read_only: 'Read only', updates_available: 'Open for updates', updates_used: 'All updates used',
  accepting_return: 'Accepting a return', return_recorded: 'Return recorded', return_closed: 'Returns closed',
};

const stepLabels: Record<NonNullable<AccountOverviewItem['plan_step']>['kind'], string> = {
  owner_decision: 'Owner’s recorded next action', recipient_proposal: 'Recipient’s proposed next step',
  request: 'Next action in the request', return: 'Next action proposed in the return', next_check: 'Continuing plan next step',
};

function projectActivity(item: AccountOverviewItem): string {
  if (item.role !== 'owner') return '';
  if (item.activity_status === 'scan_limit') {
    return '<dt>Latest activity</dt><dd>Too many work items to identify the latest save in this overview.</dd>';
  }
  const activity = item.latest_activity;
  if (!activity) return '';
  const samePlan = item.ref?.work_id === activity.ref.work_id && item.ref.revision === activity.ref.revision
    && item.ref.fingerprint === activity.ref.fingerprint;
  const work = samePlan ? 'Saved this plan' : `<a href="${escape(activity.url)}">${escape(activity.goal)}</a> · Revision ${escape(activity.ref.revision)}`;
  const time = `<time datetime="${escape(activity.recorded_at)}">${escape(new Date(activity.recorded_at).toUTCString())}</time>`;
  return `<dt>Latest activity</dt><dd>${work} · ${time}</dd>`;
}

function overviewItem(item: AccountOverviewItem): string {
  const actions = item.actions.map(action => escape(action.charAt(0).toUpperCase() + action.slice(1).replaceAll('_', ' ')));
  const step = item.role === 'owner' ? item.plan_step : undefined;
  return `<li class="context-note"><h3><a href="${escape(item.url)}">${escape(item.title)}</a></h3>
    <p class="record-context">${roles[item.role]} · ${statuses[item.status]}${item.ref ? ` · Revision ${escape(item.ref.revision)}` : ''}</p>
    <dl>${item.role === 'owner' && item.goal ? `<dt>Continuing plan goal</dt><dd>${escape(item.goal)}</dd>` : ''}
    ${item.obligation ? `<dt>Requested work</dt><dd>${escape(item.obligation)}</dd>` : ''}
    ${step ? `<dt>${stepLabels[step.kind]}</dt><dd>${escape(step.text)}</dd>` : ''}
    ${item.role === 'participant' && item.next_action ? `<dt>Original request</dt><dd>${escape(item.next_action)}</dd>` : ''}
    ${item.role === 'participant' && item.status === 'return_recorded' ? '<dt>After returning</dt><dd>Open the request to check for feedback shared by the owner.</dd>' : ''}
    ${projectActivity(item)}
    ${item.remaining_updates !== undefined ? `<dt>Updates left</dt><dd>${escape(item.remaining_updates)}</dd>` : ''}
    ${item.expires !== undefined ? `<dt>Access expires</dt><dd>${escape(new Date(item.expires).toUTCString())}</dd>` : ''}
    <dt>Available actions</dt><dd>${actions.join(' · ')}</dd></dl></li>`;
}

export function accountOverviewPage(view: AccountOverview, signout: string, entry: WorkspaceEntry, params: URLSearchParams, connections = false): string {
  const current = new URLSearchParams();
  for (const key of ['section', 'cursor']) {
    const value = params.get(key);
    if (value !== null) current.set(key, value);
  }
  const alternate = escape('/api/account/overview' + (current.size ? '?' + current.toString() : ''));
  const content = accountOverviewSections.map(key => {
    const page = view.sections[key];
    if (!page) return '';
    const { heading, empty, more } = sections[key];
    const next = page.next ? '/account/overview?' + new URLSearchParams({section: key, cursor: page.next}) : null;
    return `<section aria-labelledby="heading-${key}"><h2 id="heading-${key}" tabindex="-1">${heading}</h2>
      ${!page.available ? '<p>This section is unavailable for this account.</p>' : page.items.length
        ? `<ul>${page.items.map(overviewItem).join('')}</ul>` : `<p>${empty}</p>`}
      ${next ? `<p><a href="${escape(next)}">${more}</a></p>` : ''}</section>`;
  }).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Account overview · Augnes</title>${appearanceHead}<link rel="stylesheet" href="/style.css"><link rel="alternate" type="application/json" href="${alternate}"></head>
    <body><a class="skip" href="#project-entry">Skip to account overview</a>${workspaceHeader(signout, entry, false, 'account-overview')}
    <main id="project-entry" class="account-overview" tabindex="-1"><h1>Account overview</h1>
    ${view.sections.owned?.items.length ? '<p>Open a project name for its continuing plan, when available. Latest activity links to a different work item if it was saved more recently. Open the plan to see checks carried over from earlier revisions.</p>' : ''}
    ${connections ? '<p><a href="/account/connections">Manage assistant connections</a></p>' : ''}
    ${current.has('section') ? '<p><a href="/account/overview">View all sections</a></p>' : ''}${content}
    <p><a href="${alternate}" type="application/json">Read this overview as JSON</a></p></main></body></html>`;
}
