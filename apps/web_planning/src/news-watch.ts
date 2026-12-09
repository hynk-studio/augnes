import { canonical, exact, fail, hash, headBinding, makeRevision, normalizePayload, requestFingerprint, UUID, type Revision, type Scope } from './contract';
import { append, erased, readWork, requestRevision, type Store } from './store';

export const NEWS_WATCH_RULES_SOURCE = 'News Watch editorial rules';

// Reserve a family of ordinary work IDs in this project. Only a deliberate
// application after erasure selects a new member. Old citations keep their ID.
export function newsWatchDeskId(scope: Pick<Scope, 'workspace_id' | 'project_id'>, generation = 0): string {
  if (!Number.isSafeInteger(generation) || generation < 0 || generation >= 2 ** 48)
    fail('news_watch_generation_unavailable', 503);
  const hex = hash(canonical(['news-watch-desk.v1', scope.workspace_id, scope.project_id])).slice(7);
  // The work contract accepts UUIDs with v4 version and variant bits.
  const variant = (8 | (parseInt(hex[16], 16) & 3)).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${generation.toString(16).padStart(12, '0')}`;
}

function initialDesk(scope: Scope, rules: unknown) {
  return normalizePayload(scope, {
    goal: NEWS_WATCH_RULES_SOURCE,
    success_criteria: ['An article identifies the exact editorial rules it used.'],
    non_goals: [],
  }, [{
    text: rules, source: NEWS_WATCH_RULES_SOURCE, label: 'Unclassified / needs review',
    provenance: 'user_declaration', observed_at: null,
  }]);
}

type FirstReceipt = Pick<Revision, 'work_id' | 'request_key' | 'request_fingerprint'>;

function isDeskReceipt(scope: Scope, receipt: FirstReceipt, rules: string | null) {
  // The initial v1 material is fixed. Later ordinary edits may freely change it.
  if (typeof rules !== 'string') return false;
  const fingerprint = requestFingerprint(scope, receipt.work_id, headBinding(), receipt.request_key, initialDesk(scope, rules));
  return fingerprint === receipt.request_fingerprint;
}

async function currentDeskId(store: Store) {
  const first = newsWatchDeskId(store);
  const prefix = first.slice(0, -12);
  const range = [store.workspace_id, store.project_id, first, prefix + 'ffffffffffff'];
  // A restored desk can be present without the tombstones for older generations.
  // Check live receipts and the highest erased ID in the same indexed snapshot.
  const {results} = await store.DB.prepare(`WITH retired AS (
    SELECT MAX(work_id) AS last_erased FROM web_planning_erased
    WHERE workspace_id=? AND project_id=? AND work_id BETWEEN ? AND ?
  ), candidates AS (
    SELECT work_id,request_key,request_fingerprint,json_extract(envelope,'$.sources[0].bounded_summary') AS rules FROM web_planning_revision
    WHERE workspace_id=? AND project_id=? AND work_id BETWEEN ? AND ? AND revision=1 AND json_extract(envelope,'$.definition.goal')=?
  ) SELECT retired.last_erased,candidates.*,COUNT(*) OVER () AS n FROM retired LEFT JOIN candidates ON 1`)
    .bind(...range, ...range, NEWS_WATCH_RULES_SOURCE).all<FirstReceipt & {rules: string|null; last_erased: string|null; n: number}>();
  if (!results.length || results[0].n !== results.length) fail('news_watch_generation_unavailable', 503);
  const live = results.filter(row => isDeskReceipt(store, row, row.rules));
  if (live.length > 1) fail('news_watch_duplicate_desks', 409);
  if (live.length) return live[0].work_id;
  const last = results[0].last_erased;
  if (last !== null && !UUID.test(last)) fail('news_watch_generation_unavailable', 503);
  return newsWatchDeskId(store, last === null ? 0 : parseInt(last.slice(-12), 16) + 1);
}

async function deskHistory(store: Store, id: string) {
  const chain = await readWork(store, id);
  const first = chain[0];
  if (first && (first.sources.length !== 1 || !isDeskReceipt(store, first, first.sources[0].bounded_summary)))
    fail('news_watch_identity_conflict', 409);
  return chain;
}

export async function readNewsWatchDesk(store: Store) {
  const id = await currentDeskId(store);
  const chain = await deskHistory(store, id);
  return { desk_id: id, desk: chain.at(-1) ?? null };
}

export async function applyNewsWatch(store: Store, input: Record<string, unknown>): Promise<{desk_id: string; desk: Revision}> {
  exact(input, 'workspace_id,project_id,desk_id,request_key,rules');
  const key = input.request_key;
  if (typeof key !== 'string' || !UUID.test(key)) fail('invalid_request_key');
  const expected = input.desk_id;
  if (typeof expected !== 'string' || !UUID.test(expected)) fail('invalid_source_binding');
  const id = await currentDeskId(store);
  if (expected !== id) {
    if (expected.slice(0, -12) === id.slice(0, -12) && (expected < id || await erased(store, expected))) fail('work_erased', 410);
    fail('news_watch_target_changed', 409);
  }
  const revision = makeRevision(store, id, headBinding(), key, initialDesk(store, input.rules), new Date().toISOString());
  let chain = await deskHistory(store, id);
  if (!chain.length) {
    await append(store, [], revision);
    chain = await deskHistory(store, id);
  }
  const first = chain[0];
  if (first?.request_key === key) {
    if (first.request_fingerprint !== revision.request_fingerprint) fail('altered_replay', 409);
    return { desk_id: id, desk: chain[chain.length - 1] };
  }
  if (await requestRevision(store, key)) fail('altered_replay', 409);
  if (first) fail('news_watch_already_applied', 409);
  fail('conflict', 409);
}
