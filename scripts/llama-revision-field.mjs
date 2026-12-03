const revisionTools = new Set(["augnes_preview_repository_work_revision", "augnes_save_repository_work_revision"]);
const revisionFields = new Set(["goal", "success_criteria", "non_goals", "sources"]);

export function isLlamaRevisionField(field) {
  return revisionFields.has(field);
}

export async function handleLlamaRevisionField(field, message, handleMessage) {
  if (!isLlamaRevisionField(field)) throw new Error("Invalid local work-revision field.");
  if (message?.jsonrpc === "2.0" && message.method === "tools/call" &&
      (typeof message.id === "string" || Number.isSafeInteger(message.id)) &&
      revisionTools.has(message.params?.name)) {
    const changes = message.params.arguments?.changes;
    if (!changes || typeof changes !== "object" || Array.isArray(changes) ||
        !Object.hasOwn(changes, field) || Object.keys(changes).length !== 1) {
      return { jsonrpc: "2.0", id: message.id, error: {
        code: -32602, message: `This connection requires exactly ${field} inside changes for this work revision.`,
      } };
    }
  }
  const response = await handleMessage(message);
  if (message?.method !== "tools/list" || !Array.isArray(response?.result?.tools)) return response;
  const tools = response.result.tools.map(tool => {
    if (!revisionTools.has(tool.name)) return tool;
    const schema = tool.inputSchema;
    const changes = schema.properties.changes;
    if (!Object.hasOwn(changes.properties, field)) throw new Error("Missing work-revision field in Companion schema.");
    const scoped = { ...changes, properties: { [field]: changes.properties[field] }, required: [field] };
    return { ...tool, inputSchema: { ...schema, properties: { ...schema.properties, changes: scoped } } };
  });
  return { ...response, result: { ...response.result, tools } };
}
