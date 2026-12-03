import { lstatSync, mkdirSync, realpathSync } from "node:fs";
import path from "node:path";
import { canonicalChildAcceptanceFailure, runCanonicalChild } from "./canonical-child-runner.mjs";
import {
  assertCanonicalNodeHeaderPair, buildCanonicalChildEnvironment,
  cleanupCanonicalTestResources, createCanonicalTestResourceRoot,
} from "./canonical-test-environment.mjs";

// The Mac admission probe and the Companion fixture build the same Node addon.
export function runtimeOutputObserverCompiler(nodeExecutable, outputPath) {
  const headersRoot = path.resolve(path.dirname(nodeExecutable), "../include/node");
  return {
    headersRoot,
    command: "/usr/bin/clang",
    args: ["-Wall", "-Werror", "-bundle", "-undefined", "dynamic_lookup", "-I", headersRoot,
      "scripts/fixtures/runtime-output-descriptor-observer.c", "-o", outputPath],
    timeoutMs: 5000,
  };
}

export async function preflightRuntimeOutputObserver({
  cwd, signal, nodeExecutable = realpathSync(process.execPath), runChild = runCanonicalChild,
}) {
  const owner = createCanonicalTestResourceRoot("ag-suite-");
  try {
    const outputPath = path.join(owner.root, "output-descriptor-observer.node");
    const { headersRoot, command, args, timeoutMs } = runtimeOutputObserverCompiler(nodeExecutable, outputPath);
    try {
      assertCanonicalNodeHeaderPair(nodeExecutable, headersRoot);
    } catch (error) {
      throw Object.assign(new Error(`Node ${nodeExecutable} requires matching headers at ${headersRoot}: ${error.message}`),
        { code: "observer_probe_headers_invalid" });
    }
    const env = buildCanonicalChildEnvironment({ temporaryRoot: owner.root });
    mkdirSync(env.HOME, { mode: 0o700 });
    const suite = "observer-preflight";
    const result = await runChild({ suite, label: "compile Companion output observer",
      command, args, timeoutMs, cwd, env, signal, resourceOwner: owner });
    const failure = canonicalChildAcceptanceFailure(result, { suite, timeoutMs, requireNaturalExit: true });
    if (failure) throw failure;
    const output = lstatSync(outputPath, { throwIfNoEntry: false });
    if (!output?.isFile() || output.size === 0) throw Object.assign(
      new Error("Clang did not produce the Companion output observer"), { code: "observer_probe_output_missing" });
  } finally {
    const [cleanup] = cleanupCanonicalTestResources([owner]);
    if (!cleanup.completed) throw Object.assign(
      new Error(`Could not clean observer probe ${owner.root}: ${cleanup.failures.join(", ")}`),
      { code: "observer_probe_cleanup_failed" });
  }
}
