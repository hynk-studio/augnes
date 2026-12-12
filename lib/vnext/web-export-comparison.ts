// Read inside the external owner's checked transaction. A supplied revision
// can establish a difference, never a correction, adoption or live Web head.
import type Database from 'better-sqlite3';
import { exportFiles, historyFiles, type FileEntry } from '../../apps/web_planning/src/files';
import { canonical, fail, keys, ref, LIMITS } from './external-response-rules.mjs';
import { parseRecord, records } from './persistence/external-response-store.mjs';
import { validateSelectedCollectionHistory } from './selected-source-collection.mjs';
import { checkedWebExport, webCorpus, webSource, WEB_ADMISSION_VERSION } from './web-export-admission';

type Scope = { workspace_id: string; project_id: string };
type Readers = {
  db: Database.Database;
  scope: Scope;
  projectKey: string;
  readMaterial: (reference: string) => any;
  inspectCorpus: (reference: string) => any;
};

function difference(before: FileEntry, after: FileEntry | null) {
  if (!after) return 'no_longer_selected';
  if (before.digest !== after.digest)
    return before.role === after.role ? 'content_changed' : 'content_and_role_changed';
  return before.role === after.role ? 'unchanged' : 'role_changed';
}

// This budget counts connected materials only. Never return a clipped list or
// suppress the file comparison when the downstream inspection cannot fit.
const materialLimit = 128;
function dependentMaterials({ db, scope, readMaterial }: Readers, roots: Set<string>) {
  const rows = db.prepare(`
    WITH RECURSIVE links(parent,child) AS MATERIALIZED (
      SELECT dep.value, m.ref FROM vnext_external_materials m,
        json_each(m.metadata_json,'$.dependencies') dep
      WHERE m.workspace_id=? AND m.project_id=?
    ), downstream(ref) AS (
      SELECT value FROM json_each(?)
      UNION
      SELECT links.child FROM downstream JOIN links ON links.parent=downstream.ref
      LIMIT ?
    )
    SELECT ref FROM downstream ORDER BY ref
  `).all(scope.workspace_id, scope.project_id, JSON.stringify([...roots]), roots.size + materialLimit + 1) as { ref: string }[];
  if (rows.length > roots.size + materialLimit) return null;
  const related = new Set(rows.map(row => row.ref));
  const materials = rows.filter(row => !roots.has(row.ref)).map(({ ref }) => {
    const { metadata } = readMaterial(ref);
    return { ref, name: metadata.name, via: metadata.dependencies.filter((r: string) => related.has(r)) };
  });
  return { related, materials };
}

function consumers(owners: Readers, experienceRef: string, corpusRef: string, changed: string[]) {
  if (!changed.length) return { materials: [], work: [], collections: [] };
  const { db, scope } = owners;
  const roots = new Set([...changed, corpusRef]);
  // Collection membership is an inspection lead, not a claim of use.
  // Only snapshots from an explicit addition onward contain this corpus.
  const additions = db.prepare(`
    SELECT stream, MIN(sequence) AS first FROM vnext_external_records
    WHERE workspace_id=? AND project_id=? AND kind='source_collection'
      AND ? IN (SELECT value FROM json_each(payload_json,'$.added_corpus_refs'))
    GROUP BY stream ORDER BY stream LIMIT ?
  `).all(scope.workspace_id, scope.project_id, corpusRef, LIMITS.records + 1) as { stream: string; first: number }[];
  if (additions.length > LIMITS.records) fail('external_history_limit', 503);
  const collections = additions.map(({ stream, first }) => {
    const history = records(db, scope, stream);
    const head = validateSelectedCollectionHistory(history, owners.projectKey, owners.readMaterial, undefined);
    for (const event of history.slice(first)) roots.add(event.payload.corpus_ref);
    return { ref: history[0].ref, name: head.payload.name, head: head.ref };
  });
  const graph = dependentMaterials(owners, roots);
  if (!graph) return null;
  const { related, materials } = graph;
  // Inspect only declarations and linked events. Receipt and execution
  // history are not needed to identify a review candidate.
  const rows = db.prepare(`
    WITH linked(ref) AS (SELECT value FROM json_each(?))
    SELECT * FROM vnext_external_records
    WHERE workspace_id=? AND project_id=? AND (
      kind='work' OR
      (kind='attempt' AND json_extract(payload_json,'$.input_ref') IN linked) OR
      (kind='use' AND json_extract(payload_json,'$.output_ref') IN linked)
    ) ORDER BY stream,sequence LIMIT ?
  `).all(JSON.stringify([...related]), scope.workspace_id, scope.project_id, LIMITS.records + 1);
  if (rows.length > LIMITS.records) fail('external_history_limit', 503);
  const streams = new Map<string, { ref: string; purpose: string; declared_experience: boolean;
    attempt_refs: string[]; use_refs: string[] }>();
  for (const row of rows) {
    const { kind, ref, stream, payload } = parseRecord(row)!;
    if (kind === 'work') {
      streams.set(stream, { ref, purpose: payload.purpose, declared_experience: payload.experience_refs.includes(experienceRef),
        attempt_refs: [], use_refs: [] });
    } else {
      const work = streams.get(stream);
      if (!work) fail('external_saved_state_invalid', 503);
      if (kind === 'attempt') work.attempt_refs.push(ref);
      if (kind === 'use') work.use_refs.push(ref);
    }
  }
  const work = [...streams.values()].filter(w => w.declared_experience || w.attempt_refs.length || w.use_refs.length);
  return { materials, work, collections };
}

export function compareWebExport(data: any, owners: Readers) {
  keys(data, ['project_key', 'corpus_ref', 'export', 'expected']);
  const { projectKey, scope } = owners;
  if (ref(data.project_key) !== projectKey) fail('web_export_target_mismatch', 403);
  const snapshot = owners.inspectCorpus(ref(data.corpus_ref));
  const { experience, materials, corrections } = snapshot.groups[0];
  const sources = experience.payload.sources;
  const basis = sources[0]?.web;
  if (snapshot.groups.length !== 1 || experience.workspace_id !== scope.workspace_id ||
      experience.project_id !== scope.project_id || !experience.operation_key.startsWith('web-import:') ||
      !basis || sources.length !== materials.length) fail('web_export_admission_required', 422);

  const { chain, bodies, current } = checkedWebExport(data.export, data.expected);
  const prior = chain[basis.revision - 1];
  if (current.work_id !== basis.work_id || current.project_id !== basis.project_id ||
      current.workspace_id !== basis.workspace_id || current.author_ref !== basis.author_ref)
    fail('web_export_origin_mismatch');
  if (!prior) fail('web_export_older_than_admission');
  if (prior.fingerprint !== basis.revision_fingerprint) fail('web_export_history_diverged');

  // Reconstruct the actual prefix with its own format and historical bodies.
  // A later export can have a different format or omit a file at its head.
  const prefix = chain.slice(0, prior.revision);
  const digests = historyFiles(prefix);
  const original = exportFiles(prefix, bodies.filter(body => digests.has(body.digest)));
  if (original.fingerprint !== basis.export_fingerprint) fail('web_export_history_diverged');
  const corpus = webCorpus(projectKey, prior, experience, original.fingerprint, experience.payload.conditions);
  const saved = owners.readMaterial(snapshot.corpus_ref);
  if (canonical(saved.metadata) !== canonical(corpus.metadata) || saved.base64 !== corpus.base64)
    fail('web_export_admission_required', 422);

  const files = (sources as ReturnType<typeof webSource>[]).map((source, index) => {
    const before = prior.files?.find(file => file.name === source.web?.file?.name);
    const material = materials[index];
    if (!before || canonical(source) !== canonical(webSource(original, prior, before)) ||
        material.metadata.version !== WEB_ADMISSION_VERSION || material.metadata.source !== canonical(source.web) ||
        material.metadata.sha256 !== before.digest || material.metadata.size !== before.bytes)
      fail('web_export_source_binding_invalid', 503);
    const after = current.files?.find(file => file.name === before.name) ?? null;
    return { material_ref: material.ref, before, after, change: difference(before, after) };
  });
  const changed = files.filter(f => f.change !== 'unchanged').map(f => f.material_ref);
  const candidates = consumers(owners, experience.ref, snapshot.corpus_ref, changed);
  return {
    project_key: projectKey, corpus_ref: snapshot.corpus_ref, corpus_binding: snapshot.binding,
    web_origin: { workspace_id: prior.workspace_id, project_id: prior.project_id, author_ref: prior.author_ref },
    admitted_recorded_at: prior.recorded_at, ingested_at: experience.created_at, supplied_recorded_at: current.recorded_at,
    experience_ref: experience.ref, admitted: { export_fingerprint: original.fingerprint,
      work_id: prior.work_id, revision: prior.revision, fingerprint: prior.fingerprint },
    supplied: data.expected, files, selected_files_changed: changed.length > 0,
    review_candidates: candidates,
    review_status: !candidates ? 'linked_material_limit_exceeded' : changed.length ? 'declared_links_checked' : 'no_selected_file_change',
    native_correction_refs: corrections.map((c: any) => c.ref),
    scope: 'supplied_export_and_declared_native_project_links_only',
    live_web_head_verified: false, supersession: 'unknown', writes: 0,
  };
}
