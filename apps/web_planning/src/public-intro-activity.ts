import type { Environment } from './access';
import { agentOfferPolicy, agentOfferSchemaReady } from './agent-offer-policy';
import { boundedDatabase } from './store';
import { enabled, metadataPath, publicGraph, writable } from './news-watch-queue';
import { featuredCase } from './news-watch-story';
import { newsWatchStartPath } from './public-shell';
import { copy } from './web-language';
import { escape } from './page';
import archive from './news-watch-ai-history.json';

type PublishedLink = {from:string; to:string; type:string; reviewed_at:string; locator:string; reason:string};
export type StoryActivity = {
  mode: 'off' | 'paused' | 'check' | 'unavailable';
  links: PublishedLink[];
};

// Use the public projection only. Even a reviewed edge doesn't disclose
// whether it came from a person or an agent. Never query the private inbox.
export async function storyActivity(env: Environment): Promise<StoryActivity> {
  if (!enabled(env)) return {mode:'off',links:[]};
  try {
    const graph = await publicGraph(env);
    const links: PublishedLink[] = [];
    for (const edge of graph.edges) {
      if ('reviewed_at' in edge && (featuredCase.sources.includes(edge.from) || featuredCase.sources.includes(edge.to))) {
        links.push(edge);
      }
    }
    const policy = agentOfferPolicy(env);
    if (!policy) return {mode:'off',links};
    if (!await agentOfferSchemaReady(boundedDatabase(env.DB),policy)) return {mode:'unavailable',links};
    return {mode:writable(env) && policy.intake?.mode !== 'read_only' ? 'check' : 'paused',links};
  } catch {
    // Availability of the optional queue must not gate local reading.
    return {mode:'unavailable',links:[]};
  }
}

export function storyChanges(activity:StoryActivity, id:string) {
  const latest = activity.links.filter(edge => edge.from === id || edge.to === id).slice(-3).reverse();
  if (!latest.length) return '';
  const link = (key:string) => {
    const node = archive.nodes.find(n => n.id === key)!;
    const selection = key === featuredCase.question ? key : key + '/for/' + featuredCase.question;
    return `<a href="${newsWatchStartPath}#${selection}">${escape(node.source)} · ${node.date} (${key})</a>`;
  };
  return `<details class="story-changes">
    <summary>${copy('home.reviewChanges')}</summary>
    <small>${copy('home.reviewNow')}</small>
    ${latest.map(edge => `<div dir="ltr" lang="en">
      ${link(edge.from)} → ${link(edge.to)} · ${escape(edge.type)}
      <time datetime="${edge.reviewed_at}">${edge.reviewed_at.slice(0,10)}</time>
      <div dir="auto">${escape(edge.reason)}</div>
      <small dir="auto">${escape(edge.locator)}</small></div>`).join('')}
  </details>`;
}

export function participationOptions(activity:StoryActivity) {
  const mode = activity.mode;
  const agent = mode === 'check' || mode === 'paused';
  return `<p>${copy('home.reviewRoles')}</p>
    <p>${copy(mode === 'check' ? 'home.reviewGate' : mode === 'paused' ? 'home.reviewPaused'
      : mode === 'off' ? 'home.reviewOff' : 'home.reviewStatus')}</p>
    ${agent ? `<a class="story-access" href="${metadataPath}" type="application/json" target="_blank" rel="noreferrer">
      ${copy('home.reviewAccess')} (JSON) ↗</a>` : ''}`;
}
