#!/usr/bin/env node

import { pathToFileURL } from "node:url";
import { handleLlamaRevisionField, isLlamaRevisionField } from "./llama-revision-field.mjs";
import {
  handleMessageV01,
  runStdioV01,
} from "../plugins/augnes-operator/mcp/companion-proxy.mjs";

// llama.cpp v1 forwards only content[type=text] to its model. The existing
// Companion summaries omit the exact bindings and source material needed by
// the next tool call. Mirror the proxy's structured result as text.
// This opt-in entry point does not add protocol-version negotiation.
export async function handleLlamaMessageV01(message, handleMessage = handleMessageV01, revisionField) {
  const response = revisionField === undefined ? await handleMessage(message)
    : await handleLlamaRevisionField(revisionField, message, handleMessage);
  if (message?.method !== "tools/call" || response?.error ||
      !response?.result || !Object.hasOwn(response.result, "structuredContent")) return response;
  const projection = response.result.structuredContent;
  const text = JSON.stringify(projection);
  if (typeof text !== "string") return response;
  const content = [...response.result.content];
  const args = message.params?.arguments;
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
  if ((revisionField === undefined || revisionField === "success_criteria") &&
      message.params?.name === "augnes_read_repository_work_sources" && !response.result.isError &&
      projection?.status === "available" && args?.includeWorkDefinition === true && args.sourceSelection?.mode === "inventory" &&
      typeof args.repositoryRoot === "string" && typeof projection.snapshot_binding === "string" &&
      args.expectedSnapshotBinding === projection.snapshot_binding && Array.isArray(projection.work_definition?.success_criteria)) {
    const preview = { repositoryRoot: args.repositoryRoot, expectedSnapshotBinding: projection.snapshot_binding,
      changes: { success_criteria: projection.work_definition.success_criteria } };
    content.push({ type: "text", text: "If the user asked to edit only success criteria, edit the saved array below as requested, " +
      "then call the work-revision Preview. Send only success_criteria inside changes. Wait for the Preview before constructing Save.\n" +
      JSON.stringify(preview) });
  }
  if (message.params?.name === "augnes_preview_repository_work_revision" && message.params.arguments?.changes &&
      !response.result.isError && projection?.status === "previewed") {
    const fields = Object.keys(message.params.arguments.changes);
    const addition = { previewBinding: projection.preview_binding };
    if (fields.length === 1 && fields[0] === "success_criteria" && Array.isArray(args.changes.success_criteria) &&
        typeof args.repositoryRoot === "string" && typeof projection.expected_snapshot_binding === "string" &&
        args.expectedSnapshotBinding === projection.expected_snapshot_binding && typeof projection.preview_binding === "string") {
      // The canonical after-view may order the criteria differently from the submitted patch.
      const save = { repositoryRoot: args.repositoryRoot, expectedSnapshotBinding: args.expectedSnapshotBinding,
        changes: { success_criteria: args.changes.success_criteria }, ...addition };
      content.push({ type: "text", text: "If this Preview matches the user's authorized edit, use these exact arguments for Save.\n" +
        JSON.stringify(save) });
    }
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
  const args = process.argv.slice(2);
  if (args.length === 0) {
    runStdioV01(handleLlamaMessageV01).catch(() => { process.exitCode = 1; });
  } else if (args.length === 2 && args[0] === "--revision-field" && isLlamaRevisionField(args[1])) {
    runStdioV01(message => handleLlamaMessageV01(message, handleMessageV01, args[1])).catch(() => { process.exitCode = 1; });
  } else {
    process.stderr.write("Usage: llama-companion-stdio.mjs [--revision-field goal|success_criteria|non_goals|sources]\n");
    process.exitCode = 1;
  }
}
