import { escape } from './page';

export const collaborationLinks = { html: '/explore#collaboration', json: '/explore/collaboration.json' };

type Project = { name: string; need: string; decision: string };
type Pattern = {
  id: string;
  title: string;
  when: string;
  example: { projects: [Project, Project]; shared_result: string };
  question: string;
};

// This catalogue is editorial content. No project records or request status are inputs.
const patterns: Pattern[] = [
  {
    id: 'shared_prerequisite', title: 'Clear a common blocker',
    when: 'Both projects need the same first step.',
    example: {
      projects: [
        { name: 'Walking map', need: 'Locate trail entrances.', decision: 'Which paths can we publish?' },
        { name: 'Bus planner', need: 'Locate nearby stops.', decision: 'Which stops serve the trails?' },
      ],
      shared_result: 'One map with both sets of coordinates on the same grid',
    },
    question: 'What has to be in place before either project can proceed?',
  },
  {
    id: 'complementary_inputs', title: 'Combine strengths',
    when: 'Each team has something the other lacks.',
    example: {
      projects: [
        { name: 'Sound archive', need: 'Identify bird calls in recordings.', decision: 'Which clips can we label?' },
        { name: 'Bird survey', need: 'Test a call detector on field audio.', decision: 'Which calls need human review?' },
      ],
      shared_result: 'A set of recordings with calls checked by both teams',
    },
    question: 'What can each team contribute or check without sharing its full collection?',
  },
  {
    id: 'joint_validation', title: 'Check a method',
    when: 'Two results depend on the same test.',
    example: {
      projects: [
        { name: 'Tutoring study', need: 'Count every assigned exercise.', decision: 'Do missing scores change the finding?' },
        { name: 'Task benchmark', need: 'Count each task once.', decision: 'Which attempts count as retries?' },
      ],
      shared_result: 'A test that flags missing and repeated entries',
    },
    question: 'Which cases must the test catch before each team can rely on it?',
  },
  {
    id: 'competing_hypotheses', title: 'Test rival explanations',
    when: 'Two ideas predict different outcomes.',
    example: {
      projects: [
        { name: 'Library hours', need: 'Did longer hours draw visitors?', decision: 'Should we keep evening hours?' },
        { name: 'Library events', need: 'Did workshops draw visitors?', decision: 'Should we repeat the workshops?' },
      ],
      shared_result: 'Visit counts for regular and extended hours, with and without workshops',
    },
    question: 'What observation would help distinguish the two explanations?',
  },
  {
    id: 'shared_infrastructure', title: 'Maintain a tool',
    when: 'Both teams keep fixing the same thing.',
    example: {
      projects: [
        { name: 'Air quality alerts', need: 'Read new sensor formats.', decision: 'Can alerts use the new readings?' },
        { name: 'Climate archive', need: 'Read old and new sensor logs.', decision: 'Which years can we compare?' },
      ],
      shared_result: 'One maintained file reader with tests for each format',
    },
    question: 'Who will maintain the tool when the next format changes?',
  },
  {
    id: 'shared_observation', title: 'Observe once',
    when: 'One observation informs two decisions.',
    example: {
      projects: [
        { name: 'Access map', need: 'Find step-free routes.', decision: 'Which route should we show?' },
        { name: 'Event team', need: 'Plan help at each entrance.', decision: 'Where should staff meet visitors?' },
      ],
      shared_result: 'A timestamped check of which station elevators work',
    },
    question: 'Where and when would one observation serve both projects?',
  },
  {
    id: 'pooled_resources', title: 'Pool resources',
    when: 'One team alone cannot cover the cost.',
    example: {
      projects: [
        { name: 'City archive', need: 'Digitize oversized maps.', decision: 'Which maps fit our time slot?' },
        { name: 'Local museum', need: 'Scan a poster collection.', decision: 'How many posters can we include?' },
      ],
      shared_result: 'A proposed scanner rental schedule and cost split',
    },
    question: 'What can each team commit, and who can approve the expense?',
  },
];

export const collaborationGuide = {
  schema: 'augnes.collaboration-guide.v1',
  purpose: 'examples_only',
  html: collaborationLinks.html,
  scope: 'Each project decides how to use the shared result. Examples grant no access or spending authority.',
  patterns,
};

const branches = `<svg aria-hidden="true" class="project-branches" viewBox="0 0 400 36" preserveAspectRatio="none">
  <path d="M100 4 V9 Q100 18 109 18 H175 Q184 18 184 27 V36"/>
  <path d="M300 4 V9 Q300 18 291 18 H225 Q216 18 216 27 V36"/>
</svg>`;

function exampleView({ id, title, when, example, question }: Pattern) {
  const pair = (decision: boolean) => example.projects.map(project =>
    `<div><strong>${escape(project.name)}</strong>${escape(decision ? project.decision : project.need)}</div>`).join('');
  return `<figure class="collaboration-flow" id="example-${id}">
    <figcaption>Example · ${escape(title)}<span>${escape(when)}</span></figcaption>
    <div class="project-pair">${pair(false)}</div>
    ${branches}
    <div class="shared-result" id="result-${id}"><strong>Shared result</strong>${escape(example.shared_result)}</div>
    ${branches}
    <div class="project-pair">${pair(true)}</div>
    <p>${escape(question)}</p>
  </figure>`;
}

export const collaborationView = `<section class="collaboration-guide" aria-labelledby="collaboration">
  <div class="public-title"><h2 id="collaboration" tabindex="-1">Seven ways to collaborate</h2>
    <a href="${collaborationLinks.json}" type="application/json">Guide for agents (JSON)</a></div>
  <p>Choose a situation to see what two projects could share and what each would decide separately.</p>
  <div class="collaboration-options" role="group" aria-labelledby="collaboration">
    ${patterns.map((pattern, index) => `<label>
      <input type="radio" name="collaboration" value="${pattern.id}" aria-controls="example-${pattern.id}" aria-describedby="result-${pattern.id}"${index === 0 ? ' checked' : ''}>
      <span><strong>${escape(pattern.title)}</strong><span>${escape(pattern.when)}</span></span>
    </label>${exampleView(pattern)}`).join('')}
  </div>
</section>`;
