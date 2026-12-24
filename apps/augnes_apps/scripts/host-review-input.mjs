import { constants } from 'node:fs';
import { open } from 'node:fs/promises';

// Read the selected regular file from one handle. Never block on a pipe or
// read the rest of a file that grows past its limit between stat and read.
export async function readReviewFile(path, maxBytes) {
  if (!Number.isSafeInteger(maxBytes) || maxBytes > 64 * 1024) throw invalid();
  return readReviewSource(path, maxBytes);
}

const invalid = () => new Error('Choose a readable regular review file within the size limit.');

// A selected portable project or original recording can be larger than the
// setup and response files. Keep the smaller limit on all existing callers.
export async function readReviewSource(path, maxBytes) {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1 || maxBytes > 16 * 1024 * 1024) throw invalid();
  const handle = await open(path, constants.O_RDONLY | constants.O_NONBLOCK | constants.O_NOFOLLOW).catch(() => { throw invalid(); });
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size < 1 || stat.size > maxBytes) throw invalid();
    const buffer = Buffer.alloc(stat.size + 1);
    let offset = 0;
    while (offset < buffer.length) {
      const { bytesRead } = await handle.read(buffer, offset, buffer.length - offset);
      if (!bytesRead) break;
      offset += bytesRead;
    }
    if (offset !== stat.size) throw invalid();
    return buffer.subarray(0, offset);
  } catch { throw invalid(); }
  finally { await handle.close(); }
}
