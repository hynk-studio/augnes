// Keep selection review separate from the writer and its pinned environment.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import proposals from '../../apps/web_planning/src/file-name-proposals.cjs';
import { chronicle, contract, files, store, withProject } from './local.mjs';

const usage = 'selection.mjs preview | rename PREVIEW_SHA256 | basis DIR REVISION | read DIR REVISION INDEX REVISION_FINGERPRINT';
const added = file => Object.hasOwn(file, 'text') || Object.hasOwn(file, 'data');

function descriptor(file) {
  if (!added(file)) return files.fileManifest([file])[0];
  if (Object.hasOwn(file, 'text')) {
    contract.exact(file, 'name,role,text');
    assert(typeof file.text === 'string' && file.text.isWellFormed(), 'Expected UTF-8 text');
    file = { name: file.name, role: file.role, data: Buffer.from(file.text).toString('base64') };
  }
  return files.selectedFiles({}, [file]).payload.files[0];
}

function proposed(input) {
  const plan = Object.hasOwn(input, 'setup');
  if (plan) {
    contract.exact(input, Object.hasOwn(input, 'revisions') ? 'setup,revisions' : 'setup');
    assert(input.revisions === undefined || Array.isArray(input.revisions), 'Expected revisions');
  } else {
    contract.exact(input, 'expected,notes,files');
    contract.workRef(input.expected);
  }
  const changes = [];
  let previous = [];
  for (const [step, selection] of (plan ? input.revisions ?? [] : [input]).entries()) {
    if (plan) contract.exact(selection, 'notes,files');
    const entries = selection.files;
    assert(Array.isArray(entries) && entries.length <= files.FILE_COUNT, 'Invalid selection');
    const manifest = entries.map(descriptor);
    const names = proposals.proposedFileNames(entries.filter(f => !added(f)).map(f => f.name),
      entries.filter(added).map(f => f.name));
    let next = 0;
    for (const [index, file] of entries.entries()) {
      if (!added(file)) {
        // Only the writer knows the previous selection of a stand-alone update.
        if (plan) assert(previous.some(f => contract.canonical(f) === contract.canonical(file)),
          'Retained file does not match the previous selection. Review the plan.');
        continue;
      }
      const name = names[next++];
      if (name === file.name) continue;
      changes.push({ selection: plan ? 'revisions[' + step + ']' : 'update', index,
        original: file.name, proposed: name, bytes: manifest[index].bytes, digest: manifest[index].digest });
      file.name = name;
    }
    previous = files.fileManifest(manifest.map((f, i) => ({ ...f, name: entries[i].name })));
  }
  return changes;
}

function review(token) {
  const raw = readFileSync(0);
  const input = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(raw));
  const changes = proposed(input);
  // Bind the exact input and proposed names, including the order of copies.
  const preview_sha256 = 'sha256:' + createHash('sha256').update(raw).update('\0').update(JSON.stringify(changes)).digest('hex');
  if (token === undefined) return { preview_sha256, changes };
  assert(token === preview_sha256, 'Input or suggestions changed. Preview again.');
  return input;
}

async function inspect([dir, revision, index, fingerprint]) {
  assert(/^[1-9]\d*$/.test(revision), 'Expected a saved revision');
  return withProject(dir, 'history', undefined, async ({ chain, request }) => {
    const row = chain[Number(revision) - 1];
    assert(row, 'Unknown revision');
    if (index !== undefined) {
      assert(row.fingerprint === fingerprint, 'Revision changed or wrong project');
      assert(/^(0|[1-9]\d*)$/.test(index) && row.files?.[Number(index)], 'Unknown file index');
      return (await store.downloadFile(await request(), row, Number(index))).bytes;
    }
    const bases = new Map();
    for (const [i, source] of row.sources.entries()) {
      const note = chronicle.chronicleDeclaration(source);
      if (!note?.pin) continue;
      const basis = chain.find(r => r.fingerprint === note.pin && r.revision < row.revision);
      assert(basis, 'Unresolved earlier revision');
      if (!bases.has(note.pin)) bases.set(note.pin, {
        ...contract.reference(basis), cited_by: [],
        files: (basis.files ?? []).map((file, index) => ({ index, ...file })),
      });
      bases.get(note.pin).cited_by.push({ note_index: i, kind: note.kind, source_ref: source.source_ref });
    }
    return { from: contract.reference(row), bases: [...bases.values()] };
  });
}

try {
  const [action, ...args] = process.argv.slice(2);
  const arity = { preview: 0, rename: 1, basis: 2, read: 4 };
  assert(Object.hasOwn(arity, action) && args.length === arity[action], usage);
  const result = action === 'preview' || action === 'rename' ? review(args[0]) : await inspect(args);
  process.stdout.write(action === 'read' ? result : JSON.stringify(result) + '\n');
} catch (error) {
  console.error(error instanceof SyntaxError ? 'Invalid JSON input' : error.message);
  process.exitCode = 1;
}
