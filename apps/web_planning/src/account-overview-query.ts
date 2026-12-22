import { fail, UUID } from './contract';

export const accountOverviewSections = ['owned', 'shared', 'requests'] as const;
export type AccountOverviewSection = typeof accountOverviewSections[number];

export function overviewSelection(section?: unknown, cursor?: unknown) {
  if (section !== undefined && !accountOverviewSections.some(name => name === section) ||
      cursor !== undefined && (section === undefined || typeof cursor !== 'string' || !UUID.test(cursor))) {
    fail('invalid_overview_selection');
  }
  return {section: section as AccountOverviewSection | undefined, cursor: cursor as string | undefined};
}

export function accountOverviewQuery(query: URLSearchParams, emailApplications = false) {
  // One browser-only continuation. Keep the API and assistant sections unchanged.
  const after = query.get('applications_after');
  if (emailApplications && query.size === 1 && after && UUID.test(after))
    return {section:undefined, cursor:undefined, applicationsAfter:after};
  if ([...query.keys()].some(key => key !== 'section' && key !== 'cursor') ||
      query.getAll('section').length > 1 || query.getAll('cursor').length > 1) fail('invalid_overview_selection');
  return {...overviewSelection(query.get('section') ?? undefined, query.get('cursor') ?? undefined), applicationsAfter:''};
}

export function isAccountOverviewEntry(path: string, emailApplications = false) {
  if (path === '/account/overview') return true;
  if (!path.startsWith('/account/overview?') || path.includes('#')) return false;
  try {
    accountOverviewQuery(new URLSearchParams(path.slice('/account/overview?'.length)), emailApplications);
    return true;
  } catch { return false; }
}
