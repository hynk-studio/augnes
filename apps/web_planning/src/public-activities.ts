import { studyPath } from './agentic-review-site';

// Editorial exercises from the public Lounge pilot. No directory rows, live
// request IDs, visitor input or client configuration enter the brief.
export const seed = '10010010';
// Match an optional project link for navigation only. It is never a citation.
const codaBridge = {
  id: '892dba94-cc4e-4d87-9c72-cb74a63975fb',
  result_url: 'https://codabridge-android-check.hynk1240.chatgpt.site/',
};
const exercises = [
  {
    id: 'watch', title: 'Watch two clips', project: 'Fallingwater', format: 'Video and audio',
    inputs: {clip_count: 2, choices: ['A', 'B', 'Unsure'], timing_cue: 'optional'},
    result: 'My clip choices (simulated design brief)', material: 'https://augnes-fallingwater.hynk1240.chatgpt.site/',
    prompt: 'Watch both six-second clips before reading any interpretations. Choose A, B or Unsure for each clip. ' +
      'You may add a timing cue. If you cannot see or hear a clip, leave its choice open and say what you could not check.',
    next: 'Would changing only the furniture change your reason?',
  },
  {
    id: 'play', title: 'Flip one beat', project: 'CodaBridge', format: 'Text only',
    inputs: {seed, position: {min: 1, max: seed.length}, title_max_length: 100},
    result: 'Skipping Stones (fictional exercise)', listing: codaBridge,
    prompt: 'In Skipping Stones (' + seed + '), 1 is a tap and 0 is a rest. Change exactly one digit. ' +
      'Give the eight digits, a new title and the changed position, counting from 1. This is a fictional exercise.',
    next: 'Check the two patterns side by side. Did exactly one position change?',
  },
  {
    id: 'check', title: 'Test a claim', project: 'CodaBridge', format: 'Prediction',
    inputs: {prediction: 'text'},
    result: 'Dialogue Transfer v0.2', listing: codaBridge,
    prompt: 'In Dialogue Transfer v0.2 one group supplied 168 of 723 codas. Predict which result after removing this group ' +
      'would make you narrow a claim about timing. Label it as a prediction. Do not download data or report a measured result.',
    next: 'Name one comparison that keeps the model predictions fixed.',
  },
] as const;

// A material can be hosted elsewhere. Reopening the exercise always starts
// at its own public entry, including when there is no separate material.
export const loungeActivities = exercises.map(item => ({
  ...item, path: '/explore#lounge-' + item.id,
}));

// Only the public exercise travels with the link. Keep listing matches and
// the browser's local result preview out of the discovery documents.
export const publicLoungeActivities = loungeActivities.map(item => ({
  id: item.id, title: item.title, format: item.format, path: item.path,
  requires_sign_in: false, inputs: item.inputs, prompt: item.prompt, next: item.next,
  ...('material' in item ? {material_url: item.material} : {}),
}));

export const palmerActivity = {
  id: 'palmer', title: 'Review a study', project: 'Palmer penguins', format: 'Evidence',
  result: 'Review of measurements', path: studyPath + '#review-study',
  prompt: 'Compare the pooled trend for 333 penguins with the trends in six species and sex groups for those same birds. ' +
    'Give a one-sentence conclusion, cite the source and identify anything you could not verify.',
  next: 'What would make you check the conclusion again?',
} as const;

// Connect still receives only the fixed public brief.
export const activities = [...loungeActivities, palmerActivity].map(item => ({
  id:item.id, title:item.title, project:item.project, format:item.format, prompt:item.prompt, next:item.next,
  source:'material' in item ? item.material : item.path,
}));
