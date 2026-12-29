import Database from "better-sqlite3";
import { randomUUID } from "node:crypto";
import { lstatSync, realpathSync } from "node:fs";

import type { NativeHostInteractiveRuntimeV01 } from "@/types/vnext/native-host-adapter";
import { canonicalizeProtocolValueV01, createProtocolSha256V01 } from "../protocol-primitives";
import { assessInteractiveRuntimeRetentionV01 } from "../runtime/live-interactive-owner";
import { LiveNativeHostRunServiceV01 } from "../runtime/live-native-host-run-service";
import { CodexRetirementOwnersV01 } from "./codex-retirement-ipc";
import {
  inspectCodexRetirementStoreForTestV01, inspectCodexRetirementStoreV01, type CodexRetirementStoreV01,
} from "./codex-managed-runtime-store";

type Location = Readonly<{ path: string; identity: string }>;
interface RetirementInput {
  entry_id: string;
  target: NativeHostInteractiveRuntimeV01;
  /** Independently enrolled by the owner. Never derive this from respondents. */
  inventory: Readonly<{
    hosts: readonly string[];
    databases: readonly Location[];
    stores: readonly Location[];
  }>;
  hosts: readonly LiveNativeHostRunServiceV01[];
}

type Reason = "inventory" | "database_unavailable" | "database_in_use_or_unknown" |
  "host_unavailable" | "host_in_use" | "new_assignments_possible" |
  "store_unverified" | "pin_or_rollback" | "evidence_changed";

/** Enrol a physical location before collection. The opaque identity stays local. */
export function bindRetirementLocationV01(kind: "database" | "store", path: string): Location {
  const st = lstatSync(path, { bigint: true });
  if (!st.ino || realpathSync.native(path) !== path ||
      (kind === "database" ? !st.isFile() || st.nlink !== BigInt(1) : !st.isDirectory()))
    throw new Error("retirement_location_unverified");
  const identity = createProtocolSha256V01(`${kind}:${st.dev}:${st.ino}`);
  return Object.freeze({ path, identity });
}

function complete(ids: readonly string[]) {
  return ids.length > 0 && new Set(ids).size === ids.length &&
    Array.from(ids).every(id => typeof id === "string" && /^sha256:[a-f0-9]{64}$/u.test(id));
}

function retain(reason: Reason) {
  return { disposition: "retain" as const, reason, review_bytes: 0 };
}

function dataVersion(db: Database.Database) {
  const value = db.pragma("data_version", { simple: true });
  if (typeof value !== "number" || !Number.isSafeInteger(value)) throw new Error("database_unavailable");
  return value;
}

type Inspector = (root: string, entry: string) => CodexRetirementStoreV01;
type Cohort = ReturnType<CodexRetirementOwnersV01["snapshot"]>;
type Batch = Awaited<ReturnType<Cohort["observe"]>>;

/** Point-in-time, ordinary interactive scope only. No result authorizes
 * deletion. Inspect fresh handles, never a cached verdict or a writer's view. */
function* collect(input: RetirementInput, inspect: Inspector, cohort?: Cohort) {
  const opened: Database.Database[] = [];
  let failure: Reason = "inventory";
  try {
    const { hosts, databases, stores } = structuredClone(input.inventory);
    if (![hosts, databases, stores, input.hosts].every(Array.isArray)) return retain("inventory");
    const readers = [...input.hosts];
    if (new Set(readers).size !== readers.length) return retain("inventory");
    const entry = input.entry_id;
    const target = Object.freeze({ version: input.target.version, fingerprint: input.target.fingerprint });
    if (!complete(hosts) || readers.length + (cohort?.identities.length ?? 0) !== hosts.length ||
        (cohort?.database !== undefined && !databases.some(d => d.path === cohort.database)) ||
        cohort?.identities.some(id => !hosts.includes(id)) || !complete(databases.map(d => d.identity)) ||
        !complete(stores.map(s => s.identity))) return retain("inventory");

    failure = "database_unavailable";
    const sessions = databases.map(source => {
      if (bindRetirementLocationV01("database", source.path).identity !== source.identity) throw new Error();
      const db = new Database(source.path, { readonly: true, fileMustExist: true, timeout: 1000 });
      opened.push(db);
      return { source, db, version: dataVersion(db) };
    });

    failure = "store_unverified";
    const readStores = () => stores.map(source => {
      if (bindRetirementLocationV01("store", source.path).identity !== source.identity) throw new Error();
      const evidence = inspect(source.path, entry);
      if (evidence.target.fingerprint !== target.fingerprint || evidence.target.version !== target.version)
        throw new Error();
      return evidence;
    });
    const initial = readStores();
    const pin = initial[0]!.pin.fingerprint;
    if (initial.some(s => s.pin.fingerprint === target.fingerprint ||
        s.rollback.fingerprint === target.fingerprint)) return retain("pin_or_rollback");
    if (initial.some(s => s.pin.fingerprint !== pin)) return retain("store_unverified");

    const admissions = new Map<string, number>();
    function checkHosts(recheck: boolean, batch: Batch): Reason | undefined {
      const missing = new Set(hosts);
      const local = readers.map(reader => {
        const challenge = randomUUID();
        // Bind to the local service itself, never a caller-supplied cached
        // response or an adapter that merely echoes a challenge.
        const result = LiveNativeHostRunServiceV01.prototype.observeInteractiveRetirementV01.call(reader, target, challenge);
        return { result, challenge };
      });
      for (const { result, challenge } of [...local, ...batch]) {
        if (!missing.delete(result.host) || result.target !== target.fingerprint ||
            result.challenge !== challenge || !Number.isSafeInteger(result.admissions) ||
            result.admissions < 0) return "host_unavailable";
        if (result.state === "in_use") return "host_in_use";
        if (result.state === "assignable") return "new_assignments_possible";
        if (result.state !== "withdrawn" || result.pin !== pin) return "host_unavailable";
        if (recheck && result.admissions !== admissions.get(result.host)) return "evidence_changed";
        admissions.set(result.host, result.admissions);
      }
      if (missing.size) return "host_unavailable";
    }
    failure = "host_unavailable";
    // Yield only at IPC barriers. Keep the exact same read-only handles and
    // installation evidence across both rounds, including delayed replies.
    const first: Batch = cohort ? yield cohort.observe(target) : [];
    const blocked = checkHosts(false, first);
    if (blocked) return retain(blocked);

    failure = "database_unavailable";
    for (const { db } of sessions) {
      if (assessInteractiveRuntimeRetentionV01(db, target).disposition !== "review")
        return retain("database_in_use_or_unknown");
    }
    failure = "host_unavailable";
    const second: Batch = cohort ? yield cohort.observe(target) : [];
    failure = "evidence_changed";
    const final = readStores();
    if (initial.some((s, index) => s.evidence_fingerprint !== final[index]!.evidence_fingerprint))
      return retain(failure);
    const changed = checkHosts(true, second);
    if (changed) return retain(changed);
    for (const { source, db, version } of sessions) {
      if (dataVersion(db) !== version ||
          bindRetirementLocationV01("database", source.path).identity !== source.identity) return retain(failure);
    }
    if (cohort && !cohort.current()) return retain(failure);
    const bytes = initial.reduce((sum, s) => sum + s.target_bytes, 0);
    if (!Number.isSafeInteger(bytes) || bytes <= 0) return retain("store_unverified");
    return {
      disposition: "review" as const, reason: "all_observed" as const, review_bytes: bytes,
      hosts: hosts.length, databases: sessions.length, stores: stores.length,
      evidence_fingerprint: createProtocolSha256V01(canonicalizeProtocolValueV01({
        target, hosts: [...admissions].sort(), databases: sessions.map(s => [s.source.identity, s.version]),
        stores: initial.map(s => s.evidence_fingerprint),
      })),
    };
  } catch {
    return retain(failure);
  } finally {
    for (const db of opened) db.close();
  }
}

function assess(input: RetirementInput, inspect: Inspector) {
  const result = collect(input, inspect).next();
  if (!result.done) throw new Error("unexpected_retirement_ipc");
  return result.value;
}

async function assessProcesses(input: RetirementInput, owners: CodexRetirementOwnersV01, inspect: Inspector) {
  try {
    const cohort = CodexRetirementOwnersV01.prototype.snapshot.call(owners);
    const review = collect(input, inspect, cohort);
    let step = review.next();
    while (!step.done) {
      // Throw into the collector so failure also releases every SQLite handle.
      const observations: Batch | null = await step.value.catch(() => null);
      step = observations ? review.next(observations) : review.throw(new Error("retirement_ipc_unavailable"));
    }
    return step.value;
  } catch {
    return retain("host_unavailable");
  }
}

export function assessCodexProcessRetirementV01(input: RetirementInput, owners: CodexRetirementOwnersV01) {
  return assessProcesses(input, owners, (root, entry_id) => inspectCodexRetirementStoreV01({ root, entry_id }));
}

export function assessCodexProcessRetirementForTestV01(
  input: RetirementInput, owners: CodexRetirementOwnersV01,
  fixture: Pick<Parameters<typeof inspectCodexRetirementStoreForTestV01>[0], "observed_at" | "dependencies">,
) {
  return assessProcesses(input, owners, (root, entry_id) =>
    inspectCodexRetirementStoreForTestV01({ ...fixture, root, entry_id }));
}

export function assessCodexRuntimeRetirementV01(input: RetirementInput) {
  return assess(input, (root, entry_id) => inspectCodexRetirementStoreV01({ root, entry_id }));
}

export function assessCodexRuntimeRetirementForTestV01(
  input: RetirementInput,
  fixture: Pick<Parameters<typeof inspectCodexRetirementStoreForTestV01>[0], "observed_at" | "dependencies">,
) {
  return assess(input, (root, entry_id) => inspectCodexRetirementStoreForTestV01({ ...fixture, root, entry_id }));
}
