import { LiveHostDrainV01 } from "../runtime/live-host-drain";
import { ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { basename } from "node:path";
import { performance } from "node:perf_hooks";

import type { NativeHostInteractiveRuntimeV01 as Runtime } from "@/types/vnext/native-host-adapter";
import { canonicalizeProtocolValueV01, createProtocolSha256V01 } from "../protocol-primitives";
import {
  coordinatedStartV01, connectApplicationDrainV01, coordinateApplicationDrainsV01, serveApplicationDrainV01,
} from "./codex-roster-drain";
import { launchFrameV01, waitForLaunchV01 } from "./codex-enrolled-start";
import {
  getLiveNativeHostRunServiceV01, LiveNativeHostRunServiceV01,
  reserveEnrolledLiveHostV01, type LiveNativeHostRunServiceOptionsV01,
} from "../runtime/live-native-host-run-service";
import type { LaunchRecoveryApprovalV01 } from "./codex-retirement-recovery";
import {
  bindEnrolledAdmissionV01, recoverLauncherEnrollmentV01, reserveLauncherEnrollmentV01,
  type EnrolledAdmissionScopeV01, type EnrollmentLocationsV01,
} from "./codex-retirement-enrollment";
import {
  bindLauncherContinuityV01, launchedServicePresentV01, launcherRegistrationGoneV01, launcherIdentityV01,
  type LauncherContinuityV01, type LauncherRegistrationV01,
} from "./codex-retirement-launchers";

const protocol = "augnes.codex.retirement.v1";
const sha = /^sha256:[0-9a-f]{64}$/u;
const nonce = /^[0-9a-f-]{36}$/u;
type Evidence = ReturnType<LiveNativeHostRunServiceV01["observeInteractiveRetirementV01"]>;
type Request = {
  protocol: string; generation: string; challenge: string; target: Runtime | null | "readiness";
};
type Reply<Result = Evidence | null> = {
  launcher_pid?: number;
  protocol: string; generation: string; challenge: string; pid: number; host: string; result: Result;
};
type Owner = {
  child: ChildProcess; generation: string; host: string; identity: string;
  launched: boolean; registration?: LauncherRegistrationV01;
  drain?: ReturnType<typeof connectApplicationDrainV01>;
};

function unavailable(): never { throw new Error("retirement_owner_unavailable"); }
function live(child: ChildProcess) {
  return child.connected && !!child.channel && !child.killed && child.exitCode === null && child.signalCode === null;
}

// Dedicated, inherited IPC only. The parent already trusts the launched code.
// No runtime selection, service replacement or shutdown over this protocol.
let serving = false;
export function serveCodexRetirementOwnerV01(service: LiveNativeHostRunServiceV01) {
  serve(service);
}

// Only the instance released by the dedicated entrypoint can report
// application readiness. Stop reporting before asynchronous shutdown.
class EnrolledService extends LiveNativeHostRunServiceV01 {
  #check?: () => boolean;
  #closed = false;
  closeDrain?: () => void;

  constructor(options: LiveNativeHostRunServiceOptionsV01, work?: LiveHostDrainV01) {
    super(options);
    if (work) Object.defineProperty(this, "liveWorkV01", { value: work });
  }

  // A busy application still needs read and cancellation access to its owner.
  // A missing handler or shutdown must never select a replacement.
  dispatchTarget() {
    return this.#check && !this.#closed ? this : undefined;
  }

  bind(check: () => boolean) {
    if (this.#closed || this.#check || typeof check !== "function") unavailable();
    this.#check = check;
  }

  acceptingWork() {
    try {
      return this.#check?.() === true && !this.#closed &&
        (!this.liveWorkV01 || this.liveWorkV01.accepting());
    } catch { return false; }
  }

  override async shutdown() {
    this.closeDrain?.();
    this.liveWorkV01?.close();
    this.#closed = true;
    this.#check = undefined;
    await super.shutdown();
  }
}

/** Local lifecycle action. The observation relay cannot initiate or abort it. */
export function beginEnrolledApplicationDrainV01(host: LiveNativeHostRunServiceV01) {
  if (!(host instanceof EnrolledService) || !host.liveWorkV01) unavailable();
  return host.liveWorkV01.begin();
}

/** Bind the application's live, synchronous admission predicate once.
 * A missing handler, initialization in progress or a thrown check is not ready. */
export function bindEnrolledServiceReadinessV01(host: LiveNativeHostRunServiceV01, check: () => boolean) {
  if (!(host instanceof EnrolledService)) unavailable();
  host.bind(check);
}

/** Entrypoint for a trusted, dedicated service. Keep the only instance
 * private until registration and the separate startup permit are complete. */
export async function startEnrolledCodexServiceV01(options: LiveNativeHostRunServiceOptionsV01, timeoutMs = 10_000): Promise<LiveNativeHostRunServiceV01> {
  return startService(options, timeoutMs, false);
}

/** Dedicated single-realm application only. Reserve before routes can lazily
 * construct another host. A failed entrypoint must exit, never retry in place. */
export async function startEnrolledCodexApplicationV01(options: LiveNativeHostRunServiceOptionsV01, timeoutMs = 10_000): Promise<LiveNativeHostRunServiceV01> {
  return startService(options, timeoutMs, true);
}

/** Opt in to the supervisor's separate inherited lifecycle socket. */
export function startCoordinatedCodexApplicationV01(
  options: LiveNativeHostRunServiceOptionsV01, scope: EnrolledAdmissionScopeV01, timeoutMs = 10_000,
) {
  if (!scope || typeof scope !== "object") unavailable();
  return startService(options, timeoutMs, true, scope);
}

async function startService(
  options: LiveNativeHostRunServiceOptionsV01, timeoutMs: number, application: boolean, scope?: EnrolledAdmissionScopeV01,
): Promise<LiveNativeHostRunServiceV01> {
  if (serving || globalThis.__augnesEnrolledLiveHostV01) unavailable();
  let released: EnrolledService | undefined;
  let admission: (() => string | null) | undefined;
  const work = application ? new LiveHostDrainV01(() => {
    try { return !!released && getLiveNativeHostRunServiceV01() === released; }
    catch { return false; }
  }, scope ? () => admission?.() ?? null : undefined) : undefined;
  if (work) reserveEnrolledLiveHostV01(() => released?.dispatchTarget(), work);
  const service = new EnrolledService(options, work);
  try {
    const generation = serve(service);
    await waitForLaunchV01(service.retirementHostFingerprint, generation, timeoutMs, !!scope);
    if (scope && work) {
      const row = {
        host: service.retirementHostFingerprint, generation: generation() ?? unavailable(),
        launcher: process.ppid, service: process.pid,
      };
      admission = bindEnrolledAdmissionV01(scope, row);
      service.closeDrain = serveApplicationDrainV01(work, row);
    }
    if (application) {
      if (globalThis.__augnesLiveNativeHostRunServiceV01 !== undefined) unavailable();
      globalThis.__augnesLiveNativeHostRunServiceV01 = service;
      released = service;
    }
    return service;
  } catch {
    if (process.connected) process.disconnect?.();
    await service.shutdown();
    throw new Error("codex_service_start_refused");
  }
}

function serve(service: LiveNativeHostRunServiceV01) {
  if (serving || !process.connected || !process.send) unavailable();
  serving = true;
  let bound: string | undefined;
  function receive(message: Request) {
    if (message?.protocol !== protocol || !process.connected ||
        typeof message.generation !== "string" || !nonce.test(message.generation) ||
        typeof message.challenge !== "string" || !nonce.test(message.challenge)) return;
    const { generation, challenge, target } = message;
    if (target === null && !bound) bound = generation;
    if (generation !== bound) return;
    if (target !== null && target !== "readiness" && (typeof target?.version !== "string" || target.version.length > 64 ||
        typeof target.fingerprint !== "string" || !sha.test(target.fingerprint))) return;
    const result = target === "readiness" ? service instanceof EnrolledService && service.acceptingWork() :
      target === null ? null : LiveNativeHostRunServiceV01.prototype.observeInteractiveRetirementV01.call(service, target, challenge);
    const reply: Reply<Evidence | null | boolean> = {
      protocol, pid: process.pid, generation, challenge, host: service.retirementHostFingerprint, result,
    };
    // The parent retains on any missing reply, including a channel closing mid-send.
    process.send!(reply, () => {});
  }
  process.on("message", receive);
  process.once("disconnect", () => process.off("message", receive));
  return () => bound;
}

function exchange(owner: Owner, target: "readiness", timeoutMs: number): Promise<Reply<boolean>>;
function exchange(owner: Owner, target: Runtime | null, timeoutMs: number): Promise<Reply>;
function exchange(owner: Owner, target: Request["target"], timeoutMs: number) {
  const { child, generation } = owner;
  const challenge = randomUUID();
  const request: Request = { protocol, generation, challenge, target };
  const until = performance.now() + timeoutMs;
  type Response = Reply<Evidence | null | boolean>;
  return new Promise<Response>((resolve, reject) => {
    const timer = setTimeout(fail, timeoutMs);
    function finish(reply?: Response) {
      clearTimeout(timer);
      child.off("message", receive);
      child.off("error", fail);
      child.off("exit", fail);
      child.off("disconnect", fail);
      if (reply) resolve(reply);
      else reject(new Error("retirement_owner_unavailable"));
    }
    function fail() { finish(); }
    function receive(message: unknown) {
      const reply = message as Response;
      // Late replies cannot answer a later request, even on the same channel.
      if (reply?.protocol !== protocol || reply.challenge !== challenge) return;
      if (!live(child) || performance.now() >= until || reply.generation !== generation ||
          typeof reply.host !== "string" || !sha.test(reply.host)) return fail();
      if (owner.launched) {
        if (!child.pid || reply.launcher_pid !== child.pid ||
            (owner.registration && reply.pid !== owner.registration.service) ||
            !launchedServicePresentV01(child.pid, reply.pid) || performance.now() >= until) return fail();
      } else if (reply.launcher_pid !== undefined || reply.pid !== child.pid) return fail();
      const result = reply.result;
      if (target === "readiness") {
        if (reply.host !== owner.host || typeof result !== "boolean") return fail();
        return finish({ ...reply, result });
      }
      if (typeof result === "boolean") return fail();
      if (target === null ? result !== null :
        (!result || reply.host !== owner.host || result.host !== owner.host ||
         result.challenge !== challenge || result.target !== target.fingerprint)) return fail();
      finish({ ...reply, result: result && { ...result } });
    }
    child.on("message", receive);
    child.once("error", fail);
    child.once("exit", fail);
    child.once("disconnect", fail);
    try {
      if (!live(child)) return fail();
      child.send(request, error => { if (error) fail(); });
    } catch { fail(); }
  });
}

/** The supervisor names every expected slot before any registration. One
 * directly owned child per slot. Its lifecycle remains with the supervisor. */
export class CodexRetirementOwnersV01 {
  readonly #slots: readonly string[];
  readonly #owners = new Map<string, Owner>();
  readonly #timeoutMs: number;
  #launchers?: ReturnType<typeof bindLauncherContinuityV01>;

  readonly #attempted = new Set<string>();
  #enrollment?: ReturnType<typeof reserveLauncherEnrollmentV01>;

  /** Reserve the entire roster before launching any member. One attempt
   * per slot, with no admission on a missing or incomplete prior cohort. */
  static reserveLaunchers(slots: readonly string[], database: string, locations: EnrollmentLocationsV01,
    mode: "provision" | "resume", timeoutMs?: number) {
    const owners = new CodexRetirementOwnersV01(slots, timeoutMs);
    const enrollment = reserveLauncherEnrollmentV01(locations, database, owners.#slots, mode);
    owners.#launchers = bindLauncherContinuityV01(owners.#slots, database, enrollment.history);
    owners.#enrollment = enrollment;
    return owners;
  }

  /** A separate lifecycle decision can only reserve a fresh cohort. */
  static recoverLaunchers(slots: readonly string[], database: string, locations: EnrollmentLocationsV01,
    approval: LaunchRecoveryApprovalV01, timeoutMs?: number) {
    const owners = new CodexRetirementOwnersV01(slots, timeoutMs);
    const enrollment = recoverLauncherEnrollmentV01(locations, database, owners.#slots, approval);
    owners.#launchers = bindLauncherContinuityV01(owners.#slots, database, enrollment.history);
    owners.#enrollment = enrollment;
    return owners;
  }

  /** Opt-in, one dedicated service per detached launcher. A successor must
   * supply the previous private registrations and independently saved IDs. */
  static forLaunchers(slots: readonly string[], database: string, history: LauncherContinuityV01, timeoutMs?: number) {
    const owners = new CodexRetirementOwnersV01(slots, timeoutMs);
    owners.#launchers = bindLauncherContinuityV01(owners.#slots, database, history);
    return owners;
  }

  launcherRegistrations(): readonly LauncherRegistrationV01[] {
    if (!this.#launchers || (this.#enrollment && !this.#enrollment.current(true))) unavailable();
    return this.#slots.map(slot => this.#owners.get(slot)?.registration ?? unavailable());
  }

  constructor(slots: readonly string[], timeoutMs = 2_000) {
    if (!Array.isArray(slots) || !slots.length || new Set(slots).size !== slots.length ||
        !Array.from(slots).every(s => typeof s === "string" && /^[a-z][a-z0-9_-]{0,63}$/u.test(s)) ||
        !Number.isSafeInteger(timeoutMs) || timeoutMs <= 0 || timeoutMs > 10_000) unavailable();
    this.#slots = [...slots];
    this.#timeoutMs = timeoutMs;
  }

  /** Persist an observed process pair without admitting the service. */
  async observeLaunch(slot: string, child: ChildProcess) {
    if (!this.#enrollment?.recoverable) unavailable();
    const owner = await this.#identify(slot, child);
    if (!owner.registration || !this.#enrollment.current(false)) unavailable();
    this.#enrollment.stage(owner.registration);
    this.#staged.add(owner);
  }

  readonly #staged = new Set<Owner>();

  /** Persist the returned identity in the caller's independent inventory.
   * A lost channel, failed registration or kill request is not proof of exit. */
  async register(slot: string, child: ChildProcess) {
    if (!this.#enrollment?.recoverable) return (await this.#identify(slot, child)).identity;
    if (!this.#attempted.has(slot)) await this.observeLaunch(slot, child);
    const owner = this.#owners.get(slot);
    if (!owner || owner.child !== child || !this.#staged.delete(owner) || !owner.registration ||
        !this.#enrollment.current(false)) unavailable();
    const reply = await exchange(owner, null, this.#timeoutMs);
    if (reply.host !== owner.host || !live(child) || !this.#launchers?.clear() ||
        !this.#enrollment.current(false)) unavailable();
    this.#enrollment.record(owner.registration);
    owner.identity = launcherIdentityV01(owner.registration);
    return owner.identity;
  }

  async #identify(slot: string, child: ChildProcess) {
    const previous = this.#owners.get(slot);
    if (this.#enrollment) {
      // Even a first handle that is dead on arrival may have live descendants.
      if (!this.#slots.includes(slot) || this.#attempted.has(slot)) unavailable();
      this.#attempted.add(slot);
      if (!this.#enrollment.current(false)) unavailable();
    }
    if (!this.#slots.includes(slot) || !(child instanceof ChildProcess) || !live(child) ||
        (previous && previous.child.exitCode === null && previous.child.signalCode === null) ||
        [...this.#owners.values()].some(o => o.child === child)) unavailable();
    const route = this.#launchers;
    if (route && (!route.clear() || (previous && (!previous.registration ||
        !launcherRegistrationGoneV01(previous.registration))))) unavailable();
    const owner: Owner = { child, generation: randomUUID(), host: "", identity: "", launched: !!route };
    this.#owners.set(slot, owner);
    const { host, pid } = await exchange(owner, null, this.#timeoutMs);
    if (this.#owners.get(slot) !== owner || !live(child) ||
        [...this.#owners.values()].some(o => o.host === host)) unavailable();
    owner.host = host;
    if (route) {
      if (!route.clear()) unavailable();
      owner.registration = Object.freeze({
        slot, host, generation: owner.generation, scope: route.scope, launcher: child.pid!, service: pid,
      });
      if (child.spawnargs[2] === coordinatedStartV01 && this.#enrollment?.recoverable) {
        const lost = () => { this.#closeAdmission(); };
        owner.drain = connectApplicationDrainV01(child.stdio[4], owner.registration, lost);
        child.once("disconnect", lost);
      }
      if (this.#enrollment?.recoverable) return owner;
      this.#enrollment?.record(owner.registration);
      owner.identity = launcherIdentityV01(owner.registration);
      return owner;
    }
    owner.identity = createProtocolSha256V01(canonicalizeProtocolValueV01({
      slot, host, generation: owner.generation,
    }));
    return owner;
  }

  readonly #issued = new Set<Owner>();

  /** One write per slot, after the entire enrollment has committed. A
   * completed write does not prove receipt or application readiness. */
  async permitLaunch(slot: string) {
    const owner = this.#owners.get(slot);
    const mode = owner?.drain ? coordinatedStartV01 : "--codex-enrolled-start-v1";
    if (!owner?.registration || !this.#enrollment?.recoverable || this.#issued.has(owner) ||
        [...this.#owners.values()].some(({ child, drain }) =>
          child.spawnargs[2] !== mode || (mode === coordinatedStartV01 && !drain?.connected()) ||
          basename(child.spawnargs[1] ?? "") !== "runtime-child-launcher.mjs")) unavailable();
    const pipe = owner.child.stdin;
    if (!pipe?.writable || pipe.destroyed) unavailable();
    const frame = launchFrameV01(owner.registration, !!owner.drain);
    this.snapshot(); // Synchronous roster, ledger, predecessor and live process checks.
    // A crash after the commit may leave the outcome unknown. The
    // successor must reconcile this attempt even if end() never ran.
    this.#enrollment.intent(owner.registration);
    this.#issued.add(owner);
    this.snapshot();
    await new Promise<void>((resolve, reject) => {
      const fail = () => {
        clearTimeout(timer);
        pipe.destroy();
        reject(new Error("codex_service_start_refused"));
      };
      const timer = setTimeout(fail, this.#timeoutMs);
      pipe.once("error", fail);
      pipe.once("close", () => pipe.off("error", fail));
      try {
        pipe.end(frame, (error?: Error | null) => {
          if (error) return fail();
          clearTimeout(timer);
          resolve();
        });
      } catch { fail(); }
    });
  }

  readonly #acknowledged = new Set<Owner>();
  #drains?: ReturnType<typeof coordinateApplicationDrainsV01>;

  #opening = false;
  #admitted = false;
  #attempt = 0;

  #publishAdmission(open: boolean) {
    try {
      this.#enrollment!.setAdmission(open);
      this.#admitted = open;
      return true;
    } catch {
      // A temporarily unreadable ledger may become readable again with
      // its old open revision. Permanently fence this cohort at fd 4 too.
      this.#admitted = false;
      for (const owner of this.#owners.values()) owner.drain?.disconnect();
      return false;
    }
  }

  #closeAdmission() {
    this.#attempt++;
    return !this.#admitted || this.#publishAdmission(false);
  }

  /** Explicit transition only. Re-probe all local handlers, then publish
   * one revision for the whole enrollment. Never reuse a previous sample. */
  async openRosterAdmission() {
    const enrollment = this.#enrollment;
    const eligible = () => this.#issued.size === this.#slots.length &&
      (!this.#drains || this.#drains.accepting()) &&
      this.#slots.every(slot => this.#owners.get(slot)?.drain?.connected());
    if (!enrollment?.recoverable || this.#opening || !eligible()) return false;
    const attempt = this.#attempt;
    this.#opening = true;
    try {
      if (!await this.#probe(this.#slots) || this.#attempt !== attempt || !eligible() ||
          !this.snapshot().current()) return false;
      return this.#publishAdmission(true);
    } catch { return false; }
    finally { this.#opening = false; }
  }

  /** Only the original lifecycle supervisor can act on the complete,
   * registered roster. A busy handler can still participate in a drain. */
  async beginRosterDrain() {
    if (!this.#enrollment?.recoverable || this.#acknowledged.size !== this.#slots.length) unavailable();
    // Commit closure before even the first member can receive a command.
    if (!this.#closeAdmission()) unavailable();
    if (!this.#drains) {
      const cohort = this.snapshot();
      const members = this.#slots.map(slot => this.#owners.get(slot)?.drain ?? unavailable());
      this.#drains = coordinateApplicationDrainsV01(members, cohort.current, this.#timeoutMs);
    }
    return this.#drains.begin();
  }

  /** A lost reply is an unknown outcome. Another probe never writes
   * to the startup pipe. Do not return a cached acknowledgement. */
  checkLaunchReadiness(slot: string) {
    return this.#probe([slot]);
  }

  /** Probe the whole cohort in one round. Historical acknowledgements
   * cannot establish whether every service is still accepting work. */
  async checkRosterReadiness() {
    if (this.#issued.size !== this.#slots.length) return false;
    return this.#probe(this.#slots);
  }

  async #probe(slots: readonly string[]) {
    const enrollment = this.#enrollment;
    if (!enrollment?.recoverable) unavailable();
    const owners = slots.map(slot => {
      const owner = this.#owners.get(slot);
      if (!owner?.registration || !this.#issued.has(owner)) unavailable();
      return owner;
    });
    const cohort = this.snapshot();
    const revision = this.#drains?.revision();
    const blocked = () => (this.#drains && !this.#drains.accepting()) ||
      [...this.#owners.values()].some(o => o.drain && !o.drain.connected());
    if (blocked()) return false;
    const results = await Promise.allSettled(owners.map(owner => exchange(owner, "readiness", this.#timeoutMs)));
    if (!cohort.current()) unavailable();
    if (blocked() || this.#drains?.revision() !== revision) return false;
    for (const [index, reply] of results.entries()) {
      if (reply.status === "fulfilled" && reply.value.result) {
        enrollment.acknowledge(owners[index]!.registration!);
        this.#acknowledged.add(owners[index]!);
      }
    }
    if (!cohort.current() || results.some(r => r.status === "rejected")) unavailable();
    return results.every(r => r.status === "fulfilled" && r.value.result);
  }

  /** Pin an entire cohort for the duration of one assessment. */
  snapshot() {
    const owners = this.#slots.map(slot => this.#owners.get(slot) ?? unavailable());
    const route = this.#launchers;
    const current = () => (!route || route.clear()) &&
      (!this.#enrollment || this.#enrollment.current(true)) && owners.every((o, i) =>
      o.identity && live(o.child) && this.#owners.get(this.#slots[i]!) === o &&
      (!route || (o.registration && launchedServicePresentV01(o.registration.launcher, o.registration.service))));
    if (!current()) unavailable();
    return {
      database: route?.database,
      identities: owners.map(o => o.identity),
      current,
      observe: async (target: Runtime) => {
        if (!current()) unavailable();
        const batch = await Promise.allSettled(owners.map(o => exchange(o, target, this.#timeoutMs)));
        if (!current()) unavailable();
        return batch.map((item, i) => {
          if (item.status !== "fulfilled" || !item.value.result) unavailable();
          return { challenge: item.value.challenge, result: { ...item.value.result, host: owners[i]!.identity } };
        });
      },
    };
  }
}
