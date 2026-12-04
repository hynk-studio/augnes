import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { projectOk } from './web-planning-project-checks.mjs';

export async function checkBetaFileRequestPages({author,current,recipientEmail,recipientSession,send,origin,privateGrant}) {
  const path=current.route+'/participation/create';
  const base={request:current.request.item.ref,expected:current.request.head,recipient:recipientEmail,
    next_action:'Check the selected notice.',indices:[0]};
  const issue=(brief,expires)=>projectOk(author,path,{...base,grant_id:randomUUID(),brief,expires});
  const readPage=async route=>{
    const response=await send(route,recipientSession);
    assert.equal(response.status,200);
    const html=await response.text();
    assert(!html.includes('owner-only.txt') && !html.includes('Keep with requester.'));
    return {ids:[...html.matchAll(/href="\/participate\/([a-f0-9-]{36})"/g)].map(match=>match[1]),
      more:html.match(/href="(\/file-requests\?cursor=[a-f0-9-]{36})"/)?.[1]};
  };

  const ids=[];
  for(let n=0;n<21;n++){
    const g=await issue('Selected notice '+n,Date.now()+3_600_000);
    assert.equal(g.link,origin+'/participate/'+g.id);
    ids.push(g.id);
  }
  const sorted=ids.sort();
  const first=await readPage('/');
  assert.deepEqual(first.ids,sorted.slice(0,20));
  assert.equal(first.more,'/file-requests?cursor='+sorted[19]);
  const second=await readPage(first.more);
  assert.deepEqual(second.ids,sorted.slice(20));
  assert.equal(second.more,undefined);
  assert(![...first.ids,...second.ids].includes(current.grant.id),'the previously revoked invitation stays off every page');
  assert(![...first.ids,...second.ids].includes(privateGrant.id));

  const expires=Date.now()+5000;
  const temporary=await issue('Short-lived notice',expires);
  const api='/api/participation/'+temporary.id;
  const opened=await send(api,recipientSession);
  assert.equal(opened.status,200);
  const file=(await opened.json()).items[0].files[0].download;
  assert.equal((await send(file,recipientSession)).status,200);
  await delay(Math.max(0,expires-Date.now()+10));
  assert.equal((await send(api,recipientSession)).status,403);
  assert.equal((await send(file,recipientSession)).status,403);
  const after=await readPage('/file-requests');
  assert.deepEqual(after.ids,first.ids);
  assert.equal(after.more,first.more);
  assert.deepEqual((await readPage(after.more)).ids,second.ids);
  console.log('beta file requests: 21 active invitations paginate without duplicates; revoked, expired and private grants stay out; expiry ends the earlier download');
}
