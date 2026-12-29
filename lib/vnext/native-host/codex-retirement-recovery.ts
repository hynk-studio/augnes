import { createPublicKey, verify } from "node:crypto";
import { createProtocolSha256V01 as digest } from "../protocol-primitives";
import {
  launchedServicePresentV01, launcherRegistrationGoneV01, type LauncherRegistrationV01,
} from "./codex-retirement-launchers";

/** Private lifecycle data. The signing key is never held by the observer. */
export type LaunchRecoveryV01 = {
  publicKey: string;
  supervisor: number;
  revision: string;
  pending: readonly LauncherRegistrationV01[];
};

export type LaunchRecoveryApprovalV01 = Readonly<{ binding: string; signature: string }>;

export function recoveryVerifierV01(encoded: string) {
  if (typeof encoded !== "string" || encoded.length !== 60) throw new Error("retirement_recovery_key_invalid");
  const key = createPublicKey({ key: Buffer.from(encoded, "base64"), format: "der", type: "spki" });
  if (key.asymmetricKeyType !== "ed25519" || key.export({ format: "der", type: "spki" }).toString("base64") !== encoded)
    throw new Error("retirement_recovery_key_invalid");
  return key;
}

function absent(pid: number) {
  if (!Number.isSafeInteger(pid) || pid < 2 || pid > 0x7fff_ffff) return false;
  try { process.kill(pid, 0); return false; }
  catch (error) { return (error as NodeJS.ErrnoException).code === "ESRCH"; }
}

export function launchPairGoneV01(row: LauncherRegistrationV01) {
  return absent(row.launcher) && launcherRegistrationGoneV01(row);
}

export function launchOccupantsGoneV01(rows: readonly LauncherRegistrationV01[], supervisor: number) {
  return absent(supervisor) && rows.every(launchPairGoneV01);
}

/** Expose counts and an action-bound digest only. Unknown absence, including
 * reuse of a process ID, blocks the action. Never terminate a process here. */
export function observeInterruptedLaunchV01(
  state: LaunchRecoveryV01, accepted: readonly LauncherRegistrationV01[], size: number, evidence: string,
) {
  const rows = [...accepted, ...state.pending];
  const missing = size - rows.length;
  const present = rows.filter(r => launchedServicePresentV01(r.launcher, r.service)).length;
  const result = { missing, present, staged: state.pending.length, admitted: accepted.length,
    supervisor_absent: absent(state.supervisor) };
  if (missing || !state.pending.length || present || !result.supervisor_absent ||
      !launchOccupantsGoneV01(rows, state.supervisor))
    return { ...result, status: "retain" as const };
  return { ...result, status: "review" as const,
    binding: digest(JSON.stringify({ action: "reserve_after_interrupted_launch_v1", evidence })) };
}

export function requireLaunchRecoveryApprovalV01(
  approval: LaunchRecoveryApprovalV01, binding: string, publicKey: string,
) {
  if (approval?.binding !== binding || typeof approval.signature !== "string" ||
      !/^[A-Za-z0-9+/]{86}==$/u.test(approval.signature) ||
      !verify(null, Buffer.from(binding, "utf8"), recoveryVerifierV01(publicKey), Buffer.from(approval.signature, "base64")))
    throw new Error("retirement_recovery_approval_required");
}
