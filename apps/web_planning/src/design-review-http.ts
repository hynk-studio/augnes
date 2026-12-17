import type {Access} from './access';
import {binding,exact,fail,headBinding,sameBinding} from './contract';
import {downloadFile,readWork} from './store';
import {assessDesignReview,prepareDesignReview} from './design-review.mjs';

// Read-only, authenticated like the existing host review. The owner downloads
// the original separately and can inspect the returned note before saving.
export async function inspectDesignReview(access:Access, workId:string, input:Record<string,unknown>) {
  const assess = input.action === 'assess';
  exact(input,'workspace_id,project_id,action,index,expected'+(assess?',answer':''));
  if ((!assess && input.action !== 'prepare') || typeof input.index !== 'number' || !Number.isSafeInteger(input.index) || input.index < 0)
    fail('invalid_design_review');
  const expected = binding(input.expected);
  const head = (await readWork(access,workId)).at(-1);
  if (!head) fail('work_not_found',404);
  if (!sameBinding(expected,headBinding(head))) fail('refresh_required',409);
  const source = head.files?.[input.index];
  if (!source || !/\.mp4$/i.test(source.name)) fail('design_recording_missing');
  if (source.bytes<1 || source.bytes>262144) fail('design_recording_missing');
  const {file} = await downloadFile(access,head,input.index);
  const request = await prepareDesignReview({
    origin:access.env.APP_ORIGIN,workspace_id:access.workspace_id,project_id:access.project_id,
    work_id:workId,revision:head.revision,fingerprint:head.fingerprint,
  },file);
  if (!assess) return request;
  try {
    return {note:assessDesignReview(request,input.answer,file,head.revision)};
  } catch (error) {
    if (error instanceof Error && error.message === 'design_review_mismatch') fail('design_review_mismatch',409);
    return fail('invalid_design_review');
  }
}
