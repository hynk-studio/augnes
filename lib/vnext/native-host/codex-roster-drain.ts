import { randomUUID } from "node:crypto";
import { fstatSync } from "node:fs";
import { Socket } from "node:net";
import { performance } from "node:perf_hooks";
import type { LiveHostDrainV01 } from "../runtime/live-host-drain";
import { launchFrameV01 } from "./codex-enrolled-start";
import type { LauncherRegistrationV01 } from "./codex-retirement-launchers";

// Dedicated inherited socket only. No data, credentials, startup permits,
// withdrawal or shutdown commands travel in either direction.
export const coordinatedStartV01 = "--codex-coordinated-start-v1";
type Binding = Pick<LauncherRegistrationV01, "host" | "generation" | "launcher" | "service">;
type Action = "begin" | "inspect" | "abort";
type Status = "drained" | "draining" | "reopened" | "hold";

function connected(socket: Socket) {
  return !socket.destroyed && socket.readable && socket.writable;
}

// Bounded ASCII frames. An incomplete final frame has no effect.
function receive(socket: Socket, frame: (line: string) => void, lost: () => void) {
  let pending = "";
  socket.on("data", (chunk: Buffer) => {
    for (const byte of chunk) {
      if (byte === 10) {
        try { frame(pending); } catch { socket.destroy(); return; }
        pending = "";
      } else if (byte < 32 || byte > 126 || pending.length >= 160) {
        socket.destroy();
        return;
      } else pending += String.fromCharCode(byte);
    }
  });
  let closed = false;
  function close() {
    if (closed) return;
    closed = true;
    lost();
    socket.destroy();
  }
  socket.once("error", close);
  socket.once("end", close);
  socket.once("close", close);
}

/** Service end. Loss of lifecycle ownership fences new admissions only.
 * Existing requests retain access to the same controller and controls. */
export function serveApplicationDrainV01(work: LiveHostDrainV01, row: Binding) {
  if (!fstatSync(4).isSocket()) throw new Error("drain_channel_unavailable");
  const socket = new Socket({ fd: 4, readable: true, writable: true });
  const binding = launchFrameV01(row, true);
  let cycle = 0;
  let active: ReturnType<LiveHostDrainV01["begin"]> | undefined;
  function apply(id: number, action: string): Status {
    if (action === "begin" && !active && id === cycle + 1) {
      active = work.begin();
      cycle = id;
    } else if (id !== cycle || (action !== "inspect" && action !== "abort")) return "hold";
    if (action === "abort") {
      if (!active) return "hold";
      active.abort();
      active = undefined;
    }
    return active ? active.inspect().status : work.accepting() ? "reopened" : "hold";
  }
  const close = () => { work.close(); socket.destroy(); };
  process.once("disconnect", close);
  receive(socket, line => {
    const [identity, id, challenge, action, extra] = line.split(" ");
    if (identity !== binding || !id || !/^[1-9][0-9]{0,9}$/u.test(id) || !action ||
        !challenge || !/^[0-9a-f-]{36}$/u.test(challenge) || extra !== undefined ||
        !process.connected || process.ppid !== row.launcher) return close();
    let state: Status = "hold";
    try { state = apply(Number(id), action); } catch { /* retain the current owner */ }
    socket.write(line + " " + state + "\n");
  }, () => {
    work.close();
    process.off("disconnect", close);
  });
  return close;
}

/** Supervisor end. A late reply cannot satisfy a new inspection. */
export function connectApplicationDrainV01(channel: unknown, row: LauncherRegistrationV01, onLoss: () => void) {
  if (!(channel instanceof Socket) || !connected(channel)) throw new Error("drain_channel_unavailable");
  const socket = channel;
  const binding = launchFrameV01(row, true);
  let waiter: ((line?: string) => void) | undefined;
  receive(socket, line => waiter?.(line), () => {
    waiter?.();
    onLoss();
  });
  return {
    slot: row.slot,
    connected: () => connected(socket),
    disconnect: () => { socket.destroy(); },
    ask(cycle: number, action: Action, timeoutMs: number) {
      const request = [binding, cycle, randomUUID(), action].join(" ");
      const deadline = performance.now() + timeoutMs;
      return new Promise<Status>(resolve => {
        if (waiter || !connected(socket)) return resolve("hold");
        const timer = setTimeout(() => finish(), timeoutMs);
        function finish(line?: string) {
          if (waiter !== finish || (line && !line.startsWith(request + " "))) return;
          waiter = undefined;
          clearTimeout(timer);
          const state = line?.slice(request.length + 1);
          if (connected(socket) && performance.now() < deadline &&
              (state === "drained" || state === "draining" || state === "reopened")) resolve(state);
          else resolve("hold");
        }
        waiter = finish;
        try { socket.write(request + "\n", error => { if (error) finish(); }); }
        catch { finish(); }
      });
    },
  };
}

type Member = ReturnType<typeof connectApplicationDrainV01>;

/** A reversible, process-local barrier. A complete round is a sample,
 * never a lease or permission to seal, retire or replace any owner. */
export function coordinateApplicationDrainsV01(members: readonly Member[], current: () => boolean, timeoutMs: number) {
  let cycle = 0;
  let active = false;
  let busy = false;
  const intact = () => current() && members.every(member => member.connected());
  const held = () => ({ status: "hold" as Status, slots: members.map(({ slot }) => ({ slot, status: "hold" as Status })) });
  async function round(id: number, action: Action) {
    if (!active || id !== cycle || !intact()) return held();
    const replies = await Promise.allSettled(members.map(member => member.ask(id, action, timeoutMs)));
    if (!intact()) return held();
    const slots = replies.map((reply, i) => ({
      slot: members[i]!.slot, status: reply.status === "fulfilled" ? reply.value : "hold" as const,
    }));
    let status: Status = "hold";
    if (action !== "begin" && slots.every(s => s.status === "reopened")) {
      active = false;
      status = "reopened";
    } else if (action !== "abort" && slots.every(s => s.status === "drained" || s.status === "draining")) {
      status = slots.every(s => s.status === "drained") ? "drained" : "draining";
    }
    return { status, slots };
  }
  async function run(id: number, action: Action) {
    if (busy || !active || id !== cycle) return held();
    busy = true;
    try {
      if (action === "abort") {
        const before = await round(id, "inspect");
        if (before.status === "hold" || before.status === "reopened") return before;
      }
      return await round(id, action);
    } catch { return held(); }
    finally { busy = false; }
  }
  return {
    accepting: () => !active && !busy && members.every(m => m.connected()),
    revision: () => cycle,
    async begin() {
      if (busy || active || !members.length || !intact() || cycle >= 9_999_999_999) throw new Error("roster_drain_unavailable");
      active = true;
      const id = ++cycle;
      const initial = await run(id, "begin");
      return Object.freeze({ initial, inspect: () => run(id, "inspect"), abort: () => run(id, "abort") });
    },
  };
}
