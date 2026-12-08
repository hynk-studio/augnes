import { isAbsolute } from 'node:path';
import { StringEnum } from '@earendil-works/pi-ai';
import { Type } from 'typebox';
import { HostReviewError, openHostReviewTask } from './host-review-task.mjs';
import { palmerReviewToolNames } from './host-review-tool-names.mjs';

const exact = { additionalProperties: false };
const digest = Type.String({ pattern: '^sha256:[0-9a-f]{64}$' });
const binding = Type.Object({
  revision: Type.Integer({ minimum: 1 }),
  fingerprint: digest,
  challenge: digest,
}, exact);
const claim = Type.Object({
  id: Type.String({ minLength: 1, maxLength: 80 }),
  assessment: StringEnum(['retain', 'revise']),
  evidence: Type.Array(Type.String({ minLength: 1, maxLength: 80 }), { minItems: 1, maxItems: 8, uniqueItems: true }),
}, exact);

async function checked(operation) {
  try {
    return await operation();
  } catch (error) {
    throw new Error(error instanceof HostReviewError ? error.message : 'The selected Augnes work is unavailable.');
  }
}

export default async function registerPalmerReview(pi) {
  const path = process.env.AUGNES_HOST_REVIEW_SETUP;
  if (!path || !isAbsolute(path)) throw new Error('Set AUGNES_HOST_REVIEW_SETUP to the absolute path of the selected work setup.');
  const task = await checked(() => openHostReviewTask(path, 'pi', process.env.AUGNES_HOST_REVIEW_SETUP_SHA256));

  function register(name, label, description, parameters, run) {
    pi.registerTool({ name, label, description, parameters,
      async execute(_toolCallId, args, signal) {
        signal?.throwIfAborted();
        const result = await checked(() => run(args));
        return { content: [{ type: 'text', text: JSON.stringify(result) }], details: {} };
      },
    });
  }

  register(palmerReviewToolNames.prepare, 'Read Palmer evidence',
    'Read the published Palmer measurements, two claims, and current binding for the selected Augnes work.',
    Type.Object({}, exact), () => task.prepare());
  register(palmerReviewToolNames.return, 'Return Palmer review',
    `Save both evidence-based assessments to the selected work. Copy the binding from ${palmerReviewToolNames.prepare} and cite the measured row IDs for each claim.`,
    Type.Object({ binding, claims: Type.Array(claim, { minItems: 2, maxItems: 2 }) }, exact),
    input => task.submit(input));
}
