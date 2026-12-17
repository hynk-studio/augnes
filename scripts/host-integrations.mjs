import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { assistantConnections } from '../lib/assistant-connections.mts';
import {
  AUGNES_BRIDGE_TOOL_NAMES, AUGNES_WORK_READ_TOOL_NAMES, PUBLIC_TOOL_NAMES,
} from '../apps/augnes_apps/src/lib/tool-names.ts';
import { palmerReviewToolNames } from '../apps/augnes_apps/scripts/host-review-tool-names.mjs';
import { connectedProjectTool } from '../plugins/augnes-operator/mcp/connected-project-reader.mjs';
import { requestBoundReviewToolNames } from '../plugins/augnes-operator/mcp/request-bound-review.mjs';

const root = realpathSync(fileURLToPath(new URL('../', import.meta.url)));
const join = path.posix.join;

function sourcePath(relative) {
  if (path.isAbsolute(relative) || relative.split(/[\\/]/).includes('..')) {
    throw new Error('Expected a checkout-relative source.');
  }
  const file = realpathSync(path.join(root, relative));
  const within = path.relative(root, file);
  if (path.isAbsolute(within) || within === '..' || within.startsWith('..' + path.sep)) {
    throw new Error('Source outside the checkout.');
  }
  return file;
}

function readJson(source) { return JSON.parse(readFileSync(sourcePath(source), 'utf8')); }

function skills(directory) {
  return readdirSync(sourcePath(directory), { withFileTypes: true })
    .filter(entry => entry.isDirectory())
    .map(entry => join(directory, entry.name, 'SKILL.md'))
    .sort()
    .filter(source => existsSync(path.join(root, source)))
    .map(source => {
      const markdown = readFileSync(sourcePath(source), 'utf8');
      const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(markdown)?.[1];
      const name = /^name:[ \t]*([a-z0-9-]+)[ \t]*$/m.exec(frontmatter ?? '')?.[1];
      if (!name) throw new Error(`Missing declared skill name in ${source}`);
      return { name, source };
    });
}

const marketplace = '.agents/plugins/marketplace.json';
const catalog = readJson(marketplace);
const plugins = catalog.plugins.map(({ name, source, authority }) => {
  if (source.source !== 'local') throw new Error(`Expected a local marketplace entry for ${name}`);
  const directory = path.posix.normalize(source.path);
  const codexManifest = '.codex-plugin/plugin.json';
  const manifest = join(directory, existsSync(path.join(sourcePath(directory), codexManifest)) ? codexManifest : 'plugin.json');
  const declared = readJson(manifest);
  if (declared.name !== name) throw new Error(`Marketplace identity differs from ${manifest}`);
  const mcp = declared.mcpServers ? join(directory, declared.mcpServers) : null;
  const skillDirectory = join(directory, declared.skills ?? 'skills');
  return {
    id: `${name}@${catalog.name}`,
    ...(authority === undefined ? {} : { authority }),
    version: declared.version, directory, manifest,
    skills: existsSync(path.join(root, skillDirectory)) ? skills(skillDirectory) : [],
    mcp: mcp ? { source: mcp, servers: Object.keys(readJson(mcp).mcpServers) } : null,
  };
});

const operator = plugins.find(plugin => plugin.id === `augnes-operator@${catalog.name}`);
const server = readJson(operator.mcp.source).mcpServers['augnes-live-companion'];
if (server.command !== 'node' || server.args.length !== 1) throw new Error('Expected the declared Node Companion entry.');
const operatorEntry = join(operator.directory, server.cwd, server.args[0]);
const { handleMessageV01 } = await import(pathToFileURL(sourcePath(operatorEntry)).href);
// Listing is served before Companion discovery. No tools/call, profile or configured service is needed.
const { result } = await handleMessageV01({ jsonrpc: '2.0', id: 1, method: 'tools/list' });

const hookSource = '.codex/hooks.json';
const events = Object.entries(readJson(hookSource).hooks).flatMap(([event, groups]) =>
  groups.map(({ matcher, hooks }) => ({
    event, matcher,
    actions: hooks.map(({ type, command, statusMessage }) => ({ type, command, statusMessage })),
  })));

const inventory = {
  basis: 'Checked-in source declarations and the default Operator tools/list. Installation and live connection status are unobserved.',
  guide: 'docs/HOST_INTEGRATIONS.md',
  codex: {
    marketplace, plugins,
    repository_skills: skills('.agents/skills'),
    hooks: { source: hookSource, events },
    operator: { source: operatorEntry, tools: result.tools.map(({ name }) => name) },
  },
  standalone_skills: skills('skills'),
  chatgpt_app: {
    source: 'apps/augnes_apps/src/lib/tool-names.ts', registration: 'apps/augnes_apps/src/server.ts',
    public_default: PUBLIC_TOOL_NAMES, work_loop_readonly: AUGNES_WORK_READ_TOOL_NAMES,
    additional_with_public_agent_bridge: AUGNES_BRIDGE_TOOL_NAMES,
  },
  scoped_mcp: {
    connected_project: { source: 'plugins/augnes-operator/mcp/connected-project-reader.mjs', tools: [connectedProjectTool.name] },
    request_bound_review: { source: 'plugins/augnes-operator/mcp/request-bound-review.mjs', tools: requestBoundReviewToolNames },
    granted_delegation: { source: 'plugins/augnes-operator/mcp/managed-delegation-tasks/server.mjs' },
    private_web_file_review: { source: 'apps/augnes_apps/scripts/file-review-stdio.mjs' },
    palmer_host_review: {
      source: 'apps/augnes_apps/scripts/host-review-stdio.mjs',
      tools: Object.values(palmerReviewToolNames),
      pi_extension: 'apps/augnes_apps/scripts/pi-palmer-review.mjs',
    },
  },
};
const { values } = parseArgs({ options: {
  connections: { type: 'boolean' }, need: { type: 'string', multiple: true }, transport: { type: 'string', multiple: true },
  authority: { type: 'string', multiple: true },
} });
const query = new URLSearchParams();
for (const need of values.need ?? []) query.append('need', need);
for (const transport of values.transport ?? []) query.append('transport', transport);
for (const authority of values.authority ?? []) query.append('authority', authority);
const connections = assistantConnections(query);
console.log(JSON.stringify(values.connections || query.size ? connections : { ...inventory, assistant_connections: connections }, null, 2));
