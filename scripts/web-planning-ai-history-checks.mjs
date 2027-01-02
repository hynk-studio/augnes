import assert from 'node:assert/strict';

// Exercise discovery and the published responses, including the handoff to
// the existing local-only editor. These checks make no requests to publishers.
export async function checkAIHistory(visit, news) {
  const {html, json, schema} = news.ai_history;
  assert.equal(schema, 'augnes.news-watch.ai-history.v1');
  assert.equal(news.start_url, html);
  assert.equal(news.html, '/news-watch/first-edition');
  const page = await visit(html);
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-security-policy'), /script-src 'self'; style-src 'self'/);
  assert(page.headers.get('link').includes('<' + json + '>'));
  const body = await page.text();
  assert(body.includes('id="nw-web" aria-pressed="true"'));
  assert(body.includes('id="nw-list" aria-pressed="false"'));
  assert(body.includes('id="nw-graph"'));
  assert(body.includes('id="nw-fallback"'));
  const data = await visit(json);
  assert.match(data.headers.get('content-type'), /^application\/json/);
  const graph = await data.json();
  assert.equal(graph.schema, schema);
  assert.equal(graph.proposal.schema, news.ai_history.proposal);
  assert.equal(graph.proposal.status, 'pending');
  assert.deepEqual(Object.keys(graph.proposal.fields).sort(),
    ['asOf', 'from', 'locator', 'reason', 'schema', 'source', 'status', 'to', 'type']);
  const embedded = body.match(/<script id="nw-data" type="application\/json">([^<]+)<\/script>/);
  assert.deepEqual(JSON.parse(embedded[1]), graph, 'reader and agent share one snapshot');
  const {nodes, edges, overlap, topics, questions} = graph;
  const records = new Map(nodes.map(n => [n.id, n]));
  assert.equal(records.size, nodes.length);
  assert.deepEqual([nodes.length, edges.length, overlap.length], [184,258,14]);
  const pairs = new Set();
  for (const [i,n] of nodes.entries()) {
    assert.match(n.id, /^[a-z][0-9]+$/);
    assert(Object.hasOwn(topics, n.topic));
    assert(n.date <= graph.asOf && (!i || nodes[i-1].date <= n.date));
    assert.equal(new Date(n.date).toISOString().slice(0,10), n.date);
    for (const value of [n.url, n.additionalUrl].filter(Boolean)) {
      const url = new URL(value);
      assert.equal(url.protocol, 'https:');
      assert(!url.username && !url.password);
    }
    assert(n.url && n.title && n.source && n.dateBasis && n.summary);
  }
  for (const {from, to, reason, type} of edges) {
    assert.notEqual(from, to);
    assert(records.get(from).date <= records.get(to).date);
    assert(type && reason.trim());
    pairs.add([from, to].sort().join('/'));
  }
  assert.equal(pairs.size, edges.length);
  assert.equal(edges.filter(e => records.get(e.from).topic !== records.get(e.to).topic).length, 88);
  assert.equal(edges.find(e => e.from === 'w35' && e.to === 'e8').type, 'reference');
  for (const g of overlap) {
    assert(g.claim && g.members.length > 1 && g.members.every(id => records.has(id)));
  }
  assert.deepEqual(overlap.find(g => g.members.includes('c2')).members.sort(), ['c2','c3','c4']);
  assert((await (await visit(news.html)).text()).includes('href="' + html + '"'));
  for (const q of questions) {
    const offer = await visit(news.html + '/from/' + q.id);
    assert.equal(offer.status, 200);
    const example = await offer.text();
    assert(example.includes('href="' + html + '#' + q.id + '"'));
    assert(example.includes('data-question="' + q.question + '"'));
    assert(example.includes(records.get(q.id).url));
    assert(example.includes('data-trigger="' + q.recheck + '"'));
    assert(example.includes('id="draft-example" hidden'));
  }
  const original = questions.find(q => q.id === 'c2');
  // e1 has its own question. Returning to it must not replace c2's.
  for (const id of ['c5','e1']) {
    const pair = id + '/for/c2';
    const continued = await (await visit(news.html + '/from/' + pair)).text();
    assert(continued.includes('data-question="' + original.question + '"'));
    assert(continued.includes('data-trigger="' + original.recheck + '"'));
    assert(continued.includes('href="' + html + '#' + pair + '"'), 'return to source and question ' + pair);
    assert(continued.includes('href="' + records.get(id).url + '" target="_blank" rel="noreferrer"'));
  }
  // Only the example field travels with the Markdown. The header also has data-source attributes.
  async function draftSource(selection) {
    const response = await visit(news.html + '/from/' + selection);
    assert.equal(response.status, 200);
    const example = (await response.text()).match(/<button\b[^>]*\bid="draft-example"[^>]*>/);
    assert(example, 'missing draft example for ' + selection);
    const source = example[0].match(/\bdata-source="([^"]*)"/)[1];
    assert([...source].length <= 2000, 'fits the project source note');
    return source;
  }
  const followup = await draftSource('c5/for/c2');
  assert(followup.includes(html + '#c5/for/c2') && followup.includes(graph.asOf));
  assert(followup.includes(records.get('c2').summary));
  assert(followup.includes(overlap.find(g => g.members.includes('c2')).claim));
  assert(followup.includes('c2 → c5') && followup.includes(edges.find(e => e.from === 'c2' && e.to === 'c5').reason));
  const report = await draftSource('c3/for/c2');
  for (const id of ['c2','c3','c4']) {
    for (const source of [followup, report]) {
      const url = records.get(id).url;
      assert(source.includes(url) && source.indexOf(url) === source.lastIndexOf(url), id + ' cited once');
    }
  }
  assert(followup.includes(records.get('c5').url));
  const reverse = await draftSource('e1/for/c2');
  assert(reverse.includes('e1 → c2') && reverse.includes('comparison'));
  assert((await draftSource('a5/for/b1')).includes(records.get('b0').url));
  const indirect = await draftSource('g28/for/c2');
  assert(indirect.includes(records.get('g28').additionalUrl) && indirect.includes(records.get('c2').url));
  assert(!indirect.includes('→'), 'retaining a question does not establish a direct link');
  const detached = await draftSource('c3');
  assert(detached.includes(records.get('c3').url) && !detached.includes(records.get('c2').url));
  for (const invalid of ['c5/for/c3', 'c5/for/', 'c5/for/c2/for/e1', 'unknown/for/c2']) {
    const res = await visit(news.html + '/from/' + invalid);
    // Anonymous requests that miss public routes receive the Worker's standard denial.
    assert.equal(res.status, 401, invalid);
    assert.deepEqual(await res.json(), {error:'access_denied'}, invalid);
  }
  for (const suffix of ['.css', '.js']) {
    assert(body.includes(html + suffix));
    assert.equal((await visit(html + suffix)).status, 200);
  }
}
