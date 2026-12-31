import type { Environment } from './access';
import type { BetaEnrollment } from './beta-enrollment';
import { UUID } from './contract';
import { escape } from './page';
import { localSetup } from './public-shell';

const projectRoutes = new Set([
  '/', '/projects.js', '/client.js', '/return-views.mjs', '/exchange-text.mjs', '/planning-notes.mjs', '/planning-review.mjs', '/palmer-review-basis.mjs', '/favicon.ico',
  '/api/projects', '/api/project', '/api/project/continuation', '/api/project/news-watch', '/api/project/news-watch/comparison', '/api/project/news-watch/sentence-review', '/api/works', '/api/works/search',
  '/api/works/match', '/api/drafts', '/api/capacity', '/api/project/chronicle', '/work-chronicle.mjs',
]);
// Project-bound editor and file exchange. The optional project directory has
// its own owner route. Deployment recovery and work succession stay separate.
const workRoutes = new Set([
  '', 'ticket', 'save', 'resolve', 'erase', 'archive', 'context', 'history', 'export', 'reading-export',
  'capacity', 'news-watch-recheck', 'news-watch-evidence', 'files', 'exchange-files', 'exchanges', 'participation', 'inspect-return', 'host-review',
  'inspect-use', 'reassessment-preview', 'reassessment-save', 'reassessment-resolve',
  'release-wait-note', 'release-waits', 'return-timing', 'publication-delegate', 'publication-resume', 'publication-revoke',
  'branch-preview', 'compare', 'direction-export', 'incorporation-preview', 'relation-save',
  'relation-resolve', 'scene-context', 'scene-review-preview', 'scene-review-save', 'scene-review-resolve',
]);
export function betaProjectRoute(path:string):boolean {
  if(projectRoutes.has(path))return true;
  const project=path.match(/^\/api\/projects\/([^/]+)\/archive$/);
  if(project && UUID.test(project[1]))return true;
  const work=path.match(/^\/api\/work\/([^/]+)(?:\/([^/]+)(?:\/.*)?)?$/);
  return !!work && UUID.test(work[1]) && workRoutes.has(work[2]??'');
}
export function betaPublicationEntry(path:string,env:Environment):boolean {
  if(env.PUBLIC_REQUEST_MODE!=='selected-public-request-v1')return false;
  const parts=path.split('/');
  return parts.length===4 && parts[0]==='' && parts[1]==='publications' && UUID.test(parts[2]) && UUID.test(parts[3]);
}
export function betaPublicationRoute(path:string,env:Environment):boolean {
  if(env.PUBLIC_REQUEST_MODE!=='selected-public-request-v1')return false;
  if(path==='/publications.js' || betaPublicationEntry(path,env))return true;
  if(env.BETA_AGENT_RESEARCH==='public-review-v1') {
    const review=path.match(/^\/api\/work\/([^/]+)\/public-requests\/([^/]+)\/applications\/([^/]+)\/research$/);
    if(review && review.slice(1).every(id=>UUID.test(id)))return true;
  }
  const match=path.match(/^\/api\/work\/([^/]+)\/public-requests(?:\/(?:create|resolve|revoke)|\/([^/]+)\/applications(?:\/(?:intake|decide|resolve|interest))?)?$/);
  return !!match && UUID.test(match[1]) && (match[2]===undefined || UUID.test(match[2]));
}
export function betaFileRoute(match:RegExpMatchArray):boolean {
  if(!UUID.test(match[2]))return false;
  if(match[1]==='participate')return match[3]==='';
  return ['', '/client.js', '/exchange-text.mjs', '/style.css', '/recovery.js', '/feedback', '/save', '/resolve', '/return-status'].includes(match[3])
    || /^\/files\/[1-9][0-9]{0,15}\/[a-f0-9]{64}\/[0-7](?:\/text)?$/.test(match[3]);
}

export function betaStartSection(status:BetaEnrollment['status'],csrf?:string):string {
  if(status==='available' && csrf)return `<section aria-labelledby="beta-heading"><h2 id="beta-heading">Start your own work</h2>
    <p>Create projects and invite reviewers. Account limits apply across your beta projects. You can read public research and respond to invitations without joining.</p>
    <form id="beta-enroll" method="post" action="/beta/enroll"><input type="hidden" name="csrf" value="${escape(csrf)}">
    <button id="beta-join" class="primary" type="submit">Join and start a project</button></form></section>`;
  const message=status==='full'?'Enrollment for project owners is full.':'Enrollment for new project owners is paused.';
  return `<section aria-labelledby="beta-heading"><h2 id="beta-heading">Project owner beta</h2><p>${message} You can read public research and open requests shared with you without joining.</p>
    <p>Work independently on your computer. Local setup does not create a web project. ${localSetup}</p></section>`;
}
