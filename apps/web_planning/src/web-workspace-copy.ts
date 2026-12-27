// Keep source text and display text separate in the private editor. Even a
// single word such as "Goal" can be an entire project, note or attachment.
export const workspaceCopy = String.raw`
  const privateView = surface === 'workspace' || surface === 'editor';
  const originalContent = [
    '.saved-context > h2,.relation-preview > h4:first-of-type,#comparison-summary p,#material-choices .note-text',
    '#archive-subject,.project-line > strong,.ch-project,[data-work-id],.list-record :is(p,small)',
    '#work-list details > p,#search-results h3,.record-pick span,.record-note p,.record-binding pre',
    '.resume-file a,.resume-steps p,.record-log dd:not([data-display-label]),.record-resume dd:not([data-display-label]),.record-note dd:not([data-display-label])',
    '#work-chronicle [data-mark],.ch-goal,.ch-headline,.ch-value,.ch-row-name,.ch-option,.ch-timeline-scope',
    '#notes .record-note,#scene-context,#scene-review-summary,#authored-state,#scene-sources option',
    '#authored-file option:not([value=""]),#return-destination option,#branch-choices,#scene-proposals option,#reassessment-work option',
    '#return-basis,#return-decisions,#return-preview,#reassessment-preview',
    '#recording-preview,#research-review-preview,#release-wait-results,#scene-proposals .note-text',
    '#news-watch-dialog pre,#work-chronicle svg,#work-chronicle canvas',
  ].join(',');
  function authoredLeaf(node) {
    // Read-only snapshots interleave labels with private evidence. Only the
    // known controls and headings are UI, including in a newly inserted node.
    if (node.closest('#exchange-list')) return !node.matches('#exchange-list,button,summary,legend,label');
    if (node.closest('.saved-context')) {
      return !node.matches('h3,h4,summary,dt,button,.eyebrow,[data-display-label],.saved-context > p,.saved-context > details > p,section[aria-label] > p');
    }
    if (node.closest('#history-view,#search-view')) {
      return !node.matches('#history-view,#search-view,h4,summary,dt,button,label,legend');
    }
    if (node.closest('#conflict-latest,#relation-preview,#comparison-summary,#material-choices,#target-choices,#file-choices')) {
      return !node.matches('h3,h4,summary,dt,button,legend');
    }
    if (node.closest('#chronicle-content')) {
      return !node.matches('button,label,summary,legend,.ch-help,.ch-views *,[role=tab],.ch-open,.ch-agent .ch-code,.ch-agent .ch-hint,' +
        '[data-display-label],.ch-lane,.ch-legend span,.ch-row > .ch-code,.ch-field > strong,.ch-title > .ch-code,.ch-foot > .ch-code');
    }
    return false;
  }
  function workspaceSlot(name) {
    switch (name) {
      case 'name': case 'file': return '[\\s\\S]+?';
      case 'id': return '[a-f0-9]{6}';
      case 'amount': return '[0-9,.]+(?: (?:[KM]iB|B|bytes?))?';
      case 'slots': return '[0-9,]+ (?:active project|additional work) slots?(?: and [0-9,]+ additional work slots?)?';
      case 'over': case 'excess': return '(?: \\([0-9,]+ over\\))?';
      case 'label': return 'Selected context|Whole notes|Work definition|Source relationships|Saved revisions|Saved revision data|Saved file history|Saved file data';
      case 'quantity': return '[0-9,]+ / [0-9,]+ (?:bytes|notes|distinct contents|revisions)';
      case 'state': return 'retained saved identity|new selection, not uploaded';
      default: return '[0-9,]+';
    }
  }
  function workspaceValue(name, value) {
    // Never interpret a captured project title, note excerpt or filename as UI.
    if (name === 'slots') return value.includes(' and ')
      ? value.split(' and ').map(message).join(' ' + message('and') + ' ') : message(value);
    if (name === 'excess' || name === 'over') return value ? ' ' + message(value.trim()) : '';
    return ['state','label','quantity'].includes(name) ? message(value) : value;
  }
  function workspaceMessage(source, dependency = false) {
    // A note title can contain the same punctuation as a capacity report.
    // Read the ordinal alone and leave the excerpt entirely opaque.
    const note = dependency && /^Note (\d+): ([\s\S]*)$/.exec(source);
    if (note) {
      const pattern = dictionary.get('Note {n}: {name}');
      return pattern ? pattern.replace(/\{(n|name)\}/g, (_, key) => note[key === 'n' ? 1 : 2]) : source;
    }
    const whole = message(source);
    if (whole !== source || dictionary.has(source)) return whole;
    const numbered = /^(\d+\. )(.+)$/.exec(source);
    if (numbered) return numbered[1] + message(numbered[2]);
    // Older controls concatenate reviewed sentences and counters. Prefer a
    // full sentence (including multi-sentence warnings) before any fragments.
    const pieces = source.split(/(?<=[.!?]) (?=[A-Z0-9])/);
    const out = [];
    for (let i = 0; i < pieces.length; ) {
      let end = Math.min(i + 5, pieces.length);
      for (; end > i; end--) {
        const part = pieces.slice(i, end).join(' ');
        const translated = message(part);
        if (translated !== part || dictionary.has(part)) {
          out.push(translated);
          break;
        }
        if (end === i + 1) {
          // A badge may itself be a multi-part label (e.g. First work · Included).
          const fields = part.split(/(\s*·\s*)/);
          for (let j = 0; j < fields.length; j += 2) {
            const pair = fields.slice(j,j+3).join('');
            if (j+2 < fields.length && dictionary.has(pair)) {
              fields[j] = message(pair);
              fields[j+1] = fields[j+2] = '';
              j += 2;
            } else fields[j] = message(fields[j]);
          }
          out.push(fields.join(''));
          break;
        }
      }
      i = end;
    }
    return out.join(' ');
  }
  if (surface === 'editor' && main) {
    // Native confirmation prompts are created synchronously, outside the DOM.
    main.workspacePrompt = source => dictionary ? workspaceMessage(source) : source;
  }
`;
