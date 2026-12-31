// Environment B. One local work history, advanced by one explicit save at a time.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { openDatabase, storedEnvironment } from './environment.mjs';

// The original version must be discoverable even if this checkout's Web modules have changed.
const { chronicle, contract, files, readWorkResume, store, withProject } =
  process.argv[2] === 'environment' ? {} : await import('./local.mjs');

const usage = `node scripts/project-study/cli.mjs
  create NEW_DIR PLAN.json
  environment DIR
  resume DIR
  append DIR UPDATE.json
  history DIR
  read DIR REVISION FILE_INDEX
  export DIR
Use - for JSON from stdin. See scripts/project-study/README.md.`;

function fields(input, allowed) {
  assert(input && typeof input === 'object' && !Array.isArray(input) &&
    Object.keys(input).every(k => allowed.includes(k)), 'Unexpected study fields');
}

function noteInput(note, chain) {
  fields(note, ['kind', 'source', 'text', 'basis', 'observed_at']);
  const { kind, source, text, basis, observed_at = null } = note;
  assert(typeof source === 'string' && source.trim() && !source.includes('|'), 'Invalid note source');
  if (kind === 'Next check' || kind === 'Open question') {
    assert(basis === undefined, 'Use a Chronicle note to link earlier work');
    return { label: kind, source, text, observed_at, provenance: 'user_declaration' };
  }
  assert(chronicle.chronicleKinds.includes(kind), 'Unknown Chronicle kind');
  if (basis !== undefined) {
    assert(Number.isSafeInteger(basis) && basis >= 1 && basis <= chain.length, 'Unknown basis revision');
  }
  const pin = basis === undefined ? null : chain[basis - 1].fingerprint;
  return chronicle.chronicleNote(kind, null, pin, source.trim(), text, observed_at);
}

function fileInput(file) {
  if (!Object.hasOwn(file, 'text')) return file;
  contract.exact(file, 'name,role,text');
  assert(typeof file.text === 'string' && file.text.isWellFormed(), 'Expected UTF-8 text');
  return { name: file.name, role: file.role, data: Buffer.from(file.text).toString('base64') };
}

async function save(ctx, update) {
  const { chain, request, id } = ctx;
  const prior = chain.at(-1);
  const access = await request();
  const { notes, files: selection } = update;
  assert(Array.isArray(notes) && notes.length && Array.isArray(selection), 'Select notes and files explicitly');
  const draft = contract.normalizePayload(access, prior.definition, notes.map(n => noteInput(n, chain)));
  assert.equal(draft.sources.length, notes.length, 'Duplicate notes');
  for (const source of draft.sources) {
    if (!['Next check', 'Open question'].includes(source.why_included)) {
      assert(chronicle.chronicleDeclaration(source), 'Invalid Chronicle note');
    }
  }
  const { payload, bodies } = files.selectedFiles(draft, selection.map(fileInput), prior);
  const revision = contract.makeRevision(access, id, contract.headBinding(prior), randomUUID(),
    payload, new Date().toISOString());
  await store.append(access, chain, revision, undefined, bodies);
  chain.push(revision);
}

function describe(row, pins) {
  const notes = row.sources.map(source => {
    const note = chronicle.chronicleDeclaration(source);
    if (!note) {
      const { label, source: by, text, observed_at } = contract.selectedWorkSourceInput(source);
      return { kind: label, source: by, text, observed_at };
    }
    return { kind: note.kind, source: note.source, text: note.text, observed_at: note.observed_at,
      ...(note.pin ? { basis: pins.get(note.pin) } : {}) };
  });
  return { ...contract.reference(row), recorded_at: row.recorded_at, notes, files: row.files ?? [] };
}

async function execute(ctx, command, input, args) {
  const { request, id, chain } = ctx;
  if (command === 'create') {
    for (const revision of input.revisions ?? []) {
      contract.exact(revision, 'notes,files');
      await save(ctx, revision);
    }
  } else if (command === 'append') {
    contract.exact(input, 'expected,notes,files');
    const expected = contract.workRef(input.expected);
    assert(contract.canonical(expected) === contract.canonical(contract.reference(chain.at(-1))),
      'Project or head changed. Resume and review before saving.');
    await save(ctx, input);
  }
  if (command === 'create' || command === 'append' || command === 'export') {
    // Conditional inserts can be no-ops. Check the actual history and all attachment
    // bytes in the same snapshot before returning success or committing a write.
    const access = await request();
    const saved = command === 'export' ? chain : await store.readWork(access, id);
    const hasFiles = saved.some(r => r.files !== undefined);
    const data = hasFiles ? await store.completeExport(access, saved) : contract.exportWork(saved);
    const verified = hasFiles ? files.validateFileExport(access, data).chain : contract.validateExport(access, data);
    assert.deepEqual(verified, chain, 'Saved history mismatch');
    if (command === 'export') return data;
  }
  if (command === 'read') {
    const [revision, index] = args;
    assert(/^[1-9]\d*$/.test(revision) && chain[revision - 1] && /^(0|[1-9]\d*)$/.test(index),
      'Expected a saved revision and a zero-based file index');
    return (await store.downloadFile(await request(), chain[revision - 1], Number(index))).bytes;
  }
  const pins = new Map(chain.map(row => [row.fingerprint, row.revision]));
  if (command === 'history') return chain.map(row => describe(row, pins));
  const current = chain.at(-1);
  const resume = await readWorkResume(await request(), chain);
  const { notes, files: selected } = describe(current, pins);
  return { name: ctx.name, project_id: current.project_id, definition: current.definition,
    head: resume.head, next_steps: resume.next_steps, resume, notes, files: selected };
}

async function main([command, dir, ...args]) {
  if (command === '--help') return console.log(usage);
  if (command === 'environment') {
    assert(dir && !args.length, usage);
    const db = openDatabase(dir, true);
    try {
      console.log(JSON.stringify(storedEnvironment(db).metadata));
    } finally {
      db.close();
    }
    return;
  }
  const arity = { create: 1, append: 1, resume: 0, history: 0, read: 2, export: 0 };
  assert(dir && Object.hasOwn(arity, command) && args.length === arity[command], usage);
  const input = arity[command] === 1 ? JSON.parse(readFileSync(args[0] === '-' ? 0 : args[0], 'utf8')) : null;
  if (command === 'create') {
    fields(input, ['setup', 'revisions']);
    fields(input.setup, ['name', 'purpose', 'judgment', 'unfinished', 'next_action', 'success_criterion']);
    assert(input.revisions === undefined || Array.isArray(input.revisions), 'Expected an array of seed revisions');
  }
  const output = await withProject(dir, command, command === 'create' ? input : undefined,
    ctx => execute(ctx, command, input, args));
  process.stdout.write(command === 'read' ? output : JSON.stringify(output) + '\n');
}

main(process.argv.slice(2)).catch(error => {
  console.error(error instanceof SyntaxError ? 'Invalid JSON input' : error.message);
  process.exitCode = 1;
});
