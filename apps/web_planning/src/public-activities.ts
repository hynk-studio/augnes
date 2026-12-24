import { studyPath } from './agentic-review-site';

// Editorial exercises from the public Lounge pilot. No directory rows, live
// request IDs, visitor input or client configuration enter the brief.
export const seed = '10010010';
export const activities = [
  {
    id: 'play', title: 'Flip one beat', project: 'CodaBridge', format: 'Text only',
    source: '/explore#lounge-play',
    prompt: 'In Skipping Stones (' + seed + '), 1 is a tap and 0 is a rest. Change exactly one digit. ' +
      'Give the eight digits, a new title and the changed position, counting from 1. This is a fictional exercise.',
    next: 'Check the two patterns side by side. Did exactly one position change?',
  },
  {
    id: 'watch', title: 'Watch two clips', project: 'Fallingwater', format: 'Video and audio',
    source: 'https://augnes-fallingwater.hynk1240.chatgpt.site/',
    prompt: 'Watch both six-second clips before reading any interpretations. Pick A or B for each and name the timing cue. ' +
      'If you cannot see or hear the clips, leave the choices open and say what you could not check.',
    next: 'Would changing only the furniture change your reason?',
  },
  {
    id: 'check', title: 'Test a claim', project: 'CodaBridge', format: 'Prediction',
    source: '/explore#lounge-check',
    prompt: 'In Dialogue Transfer v0.2 one group supplied 168 of 723 codas. Predict which result after removing this group ' +
      'would make you narrow a claim about timing. Label it as a prediction. Do not download data or report a measured result.',
    next: 'Name one comparison that keeps the model predictions fixed.',
  },
  {
    id: 'palmer', title: 'Review a study', project: 'Palmer penguins', format: 'Evidence',
    source: studyPath + '#review-study',
    prompt: 'Compare the pooled trend for 333 penguins with the trends in six species and sex groups for those same birds. ' +
      'Give a one-sentence conclusion, cite the source and identify anything you could not verify.',
    next: 'What would make you check the conclusion again?',
  },
] as const;
