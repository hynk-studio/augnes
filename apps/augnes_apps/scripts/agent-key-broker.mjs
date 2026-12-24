import { once } from 'node:events';
import { chmod, mkdtemp, rmdir } from 'node:fs/promises';
import { createServer } from 'node:net';
import path from 'node:path';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { serveAgentHost } from './agent-host-stdio.mjs';
import { keyProjects } from './agent-key-client.mjs';

// Start from a trusted process outside the host's file and network sandbox.
// Expose one private MCP session. Never delegate an arbitrary HTTP transport,
// signing primitive, credential file, issuer setting or maintenance operation.
export async function withKeyBroker(parent, profile, run) {
  const connection = keyProjects(profile);
  const dir = await mkdtemp(path.join(parent, 'key-'));
  const address = path.join(dir, 'mcp.sock');
  // Some CLIs start a separate relay for discovery and execution.
  // Keep previews private to each transport and limit simultaneous clients.
  const clients = new Map();
  const listener = createServer((socket) => {
    if (clients.size >= 2) return socket.destroy();
    socket.on('error', () => socket.destroy());
    const transport = new StdioServerTransport(socket, socket);
    const started = serveAgentHost(connection, transport).catch(() => {
      socket.destroy();
    });
    const done = new Promise((resolve) => socket.once('close', resolve))
      .then(async () => {
        const server = await started;
        await server?.close();
      })
      .finally(() => clients.delete(socket));
    clients.set(socket, done);
  });
  try {
    if (Buffer.byteLength(address) > 100) throw new Error('Use a shorter private directory.');
    await chmod(dir, 0o700);
    listener.listen(address);
    await once(listener, 'listening');
    await chmod(address, 0o600);
    return await run({
      command: process.execPath,
      args: [path.join(import.meta.dirname, 'agent-key-relay.mjs'), address],
      env: {},
    });
  } finally {
    const closed = listener.listening && new Promise((resolve) => listener.close(resolve));
    for (const client of clients.keys()) client.destroy();
    await Promise.all([closed, ...clients.values()]);
    await rmdir(dir);
  }
}
