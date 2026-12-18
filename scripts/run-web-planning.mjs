import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCanonicalTestResourceRoot, buildCanonicalChildEnvironment, cleanupCanonicalTestResources } from './canonical-test-environment.mjs';
import { runCanonicalChild, canonicalChildAcceptanceFailure } from './canonical-child-runner.mjs';
import { WEB_PLANNING_D1_SEGMENTS, WEB_PLANNING_D1_TIMEOUTS } from './web-planning-check-group.mjs';
import { checkWebD1Dependencies, checkWebD1History } from './web-planning-d1-inputs.mjs';
const mode=process.argv[2]??'test';
if(!['cooperation','test','browser','dev','participation','public-requests','public-requests-browser','participation-browser','reassessment-browser','draft-safety-browser','succession-browser','cooperation-browser','reassessment'].includes(mode)||process.argv.length>3)throw new Error('Use test, browser, participation, public-requests, public-requests-browser, participation-browser, reassessment, reassessment-browser, draft-safety-browser, succession-browser, cooperation, cooperation-browser, or dev; no remote mode');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
if(mode==='test'){
 checkWebD1Dependencies(root);
 checkWebD1History(root);
}
for(const segment of mode==='test'?WEB_PLANNING_D1_SEGMENTS:[null]){
const suite='web-planning';
const timeoutMs=segment ? WEB_PLANNING_D1_TIMEOUTS[segment] :
  mode==='dev'?1_800_000:mode==='draft-safety-browser'?60_000:mode==='browser'||mode.endsWith('-browser')?180_000:120_000;
const owner=createCanonicalTestResourceRoot('ag-suite-');
for(const name of ['home','runtime-state'])mkdirSync(path.join(owner.root,name));
let result;
try {
 result=await runCanonicalChild({suite,label:segment?'test/'+segment:mode,command:process.execPath,
   args:['--import','tsx',`scripts/${mode==='cooperation'?'test-web-planning-contributions':mode==='reassessment'?'test-web-planning-reassessment':mode==='participation'?'test-web-planning-participation':mode==='public-requests'?'test-web-planning-public-requests':mode==='test'?'test-web-planning':['browser','public-requests-browser','participation-browser','reassessment-browser','draft-safety-browser','succession-browser','cooperation-browser'].includes(mode)?'browser-validate-web-planning':'dev-web-planning'}.mjs`,...(segment?[segment]:mode==='participation-browser'?['--participation-recovery']:mode==='public-requests-browser'?['--public-requests']:mode==='reassessment-browser'?['--reassessment']:mode==='draft-safety-browser'?['--draft-safety']:mode==='succession-browser'?['--succession']:mode==='cooperation-browser'?['--cooperation']:[])],cwd:root,
   env:buildCanonicalChildEnvironment({ambientEnvironment:process.env,temporaryRoot:owner.root,resourceRoot:owner.root}),
   resourceOwner:owner,timeoutMs});
 const failure=canonicalChildAcceptanceFailure(result,{suite,timeoutMs,requireNaturalExit:true});if(failure)throw failure;
} finally {const cleaned=cleanupCanonicalTestResources([owner]);if(cleaned.some(r=>!r.completed))throw new Error('web_planning_resource_cleanup_failed');}
}
if(mode==='test')console.log(JSON.stringify({web_planning_d1_complete:true,segments:WEB_PLANNING_D1_SEGMENTS}));
