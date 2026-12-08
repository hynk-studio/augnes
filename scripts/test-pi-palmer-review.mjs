import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { openFileTask } from '../apps/augnes_apps/scripts/web-file-client.mjs';
import { readProjectReview } from '../apps/web_planning/src/evidence-review-contract.mjs';
import { cleanupCanonicalTestResources, createCanonicalTestResourceRoot } from './canonical-test-environment.mjs';
import { startLocal } from './web-planning-local-runtime.mjs';
import { projectAgentSession, projectBindings, projectInput, projectOk, projectSession } from './web-planning-project-checks.mjs';

const [option, executable, ...extra] = process.argv.slice(2);
if (option !== '--pi-executable' || !executable || !path.isAbsolute(executable) || extra.length) {
  throw new Error('Supply --pi-executable with the absolute path of the Pi binary to exercise.');
}
const run = promisify(execFile);
const relative = file => fileURLToPath(new URL(file, import.meta.url));
const tools = ['prepare_palmer_review', 'return_palmer_review'];
const hash = createHash('sha256');
for await (const bytes of createReadStream(executable)) hash.update(bytes);
const executableDigest = hash.digest('hex');

const owner = createCanonicalTestResourceRoot('ag-resource-test-');
let server;
try {
  server = await startLocal({ root: path.join(owner.root, 'worker'), bindings: projectBindings() });
  const home = await projectSession(server, 'A');
  const { saved: initial, project } = await projectOk(home, '/api/projects', projectInput('A'));
  const { workspace_id, project_id } = project;
  const work_id = initial.work_id;
  const setup = path.join(owner.root, 'selected-work.json');
  await writeFile(setup, JSON.stringify({ format: 'augnes_web_file_task.v1', origin: server.origin,
    workspace_id, project_id, work_id }), { flag: 'wx', mode: 0o600 });
  const directory = path.join(owner.root, 'pi-work');
  await mkdir(directory, { mode: 0o700 });

  await projectAgentSession(server, 'A', async () => {
    const env = { PATH: process.env.PATH, PI_CODING_AGENT_DIR: path.join(owner.root, 'pi-state'), PI_OFFLINE: '1',
      AUGNES_WEB_ORIGIN: server.origin, AUGNES_WEB_FIXTURE_COOKIE: process.env.AUGNES_WEB_FIXTURE_COOKIE,
      AUGNES_HOST_REVIEW_SETUP: setup };
    const args = ['--print', '--mode', 'json', '--offline', '--no-session', '--no-extensions', '--no-mcp',
      '--no-skills', '--no-prompt-templates', '--no-themes', '--no-context-files', '--tools', tools.join(','),
      '-e', relative('./fixtures/pi-palmer-provider.mjs'), '-e', relative('../apps/augnes_apps/scripts/pi-palmer-review.mjs'),
      '--model', 'augnes-offline/palmer', 'Review the Palmer claims and return the measured evidence to the selected work.'];
    const version = (await run(executable, ['--version'], { cwd: directory, env, timeout: 10_000 })).stdout.trim();
    const completion = run(executable, args, { cwd: directory, env, timeout: 45_000, maxBuffer: 1 << 20 });
    // Pi also consumes piped prompt text in print mode. The full prompt is already in argv.
    completion.child.stdin.end();
    const { stdout, stderr } = await completion.catch(error => {
      throw new Error('Pi process ended before acceptance (' + (error.signal ?? error.code) + ').');
    });
    const privateToken = env.AUGNES_WEB_FIXTURE_COOKIE.split('=')[1];
    assert(privateToken && !stdout.includes(privateToken) && !stderr.includes(privateToken), 'Pi output exposed a work credential.');
    assert(!stdout.includes(work_id) && !stdout.includes(setup), 'Pi received private work setup details.');
    const events = stdout.trim().split('\n').filter(Boolean).map(line => JSON.parse(line));
    const completed = events.filter(event => event.type === 'tool_execution_end');
    assert.deepEqual(completed.map(event => [event.toolName, event.isError]), tools.map(name => [name, false]));
    const [prepared, saved] = completed.map(event => JSON.parse(event.result.content[0].text));
    assert.equal(prepared.binding.revision, initial.revision);
    assert.equal(prepared.evidence.rows.length, 8);
    assert.equal(saved.outcome, 'saved');
    assert.equal(saved.revision, initial.revision + 1);

    const reader = await openFileTask(setup);
    const opened = await reader.savedFile(saved.revision, saved.file.name);
    const { basis, review } = await readProjectReview(saved.file.name, opened.text);
    assert.deepEqual(basis, { workspace_id, project_id, work_id, revision: initial.revision, fingerprint: initial.fingerprint });
    assert.equal(opened.decision, null);
    assert.equal(review.method, 'host_review');
    assert.deepEqual(review.inference, { kind: 'host', host: 'pi' });
    assert.deepEqual(review.claims.map(claim => [claim.id, claim.disposition]), [
      ['pooled-trend', 'retain'], ['within-group-trend', 'revise'],
    ]);
    assert.equal(review.evidence.length, 8);
    assert.equal(saved.file.digest, opened.file.digest);
    const scoped = await projectSession(server, 'A', project);
    assert.equal((await projectOk(scoped, '/api/work/' + work_id + '/history')).revisions.length, 2);
    console.log(JSON.stringify({ pi_reported_version: version, pi_executable_sha256: executableDigest, provider: 'deterministic local',
      tools, evidence_rows: 8, saved_revision: saved.revision, fresh_private_read: true }));
  });
} finally {
  try { await server?.close(); }
  finally { assert(cleanupCanonicalTestResources([owner]).every(resource => resource.completed)); }
}
