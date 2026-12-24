// The private stdio tool and a reviewed file reply must identify the same
// return. Keep the original field order, hash and idempotency key on both paths.
import { createHash } from 'node:crypto';
import { readdir } from 'node:fs/promises';
import { basename, dirname } from 'node:path';
import { decodeExchangeText, replaceExchangePassage } from './exchange-text.mjs';
import { digest } from './web-file-client.mjs';

// Use the full permitted history, even when the displayed page ends before
// a return. A closed invitation need not disclose why it closed.
export function requestStatus(client, state, request) {
  if (state.items.some(i => i.kind === 'return' && i.basis?.fingerprint === request.ref.fingerprint))
    return 'return_recorded';
  if (client.participant && state.can_submit !== true) return 'return_closed';
  return 'unanswered';
}

export function textEdit({ item, file, bytes }, args) {
  if (item.kind !== 'request' || file.digest !== args.source_digest)
    throw new Error('Read the selected original and its exact digest first.');
  const source = decodeExchangeText(bytes, file.name);
  const edited = Buffer.from(replaceExchangePassage(source, args.find, args.replacement));
  const body = {
    expected: args.save_base, kind: 'return', basis: item.ref, message: args.review, next_action: args.next_action,
    files: [{ name: file.name, media_type: file.media_type, bytes: edited.length, digest: digest(edited), data: edited.toString('base64') }],
  };
  const h = createHash('sha256').update(JSON.stringify(body)).digest('hex');
  const request_key = [h.slice(0,8), h.slice(8,12), '4'+h.slice(13,16), '8'+h.slice(17,20), h.slice(20,32)].join('-');
  return { h, exactBody: { ...body, request_key }, edited };
}

export async function pendingTextEdits(setup) {
  const prefix = basename(setup) + '.review-pending.';
  return (await readdir(dirname(setup))).filter(name => name === prefix + 'json' ||
    (name.startsWith(prefix) && /^[a-f0-9]{64}\.json$/.test(name.slice(prefix.length))));
}
