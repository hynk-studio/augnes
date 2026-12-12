import { MockAugnesCoreAdapter } from "../src/adapters/mock-core.js";
import { createHttpServer, type McpAppServerOptions } from "../src/server.js";

// Exercise the HTTP handler in memory, without binding a listener.
export async function requestHealthz(options: McpAppServerOptions = {}) {
  const server = createHttpServer(new MockAugnesCoreAdapter(), undefined, options);
  try {
    return await new Promise<{ statusCode: number; body: string }>((resolve) => {
      let statusCode = 200;
      server.emit("request", { method: "GET", url: "/healthz", headers: { host: "localhost" } }, {
        writeHead(status: number) {
          statusCode = status;
          return this;
        },
        end(body: string) {
          resolve({ statusCode, body });
        },
      });
    });
  } finally {
    server.close();
  }
}
