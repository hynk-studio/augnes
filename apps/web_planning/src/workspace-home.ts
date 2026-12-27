import { workspaceMasthead, type WorkspaceLinks } from './web-header';
import { createHmac } from 'node:crypto';
import type { Environment } from './access';
import { escape } from './page';

export type WorkspaceEntry = WorkspaceLinks & {
  directory: boolean;
  welcome?: boolean;
};

// This browser preference carries no grant, project data or visit history.
export function workspaceVisitCookie(request:Request,env:Environment,principalHash:string):string|undefined {
  if (typeof env.REQUEST_SECRET !== 'string' || env.REQUEST_SECRET.length < 32) return;
  const tag=createHmac('sha256',env.REQUEST_SECRET)
    .update(JSON.stringify(['workspace-welcome.v1',env.APP_ORIGIN,env.WORKSPACE_ID,principalHash]))
    .digest('base64url').slice(0,22);
  const secure=new URL(request.url).protocol==='https:';
  const name=(secure?'__Host-':'')+'augnes_workspace_'+tag;
  const pair=name+'=1';
  if ((request.headers.get('cookie')??'').split(';').some(value=>value.trim()===pair)) return;
  return pair+'; Path=/; Max-Age=34560000; HttpOnly; SameSite=Lax'+(secure?'; Secure':'');
}

export function rememberWorkspaceVisit(response:Response,cookie?:string):Response {
  if(cookie)response.headers.append('Set-Cookie',cookie);
  return response;
}

export function workspaceHeader(signout:string,entry:WorkspaceEntry,projects=false,workspaceCurrent:boolean|'account-overview'=true,
    surface: 'nav' | 'account' | 'workspace' | 'editor' | 'participate' | 'sharing' = workspaceCurrent === 'account-overview' ? 'account' : 'nav'):string {
  const extra = `${signout==='/auth/logout'?'<a href="/connect#resume" data-copy="nav.assistant">Assistant guide</a>':''}
    ${projects?'<a href="#workspace-projects" data-copy="nav.projects">Your projects</a>':''}`;
  return workspaceMasthead(entry, `<a href="${escape(signout)}" data-copy="nav.signout">Sign out</a>`, workspaceCurrent, extra, surface);
}

export function workspaceHeading(entry:WorkspaceEntry):string {
  return entry.welcome?'<h1 class="workspace-welcome-title">What will you work on?</h1>':'<h1>Your workspace</h1>';
}
