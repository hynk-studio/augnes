import { fileURLToPath } from "node:url";
import { inspectVerificationCapacity } from "./local-canonical-capacity.mjs";
import { collectVerificationCapacityHost } from "./local-canonical-environment.mjs";
import { recoverVerificationSlot } from "./local-canonical-slot-recovery.mjs";
import { admitVerificationContext, verificationAnchorRoot } from "./local-canonical-verification-context.mjs";

const usage = "inspect [--checkout-context isolated-worktree] | recover --slot 1|2 --owner <ownership-id> [--checkout-context isolated-worktree]";

export function parseSlotCommand(args) {
  const [action, ...rest] = args;
  if (!["inspect", "recover"].includes(action) || rest.length % 2) throw new Error(usage);
  const options = new Map();
  for (let i = 0; i < rest.length; i += 2) {
    const key = rest[i];
    const keys = action === "recover" ? ["--checkout-context", "--slot", "--owner"] : ["--checkout-context"];
    if (!keys.includes(key) || options.has(key)) throw new Error(usage);
    options.set(key, rest[i + 1]);
  }
  const kind = options.get("--checkout-context") ?? "canonical";
  if (!["canonical", "isolated-worktree"].includes(kind)) throw new Error(usage);
  if (action === "inspect") return { action, kind };
  const slot = options.get("--slot"), ownershipId = options.get("--owner");
  if (!["1", "2"].includes(slot) || !/^[0-9a-f]{32}$/u.test(ownershipId ?? "")) throw new Error(usage);
  return { action, kind, slot: Number(slot), ownershipId };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const command = parseSlotCommand(process.argv.slice(2));
    if (process.platform !== "darwin") throw new Error("registered_mac_required");
    const context = admitVerificationContext({ repositoryRoot: process.cwd(), kind: command.kind });
    const result = command.action === "inspect"
      ? inspectVerificationCapacity({ context, host: collectVerificationCapacityHost(verificationAnchorRoot(context)) })
      : recoverVerificationSlot({ context, slot: command.slot, ownershipId: command.ownershipId });
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.error(error.code ?? error.message);
    process.exitCode = 1;
  }
}
