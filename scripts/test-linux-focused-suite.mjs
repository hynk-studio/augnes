import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, rmdirSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { runFocused } from "./run-linux-focused-suite.mjs";

if (process.platform !== "linux") {
  console.log("Linux focused suite checks require Linux");
} else {
  const root = mkdtempSync(join(tmpdir(), "ag-focus-test-"));
  const entry = new URL("./run-linux-focused-suite.mjs", import.meta.url);
  const lane = join(root, "lane");
  const invoke = args => {
    const result = spawnSync(process.execPath, args, {
      cwd: root, encoding: "utf8", timeout: 5_000, killSignal: "SIGKILL",
    });
    assert.ifError(result.error);
    return result;
  };
  const probe = (body, directory = lane, wait = 0) => invoke([
    "--input-type=module", "-e", `
      import { runFocused } from ${JSON.stringify(entry.href)};
      process.exitCode = await runFocused(${JSON.stringify(directory)}, ${wait}, async () => {
        console.log("entered");
        ${body}
      });
    `,
  ]);
  const refused = (result, reason, status) => {
    assert.equal(result.status, status, result.stderr);
    assert.equal(result.stdout, "");
    const event = JSON.parse(result.stderr).linux_focused;
    assert.equal(event.event, "not_started");
    assert.equal(event.reason, reason);
  };
  try {
    for (const args of [["unknown"], ["authority", "--external-response-only"],
      ["--wait-seconds", "601", "integration"], ["integration", "--project-work-only", "extra"]]) {
      refused(invoke([fileURLToPath(entry), ...args]), "invalid_arguments", 2);
    }

    assert.equal(await runFocused(lane, 0, async () => {
      assert.match(readdirSync(lane).join(","), /^running-[0-9a-f-]{36}$/);
      refused(probe(""), "busy", 75);
      refused(probe("", lane, 100), "deadline", 75);
    }), 0);
    assert.deepEqual(readdirSync(lane), []);
    assert.equal(probe("").status, 0);

    const unsafe = join(root, "unsafe");
    mkdirSync(unsafe);
    chmodSync(unsafe, 0o755);
    refused(probe("", unsafe), "unavailable", 2);
    const alias = join(root, "alias");
    symlinkSync(lane, alias);
    refused(probe("", alias), "unavailable", 2);

    for (const [name, body, status, signal] of [
      ["failed", "process.exitCode = 17", 17, null],
      ["threw", "throw new Error('test failure')", 1, null],
      ["killed", "process.kill(process.pid, 'SIGKILL')", null, "SIGKILL"],
    ]) {
      const directory = join(root, name);
      const result = probe(body, directory);
      assert.equal(result.stdout, "entered\n");
      assert.equal(result.status, status, result.stderr);
      assert.equal(result.signal, signal);
      refused(probe("", directory), "unsettled", 2);
      const { run_id } = JSON.parse(result.stderr.split("\n")[0]).linux_focused;
      assert.deepEqual(readdirSync(directory), ["running-" + run_id]);
      // The probe is fully reaped. Its old name cannot release another run.
      const original = join(directory, "running-" + run_id);
      rmdirSync(original);
      assert.equal(probe("process.exitCode = 3", directory).status, 3);
      assert.throws(() => rmdirSync(original), { code: "ENOENT" });
      refused(probe("", directory), "unsettled", 2);
    }

    const observed = probe(`
      const { spawn } = await import("node:child_process");
      const { once } = await import("node:events");
      const child = spawn(process.execPath, ["-e", "process.exitCode = 7", "private-argument"], {
        stdio: "ignore", timeout: 1500, killSignal: "SIGKILL",
      });
      const [code] = await once(child, "close");
      process.exitCode = code;
    `, join(root, "observe"));
    assert.equal(observed.status, 7, observed.stderr);
    assert.doesNotMatch(observed.stderr, /private-argument/);
    const events = observed.stderr.trim().split("\n").map(line => JSON.parse(line).linux_focused);
    assert.deepEqual(events.map(e => e.event), ["admitted", "start", "spawn", "exit", "close", "end", "unsettled"]);
    assert.equal(events[3].code, 7);
    assert.equal(events[3].id, events[2].id);
    assert.deepEqual(events[5].children, []);
    console.log("Linux focused suite checks passed");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
