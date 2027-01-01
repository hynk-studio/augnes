import { createHash } from "node:crypto";
import { closeSync, fstatSync, openSync, readSync } from "node:fs";

// Callers own path and identity checks. Reopen and read all bytes on *each*
// observation, including the last check before spawn. Never reuse a digest.
export function codexExecutableFingerprintV01(file: string): string {
  const fd = openSync(file, "r");
  try {
    const stat = fstatSync(fd);
    // Preserve the regular-file and readFileSync size boundary. A concurrent
    // writer must not turn a synchronous identity check into an unbounded read.
    if (!stat.isFile() || stat.size > 0x7fff_ffff)
      throw new Error("codex_executable_size_invalid");
    const hash = createHash("sha256");
    const block = Buffer.allocUnsafe(Math.min(stat.size || 1, 1024 * 1024));
    let remaining = stat.size;
    while (remaining > 0) {
      const count = readSync(fd, block, 0, Math.min(remaining, block.length), null);
      if (count === 0) throw new Error("codex_executable_size_changed");
      hash.update(block.subarray(0, count));
      remaining -= count;
    }
    if (readSync(fd, block, 0, 1, null) !== 0)
      throw new Error("codex_executable_size_changed");
    return `sha256:${hash.digest("hex")}`;
  } finally {
    closeSync(fd);
  }
}
