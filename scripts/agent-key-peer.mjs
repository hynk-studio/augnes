// Optional real Mac host check. Each process gets a fresh home, the
// private MCP relay and a deterministic Chat Completions fixture only.
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, readFile, realpath, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { hostConfig } from './assistant-host-config.mjs';
import { runCanonicalChild, canonicalChildAcceptanceFailure } from './canonical-child-runner.mjs';
import { withProvider, inventory, results } from './assistant-hosts/stdio/provider.mjs';

function unpack(value, depth = 0) {
  if (!value || depth > 6) return;
  if (Array.isArray(value)) return value.map((v) => unpack(v, depth + 1)).find(Boolean);
  if (typeof value === 'string') {
    const start = value.indexOf('{'),
      end = value.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return unpack(JSON.parse(value.slice(start, end + 1)), depth + 1);
      } catch {
        return;
      }
    }
  }
  if (typeof value === 'object') {
    if (value.subject || value.outcome || value.code) return value;
    for (const child of [value.text, value.content, value.result, value.output]) {
      const data = unpack(child, depth + 1);
      if (data) return data;
    }
  }
}

async function launch({ root, host, pi, openclaw, connection, safe }, url) {
  assert.equal(process.platform, 'darwin');
  const isPi = host === 'pi';
  const binary = await realpath(isPi ? pi : path.join(openclaw, 'openclaw.mjs'));
  const modules = binary.lastIndexOf('/node_modules/');
  assert(modules > 0);
  const folder = isPi ? path.join(binary.slice(0, modules), 'node_modules/@earendil-works/pi-coding-agent') : openclaw;
  const pkg = JSON.parse(await readFile(path.join(folder, 'package.json'), 'utf8'));
  assert.equal(pkg.name, isPi ? '@earendil-works/pi-coding-agent' : 'openclaw');
  const home = await mkdtemp(path.join(root, host + '-'));
  const args = [],
    env = {
      HOME: home,
      TMPDIR: home,
      USER: 'fixture',
      LANG: 'en_US.UTF-8',
      TERM: 'dumb',
      PATH: [path.dirname(process.execPath), '/usr/bin', '/bin', '/usr/sbin', '/sbin'].join(':'),
      XDG_CONFIG_HOME: home,
      XDG_CACHE_HOME: home,
      XDG_DATA_HOME: home,
      NO_PROXY: '127.0.0.1',
      DO_NOT_TRACK: '1',
      DISABLE_TELEMETRY: '1',
      NO_COLOR: '1',
      BROWSER: '/usr/bin/false',
    };
  const model = 'test-local',
    provider = {
      baseUrl: url + '/v1',
      api: 'openai-completions',
      apiKey: 'local-fixture',
      models: [{ id: model, name: 'Local exercise', reasoning: false, contextWindow: 65536, maxTokens: 1600 }],
    };
  const config = hostConfig(host, connection);
  const save = (file, value) => writeFile(file, JSON.stringify(value), { flag: 'wx', mode: 0o600 });
  const prompt = 'Use the private Augnes project connection for the selected synthetic study.';
  if (isPi) {
    const dir = path.join(home, 'agent');
    await mkdir(dir);
    env.PI_CODING_AGENT_DIR = dir;
    env.PI_OFFLINE = '1';
    await save(path.join(dir, 'mcp.json'), config);
    await save(path.join(dir, 'models.json'), { providers: { exercise: provider } });
    args.push(
      '-p',
      '--mode',
      'json',
      '--offline',
      '--no-session',
      '--no-extensions',
      '-e',
      'builtin:mcp',
      '--no-skills',
      '--no-prompt-templates',
      '--no-themes',
      '--no-context-files',
      '--tools',
      'mcp__augnes__*',
      '--model',
      'exercise/' + model,
      prompt
    );
  } else {
    env.OPENCLAW_HOME = home;
    env.OPENCLAW_OFFLINE = '1';
    env.OPENCLAW_DISABLE_BONJOUR = '1';
    const file = path.join(home, 'openclaw.json');
    await save(file, {
      ...config,
      models: { providers: { exercise: provider } },
      agents: { defaults: { model: { primary: 'exercise/' + model }, contextInjection: 'never' } },
      tools: { allow: ['bundle-mcp'] },
      logging: { level: 'warn', file: path.join(home, 'local.log') },
      plugins: { enabled: false },
    });
    args.push('agent', 'exec', prompt, '--config', file, '--code-mode', 'direct', '--json', '--timeout', '18');
  }
  const [relay, socket] = connection.args;
  const dirs = [
    home,
    binary.slice(0, modules) + '/node_modules',
    path.dirname(path.dirname(process.execPath)),
    relay,
    path.dirname(socket),
  ];
  const quote = JSON.stringify;
  const sandbox = `(version 1)
    (allow default)
    (deny network*)
    (allow network-outbound (remote ip "localhost:${new URL(url).port}") (remote unix-socket (path ${quote(socket)})))
    (deny process-exec (literal "/usr/bin/open"))
    (deny mach-lookup (global-name "com.apple.securityd") (global-name "com.apple.securityd.xpc")
      (global-name "com.apple.secd") (global-name "com.apple.securityd.system"))
    (deny file-read* (subpath "/Users") (subpath ${quote(root)}))
    (allow file-read-metadata)
    (allow file-read* ${dirs.map((d) => '(subpath ' + quote(d) + ')').join(' ')})
    (deny file-write*)
    (allow file-write* (subpath ${quote(home)}) (literal "/dev/null") (literal "/dev/tty"))`;
  async function execute(label, params) {
    let data = '',
      exposure = false;
    const monitor = {
      write(chunk) {
        data += chunk;
        try {
          safe(data);
        } catch {
          exposure = true;
        }
        data = data.slice(-16384);
      },
    };
    const result = await runCanonicalChild({
      suite: 'assistant-hosts',
      label,
      log() {},
      command: '/usr/bin/sandbox-exec',
      args: ['-p', sandbox, process.execPath, ...params],
      env,
      cwd: home,
      timeoutMs: 40000,
      stdout: monitor,
      stderr: monitor,
    });
    assert(!exposure, 'Credential output in local host');
    const failure = canonicalChildAcceptanceFailure(result, { requireNaturalExit: true });
    if (failure) {
      const diagnostic = data
        .split('\n')
        .filter(
          (line) =>
            /error|denied|invalid|EPERM|EACCES|timeout|"kind":|"message":|failed/i.test(line) && line.length < 220
        )
        .slice(-8);
      console.log(host, label, result.exit_code, result.timed_out, diagnostic);
      throw failure;
    }
    console.log(
      'PASS',
      host,
      pkg.version,
      label,
      'exit',
      result.exit_code,
      'remaining',
      result.remaining_owned_processes
    );
  }
  // The same profile must block a read of the device handle, even as
  // the same login. No signer path is sent to either host or model.
  await execute('isolation', [
    '--input-type=module',
    '-e',
    `
    import {openSync} from 'node:fs';
    try {openSync(${quote(path.join(root, 'profile-0/signing.handle'))},'r');process.exit(2);}
    catch(e){if(!['EPERM','EACCES'].includes(e.code))process.exit(3);}
  `,
  ]);
  await execute('host', [binary, ...args]);
  // Inspect only caller-owned regular config, transcript and log files.
  let checked = 0;
  for (const entry of await readdir(home, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !/\.(jsonl?|log|ndjson)$/.test(entry.name)) continue;
    safe(await readFile(path.join(entry.parentPath, entry.name), 'utf8'));
    checked++;
  }
  assert(checked > 0);
  console.log('PASS', host, 'checked', checked, 'local text files.');
}

export async function runPeer(options) {
  const { host, tools, safe, flow } = options;
  let state = flow.next(),
    observed = false,
    terminal = false;
  const calls = [];
  await withProvider({
    decide(body) {
      safe(JSON.stringify(body));
      const provided = inventory(body);
      console.log(
        host,
        'local model request',
        provided.filter((t) => t.name?.includes('augnes')).length,
        'project tools, results',
        results(body).length
      );
      const available = tools.map((name) => provided.find((t) => t.name?.endsWith(name)));
      if (!available.every(Boolean)) {
        if (!observed && !available.some(Boolean)) return { text: 'Private sample' };
        throw new Error('Incomplete project tool set.');
      }
      assert.equal(provided.filter((t) => t.name?.includes('augnes')).length, tools.length);
      if (observed && !terminal) {
        const result = unpack(results(body).at(-1));
        assert(result, 'Missing ' + host + ' tool reply for ' + calls.at(-1));
        if (result.code) throw new Error('Host refusal: ' + result.code);
        state = flow.next(result);
      }
      observed = true;
      if (state.done) {
        terminal = true;
        return { text: 'Checked the saved project.' };
      }
      const [name, args] = state.value;
      calls.push(name);
      return { ...available[tools.indexOf(name)], args };
    },
    run: (url) => launch(options, url),
  });
  assert(terminal, 'Host did not return the final saved state to the fixture.');
  console.log('PASS', host, 'tools', calls.join(','));
  return state.value;
}
