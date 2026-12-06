import { mkdir } from 'node:fs/promises';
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
