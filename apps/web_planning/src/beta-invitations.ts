import { login, type SharedHomeAccess } from './access';
import { betaEnabled, betaProjectBindings } from './beta-enrollment';
import { fail, hash, UUID } from './contract';
import { escape } from './page';
import { participationDisclosure } from './participation';

type FileRequestPage = { items: { grant_id: string; brief: string }[]; next: string | null };
type Invitation = { grant_id: string; work_id: string; disclosure: string; disclosure_fingerprint: string };

type InvitationSummary = Invitation & {
  expires:number; head_revision:number; head_fingerprint:string; answer:'own'|'other'|null;
};

async function invitationRows(home:SharedHomeAccess,cursor:string,publicAudience:boolean,withSummary:boolean) {
  if(home.env.PARTICIPATION_MODE!=='verified-recipient-v1' || publicAudience && !betaEnabled(home.env))fail('not_found',404);
  if(cursor && !UUID.test(cursor))fail('invalid_cursor');
  const beta=publicAudience ? `JOIN ${await betaProjectBindings(home.DB)} b ON b.workspace_id=w.workspace_id
    AND b.project_id=w.project_id AND b.principal_hash=w.owner_login_hash` : '';
  const visible=publicAudience ? 'w.singleton<>1' : '(w.singleton<>1 OR (w.project_id=? AND w.author_ref=? AND w.owner_login_hash=?))';
  const scope=publicAudience ? [] : [home.env.PROJECT_ID,home.env.AUTHOR_REF,hash(login(home.env.OWNER_EMAIL)!)];
  const columns=withSummary ? `,g.expires,head.revision AS head_revision,head.fingerprint AS head_fingerprint,
    (SELECT CASE WHEN v.envelope ->> '$.exchange.contributor.grant_id'=g.grant_id
      AND v.envelope ->> '$.exchange.contributor.principal_ref'=g.recipient_hash THEN 'own' ELSE 'other' END
      FROM web_planning_revision v WHERE v.workspace_id=g.workspace_id AND v.project_id=g.project_id AND v.work_id=g.work_id
        AND v.envelope ->> '$.exchange.basis.fingerprint'=r.fingerprint ORDER BY v.revision LIMIT 1) AS answer` : '';
  const current=withSummary ? `JOIN web_planning_revision head ON head.workspace_id=g.workspace_id
    AND head.project_id=g.project_id AND head.work_id=g.work_id AND head.revision=(SELECT MAX(v.revision)
      FROM web_planning_revision v WHERE v.workspace_id=g.workspace_id AND v.project_id=g.project_id AND v.work_id=g.work_id)` : '';
  // The grant owns the disclosed brief. A later change to the private work can
  // close a return but cannot change which title or conditions a recipient sees.
  const {results}=await home.DB.prepare(`SELECT g.grant_id,g.work_id,g.disclosure,g.disclosure_fingerprint${columns}
    FROM web_planning_participation g INDEXED BY web_planning_participation_recipient
    JOIN web_planning_workspace w ON w.workspace_id=g.workspace_id AND w.project_id=g.project_id
    ${beta}
    JOIN web_planning_revision r ON r.workspace_id=g.workspace_id AND r.project_id=g.project_id AND r.work_id=g.work_id
      AND r.revision=json_extract(g.disclosure,'$.request.revision') AND r.fingerprint=json_extract(g.disclosure,'$.request.fingerprint')
    ${current}
    WHERE g.workspace_id=? AND g.recipient_hash=? AND g.grant_id>? AND g.revoked_at IS NULL AND g.expires>?
      AND ${visible} AND NOT EXISTS(SELECT 1 FROM web_planning_erased e
        WHERE e.workspace_id=g.workspace_id AND e.project_id=g.project_id AND e.work_id=g.work_id)
    ORDER BY g.grant_id LIMIT 21`).bind(home.env.WORKSPACE_ID,home.principalHash,cursor,Date.now(),...scope).all<InvitationSummary>();
  return {rows:results.slice(0,20),next:results.length>20?results[19].grant_id:null};
}

export async function receivedFileRequests(home:SharedHomeAccess,cursor=''):Promise<FileRequestPage> {
  const {rows,next}=await invitationRows(home,cursor,true,false);
  return {items:rows.map(row=>({grant_id:row.grant_id,brief:participationDisclosure(row).brief})),next};
}

export async function fileRequestSummaries(home:SharedHomeAccess,cursor:string,publicAudience:boolean) {
  const {rows,next}=await invitationRows(home,cursor,publicAudience,true);
  return {items:rows.map(row=>{
    const disclosure=participationDisclosure(row);
    const canSubmit=row.answer===null && row.head_revision===disclosure.expected.revision &&
      row.head_fingerprint===disclosure.expected.fingerprint;
    return {grant_id:row.grant_id,brief:disclosure.brief,next_action:disclosure.next_action,request:disclosure.request,
      expires:row.expires,returned:row.answer==='own',can_submit:canSubmit};
  }),next};
}

export function fileRequestSection(page:FileRequestPage):string {
  const links=page.items.map(item=>`<li><a href="/participate/${escape(item.grant_id)}" translate="no" dir="auto">${escape(item.brief)}</a></li>`).join('');
  return `<section id="file-requests" aria-labelledby="file-requests-heading"><h2 id="file-requests-heading">File requests for you</h2>
    ${links?`<ul>${links}</ul>`:'<p>No file requests on this page.</p>'}
    ${page.next?`<a href="/file-requests?cursor=${escape(page.next)}">More file requests</a>`:''}</section>`;
}
