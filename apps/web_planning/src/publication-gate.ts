import type { Scope } from "./contract";
import type { Database, Statement } from "./store";

export const publicationNow = "CAST(round((julianday('now')-2440587.5)*86400000) AS INTEGER)";
export const livePublicationAudience = `EXISTS (SELECT 1 FROM web_planning_continuation g WHERE
  g.workspace_id=? AND g.project_id=? AND g.work_id=? AND g.grant_id=? AND g.issuer_hash=? AND g.recipient_hash=?
  AND g.max_updates=0 AND g.revoked_at IS NULL AND g.expires>${publicationNow})
  AND NOT EXISTS (SELECT 1 FROM web_planning_continuation other WHERE other.workspace_id=? AND other.project_id=?
    AND other.work_id=? AND other.recipient_hash<>? AND other.revoked_at IS NULL AND other.expires>${publicationNow})`;

export function audienceBindings(s:Scope, destination:string, grant:string, issuer:string, recipient:string) {
  return [s.workspace_id,s.project_id,destination,grant,issuer,recipient,s.workspace_id,s.project_id,destination,recipient];
}

export interface PublicationGate {
  id:string; version:number; material:string; issuer:string; recipient:string; grant:string;
  after:number; sourceId:string; proof:{digest:string;bytes:ArrayBuffer}[]; outputs:{digest:string;bytes:ArrayBuffer}[];
}

// All four bindings are ordinary-size files. Chunked storage for any of their
// digests is incompatible, including stray parts alongside an inline body.
const fileKey = "f.workspace_id=? AND f.project_id=? AND f.work_id=? AND f.digest=?";
const hasParts = `EXISTS (SELECT 1 FROM web_planning_file_part part WHERE part.workspace_id=f.workspace_id
  AND part.project_id=f.project_id AND part.work_id=f.work_id AND part.digest=f.digest)`;
const sourceBody = `EXISTS (SELECT 1 FROM web_planning_file f WHERE ${fileKey} AND f.body=? AND NOT ${hasParts})`;
// The common file writer deduplicates by digest. Permit reuse only when the
// existing destination bytes are exactly those the mandate authorized.
const compatibleOutput = `NOT EXISTS (SELECT 1 FROM web_planning_file f WHERE ${fileKey} AND (f.body IS NOT ? OR ${hasParts}))`;
export const publicationWriteGate = `EXISTS (SELECT 1 FROM web_planning_return_publication p WHERE
  p.mandate_id=? AND p.version=? AND p.material_fingerprint=? AND p.destination_work_id=?
  AND p.revoked_at IS NULL AND p.released_revision IS NULL AND p.starts<=${publicationNow} AND p.expires>${publicationNow})
  AND ${publicationNow}>? AND ${livePublicationAudience}
  AND EXISTS (SELECT 1 FROM web_planning_workspace WHERE workspace_id=? AND project_id=? AND owner_login_hash=? AND author_ref=?)
  AND ${sourceBody} AND ${sourceBody} AND ${compatibleOutput} AND ${compatibleOutput}`;
export function publicationWriteBindings(s:Scope, dest:string, gate:PublicationGate) {
  return [gate.id,gate.version,gate.material,dest,gate.after,...audienceBindings(s,dest,gate.grant,gate.issuer,gate.recipient),
    s.workspace_id,s.project_id,gate.issuer,s.author_ref,
    ...gate.proof.flatMap(file=>[s.workspace_id,s.project_id,gate.sourceId,file.digest,file.bytes]),
    ...gate.outputs.flatMap(file=>[s.workspace_id,s.project_id,dest,file.digest,file.bytes])];
}

export function recordPublication(db:Database, s:Scope, dest:string, revision:number, fingerprint:string, gate:PublicationGate):Statement {
  return db.prepare(`UPDATE web_planning_return_publication SET released_revision=?, released_fingerprint=?
    WHERE mandate_id=? AND version=? AND material_fingerprint=? AND released_revision IS NULL
      AND EXISTS(SELECT 1 FROM web_planning_revision WHERE workspace_id=? AND project_id=? AND work_id=?
        AND revision=? AND fingerprint=? AND request_key=?)`)
    .bind(revision,fingerprint,gate.id,gate.version,gate.material,s.workspace_id,s.project_id,dest,revision,fingerprint,gate.id);
}
