import { closeSync, constants, fstatSync, openSync, readSync } from 'node:fs';
import graph from '../apps/web_planning/src/news-watch-ai-history.json' with { type: 'json' };
import { invalid, validateNewsLink } from '../apps/web_planning/src/news-watch-link.mjs';

export function reviewLink(text) {
  return validateNewsLink(text, graph);
}

function readProposal(path) {
  const fd = openSync(path, constants.O_RDONLY | constants.O_NONBLOCK);
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > 64 * 1024) return invalid('expected_file_up_to_64_kib');
    const bytes = new Uint8Array(stat.size + 1);
    if (readSync(fd, bytes) !== stat.size) return invalid('incomplete_or_changed_file');
    return reviewLink(new TextDecoder('utf-8', {fatal:true}).decode(bytes.subarray(0, stat.size)));
  } finally {
    closeSync(fd);
  }
}

if (import.meta.main) {
  let result;
  try {
    result = process.argv.length === 3 ? readProposal(process.argv[2]) : invalid('expected_one_proposal_path');
  } catch {
    result = invalid('cannot_read_utf8_file');
  }
  if (result.status === 'invalid') {
    console.error(JSON.stringify(result));
    process.exitCode = 1;
  } else {
    console.log(JSON.stringify(result, null, 2));
  }
}
