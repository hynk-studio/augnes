#!/usr/bin/env node

import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import {
  handleMessageV01,
  runStdioV01,
} from "../plugins/augnes-operator/mcp/companion-proxy.mjs";

function criteriaOnlyPreviewArguments(args, projection) {
  const { success_criteria, ...otherFields } = args.changes;
  const { before, after } = projection.definition ?? {};
  const echoes = Object.entries(otherFields);
  if (!Array.isArray(success_criteria) || !echoes.length || !before || !after ||
      projection.expected_snapshot_binding !== args.expectedSnapshotBinding ||
      isDeepStrictEqual(before.success_criteria, after.success_criteria) ||
      before.goal !== after.goal || !isDeepStrictEqual(before.non_goals, after.non_goals) ||
      !Array.isArray(projection.sources?.before) || !isDeepStrictEqual(projection.sources.before, projection.sources.after)) return null;

  const unchanged = { goal: before.goal, non_goals: before.non_goals, sources: {} };
  if (!echoes.every(([key, value]) => Object.hasOwn(unchanged, key) && isDeepStrictEqual(value, unchanged[key]))) return null;
  return { repositoryRoot: args.repositoryRoot, expectedSnapshotBinding: args.expectedSnapshotBinding,
    changes: { success_criteria } };
}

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
    const args = message.params.arguments;
    const narrowerPreview = criteriaOnlyPreviewArguments(args, projection);
    const fields = Object.keys(args.changes);
    const addition = { previewBinding: projection.preview_binding };
    content.push({
      type: "text",
      text: narrowerPreview
        ? "For a success-criteria-only request, submit a new work-revision Preview with these exact arguments. " +
          "The preceding Preview included unchanged fields. Wait for the new Preview and use its binding for Save. " +
          "If the user explicitly requested all the submitted fields, keep those original arguments for an authorized Save.\n" +
          JSON.stringify(narrowerPreview)
        : "For an authorized Save, copy this Preview call's repositoryRoot, expectedSnapshotBinding and exact changes object. " +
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
