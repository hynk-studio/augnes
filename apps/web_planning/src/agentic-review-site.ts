import type { Environment } from './access';
import { agenticInferenceJsonMode, agenticInferenceModel } from './agentic-review-inference';

export const studyPath = '/research/palmer-penguins';
export const agenticBase = '/agentic/';
const methodBase = agenticBase + 'methods/';
const studyNetwork = 'augnes_review';
const methodNetwork = 'scope_review';
const followupBase = agenticBase + 'followup/';
const followupNetwork = 'palmer_followup';
const followupInstructions = 'Review only the new claim. Choose the evidence needed by calling website_check_scope once with one operation. ' +
  'Use the previous two pooled fits for an exclusion of missing labels, new pairwise fits for a species mixture, or request data outside the survey. ' +
  'When the tool is no longer offered, return only JSON with a claims array containing one object with id, assessment and evidence. ' +
  'Copy the claim id. Use retain if supported, revise for a counterexample, or unresolved when no observations cover the question. ' +
  'Cite all returned row ids in evidence, an empty array for an unresolved question. Do not change the earlier review.';
export const reviewDiscovery = {
  study: studyPath,
  network: agenticBase + studyNetwork,
  manifest: agenticBase + 'agent-manifest.json',
  review_method: methodBase + methodNetwork,
};

// Only the operator can bind a peer. URLs are data in the manifest and origins
// in the page CSP, so accept an exact logical network URL in both contexts.
function publishedPeer(env: Environment): URL | null {
  if (!env.AGENTIC_REVIEW_PEER_URL) return null;
  try {
    const peer = new URL(env.AGENTIC_REVIEW_PEER_URL);
    const host = new URL(env.APP_ORIGIN);
    const loopback = (url: URL) => url.protocol === 'http:' && ['localhost','127.0.0.1','[::1]'].includes(url.hostname);
    if ((peer.protocol !== 'https:' && !(loopback(peer) && loopback(host))) ||
        peer.username || peer.password || peer.search || peer.hash || peer.href !== env.AGENTIC_REVIEW_PEER_URL ||
        !/^\/(?:[a-zA-Z0-9_-]+\/)*scope_review$/.test(peer.pathname)) return null;
    return peer;
  } catch {
    return null;
  }
}

export function reviewConfiguration(env: Environment) {
  return {peerUrl: publishedPeer(env)?.href ?? null, model: agenticInferenceModel(env)};
}

const evidenceAnswer = 'Return only a JSON object with a claims array. Each item has the keys "id", "assessment" and "evidence". Copy the claim id, choose "retain" or "revise", and cite an array of relevant row ids. ' +
  'For a pooled trend cite both pooled rows when provided. For a claim about every subgroup cite each subgroup, using the same underlying sample. ' +
  'Cite only the supplied measurements. A recommendation requires human review.';
// A caller can hand over a short public request. The reader's local action
// still takes no arguments and always reads the same published CSV.
const readerInput = {type:'object', properties:{request:{type:'string',maxLength:512}}, additionalProperties:false};
const publicComparison = {
  type:'object',
  properties:{
    study:{type:'string'}, source_sha256:{type:'string'},
    claims:{type:'array', items:{type:'object',properties:{id:{type:'string'},text:{type:'string'}},required:['id','text']}},
    rows:{type:'array', items:{type:'object',properties:{
      id:{type:'string'},label:{type:'string'},n:{type:'integer'},slope:{type:'number'},unit:{type:'string'},
    },required:['id','n','slope','unit']}},
  },
  required:['study','source_sha256','claims','rows'],
};

function manifest(env: Environment, method: boolean) {
  const {peerUrl, model} = reviewConfiguration(env);
  const name = method ? methodNetwork : studyNetwork;
  const peer = !method && peerUrl;
  return {
    networks:[{name, front_man:method ? 'reviewer' : 'editor', hocon:'./' + name + '.network.json',
      description:method ? 'Review whether measured comparisons support the scope of a claim.'
        : 'Check a published study and prepare evidence for the next editor.'}],
    llm_router:{base_url:new URL('/agentic/inference/v1',env.APP_ORIGIN).href, mock:false, publisher_funded:Boolean(model),
      ...(!method && !model ? {byok_router:'https://api.otari.ai/api/v1'} : {}),
      ...(agenticInferenceJsonMode(env) ? {response_formats:['json_object']} : {})},
    allowed_peers:peer ? [new URL(peer).origin] : [],
    peer_policy:{mode:'closed',deny_origins:[]},
    ...(method ? {} : {actions:{version:1,module:'./site-actions.js',agentTools:['read_fits']}}),
  };
}

function graph(env: Environment, method: boolean) {
  const {peerUrl, model} = reviewConfiguration(env);
  const settings = model ? {llm_config:{model_name:model}} : {};
  if (method) return {
    metadata:{description:'Review the scope of claims against a supplied public comparison.'},
    ...settings,
    tools:[{name:'reviewer',function:{description:'Return a claim assessment with evidence references.',parameters:publicComparison},
      instructions:evidenceAnswer,tools:[]}],
  };
  return {
    metadata:{description:'Reread measured evidence and prepare a version-bound review.'},
    ...settings,
    tools:[
      {name:'editor', function:{description:'Review a draft against the study observations.', parameters:{type:'object'}},
        instructions:'When evidence_reader is offered, call it once with exactly {} as its arguments. The reader already has the study context. ' +
          (peerUrl ? 'When scope_review is offered, call it once with {"input":"Review the measured comparison."}. The peer receives the verified measurements. If it is declined or unavailable report that outcome. ' : '') +
          'When no tools are offered, assess each supplied claim using the measured rows. Return exactly one judgment for every claim id. ' +
          evidenceAnswer,
        tools:peerUrl ? ['evidence_reader',peerUrl] : ['evidence_reader']},
      {name:'evidence_reader',function:{description:'Measure the published Palmer data. A short public request is optional.',parameters:readerInput},
        instructions:'Call website_read_fits once with exactly {} as its arguments. Its verified rows and claim IDs are the reader result. Report a read failure honestly.',
        tools:['website_read_fits']},
      {name:'website_read_fits',toolbox:'website_read_fits'},
    ],
  };
}

// A second base exports the method by itself. Independent callers load a
// data-only graph without importing the study UI or its local action module.
export function publicAgentArtifact(path: string, env: Environment): object | undefined {
  if (!path.startsWith(agenticBase)) return;
  if (path.startsWith(followupBase)) {
    const file = path.slice(followupBase.length);
    if (file === 'agent-manifest.json') return {
      networks:[{name:followupNetwork,front_man:'successor',hocon:'./palmer_followup.network.json',
        description:'Check whether an earlier Palmer result applies to a new question.'}],
      llm_router:manifest(env,false).llm_router, allowed_peers:[],peer_policy:{mode:'closed',deny_origins:[]},
      actions:{version:1,module:'./site-actions.js',agentTools:['check_scope']},
    };
    if (file === 'links.json') return {version:1,networks:{[followupNetwork]:{}}};
    if (file !== followupNetwork && file !== followupNetwork + '.network.json') return;
    const model = agenticInferenceModel(env);
    return {
      ...(model ? {llm_config:{model_name:model}} : {}),
      tools:[
        {name:'successor',function:{description:'Test a new claim against the inherited evidence.',parameters:{type:'object'}},
          instructions:followupInstructions,max_steps:2,tools:['website_check_scope']},
        {name:'website_check_scope',toolbox:'website_check_scope'},
      ],
    };
  }
  const method = path.startsWith(methodBase);
  const base = method ? methodBase : agenticBase;
  const file = path.slice(base.length);
  if (file === 'agent-manifest.json') return manifest(env,method);
  const name = method ? methodNetwork : studyNetwork;
  if (file === name || file === name + '.network.json') return graph(env,method);
  if (file === 'links.json') {
    const peer = !method && publishedPeer(env);
    return {version:1, networks:{[name]:peer ? {[methodNetwork]:peer.href} : {}}};
  }
}

export function reviewInstructions(env: Environment) {
  const agents = [...graph(env,false).tools, ...graph(env,true).tools];
  return [followupInstructions, ...agents.flatMap(agent => agent.instructions ? [agent.instructions] : [])];
}
