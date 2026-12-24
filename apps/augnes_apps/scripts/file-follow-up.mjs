import { isDeepStrictEqual } from 'node:util';
import { decodeExchangeText, editableExchangeName } from './exchange-text.mjs';
import { digest } from './web-file-client.mjs';

// Keep a follow-up on the owner's existing task. Only the selected returned
// bytes and the new question go into the new request. No invitation is created.
export async function reviewFollowUp(client, state, version, name, question) {
  if (client.participant) throw Error('Use the owner task setup for a follow-up request.');
  const matches = state.items.filter((i) => String(i.ref.revision) === version);
  const source = matches[0];
  if (
    state.work_id !== client.work_id ||
    matches.length !== 1 ||
    source.kind !== 'return' ||
    !Number.isSafeInteger(source.ref.revision) ||
    source.ref.revision > state.head.revision ||
    source.ref.work_id !== client.work_id ||
    source.files.filter((f) => f.name === name).length !== 1
  )
    throw Error('Choose one listed return version and filename in this task.');
  const original = state.items.find((i) => i.kind === 'request' && isDeepStrictEqual(i.ref, source.basis));
  if (
    !original ||
    original.ref.work_id !== client.work_id ||
    !Number.isSafeInteger(original.ref.revision) ||
    original.ref.revision < 1 ||
    original.ref.revision >= source.ref.revision
  )
    throw Error('The original request for this return could not be confirmed.');
  const prefix = 'Follow-up to return v' + version + ' for request v' + original.ref.revision + '. ';
  const message = prefix + question.trim();
  const { item, file, bytes } = await client.get(source.ref.revision, name, (candidate) => {
    if (candidate.bytes > 32768 || !editableExchangeName(candidate.name))
      throw Error('Choose one returned Markdown or plain text file up to 32 KiB.');
  });
  if (!isDeepStrictEqual(item, source)) throw Error('The selected return changed. Review it again.');
  const selected = { name: file.name, media_type: file.media_type, bytes: file.bytes, digest: file.digest };
  const preview = {
    outcome: 'preview',
    access: 'owner',
    project: client.project,
    work_id: client.work_id,
    task: state.task,
    save_base: state.head,
    original: original.ref,
    returned: source.ref,
    previous_review: item.message,
    suggested_next_action: item.next_action,
    message,
    file: { ...selected, text: decodeExchangeText(bytes, file.name) },
  };
  const confirmation = digest(JSON.stringify(['follow-up', client.setupDigest, preview]));
  const body = {
    expected: state.head,
    kind: 'request',
    basis: null,
    message,
    next_action: '',
    files: [{ ...selected, data: bytes.toString('base64') }],
  };
  return { preview: { ...preview, confirmation }, body };
}
