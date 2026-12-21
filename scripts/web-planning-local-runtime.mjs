import { createRequire } from "node:module";
import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash, randomUUID } from "node:crypto";
import path from "node:path";
import net from "node:net";
import http from "node:http";
import https from "node:https";
import { bundleWebPlanning, webRoot } from "./build-web-planning.mjs";
import { runCanonicalChild, canonicalChildAcceptanceFailure } from './canonical-child-runner.mjs';
const localRequire=createRequire(path.join(webRoot,"package.json"));
const runtimeEntry=localRequire.resolve("miniflare");
if(!runtimeEntry.startsWith(path.join(webRoot,"node_modules")+path.sep))throw new Error("web_planning_local_dependencies_not_installed");
const { Miniflare, Log, LogLevel, CoreHeaders }=localRequire("miniflare");
const { drizzle }=localRequire('drizzle-orm/d1');
const { migrate }=localRequire('drizzle-orm/d1/migrator');
const workerConfig=JSON.parse(await readFile(path.join(webRoot,'wrangler.json'),'utf8'));
const directConfig=JSON.parse(await readFile(path.join(webRoot,'wrangler.cloudflare.json'),'utf8'));
const wranglerRequire=createRequire(localRequire.resolve('wrangler'));
export const accessSimulation={aud:'a'.repeat(64),identity:{email:'synthetic-owner@example.test'}};
export const fixtureScope={workspace_id:'155448c4-983f-4e32-83c5-6d340db5d4fd',project_id:'bb63e047-9125-43c0-88cd-79f6b212b2ad',author_ref:'e89e1ee0-d67c-40a9-bb0c-661a86965452'};
// Run a real historical binary against the migrations it actually admitted.
export async function migrationPrefix(root,last) {
  const folder=path.join(root,'migrations-through-'+last),src=path.join(webRoot,'drizzle');
  await mkdir(path.join(folder,'meta'),{recursive:true});
  const journal=JSON.parse(await readFile(path.join(src,'meta/_journal.json'),'utf8'));
  journal.entries=journal.entries.slice(0,last+1);
  for(const {tag} of journal.entries)await cp(path.join(src,tag+'.sql'),path.join(folder,tag+'.sql'));
  await writeFile(path.join(folder,'meta/_journal.json'),JSON.stringify(journal));
  return folder;
}
export async function availablePort(){const server=net.createServer();await new Promise((ok,no)=>{server.once('error',no);server.listen(0,'127.0.0.1',ok);});const port=server.address().port;await new Promise(ok=>server.close(ok));return port;}
// Miniflare's Fetch helpers overwrite Sec-Fetch-Mode with "cors". Use its
// exported local-dispatch URL header over raw loopback HTTP for navigation
// fixtures. This is test ingress only; the production Worker never reads it.
export async function dispatchNavigation(server,url,init={}) {
  const target=new URL(url),local=new URL(server.origin);
  if(local.hostname!=='127.0.0.1' || !['http:','https:'].includes(local.protocol))throw new Error('local_dispatch_only');
  const headers=Object.fromEntries(new Headers(init.headers));
  headers[CoreHeaders.ORIGINAL_URL]=target.href;
  return new Promise((resolve,reject)=>{
    const req=(local.protocol==='https:'?https:http).request(new URL(target.pathname+target.search,local),{method:init.method??'GET',headers,agent:false,rejectUnauthorized:false},res=>{
      const chunks=[];res.on('error',reject);res.on('data',chunk=>chunks.push(chunk));
      res.on('end',()=>resolve(new Response(Buffer.concat(chunks),{status:res.statusCode,headers:res.headers})));
    });
    req.setTimeout(10000,()=>req.destroy(new Error('local_dispatch_timeout')));
    req.on('error',reject);req.end(init.body);
  });
}
// A declared-size refusal must arrive before upload is necessary. Sending the
// oversized body concurrently makes Undici's upload error race its response
// reader when workerd closes an unread request. Keep this a real HTTP exchange:
// send headers only, require the complete response, then settle the socket.
export async function dispatchRequestHeaders(server,url,init={}) {
  const target=new URL(url),local=new URL(server.origin);
  if(local.hostname!=='127.0.0.1' || !['http:','https:'].includes(local.protocol) || init.body!==undefined)
    throw new Error('local_headers_dispatch_only');
  const headers=Object.fromEntries(new Headers(init.headers));
  headers[CoreHeaders.ORIGINAL_URL]=target.href;
  return new Promise((resolve,reject)=>{
    let response,error,size=0;const chunks=[];
    const fail=e=>{error??=e;req.destroy();};
    const req=(local.protocol==='https:'?https:http).request(new URL(target.pathname+target.search,local),{method:init.method??'POST',headers,agent:false,rejectUnauthorized:false},res=>{
      res.on('error',fail);
      res.on('aborted',()=>fail(new Error('local_dispatch_response_aborted')));
      res.on('data',chunk=>{size+=chunk.length;if(size>4096)fail(new Error('local_dispatch_response_too_large'));else chunks.push(chunk);});
      res.on('end',()=>{
        if(!res.complete){fail(new Error('local_dispatch_response_incomplete'));return;}
        try{response=new Response(Buffer.concat(chunks),{status:res.statusCode,headers:res.headers});}
        catch(e){fail(e);return;}
        req.destroy();
      });
    });
    const timer=setTimeout(()=>fail(new Error('local_dispatch_timeout')),10000);
    req.on('error',fail);
    req.on('close',()=>{clearTimeout(timer);if(error)reject(error);else if(response)resolve(response);else reject(new Error('local_dispatch_response_incomplete'));});
    req.flushHeaders();
  });
}
// Wrangler owns direct D1's schema and ledger. Return only after its local
// child has settled so the Worker can safely open this same physical store.
export async function applyDirectLocalMigrations({ root, runtimeConfig, migrationsFolder }) {
  const owned = process.env.AUGNES_CANONICAL_TEMP_ROOT;
  if (!owned || !path.resolve(root).startsWith(path.resolve(owned) + path.sep)) {
    throw new Error('owned_direct_runtime_required');
  }
  await mkdir(root, { recursive: true });
  const config = path.join(root, 'wrangler.local.json');
  const databases = runtimeConfig.d1_databases.map(db => ({ ...db, migrations_dir: migrationsFolder }));
  await writeFile(config, JSON.stringify({ ...runtimeConfig, d1_databases: databases }));
  // A nonempty local Wrangler upgrade through 0028 took 43.53 s on Linux.
  const suite = 'web-planning', timeoutMs = 90_000;
  const migrated = await runCanonicalChild({
    suite, label: 'direct-local-migrations', command: process.execPath,
    args: [
      path.join(path.dirname(localRequire.resolve('wrangler/package.json')), 'bin/wrangler.js'),
      'd1', 'migrations', 'apply', 'DB', '--local', '--config', config, '--persist-to', path.join(root, 'state'),
    ],
    cwd: webRoot,
    env: { ...process.env, WRANGLER_SEND_METRICS: 'false', WRANGLER_WRITE_LOGS: 'false',
      CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV: 'false', CLOUDFLARE_CF_FETCH_ENABLED: 'false' },
    timeoutMs,
  });
  const failure = canonicalChildAcceptanceFailure(migrated, { suite, timeoutMs, requireNaturalExit: true });
  if (failure) throw failure;
}

export async function startLocal({root,port,production=false,direct=false,access=accessSimulation,bindings={},code,initialize=true,seedMapping=!direct,
  migrationsFolder=path.join(webRoot,'drizzle'),runtimeConfig=direct?directConfig:workerConfig,handleStructuredLogs}={}) {
  port??=await availablePort();const origin=`${direct?'https':'http'}://127.0.0.1:${port}`;
  const env={APP_ORIGIN:origin,OWNER_EMAIL:'synthetic-owner@example.test',WORKSPACE_ID:fixtureScope.workspace_id,PROJECT_ID:fixtureScope.project_id,AUTHOR_REF:fixtureScope.author_ref,
    REQUEST_SECRET:randomUUID()+randomUUID(),...(direct?{ACCESS_AUDIENCE:accessSimulation.aud}:{LOCAL_SESSION:randomUUID(),LOCAL_LOGIN:'synthetic-owner@example.test'}),RECONSTRUCTION_MODE:'quiesced-empty-store',...bindings};
  const built=code??(await bundleWebPlanning(direct?path.join(webRoot,'src/cloudflare-worker.ts'):production?undefined:path.resolve(webRoot,'../../scripts/web-planning-local-ingress.ts'))).code;
  if (direct && initialize) await applyDirectLocalMigrations({ root, runtimeConfig, migrationsFolder });
  let externalRequests=0;
  const Runtime=direct?wranglerRequire('miniflare').Miniflare:Miniflare;
  // Use Miniflare's offline Request.cf fixture, including on setOptions().
  // The default can fetch cf.json outside the Worker's outboundService.
  let runtimeOptions={cf:false,modules:true,script:built,compatibilityDate:runtimeConfig.compatibility_date,compatibilityFlags:runtimeConfig.compatibility_flags,
    host:'127.0.0.1',port,...(direct?{https:true,access:access??undefined}:{}),bindings:env,
    d1Databases:{DB:direct?runtimeConfig.d1_databases[0].database_id:'web-planning-local-only'},...(direct?{resourcePersistencePath:path.join(root,'state/v3')}:{d1Persist:path.join(root,'d1')}),
    log:direct?new (wranglerRequire('miniflare').Log)(LogLevel.NONE):new Log(LogLevel.NONE),handleStructuredLogs,outboundService:()=>{externalRequests++;return new Response('External network forbidden',{status:403});}};
  const convert=options=>direct?wranglerRequire('miniflare').convertV4MiniflareOptions(options):options;
  const mf=new Runtime(convert(runtimeOptions));
  try {
    await mf.ready;let db=await mf.getD1Database('DB');
    if(initialize&&!direct){
      const exists=await db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='web_planning_schema'").first();
      await migrate(drizzle(db),{migrationsFolder});
      if(!exists) {
        if(seedMapping)await db.prepare('INSERT INTO web_planning_workspace(singleton,workspace_id,project_id,author_ref,owner_login_hash) VALUES (1,?,?,?,?)')
          .bind(env.WORKSPACE_ID,env.PROJECT_ID,env.AUTHOR_REF,'sha256:'+createHash('sha256').update(env.OWNER_EMAIL.toLowerCase()).digest('hex')).run();
      }
    }
    return {mf,get db(){return db;},origin,env,code:built,externalRequests:()=>externalRequests,
      async setOptions(overrides){runtimeOptions={...runtimeOptions,...overrides};await mf.setOptions(convert(runtimeOptions));db=await mf.getD1Database('DB');},async close(){await mf.dispose();
      const closed=await new Promise(resolve=>{const c=net.connect(port,'127.0.0.1');c.once('connect',()=>{c.destroy();resolve(false);});c.once('error',()=>resolve(true));});
      if(!closed)throw new Error('web_planning_listener_residue');if(externalRequests)throw new Error('web_planning_external_request');}};
  } catch(e){await mf.dispose();throw e;}
}
