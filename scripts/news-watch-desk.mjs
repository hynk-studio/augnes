#!/usr/bin/env node
// A file-only adapter for private notes. The caller controls versioned storage.
// Never write a second journal, touch a production database, or schedule a poll.
import { closeSync, constants, fstatSync, openSync, readSync } from 'node:fs';
import { candidate, digest, edition, rediscover, requireThat as check } from './news-watch-editorial.mjs';
import { inputs, opening, replay } from './news-watch-journal.mjs';

const fence = '```news-watch-desk';
export function block(events) {
  return [fence, ...events.map(e => JSON.stringify(e)), '```'].join('\n');
}

export function parseLedger(text) {
  const records = [];
  let active = false;
  for (const line of text.split(/\r?\n/u)) {
    if (!active) {
      if (line === fence) active = true;
    } else if (line === '```') active = false;
    else if (line.trim()) {
      try {
        records.push(JSON.parse(line));
      } catch {
        throw new Error('invalid or incomplete desk record');
      }
    }
  }
  check(!active && records.length > 0, 'missing or incomplete desk block');
  return records;
}

function readFile(file) {
  const fd = openSync(file, constants.O_RDONLY | constants.O_NONBLOCK);
  try {
    const stat = fstatSync(fd);
    check(stat.isFile() && stat.size <= 16 * 1024 * 1024, 'expected a file up to 16 MiB');
    const data = Buffer.alloc(stat.size + 1);
    check(readSync(fd, data) === stat.size, 'input changed during read');
    return new TextDecoder('utf-8', { fatal:true }).decode(data.subarray(0, stat.size));
  } finally {
    closeSync(fd);
  }
}

const readJSON = file => JSON.parse(readFile(file));

export function run([command, ...args]) {
  if (['candidate', 'discover', 'edition'].includes(command) && args.length === 1) {
    return ({ candidate, discover:rediscover, edition })[command](readJSON(args[0]));
  }
  const independent = args[0] === '--expect';
  if (command === 'open') check(independent, 'open requires --expect and a private asset pin file');
  const pinFile = independent ? args[1] : null;
  if (independent) args = args.slice(2);
  const [register, assets, instant, ledger, expectedVersion, batch] = args;
  check(({ open:3, inspect:4, prepare:6 })[command] === args.length, 'see docs/NEWS_WATCH_DESK.md');
  const markdown = command === 'open' ? null : readFile(ledger);
  const [header, ...events] = markdown === null ? [] : parseLedger(markdown);
  // Only an existing trusted ledger may resume from its own pin. Never fall
  // back to that header if an independent pin was supplied but failed.
  const pin = independent ? readJSON(pinFile) : { edition:header.assetEdition, digest:header.assets };
  const config = inputs(readJSON(register), readJSON(assets), pin);
  if (command === 'open') return block([opening(instant, config)]);
  const version = digest(markdown);
  const report = replay(header, events, config, instant);
  if (command === 'inspect') return { version, assetCheck:independent ? 'external' : 'ledger', ...report };
  check(expectedVersion === version, 'stale ledger');
  check(events.every(e => Date.parse(e.at) <= Date.parse(instant)), 'future entry in ledger');
  const incoming = readJSON(batch);
  check(Array.isArray(incoming) && incoming.length, 'expected a nonempty event array');
  const after = replay(header, [...events, ...incoming], config, instant);
  const known = new Set(events.map(e => e.id));
  const fresh = incoming.filter(e => {
    if (known.has(e.id)) return false;
    known.add(e.id);
    return true;
  });
  check(after.events === report.events + fresh.length &&
    incoming.every(e => Date.parse(e.at) <= Date.parse(instant)), 'future event or partial replay');
  return fresh.length ? block(fresh) : '';
}

if (import.meta.main) {
  try {
    const result = run(process.argv.slice(2));
    if (typeof result !== 'string') console.log(JSON.stringify(result, null, 2));
    else if (result) console.log(result);
  } catch (error) {
    // Parser and filesystem exceptions can contain private input.
    const detail = error.constructor === Error ? error.message : 'check local files and JSON';
    console.error('Cannot process desk input: ' + detail);
    process.exitCode = 1;
  }
}
