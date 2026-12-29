// Optional coordination across Linux development worktrees sharing /tmp.
// This entry point is outside Local Canonical admission and receipt handling.
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { closeSync, constants, fstatSync, lstatSync, mkdirSync, openSync, readdirSync, rmdirSync } from "node:fs";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { observe, report } from "./linux-focused-observer.mjs";

const BUSY = 75;

function openLane(directory) {
  try { mkdirSync(directory, { mode: 0o700 }); }
  catch (error) { if (error.code !== "EEXIST") throw error; }
  return openSync(directory, constants.O_DIRECTORY | constants.O_NOFOLLOW | constants.O_RDONLY);
}

function validate(directory, fd) {
  const target = lstatSync(directory);
  const held = fstatSync(fd);
  if (!target.isDirectory() || target.dev !== held.dev || target.ino !== held.ino ||
      held.uid !== process.getuid() || (held.mode & 0o7777) !== 0o700) {
    throw new Error("untrusted coordination directory");
  }
}

// The kernel lock belongs to the open file description shared with flock.
// Never delete or replace the directory, even after a successful run.
async function acquire(directory, fd, waitMs, start) {
  validate(directory, fd);
  const mode = waitMs ? ["-w", String(waitMs / 1000)] : ["-n"];
  const lock = spawn("/usr/bin/flock", [...mode, "-E", String(BUSY), "3"], {
    stdio: ["ignore", "ignore", "ignore", fd], timeout: waitMs + 1_000, killSignal: "SIGKILL",
  });
  const [status] = await once(lock, "close");
  if (status === BUSY) return waitMs ? "deadline" : "busy";
  if (status !== 0) throw new Error("flock unavailable");
  validate(directory, fd);
  // A dead parent's closed descriptor says nothing about detached children
  // or their cleanup. Keep a separate interruption fence on the locked inode.
  if (readdirSync(`/proc/self/fd/${fd}`).length) return "unsettled";
  if (waitMs && performance.now() - start >= waitMs) return "deadline";
  return null;
}

export async function runFocused(directory, waitMs, run) {
  const start = performance.now();
  const elapsed = () => Math.round(performance.now() - start);
  const runId = randomUUID();
  let fd, marker, reason;
  try {
    try {
      fd = openLane(directory);
      reason = await acquire(directory, fd, waitMs, start);
      if (!reason) {
        marker = `/proc/self/fd/${fd}/running-${runId}`;
        mkdirSync(marker, { mode: 0o700 });
      }
    } catch { reason = "unavailable"; }
    if (reason) {
      report({ event: "not_started", reason, wait_ms: elapsed() });
      return reason === "busy" || reason === "deadline" ? BUSY : 2;
    }
    report({ event: "admitted", run_id: runId, wait_ms: elapsed() });
    let settled = false;
    try {
      const stop = observe();
      try { await run(); }
      finally { stop(); }
      // A nonzero result can include a cleanup refusal.
      if (!process.exitCode) {
        rmdirSync(marker);
        settled = true;
      }
      return process.exitCode ?? 0;
    } finally {
      if (!settled) report({ event: "unsettled", run_id: runId });
    }
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}

function parse(args) {
  let waitMs = 0;
  if (args[0] === "--wait-seconds") {
    if (!/^(0|[1-9]\d{0,2})$/.test(args[1]) || Number(args[1]) > 600) return null;
    waitMs = Number(args[1]) * 1000;
    args = args.slice(2);
  }
  const [suite, focus] = args;
  if (args.length > 2 || !["authority", "integration", "integration-supporting"].includes(suite)) return null;
  if (args.length === 2 && !(suite === "authority" && focus === "--reviewed-revision-only" ||
      suite === "integration" && ["--project-work-only", "--external-response-only"].includes(focus))) return null;
  return { waitMs, args };
}

if (import.meta.main === undefined) throw new Error("Use a supported Node version");
if (import.meta.main) {
  const options = parse(process.argv.slice(2));
  if (!options || process.platform !== "linux") {
    report({ event: "not_started", reason: options ? "unsupported_host" : "invalid_arguments" });
    process.exitCode = 2;
  } else {
    const directory = "/tmp/augnes-focused-verification-" + process.getuid();
    process.exitCode = await runFocused(directory, options.waitMs, async () => {
      const runner = new URL("./run-canonical-test-suite.mjs", import.meta.url);
      process.argv = [process.execPath, fileURLToPath(runner), ...options.args];
      await import(runner);
    });
  }
}
