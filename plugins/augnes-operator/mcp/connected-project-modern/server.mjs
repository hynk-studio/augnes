import {
  CLIENT_CAPABILITIES_META_KEY, INVALID_PARAMS, isJSONRPCRequest, isSpecType,
  PROTOCOL_VERSION_META_KEY, ProtocolError, Server, UnsupportedProtocolVersionError,
} from "@modelcontextprotocol/server";
import { serveStdio, StdioServerTransport } from "@modelcontextprotocol/server/stdio";

const revision = "2026-07-28";

// The SDK pins the stdio era at opening. A later request on that pipe still
// declares its own revision, even when the application operation is identical.
class ConnectedProjectTransport extends StdioServerTransport {
  start() {
    const receive = this.onmessage;
    this.onmessage = (message, extra) => {
      if (!isJSONRPCRequest(message)) return receive(message, extra);
      const meta = message.params?._meta;
      const requested = meta?.[PROTOCOL_VERSION_META_KEY];
      if (message.method === "initialize" && requested === undefined) return receive(message, extra);
      let error;
      if (typeof requested !== "string" || !isSpecType.ClientCapabilities(meta?.[CLIENT_CAPABILITIES_META_KEY])) {
        error = new ProtocolError(INVALID_PARAMS, "Invalid per-request MCP version or client capabilities");
      } else if (requested !== revision) {
        error = new UnsupportedProtocolVersionError({ supported: [revision], requested });
      } else {
        return receive(message, extra);
      }
      const { code, message: reason, data } = error;
      void this.send({ jsonrpc: "2.0", id: message.id, error: { code, message: reason, data } })
        .catch(cause => this.onerror?.(cause));
    };
    return super.start();
  }
}

export function serveConnectedProject(tool, read, input, output) {
  return serveStdio(() => {
    const server = new Server(
      { name: "augnes-connected-project-reader", version: "0.1.0" },
      { capabilities: { tools: {} }, supportedProtocolVersions: [revision] },
    );
    server.setRequestHandler("tools/list", () => ({ tools: [tool] }));
    server.setRequestHandler("tools/call", ({ params }) => {
      if (params.name !== tool.name) throw new ProtocolError(INVALID_PARAMS, "tool_not_exposed");
      const args = params.arguments ?? {};
      if (Object.keys(args).length > 0) throw new ProtocolError(INVALID_PARAMS, "invalid_arguments");
      return read();
    });
    return server;
  }, { legacy: "reject", transport: new ConnectedProjectTransport(input, output) });
}
