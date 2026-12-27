// Discover candidates in tracked source. Never use this report as a replacement map.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { locales, messages } from '../design/i18n/catalogue.mjs';

const targets = locales.filter(({ tag }) => tag !== 'en').map(({ tag }) => tag);
const uiAttribute = /^(aria-label|aria-description|aria-valuetext|aria-roledescription|alt|title|placeholder|label)$/i;
const web = 'apps/web_planning/src/';

function surfaceOf(path) {
  if (path.endsWith('.d.ts') || path.startsWith('design/i18n/')) return;
  if (path === web + 'news-watch-ai-history.json') return 'editorial';
  if (path === 'apps/augnes_apps/public/console-widget.html') return 'widget';
  if (/^(examples\/palmer-scope-review\/(index\.html|page\.mjs)|publications\/workflow-cost-v1\/index\.html)$/.test(path)) return 'example';
  if (!/\.(?:[cm]?[jt]sx?|css)(?:\.txt)?$/.test(path)) return;
  if (path.startsWith(web)) return 'web';
  if (path.startsWith('design/')) return 'shared';
  if (/^(app\/api|lib|types|apps\/augnes_apps\/src)\//.test(path)) return 'shared-data';
  if (/^(app|components)\//.test(path)) return 'local';
}

const clean = text => text.replaceAll('&nbsp;', ' ').replaceAll('&amp;', '&').replaceAll('&#39;', "'")
  .replaceAll('&quot;', '"').replace(/\s+/gu, ' ').trim().normalize('NFC');
const literal = text => text.replace(/\{v\d+\}/g, ' ');
const words = text => literal(text).match(/[\p{L}\p{N}]+(?:['’.-][\p{L}\p{N}]+)*/gu)?.length ?? 0;

function classify(node) {
  let parent = node.parent;
  while (parent && (ts.isConditionalExpression(parent) || ts.isParenthesizedExpression(parent) ||
    ts.isJsxExpression(parent) || ts.isAsExpression(parent) ||
    (ts.isBinaryExpression(parent) && parent.operatorToken.kind === ts.SyntaxKind.PlusToken))) {
    node = parent;
    parent = node.parent;
  }
  if (!parent || ts.isImportDeclaration(parent) || ts.isExportDeclaration(parent) ||
      ts.isElementAccessExpression(parent) || ts.isCaseClause(parent) || parent.name === node) return;
  if (ts.isJsxAttribute(parent)) {
    const name = parent.name.getText();
    if (uiAttribute.test(name)) return ['ui', name];
    if (/^(id|className|style|href|src|type|key|role|target|name|htmlFor|data-.*|aria-.*)$/.test(name)) return;
    return [name === 'value' ? 'protected' : 'review', 'prop'];
  }
  if (ts.isJsxElement(parent) || ts.isJsxFragment(parent)) return ['ui', 'jsx'];
  if (ts.isLiteralTypeNode(parent)) return ['protected', 'type'];
  if (ts.isBinaryExpression(parent)) {
    if (parent.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
      const field = parent.left.getText().split('.').pop();
      if (/^(textContent|innerText|ariaLabel|placeholder|title|alt)$/.test(field)) return ['ui', field];
      if (field === 'value') return ['protected', 'value'];
    }
    if (/^(===?|!==?|[<>]=?)$/.test(parent.operatorToken.getText())) return ['protected', 'comparison'];
  }
  if (ts.isNewExpression(parent) && parent.expression.getText() === 'Option' && parent.arguments?.[0] === node)
    return ['ui', 'option'];
  if (ts.isCallExpression(parent)) {
    const fn = parent.expression.getText().split('.').pop();
    const i = parent.arguments.indexOf(node);
    if (fn === 'setAttribute') {
      if (i === 1 && uiAttribute.test(parent.arguments[0].text)) return ['ui', 'attribute'];
      return;
    }
    if (/^(getElementById|querySelectorAll|querySelector|createElement|matches|closest|addEventListener|require|import|\$|homeText)$/.test(fn)) return;
    if ((i === 0 && /^(button|group|alert|confirm|prompt|setCustomValidity|createTextNode|newsStatus|status|issue)$/.test(fn)) ||
        (i === 2 && (fn === 'addText' || fn === 'el' || fn === 'link' || (fn === 'add' && /^(p|button|h[1-6]|span|strong|label|small)$/.test(parent.arguments[1].text)))) || (i === 1 && /^(option|panel|paragraph|element|text|button)$/.test(fn))) return ['ui', 'control'];
  }
  if (ts.isPropertyAssignment(parent) || ts.isVariableDeclaration(parent)) {
    const name = parent.name.getText();
    if (/^(title|label|placeholder|ariaLabel|hint|tooltip|caption|heading|buttonText|emptyText)$/i.test(name)) return ['ui', 'label'];
    if (/^(schema|value|prompt|instructions|systemPrompt|role|operation|status|scope|id)$/i.test(name)) return ['protected', 'field'];
  }
  return ['review', 'literal'];
}

export function extract(path, source) {
  const surface = surfaceOf(path);
  if (!surface) return [];
  const rows = [];
  const sensitive = [
    'public-resume', 'public-activities', 'news-watch-format', 'assistant-connections',
    'agent-research-contract', 'participant-mcp-tools', 'readable-export', 'chronicle-brief',
    'request-json', 'news-watch-agent', 'agentic-review-data', 'account-mcp-http',
    'participant-mcp-http', 'agent-connection', 'agent-control-http', 'agent-key-http',
  ].includes(path.split('/').pop().split('.')[0]);
  // Only code-facing or ambiguous use sites get the stricter filters below.
  // An isolated lowercase word in a text node is still a translation candidate.
  const add = (raw, line, group, kind) => {
    const text = clean(raw);
    const plain = literal(text).trim();
    if (!/\p{L}/u.test(plain) || /^(https?:\/\/|mailto:|data:|[./#][^\s]+$)/i.test(plain)) return;
    if (/^&(?:[a-z]+|#\d+);$/i.test(plain) || /^(?:id|class|role|aria-[\w-]+|data-[\w-]+)=["']/.test(plain)) return;
    const identifier = /^[\s;:·,()]*[\w.-]+_[\w.-]+[;:.,)]*$/.test(plain);
    if (group === 'ui' && identifier) group = 'protected';
    else if (group !== 'content' && identifier) return;
    if (group !== 'ui' && group !== 'content') {
      if (/^(?:use (client|server|strict)|noindex, nofollow|noopener noreferrer|\w+\/\S+; charset=\S+|[A-Z]|AND|BEGIN IMMEDIATE|COMMIT|ROLLBACK|OR)$/.test(plain)) return;
      if (/^(?:\$[.\[]|\?|\\|M\d|['"]sha256-|\s*[,>]?\s*[.#][a-z][\w-]*[,\s]|[\w.]+\s*=\s*\?)/.test(plain)) return;
      if (/\b(?:SELECT .* FROM|INSERT INTO|UPDATE \w+ SET|DELETE FROM|JOIN web_planning_|web_planning_\w+|sqlite_master|json_(?:type|extract)\(|IS NOT NULL)\b/.test(plain)) return;
      if (/^(?:[\d.]+(?:px|rem|em|vw|vh|%)(?: |$)|\d+ (?:auto|\d+)|ui-monospace,|(?:var|rgba?|hsl|repeat|calc|clamp|linear-gradient|minmax)\()/.test(plain)) return;
      if (!identifier && /^[\w./:@-]+$/.test(plain) && (/[_.:/@-]/.test(plain) || /[a-z][A-Z]/.test(plain))) return;
      if (/^[a-z0-9]{1,40}$/.test(plain) || /^(GET|PUT|POST|PATCH|DELETE|HEAD|OPTIONS|UTC|UTF-8)$/.test(plain)) return;
      if (/\b(?:COALESCE|json_extract|json_type)\(/.test(plain) || /^(?:SELECT|UPDATE|INSERT|DELETE|ALTER|CREATE|WITH|DROP|PRAGMA)\s/i.test(plain) &&
          /\b(?:FROM|INTO|TABLE|WHERE|INDEX|SET|VALUES|JOIN)\b/i.test(plain)) return;
    }
    if (sensitive || (path.endsWith('/public-tools.js.txt') && /^(Public source:|Next check:)$/.test(text)) ||
        /^(?:# |Use list_file_requests|In an already-authorized Augnes task)/.test(text) ||
        (path.endsWith('/news-watch-client.js.txt') && /^(News Watch editorial rules|Unclassified \/ needs review|Next check|Open question)$/.test(text)) ||
        (path.endsWith('/public-intro.ts') && kind === 'placeholder') ||
        (path.endsWith('/news-watch-client.js.txt') && kind === 'literal' &&
          ['Coverage', 'Edition language', 'Responsible editor', 'Follow-up condition', 'Evidence standard'].includes(text))) group = 'protected';
    if (surface === 'example' && group !== 'protected') group = 'content';
    if (surface === 'shared-data' && group !== 'protected') group = 'projection';
    if (/^(types|apps\/augnes_apps\/src|app\/api)\//.test(path)) group = 'protected';
    rows.push({ surface, path, line, group, kind, text });
  };

  function styles(text, line) {
    for (const m of text.matchAll(/\bcontent\s*:\s*(["'])(.*?)\1/g)) add(m[2], line(m.index), 'ui', 'css');
  }

  function html(text, line) {
    const tags = /<!--[\s\S]*?-->|<(script|style|code|pre|textarea)\b[^>]*>([\s\S]*?)<\/\1\s*>|<\/?[a-z][^>]*>|<!doctype[^>]*>/gi;
    let start = 0;
    function fragment(end) {
      const value = text.slice(start, end);
      if (value.trim()) add(value, line(start + value.search(/\S/)), 'ui', 'html');
    }
    for (const m of text.matchAll(tags)) {
      fragment(m.index);
      const tag = m[0];
      if (m[1]) {
        const base = line(m.index + tag.indexOf('>') + 1);
        if (m[1] === 'script') script(m[2], base, true);
        else if (m[1] === 'style') styles(m[2], i => base + m[2].slice(0, i).split('\n').length - 1);
        else add(m[2], base, 'protected', 'verbatim');
      }
      if (!m[1] || m[1] === 'textarea') {
        const opening = tag.split('>', 1)[0];
        for (const attr of opening.matchAll(/\s([\w-]+)\s*=\s*(["'])(.*?)\2/gs)) {
          const name = attr[1];
          const value = name === 'value';
          if (value || uiAttribute.test(name)) add(attr[3], line(m.index + attr.index), value ? 'protected' : 'ui', name);
        }
      }
      start = m.index + tag.length;
    }
    fragment(text.length);
  }

  function script(code, base, embedded = false) {
    const file = ts.createSourceFile(embedded ? 'inline.js' : path.replace(/\.txt$/, ''), code, ts.ScriptTarget.Latest, true);
    if (!embedded && file.parseDiagnostics.length) throw new Error('Unparsed source: ' + path);
    const line = index => base + file.getLineAndCharacterOfPosition(index).line;
    function visit(node) {
      if (ts.isJsxText(node)) add(node.text, line(node.getStart(file)), 'ui', 'jsx');
      if (ts.isStringLiteralLike(node) || ts.isTemplateExpression(node)) {
        const pos = node.getStart();
        let text = node.text;
        // Map placeholders back to the corresponding spans of the template.
        const pieces = [{ offset: 0, index: pos + 1 }];
        if (ts.isTemplateExpression(node)) {
          text = node.head.text;
          for (const [i, span] of node.templateSpans.entries()) {
            text += '{v' + (i + 1) + '}';
            pieces.push({ offset: text.length, index: span.literal.getStart() + 1 });
            text += span.literal.text;
          }
        }
        const at = offset => {
          const piece = pieces.findLast(p => p.offset <= offset);
          return line(Math.min(code.length, piece.index + offset - piece.offset));
        };
        if (!embedded && /^\s*(?:\(\(\)\s*=>|document\.addEventListener|(?:const|let|function)\s+\w+[\s=(])/.test(text) && text.includes('\n')) {
          script(text, line(pos), true);
        } else if (/<\/?[a-z][\w:-]*(?:\s[^<>]*|\/?)>/i.test(text)) {
          html(text, at);
        } else if (/\{[^}]*[\w-]+\s*:[^}]+\}/.test(text) && /[;#]|@media/.test(text)) {
          styles(text, at);
        } else {
          const scope = classify(node);
          if (scope) add(text, line(pos), ...scope);
        }
      }
      ts.forEachChild(node, visit);
    }
    visit(file);
  }

  const line = i => source.slice(0, i).split('\n').length;
  if (surface === 'editorial') {
    const json = ts.parseJsonText(path, source);
    function visit(node, parent) {
      if (ts.isPropertyAssignment(node) && ts.isStringLiteral(node.initializer)) {
        const field = node.name.text;
        const topic = parent === 'topics';
        if (topic || /^(questions|overlap|nodes|edges)$/.test(parent) && /^(question|recheck|claim|title|summary|reason)$/.test(field)) {
          add(node.initializer.text, json.getLineAndCharacterOfPosition(node.getStart(json)).line + 1, 'content', topic ? 'topic' : field);
        }
      }
      ts.forEachChild(node, child => visit(child, ts.isPropertyAssignment(node) ? node.name.text : parent));
    }
    visit(json);
  } else if (path.endsWith('.html')) html(source, line);
  else if (/\.css(\.txt)?$/.test(path)) styles(source, line);
  else script(source, 1);
  return rows;
}

export function summarize(rows) {
  const unique = new Set(rows.map(row => row.text));
  const sourceWords = [...unique].reduce((n, text) => n + words(text), 0);
  return { occurrences: rows.length, unique: unique.size, sourceWords };
}

if (import.meta.main) {
  const tracked = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0');
  const files = tracked.filter(surfaceOf);
  if (!files.includes(web + 'public-intro.ts')) throw new Error('Run from the Augnes repository root');
  const rows = files.flatMap(path => extract(path, readFileSync(path, 'utf8')));
  const catalogue = 'design/i18n/catalogue.mjs';
  if (tracked.includes(catalogue)) {
    const positions = new Map();
    for (const path of [catalogue, 'design/i18n/workflows.json', 'design/i18n/workspace.json']) {
      const source = readFileSync(path, 'utf8').split('\n');
      source.forEach((line, index) => {
        const key = /^\s*["']([\w.]+)["']\s*:/.exec(line)?.[1];
        if (key) positions.set(key, {path, line:index+1});
      });
      files.push(path);
    }
    for (const [key, text] of Object.entries(messages)) {
      if (!positions.has(key)) throw new Error('Missing source location for ' + key);
      rows.push({ surface: 'shared', ...positions.get(key), group: 'ui', kind: key, text });
    }
  }
  const groups = Object.fromEntries(['ui', 'review', 'projection', 'content', 'protected'].map(group =>
    [group, summarize(rows.filter(row => row.group === group))]));
  const candidate = summarize(rows.filter(row => row.group === 'ui' || row.group === 'review'));
  const workload = { targetMessages: candidate.unique * targets.length, targetSourceWords: candidate.sourceWords * targets.length };
  console.log(JSON.stringify({ targets, groups, candidate, workload, files, rows }));
}
