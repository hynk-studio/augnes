import { setTimeout as delay } from "node:timers/promises";
import Database from "better-sqlite3";

// A synchronous busy handler would block a local writer that needs this event
// loop to finish its transaction. Keep each probe nonblocking and restore the
// connection's configured timeout before yielding or returning.
function tryBeginWrite(db: Database.Database, busyTimeoutMs: number) {
  db.pragma("busy_timeout = 0");
  try {
    db.exec("BEGIN IMMEDIATE");
  } finally {
    db.pragma(`busy_timeout = ${busyTimeoutMs}`);
  }
}

export async function beginRepositoryWorkTransaction(
  db: Database.Database,
  write: boolean,
  onConflict: () => never,
) {
  if (db.inTransaction) onConflict();
  if (!write) {
    db.exec("BEGIN");
    return;
  }

  const busyTimeoutMs = Number(db.pragma("busy_timeout", { simple: true }));
  const deadline = performance.now() + busyTimeoutMs;
  let delayMs = 1;
  for (;;) {
    try {
      tryBeginWrite(db, busyTimeoutMs);
      return;
    } catch (error) {
      if (!(error instanceof Database.SqliteError) || !/^SQLITE_BUSY(?:_|$)/u.test(error.code)) throw error;
      const remainingMs = deadline - performance.now();
      if (remainingMs <= 0) throw error;
      // As with SQLite's busy handler, the last wait earns one immediate probe.
      await delay(Math.min(delayMs, remainingMs));
      if (db.inTransaction) onConflict();
      delayMs = Math.min(delayMs * 2, 50);
    }
  }
}
