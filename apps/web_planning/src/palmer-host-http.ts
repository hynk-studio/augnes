import type {Access} from './access';
import {binding,exact,fail,headBinding,sameBinding} from './contract';
import {readWork} from './store';
import csv from './agentic-review-data.csv.txt?raw';
import {supportedReviewHost} from './palmer-review-basis.mjs';
import {prepareHostPacket,sameHostReviewBinding} from './palmer-host-exchange.mjs';
import {preparePalmerEvidence,serializePalmerHostReview} from './palmer-host-review.mjs';

// Read-only preparation and assessment. The owner stages and saves the returned review in the normal editor.
export async function inspectPalmerHostReview(access: Access, workId: string, input: Record<string,unknown>) {
  const assess = input.action === 'assess';
  exact(input, 'workspace_id,project_id,action,host,expected' + (assess ? ',answer' : ''));
  if ((!assess && input.action !== 'prepare') || !supportedReviewHost(input.host)) fail('invalid_review_request');
  const expected = binding(input.expected);
  const head = (await readWork(access,workId)).at(-1);
  if (!head) fail('work_not_found',404);
  if (!sameBinding(expected,headBinding(head))) fail('refresh_required',409);
  const evidence = await preparePalmerEvidence(new TextEncoder().encode(csv));
  const packet = await prepareHostPacket({origin:access.env.APP_ORIGIN,workspace_id:access.workspace_id,
    project_id:access.project_id,work_id:workId,revision:head.revision,fingerprint:head.fingerprint},input.host,evidence);
  if (!assess) return packet;
  exact(input.answer,'binding,claims');
  if (!sameHostReviewBinding(input.answer.binding,packet.binding)) fail('review_binding_mismatch',409);
  try { return {text:serializePalmerHostReview(evidence,input.host,input.answer.claims)}; }
  catch { return fail('invalid_review_claims'); }
}
