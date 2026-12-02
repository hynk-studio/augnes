#!/usr/bin/env node

import { pathToFileURL } from "node:url";
import {
  handleMessageV01,
  runStdioV01,
} from "../plugins/augnes-operator/mcp/companion-proxy.mjs";

// llama.cpp v1 forwards only content[type=text] to its model. The existing
// Companion summaries omit the exact bindings and source material needed by
// the next tool call. Mirror the proxy's structured result as text.
// This opt-in entry point does not add protocol-version negotiation.
export async function handleLlamaMessageV01(message, handleMessage = handleMessageV01) {
  const response = await handleMessage(message);
  if (message?.method !== "tools/call" || response?.error ||
      !response?.result || !Object.hasOwn(response.result, "structuredContent")) return response;
  const projection = response.result.structuredContent;
  const text = JSON.stringify(projection);
  if (typeof text !== "string") return response;
  const content = [...response.result.content];
  if (message.params?.name === "augnes_resume_repository" && !response.result.isError) {
    const { snapshot, current_work } = projection?.continuity ?? {};
    const repositoryRoot = message.params.arguments?.repositoryRoot;
    if (typeof repositoryRoot === "string" && current_work?.status === "current_work" &&
        snapshot?.status === "exact" && typeof snapshot.binding === "string" && /^sha256:[0-9a-f]{64}$/u.test(snapshot.binding)) {
      const readArguments = { repositoryRoot, expectedSnapshotBinding: snapshot.binding,
        includeWorkDefinition: true, sourceSelection: { mode: "inventory" } };
      content.push({
        type: "text",
        text: "For a requested edit to the work definition, use these exact arguments for the work-source read. " +
          "Wait for its result and use the original values in work_definition before you Preview an edit.\n" +
          JSON.stringify(readArguments),
      });
    }
  }
  if (message.params?.name === "augnes_preview_repository_work_revision" && message.params.arguments?.changes &&
      !response.result.isError && projection?.status === "previewed") {
    // Only field names come from the request. Source text and locators stay in
    // the existing projection, with the proxy's original disclosure limits.
    const fields = Object.keys(message.params.arguments.changes);
    const addition = { previewBinding: projection.preview_binding };
    content.push({
      type: "text",
      text: "For an authorized Save, copy this Preview call's repositoryRoot, expectedSnapshotBinding and exact changes object. " +
        `The submitted change fields were ${JSON.stringify(fields)}. The before/after views include unchanged work. ` +
        `Preview any further edits first. Add only this property to the copied arguments.\n${JSON.stringify(addition)}`,
    });
  }
  content.push({ type: "text", text });
  return {
    ...response,
    result: {
      ...response.result,
      content,
    },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runStdioV01(handleLlamaMessageV01).catch(() => { process.exitCode = 1; });
}
