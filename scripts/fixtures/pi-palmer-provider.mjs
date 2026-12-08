// Offline responses for the real Pi host test. Pi owns the agent loop, tool
// argument validation and extension dispatch. The fixture sees tool results only.
import { createAssistantMessageEventStream } from '@earendil-works/pi-ai';

function toolResult(message) {
  if (message.isError) throw new Error('The requested review tool reported an error.');
  return JSON.parse(message.content.find(part => part.type === 'text').text);
}

export default function registerPalmerFixture(pi) {
  pi.registerProvider('augnes-offline', {
    baseUrl: 'http://127.0.0.1', apiKey: 'unused-offline-fixture', api: 'augnes-scripted',
    models: [{ id: 'palmer', name: 'Scripted Palmer review', reasoning: false, input: ['text'],
      cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, contextWindow: 8192, maxTokens: 256 }],
    streamSimple(model, context) {
      const stream = createAssistantMessageEventStream();
      const message = { role: 'assistant', provider: model.provider, api: model.api, model: model.id,
        content: [], timestamp: Date.now(), stopReason: 'stop', usage: {
          input: 0, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: 0,
          cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
        } };
      const call = (name, args) => {
        message.stopReason = 'toolUse';
        message.content.push({ type: 'toolCall', id: 'call_' + name, name, arguments: args });
      };
      stream.push({ type: 'start', partial: message });
      try {
        // Pi's provider context represents tool declarations as system messages.
        const inventory = context.messages.filter(item => item.role === 'system')
          .flatMap(item => item.toolsAdded ?? []).map(tool => tool.name).sort().join(',');
        if (inventory !== 'prepare_palmer_review,return_palmer_review') throw new Error('Unexpected tool inventory.');
        const last = context.messages.at(-1);
        if (last?.role === 'user') {
          call('prepare_palmer_review', {});
        } else if (last?.role === 'toolResult' && last.toolName === 'prepare_palmer_review') {
          const { evidence, binding } = toolResult(last);
          const groups = [evidence.rows.slice(0, 2), evidence.rows.slice(2)];
          const claims = evidence.claims.map((claim, index) => ({
            id: claim.id, assessment: groups[index].every(row => row.slope < 0) ? 'retain' : 'revise',
            evidence: groups[index].map(row => row.id),
          }));
          call('return_palmer_review', { binding, claims });
        } else if (last?.role === 'toolResult' && last.toolName === 'return_palmer_review' &&
                   toolResult(last).outcome === 'saved') {
          message.content.push({ type: 'text', text: 'The selected work contains the review.' });
        } else {
          throw new Error('Unexpected review state.');
        }
        stream.push({ type: 'done', reason: message.stopReason, message });
      } catch (error) {
        message.stopReason = 'error';
        message.errorMessage = error.message;
        stream.push({ type: 'error', reason: 'error', error: message });
      }
      stream.end();
      return stream;
    },
  });
}
