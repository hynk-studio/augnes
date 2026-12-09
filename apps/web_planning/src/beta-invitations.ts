import type { SharedHomeAccess } from './access';
import { betaEnabled, betaProjectBindings } from './beta-enrollment';
import { fail, UUID } from './contract';
import { escape } from './page';
import { participationDisclosure } from './participation';

type FileRequestPage = { items: { grant_id: string; brief: string }[]; next: string | null };
type Invitation = { grant_id: string; work_id: string; disclosure: string; disclosure_fingerprint: string };

export async function receivedFileRequests(home:SharedHomeAccess,cursor=''):Promise<FileRequestPage> {
  if(!betaEnabled(home.env) || home.env.PARTICIPATION_MODE!=='verified-recipient-v1')fail('not_found',404);
  if(cursor && !UUID.test(cursor))fail('invalid_cursor');
  // Read only the expressly disclosed brief from a named grant tied to this
  // verified recipient. A later edit to the private work must not replace it.
  const {results}=await home.DB.prepare(`SELECT g.grant_id,g.work_id,g.disclosure,g.disclosure_fingerprint
    FROM web_planning_participation g INDEXED BY web_planning_participation_recipient
    JOIN web_planning_workspace w ON w.workspace_id=g.workspace_id AND w.project_id=g.project_id
    JOIN ${await betaProjectBindings(home.DB)} b ON b.workspace_id=w.workspace_id AND b.project_id=w.project_id AND b.principal_hash=w.owner_login_hash
    JOIN web_planning_revision r ON r.workspace_id=g.workspace_id AND r.project_id=g.project_id AND r.work_id=g.work_id
      AND r.revision=json_extract(g.disclosure,'$.request.revision') AND r.fingerprint=json_extract(g.disclosure,'$.request.fingerprint')
    WHERE g.workspace_id=? AND g.recipient_hash=? AND g.grant_id>? AND g.revoked_at IS NULL AND g.expires>?
      AND w.singleton<>1 AND NOT EXISTS(SELECT 1 FROM web_planning_erased e
        WHERE e.workspace_id=g.workspace_id AND e.project_id=g.project_id AND e.work_id=g.work_id)
    ORDER BY g.grant_id LIMIT 21`).bind(home.env.WORKSPACE_ID,home.principalHash,cursor,Date.now()).all<Invitation>();
  const items=results.slice(0,20).map(row=>({grant_id:row.grant_id,brief:participationDisclosure(row).brief}));
  return {items,next:results.length>20?items[19].grant_id:null};
}

export function fileRequestSection(page:FileRequestPage):string {
  const links=page.items.map(item=>`<li><a href="/participate/${escape(item.grant_id)}">${escape(item.brief)}</a></li>`).join('');
  return `<section id="file-requests" aria-labelledby="file-requests-heading"><h2 id="file-requests-heading">File requests for you</h2>
    ${links?`<ul>${links}</ul>`:'<p>No file requests on this page.</p>'}
    ${page.next?`<a href="/file-requests?cursor=${escape(page.next)}">More file requests</a>`:''}</section>`;
}
