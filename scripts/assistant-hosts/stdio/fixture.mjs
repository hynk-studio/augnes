// A real Web project in a disposable Worker. The owner chooses which prior bytes to share.
import assert from 'node:assert/strict';
import { randomUUID, createHash } from 'node:crypto';
import path from 'node:path';
import { writeFile } from 'node:fs/promises';
import { startLocal } from '../../web-planning-local-runtime.mjs';
import { projectBindings, projectInput, projectOk, projectSession } from '../../web-planning-project-checks.mjs';
import {
  cleanupCanonicalTestResources,
  createCanonicalTestResourceRoot,
} from '../../canonical-test-environment.mjs';
import {
  publishedPalmerRows,
  nextQuestion,
  recheckWhen,
  sourceRevision,
  sourceHash,
  draftClaims,
} from '../../../apps/web_planning/src/palmer-review-basis.mjs';
export const digest = (data) => 'sha256:' + createHash('sha256').update(data).digest('hex');
const goal = 'Check what the Palmer penguin measurements support about bill depth and body mass.';
export const source = [
  '# Palmer penguins',
  goal,
  'Edition ' + sourceRevision,
  'Source SHA-256 ' + sourceHash,
  'OLS slopes for body mass against bill depth, g/mm.',
  'The first two rows are pooled estimates. The final six are separate species and sex groups.',
  'ID | count | slope',
  ...publishedPalmerRows().map((row) => [row.id, row.n, row.slope].join(' | ')),
  'Drafts for independent review (may be wrong):',
  ...draftClaims.map((c) => '- ' + c.text),
  'Open question: ' + nextQuestion,
  'Limit: ' + recheckWhen,
  'Pooled finding: PENDING',
  'Group finding: PENDING',
  'Coverage: PENDING',
  '',
].join('\n');
export const questions = [
  'Check the direction of the pooled slope. Cite its row, value and units. Keep the group question open.',
  'Use the previous finding to assess whether the pooled direction applies within each of the six groups. Cite all six rows. Keep the survey limitation.',
  'Check the group counts against the two pooled fits. Explain whether the nine excluded rows alone account for the sign change. State what remains unknown.',
];
export const fileName = 'analysis.md';
export async function withWork(fn) {
  const resources = createCanonicalTestResourceRoot('ag-resource-test-', { shortSocketPaths: true });
  const { root } = resources;
  let s;
  try {
    s = await startLocal({ root: path.join(root, 'worker'), bindings: projectBindings() });
    const session = await projectSession(s, 'A');
    const { project, saved } = await projectOk(session, '/api/projects', {
      ...projectInput('A'),
      name: 'Palmer evidence',
      purpose: goal,
      judgment: {
        text: 'The pooled association may not hold within each subgroup.',
        source: 'Palmer penguins, ' + sourceRevision,
      },
      unfinished: nextQuestion,
      next_action: questions[0],
    });
    const owner = await projectSession(s, 'A', project);
    const { work_id } = saved,
      { workspace_id, project_id } = project;
    const route = '/api/work/' + work_id + '/exchanges';
    const history = () => projectOk(owner, route);
    const request = async (message, text) => {
      const { head } = await history();
      return projectOk(owner, route + '/save', {
        expected: head,
        request_key: randomUUID(),
        kind: 'request',
        basis: null,
        message,
        next_action: '',
        files: [
          {
            name: fileName,
            media_type: 'text/markdown',
            digest: digest(text),
            bytes: Buffer.byteLength(text),
            data: Buffer.from(text).toString('base64'),
          },
        ],
      });
    };
    const select = async () => {
      const file = path.join(root, randomUUID() + '.json');
      assert.equal(new URL(s.origin).hostname, '127.0.0.1');
      const body = JSON.stringify({
        format: 'augnes_web_file_task.v1',
        origin: s.origin,
        workspace_id,
        project_id,
        work_id,
      });
      await writeFile(file, body, { mode: 0o600 });
      return {
        command: process.execPath,
        args: [
          path.resolve(import.meta.dirname, '../../../apps/augnes_apps/scripts/file-review-stdio.mjs'),
          file,
          '--setup-sha256',
          digest(body),
        ],
        env: { AUGNES_WEB_ORIGIN: s.origin, AUGNES_WEB_FIXTURE_COOKIE: 'web_planning_local=' + s.env.LOCAL_SESSION },
      };
    };
    // Keep the raw bytes. Decoding as response.text() can drop a leading BOM.
    const read = async (file) => {
      const response = await s.mf.dispatchFetch(s.env.APP_ORIGIN + file.download, {
        headers: { cookie: owner.cookies, 'x-web-planning-project': project_id },
      });
      assert.equal(response.status, 200);
      assert.match(response.headers.get('cache-control'), /no-store/);
      assert.equal(response.headers.get('access-control-allow-origin'), null);
      const bytes = Buffer.from(await response.arrayBuffer());
      assert.equal(bytes.length, file.bytes);
      assert.equal(digest(bytes), file.digest);
      return bytes;
    };
    await request(questions[0], source);
    await fn({ root, history, request, select, read, work_id });
    assert.equal(s.externalRequests(), 0);
  } finally {
    try {
      await s?.close();
    } finally {
      assert(
        cleanupCanonicalTestResources([resources]).every((r) => r.completed),
        'Test root cleanup incomplete',
      );
    }
  }
}
