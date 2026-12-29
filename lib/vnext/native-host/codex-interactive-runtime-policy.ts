import type { NativeHostAdapterV01, NativeHostInteractiveRuntimeV01 } from "@/types/vnext/native-host-adapter";
import { LiveNativeHostRunServiceErrorV01 } from "../runtime/live-native-host-run-error";
import type { InteractiveRuntimePolicyV01, InteractiveTaskIdentityV01 } from "./native-host-execution-composition";
import {
  CODEX_QUALIFIED_RUNTIME_REGISTRY_V01, selectCodexQualifiedRuntimeEntryV01,
  validateCodexQualifiedRuntimeRegistryV01, type CodexQualifiedRuntimeRegistryV01,
} from "./codex-qualified-runtime-registry";
import {
  codexInteractiveRuntimeV01, newerCodexInteractiveBuildV01, retainsCodexInteractiveBuildV01, supportsManagedRuntimeTargetV01,
} from "./codex-managed-runtime-store";

/** Static host composition only. Assignment is a synchronous, side-effect-free
 * lookup of an exact reviewed entry for a packet. Null selects the pin.
 * The retained lookup must return the same bound instance until removal.
 * Adapters must already own their isolated resources and launch authority.
 * Neither lookup may install, launch, change configuration or acquire credentials. */
interface CodexInteractiveBindingsV01 {
  /** Exact builds withdrawn from all new work for this service generation. */
  recovery_only?: readonly NativeHostInteractiveRuntimeV01[];
  for_new_task(task: InteractiveTaskIdentityV01): string | null;
  retained_adapter(entry_id: string): NativeHostAdapterV01 | undefined;
}

function refuse(): never {
  throw new LiveNativeHostRunServiceErrorV01("live_host_runtime_unavailable", 409);
}

function same(a: NativeHostInteractiveRuntimeV01 | undefined, b: NativeHostInteractiveRuntimeV01) {
  return a?.fingerprint === b.fingerprint && a.version === b.version;
}

// Permit only the reviewed construction path at the host boundary. A plain
// object, deserialized option or substituted bind function is never a policy.
const policies = new WeakSet<InteractiveRuntimePolicyV01>();
export function assertCodexInteractiveRuntimePolicyV01(policy: InteractiveRuntimePolicyV01) {
  if (!policies.has(policy)) refuse();
}

function compose(
  bindings: CodexInteractiveBindingsV01, registry: CodexQualifiedRuntimeRegistryV01,
): InteractiveRuntimePolicyV01 {
  const fixture = registry !== CODEX_QUALIFIED_RUNTIME_REGISTRY_V01;
  const pin = registry.production_selection.entry_id;
  const pinned = registry.artifacts.find(artifact => artifact.entry_id === pin)!;
  const { for_new_task, retained_adapter } = bindings;
  function resolve(id: string) {
    try {
      const build = selectCodexQualifiedRuntimeEntryV01({
        registry: fixture ? registry : undefined, entry_id: id, lane: "ordinary_chatgpt_auth", selection_mode: "pinned_exact",
      });
      if (!retainsCodexInteractiveBuildV01(registry, build.artifact) ||
          !supportsManagedRuntimeTargetV01(build,
            fixture ? pinned.platform as NodeJS.Platform : process.platform,
            fixture ? pinned.architecture : process.arch)) refuse();
      return codexInteractiveRuntimeV01(build);
    } catch {
      return refuse();
    }
  }
  function recover(original: NativeHostInteractiveRuntimeV01) {
    const matches = registry.artifacts.filter(artifact => {
      if (artifact.version !== original.version) return false;
      try { return same(resolve(artifact.entry_id), original); } catch { return false; }
    });
    return matches.length === 1 ? matches[0]!.entry_id : refuse();
  }
  // Snapshot the fence. A later edit of the caller's list cannot reopen it.
  const withdrawn = new Set((bindings.recovery_only ?? []).map(runtime => {
    const id = recover(runtime);
    if (id === pin) refuse();
    return id;
  }));
  function assign(task: InteractiveTaskIdentityV01) {
    const requested = for_new_task(task);
    if (requested === null || requested === pin) return pin;
    const target = registry.artifacts.find(artifact => artifact.entry_id === requested);
    if (!target || withdrawn.has(target.entry_id) || !newerCodexInteractiveBuildV01(target, pinned)) refuse();
    return target.entry_id;
  }
  const policy: InteractiveRuntimePolicyV01 = {
    get pin() { return resolve(pin); },
    recoveryOnly(runtime) {
      const id = recover(runtime);
      const artifact = registry.artifacts.find(entry => entry.entry_id === id)!;
      return id !== pin && (withdrawn.has(id) || !newerCodexInteractiveBuildV01(artifact, pinned));
    },
    bind(route, ordinary) {
      // Reconstruct after restart. New-start withdrawal never substitutes a
      // different executor or disables the original build's recovery route.
      const id = route.kind === "resume" ? recover(route.runtime) : assign(route.task);
      const identity = resolve(id);
      const lookup = () => id === pin ? ordinary : retained_adapter(id);
      const delegate = lookup();
      if (!delegate || !same(delegate.interactive_runtime, identity)) refuse();
      if (fixture &&
          (delegate.execution_profile !== "deterministic_zero_model" || delegate.provider_egress !== "forbidden")) refuse();
      return {
        adapter: {
          ...delegate,
          get interactive_runtime() {
            // Re-evaluate expiry and delegate identity at admission and invocation.
            if (lookup() !== delegate ||
                delegate.resume_capability?.binding_version !== "native_host_resume_binding.v0.1" ||
                delegate.resume_capability?.resumable_after_detach !== true ||
                !same(delegate.interactive_runtime, identity) || !same(resolve(id), identity)) refuse();
            return identity;
          },
          get resume_capability() { return delegate.resume_capability; },
          invoke: (request, control) => delegate.invoke(request, control),
        },
        confirm_assignment: route.kind === "start" ? () => {
          if (assign(route.task) !== id) refuse();
        } : undefined,
      };
    },
  };
  policies.add(policy);
  return Object.freeze(policy);
}

export function createCodexInteractiveRuntimePolicyV01(bindings: CodexInteractiveBindingsV01) {
  return compose(bindings, CODEX_QUALIFIED_RUNTIME_REGISTRY_V01);
}

export function createCodexInteractiveRuntimePolicyForTestV01(
  bindings: CodexInteractiveBindingsV01, registry: unknown,
) {
  if (process.env.AUGNES_CODEX_PRODUCTION_RUNTIME_TEST_MODE !== "1") refuse();
  return compose(bindings, validateCodexQualifiedRuntimeRegistryV01(registry));
}
