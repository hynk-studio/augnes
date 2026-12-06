import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createInterface } from "node:readline";
import { PassThrough } from "node:stream";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/client";
import { StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { connectedProjectTool, createConnectedProjectRead } from "../connected-project-reader.mjs";
import { serveConnectedProject } from "./server.mjs";

const version = "2026-07-28";
const versionKey = "io.modelcontextprotocol/protocolVersion";
const capabilitiesKey = "io.modelcontextprotocol/clientCapabilities";
const metadata = { [versionKey]: version, [capabilitiesKey]: {} };
const projectKey = `sha256:${"a".repeat(64)}`;
const snapshot = `sha256:${"b".repeat(64)}`;
const invocation = { name: connectedProjectTool.name, arguments: {} };

function syntheticRead() {
  return createConnectedProjectRead({ repositoryRoot: process.cwd(), projectKey }, {
    discover: async () => ({ status: "resolved", companion: {} }),
    readContinuity: async () => ({
      repository_resolution: { status: "resolved_exact", project_key: projectKey },
      continuity: {
        project: { project_key: projectKey, root_availability: "available" },
        current_work: { status: "current_work", currentness: "fresh" }, source_status: "exact",
        snapshot: { status: "exact", binding: snapshot },
      },
    }),
    readSources: async (_companion, args) => {
      assert.equal(args.expectedSnapshotBinding, snapshot);
      return { status: "available", snapshot_binding: snapshot, work_definition: { goal: "Check the notice" }, sources: [] };
    },
  });
}

if (process.argv[2] === "--serve-fixture") {
  serveConnectedProject(connectedProjectTool, syntheticRead());
} else {
  test("official SDK client over stdio reads the synthetic work and respects an unavailable real binding", { timeout: 15000 }, async () => {
    const directory = await mkdtemp(path.join(tmpdir(), "augnes-modern-read-"));
    const env = {
      AUGNES_CONNECTED_PROJECT_ROOT: directory, AUGNES_CONNECTED_PROJECT_KEY: projectKey,
      AUGNES_RUNTIME_STATE_DIR: directory, AUGNES_CONNECTED_COMPANION_REPOSITORY: "c".repeat(64),
    };
    const entry = fileURLToPath(new URL("../connected-project-reader.mjs", import.meta.url));
    const pinned = { pin: version };
    try {
      for (const [args, mode, expected] of [
        [[fileURLToPath(import.meta.url), "--serve-fixture"], pinned, "available"],
        [[entry, "--modern"], pinned, "unavailable"],
        [[entry], "legacy", "unavailable"],
        [[entry], "auto", "unavailable"],
      ]) {
        const client = new Client({ name: "augnes-reference-client", version: "1" }, {
          versionNegotiation: { mode },
        });
        try {
          await client.connect(new StdioClientTransport({ command: process.execPath, args, env, stderr: "pipe" }));
          if (mode === pinned) {
            assert.equal(client.getNegotiatedProtocolVersion(), version);
            assert.deepEqual((await client.discover()).capabilities, { tools: {} });
          } else {
            assert.match(client.getNegotiatedProtocolVersion(), /^2025-/);
          }
          assert.deepEqual((await client.listTools()).tools.map(tool => tool.name), [invocation.name]);
          const result = await client.callTool(invocation);
          const data = result.structuredContent;
          assert.deepEqual(JSON.parse(result.content[0].text), data);
          assert.equal(data.status, expected);
          assert.equal(result.isError, expected !== "available");
          assert(Object.values(data.authority).every(granted => granted === false));
          if (expected === "available") {
            assert.equal(data.current_work.goal, "Check the notice");
            assert.equal(data.snapshot.binding, snapshot);
          } else {
            assert.equal(data.reason, "companion_unavailable");
            assert.equal(data.current_work, undefined);
          }
        } finally {
          await client.close();
        }
      }
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  test("each wire request validates its version and capabilities before the read", { timeout: 5000 }, async () => {
    const input = new PassThrough(), output = new PassThrough();
    const lines = createInterface({ input: output });
    const replies = lines[Symbol.asyncIterator]();
    const read = syntheticRead();
    let reads = 0, id = 0;
    const server = serveConnectedProject(connectedProjectTool, () => { reads++; return read(); }, input, output);
    async function rpc(method, params) {
      input.write(JSON.stringify({ jsonrpc: "2.0", id: ++id, method, params }) + "\n");
      const response = JSON.parse((await replies.next()).value);
      assert.equal(response.id, id);
      return response;
    }
    try {
      const unsupported = { ...metadata, [versionKey]: "2099-01-01" };
      assert.equal((await rpc("tools/call", invocation)).error.code, -32602);
      const legacy = await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "legacy", version: "1" } });
      assert.equal(legacy.error.code, -32022);
      assert.deepEqual(legacy.error.data, { supported: [version], requested: "2025-06-18" });
      for (const method of ["server/discover", "tools/list"]) {
        const result = (await rpc(method, { _meta: metadata })).result;
        assert.equal(result.resultType, "complete");
        assert.equal(result.cacheScope, "private");
        assert.equal(result.ttlMs, 0);
        assert.equal(result._meta["io.modelcontextprotocol/serverInfo"].name, "augnes-connected-project-reader");
        if (method === "server/discover") assert.deepEqual(result.supportedVersions, [version]);
        else assert.deepEqual(result.tools, [connectedProjectTool]);
      }
      for (const method of ["server/discover", "tools/list", "tools/call"]) {
        const rejected = await rpc(method, { ...invocation, _meta: unsupported });
        assert.equal(rejected.error.code, -32022);
        assert.deepEqual(rejected.error.data, { requested: unsupported[versionKey], supported: [version] });
      }
      for (const meta of [undefined, {}, { [versionKey]: version }, { [capabilitiesKey]: {} },
        { ...metadata, [versionKey]: 7 }, { ...metadata, [capabilitiesKey]: { extensions: 7 } }]) {
        assert.equal((await rpc("tools/call", { ...invocation, _meta: meta })).error.code, -32602);
      }
      for (const args of [null, false, 5, "wrong", [], { projectKey }]) {
        assert.equal((await rpc("tools/call", { ...invocation, arguments: args, _meta: metadata })).error.code, -32602);
      }
      assert.equal((await rpc("tools/call", { name: "unlisted", _meta: metadata })).error.code, -32602);
      assert.equal((await rpc("tasks/get", { _meta: metadata })).error.code, -32601);
      assert.equal(reads, 0);
      const result = (await rpc("tools/call", { ...invocation, _meta: metadata })).result;
      assert.equal(result.resultType, "complete");
      assert.equal(result.structuredContent.status, "available");
      assert.equal(reads, 1);
    } finally {
      await server.close();
      lines.close();
      input.destroy();
      output.destroy();
    }
  });
}
