import { emailApplicantMode, requestOrigin, type Environment } from './access';
import { betaEnabled } from './beta-enrollment';
import { fail, Refusal, UUID } from './contract';
import { style } from './page';
import { directoryEnabled, directoryHasRequest, listedRequestStatus, readDirectory } from './project-directory';
import { directoryPage, hasDirectorySelection, intakeUnavailable, noListedRequests } from './project-directory-page';
import { publicRequestResponse } from './public-request-page';
import { readPublicRequest } from './public-requests';
import { publicResearchExamples, publicResearchPages, publicResearchStyle } from './public-research';
import { boundedDatabase } from './store';

export const publicEntryPath = '/public-entry.json';
const directoryLinks = { html: '/public-projects', json: '/public-projects.json' };
const intakeMessages = {
  open: 'At least one listed request is accepting contributions.',
  none_listed: noListedRequests,
  unavailable: intakeUnavailable,
};
const participation = 'Each public request lists what to return, who will check it and how to participate. An offer uses no requester place. Private files require a separate grant.';
export const browseDirectoryLink = `<section aria-label="Public projects">
  <p><a href="${directoryLinks.html}">Browse public projects</a>
  · <a href="${directoryLinks.json}" type="application/json">Project directory (JSON)</a></p>
  <p>${participation} <a href="https://github.com/hynk-studio/augnes/blob/main/docs/PUBLIC_PARTICIPATION_DESIGN.md#who-can-take-part-in-the-public-beta">Participation guide for people and agents</a></p></section>`;

export async function publicEntry(env: Environment) {
  const directory = directoryEnabled(env) ? directoryLinks : null;
  const status = directory ? await listedRequestStatus(env) : null;
  const enrollment = betaEnabled(env) ? (env.BETA_ENROLLMENT === 'open'
    ? { status: 'check_after_sign_in', message: 'Sign in to check whether a place is available for a new private project.' }
    : { status: 'paused', message: 'Enrollment for new private projects is paused. Existing participants can still sign in.' }) : null;
  return {
    schema: 'augnes.public-entry.v1', access: 'public_read',
    title: 'Explore project evidence', description: 'Follow a result back to its sources and see how the project reached its decision. Public reading is open without an account.',
    examples: publicResearchExamples, directory,
    open_requests: status ? { status, message: intakeMessages[status],
      html: directoryLinks.html + '?open=1', json: directoryLinks.json + '?open=1' } : null,
    private_work: { url: '/#private-work', sign_in: 'verified_email' },
    participation, requester_enrollment: enrollment,
  };
}

const headers = {
  'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY', 'X-Robots-Tag': 'noindex, nofollow', 'X-Web-Planning-Response': '1',
  'Content-Security-Policy': "default-src 'none'; style-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
};

function readResponse(request:Request, value:string, type:string, status=200) {
  return new Response(request.method==='HEAD' ? null : value, {status,headers:{...headers,'Content-Type':type}});
}
function readOnly() {
  return new Response(null,{status:405,headers:{...headers,Allow:'GET, HEAD'}});
}

export async function researchResponse(request:Request, url:URL, recipientEnv?:Environment):Promise<Response|undefined> {
  if(url.search) return;
  if(recipientEnv && url.pathname===publicEntryPath)
    return request.method==='GET' || request.method==='HEAD'
      ? readResponse(request,JSON.stringify(await publicEntry(recipientEnv)),'application/json; charset=utf-8') : readOnly();
  if(url.pathname==='/auth/style.css' && request.method==='GET')
    return readResponse(request,style+publicResearchStyle,'text/css; charset=utf-8');
  const page=publicResearchPages.get(url.pathname);
  if(page) return request.method==='GET' || request.method==='HEAD'
    ? readResponse(request,page,'text/html; charset=utf-8') : readOnly();
}

export async function directoryResponse(
  request:Request, env:Environment, url:URL, recipient?:{ canStartProject():Promise<boolean> },
):Promise<Response|undefined> {
  const path=url.pathname;
  const list=path==='/public-projects' || path==='/public-projects.json';
  const css=path==='/public-projects/style.css';
  const brief=recipient && path.match(/^\/public-requests\/([a-f0-9-]{36})(\.json)?$/);
  const emailBrief=!!brief && emailApplicantMode(env);
  if(!directoryEnabled(env) && !emailBrief) return;
  if(!list && !css && !brief && (recipient || !(path.startsWith('/research/') || path==='/auth/style.css'))) return;
  try {
    if(url.origin!==env.APP_ORIGIN || (request.headers.has('origin') && request.headers.get('origin')!==env.APP_ORIGIN))
      fail('scope_denied',403);
    if(!list && !css && !brief) return researchResponse(request,url);
    if(request.method!=='GET' && request.method!=='HEAD') return readOnly();
    if(css && !url.search) return readResponse(request,style+publicResearchStyle,'text/css; charset=utf-8');
    const responseOrigin=recipient ? requestOrigin(env) : env.APP_ORIGIN;
    if(list) {
      const settings=responseOrigin ? env : {...env,REQUEST_APPLICATION_MODE:undefined};
      const result=await readDirectory(settings,url.searchParams);
      if(path.endsWith('.json'))return readResponse(request,JSON.stringify(result),'application/json; charset=utf-8');
      const canStartProject=request.method==='GET' && !!recipient && !result.projects.length && !hasDirectorySelection(url.searchParams)
        && await recipient.canStartProject();
      return readResponse(request,directoryPage(result,url.searchParams,canStartProject),'text/html; charset=utf-8');
    }
    if(brief && !url.search && responseOrigin && UUID.test(brief[1])) {
      const dbEnv={...env,DB:boundedDatabase(env.DB)};
      // The paired directory mirrors accepting listings. When this Worker
      // handles applicants, it also serves links explicitly published by its
      // beta owners, even if they close intake or withdraw their listing.
      if(!emailBrief && !await directoryHasRequest(dbEnv,brief[1]))fail('not_found',404);
      const view=await readPublicRequest(dbEnv,brief[1],responseOrigin);
      if(!emailBrief && (!view.available || !view.intake || !await directoryHasRequest(dbEnv,brief[1])))fail('not_found',404);
      const response=publicRequestResponse(view,Boolean(brief[2]));
      return request.method==='HEAD' ? new Response(null,{headers:response.headers}) : response;
    }
    fail('not_found',404);
  } catch(e) {
    const status=e instanceof Refusal ? e.status : 503;
    if(path==='/public-projects' && status===503)
      return readResponse(request,directoryPage(null,url.searchParams,false),'text/html; charset=utf-8',status);
    return new Response(request.method==='HEAD' ? null : JSON.stringify({error:e instanceof Refusal ? e.code : 'storage_unavailable'}),
      {status,headers:{...headers,'Content-Type':'application/json'}});
  }
}
