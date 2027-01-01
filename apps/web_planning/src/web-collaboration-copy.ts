// Requesters, applicants and reviewers can all write text that looks like
// a control. Keep their content out of the dictionary, including after a
// refresh. Never read translated captions as grant terms or form values.
export const collaborationCopy = String.raw`
  const collaboration = ['participate','sharing','settings','inbox'].includes(surface);
  const collaborationContent = [
    '.note-text:not(#return-preview,#listing-back),.project-intro :is(h1,#question-title),.project-intro > div > h2',
    '.project-participation h3,.request-reason,#entry-title,.step-sources a',
    '.project-resources li[id] a,.project-resources .hint,.project-timeline .step-title',
    '#brief,#edit-name,#own-project option:not([value=""]),#own-work option:not([value=""]),#pending-choice option',
    '#question-previous option:not([value=""]),#question-source option:not([value=""]),#request-history option:not([value=""])',
    '.record-handoff article h3,.record-handoff dd:not([data-display-label]),.record-handoff article > .note-text + a',
    '#cite-proposal option:not([value=""]),#cite-decision option:not([value=""])',
    '#messages select[name=history_position] option:not([value=""]),.nw-pair strong,#items article > h2',
  ].join(',');
  function collaborationValue(name, value) {
    // Only these fields contain another UI message. In particular, even
    // a filename or public title identical to a menu item stays verbatim.
    const word = s => dictionary.get(s) || s;
    if (name === 'method') return value.split(' or ').map(word).join(' ' + word('or') + ' ');
    if (name === 'label' && surface === 'sharing') return value;
    if (['permission','attribution','label','timing'].includes(name)) return word(value);
    if (name === 'status') return dictionary.get(value[0].toUpperCase()+value.slice(1)) || value;
    return value;
  }
  function collaborationMessage(clean, parent) {
    if (current === 'en') return clean;
    if (parent?.matches('#question-revision option,#handoff-ref option:not([value=""])')) {
      const parts = /^Revision (\d+) · ([\s\S]*)$/.exec(clean);
      const format = dictionary.get('Revision {n} · {label}');
      return parts && format ? format.replace(/\{(n|label)\}/g, (_, name) => parts[name === 'n' ? 1 : 2]) : clean;
    }
    if (parent?.closest('.record-workspace')) return workspaceMessage(clean);
    if (parent?.matches('#items .nw-line strong')) {
      const [state, suffix] = clean.split(' · ');
      return message(state[0]+state.slice(1).toLowerCase()) + (suffix ? ' ' + message('· Yours') : '');
    }
    if (parent?.id === 'return-preview' && clean.includes('\n')) {
      const [label, choice, ...files] = clean.split('\n');
      return [message(label),message(choice),...files].join('\n');
    }
    if (parent?.matches('.request-state strong') && clean.endsWith(' · The invited participant can reply')) {
      return message(clean.split(' · ')[0]) + ' ' + message('· The invited participant can reply');
    }
    if (parent?.matches('#messages p,.record-context') && clean.endsWith(' ·')) return message(clean.slice(0,-2)) + ' ·';
    if (parent?.matches('#grants > section > p:first-child')) {
      const fields = clean.split(' · ');
      if (fields.length >= 4) {
        const status = fields.pop();
        const permission = fields.pop();
        return [...fields, message(permission), message(status)].join(' · ');
      }
    }
    if (parent?.matches('#publications summary,#publications p') && clean.includes(' · ')) {
      const [label, ...rest] = clean.split(' · ');
      if (label === 'Publication consent') return [label,...rest].map(message).join(' · ');
      if (dictionary.has(label)) return message(label) + ' · ' + rest.join(' · ');
    }
    if (parent?.matches('#publication-view #status')) {
      // The address between the receipt and its next step stays literal.
      const parts = /^(Publication saved|The publication already exists|The earlier publication is now visible)(: \S+?|\.)?(?:\.? (.*))?$/.exec(clean);
      if (parts) {
        const [,label,address='',next] = parts;
        return message(label) + address + (next ? (address === '.' ? ' ' : '. ') + message(next) : '');
      }
    }
    if (parent?.matches('.project-participation .hint')) {
      const end = 'The owner chooses the files. The request accepts one answer across all recipients.';
      if (clean.endsWith(end)) return message(clean.slice(0,-end.length).trim()) + ' ' + message(end);
    }
    return message(clean, !!parent?.matches('#files button,#returned button'));
  }
`;
