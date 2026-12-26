import assert from 'node:assert/strict';

// Exercise discovery and the published responses, including the handoff to
// the existing local-only editor. These checks make no requests to publishers.
export async function checkAIHistory(visit, news) {
  const {html, json, schema} = news.ai_history;
  assert.equal(schema, 'augnes.news-watch.ai-history.v1');
  const page = await visit(html);
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-security-policy'), /script-src 'self'; style-src 'self'/);
  assert(page.headers.get('link').includes('<' + json + '>'));
  const body = await page.text();
  const data = await visit(json);
  assert.match(data.headers.get('content-type'), /^application\/json/);
  const graph = await data.json();
  assert.equal(graph.schema, schema);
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
    assert(example.includes('data-question="' + q.question + '"'));
    assert(example.includes(records.get(q.id).url));
    assert(example.includes('data-trigger="' + q.recheck + '"'));
    assert(example.includes('id="draft-example" hidden'));
  }
  for (const suffix of ['.css', '.js']) {
    assert(body.includes(html + suffix));
    assert.equal((await visit(html + suffix)).status, 200);
  }
}
