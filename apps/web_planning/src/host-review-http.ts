import type {Access} from './access';
import {binding,exact,fail,headBinding,sameBinding} from './contract';
import {downloadFile,readWork} from './store';
import {FILE_LIMIT} from './files';
import {prepareRecordingReview,assessRecordingReview} from './recording-review.mjs';
import csv from './agentic-review-data.csv.txt?raw';
import {supportedReviewHost} from './palmer-review-basis.mjs';
import {prepareHostPacket,sameHostReviewBinding} from './palmer-host-exchange.mjs';
import {preparePalmerEvidence,serializePalmerHostReview} from './palmer-host-review.mjs';

// Read-only preparation and assessment. The owner stages and saves the returned review in the normal editor.
export async function inspectHostReview(access: Access, workId: string, input: Record<string,unknown>) {
  const assess = input.action === 'assess';
  const recording = input.kind === 'recording';
  const fields = recording ? 'kind,index,question' : 'host';
  exact(input, 'workspace_id,project_id,action,expected,' + fields + (assess ? ',answer' : ''));
  if ((!assess && input.action !== 'prepare') || (!recording && !supportedReviewHost(input.host))) fail('invalid_review_request');
  const expected = binding(input.expected);
  const head = (await readWork(access,workId)).at(-1);
  if (!head) fail('work_not_found',404);
  if (!sameBinding(expected,headBinding(head))) fail('refresh_required',409);
  const target = {origin:access.env.APP_ORIGIN,workspace_id:access.workspace_id,
    project_id:access.project_id,work_id:workId,revision:head.revision,fingerprint:head.fingerprint};
  if (recording) {
    const {index,question} = input;
    if (typeof index !== 'number' || !Number.isSafeInteger(index) || index < 0 || typeof question !== 'string')
      fail('invalid_recording_review');
    const source = head.files?.[index];
    if (!source || !/\.mp4$/i.test(source.name) || source.bytes < 1 || source.bytes > FILE_LIMIT) fail('recording_missing');
    // Verify the stored bytes again at assessment. No answer may supply a file path or digest for lookup.
    const {file} = await downloadFile(access,head,index);
    try {
      const packet = await prepareRecordingReview(target,file,question);
      if (!assess) return packet;
      return {note:assessRecordingReview(packet,input.answer,file,head.revision)};
    } catch (error) {
      if (error instanceof Error && error.message === 'recording_review_mismatch') fail(error.message,409);
      if (error instanceof Error && error.message === 'invalid_recording_review') fail(error.message);
      throw error;
    }
  }
  const evidence = await preparePalmerEvidence(new TextEncoder().encode(csv));
  const packet = await prepareHostPacket(target,input.host,evidence);
  if (!assess) return packet;
  exact(input.answer,'binding,claims');
  if (!sameHostReviewBinding(input.answer.binding,packet.binding)) fail('review_binding_mismatch',409);
  try { return {text:serializePalmerHostReview(evidence,input.host,input.answer.claims)}; }
  catch { return fail('invalid_review_claims'); }
}
