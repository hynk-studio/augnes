import { CLIENT_CAPABILITIES_META_KEY, fromJsonSchema, INVALID_PARAMS, isSpecType,
  PROTOCOL_VERSION_META_KEY, ProtocolError, Server } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { palmerReviewToolNames } from '../host-review-tool-names.mjs';

const object = properties => ({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const revision = {type:'integer',minimum:1,maximum:Number.MAX_SAFE_INTEGER};
const digest = {type:'string',pattern:'^sha256:[a-f0-9]{64}$'};
const id = {type:'string',pattern:'^[a-z][a-z0-9_-]{0,63}$'};
const binding = object({revision,fingerprint:digest,challenge:digest});
const claim = object({id,assessment:{type:'string',enum:['retain','revise']},
  evidence:{type:'array',items:id,minItems:1,maxItems:8,uniqueItems:true}});
const file = object({name:{type:'string'},role:{const:'source'},bytes:{type:'integer',minimum:1},digest});
const hints = {destructiveHint:false,idempotentHint:true,openWorldHint:false};
const tools = [
  {
    name:palmerReviewToolNames.prepare,
    description:'Read the two Palmer draft claims and eight measured fits. Compare their scope, cite row IDs, and keep the binding for this review.',
    inputSchema:object({}), outputSchema:object({evidence:{type:'object'},binding,instructions:{type:'string'}}),
    annotations:{...hints,readOnlyHint:true},
  },
  {
    name:palmerReviewToolNames.return,
    description:'Attach the two checked judgments as a research review source in the originally selected work. Use the exact prepared binding. Repeating the same return recovers its saved receipt.',
    inputSchema:object({binding,claims:{type:'array',items:claim,minItems:2,maxItems:2}}),
    outputSchema:object({outcome:{const:'saved'},revision,fingerprint:digest,file}),
    annotations:{...hints,readOnlyHint:false},
  },
];
const schemas = new Map(tools.map(tool => [tool.name,{
  input:fromJsonSchema(tool.inputSchema)['~standard'],
  output:fromJsonSchema(tool.outputSchema)['~standard'],
}]));
// Some clients check structuredContent against the advertised schema for both
// successful and refused tool calls. Keep both forms machine-readable.
const refusal = object({code:{type:'string'},message:{type:'string'}});
const advertisedTools = tools.map(tool => ({...tool,outputSchema:{type:'object',oneOf:[tool.outputSchema,refusal]}}));

function result(value,isError = false) {
  return {structuredContent:value,content:[{type:'text',text:JSON.stringify(value)}],...(isError ? {isError:true} : {})};
}

// The launcher captures one setup identity. Each invocation reopens only that
// identity. The host supplies neither private connection details nor a destination.
export function serveHostReview(openBoundTask, describeError, transport) {
  return serveStdio(({era}) => {
    const server = new Server({name:'augnes-host-review',version:'1.0.0'},{capabilities:{tools:{}}});
    let initialized = false;
    server.oninitialized = () => { initialized = Boolean(server.getClientVersion()); };
    function requireProtocol(context) {
      if (era === 'legacy') {
        if (!initialized) throw new ProtocolError(INVALID_PARAMS,'Initialize the MCP connection before calling tools.');
        return;
      }
      const meta = context.mcpReq.envelope;
      if (meta?.[PROTOCOL_VERSION_META_KEY] !== '2026-07-28' || !isSpecType.ClientCapabilities(meta?.[CLIENT_CAPABILITIES_META_KEY])) {
        throw new ProtocolError(INVALID_PARAMS,'Invalid per-request protocol version or client capabilities.');
      }
    }
    server.setRequestHandler('tools/list',(_request,context) => {
      requireProtocol(context);
      return {tools:advertisedTools};
    });
    server.setRequestHandler('tools/call',async ({params},context) => {
      requireProtocol(context);
      const schema = schemas.get(params.name);
      if (!schema) throw new ProtocolError(INVALID_PARAMS,'Unknown research review tool.');
      const args = params.arguments === undefined ? {} : params.arguments;
      if ((await schema.input.validate(args)).issues) {
        return result({code:'invalid_arguments',message:'Use the advertised arguments for this research review tool.'},true);
      }
      try {
        const task = await openBoundTask();
        const value = params.name === palmerReviewToolNames.prepare ? await task.prepare() : await task.submit(args);
        if ((await schema.output.validate(value)).issues) throw new Error();
        return result(value);
      } catch (error) {
        return result(describeError(error) ?? {code:'private_task_unavailable',message:'The selected work could not confirm this request.'},true);
      }
    });
    return server;
  },{transport,maxSubscriptions:0});
}
