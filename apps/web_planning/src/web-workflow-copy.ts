import { collaborationCopy } from './web-collaboration-copy';
import { workspaceCopy } from './web-workspace-copy';

// Only explicit surfaces opt in. Their scripts update controls
// independently of the language picker (a receipt can arrive after a switch).
// Translate known UI leaves in place, without re-rendering a form or reading
// editor values. Keep the English source per node, never reverse a translation.
export const workflowCopy = String.raw`
  ${collaborationCopy}
  const main = surface === 'editor' ? document.getElementById('private-view') :
    collaboration || ['workspace','account'].includes(surface) ? document.querySelector('main') : document.getElementById('main');
  ${workspaceCopy}
  const workflow = (collaboration || privateView || ['connect','palmer','news','explore','account'].includes(surface)) && main;
  const regions = home ? [...document.querySelectorAll('[data-entry-copy]')] : workflow ? [main] : [];
  if (workflow && privateView) regions.push(...document.querySelectorAll('#work-chronicle,.skip:not([data-copy]),#private-view + footer'));
  if (workflow && collaboration) {
    regions.push(...document.querySelectorAll('.skip:not([data-copy]),body > header:not(.site-header) > a'));
  }
  const originals = new WeakMap();
  const attributes = ['title','aria-label','placeholder','data-column'];
  const excluded = [
    ...(collaboration ? [collaborationContent] : []),
    ...(privateView || surface === 'sharing' ? [originalContent] : []),
    'script,style,template,noscript,pre,code,kbd,samp,[translate=no],[contenteditable]',
    '[data-copy],.explore-catalog .public-specimen :is(table,figcaption),.public-directory .study-list li,.project-card :is(h2,h3)',
    '.connection-questions,.connection-question > :is(h3,p,span),.connection-question details p',
    '#review-draft,#review-next,#review-recheck,#review-fit-body td,[data-offer-question]',
    '#review-file-claims p:not(.review-evidence-label),#review-file-claims a,#review-saved-claims p,.claim-evidence a,.record-values td:not([data-copy-empty])',
    '#review-file-source,#review-file-method,#review-file-reviewer,#review-saved-source,#review-saved-method',
    '.nw-result strong,.nw-link strong,.nw-question strong,.nw-scroll > h2,.nw-scroll > p:not(.nw-note,.nw-shared)',
  ].join(',');
  let dictionary, patterns = [];
  function message(source, fileAction = false) {
    const exact = dictionary.get(source);
    if (exact && fileAction !== true) return exact;
    for (const [pattern, target, fileOnly] of patterns) {
      if (fileOnly !== (fileAction === true)) continue;
      const match = pattern.exec(source);
      if (match) return target.replace(/\{(\w+)\}/g, (_, name) => privateView ? workspaceValue(name, match.groups[name]) :
        collaboration ? collaborationValue(name, match.groups[name]) : match.groups[name]);
    }
    return exact || source;
  }
  function project(node, attribute) {
    if (collaboration && !attribute && node.parentElement.matches('.project-status,.resource-terms,.project-timeline summary')) return;
    if (privateView && attribute === 'title' && node.matches('.ch-pick')) return;
    if (privateView && !attribute && authoredLeaf(node.parentElement)) return;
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
    const clean = privateView || collaboration ? source.trim() : source.trim().replace(/\s+/g, ' ');
    let translation = privateView ? workspaceMessage(clean, !attribute && node.parentElement.matches('.dependencies option')) :
      collaboration ? collaborationMessage(clean, attribute ? null : node.parentElement) : message(clean);
    if (collaboration && translation === clean && /\s{2,}/.test(clean)) {
      // Indented static HTML can span lines. Preserve spacing in named values.
      translation = dictionary.get(clean.replace(/\s+/g, ' ')) || clean;
    }
    // Counters, account actions and revision labels can share a status line.
    if (translation === clean && ['news','account','explore'].includes(surface) && clean.includes('·')) {
      translation = clean.split(/(\s*·\s*)/).map(message).join('');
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
    if (!regions.length || (!dictionary && current === 'en')) return;
    observer.disconnect();
    dictionary = new Map(entries);
    if (surface === 'news') {
      for (const field of main.querySelectorAll('#edition textarea')) {
        field.dataset.requiredMessage = message('Enter an answer before downloading your draft.');
      }
    }
    patterns = [];
    for (const [key, target] of entries) {
      // The free-form note title is scoped to dependency options below.
      if (!key.includes('{') || key === 'Note {n}: {name}') continue;
      // Only named slots from the reviewed catalogue become captures. Escape
      // every literal. The rendered values are substituted once as plain text.
      const parts = key.split(/\{(\w+)\}/);
      const source = parts.map((part, index) => {
        if (index % 2 === 0) return part.replace(/[.*+?^$\{\}()|[\]\\]/g, '\\$&');
        // A localized date may itself contain periods and spaces.
        const value = collaboration && part === 'attribution' ? '(?:The verified|A simulated) .+'
          : privateView ? workspaceSlot(part) : ['n','count','from','to'].includes(part) ? '\\d+'
          : ['used','limit','remaining'].includes(part) ? '[0-9,]+'
          : part === 'amount' ? '[0-9,.]+(?: (?:[KM]iB|B))?' : collaboration ? '[\\s\\S]+?' : '.+?';
        return '(?<' + part + '>' + value + ')';
      }).join('');
      const fileOnly = collaboration && /^(?:Read|Download|Edit|Continue reading) \{file\}$/.test(key);
      patterns.push([new RegExp('^' + source + '$'), target, fileOnly]);
    }
    // Longer templates take precedence over shorter labels such as Read {file}.
    if (collaboration) patterns.sort(([a],[b]) => b.source.length - a.source.length);
    for (const region of regions) {
      if (home) {
        region.lang = current;
        region.dir = picker.dir;
      }
      visit(region);
    }
    // Intro blocks are static. The home title and dynamic controls have keys.
    if (home) return;
    const title = document.querySelector('title');
    if (title) visit(title);
    if (current === 'en') return;
    for (const region of regions) {
      observer.observe(region, {subtree:true, childList:true, characterData:true, attributes:true, attributeFilter:attributes});
    }
    if (title) observer.observe(title, {subtree:true, childList:true, characterData:true});
  }
`;
