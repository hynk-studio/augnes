import childProcess from "node:child_process";
import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";

// Override only the OS probe in this disposable process. No host is rebooted or
// aged. The successor, the historical checkout and the independent owner are real.
export function simulatedBoot(when, check, unreadablePid = 0) {
  const read = fs.readFileSync, command = childProcess.spawnSync, now = Date.now;
  Date.now = () => Math.max(now(), when * 1000 + 1_000);
  fs.readFileSync = (file, ...args) => {
    if (file === "/proc/stat") return `btime ${when}\n`;
    if (unreadablePid && file === `/proc/${unreadablePid}/stat`) throw Object.assign(new Error("fixture restricted"), { code: "EACCES" });
    return read(file, ...args);
  };
  childProcess.spawnSync = (file, args, options) => {
    if (file === "/usr/sbin/sysctl" && args.join(" ") === "-n kern.boottime") return { status: 0, stdout: `{ sec = ${when}, usec = 0 }\n` };
    if (unreadablePid && file === "/bin/ps" && args.at(-1) === String(unreadablePid)) return { status: 1, stdout: "" };
    return command(file, args, options);
  };
  syncBuiltinESMExports();
  try { return check(); }
  finally { fs.readFileSync = read; childProcess.spawnSync = command; Date.now = now; syncBuiltinESMExports(); }
}
