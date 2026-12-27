import type { emailApplicationHistory } from './request-applications';
import type { BetaUsage } from './beta-lifecycle';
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
  const activity = item.latest_activity;
  if (!activity) return '';
  const samePlan = item.ref?.work_id === activity.ref.work_id && item.ref.revision === activity.ref.revision
    && item.ref.fingerprint === activity.ref.fingerprint;
  const work = samePlan ? '<span>Saved this plan</span>' : `<a translate="no" dir="auto" href="${escape(activity.url)}">${escape(activity.goal)}</a> · <span>Revision ${escape(activity.ref.revision)}</span>`;
  const time = `<time dir="ltr" datetime="${escape(activity.recorded_at)}">${escape(new Date(activity.recorded_at).toUTCString())}</time>`;
  return `<dt>Latest activity</dt><dd>${work}${activity.archived ? ' · <span>Archived</span>' : ''} · ${time}</dd>`;
}

function overviewItem(item: AccountOverviewItem): string {
  const actions = item.actions.map(action => escape(action.charAt(0).toUpperCase() + action.slice(1).replaceAll('_', ' ')));
  const step = item.role === 'owner' ? item.plan_step : undefined;
  const archived = item.archived ? ' · Project archived' : item.continuation_archived ? ' · Continuing plan archived' : '';
  return `<li class="context-note"><h3><a translate="no" dir="auto" href="${escape(item.url)}">${escape(item.title)}</a></h3>
    <p class="record-context">${roles[item.role]}${archived} · ${statuses[item.status]}${item.ref ? ` · Revision ${escape(item.ref.revision)}` : ''}</p>
    <dl>${item.role === 'owner' && item.goal ? `<dt>Continuing plan goal</dt><dd translate="no" dir="auto">${escape(item.goal)}</dd>` : ''}
    ${item.obligation ? `<dt>Requested work</dt><dd translate="no" dir="auto">${escape(item.obligation)}</dd>` : ''}
    ${step ? `<dt>${stepLabels[step.kind]}</dt><dd translate="no" dir="auto">${escape(step.text)}</dd>` : ''}
    ${item.role === 'participant' && item.next_action ? `<dt>Original request</dt><dd translate="no" dir="auto">${escape(item.next_action)}</dd>` : ''}
    ${item.role === 'participant' && item.status === 'return_recorded' ? '<dt>After returning</dt><dd>Open the request to check for feedback shared by the owner.</dd>' : ''}
    ${projectActivity(item)}
    ${item.remaining_updates !== undefined ? `<dt>Updates left</dt><dd>${escape(item.remaining_updates)}</dd>` : ''}
    ${item.expires !== undefined ? `<dt>Access expires</dt><dd dir="ltr">${escape(new Date(item.expires).toUTCString())}</dd>` : ''}
    <dt>Available actions</dt><dd>${actions.join(' · ')}</dd></dl></li>`;
}

function accountUsage(view: AccountOverview): string {
  const usage=view.sections.owned?.usage;
  if(usage===undefined)return '';
  if(!usage)return '<p id="account-usage" class="usage-notice">Usage is unavailable. You can still open and export saved work. Refresh this page before saving.</p>';
  const {projects,works,storage,grants,issued,creations}=usage;
  const reserve=Math.max(0,Math.min(storage.reserve,storage.limit-storage.used));
  const number=(n:number)=>n.toLocaleString('en-US');
  function bytes(value:number) {
    const unit=value>=1048576?1048576:value>=1024?1024:1;
    const sized=unit===1?number(value):number(Math.floor(value*100/unit)/100);
    return sized+(unit===1048576?' MiB':unit===1024?' KiB':' B');
  }
  function measure(name:string,q:BetaUsage['projects'],action:string,space=false) {
    const label=space?bytes:number;
    const limit=q.severity==='full'?(space?'Ordinary save limit reached.':'Limit reached.'):q.severity==='near'?'Almost full.':q.severity==='notice'?'Running low.':'';
    const help=limit && q.severity!=='notice'?action:'';
    return `<div data-level="${escape(q.severity)}"><dt>${name}</dt><dd>
      <strong dir="ltr">${label(q.used)} / ${label(q.limit)}</strong><small>${label(q.remaining)} ${space?'for new saves':'left'}</small>
      <meter aria-hidden="true" max="${q.limit}" value="${Math.min(q.used,q.limit)}"></meter>
      ${limit?`<p><span>${limit}</span>${help?` ${help}`:''}${space&&storage.reserve?` <small>${bytes(reserve)} left in the reserve for returns and decisions.</small>`:''}</p>`:''}</dd></div>`;
  }
  return `<section id="account-usage" tabindex="-1" aria-labelledby="usage-title">
    <div class="project-heading"><h2 id="usage-title">Usage across beta projects</h2><a href="/projects">Manage projects &amp; archives</a></div>
    <dl class="usage-measures">
      ${measure('Active projects',projects,'Archive a project before adding another.')}
      ${measure('Additional active work',works,'Archive finished work or edit existing items.')}
      ${measure('Storage',storage,'Export complete work before erasing, or ask the operator for more space. Archiving preserves stored bytes.',true)}
      ${measure('Active file shares',grants,'Review access or wait for a share to expire.')}
    </dl>
    <p>Each beta project's first work is included. Additional active work counts across beta projects, including work saved by authorized assistants.</p>
    <details class="usage-help"${[issued,creations.projects,creations.works].some(q=>q.severity!=='normal')?' open':''}>
      <summary>Storage, sharing and recent starts</summary>
      <p>${number(storage.used)} of ${number(storage.limit)} bytes used. ${number(storage.remaining)} bytes left for ordinary saves.
        ${storage.reserve?`<span>The total includes a ${bytes(storage.reserve)} reserve to help finish returns and decisions.</span>`:''}</p>
      <p>Archiving frees active slots and keeps revisions, files and decisions readable. Open saved work to download it.
        Use History &amp; export before erasing. Erasure is permanent and frees only the data actually removed.</p>
      <dl class="usage-measures">
        ${measure('New shares in 30 days',issued,'Wait until an earlier share is over 30 days old.')}
        ${measure('Projects started in 24 hours',creations.projects,'Wait for an earlier start to leave the 24-hour window.')}
        ${measure('Work started in 24 hours',creations.works,'Wait for an earlier start to leave the 24-hour window.')}
      </dl>
      <p>Expired and revoked shares stop using active slots. A new share still counts for 30 days. Archiving or erasing does not reset recent starts.</p>
    </details>
  </section>`;
}

type Applications = Awaited<ReturnType<typeof emailApplicationHistory>>;

function applicationsSection(page: Applications | null, continued: boolean) {
  const states = {pending:'Awaiting the owner’s decision',approved:'Offer approved',declined:'Offer declined',expired:'Expired',unavailable:'No longer available'};
  const items = page?.items.map(item => `<li class="context-note">
    <h3><a${item.title != null ? ' translate="no" dir="auto"' : ''} href="/apply/${item.publication}">${escape(item.title ?? 'Application for an unavailable request')}</a></h3>
    <p class="record-context">${states[item.state]} · Sent <time dir="ltr" datetime="${escape(item.submitted)}">${escape(new Date(item.submitted).toUTCString())}</time></p></li>`).join('');
  return `<section aria-labelledby="applications"><h2 id="applications" tabindex="-1">My applications</h2>
    ${!page ? '<p>Applications could not be loaded. Try again or open your saved application link.</p>' :
      items ? `<ul>${items}</ul>` : continued ? '<p>No more applications.</p>' : '<p>No applications to show for this email.</p>'}
    ${page?.next ? `<p><a href="/account/overview?applications_after=${page.next}#applications">More applications</a></p>` : ''}
    ${continued ? '<p><a href="/account/overview#applications">First page of applications</a></p>' : ''}</section>`;
}

export function accountOverviewPage(view: AccountOverview, signout: string, entry: WorkspaceEntry, params: URLSearchParams,
  connections = false, applications?: Applications | null): string {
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
    <body><a class="skip" href="#project-entry" data-copy="nav.skip">Skip to content</a>${workspaceHeader(signout, entry, false, 'account-overview')}
    <main id="project-entry" class="account-overview" tabindex="-1"><h1>Account overview</h1>
    ${connections ? '<p><a href="/account/connections">Manage assistant connections</a> · <span>Pause, resume or disconnect a client.</span></p>' : ''}
    ${view.sections.owned?.items.length ? '<p>Open a project name for its continuing plan, when available. Latest activity links to a different work item if it was saved more recently. Open the plan to see checks carried over from earlier revisions.</p>' : ''}
    ${applications === undefined ? '' : applicationsSection(applications, params.has('applications_after'))}
    ${accountUsage(view)}
    ${current.has('section') ? '<p><a href="/account/overview">View all sections</a></p>' : ''}${content}
    <p><a href="${alternate}" type="application/json">${applications === undefined ? 'Read this overview as JSON' : 'Projects, shared work and file requests as JSON'}</a></p></main></body></html>`;
}
