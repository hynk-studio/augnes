import { z } from 'zod';
import { HostError } from './agent-host-connection.mjs';

const id = z.string().regex(/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
const text = z.string().min(1).refine(s => !!s.trim() && s.isWellFormed() && [...s].length <= 500 &&
  !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(s));
const fields = {
  purpose: text, question: text, evidence: z.object({ source: text.refine(s => s.length <= 256), text }).strict(),
  judgment: text, uncertainty: text, success_criterion: text, next_action: text,
};
const filters = { cursor: id.optional(), state: z.enum(['active', 'archived']).optional() };
const at = (project, work) => '/' + project + (work ? '/works/' + work : '');
const query = args => Object.keys(args).length ? '?' + new URLSearchParams(args) : '';
const saved = (state, key) => state.saved?.request_key === key && Number.isSafeInteger(state.saved.revision) &&
  id.safeParse(state.saved.project_id).success && id.safeParse(state.saved.work_id).success &&
  /^sha256:[a-f0-9]{64}$/.test(state.saved.fingerprint);

export function projectTools({ values, tool, request, remember, lookup, reference, prepare }) {
  tool('my_projects', 'Reconnect with your project registration. List your private projects. Authenticated reads may consume quota. Follow next as cursor.',
    { ...filters, q: z.string().min(1).max(120).optional() }, async args => {
      const state = await request(query(args));
      if (values.write && state.can_create_project === true)
        state.create_ref = remember('creation', true);
      return state;
    });
  tool('list_project_work', 'Find work in this project, including archived work. Follow next as cursor.',
    { project_id: id, ...filters }, ({ project_id, ...args }) => request(at(project_id) + '/works' + query(args)));
  tool('read_project', 'Recover the original and latest work, evidence, judgments and next steps. Omit work_id for the continuing plan.',
    { project_id: id, work_id: id.optional() }, async ({ project_id, work_id }) => {
      const state = await request(at(project_id, work_id));
      const { head } = state;
      if (state.project_id !== project_id || head?.project_id !== project_id || !id.safeParse(head.work_id).success ||
          (work_id && work_id !== head.work_id) || !Number.isSafeInteger(head.revision) || head.revision < 1 ||
          !/^sha256:[a-f0-9]{64}$/.test(head.fingerprint))
        throw new HostError('work_mismatch', 'Check the project, work and head with the original recipient.');
      if (values.write && state.actions.includes('save'))
        state.work_ref = remember('revision', { path: at(project_id, head.work_id),
          expected: { revision: head.revision, fingerprint: head.fingerprint } });
      return state;
    });
  tool('project_history', 'Read ordered revisions. Follow next_offset as offset. Alternatively search the entire history by request_key after a lost response. An empty match is unconfirmed.',
    { project_id: id, work_id: id, offset: z.number().int().nonnegative().optional(), request_key: id.optional() },
    async ({ project_id, work_id, offset, request_key }) => {
      if (request_key && offset !== undefined)
        throw new HostError('choose_one_selector', 'Use a request key or a page offset.');
      const { revisions, subject } = await request(at(project_id, work_id) + '/history');
      if (!Array.isArray(revisions) || revisions.some((r, i) => r.project_id !== project_id || r.work_id !== work_id ||
          r.revision !== i + 1 || r.predecessor !== (revisions[i - 1]?.fingerprint ?? null)))
        throw new HostError('history_mismatch', 'Check the original project and work.');
      const page = { subject, total: revisions.length, next_offset: null };
      if (request_key) return { ...page, revisions: revisions.filter(r => r.request_key === request_key) };
      const start = offset ?? 0;
      let bytes = 0, end = start;
      while (end < revisions.length) {
        bytes += Buffer.byteLength(JSON.stringify(revisions[end]));
        if (end > start && bytes > 24576) break;
        end++;
      }
      return { ...page, revisions: revisions.slice(start, end), next_offset: end < revisions.length ? end : null };
    });
  if (!values.write) return;
  tool('prepare_project', 'Preview a new private project using create_ref from my_projects. Confirmation may consume a limited seat. Evidence is reported, never fetched. Each field is at most 500 characters.',
    { create_ref: reference, name: text.refine(s => [...s].length <= 120), ...fields }, ({ create_ref, ...plan }) => {
      lookup('creation', create_ref);
      return prepare('creation', '', { ...plan, confirm: 'create-private-project' }, (result, key) =>
        saved(result, key) && result.saved.revision === 1 && result.saved.predecessor === null &&
        result.saved.project_id === result.project?.project_id && result.saved.work_id === result.project.initial_work_id);
    });
  tool('prepare_revision', 'Preview a new revision of the exact work you read. Use work_ref. Supply the whole plan, keeping unresolved issues and uncertainty. Each field is at most 500 characters.',
    { work_ref: reference, ...fields }, ({ work_ref, ...plan }) => {
      const { path, expected } = lookup('revision', work_ref);
      return prepare('revision', path, { ...plan, expected }, (result, key) => saved(result, key) &&
        at(result.saved.project_id, result.saved.work_id) === path && result.saved.revision === expected.revision + 1 &&
        result.saved.predecessor === expected.fingerprint);
    });
}
