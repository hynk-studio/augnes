// One trusted test client per operation. The parent supplies a public test
// instruction and the pinned certificate, never a session or a signing handle.
import assert from 'node:assert/strict';
import { open, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { confirmKeyChange, keyProjects, macClient } from '../apps/augnes_apps/scripts/agent-key-client.mjs';

async function checkDenied(file) {
  await assert.rejects(
    async () => {
      const fd = await open(file, 'r');
      await fd.close();
    },
    (e) => e.code === 'EPERM' || e.code === 'EACCES'
  );
}

async function run() {
  assert(process.send && process.platform === 'darwin' && process.env.NODE_ENV === 'test');
  const directory = process.cwd();
  const root = path.dirname(directory);
  const role = path.basename(directory);
  assert(['initial', 'reserve'].includes(role));
  const job = JSON.parse(await readFile('request.json', 'utf8'));
  await checkDenied(path.join(root, 'key.pem'));
  if (job.otherReady)
    await checkDenied(path.join(root, role === 'reserve' ? 'initial' : 'reserve', 'signing.handle'));

  const device = { directory, executable: process.argv[2] };
  const create = job.action === 'provision';
  const first = create ? macClient(device, true).jwk : job.publicKey;
  // macClient starts a new helper each time. Reopen before signing.
  const signer = macClient(device);
  assert.deepEqual(signer.jwk, first);
  assert.equal((await stat(directory)).mode & 0o777, 0o700);
  assert.equal((await stat('signing.handle')).mode & 0o777, 0o600);
  if (create) return { publicKey: signer.jwk };

  const profile = {
    origin: job.origin,
    certificate: job.certificate,
    participant: job.participant,
    write: job.body !== undefined,
    signer,
  };
  try {
    const value =
      job.action === 'control'
        ? await confirmKeyChange(profile, job.intent, job.confirm)
        : await keyProjects(profile).request(job.suffix, job.body);
    assert(!value.subject?.authentication);
    return { value };
  } catch (err) {
    if (!err.info) throw err;
    return { rejected: err.info };
  }
}

// Do not print exceptions or child I/O. Only the checked projection travels
// back on the parent-owned IPC pipe. The signer and OAuth client stay private.
try {
  const result = await run();
  assert(
    !/client_assertion|access_token|refresh_token|signing\.handle|PRIVATE KEY|\beyJ[\w-]+\.[\w-]+\./.test(
      JSON.stringify(result)
    )
  );
  process.send(result);
} catch (err) {
  const line = /agent-key-recovery-client\.mjs:(\d+)/.exec(err.stack)?.[1];
  process.send({ failure: Number(line ?? 0) });
  process.exitCode = 1;
}
