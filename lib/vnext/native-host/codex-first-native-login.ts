import { spawnSync } from "node:child_process";
import { lstatSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import path from "node:path";
import { canonicalizeProtocolValueV01, createProtocolSha256V01 } from "../protocol-primitives";

// This scope means one new browser login by the owner. Never apply it to an
// existing credential, a brokered account, or an arbitrary backend.
export const FRESH_PERSONAL_SCOPE = createProtocolSha256V01(canonicalizeProtocolValueV01({
  account: "owner_selected_personal_chatgpt", origin: "https://chatgpt.com",
  source: "single_browser_login_in_empty_private_home",
}));

export function pinBrowserAccount(previous: string | undefined, observed: string,
  plan: unknown, origin: string): string {
  if (origin !== "https://chatgpt.com" || typeof plan !== "string" ||
      !["free", "go", "plus", "pro", "prolite", "promax"].includes(plan) ||
      (previous !== undefined && observed !== previous))
    throw new Error("codex_candidate_first_account_changed");
  return observed;
}

export function firstNativeEnvironment(root: string): NodeJS.ProcessEnv {
  return {
    NODE_ENV: "production", PATH: "/usr/bin:/bin:/usr/sbin:/sbin", NO_COLOR: "1",
    HOME: path.join(root, "home"), CODEX_HOME: path.join(root, "codex-home"),
    CODEX_SQLITE_HOME: path.join(root, "sqlite"), TMPDIR: path.join(root, "tmp"),
  };
}

// The official login subcommand rejects --strict-config. File storage must
// already be selected before the client clears any prior session.
export const FIRST_LOGIN_ARGS = Object.freeze([
  "-c", 'cli_auth_credentials_store="file"', "-c", 'mcp_oauth_credentials_store="disabled"',
  "-c", "check_for_update_on_startup=false", "-c", "analytics.enabled=false", "login",
]);

export function reserveFirstLogin(claim: string, fingerprint: string) {
  const marker = fingerprint + "\n";
  writeFileSync(claim, marker, { flag: "wx", mode: 0o600, flush: true });
  const expected = lstatSync(claim);
  return () => {
    const file = lstatSync(claim);
    if (!file.isFile() || file.nlink !== 1 || file.dev !== expected.dev || file.ino !== expected.ino ||
        (file.mode & 0o077) !== 0 || file.size !== marker.length || readFileSync(claim, "utf8") !== marker)
      throw new Error("codex_candidate_first_reservation_changed");
  };
}

export function assertFirstPrivateInputs(root: string, loggedIn: boolean) {
  const home = path.join(root, "codex-home");
  const forbidden = ["/etc/codex/config.toml", "/etc/codex/managed_config.toml", "/etc/codex/requirements.toml",
    path.join(home, "config.toml"), path.join(home, "managed_config.toml"), path.join(home, "requirements.toml")];
  for (let dir = path.join(root, "execution"); ; dir = path.dirname(dir)) {
    forbidden.push(path.join(dir, ".codex", "config.toml"));
    if (dir === path.dirname(dir)) break;
  }
  if (forbidden.some(file => lstatSync(file, { throwIfNoEntry: false })))
    throw new Error("codex_candidate_first_configuration_conflict");
  // No credential bytes, contents, or credential fingerprints enter Augnes.
  const file = path.join(home, "auth.json");
  const stat = lstatSync(file, { throwIfNoEntry: false });
  if (loggedIn ? (!stat || !stat.isFile() || stat.nlink !== 1 || stat.uid !== process.getuid!() ||
        (stat.mode & 0o077) !== 0 || stat.size === 0 || realpathSync.native(file) !== file) : !!stat)
    throw new Error("codex_candidate_first_private_login_invalid");
}

export async function checkBrowserLoginHost() {
  if (process.platform !== "darwin" || process.arch !== "arm64" || !process.getuid?.())
    throw new Error("codex_candidate_first_registered_mac_required");
  // Only ask whether configuration is forced. Never retrieve the settings.
  const managed = spawnSync("/usr/bin/osascript", ["-l", "JavaScript", "-e",
    'ObjC.import("CoreFoundation"); ["config_toml_base64","requirements_toml_base64"].some(function(k) { return !!$.CFPreferencesAppValueIsForced($(k), $("com.openai.codex")) }) ? "managed" : "clear"'],
    { encoding: "utf8", timeout: 5_000, maxBuffer: 4096, stdio: ["ignore", "pipe", "ignore"] });
  if (managed.status !== 0 || managed.stdout?.trim() !== "clear")
    throw new Error("codex_candidate_first_managed_preferences_unconfirmed");
  // The pinned login client tries to cancel a listener on a busy callback
  // port. Refuse a collision before reserving. Never contact that listener.
  await new Promise<void>((resolve, reject) => {
    const server = createServer(socket => socket.destroy());
    const stop = () => reject(new Error("codex_candidate_first_callback_unavailable"));
    server.once("error", stop);
    server.listen({ host: "127.0.0.1", port: 1455, exclusive: true },
      () => server.close(error => error ? stop() : resolve()));
  });
}
