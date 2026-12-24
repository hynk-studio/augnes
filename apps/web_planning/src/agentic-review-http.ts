import type { Environment } from './access';
import { agenticBase, publicAgentArtifact, reviewInstructions } from './agentic-review-site';
import { agenticInferenceResponse } from './agentic-review-inference';
import engine from './agentic-review-engine.js.txt?raw';
import client from './agentic-review-ui.js.txt?raw';
import copy from './public-result.js.txt?raw';
import measurements from './agentic-review-data.mjs?raw' with {type:'text'};
import palmerReviewBasis from './palmer-review-basis.mjs?raw' with {type:'text'};
import csv from './agentic-review-data.csv.txt?raw';
import siteActions from './agentic-review-site-actions.js.txt?raw';
import reviewContract from './evidence-review-contract.mjs?raw' with {type:'text'};
import followup from './palmer-followup.mjs?raw' with {type:'text'};
import followupClient from './palmer-followup-ui.js.txt?raw';
import followupActions from './palmer-followup-actions.js.txt?raw';

const clientAssets = new Map([
  ['runtime.js',engine], ['review-ui.js',client + '\n' + copy], ['review-data.js',measurements],
  ['palmer-followup.mjs',followup], ['followup-ui.js',followupClient], ['followup/site-actions.js',followupActions],
  ['site-actions.js',siteActions], ['evidence-review-contract.mjs',reviewContract], ['palmer-review-basis.mjs',palmerReviewBasis],
]);
const headers = {
  'Cache-Control':'no-store', 'Vary':'Origin', 'X-Content-Type-Options':'nosniff',
  'Referrer-Policy':'no-referrer', 'X-Web-Planning-Response':'1',
};

// The only credential-free cross-origin surface is the published method data.
// Application/project requests continue to use their own ingress and grants.
export async function agenticReviewResponse(request: Request, url: URL, env: Environment): Promise<Response | undefined> {
  if (!url.pathname.startsWith(agenticBase)) return;
  if (url.origin !== env.APP_ORIGIN || url.search) return new Response(null,{status:404,headers});
  const origin = request.headers.get('Origin');
  const crossOrigin = (origin !== null && origin !== url.origin) ||
    ['cross-site','same-site'].includes(request.headers.get('Sec-Fetch-Site') ?? '');
  const artifact = publicAgentArtifact(url.pathname,env);
  const responseHeaders = new Headers(headers);
  if (artifact) {
    if (crossOrigin && ['Cookie','Authorization','x-web-planning-project'].some(h => request.headers.has(h)))
      return new Response(null,{status:403,headers});
    responseHeaders.set('Access-Control-Allow-Origin','*');
    responseHeaders.set('Cross-Origin-Resource-Policy','cross-origin');
    if (request.method === 'OPTIONS') {
      const method = request.headers.get('Access-Control-Request-Method');
      if ((method && !['GET','HEAD'].includes(method)) || request.headers.has('Access-Control-Request-Headers'))
        return new Response(null,{status:403,headers});
      responseHeaders.set('Access-Control-Allow-Methods','GET, HEAD');
      return new Response(null,{status:204,headers:responseHeaders});
    }
  } else {
    if (crossOrigin) return new Response(null,{status:403,headers});
    responseHeaders.set('Cross-Origin-Resource-Policy','same-origin');
    if (url.pathname === '/agentic/inference/v1/chat/completions')
      return agenticInferenceResponse(request,env,reviewInstructions(env));
  }
  const body = artifact ? JSON.stringify(artifact) : url.pathname === '/agentic/penguins.csv' ? csv :
    clientAssets.get(url.pathname.slice(agenticBase.length));
  if (body === undefined) return new Response(null,{status:404,headers});
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    responseHeaders.set('Allow','GET, HEAD');
    return new Response(null,{status:405,headers:responseHeaders});
  }
  responseHeaders.set('Content-Type',artifact ? 'application/json; charset=utf-8' :
    url.pathname.endsWith('.csv') ? 'text/csv; charset=utf-8' : 'text/javascript; charset=utf-8');
  return new Response(request.method === 'HEAD' ? null : body,{headers:responseHeaders});
}
