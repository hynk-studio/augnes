// Local, read-only transport for an isolated owner Worker. The review register
// is supplied separately. Never enumerate a directory or infer a permission.
//
// Use a trusted directory outside the checkout and keep private inputs there.
// Store one canonical UTF-8 observation per <source>-<sha256>.json, with no
// trailing newline. The digest covers those exact bytes. The Worker also
// verifies the citation IDs and rejects noncanonical number spellings.
//
// In the local harness, set env.AGENT_WATCH_REVIEW to
// {register, store: localReviewStore(directory)}. The register contains the
// PrivateReview identity and source grants. Each previous observation needs
// its own grant. Remove the binding to disable the reader, or hold one source
// and reload. See test-agent-watch-local-store.mjs for a synthetic example.
import {constants} from "node:fs";
import {lstat,open} from "node:fs/promises";
import {join,resolve} from "node:path";

export function localReviewStore(directory) {
  const root = resolve(directory);
  return {
    async get(key,signal,maxBytes) {
      signal.throwIfAborted();
      if (!/^(census|api|models|world)-[a-f0-9]{64}\.json$/.test(key)) return null;
      const path = join(root,key);
      const info = await lstat(path);
      if (!info.isFile() || info.size > maxBytes) return null;
      signal.throwIfAborted();
      const file = await open(path,constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
      try {
        const actual = await file.stat();
        if (!actual.isFile() || actual.dev!==info.dev || actual.ino!==info.ino || actual.size!==info.size) return null;
        // One extra byte detects growth without an unbounded read. The Worker
        // checks the digest and decodes the exact bytes as canonical UTF-8.
        const chunks = [];
        for await (const chunk of file.createReadStream({signal,start:0,end:info.size,autoClose:false})) chunks.push(chunk);
        signal.throwIfAborted();
        const bytes = Buffer.concat(chunks);
        return bytes.length===info.size ? bytes : null;
      } finally { await file.close(); }
    }
  };
}
