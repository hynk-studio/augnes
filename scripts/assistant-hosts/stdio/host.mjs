import assert from 'node:assert/strict';
import path from 'node:path';
import { realpathSync } from 'node:fs';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import { hostConfig } from '../../assistant-host-config.mjs';
import { runCanonicalChild, canonicalChildAcceptanceFailure } from '../../canonical-child-runner.mjs';

const repo = path.resolve(import.meta.dirname, '../../..');

// Only use explicitly selected, trusted local installations. On Linux run in
// an isolated container with loopback only. No provider key or host HOME is inherited.
function launch(command, args, home, setup) {
  const physical = realpathSync(command);
  if (process.platform === 'linux') {
    assert(
      Object.values(networkInterfaces())
        .flat()
        .every((a) => a.internal),
      'Use an offline container with only loopback network access.',
    );
    return { command: physical, args };
  }
  assert.equal(process.platform, 'darwin', 'Needs a macOS sandbox or an offline Linux container.');
  const packages = physical.lastIndexOf('/node_modules/');
  const dirs = [home, repo, setup, path.dirname(path.dirname(process.execPath)), physical];
  if (packages > 0) dirs.push(physical.slice(0, packages) + '/node_modules');
  const profile = `(version 1)
      (allow default)
      (deny network*)
      (allow network-bind (local ip "localhost:*"))
      (allow network-inbound (local ip "localhost:*"))
      (allow network-outbound (remote ip "localhost:*"))
      (deny process-exec (literal "/usr/bin/open"))
      (deny mach-lookup (global-name "com.apple.securityd") (global-name "com.apple.securityd.xpc") (global-name "com.apple.secd") (global-name "com.apple.securityd.system"))
      (deny file-read* (subpath "/Users"))
      (allow file-read-metadata)
      (allow file-read* ${dirs.map((d) => '(subpath ' + JSON.stringify(d) + ')').join(' ')})
      (deny file-write*)
      (allow file-write* (subpath ${JSON.stringify(home)}) (literal "/dev/null") (literal "/dev/tty"))`;
  return { command: '/usr/bin/sandbox-exec', args: ['-p', profile, physical, ...args] };
}

export const tools = ['list_file_requests', 'read_exchange_text', 'return_text_edit', 'lookup_file_return'];
const asJson = async (where, value) => {
  await mkdir(path.dirname(where), { recursive: true });
  await writeFile(where, typeof value === 'string' ? value : JSON.stringify(value), { mode: 0o600, flag: 'wx' });
};

export async function runHost({ root, host, command, connection, url, prompt, timeoutMs = 45000, signal, onStat }) {
  const home = await mkdtemp(path.join(root, host + '-')),
    tmp = path.join(home, 'tmp'),
    cwd = path.join(home, 'work');
  await mkdir(tmp);
  await mkdir(cwd);
  const model = 'test-local';
  assert.match(url, /^http:\/\/127\.0\.0\.1:\d+$/);
  assert(path.isAbsolute(command), 'Supply an absolute path to the host executable.');
  const cfg = hostConfig(host, connection);
  const baseURL = url + '/v1';
  const env = {
    PATH: [path.dirname(process.execPath), '/usr/bin', '/bin', '/usr/sbin', '/sbin'].join(path.delimiter),
    HOME: home,
    TMPDIR: tmp,
    USER: 'fixture',
    LANG: 'en_US.UTF-8',
    TERM: 'dumb',
    NO_COLOR: '1',
    NO_PROXY: '127.0.0.1',
    XDG_CONFIG_HOME: path.join(home, '.config'),
    XDG_DATA_HOME: path.join(home, '.local/share'),
    XDG_CACHE_HOME: path.join(home, '.cache'),
    DO_NOT_TRACK: '1',
    NO_OPEN_BROWSER: '1',
    BROWSER: '/usr/bin/false',
    DISABLE_TELEMETRY: '1',
  };
  const filename = path.join(home, 'mcp.json');
  const execute = async (args, label = 'session') => {
    // Watch for accidental credential output across chunk boundaries. Retain
    // neither raw host output nor prompts, even on a failed invocation.
    const secret = connection.env.AUGNES_WEB_FIXTURE_COOKIE.split('=')[1];
    assert(secret);
    let exposed = false;
    function monitor() {
      let tail = '';
      return {
        write(chunk) {
          const data = tail + chunk;
          if (data.includes(secret)) exposed = true;
          tail = data.slice(-secret.length);
        },
      };
    }
    const suite = 'assistant-hosts';
    const r = await runCanonicalChild({
      suite,
      label: host + '-' + label,
      cwd,
      ...launch(command, args, home, connection.args[1]),
      env,
      signal,
      timeoutMs,
      log() {},
      stdout: monitor(),
      stderr: monitor(),
    });
    const failure = canonicalChildAcceptanceFailure(r, { suite, timeoutMs, requireNaturalExit: true });
    onStat({
      host,
      label,
      exit: r.exit_code,
      elapsed_ms: r.duration_ms,
      clean: r.cleanup_completed,
      remaining: r.remaining_owned_processes,
    });
    assert(!exposed, 'Host exposed a fixture login.');
    if (failure) throw failure;
  };
  const runArgs = [];
  if (host === 'pi') {
    const agent = path.join(home, '.pi', 'agent');
    Object.assign(env, { PI_CODING_AGENT_DIR: agent, PI_OFFLINE: '1' });
    await asJson(path.join(agent, 'mcp.json'), cfg);
    await asJson(path.join(agent, 'models.json'), {
      providers: {
        exercise: {
          baseUrl: baseURL,
          api: 'openai-completions',
          apiKey: 'local-fixture',
          models: [{ id: model, reasoning: false, contextWindow: 16384, maxTokens: 1600 }],
        },
      },
    });
    runArgs.push(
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
      prompt,
    );
  } else if (host === 'opencode-v2') {
    // V2 has its own provider and permission formats and starts a shared
    // service by default. Give every test session a private server instead.
    Object.assign(env, {
      OPENCODE_DISABLE_MODELS_FETCH: '1',
      OPENCODE_DISABLE_AUTOUPDATE: '1',
      OPENCODE_DISABLE_DEFAULT_PLUGINS: '1',
      OPENCODE_DISABLE_LSP_DOWNLOAD: '1',
      EXERCISE_LOCAL_KEY: 'local-fixture',
    });
    await asJson(path.join(cwd, 'opencode.json'), {
      ...cfg,
      providers: {
        exercise: {
          name: 'Local test provider',
          env: ['EXERCISE_LOCAL_KEY'],
          package: '@opencode/ai/providers/openai-compatible',
          settings: { baseURL },
          models: { [model]: { name: model } },
        },
      },
      permissions: [
        { action: '*', resource: '*', effect: 'deny' },
        { action: 'augnes_*', resource: '*', effect: 'allow' },
      ],
    });
    runArgs.push(
      'run',
      '--standalone',
      '--format',
      'json',
      '--model',
      'exercise/' + model,
      '--title',
      'Augnes file review',
      prompt,
    );
  } else if (host === 'opencode') {
    const config = path.join(home, 'opencode.json');
    Object.assign(env, {
      OPENCODE_CONFIG: config,
      OPENCODE_DISABLE_MODELS_FETCH: '1',
      OPENCODE_DISABLE_AUTOUPDATE: '1',
      OPENCODE_DISABLE_DEFAULT_PLUGINS: '1',
      OPENCODE_DISABLE_CLAUDE_CODE: '1',
      OPENCODE_DISABLE_LSP_DOWNLOAD: '1',
    });
    await asJson(config, {
      ...cfg,
      autoupdate: false,
      share: 'disabled',
      snapshot: false,
      enabled_providers: ['exercise'],
      provider: {
        exercise: {
          npm: '@ai-sdk/openai-compatible',
          name: 'Local test provider',
          options: { baseURL, apiKey: 'local-fixture' },
          models: { [model]: { name: model, tool_call: true, limit: { context: 16384, output: 1600 } } },
        },
      },
      permission: { '*': 'deny', 'augnes_*': 'allow' },
    });
    runArgs.push(
      'run',
      '--pure',
      '--format',
      'json',
      '--model',
      'exercise/' + model,
      '--title',
      'Augnes file review',
      prompt,
    );
  } else if (host === 'claude-code') {
    Object.assign(env, {
      CLAUDE_CONFIG_DIR: path.join(home, '.claude'),
      CLAUDE_CODE_TMPDIR: tmp,
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
      DISABLE_AUTOUPDATER: '1',
      ANTHROPIC_BASE_URL: url,
      ANTHROPIC_API_KEY: 'local-fixture',
      ENABLE_TOOL_SEARCH: 'false',
    });
    await asJson(filename, cfg);
    runArgs.push(
      '--bare',
      '--print',
      '--verbose',
      '--output-format',
      'stream-json',
      '--no-session-persistence',
      '--strict-mcp-config',
      '--mcp-config',
      filename,
      '--model',
      model,
      '--tools',
      '',
      '--permission-mode',
      'dontAsk',
      '--allowedTools',
      tools.map((t) => 'mcp__augnes__' + t).join(','),
      '--',
      prompt,
    );
  } else if (host === 'copilot') {
    Object.assign(env, {
      COPILOT_HOME: path.join(home, '.copilot'),
      COPILOT_OFFLINE: 'true',
      COPILOT_PROVIDER_TYPE: 'openai',
      COPILOT_PROVIDER_BASE_URL: baseURL,
      COPILOT_PROVIDER_WIRE_API: 'completions',
      COPILOT_MODEL: model,
      COPILOT_PROVIDER_MAX_PROMPT_TOKENS: '65536',
      COPILOT_PROVIDER_MAX_OUTPUT_TOKENS: '1600',
    });
    await asJson(filename, cfg);
    runArgs.push(
      '--disable-builtin-mcps',
      '--additional-mcp-config',
      '@' + filename,
      '--no-color',
      '--output-format',
      'json',
      '--allow-tool',
      'augnes',
      '-p',
      prompt,
    );
  } else if (host === 'cline') {
    env.CLINE_TRUST_WORKSPACE = '1';
    const config = path.join(home, '.cline'),
      data = path.join(config, 'data');
    await asJson(path.join(data, 'settings', 'cline_mcp_settings.json'), cfg);
    await execute(
      [
        'auth',
        '--config',
        config,
        '--data-dir',
        data,
        '--provider',
        'openai',
        '--modelid',
        model,
        '--baseurl',
        baseURL,
        '--apikey',
        'local-fixture',
      ],
      'local-provider',
    );
    runArgs.push(
      '--config',
      config,
      '--data-dir',
      data,
      '--json',
      '--provider',
      'openai',
      '--model',
      model,
      '--timeout',
      '40',
      '--retries',
      '1',
      prompt,
    );
  } else if (host === 'codex') {
    const dir = path.join(home, '.codex');
    Object.assign(env, { CODEX_HOME: dir });
    await asJson(
      path.join(dir, 'config.toml'),
      `model_provider = "exercise"
model = "${model}"
approval_policy = "never"
sandbox_mode = "read-only"
check_for_update_on_startup = false

[model_providers.exercise]
name = "Local test"
base_url = "${baseURL}"
wire_api = "responses"
requires_openai_auth = false

[analytics]
enabled = false

${cfg}
AUGNES_WEB_FIXTURE_COOKIE = ${JSON.stringify(connection.env.AUGNES_WEB_FIXTURE_COOKIE)}
`,
    );
    runArgs.push('exec', '--ephemeral', '--skip-git-repo-check', '--json', '-s', 'read-only', prompt);
  } else throw new Error('Unknown client');
  await execute(runArgs);
}
