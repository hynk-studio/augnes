import { build } from 'esbuild';
import { generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
import { webRoot } from './build-web-planning.mjs';

// Exercise the real route handlers, cookies and JWT verifier. Only the outer
// browser identity, D1 statement adapter and issuer's JWKS are fixtures.
async function application() {
  const temp=await mkdtemp(path.join(process.env.AUGNES_CANONICAL_TEMP_ROOT || tmpdir(),'news-inbox-'));
  try {
    const outfile=path.join(temp,'routes.mjs');
    await build({stdin:{resolveDir:path.join(webRoot,'src'),loader:'ts',contents:[
      "export {handle} from './handler';",
      "export {researchResponse} from './project-directory-http';",
      "export {newsWatchAgentResponse} from './news-watch-agent';",
      "export {agentApplicantKey} from './agent-offer-policy';",
      "export {hash} from './contract';",
      "export {edition} from './news-watch-queue';",
      "export {storyActivity} from './public-intro-activity';",
      "export {featuredStory} from './public-intro-story';",
    ].join('\n')},outfile,bundle:true,format:'esm',platform:'browser',target:'es2022',
      loader:{'.txt':'text'},external:['node:buffer','node:crypto']});
    return await import(pathToFileURL(outfile).href);
  } finally { await rm(temp,{recursive:true,force:true}); }
}

function database(sql) {
  function statement(query,args=[]) {
    const run=()=>sql.prepare(query);
    return {
      bind:(...values)=>statement(query,values),
      first:async()=>run().get(...args)??null,
      all:async()=>({results:run().all(...args)}),
      run:async()=>({meta:run().run(...args)}),
    };
  }
  return {prepare:statement};
}
const origin='https://news.example.test',issuer='https://issuer.example.test';
const publisher='https://publisher.example.test';
const route='/api/agent-news-watch', inbox='/news-watch/inbox';
const readScope='augnes:news-watch', reviewScope='augnes:news-watch-review';
export async function newsFixture(file=':memory:') {
  const app=await application();
  const sql=new DatabaseSync(file);
  try {
    const root=path.join(webRoot,'drizzle');
    const journal=JSON.parse(await readFile(path.join(root,'meta','_journal.json'),'utf8'));
    if (!sql.prepare("SELECT name FROM sqlite_master WHERE name='web_planning_news_link'").get())
      for (const {tag} of journal.entries) sql.exec(await readFile(path.join(root,tag+'.sql'),'utf8'));
    const env={
      APP_ORIGIN:origin,PUBLIC_RECIPIENT_ORIGIN:origin,PUBLIC_PROJECT_REQUEST_ORIGIN:origin,
      WORKSPACE_ID:'f071b595-0602-4478-944b-9f94e77f6a17',PROJECT_ID:randomUUID(),AUTHOR_REF:randomUUID(),
      OWNER_EMAIL:'publisher@example.test',REQUEST_SECRET:randomUUID(),DB:database(sql),
      NEWS_WATCH_INBOX:'review-v1',WORKOS_AGENT_ISSUER:issuer,
      PROJECT_ENTRY_MODE:'admitted-private-v1',PUBLIC_SUCCESSION_MODE:'verified-email-home-v1',
      PUBLIC_BETA_MODE:'capped-email-v1',PARTICIPATION_MODE:'verified-recipient-v1',
      REQUEST_APPLICATION_MODE:'verified-email-applicant-v1',PUBLIC_REQUEST_MODE:'selected-public-request-v1',
      BETA_AGENT_INTAKE:JSON.stringify({mode:'open',publications:[],max_participants:10,
        daily_calls:800,daily_calls_per_participant:200,suspended:[]}),
      NEWS_WATCH_REVIEWERS:'2'.repeat(32)+','+app.hash('editor@example.test')
    };
    const users=['writer','editor','outsider'];
    for (const [i,name] of users.entries())
      sql.prepare('INSERT OR IGNORE INTO web_planning_agent_connection(workspace_id,connection_key,participant_id) VALUES(?,?,?)')
        .run(env.WORKSPACE_ID,app.agentApplicantKey(issuer,'agent_reg_'+name),String(i+1).repeat(32));
    const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});
    const jwk={...publicKey.export({format:'jwk'}),kid:'fixture',alg:'RS256'};
    const b64=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
    async function agent(name,input,search='',claims={}) {
      const now=Math.floor(Date.now()/1000);
      const payload={iss:issuer,sub:'agent_reg_'+name,aud:origin+route,iat:now,exp:now+120,
        scope:readScope+' '+reviewScope,jti:randomUUID(),...claims};
      const unsigned=b64({alg:'RS256',kid:jwk.kid})+'.'+b64(payload);
      const jwt=unsigned+'.'+sign('RSA-SHA256',Buffer.from(unsigned),privateKey).toString('base64url');
      const url=new URL(route+search,origin);
      const request=new Request(url,{method:input?'POST':'GET',headers:{Authorization:'Bearer '+jwt,
        'Content-Type':'application/json'},body:input?typeof input==='string'?input:JSON.stringify(input):undefined});
      const original=globalThis.fetch;
      globalThis.fetch=async address=>{
        if (String(address)!==issuer+'/oauth2/jwks') throw Error('unexpected external request');
        return Response.json({keys:[jwk]});
      };
      try {return await app.newsWatchAgentResponse(request,env,url);}
      finally {globalThis.fetch=original;}
    }
    const visit=async (path,init={})=>{
      const url=new URL(path,origin);
      const req=new Request(url,init);
      return await app.newsWatchAgentResponse(req,env,url) ??
        await app.researchResponse(req,url,env,{canSignIn:()=>true});
    };
    function browser(login,owner=false) {
      const site=owner?publisher:origin;
      const principal={ingress:owner?'cloudflare-access':'public-recipient',login};
      let cookie='',token='';
      return async (input,search='',options={})=>{
        const url=new URL((options.path||inbox+'.json')+search,site);
        const headers=new Headers({cookie});
        if(input) {
          headers.set('Content-Type','application/json');
          headers.set('Origin',options.origin??site);
          headers.set('X-CSRF-Token',options.token??token);
        }
        const req=new Request(url,{method:input?'POST':'GET',headers,body:input?JSON.stringify(input):undefined});
        const res=await app.handle(req,{...env,APP_ORIGIN:site},principal);
        if (res.ok && res.headers.has('set-cookie') && url.pathname===inbox+'.json') {
          cookie=res.headers.get('set-cookie').split(';')[0];
          token=(await res.clone().json()).csrf;
        }
        return res;
      };
    }
    const story=async()=>app.featuredStory('/explore',await app.storyActivity(env));
    return {env,edition:app.edition,visit,agent,browser,story,sql,close:()=>sql.close()};
  } catch(error) {sql.close(); throw error;}
}
