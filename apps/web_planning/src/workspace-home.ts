import { appearanceButton } from './web-appearance';
import { createHmac } from 'node:crypto';
import type { Environment } from './access';
import { escape } from './page';
import { brandLogo } from './workspace-brand';
import { modelSettingsPath } from './model-connection-policy';

export type WorkspaceEntry = {
  explore: boolean;
  directory: boolean;
  accountOverview?: boolean;
  conversations?: boolean;
  operator?: boolean;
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

export function workspaceHeader(signout:string,entry:WorkspaceEntry,projects=false,workspaceCurrent:boolean|'account-overview'=true):string {
  return `<header><a href="/" class="wordmark" aria-label="Augnes workspace">${brandLogo}</a>
    <nav class="workspace-nav" aria-label="Main navigation"><a href="/"${workspaceCurrent===true?' aria-current="page"':''}>Workspace</a>
    ${entry.accountOverview?`<a href="/account/overview"${workspaceCurrent==='account-overview'?' aria-current="page"':''}>Account overview</a>`:''}
    ${entry.conversations?'<a href="/conversations">My conversations</a>':''}
    ${entry.operator?'<a href="/operator-inbox">Operator inbox</a>':''}
    ${entry.explore?'<a href="/explore">Explore</a>':''}
    ${signout==='/auth/logout'?'<a href="/connect#resume">Assistant guide</a>':''}
    <a href="${modelSettingsPath}">Model settings</a></nav>
    ${projects?'<a href="#workspace-projects">Your projects</a>':''}${appearanceButton}<a href="${escape(signout)}">Sign out</a></header>`;
}

export function workspaceHeading(entry:WorkspaceEntry):string {
  return entry.welcome?'<h1 class="workspace-welcome-title">What will you work on?</h1>':'<h1>Your workspace</h1>';
}
