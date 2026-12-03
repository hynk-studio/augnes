import ts from "typescript";

// The caller has already bounded the exact path/mode diff. Keep dispatch, the
// early protocol guard, imports, entry point and the response envelope intact.
// Within that boundary admit only construction of text from JSON input.
const printer = ts.createPrinter({ removeComments: true });
const binary = new Set(["===", "!==", "&&", "||", "??", "+"]);
const id = (node, name) => !!node && ts.isIdentifier(node) && node.text === name;
const access = (node, name) => !!node && ts.isPropertyAccessExpression(node) && node.name.text === name;
const spread = (node, name) => ts.isSpreadAssignment(node) && id(node.expression, name);
const member = (node, owner, name) => access(node, name) && id(node.expression, owner);
const plainKey = node => ts.isIdentifier(node) || ts.isStringLiteral(node);
const safeKey = name => !["__proto__", "constructor", "prototype"].includes(name);

function fieldPath(node) {
  if (ts.isIdentifier(node)) return node.text;
  return ts.isPropertyAccessExpression(node) ? fieldPath(node.expression) + "." + node.name.text : "";
}

const changeFields = "message.params.arguments.changes";

function dataExpression(node, locals) {
  if (ts.isIdentifier(node)) return locals.has(node.text);
  if (ts.isStringLiteralLike(node) || ts.isNumericLiteral(node) ||
      [ts.SyntaxKind.TrueKeyword, ts.SyntaxKind.FalseKeyword, ts.SyntaxKind.NullKeyword].includes(node.kind)) return true;
  if (ts.isPropertyAccessExpression(node)) return safeKey(node.name.text) && (
    ["message.params.name", "response.result.isError", "response.result.structuredContent"].includes(fieldPath(node)) ||
    dataExpression(node.expression, locals));
  if (ts.isParenthesizedExpression(node) || ts.isTypeOfExpression(node)) return dataExpression(node.expression, locals);
  if (ts.isPrefixUnaryExpression(node)) return node.operator === ts.SyntaxKind.ExclamationToken && dataExpression(node.operand, locals);
  if (ts.isBinaryExpression(node)) return binary.has(node.operatorToken.getText()) &&
    dataExpression(node.left, locals) && dataExpression(node.right, locals);
  if (ts.isTemplateExpression(node)) return node.templateSpans.every(span => dataExpression(span.expression, locals));
  if (ts.isArrayLiteralExpression(node)) return node.elements.every(item =>
    dataExpression(ts.isSpreadElement(item) ? item.expression : item, locals));
  if (ts.isObjectLiteralExpression(node)) return node.properties.every(item =>
    (ts.isShorthandPropertyAssignment(item) && !item.objectAssignmentInitializer && safeKey(item.name.text) && locals.has(item.name.text)) ||
    (ts.isPropertyAssignment(item) && plainKey(item.name) && safeKey(item.name.text) && dataExpression(item.initializer, locals)));
  if (ts.isCallExpression(node) && node.arguments.length === 1) {
    if (member(node.expression, "Object", "keys") && fieldPath(node.arguments[0]) === changeFields) return true;
    return (member(node.expression, "JSON", "stringify") || member(node.expression, "Object", "keys")) && dataExpression(node.arguments[0], locals);
  }
  return false;
}

function predicate(node, locals) {
  if (fieldPath(node) === changeFields) return true; // Presence only; the raw submitted values are private.
  if (ts.isBinaryExpression(node) && ["&&", "||"].includes(node.operatorToken.getText())) {
    return predicate(node.left, locals) && predicate(node.right, locals);
  }
  return dataExpression(node, locals);
}

function stringValue(node, locals) {
  if (ts.isStringLiteralLike(node) || ts.isTemplateExpression(node)) return true;
  if (ts.isIdentifier(node)) return locals.get(node.text) === "string";
  if (ts.isParenthesizedExpression(node)) return stringValue(node.expression, locals);
  return ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken &&
    (stringValue(node.left, locals) || stringValue(node.right, locals));
}

function copiedContent(node) {
  if (!ts.isArrayLiteralExpression(node) || node.elements.length !== 1) return false;
  const item = node.elements[0];
  return ts.isSpreadElement(item) && access(item.expression, "content") && member(item.expression.expression, "response", "result");
}

function textPart(node, locals) {
  if (!ts.isObjectLiteralExpression(node) || node.properties.length !== 2) return false;
  const [type, text] = node.properties;
  return ts.isPropertyAssignment(type) && id(type.name, "type") && ts.isStringLiteral(type.initializer) && type.initializer.text === "text" &&
    id(text.name, "text") && dataExpression(node, locals) &&
    stringValue(ts.isShorthandPropertyAssignment(text) ? text.name : text.initializer, locals);
}

function projectionStatement(node, locals) {
  if (ts.isBlock(node)) {
    const blockLocals = new Map(locals);
    return node.statements.every(statement => projectionStatement(statement, blockLocals));
  }
  if (ts.isIfStatement(node)) {
    const test = node.expression;
    if (!predicate(test, locals) || !projectionStatement(node.thenStatement, new Map(locals)) ||
        (node.elseStatement && !projectionStatement(node.elseStatement, new Map(locals)))) return false;
    if (!node.elseStatement && ts.isReturnStatement(node.thenStatement) && ts.isBinaryExpression(test) &&
        test.operatorToken.kind === ts.SyntaxKind.ExclamationEqualsEqualsToken && ts.isTypeOfExpression(test.left) &&
        ts.isIdentifier(test.left.expression) && ts.isStringLiteral(test.right) && test.right.text === "string") {
      locals.set(test.left.expression.text, "string");
    }
    return true;
  }
  if (ts.isReturnStatement(node)) return id(node.expression, "response");
  if (ts.isVariableStatement(node) && (node.declarationList.flags & ts.NodeFlags.BlockScoped) === ts.NodeFlags.Const) {
    return node.declarationList.declarations.every(({ name, initializer }) => {
      if (!ts.isIdentifier(name) || locals.has(name.text) || ["message", "response", "Object", "JSON"].includes(name.text) || !initializer ||
          !(name.text === "content" ? copiedContent(initializer) : dataExpression(initializer, locals))) return false;
      locals.set(name.text, stringValue(initializer, locals) ? "string" : "data");
      return true;
    });
  }
  if (!ts.isExpressionStatement(node) || !ts.isCallExpression(node.expression)) return false;
  const call = node.expression;
  return locals.has("content") && member(call.expression, "content", "push") &&
    call.arguments.length === 1 && textPart(call.arguments[0], locals);
}

function returnsOnlyContent(statement, locals) {
  const fields = ts.isReturnStatement(statement) && statement.expression && ts.isObjectLiteralExpression(statement.expression)
    ? statement.expression.properties : [];
  if (fields.length !== 2 || !spread(fields[0], "response")) return false;
  const result = fields[1];
  if (!ts.isPropertyAssignment(result) || !id(result.name, "result") || !ts.isObjectLiteralExpression(result.initializer)) return false;
  const parts = result.initializer.properties;
  if (parts.length !== 2 || !ts.isSpreadAssignment(parts[0]) || !member(parts[0].expression, "response", "result")) return false;
  const content = parts[1];
  if (!id(content.name, "content")) return false;
  if (ts.isShorthandPropertyAssignment(content)) return !content.objectAssignmentInitializer && locals.has("content");
  if (!ts.isPropertyAssignment(content) || !ts.isArrayLiteralExpression(content.initializer)) return false;
  const [original, ...added] = content.initializer.elements;
  return original && ts.isSpreadElement(original) && access(original.expression, "content") &&
    member(original.expression.expression, "response", "result") && added.length > 0 && added.every(item => textPart(item, locals));
}

function adapterShell(source) {
  const file = ts.createSourceFile("adapter.mjs", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const handlers = file.statements.filter(node => ts.isFunctionDeclaration(node) && id(node.name, "handleLlamaMessageV01"));
  if (file.parseDiagnostics.length || handlers.length !== 1) return null;
  const handler = handlers[0];
  const body = handler.body?.statements;
  const locals = new Map();
  if (!body || body.length < 3 || !body.slice(2, -1).every(node => projectionStatement(node, locals)) ||
      !returnsOnlyContent(body.at(-1), locals)) return null;
  const unchanged = ts.factory.updateFunctionDeclaration(handler, handler.modifiers, handler.asteriskToken, handler.name,
    handler.typeParameters, handler.parameters, handler.type, ts.factory.createBlock(body.slice(0, 2)));
  return printer.printFile(ts.factory.updateSourceFile(file, file.statements.map(node => node === handler ? unchanged : node)));
}

export function isAdapterOutputChange(before, after) {
  const shell = adapterShell(before);
  return shell !== null && shell === adapterShell(after);
}
