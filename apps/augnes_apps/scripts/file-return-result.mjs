import { z } from 'zod';

const uuid = z.string().uuid();
const digest = z.string().regex(/^sha256:[a-f0-9]{64}$/);
const operation = { work_id: uuid, request_key: uuid };
const ref = z.object({
  work_id: uuid,
  revision: z.number().int().positive(),
  fingerprint: digest,
}).strict();
const artifact = z.object({
  name: z.string().min(1),
  bytes: z.number().int().nonnegative(),
  digest,
  media_type: z.string().nullable(),
}).strict();

// MCP requires an object at the root of the advertised output schema.
export const fileReturnOutputSchema = z.object({
  result: z.discriminatedUnion('outcome', [
    z.object({ outcome: z.literal('saved'), ...operation, ref, artifacts: z.array(artifact).min(1).max(8) }).strict(),
    z.object({ outcome: z.literal('unknown'), ...operation }).strict(),
  ]),
}).strict();

export function renderFileReturn(result) {
  // Text-only hosts receive the same status object as the file CLI.
  return { content: [{ type: 'text', text: JSON.stringify(result) }], structuredContent: { result } };
}
