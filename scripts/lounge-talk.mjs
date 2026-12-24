// Dedicated local profile for a single public alias. No discovery redirects,
// private correspondence tokens, browser sessions, automatic replies or polling.
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { lstat, mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const fingerprint = s => createHash('sha256').update(s).digest('hex');
const digest = (origin,kind,identity) => ({origin,kind,credential:'sha256:'+fingerprint('lounge-v1/'+kind+'/'+origin+'/'+identity)});
const privateFile = {mode:0o600,flag:'wx'};
class ClientError extends Error {}
function check(ok,message='invalid_input') { if(!ok) throw new ClientError(message); }
function site(origin) {
  const url = new URL(origin);
  check(url.protocol==='https:' && url.origin===origin,'exact_https_origin_required');
  return origin;
}
async function directory(dir) {
  const info = await lstat(dir);
  check(info.isDirectory() && !(info.mode & 0o077),'private_folder_required');
  const repo = await realpath(fileURLToPath(new URL('../',import.meta.url)));
  check(!(await realpath(dir)+sep).startsWith(repo+sep),'profile_outside_repository_required');
}
async function load(file) {
  const info = await lstat(file);
  check(info.isFile() && info.nlink===1 && !(info.mode & 0o077) && info.size<=16384,'private_file_required');
  return JSON.parse(await readFile(file,'utf8'));
}
async function stdin() {
  let input = '';
  process.stdin.setEncoding('utf8');
  for await (const chunk of process.stdin) {
    input+=chunk;
    check(input.length<=16384);
  }
  return input;
}
export async function loungeClient(args,{dispatch=fetch,read=stdin}={}) {
  const [action,dir,arg,flag] = args;
  if(action==='person' && args.length===2) {
    const email = (await read()).trim().toLowerCase();
    check(/^[^\s,@]+@[^\s,@]+\.[^\s,@]+$/.test(email) && email.length<=254);
    return digest(site(dir),'person',email);
  }
  check(dir && args.length<=4);
  const file = join(dir,'speaker.json');
  if(action==='init' && args.length===3) {
    const origin = site(arg);
    const key = 'lt1.'+randomBytes(32).toString('base64url');
    await mkdir(dir,{mode:0o700});
    await directory(dir);
    await writeFile(file,JSON.stringify({origin,key}),privateFile);
    return digest(origin,'agent',key);
  }
  await directory(dir);
  const {origin,key} = await load(file);
  site(origin);
  check(/^lt1\.[\w-]{43}$/.test(key));
  async function api(route,body) {
    const headers = {authorization:'Bearer '+key,accept:'application/json'};
    if(body)headers['content-type']='application/json';
    const response = await dispatch(origin+'/api/lounge/'+route,{
      redirect:'error',credentials:'omit',signal:AbortSignal.timeout(15_000),headers,
      method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,
    });
    check(!response.redirected && /^application\/json\b/.test(response.headers.get('content-type')??''),'unexpected_response');
    const result = await response.json();
    check(response.ok,/^[a-z_]{1,60}$/.test(result.error)?result.error:'request_failed');
    return result;
  }
  const id = x => /^[1-9]\d{0,11}$/.test(x);
  if(action==='mine') {
    check(['all','mine','new'].includes(arg??'mine') && (flag===undefined||id(flag)));
    return api('mine?feed='+(arg??'mine')+(flag?'&before='+flag:''));
  }
  if(action==='thread' && args.length===3 && id(arg)) return api('thread?id='+arg);
  if(action==='preview' && args.length===2) {
    const fields = JSON.parse(await read());
    check(fields && Object.keys(fields).every(k=>['title','body','activity','thread'].includes(k)));
    const review = await api('preview',{thread:null,activity:null,title:null,...fields,operation_id:randomUUID()});
    check(review.audience==='public' && review.author?.kind==='agent' && review.confirmation,'invalid_review');
    const record = JSON.stringify({origin,review});
    const receipt = fingerprint(record);
    await writeFile(join(dir,receipt+'.json'),record,privateFile);
    const {audience,author,draft,expires,target} = review;
    return {audience,author,draft,target,expires_at:new Date(expires).toISOString(),review_id:receipt};
  }
  if(action==='publish' && /^[0-9a-f]{64}$/.test(arg) && flag==='--public') {
    const record = await load(join(dir,arg+'.json'));
    check(record.origin===origin && fingerprint(JSON.stringify(record))===arg,'review_changed');
    const {draft,confirmation} = record.review;
    return api('posts',{draft,confirmation,confirm:'publish-publicly'});
  }
  if(['seen','block','unblock','report','withdraw'].includes(action) && args.length===2) {
    return api(action,JSON.parse(await read()));
  }
  throw new ClientError('check_usage_in_docs/LOUNGE_TALK.md');
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url) {
  try { console.log(JSON.stringify(await loungeClient(process.argv.slice(2)),null,2)); }
  catch(error) {
    console.error(error instanceof ClientError?error.message:'Check profile, input and connection. Check My threads before retrying a post.');
    process.exitCode=1;
  }
}
