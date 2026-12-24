import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { canonicalChildAcceptanceFailure, runCanonicalChild } from './canonical-child-runner.mjs';
import { exchangeReceipt } from '../apps/augnes_apps/scripts/web-file-client.mjs';

export async function checkReceiptRecovery({ dir, setup, pendingDir, alternate, addition, task, cli, sha, passed }) {
  const pendingFilePath = path.join(pendingDir, addition.request_key);
  const retained = JSON.stringify({ work_id: task.work_id, setup_digest: sha(await readFile(setup)), body: addition });
  await writeFile(pendingFilePath, retained, { mode: 0o600 });
  const checkPath = path.join(dir, 'original-check.json');
  assert.equal((await cli('export-original', ['export-receipt', checkPath])).request_key, addition.request_key);
  const check = JSON.parse(await readFile(checkPath));
  assert.equal(check.text_digest, sha(JSON.stringify([addition.message, addition.next_action])));
  assert.deepEqual(check.files, addition.files.map(({data, ...metadata}) => metadata));
  assert.equal((await cli('absent-original', ['check-receipt', checkPath], true, alternate)).reason, 'not_observed_in_scope');

  // Fault only the lookup response, after a real D1 read. Count every attempted save at the transport boundary.
  const gate = path.join(dir, 'receipt-read-fault.mjs'), scenario = path.join(dir, 'receipt-fault');
  const sends = path.join(dir, 'receipt-sends');
  await writeFile(sends, '');
  await writeFile(gate, `import { appendFile, readFile } from 'node:fs/promises';
const fetchOriginal = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const path = new URL(url).pathname;
  if (path.endsWith('/exchanges/save')) await appendFile(${JSON.stringify(sends)}, JSON.parse(init.body).request_key+'\\n');
  const response = await fetchOriginal(url, init);
  if (!path.endsWith('/exchanges/resolve')) return response;
  const mode = await readFile(${JSON.stringify(scenario)}, 'utf8');
  if (mode === 'unavailable') return Response.json({error:'history_unavailable'}, {status:503,headers:{'x-web-planning-response':'1'}});
  const data = await response.json();
  if (mode === 'no-guarantee') delete data.replay_protection;
  if (mode === 'wrong-scope') data.receipt_scope.project_id = 'other-project';
  if (mode === 'wrong-file') data.item.files[0].bytes++;
  return Response.json(data, {status:response.status, headers:{'x-web-planning-response':'1'}});
};`);
  for (const fault of ['no-guarantee', 'wrong-scope']) {
    await writeFile(scenario, fault);
    assert.equal((await cli(fault, ['retry'], true, setup, gate)).reason, 'replay_protection_unconfirmed');
  }
  await writeFile(scenario, 'unavailable');
  assert.match(await cli('lookup-unavailable', ['retry'], false, setup, gate), /history_unavailable/);
  assert.equal(await readFile(sends, 'utf8'), '');
  assert.equal(await readFile(pendingFilePath, 'utf8'), retained);
  await writeFile(scenario, 'pass');
  const accepted = await cli('retry-eligible-original', ['retry'], true, setup, gate);
  assert.equal(accepted.outcome, 'saved');
  assert.equal(await readFile(sends, 'utf8'), addition.request_key+'\n');
  // A late acknowledgement for another file must not consume the recovered journal or trigger another write.
  await writeFile(pendingFilePath, retained, { mode: 0o600 });
  await writeFile(scenario, 'wrong-file');
  assert.match(await cli('wrong-saved-receipt', ['retry'], false, setup, gate), /does not match the original exchange/);
  assert.equal(await readFile(pendingFilePath, 'utf8'), retained);
  const originalReceipt = await cli('fresh-history', ['check-receipt', checkPath], true, alternate);
  assert.deepEqual(originalReceipt.ref, accepted.item.ref);
  assert.equal(originalReceipt.verification, 'stored_bytes');
  assert.deepEqual(originalReceipt.artifacts, check.files);
  const otherCheck = path.join(dir, 'different-check.json');
  for (const difference of [{grant_id:randomUUID()}, {text_digest:sha('different')}, {files:[{...check.files[0], bytes:10}]}]) {
    await writeFile(otherCheck, JSON.stringify({...check, ...difference}));
    assert.equal((await cli('mismatched-original', ['check-receipt', otherCheck], true, alternate)).reason, 'receipt_mismatch');
  }
  await writeFile(scenario, 'pass');
  assert.deepEqual((await cli('retry-already-saved', ['retry'], true, setup, gate)).item.ref, originalReceipt.ref);
  assert.equal(await readFile(sends, 'utf8'), addition.request_key+'\n');
  assert.deepEqual(await readdir(pendingDir), []);
  passed('original exchange receipt: independent byte read, scope and manifest mismatches, uncertain history and one eligible same-key save');
  return accepted;
}


// Two independently authenticated fixture roles use the same original reference.
export async function checkDelegatedReceipt({ server, setup, body, ref, expire }) {
  const dir = path.join(process.env.AUGNES_CANONICAL_TEMP_ROOT, 'delegated-receipt');
  await mkdir(dir, {mode:0o700});
  const owner = path.join(dir, 'owner.json'), participant = path.join(dir, 'participant.json');
  const checkPath = path.join(dir, 'check.json');
  const { format, grant_id, request, ...scope } = setup;
  await writeFile(owner, JSON.stringify({ ...scope, format: 'augnes_web_file_task.v1' }));
  await writeFile(participant, JSON.stringify(setup));
  const check = exchangeReceipt(setup, body);
  await writeFile(checkPath, JSON.stringify(check));
  async function read(label, selected, args = ['check-receipt', checkPath]) {
    let stdout = '', stderr = '';
    const cookie = selected === owner ? server.env.LOCAL_SESSION : server.env.LOCAL_PARTICIPANT_SESSION;
    const child = await runCanonicalChild({ suite: 'web-planning', label: 'receipt-' + label,
      command: process.execPath, cwd: path.resolve('apps/augnes_apps'), timeoutMs: 10000,
      args: ['scripts/file-exchange.mjs', selected, ...args],
      env: {...process.env, AUGNES_WEB_ORIGIN:server.origin, AUGNES_WEB_FIXTURE_COOKIE:'web_planning_local='+cookie},
      stdout:{write:value=>{stdout+=value;}}, stderr:{write:value=>{stderr+=value;}} });
    assert.equal(canonicalChildAcceptanceFailure(child, {requireNaturalExit:true}), null, stderr);
    return JSON.parse(stdout);
  }
  assert.deepEqual((await read('recipient', participant)).ref, ref);
  assert.deepEqual((await read('owner', owner)).ref, ref);
  const names = ['reopen-return', body.request_key, body.files[0].name, body.files[0].name];
  const pair = await read('reopen-recipient', participant, names);
  assert.equal(pair.outcome, 'reopened');
  assert.deepEqual(pair.request.ref, request);
  assert.deepEqual(pair.returned.ref, ref);
  assert.equal(pair.returned.text, Buffer.from(body.files[0].data, 'base64').toString());
  assert.deepEqual(await read('reopen-other-role', owner, names),
    { outcome: 'unknown', work_id: ref.work_id, request_key: body.request_key });
  await writeFile(checkPath, JSON.stringify({...check, grant_id:randomUUID()}));
  assert.equal((await read('different-recipient', owner)).reason, 'receipt_mismatch');
  await writeFile(checkPath, JSON.stringify(check));
  await expire();
  assert.equal((await read('expired-grant', participant)).outcome, 'unknown');
  assert.deepEqual((await read('owner-after-expiry', owner)).ref, ref);
  // A matching sealed manifest cannot vouch for missing or damaged stored bytes.
  const [file] = body.files;
  await server.db.prepare('UPDATE web_planning_file SET body=? WHERE work_id=? AND digest=?')
    .bind(new Uint8Array(file.bytes).buffer, ref.work_id, file.digest).run();
  assert.equal((await read('damaged-file', owner)).reason, 'history_or_bytes_unavailable');
}
