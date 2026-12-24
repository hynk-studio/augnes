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

// Each input supplies its two projects, their own decisions and the result to check.
const connectedExample = {
  title: 'A step-free route to a trail festival',
  input_pattern_ids: ['shared_prerequisite', 'shared_observation'],
  pattern_id: 'joint_validation',
  shared_result: 'Routes that pass the same step-free test from bus stop to trail entrance',
  question: 'If an elevator stops working, which routes and plans need another check?',
};

export const collaborationGuide = {
  schema: 'augnes.collaboration-guide.v1',
  purpose: 'examples_only',
  html: collaborationLinks.html,
  scope: 'Each project decides how to use the shared result. Examples grant no access or spending authority.',
  patterns, connected_example: connectedExample,
};

const branches = `<div class="project-branches" aria-hidden="true">
  <svg viewBox="0 0 400 36" preserveAspectRatio="none">
    <path d="M100 1 V7 Q100 18 111 18 H165 Q176 18 176 29 V35"/>
    <path d="M300 1 V7 Q300 18 289 18 H235 Q224 18 224 29 V35"/>
  </svg>
</div>`;

function projectPair({ projects }: Pattern['example'], field: 'need' | 'decision') {
  return `<div class="project-pair">${projects.map(project =>
    `<div><strong>${escape(project.name)}</strong>${escape(project[field])}</div>`).join('')}</div>`;
}

function exampleView({ id, title, when, example, question }: Pattern, index: number) {
  return `<figure class="collaboration-flow" id="example-${id}">
    <figcaption><small>Example ${String(index + 1).padStart(2, '0')}</small>
      ${escape(title)}<span>${escape(when)}</span></figcaption>
    ${projectPair(example, 'need')}
    ${branches}
    <div class="shared-result" id="result-${id}"><strong>Shared result</strong>${escape(example.shared_result)}</div>
    ${branches}
    ${projectPair(example, 'decision')}
    <p><span aria-hidden="true">?</span>${escape(question)}</p>
  </figure>`;
}

function linkedView() {
  const pattern = (id: string) => patterns.find(item => item.id === id)!;
  const inputs = connectedExample.input_pattern_ids.map(pattern);
  const result = ({ id, title }: Pattern, text: string) =>
    `<div class="shared-result" data-pattern="${id}"><strong>${escape(title)}</strong>${escape(text)}</div>`;
  return `<figure class="collaboration-flow linked-flow" id="linked-example">
    <figcaption><small>Three patterns</small>${escape(connectedExample.title)}</figcaption>
    <div class="linked-pairs">${inputs.map(input => `<div>
      ${projectPair(input.example, 'need')}${branches}${result(input, input.example.shared_result)}
    </div>`).join('')}</div>
    ${branches}${result(pattern(connectedExample.pattern_id), connectedExample.shared_result)}
    <div class="linked-pairs decisions">${inputs.map(({ example }) => `<div>
      ${branches}${projectPair(example, 'decision')}
    </div>`).join('')}</div>
    <p><span aria-hidden="true">?</span>${escape(connectedExample.question)}</p>
  </figure>`;
}

// A link to the paragraph reveals the native disclosure without a script.
export const collaborationView = `<details class="collaboration-guide">
  <summary id="collaboration-title">Seven ways to collaborate</summary>
  <div class="guide-intro">
    <div>
      <p id="collaboration" tabindex="-1">These examples show what projects can share and what each decides separately.</p>
      <a href="${collaborationLinks.json}" type="application/json">Guide for agents (JSON)</a>
    </div>
    <div class="guide-mode" role="group" aria-label="Example size">
      <label><input name="guide-mode" type="radio" value="pair" aria-controls="paired-examples" checked>Two projects</label>
      <label><input name="guide-mode" type="radio" value="network" aria-controls="linked-example">Four projects</label>
    </div>
  </div>
  <div class="collaboration-options" id="paired-examples" role="group" aria-labelledby="collaboration-title">
    ${patterns.map((pattern, index) => `<label>
      <input type="radio" name="collaboration" value="${pattern.id}" aria-controls="example-${pattern.id}" aria-describedby="result-${pattern.id}"${index === 0 ? ' checked' : ''}>
      <span><strong>${escape(pattern.title)}</strong><span>${escape(pattern.when)}</span></span>
    </label>${exampleView(pattern, index)}`).join('')}
  </div>
  ${linkedView()}
</details>`;
