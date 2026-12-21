import { cp, lstat, mkdir } from 'node:fs/promises';
import path from 'node:path';

// One browser run, one compiled direct Worker and migration set. Every fresh
// destination gets its own Wrangler ledger. Restarts use that same directory.
export function prepareBrowserDirectStores(ownedRoot, roots, migrate) {
  const prepared = new Map();
  const stopped = new Error('browser_direct_stores_closed');
  const owned = path.resolve(ownedRoot);
  let last = Promise.resolve();
  let closing = false;

  function ownedDirectory(root) {
    const directory = path.resolve(root);
    if (path.dirname(directory) !== owned) {
      throw new Error('owned_direct_runtime_required');
    }
    return directory;
  }

  function prepare(directory) {
    if (closing) throw stopped;
    if (!prepared.has(directory)) {
      last = last.then(async () => {
        if (closing) throw stopped;
        // Refuse existing or partly prepared destinations from any other owner.
        await mkdir(directory);
        await migrate(directory);
      });
      prepared.set(directory, last);
      // A migration can fail before the browser reaches this store. Keep that
      // rejection for its consumer and the run's final cleanup.
      last.catch(() => {});
    }
    return prepared.get(directory);
  }

  for (const directory of roots.map(ownedDirectory)) prepare(directory);
  return {
    ready: root => prepare(ownedDirectory(root)),
    async close(primaryError) {
      closing = true;
      try {
        await last;
      } catch (error) {
        if (error === stopped || error === primaryError) return;
        if (primaryError !== undefined) {
          throw new AggregateError([primaryError, error], 'Browser journey and D1 preparation failed');
        }
        throw error;
      }
    },
  };
}

// Share only a closed, never-used schema within one browser run. Writable
// runtimes, owner identities, ledgers and each destination's subsequent
// changes remain independent. The test root owner collects the seed too.
export function browserStoreCopies(ownedRoot, kind, initialize) {
  if (kind !== 'state' && kind !== 'd1') throw new Error('invalid_store_kind');
  const root = path.resolve(ownedRoot);
  const seed = path.join(root, 'empty-' + kind);
  let ready;
  async function build() {
    await mkdir(seed);
    await initialize(seed); // includes disposal / Wrangler settlement
  }
  return async directory => {
    if (path.dirname(path.resolve(directory)) !== root || path.resolve(directory) === seed)
      throw new Error('owned_store_destination_required');
    await (ready ??= build());
    const parent = await lstat(directory);
    if (!parent.isDirectory()) throw new Error('owned_store_destination_required');
    const target = path.join(directory, kind);
    await cp(path.join(seed, kind), target, {
      recursive: true, force: false, errorOnExist: true,
      async filter(source) {
        const item = await lstat(source);
        if (!item.isDirectory() && !item.isFile()) throw new Error('unexpected_store_entry');
        return true;
      },
    });
  };
}
