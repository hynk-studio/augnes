import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fixture, softwareKey, selection, creation, revision, projects, registered } from './agent-key-fixture.mjs';

// Optional Darwin observation of the one direct workerd child. This
// includes the local D1 emulator. ps reports hundredths of a second.
// Sample outside the request timers. Never substitute this for billed CPU.
function localCPU() {
  if (process.platform !== 'darwin') return null;
  const output = (bin, args) =>
    execFileSync(bin, args, { encoding: 'utf8', timeout: 2000, stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  try {
    const pid = output('/usr/bin/pgrep', ['-P', String(process.pid), '-x', 'workerd']);
    if (!/^\d+$/.test(pid)) return null;
    const m = /^(\d+):(\d+)\.(\d\d)$/.exec(output('/bin/ps', ['-p', pid, '-o', 'time=']));
    return m && { pid, ms: Number(m[1]) * 60000 + Number(m[2]) * 1000 + Number(m[3]) * 10 };
  } catch {
    return null;
  }
}

function elapsed(start, end) {
  return start && end && start.pid === end.pid ? end.ms - start.ms : null;
}

const baseline = process.argv[2] === 'baseline';
for (const lane of baseline ? ['registered'] : ['registered', 'key']) {
  const key = lane === 'key' ? await softwareKey() : null;
  const f = await fixture('measurement-' + lane, { baseline });
  try {
    const path = key ? projects : registered;
    const policy = key ? selection(f.origin, [key.jwk]) : null;
    async function connect() {
      await f.configure(policy, null, { registered: !key });
      return key ? f.issue(key) : f.registration();
    }
    const initial = await connect();
    const before = localCPU();
    const create = await f.request(path, { token: initial, body: creation, operation: 'create' });
    const creationCPU = elapsed(before, localCPU());
    // Restart every recipient between creating and resuming. Exclude
    // configuration, provisioning and token exchanges from project CPU.
    if (policy)
      policy.binding = {
        participant_id: create.subject.participant_id,
        version: 0,
        active: policy.initial,
        standby: null,
      };
    const token = await connect();
    const reopened = localCPU();
    const route = path + '/' + create.saved.project_id;
    let saved = create.saved;
    for (let n = 1; n <= 10; n++) {
      const { head, subject } = await f.request(route, { token, operation: 'resume' });
      assert.deepEqual(head, saved);
      assert.equal(subject.participant_id, create.subject.participant_id);
      if (n === 10) break;
      saved = (
        await f.request(route + '/works/' + head.work_id, { token, body: revision(head, n + 1), operation: 'save' })
      ).saved;
    }
    assert.equal(saved.revision, 10);
    const over = await f.request(route, { token, status: 429, operation: 'limited' });
    assert.equal(over.error, 'agent_call_limit');
    const restCPU = elapsed(reopened, localCPU());
    const local_workerd_ms = creationCPU !== null && restCPU !== null ? creationCPU + restCPU : null;
    const state = await f.server.db
      .prepare(
        `SELECT calls,
      (SELECT count(*) FROM web_planning_revision) AS revisions,
      (SELECT count(*) FROM web_planning_beta_author) AS seats FROM web_planning_agent_connection`
      )
      .first();
    assert.deepEqual(state, { calls: 20, revisions: 10, seats: 1 });
    console.log('B5_MEASURE ' + JSON.stringify({ baseline, lane, state, local_workerd_ms, metrics: f.metrics }));
  } finally {
    await f.close();
  }
}
