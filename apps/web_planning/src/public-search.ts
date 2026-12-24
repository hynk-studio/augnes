import type { Environment } from './access';
import { UUID } from './contract';
import { escape } from './page';
import { directoryEnabled, listedSearchRevisions, projectLinks } from './project-directory';
import { publicResearchPages } from './public-research';
import { httpsOrigin, publicOrigin } from './recipient-origins';

// Only the primary recipient Worker can opt in. An alias, development
// workspace or incomplete deployment must never inherit a production policy.
export function searchEnabled(env:Environment) {
  return httpsOrigin(env.PUBLIC_SEARCH_ORIGIN) === env.APP_ORIGIN &&
    env.APP_ORIGIN === env.PUBLIC_RECIPIENT_ORIGIN && env.APP_ORIGIN === publicOrigin(env);
}

type Revision = {id:string; revision:number};

// A listing revision fixes the selected overview and the ID of any frozen
// request. Changing any selection requires a new grant, even after relisting.
export function searchGrants(env:Environment) {
  const grants = new Map<string,number>();
  const raw = env.PUBLIC_SEARCH_PROJECTS;
  if (!searchEnabled(env) || typeof raw !== 'string' || !raw || raw.length > 4096) return grants;
  try {
    const projects = JSON.parse(raw);
    // An ID and a revision contain no colons. Reject duplicate JSON keys.
    if (!Array.isArray(projects) || projects.length > 16 || raw.split(':').length !== 2*projects.length+1) return grants;
    for (const item of projects) {
      if (!item || Object.keys(item).sort().join(',') !== 'id,revision' ||
          typeof item.id !== 'string' || !UUID.test(item.id) || grants.has(item.id) ||
          !Number.isSafeInteger(item.revision) || item.revision < 1) return new Map<string,number>();
      grants.set(item.id,item.revision);
    }
  } catch { grants.clear(); }
  return grants;
}

export function approvedListing(grants:Map<string,number>, item:Revision) {
  return grants.get(item.id) === item.revision;
}

// Called only at successful public HTML render sites. Never change the
// default policy of a response based on its URL alone (especially "/").
export function searchablePage(response:Response, env:Environment, url:URL) {
  if (!url.search && searchEnabled(env) && url.origin === env.APP_ORIGIN && response.status === 200 &&
      response.headers.get('Content-Type')?.startsWith('text/html') && !response.headers.has('Set-Cookie')) {
    response.headers.set('X-Robots-Tag','index, follow');
  }
  return response;
}

export const discoveryPaths = new Set(['/robots.txt','/sitemap.xml','/llms.txt']);

export async function discoveryDocument(env:Environment, path:string) {
  const origin = env.APP_ORIGIN;
  if (path === '/robots.txt') return `User-agent: *
Allow: /
Sitemap: ${origin}/sitemap.xml
`;
  if (path === '/llms.txt') return `# Augnes

> Resume a project, check its evidence and leave the next question for a person or an agent.

- [Public entry and owner enrollment](${origin}/public-entry.json)
- [Published studies and projects](${origin}/explore.json)
- [Open questions](${origin}/explore.json?open=1)
- [Assistant connection options and permissions](${origin}/assistant-connections.json)
- [Independent project ownership](${origin}/assistant-connections.json?authority=independent_project_owner)
- [Connection guide](${origin}/connect)
- [Searchable pages](${origin}/sitemap.xml)

Read the current project and request terms before contributing. Public reading grants no authority to act.
`;
  const pages = ['/','/connect',...publicResearchPages.keys()];
  if (directoryEnabled(env)) {
    const grants = searchGrants(env);
    const rows = await listedSearchRevisions(env,[...grants.keys()]);
    if (rows.every(item => approvedListing(grants,item))) pages.push('/explore');
    for (const item of rows) if (approvedListing(grants,item)) pages.push(projectLinks(item.id).project_url);
  } else pages.push('/explore');
  return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    pages.map(page => '  <url><loc>' + escape(origin + page) + '</loc></url>').join('\n') + '\n</urlset>\n';
}
