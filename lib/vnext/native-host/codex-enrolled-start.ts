import { fstatSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { createProtocolSha256V01 } from "../protocol-primitives";
import type { LauncherRegistrationV01 } from "./codex-retirement-launchers";

// Correlation only. Authority comes from the trusted supervisor's exclusive
// inherited socket. An observation channel cannot deliver this frame.
export function launchFrameV01(row: Pick<LauncherRegistrationV01, "host" | "generation" | "launcher" | "service">, coordinated = false) {
  return createProtocolSha256V01(JSON.stringify([
    coordinated ? "augnes.codex.coordinated-start.v1" : "augnes.codex.enrolled-start.v1",
    row.host, row.generation, row.launcher, row.service,
  ]));
}

export function waitForLaunchV01(host: string, generation: () => string | undefined, timeoutMs: number, coordinated = false) {
  const launcher = process.ppid;
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 30_000 ||
      !process.connected || launcher < 2 || process.env.AUGNES_RUNTIME_CHILD_ROOT_PID !== String(launcher) ||
      !fstatSync(0).isSocket()) throw new Error("codex_service_start_refused");
  const input = process.stdin;
  const deadline = performance.now() + timeoutMs;
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(refuse, timeoutMs);
    let consumed = 0;
    let expected: Buffer | undefined;
    function finish(allowed: boolean) {
      clearTimeout(timer);
      process.off("disconnect", refuse);
      input.off("end", end);
      input.off("data", receive);
      input.off("error", refuse);
      input.off("close", refuse);
      input.destroy();
      if (allowed) resolve();
      else reject(new Error("codex_service_start_refused"));
    }
    function refuse() { finish(false); }
    function connected() {
      return process.connected && process.ppid === launcher && performance.now() < deadline;
    }
    function receive(chunk: Buffer) {
      const bound = generation();
      if (!connected() || !bound || !Buffer.isBuffer(chunk)) return refuse();
      expected ??= Buffer.from(launchFrameV01({ host, generation: bound, launcher, service: process.pid }, coordinated));
      if (!chunk.equals(expected.subarray(consumed, consumed + chunk.length))) return refuse();
      consumed += chunk.length;
    }
    function end() {
      finish(connected() && expected !== undefined && consumed === expected.length);
    }
    process.once("disconnect", refuse);
    input.once("error", refuse);
    input.once("close", refuse);
    input.once("end", end);
    input.on("data", receive);
  });
}
