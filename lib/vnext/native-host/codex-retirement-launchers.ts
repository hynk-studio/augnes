import { spawnSync } from "node:child_process";
import { canonicalizeProtocolValueV01, createProtocolSha256V01 } from "../protocol-primitives";
import {
  interactiveOwnerGroupStateV01 as groupState, interactiveOwnerLocalScopeV01 as localScope,
} from "../runtime/live-interactive-owner";

/** Private supervisor state. Keep the existing inventory of identities as an
 * independent reference. Never send process coordinates to a public surface. */
export type LauncherRegistrationV01 = Readonly<{
  slot: string; host: string; generation: string; scope: string; launcher: number; service: number;
}>;

export type LauncherContinuityV01 =
  | { kind: "initial" }
  | { kind: "restart"; expected: readonly string[]; previous: readonly LauncherRegistrationV01[] };

function pid(value: number) {
  return Number.isSafeInteger(value) && value > 1 && value <= 0x7fff_ffff;
}

export function launcherIdentityV01(record: LauncherRegistrationV01) {
  const { slot, host, generation, scope, launcher, service } = record;
  return createProtocolSha256V01(canonicalizeProtocolValueV01({
    kind: "codex_launched_service_v1", slot, host, generation, scope, launcher, service,
  }));
}

// A launcher is a detached group leader. Check the actual direct service,
// including its parent and group, without reading arguments or signal rights.
export function launchedServicePresentV01(launcher: number, service: number) {
  if (!pid(launcher) || !pid(service) || launcher === service || groupState(launcher) !== "present") return false;
  const ps = spawnSync("/bin/ps", ["-p", String(service), "-o", "ppid=", "-o", "pgid=", "-o", "stat="], {
    encoding: "utf8", timeout: 1_000, maxBuffer: 4096, env: { LC_ALL: "C", NODE_ENV: process.env.NODE_ENV },
  });
  const fields = ps.stdout?.trim().split(/\s+/u);
  return ps.status === 0 && fields?.length === 3 && fields[0] === String(launcher) &&
    fields[1] === String(launcher) && /^[RSIDU]/u.test(fields[2]!);
}

export function launcherGroupGoneV01(group: number) {
  return pid(group) && groupState(group) === "absent";
}

export function launcherRegistrationGoneV01(row: LauncherRegistrationV01) {
  if (!launcherGroupGoneV01(row.launcher) || !pid(row.service)) return false;
  try {
    // A survivor may have moved to another group. Reuse of either ID holds.
    process.kill(row.service, 0);
    return false;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "ESRCH";
  }
}

export function bindLauncherContinuityV01(slots: readonly string[], database: string, input: LauncherContinuityV01) {
  const scope = localScope(database);
  if (!scope) throw new Error("retirement_scope_unavailable");
  const history = structuredClone(input);
  if (history?.kind === "initial") {
    if (Object.keys(history).length !== 1) throw new Error("retirement_history_mismatch");
  } else {
    if (history?.kind !== "restart" || !Array.isArray(history.expected) || !Array.isArray(history.previous) ||
        history.expected.length !== slots.length || history.previous.length !== slots.length)
      throw new Error("retirement_history_missing");
    const missing = new Set(slots);
    const expected = new Set(history.expected);
    for (const row of history.previous) {
      if (!row || !missing.delete(row.slot) || row.scope !== scope || !pid(row.launcher) || !pid(row.service) ||
          row.launcher === row.service || !expected.delete(launcherIdentityV01(row)))
        throw new Error("retirement_history_mismatch");
    }
  }
  // Recheck before admission and throughout observation. Only the lifecycle
  // owner may reconcile a survivor. This path never signals it to stop.
  return Object.freeze({
    database, scope,
    clear: () => localScope(database) === scope &&
      (history.kind === "initial" || history.previous.every(launcherRegistrationGoneV01)),
  });
}
