// Print a private configuration fragment. No client files are edited and
// neither setup path starts a process or signs in.
import { accessSync, constants, realpathSync, statSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { assertPreparationNode, inspectWebSetup } from './prepare-llama-connection.mjs';

const hosts = ['pi', 'openclaw', 'hermes', 'opencode', 'opencode-v2', 'claude-code', 'copilot', 'antigravity', 'cursor', 'cline', 'codex'];
const help = `Usage: node scripts/assistant-host-config.mjs HOST SETUP_FILE HTTPS_ORIGIN [--read-only]
       node scripts/assistant-host-config.mjs HOST --agent-launcher ABSOLUTE_EXECUTABLE
HOST: ${hosts.join(', ')}
Print one private entry. Review it before adding it to the host.
For an independent agent, supply only a trusted local launcher path. The launcher
owns authentication and permissions. It must work without arguments.
For Web file review, use the first form.
Use an existing task or participant setup and select its HTTPS origin independently.
Use --read-only to omit editing and submission from this server.
`;

// A pure format conversion also lets local integration checks use the exact
// client dialect without making test authentication a product option.
export function hostConfig(host, { command, args, env }) {
  if (!hosts.includes(host)) throw new Error(help);
  // Several clients expand placeholders in strings, even inside JSON arrays.
  for (const value of [command, ...args, ...Object.values(env)]) {
    if (/[\x00-\x1f\x7f]|\$\{|\{(?:env|file):/iu.test(value))
      throw new Error('Choose paths without control characters or host configuration placeholders.');
  }
  if (host === 'codex') {
    const quote = JSON.stringify;
    const entry = `[mcp_servers.augnes]
command = ${quote(command)}
args = ${quote(args)}
`;
    if (!Object.keys(env).length) return entry;
    if (!env.AUGNES_WEB_ORIGIN) throw new Error('Use a private launcher for independent credentials.');
    return entry + `
[mcp_servers.augnes.env]
AUGNES_WEB_ORIGIN = ${quote(env.AUGNES_WEB_ORIGIN)}
`;
  }
  if (host === 'opencode' || host === 'opencode-v2') {
    const augnes = { type: 'local', command: [command, ...args], environment: env };
    return { mcp: host === 'opencode' ? { augnes } : { servers: { augnes } } };
  }
  const server = { command, args, env };
  if (host === 'openclaw') return { mcp: { servers: { augnes: { transport: 'stdio', ...server } } } };
  if (host === 'hermes') return { mcp_servers: { augnes: server } };
  if (host === 'pi') server.exposure = 'direct';
  if (host === 'copilot') Object.assign(server, { type: 'local', tools: ['*'] });
  if (host === 'cline') return { mcpServers: { augnes: { transport: { type: 'stdio', ...server } } } };
  return { mcpServers: { augnes: server } };
}

export function prepareHostConfig(argv) {
  assertPreparationNode();
  const [host, filename, value, mode] = argv;
  if (filename === '--agent-launcher') {
    if (argv.length !== 3 || !hosts.includes(host)) throw new Error(help);
    let command;
    try {
      if (!path.isAbsolute(value) || !statSync(value).isFile()) throw new Error();
      command = realpathSync(value);
      accessSync(command, constants.X_OK);
    } catch {
      throw new Error('Select an existing executable launcher by its absolute path.');
    }
    return hostConfig(host, { command, args: [], env: {} });
  }
  const origin = value;
  if (!(argv.length === 3 || (argv.length === 4 && mode === '--read-only')) ||
      !hosts.includes(host) || !filename || !origin) throw new Error(help);
  const { setupPath, digest } = inspectWebSetup(filename, origin);
  const adapter = realpathSync(path.join(import.meta.dirname, '../apps/augnes_apps/scripts/file-review-stdio.mjs'));
  return hostConfig(host, {
    command: realpathSync(process.execPath), args: [adapter, setupPath, '--setup-sha256', digest, ...argv.slice(3)],
    env: { AUGNES_WEB_ORIGIN: origin },
  });
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  try {
    const args = process.argv.slice(2);
    const config = args.length === 1 && args[0] === '--help' ? help : prepareHostConfig(args);
    process.stdout.write(typeof config === 'string' ? config : JSON.stringify(config, null, 2) + '\n');
  } catch (error) {
    process.stderr.write((error.code && !/^[a-z_]+$/.test(error.code)
      ? 'Check the selected files and the Augnes checkout.' : error.message) + '\n');
    process.exitCode = 1;
  }
}
