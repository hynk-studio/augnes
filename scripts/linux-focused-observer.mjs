// Advisory diagnostics for the Linux development launcher. Never inspect argv,
// environment, files under test, or processes found by scanning the host.
import { channel } from "node:diagnostics_channel";
import { readFileSync, statfsSync, writeSync } from "node:fs";

export function report(event) {
  try {
    writeSync(2, JSON.stringify({ linux_focused: event }) + "\n");
  } catch {
    // A closed diagnostic sink cannot decide the suite.
  }
}

function read(path) {
  try { return readFileSync("/proc/" + path, "utf8"); }
  catch { return ""; }
}

function number(text, pattern) {
  const match = text.match(pattern);
  return match ? Number(match[1]) : null;
}

function tmpFreeMiB() {
  try {
    const { bavail, bsize } = statfsSync("/tmp");
    return Math.floor(bavail * bsize / 1048576);
  } catch { return null; }
}

function cpuSnapshot() {
  const mask = read("self/status").match(/^Cpus_allowed_list:\s*([\d,-]+)$/m)?.[1];
  if (!mask) return null;
  const ranges = mask.split(",").map(value => value.split("-").map(Number));
  let total = 0, idle = 0, cpus = 0;
  for (const line of read("stat").split("\n")) {
    const match = line.match(/^cpu(\d+)\s+(.+)$/);
    if (!match || !ranges.some(([low, high = low]) => low <= +match[1] && +match[1] <= high)) continue;
    // guest and guest_nice are already included in user and nice.
    const ticks = match[2].trim().split(/\s+/).slice(0, 8).map(Number);
    total += ticks.reduce((sum, value) => sum + value, 0);
    idle += ticks[3];
    cpus++;
  }
  return cpus ? { mask, total, idle, cpus } : null;
}

function childCounters(child) {
  const stat = read(child.pid + "/stat");
  const fields = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
  if (Number(fields[1]) !== process.pid) return null;
  const [runtime, wait] = read(child.pid + "/schedstat").trim().split(/\s+/);
  return {
    cpu_ticks: Number(fields[11]) + Number(fields[12]),
    rss_kib: number(read(child.pid + "/status"), /^VmRSS:\s+(\d+)/m),
    main_runtime_ms: runtime ? Math.floor(Number(runtime) / 1e6) : null,
    main_wait_ms: wait ? Math.floor(Number(wait) / 1e6) : null,
  };
}

export function observe() {
  const started = performance.now();
  const active = new Map();
  let serial = 0, previous, previousOom;
  const emit = (event, fields) => report({
    event, elapsed_ms: Math.round(performance.now() - started), ...fields,
  });
  function sample(event) {
    const cpu = cpuSnapshot();
    const oom = number(read("vmstat"), /^oom_kill (\d+)/m);
    let idle = null;
    if (cpu && previous && cpu.mask === previous.mask && cpu.cpus === previous.cpus) {
      const delta = cpu.total - previous.total, free = cpu.idle - previous.idle;
      if (delta > 0 && free >= 0 && free <= delta) idle = Math.round(1000 * free / delta) / 10;
    }
    emit(event, {
      allowed_cpus: cpu?.cpus ?? null, idle_pct: idle,
      available_kib: number(read("meminfo"), /^MemAvailable:\s+(\d+)/m),
      tmp_free_mib: tmpFreeMiB(), oom_kill: oom,
      oom_delta: oom !== null && previousOom != null && oom >= previousOom ? oom - previousOom : null,
      children: Array.from(active, ([child, id]) => ({ id, counters: childCounters(child) })),
    });
    previous = cpu;
    previousOom = oom;
  }

  // Observe only direct asynchronous children. The existing runner still owns
  // exit, stream settlement, timeouts, and all cleanup.
  function track({ process: child }) {
    child.once("spawn", () => {
      const id = ++serial;
      active.set(child, id);
      emit("spawn", { id });
      child.once("exit", (code, signal) => {
        active.delete(child);
        emit("exit", { id, code, signal });
      });
      child.once("close", () => {
        active.delete(child);
        emit("close", { id });
      });
    });
  }
  const children = channel("child_process");
  children.subscribe(track);
  sample("start");
  const timer = setInterval(() => sample("sample"), 5_000).unref();
  return () => {
    clearInterval(timer);
    children.unsubscribe(track);
    sample("end");
  };
}
