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

export function accountOverviewQuery(query: URLSearchParams) {
  if ([...query.keys()].some(key => key !== 'section' && key !== 'cursor') ||
      query.getAll('section').length > 1 || query.getAll('cursor').length > 1) fail('invalid_overview_selection');
  return overviewSelection(query.get('section') ?? undefined, query.get('cursor') ?? undefined);
}

export function isAccountOverviewEntry(path: string) {
  if (path === '/account/overview') return true;
  if (!path.startsWith('/account/overview?') || path.includes('#')) return false;
  try {
    accountOverviewQuery(new URLSearchParams(path.slice('/account/overview?'.length)));
    return true;
  } catch { return false; }
}
