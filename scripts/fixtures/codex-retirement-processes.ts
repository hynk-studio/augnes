import assert from "node:assert/strict";
import { fork } from "node:child_process";
import { build } from "esbuild";
import path from "node:path";
import type Database from "better-sqlite3";
import { CodexRetirementOwnersV01 } from "../../lib/vnext/native-host/codex-retirement-ipc";
import { assessCodexProcessRetirementForTestV01 } from "../../lib/vnext/native-host/codex-runtime-retirement";

type Args = Parameters<typeof assessCodexProcessRetirementForTestV01>;

// Only the test owns these direct children. No inherited application settings,
// provider environment, credentials, inspector flags or listening sockets.
function launch(file: string, registry: unknown, target: Args[0]["target"], mode: "withdrawn" | "assignable") {
  const child = fork(file, [], {
    execArgv: [], stdio: ["ignore", "ignore", "inherit", "ipc"],
    env: { NODE_ENV: "test", AUGNES_CODEX_PRODUCTION_RUNTIME_TEST_MODE: "1", TMPDIR: path.dirname(file),
      NODE_PATH: path.resolve("node_modules") },
  });
  let failure: Error | undefined;
  child.on("error", error => { failure = error; });
  // No stdio pipes to drain. Explicit disconnect can omit "close" on a
  // fork with inherited stderr. Require both the IPC and process outcomes.
  const settled = Promise.all((["disconnect", "exit"] as const).map(event =>
    new Promise<void>(resolve => {
      child.once(event, () => resolve());
      child.once("error", () => { if (!child.pid) resolve(); });
    })));
  const ready = new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("retirement_worker_ready_timeout")), 12_000);
    child.once("exit", () => { clearTimeout(timer); reject(failure ?? new Error("retirement_worker_closed")); });
    child.once("message", message => {
      clearTimeout(timer);
      if ((message as { ready?: boolean })?.ready === true) resolve();
      else reject(new Error("retirement_worker_not_ready"));
    });
    child.send({ init: true, registry, target, mode });
  });
  async function stop() {
    if (child.connected) child.disconnect();
    const kill = setTimeout(() => child.kill("SIGKILL"), 2_000);
    try { await settled; } finally { clearTimeout(kill); }
    assert.ifError(failure);
    assert.equal(child.signalCode, null);
    assert.equal(child.exitCode, 0);
  }
  return { child, ready, stop };
}

export async function rehearseRetirementProcesses(input: Args[0], offline: Args[2], registry: unknown,
  db: Database.Database, catchUp: () => Promise<void>) {
  // Compile once. A separate route bundle exercises a second copy of the
  // service module in the worker's realm, including typed host refusals.
  const file = path.join(path.dirname(db.name), "retirement-worker.cjs");
  await build({ entryPoints: {
      "retirement-worker": "scripts/fixtures/codex-retirement-worker.ts",
      "retirement-worker.cjs.routes": "app/api/vnext/operator/host-round-trip/route.ts",
    }, outdir: path.dirname(file), outExtension: { ".js": ".cjs" },
    // Keep the unrelated ESM fixture's import.meta.url bound to its source file.
    external: [path.resolve("lib/vnext/native-host/codex-synthetic-app-server-fixture.mjs")],
    bundle: true, packages: "external", platform: "node", format: "cjs", target: "node22" });
  const owners = new CodexRetirementOwnersV01(["primary", "peer"], 750);
  const workers: ReturnType<typeof launch>[] = [];
  function start(mode: "withdrawn" | "assignable") {
    const worker = launch(file, registry, input.target, mode);
    workers.push(worker);
    return worker;
  }
  const enroll = (...ids: string[]) => ({
    ...input, inventory: { ...input.inventory, hosts: [...input.inventory.hosts, ...ids] },
  });
  const assess = (value: Args[0]) => assessCodexProcessRetirementForTestV01(value, owners, offline);
  async function held(value: Args[0], reason: string) {
    assert.deepEqual(await assess(value), { disposition: "retain", review_bytes: 0, reason });
  }
  try {
    assert.throws(() => new CodexRetirementOwnersV01(["peer", "peer"]));
    const primary = start("withdrawn"), first = start("assignable");
    await Promise.all([primary.ready, first.ready]);
    assert.notEqual(primary.child.pid, first.child.pid);
    const a = await owners.register("primary", primary.child);
    await held(enroll(a), "host_unavailable");
    await assert.rejects(owners.register("peer", primary.child));
    const b = await owners.register("peer", first.child);
    const old = enroll(a, b);
    let oldGeneration: string | undefined;
    first.child.once("message", reply => { oldGeneration = (reply as { generation: string }).generation; });
    await held(old, "new_assignments_possible");
    assert(oldGeneration);
    await assert.rejects(owners.register("peer", first.child));
    const next = start("withdrawn");
    await next.ready;
    const child = next.child;
    first.child.disconnect();
    // Disconnect is synchronous. The old child has not yet reported exit.
    await assert.rejects(owners.register("peer", child));
    await held(old, "host_unavailable");
    await first.stop();

    const replacement = await owners.register("peer", child);
    assert.notEqual(b, replacement);
    await held(old, "inventory");
    const active = enroll(a, replacement);
    await held(active, "database_in_use_or_unknown");
    await catchUp();
    const clear = await assess(active);
    assert.equal(clear.disposition, "review");
    assert.equal(clear.hosts, input.hosts.length + 2);

    // Fault injection on the parent side of real IPC. Drop a valid reply,
    // then deliver only that stale reply during the next request.
    type TestReply = { protocol: string; generation: string; challenge: string;
      result: { target: string; state: string; admissions: number } };
    function intercept(change: (reply: TestReply) => void) {
      child.prependOnceListener("message", value => change(value as TestReply));
    }
    let delayed: TestReply | undefined;
    intercept(reply => {
      delayed = structuredClone(reply);
      reply.protocol = "dropped";
    });
    await held(active, "host_unavailable");
    assert(delayed);
    intercept(reply => {
      assert.notEqual(reply.challenge, delayed!.challenge);
      Object.assign(reply, delayed);
    });
    await held(active, "host_unavailable");
    intercept(reply => { reply.generation = oldGeneration!; });
    await held(active, "host_unavailable");
    intercept(reply => { reply.result.target = "different"; });
    await held(active, "host_unavailable");
    intercept(reply => { reply.result.state = "in_use"; });
    await held(active, "host_in_use");

    // The second response must agree with the first. Change the real ledger
    // through a separate connection during that same second round.
    function onSecond(change: (reply: TestReply) => void) {
      child.once("message", () => intercept(change));
    }
    onSecond(reply => { reply.result.admissions++; });
    await held(active, "evidence_changed");
    onSecond(() => db.exec("CREATE TABLE retirement_process_test (id INTEGER)"));
    await held(active, "evidence_changed");
    db.exec("DROP TABLE retirement_process_test");
    const restored = await assess(active);
    assert.equal(restored.disposition, "review");
    assert.equal(restored.review_bytes, clear.review_bytes);
    assert.equal(child.listenerCount("message"), 0);
    onSecond(() => child.disconnect());
    await held(active, "host_unavailable");
    return {
      slots: 2, generations: workers.length, total_services: clear.hosts,
      live_replacement_refused: true, missing_slot_held: true, assignable_held: true, old_inventory_held: true, delayed_copy_held: true,
      missing_reply_held: true, replay_held: true, wrong_generation_held: true, wrong_target_held: true,
      in_use_held: true, admission_change_held: true, ledger_race_held: true, disconnect_held: true,
      fresh_review_bytes: restored.review_bytes,
    };
  } finally {
    const exits = await Promise.allSettled(workers.map(worker => worker.stop()));
    for (const exit of exits) if (exit.status === "rejected") throw exit.reason;
  }
}
