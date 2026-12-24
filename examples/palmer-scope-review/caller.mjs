// SPDX-License-Identifier: MPL-2.0
// A small host for one resolved, tool-free network. No application imports.
import bundled from './scope_review.network.json' with {type:'json'};
import sample from './sample.json' with {type:'json'};

export const methodURL = 'https://augnes.com/agentic/methods/scope_review';
const folder = new URL('./',methodURL);
const files = ['agent-manifest.json','scope_review.network.json','links.json'];
const isRecord = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const hasFields = (v,fields) => isRecord(v) && fields.length === Object.keys(v).length &&
  fields.every(name => Object.hasOwn(v,name));

function same(value,expected) {
  if (value === expected) return true;
  if (Array.isArray(expected)) return Array.isArray(value) && value.length === expected.length &&
    expected.every((item,i) => same(value[i],item));
  return isRecord(expected) && hasFields(value,Object.keys(expected)) &&
    Object.keys(expected).every(key => same(value[key],expected[key]));
}

async function readFile(name,signal) {
  const response = await fetch(new URL(name,folder),{
    signal,credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',
    headers:{Accept:'application/json'},
  });
  if (!response.ok || !/^application\/json\b/i.test(response.headers.get('content-type') ?? '') || !response.body)
    throw new Error('Could not read the public method.');
  const reader = response.body.getReader();
  const bytes = new Uint8Array(32 * 1024);
  let offset = 0;
  try {
    for (;;) {
      const {value,done} = await reader.read();
      if (done) break;
      if (value.length > bytes.length - offset) throw new Error('Method file exceeds 32 KiB.');
      bytes.set(value,offset);
      offset += value.length;
    }
  } finally {
    await reader.cancel();
  }
  const raw = bytes.subarray(0,offset);
  return {raw,data:JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw))};
}

async function loadMethod(approveContact) {
  if (approveContact === undefined)
    return {source:'bundled',graph:bundled,raw:new TextEncoder().encode(JSON.stringify(bundled))};
  if (await approveContact(files.map(name => new URL(name,folder).href)) !== true)
    throw new Error('Contact declined. No request sent.');
  const signal = AbortSignal.timeout(10000);
  const {data:manifest} = await readFile(files[0],signal);
  const entry = manifest?.networks?.[0];
  if (!Array.isArray(manifest?.networks) || manifest.networks.length !== 1 ||
      entry?.name !== 'scope_review' || entry.front_man !== 'reviewer' || entry.hocon !== './' + files[1] ||
      manifest.actions || manifest.coded_tools || !same(manifest.allowed_peers,[]) || manifest.peer_policy?.mode !== 'closed')
    throw new Error('The published reviewer binding has changed.');
  // Only the caller may supply a model. Ignore the publisher's model name and router.
  const {data:graph,raw} = await readFile(files[1],signal);
  const {data:links} = await readFile(files[2],signal);
  if (!same(links,{version:1,networks:{scope_review:{}}}) || !isRecord(graph) ||
      !same(graph.tools,bundled.tools) || !same(graph.metadata,bundled.metadata) ||
      Object.keys(graph).some(k => !['tools','metadata','llm_config'].includes(k)))
    throw new Error('The published method differs from the reviewed edition.');
  return {source:methodURL,graph,raw};
}

// The prompts and the expected evidence stay separate. The agent sees only
// this public packet. No imported review or project data enters the request.
export async function prepareReview({approveContact} = {}) {
  const {source,graph,raw} = await loadMethod(approveContact);
  const digest = await crypto.subtle.digest('SHA-256',raw);
  const method_revision = Array.from(new Uint8Array(digest),b => b.toString(16).padStart(2,'0')).join('');
  const messages = [
    {role:'system',content:graph.tools[0].instructions},
    {role:'user',content:JSON.stringify(sample)},
  ];
  return {source,method_revision,messages};
}

// Independent, deterministic checks for the two specific negative-slope
// claims in sample.json. The original estimates are inputs, not refitted here.
export function localReview() {
  const [all,recorded,...groups] = sample.rows;
  const assess = (claim,rows) => ({
    id:claim.id,assessment:rows.every(row => row.slope < 0) ? 'retain' : 'revise',
    evidence:rows.map(row => row.id),
  });
  return {claims:[assess(sample.claims[0],[all,recorded]),assess(sample.claims[1],groups)]};
}

export function checkAnswer(answer) {
  const value = typeof answer === 'string' ? JSON.parse(answer) : answer;
  const expected = localReview();
  if (!hasFields(value,['claims']) || !Array.isArray(value.claims) || value.claims.length !== expected.claims.length)
    throw new Error('Return exactly two claims.');
  for (const claim of expected.claims) {
    const found = value.claims.find(item => item?.id === claim.id);
    if (!hasFields(found,['id','assessment','evidence']) || found.assessment !== claim.assessment)
      throw new Error('Check the judgment for ' + claim.id + '.');
    if (!Array.isArray(found.evidence) || found.evidence.length !== claim.evidence.length ||
        !claim.evidence.every(id => found.evidence.includes(id)))
      throw new Error('Check the cited rows for ' + claim.id + '.');
  }
  return expected;
}

// complete(messages) belongs to the calling site and returns the answer JSON.
// Supplying a callback is a separate choice from fetching the public definition.
export async function runScopeReview({complete,approveContact} = {}) {
  if (typeof complete !== 'function') throw new Error('Supply a reviewer.');
  const {source,method_revision,messages} = await prepareReview({approveContact});
  const proposal = checkAnswer(await complete(messages));
  return {source,method_revision,proposal};
}
