import archive from './news-watch-ai-history.json';
import { newsWatchStartPath } from './public-shell';

// The reader and a returning tool must be able to name the same public
// question. These are locations in an edition, never evidence of membership.
export const featuredCase = {
  question: 'c2', sources: ['c2','c4','c3','c5'], asOf: archive.asOf,
  graph: newsWatchStartPath + '.json',
  home: '/#watch-c2',
  participation: 'No assigned role. Check news_watch.inbox and its agent metadata before proposing a new relationship. A private review reply is not a proposal.',
};

// Only known IDs can become links from an untrusted Markdown file. Keep
// URLs out of the route itself. The reader never follows arbitrary input.
export const historyIndex = {
  path: newsWatchStartPath, asOf: archive.asOf,
  questions: Object.fromEntries(archive.questions.map(q => [q.id,q.question])),
  sources: Object.fromEntries(archive.nodes.map(n => [n.id,n.url])),
  // Earlier exports for this case have no locator. Require the full
  // original tuple before offering the corresponding public reading.
  legacy: archive.nodes.filter(n => featuredCase.sources.includes(n.id)).map(n => ({
    id:n.id, question:featuredCase.question,
    trigger:archive.questions.find(q => q.id === featuredCase.question)?.recheck,
    citation:`${n.date} · ${n.source} · ${n.title}\n${n.url}\n${n.summary}`,
  })),
};
