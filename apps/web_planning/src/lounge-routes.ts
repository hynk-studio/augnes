import type { Environment } from './access';
import { publicOrigin } from './recipient-origins';

export const talkPath='/lounge/talk', memberPath=talkPath+'/member', operatorPath='/operator-lounge';
export const pageSize=10;
export const reasons=['Personal information','Impersonation','Harassment','Spam','Other'] as const;
export const activity=/^(watch|play|check)$/;
export const numberId=/^[1-9]\d{0,11}$/;

export function recipientTalk(env:Environment) {
  return env.LOUNGE_TALK==='pilot-v1' && !!env.LOUNGE_DB &&
    env.APP_ORIGIN===env.PUBLIC_RECIPIENT_ORIGIN && env.APP_ORIGIN===publicOrigin(env);
}

// Only these exact entry points may return from email sign-in.
export function loungeEntry(path:string,env:Environment) {
  if(!recipientTalk(env))return false;
  return path===memberPath || path.startsWith(memberPath+'?') &&
    /^(?:thread=[1-9]\d{0,11}|activity=(?:watch|play|check)|(?:(?:feed=(?:mine|new|all)&)?before=[1-9]\d{0,11})|feed=(?:mine|new|all))$/.test(path.slice(memberPath.length+1));
}
