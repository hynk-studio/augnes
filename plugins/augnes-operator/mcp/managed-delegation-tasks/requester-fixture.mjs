import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { createTaskSessionFromClient, toolDeclarationFromMcpTool } from "@modelcontextprotocol/ext-tasks/client";

// SDK Client owns numeric request IDs. The Tasks requester requires a host
// dispatch for extension-specific wire results and owns these string IDs.
export async function connectTaskRequester(args, env, endpointId = "augnes-managed-delegation-stdio") {
  const protocolVersion = "2026-07-28";
  const clientInfo = { name: "augnes-reference-requester", version: "1" };
  const clientCapabilities = { extensions: { "io.modelcontextprotocol/tasks": {} } };
  const client = new Client(clientInfo, {
    capabilities: clientCapabilities, versionNegotiation: { mode: { pin: protocolVersion } },
  });
  const transport = new StdioClientTransport({ command: process.execPath, args, env, stderr: "pipe" });
  const traffic = [];
  const pending = new Map();
  let sequence = 0;
  try {
    await client.connect(transport);
    const declarations = (await client.listTools()).tools.map(toolDeclarationFromMcpTool);
    const receive = transport.onmessage;
    transport.onmessage = (message, extra) => {
      const entry = pending.get(message.id);
      if (entry && !("method" in message)) entry.deliver(message);
      else receive(message, extra);
    };
    const disconnected = transport.onclose;
    transport.onclose = () => {
      for (const entry of pending.values()) entry.reject(new Error("Task requester disconnected"));
      disconnected?.();
    };
    function rawDispatch(request, options = {}) {
      const id = "tasks-" + ++sequence;
      const { signal } = options;
      const { promise, resolve, reject } = Promise.withResolvers();
      function abort() { reject(signal.reason); }
      function deliver(message) {
        traffic.push({ request, response: message });
        resolve(message.error ? { kind: "error", error: message.error } : { kind: "result", result: message.result });
      }
      const timeout = setTimeout(() => reject(new Error("Task requester timed out")), options.context?.requestTimeoutMs ?? 30000);
      pending.set(id, { deliver, reject });
      if (signal?.aborted) abort();
      else {
        signal?.addEventListener("abort", abort, { once: true });
        transport.send({ ...request, jsonrpc: "2.0", id }).catch(reject);
      }
      return promise.finally(() => {
        clearTimeout(timeout);
        pending.delete(id);
        signal?.removeEventListener("abort", abort);
      });
    }
    const session = createTaskSessionFromClient(client, {
      endpointId, tools: { currentTool: name => declarations.find(tool => tool.name === name) },
      v2RequestFraming: { protocolVersion, clientInfo, clientCapabilities }, rawDispatch,
    });
    async function close() {
      try { await session.close(); } finally { await client.close(); }
    }
    return { client, session, rawDispatch, traffic, close };
  } catch (error) {
    await client.close();
    throw error;
  }
}
