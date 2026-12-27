// Only these three public workflows opt in. Their scripts update controls
// independently of the language picker (a receipt can arrive after a switch).
// Translate known UI leaves in place, without re-rendering a form or reading
// editor values. Keep the English source per node, never reverse a translation.
export const workflowCopy = String.raw`
  const main = document.getElementById('main');
  const workflow = ['connect','palmer','news'].includes(surface) && main;
  const originals = new WeakMap();
  const attributes = ['title','aria-label','placeholder','data-column'];
  const excluded = [
    'script,style,template,noscript,pre,code,kbd,samp,[translate=no],[contenteditable]',
    '.connection-questions,.connection-question > :is(h3,p,span),.connection-question details p',
    '#review-draft,#review-next,#review-recheck,#review-fit-body td,[data-offer-question]',
    '#review-file-claims p:not(.review-evidence-label),#review-file-claims a,#review-saved-claims p,.claim-evidence a,.record-values td:not([data-copy-empty])',
    '#review-file-source,#review-file-method,#review-file-reviewer,#review-saved-source,#review-saved-method',
    '.nw-result strong,.nw-link strong,.nw-question strong,.nw-scroll > h2,.nw-scroll > p:not(.nw-note,.nw-shared)',
  ].join(',');
  let dictionary, patterns = [];
  function message(source) {
    const exact = dictionary.get(source);
    if (exact) return exact;
    for (const [pattern, target] of patterns) {
      const match = pattern.exec(source);
      if (match) return target.replace(/\{(\w+)\}/g, (_, name) => match.groups[name]);
    }
    return source;
  }
  function project(node, attribute) {
    // A saved claim/question or relationship rationale can equal a UI label.
    // In mixed containers the labels live inside strong/b tags.
    if (!attribute && node.parentElement.matches(
      '#review-file-next,#review-saved-next,#review-file-claims li,#review-saved-claims li,' +
      '.nw-question p,.nw-link > span,.nw-link small:not(:first-child),.record-values tbody th'
    )) return;
    const value = attribute ? node.getAttribute(attribute) : node.data;
    if (!value?.trim()) return;
    const map = originals.get(node) || new Map();
    const last = map.get(attribute);
    const source = last?.rendered === value ? last.source : value;
    const clean = source.trim().replace(/\s+/g, ' ');
    let translation = message(clean);
    // Graph counters are separate messages sharing a single status line.
    if (translation === clean && surface === 'news' && clean.includes(' · ')) {
      translation = clean.split(' · ').map(message).join(' · ');
    }
    const result = translation === clean ? source : source.replace(source.trim(), () => translation);
    if (result === value) return;
    map.set(attribute, {source, rendered:result});
    originals.set(node, map);
    if (attribute) node.setAttribute(attribute, result);
    else node.data = result;
  }
  function visit(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      if (node.parentElement && !node.parentElement.matches('textarea,option:not([value])')) project(node, '');
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    // Compact Palmer tables display the heading from this attribute. The
    // measurement itself is original evidence, even when it reads like a label.
    if (node.matches(excluded)) {
      if (node.matches('.record-values td[data-column]')) project(node, 'data-column');
      return;
    }
    for (const name of attributes) if (node.hasAttribute(name)) project(node, name);
    if (!node.matches('textarea')) for (const child of node.childNodes) visit(child);
  }
  const observer = new MutationObserver(records => {
    for (const change of records) {
      const owner = change.target.nodeType === Node.TEXT_NODE ? change.target.parentElement : change.target;
      if (!owner?.isConnected || owner.closest(excluded)) continue;
      if (change.type === 'attributes') project(owner, change.attributeName);
      else if (change.type === 'characterData') visit(change.target);
      else for (const added of change.addedNodes) if (added.isConnected) visit(added);
    }
    // All writes above change just text or the monitored display attributes.
    observer.takeRecords();
  });
  function translateWorkflow(entries) {
    if (!workflow || (!dictionary && current === 'en')) return;
    observer.disconnect();
    dictionary = new Map(entries);
    if (surface === 'news') {
      for (const field of main.querySelectorAll('#edition textarea')) {
        field.dataset.requiredMessage = message('Enter an answer before downloading your draft.');
      }
    }
    patterns = [];
    for (const [key, target] of entries) {
      if (!key.includes('{')) continue;
      // Only named slots from the reviewed catalogue become captures. Escape
      // every literal. The rendered values are substituted once as plain text.
      const parts = key.split(/\{(n|count|file|origin|claim)\}/);
      const source = parts.map((part, index) => {
        if (index % 2 === 0) return part.replace(/[.*+?^$\{\}()|[\]\\]/g, '\\$&');
        const value = part === 'n' || part === 'count' ? '\\d+' : '.+?';
        return '(?<' + part + '>' + value + ')';
      }).join('');
      patterns.push([new RegExp('^' + source + '$'), target]);
    }
    visit(main);
    const title = document.querySelector('title');
    if (title) visit(title);
    if (current === 'en') return;
    observer.observe(main, {subtree:true, childList:true, characterData:true, attributes:true, attributeFilter:attributes});
    if (title) observer.observe(title, {subtree:true, childList:true, characterData:true});
  }
`;
