import { canonical, fail, hash, reference, type Revision } from "./contract";
import { equal, reassessmentRecord } from "./return-reassessment";
import { exactReturn, returnUse } from "./return-use";
import type { Store } from "./store";

const pageSize = 10;
const choices = `SELECT 'return_use' AS kind, envelope, work_id, revision, fingerprint FROM web_planning_revision
  WHERE workspace_id=? AND project_id=? AND (envelope ->> '$.return_use.returned.fingerprint')=?
    AND (envelope ->> '$.return_use.index')=? AND (work_id,revision)>(?,?)`;
const orderedPage = `ORDER BY work_id, revision LIMIT ${pageSize + 1}`;
// One ordered merge of the two indexes over committing revisions. The explicit
// reassessment index keeps an unmigrated database from scanning project history.
export const returnReferencesQuery = `${choices}
  UNION ALL
  SELECT 'return_reassessment' AS kind, envelope, work_id, revision, fingerprint
  FROM web_planning_revision INDEXED BY web_planning_return_reassessment_evidence
  WHERE workspace_id=? AND project_id=? AND (envelope ->> '$.return_reassessment.evidence.kind')='return'
    AND (envelope ->> '$.return_reassessment.evidence.ref.fingerprint')=?
    AND (envelope ->> '$.return_reassessment.evidence.index')=? AND (work_id,revision)>(?,?)
  ${orderedPage}`;

type ReferenceRow = {
  kind: "return_use" | "return_reassessment";
  envelope: string; work_id: string; revision: number; fingerprint: string;
};

export async function readReturnReferences(
  s: Store, chain: Revision[], origin: ReturnType<typeof exactReturn>, index: number,
  after: {work_id: string; revision: number}, includeReassessments: boolean,
) {
  const returned = reference(origin.returned);
  const args = [s.workspace_id, s.project_id, returned.fingerprint, index, after.work_id, after.revision];
  const query = includeReassessments ? returnReferencesQuery : `${choices} ${orderedPage}`;
  const {results} = await s.DB.prepare(query).bind(...args, ...(includeReassessments ? args : [])).all<ReferenceRow>();
  const rows = results.slice(0, pageSize);
  const revisions = rows.map(row => {
    const r: Revision = JSON.parse(row.envelope);
    const {fingerprint, ...material} = r;
    if (r.workspace_id !== s.workspace_id || r.project_id !== s.project_id || r.author_ref !== s.author_ref ||
        r.work_id !== row.work_id || r.revision !== row.revision || fingerprint !== row.fingerprint ||
        hash(canonical(material)) !== fingerprint || (r.return_use && r.return_reassessment)) fail("history_integrity", 409);
    if (row.kind === "return_use") {
      const use = returnUse(r.return_use, r, r.work_id);
      if (use.index !== index || !equal(use.returned, returned) || !equal(use.original, origin.original) ||
          !equal(use.request, reference(origin.request)) || !equal(use.request_basis, reference(origin.basis)) ||
          !equal(use.contributor ?? null, origin.returned.exchange?.contributor ?? null) ||
          chain[use.source_head.revision-1]?.fingerprint !== use.source_head.fingerprint) fail("invalid_return_origin", 409);
    } else {
      const record = reassessmentRecord(r.return_reassessment, r, r.work_id);
      const {evidence} = record;
      if (record.use.revision >= r.revision || evidence.kind !== "return" || evidence.index !== index ||
          !equal(evidence.ref, returned) || !equal(evidence.file, origin.original.file) ||
          chain[evidence.source_head.revision-1]?.fingerprint !== evidence.source_head.fingerprint) fail("invalid_evidence_selection", 409);
    }
    return r;
  });
  const last = rows.at(-1);
  const next = results.length > pageSize && last ? {work_id: last.work_id, revision: last.revision} : null;
  return {revisions, next};
}

export function returnReferenceView(r: Revision) {
  const destination = reference(r);
  const judgment = r.return_reassessment ?? r.return_use!;
  const {decision, rationale, limits, next_action} = judgment;
  return {kind: r.return_reassessment ? "return_reassessment" : "return_use", destination,
    use: r.return_reassessment?.use ?? (r.return_use?.output ? destination : null),
    goal: r.definition.goal, decision, rationale, limits, next_action};
}
