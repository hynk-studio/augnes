// This parser ships in the pinned Node executable, including before npm ci.
// Parse Git blobs as data. Unsupported syntax or an unavailable parser refuses
// this optional mixed-source admission. No product module is imported here.
const { parse } = require("internal/deps/acorn/acorn/dist/acorn");
const { readFileSync } = require("node:fs");
const { before, after, controls, protectedSource, handlers } = JSON.parse(readFileSync(0, "utf8"));
const sourceKey = node => JSON.stringify(node, (key, value) =>
  ["start", "end", "raw"].includes(key) ? undefined : value);
const children = node => Object.values(node).flat().filter(value => value && typeof value.type === "string");
function walk(node, visit, parent = null) {
  return visit(node, parent) && children(node).every(child => walk(child, visit, node));
}
function declarations(source) {
  const nodes = parse(source, { ecmaVersion: "latest" }).body;
  const map = new Map(nodes.map(node => [node.id?.name, node]));
  if (nodes.some(node => node.type !== "FunctionDeclaration") || map.size !== nodes.length) throw Error("unsupported declarations");
  return map;
}

const old = declarations(before), current = declarations(after);
const view = "showRecipientBrief";
const helpers = new Set([...current.keys()].filter(name => name !== view));
const allowedControl = id => controls.includes(id) || id === "report";
const formElement = node => node?.type === "CallExpression" && node.callee.name === "$" &&
  node.arguments.length === 1 && typeof node.arguments[0].value === "string" ? node.arguments[0].value : null;
const property = node => !node?.computed && node?.property?.name;
const option = node => node?.type === "CallExpression" && node.callee.name === "addText" && node.arguments[1]?.value === "option";
const inert = new Set(("BlockStatement ExpressionStatement IfStatement ReturnStatement ForStatement VariableDeclaration VariableDeclarator " +
  "Identifier Literal BinaryExpression LogicalExpression ConditionalExpression MemberExpression ChainExpression UnaryExpression ArrayExpression").split(" "));

// All additional operations may read JSON history and edit only recipient DOM
// fields. A name qualifies as a mutable DOM reference only when its one binding
// in that function is a const initialized by a literal element lookup.
function permitted(statements, params) {
  const bound = new Set(params), dom = new Map(), counters = new Set();
  const existing = new Set(params);
  const declared = statements.every(root => walk(root, node => {
    if (node.type === "VariableDeclaration") {
      return node.declarations.every(item => {
        const name = item.id.name;
        const id = formElement(item.init);
        if (!name || existing.has(name) || helpers.has(name) || ["$", "String", "addText"].includes(name) ||
            dom.has(name) || (id && bound.has(name))) return false;
        bound.add(name);
        if (node.kind === "const" && id && allowedControl(id)) dom.set(name, id);
        return true;
      });
    }
    if (node.type === "ForStatement" && node.init?.kind === "let") {
      for (const item of node.init.declarations) counters.add(item.id.name);
    }
    return true;
  }));
  if (!declared) return false;
  const element = node => dom.get(node?.name) ?? formElement(node);
  return statements.every(root => walk(root, (node, parent) => {
    if (node.type === "Identifier") {
      if (parent?.type === "MemberExpression" && parent.property === node && !parent.computed)
        return !["constructor", "prototype", "__proto__"].includes(node.name);
      return bound.has(node.name) || helpers.has(node.name) || ["$", "addText", "String", "readOnly"].includes(node.name);
    }
    if (node.type === "UnaryExpression") return ["!", "+", "-", "typeof"].includes(node.operator);
    if (inert.has(node.type)) return true;
    if (node.type === "UpdateExpression") return counters.has(node.argument.name);
    if (node.type === "AssignmentExpression") {
      if (node.operator !== "=" || node.left.type !== "MemberExpression") return false;
      const id = element(node.left.object), field = property(node.left);
      if (id === "report") return field === "value";
      return (controls.includes(id) && ["disabled", "textContent", "value", "hidden", "open"].includes(field)) ||
        (option(node.left.object) && field === "value");
    }
    if (node.type === "CallExpression") {
      if (node.callee.type === "Identifier") {
        if (bound.has(node.callee.name)) return false;
        return formElement(node) !== null || helpers.has(node.callee.name) ||
          node.callee.name === "String" || (option(node) && controls.includes(element(node.arguments[0])));
      }
      if (node.callee.type !== "MemberExpression") return false;
      const method = property(node.callee);
      return (method === "get" && node.callee.object.name === "decisions") ||
        ["split", "includes", "endsWith"].includes(method) ||
        (method === "replaceChildren" && controls.includes(element(node.callee.object)) && !node.arguments.length);
    }
    return false;
  }));
}

function eligible() {
  if (!handlers.every(name => helpers.has(name))) return false;
  for (const name of helpers) {
    if (!/^[A-Za-z][A-Za-z0-9]*$/u.test(name) || ["String", "addText", "sameFile", "showFileDecision", "show"].includes(name) ||
        new RegExp("\\b" + name + "\\b", "u").test(protectedSource)) return false;
  }
  const previous = old.get(view), next = current.get(view);
  if (!previous || !next || sourceKey(previous.params) !== sourceKey(next.params)) return false;
  // A presentation block may move as a unit. Retain every prior statement and
  // its bindings; newly inserted code must pass the same positive effect check.
  const remaining = previous.body.body.map(sourceKey);
  const additions = next.body.body.filter(node => {
    const index = remaining.indexOf(sourceKey(node));
    if (index < 0) return true;
    remaining.splice(index, 1);
    return false;
  });
  const existingNames = new Set(next.params.map(p => p.name));
  for (const node of previous.body.body) walk(node, item => {
    if (item.type === "VariableDeclarator" && item.id.name) existingNames.add(item.id.name);
    return true;
  });
  if (remaining.length || !permitted(additions, [...existingNames])) return false;
  for (const name of helpers) {
    const fn = current.get(name);
    if (fn.async || fn.generator || fn.params.some(p => p.type !== "Identifier") ||
        !permitted(fn.body.body, fn.params.map(p => p.name))) return false;
  }
  return true;
}
process.exitCode = eligible() ? 0 : 1;
