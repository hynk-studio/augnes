import assert from 'node:assert/strict';

export const digest = 'f204db2c753b0937caac3cb35258562c14f073e4bbc76be24b4c51ce22767a93';
export const sourceRows = ['all-birds','recorded-sex','adelie-female','adelie-male',
  'chinstrap-female','chinstrap-male','gentoo-female','gentoo-male'];
export const expectedFits = [[342,-191.64],[333,-193.01],[73,113.39],[73,54.31],
  [34,142.95],[34,164.31],[58,193.82],[61,107.11]];
export const comparison = {claims:[
  {id:'pooled-trend', assessment:'retain', evidence:sourceRows.slice(0,2)},
  {id:'within-group-trend', assessment:'revise', evidence:sourceRows.slice(2)},
]};

// Only the model is scripted. Chromium executes the graph, child agents and the actual site action.
export function modelFixture({model='fixture-model',authorization=null,privateValues=[]}={}) {
  const calls=[], failures=[];
  let failNext, sentBytes=0, receivedBytes=0;
  async function fetch(request) {
    try {
      const raw=await request.text();
      const body=JSON.parse(raw);
      assert.equal(body.model,model);
      assert.equal(body.stream,true);
      assert.equal(request.headers.get('authorization'),authorization,'unexpected provider credentials');
      assert(!request.headers.has('cookie'));
      for(const value of privateValues)assert(!raw.includes(value),'private material in provider request');
      const tools=(body.tools??[]).map(tool=>tool.function.name);
      const results=body.messages.filter(message=>message.role==='tool');
      let next, content, step;
      if(tools.includes('evidence_reader')) {
        assert.equal(tools.includes('scope_review'),results.length>0,'offer the peer only after the completed public measurement');
        if(!results.length)next=['evidence_reader',{}];
        else if(results.length===1)next=['scope_review',{input:'Review this public comparison.'}];
        else { content=results.at(-1).content; step='editor-return'; }
      } else if(tools.includes('website_read_fits')) {
        if(!results.length)next=['website_read_fits',{}];
        else { content=results[0].content; step='reader-return'; }
      } else {
        assert.equal(tools.length,0);
        const evidence=JSON.parse(body.messages.find(message=>message.role==='user').content);
        assert.deepEqual(Object.keys(evidence).sort(),['claims','rows','source_sha256','study']);
        assert.deepEqual(evidence.rows.map(row=>[row.n,row.slope]),expectedFits);
        assert.equal(evidence.source_sha256,digest);
        assert.deepEqual(evidence.rows.map(row=>row.id),sourceRows);
        content=JSON.stringify(comparison);
        step='peer-review';
      }
      calls.push(next?.[0]??step);
      receivedBytes+=Buffer.byteLength(raw);
      if(failNext) {
        const status=failNext;
        failNext=undefined;
        return new Response(null,{status});
      }
      const delta=next ? {tool_calls:[{index:0,id:'call_'+calls.length,type:'function',
        function:{name:next[0],arguments:JSON.stringify(next[1])}}]} : {content};
      const event={choices:[{index:0,delta,finish_reason:next?'tool_calls':'stop'}]};
      const sse='data: '+JSON.stringify(event)+'\n\ndata: [DONE]\n\n';
      sentBytes+=Buffer.byteLength(sse);
      return new Response(sse,{headers:{'Content-Type':'text/event-stream'}});
    } catch(error) { failures.push(error); return new Response(null,{status:500}); }
  }
  return {calls,failures,fetch,failOnce(status=503){failNext=status;},
    metrics(){return {calls:calls.length,requestBytes:receivedBytes,sseBytes:sentBytes};}};
}
