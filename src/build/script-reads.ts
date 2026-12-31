import {
  isAssignmentOperator,
  isFunctionLikeDeclaration,
  isArrayLiteralExpression,
  isArrowFunction,
  isBinaryExpression,
  isBindingElement,
  isCallExpression,
  isClassDeclaration,
  isClassExpression,
  isConditionalExpression,
  isElementAccessExpression,
  isExportSpecifier,
  isExpressionStatement,
  isFunctionDeclaration,
  isFunctionExpression,
  isIdentifier,
  isMethodDeclaration,
  isNewExpression,
  isNumericLiteral,
  isObjectBindingPattern,
  isObjectLiteralExpression,
  isParenthesizedExpression,
  isPostfixUnaryExpression,
  isPrefixUnaryExpression,
  isPropertyAccessExpression,
  isPropertyAssignment,
  isReturnStatement,
  isShorthandPropertyAssignment,
  isSpreadAssignment,
  isSpreadElement,
  isStringLiteral,
  isTemplateSpan,
  isVariableDeclaration,
  isVariableStatement,
  type Node,
  SyntaxKind,
  type SourceFile,
  type Statement,
  topLevelNames,
} from "../compiler/ts/nodes.ts";
import { variantSuffix } from "../compiler/plugin.ts";
import { keyOf } from "../render/changed.ts";
import type { Reading } from "../render/readings.ts";
import { isBare, type LoadChange, loadChanges } from "./load-changes.ts";

export interface Script {
  changes(): readonly LoadChange[];
  declares(key: string): boolean;
  readings(key: string): readonly Reading[];
  reads(key: string): readonly (Reading & { file: string })[];
}

const givesPlain = /^(?:String|Number|Boolean|BigInt|parseInt|parseFloat|isNaN|isFinite|encodeURI|encodeURIComponent|decodeURI|decodeURIComponent|JSON\.stringify|Object\.keys|(?:Math|Number)\.\w+|Array\.isArray)$/;
const givesCopy = /^(?:structuredClone|Object\.(?:values|entries|fromEntries)|Array\.(?:from|of)|new (?:Set|Map|Date|Array))$/;
const callsAtOnce = new Set(["map", "filter", "some", "every", "find", "findIndex", "findLast", "findLastIndex", "reduce", "reduceRight", "flatMap", "sort", "toSorted", "replace", "replaceAll"]);

const givesItself = new Set(["sort", "reverse", "fill", "copyWithin", "add", "set", "valueOf"]);

const adds = new Set(["push", "unshift", "add", "set", "delete", "clear"]);

const isFunction = (node: Node): boolean => isFunctionLikeDeclaration(node) || isArrowFunction(node) || isFunctionExpression(node);
const isAsync = (node: Node): boolean => (node as { modifiers?: readonly Node[] }).modifiers?.some(({ kind }) => kind === SyntaxKind.AsyncKeyword) === true || (node as { asteriskToken?: Node }).asteriskToken !== undefined;

function isNameOnly(node: Node): boolean {
  const { parent } = node;
  if (isPropertyAccessExpression(parent)) return parent.name === node;
  if (isShorthandPropertyAssignment(parent)) return false;
  if (isBindingElement(parent)) return parent.initializer !== node;
  return (parent as { name?: Node }).name === node || (parent as { label?: Node }).label === node;
}

interface Local {
  key: string;
  body?: Node;
}

export function readScript(tree: SourceFile, declared: (file: string) => readonly string[]): Script {
  const locals = new Map<string, Local>();
  const keys = new Map<string, string>();
  const files = new Map<Node, string>();
  let file = "";
  for (const statement of tree.statements) {
    for (const [, path] of tree.text.slice(statement.pos, statement.getStart()).matchAll(/^\/\/ (.+)$/gm)) file = (path as string).replace(variantSuffix, "");
    files.set(statement, file);
    const names = isFunctionDeclaration(statement) || isClassDeclaration(statement) ? [statement.name?.text ?? ""] : isVariableStatement(statement) ? topLevelNames(statement) : [];
    const own = names.length === 0 || file === "" ? [] : declared(file);
    for (const local of names) {
      const name = own.includes(local) ? local : local.replace(/\d+$/, "");
      if (!own.includes(name)) continue;
      const key = keyOf({ file, name });
      locals.set(local, { key });
      keys.set(key, local);
    }
    if (isFunctionDeclaration(statement) && statement.name !== undefined) locals.set(statement.name.text, { key: locals.get(statement.name.text)?.key ?? "", body: statement });
    if (!isVariableStatement(statement)) continue;
    for (const { name, initializer } of statement.declarationList.declarations) {
      if (isIdentifier(name) && initializer !== undefined && (isArrowFunction(initializer) || isFunctionExpression(initializer))) locals.set(name.text, { key: locals.get(name.text)?.key ?? "", body: initializer });
    }
  }

  const uses = new Map<string, Node[]>();
  const methods = new Map<string, Node[]>();
  const note = (all: Map<string, Node[]>, name: string, node: Node): void => void all.set(name, [...(all.get(name) ?? []), node]);
  const visit = (node: Node): undefined => {
    if (isIdentifier(node) && locals.has(node.text) && !isNameOnly(node)) note(uses, node.text, node);
    const { name } = node as { name?: Node };
    if (name !== undefined && isIdentifier(name)) {
      const value = isMethodDeclaration(node) ? node : (node as { initializer?: Node }).initializer;
      if (value !== undefined && isFunction(value) && !isVariableDeclaration(node)) note(methods, name.text, value);
    }
    node.forEachChild(visit);
    return undefined;
  };
  visit(tree);

  const keepsNothing = (name: string): boolean =>
    (methods.get(name) ?? []).every((method) => {
      let isClean = !isAsync(method);
      const look = (node: Node): undefined => {
        if (isFunction(node) || isClassExpression(node)) isClean = false;
        if (node.kind === SyntaxKind.ThisKeyword && !(isPropertyAccessExpression(node.parent) && !isCallExpression(node.parent.parent))) isClean = false;
        if (isClean) node.forEachChild(look);
        return undefined;
      };
      method.forEachChild(look);
      return isClean;
    });

  const isOf = (language: RegExp, call: Node): boolean => {
    const text = (call as unknown as { expression: Node }).expression.getText();
    return language.test(`${isNewExpression(call) ? "new " : ""}${text}`) && !locals.has(text.replace(/\..*$/, ""));
  };
  const isCleanCall = (call: Node, node: Node): boolean => {
    const { expression, arguments: given = [] } = call as unknown as { expression: Node; arguments?: readonly Node[] };
    if (expression !== node) return isOf(givesCopy, call);
    return isPropertyAccessExpression(node) && isIdentifier(node.name) && keepsNothing(node.name.text) && (callsAtOnce.has(node.name.text) || !given.some(isFunction));
  };
  const isPlainOperator = (kind: SyntaxKind): boolean => ![SyntaxKind.BarBarToken, SyntaxKind.AmpersandAmpersandToken, SyntaxKind.QuestionQuestionToken, SyntaxKind.CommaToken].includes(kind);
  const passesOn = (node: Node): boolean =>
    [isPropertyAccessExpression, isElementAccessExpression, isParenthesizedExpression, isArrayLiteralExpression, isObjectLiteralExpression, isPropertyAssignment, isShorthandPropertyAssignment, isSpreadElement, isSpreadAssignment, isConditionalExpression, isBinaryExpression, isReturnStatement].some((is) => is(node)) || node.kind === SyntaxKind.Block;

  const copies = (parent: Node, node: Node): boolean => {
    if (isSpreadElement(parent) || isSpreadAssignment(parent)) return true;
    if (!isCallExpression(parent) && !isNewExpression(parent)) return false;
    return parent.expression === node ? isPropertyAccessExpression(node) && !givesItself.has(node.name.text) && !methods.has(node.name.text) : isOf(givesCopy, parent);
  };

  type When = { at: readonly string[]; isHanded: boolean; isCopied: boolean; isDone: boolean } | undefined;
  const asked = new Set<string>();
  type Calls = ReadonlyMap<Node, Node>;

  const whenOf = (from: Node, calls: Calls = new Map()): When => {
    let isHanded = false;
    let isPlain = false;
    let isCopied = false;
    let isDone = false;
    for (let node = from, next = from; ; node = next) {
      const { parent } = node;
      next = parent;
      if (parent === undefined || parent === tree) return undefined;
      if (isVariableDeclaration(parent) && isVariableStatement(parent.parent.parent) && parent.parent.parent.parent === tree) {
        const names = topLevelNames(parent.parent.parent);
        const at = names.flatMap((name) => locals.get(name)?.key || []);
        return at.length === names.length ? { at, isHanded, isCopied, isDone } : undefined;
      }
      const followed = isPlain ? undefined : isVariableDeclaration(parent) && isIdentifier(parent.name) ? { uses: usesIn(parent.name), calls } : parameterOf(parent, node, calls);
      const found = followed === undefined ? undefined : combined(followed.uses.map((use) => whenOf(use, followed.calls)), isHanded, isCopied, isDone);
      if (found !== undefined) return found;
      if (isFunction(parent)) {
        if (isAsync(parent)) return undefined;
        const into = calls.get(parent);
        if (into !== undefined) {
          next = into;
          continue;
        }
        const call = parent.parent;
        if (!(isCallExpression(call) && call.expression !== parent && isPropertyAccessExpression(call.expression) && callsAtOnce.has(call.expression.name.text) && !methods.has(call.expression.name.text))) return combined(calledFrom(parent), isHanded, isCopied, isDone);
        next = call;
      } else if (isClassDeclaration(parent) || isClassExpression(parent)) return undefined;
      else if (isBinaryExpression(parent) && isAssignmentOperator(parent.operatorToken.kind)) return undefined;
      else if ((isBinaryExpression(parent) && isPlainOperator(parent.operatorToken.kind)) || isTemplateSpan(parent) || isPrefixUnaryExpression(parent) || ((isCallExpression(parent) || isNewExpression(parent)) && parent.expression !== node && isOf(givesPlain, parent))) {
        isPlain = true;
        isDone ||= !isHanded;
      }
      else if (!isPlain && !(isCallExpression(parent) || isNewExpression(parent) ? isCleanCall(parent, node) : passesOn(parent))) isHanded = true;
      if (!isHanded && copies(parent, node)) isCopied = true;
    }
  };
  const usesIn = (name: Node): readonly Node[] => {
    let scope = name.parent;
    while (scope.parent !== undefined && !isFunction(scope)) scope = scope.parent;
    const found: Node[] = [];
    const look = (node: Node): undefined => {
      if (isIdentifier(node) && node !== name && node.text === name.getText() && !(isPropertyAccessExpression(node.parent) && node.parent.name === node)) found.push(node);
      node.forEachChild(look);
      return undefined;
    };
    scope.forEachChild(look);
    return found;
  };
  const parameterOf = (call: Node, given: Node, calls: Calls): { uses: readonly Node[]; calls: Calls } | undefined => {
    if (!isCallExpression(call) || call.expression === given) return undefined;
    let callee: Node = call.expression;
    while (isParenthesizedExpression(callee)) callee = callee.expression;
    const body = isIdentifier(callee) ? locals.get(callee.text)?.body : isFunction(callee) ? callee : undefined;
    if (body === undefined || isAsync(body) || calls.has(body) || call.arguments.some(isSpreadElement)) return undefined;
    const parameter = (body as unknown as { parameters: readonly { name: Node; dotDotDotToken?: Node }[] }).parameters[call.arguments.indexOf(given as (typeof call.arguments)[number])];
    if (parameter === undefined || parameter.dotDotDotToken !== undefined || /\barguments\b/.test(body.getText())) return undefined;
    const names = isIdentifier(parameter.name) ? [parameter.name] : isObjectBindingPattern(parameter.name) ? parameter.name.elements.map(({ name }) => name) : [];
    if (names.length === 0 || !names.every((name) => name !== undefined && isIdentifier(name))) return undefined;
    return { uses: names.flatMap((name) => usesIn(name as Node)), calls: new Map([...calls, [body, call]]) };
  };
  const combined = (all: readonly When[], isHanded: boolean, isCopied: boolean, isDone: boolean): When => (all.length === 0 || all.includes(undefined) ? undefined : { at: all.flatMap((one) => one?.at ?? []), isHanded: isHanded || all.some((one) => one?.isHanded === true), isCopied: isCopied || all.every((one) => one?.isCopied === true), isDone: isDone || all.every((one) => one?.isDone === true) });
  const calledFrom = (body: Node): readonly When[] => {
    const [name] = [...locals].find(([, local]) => local.body === body) ?? [];
    if (name === undefined || asked.has(name)) return [undefined];
    asked.add(name);
    const found = (uses.get(name) ?? []).map((use): When => (isCallExpression(use.parent) && use.parent.expression === use ? whenOf(use.parent) : undefined));
    asked.delete(name);
    return found;
  };

  const pathsOf = (use: Node): readonly (readonly string[])[] => {
    const path: string[] = [];
    let node = use;
    for (;;) {
      const { parent } = node;
      if (isParenthesizedExpression(parent)) node = parent;
      else if (isPropertyAccessExpression(parent) && parent.expression === node && isIdentifier(parent.name)) path.push(parent.name.text);
      else if (isElementAccessExpression(parent) && parent.expression === node && isStringLiteral(parent.argumentExpression)) path.push(parent.argumentExpression.text);
      else if (isElementAccessExpression(parent) && parent.expression === node && isNumericLiteral(parent.argumentExpression)) path.push(String(Number(parent.argumentExpression.text)));
      else if (isVariableDeclaration(parent) && parent.initializer === node && isObjectBindingPattern(parent.name) && parent.name.elements.every(({ dotDotDotToken, propertyName, name }) => dotDotDotToken === undefined && name !== undefined && isIdentifier(propertyName ?? name))) {
        return parent.name.elements.map(({ propertyName, name }) => [...path, (propertyName ?? name)?.getText() ?? ""]);
      } else return [path];
      node = parent;
    }
  };

  const isMethodOf = (use: Node, path: readonly string[]): boolean => {
    let node = use;
    for (let left = path.length; left > 0; node = node.parent) if (isPropertyAccessExpression(node.parent) || isElementAccessExpression(node.parent)) left -= 1;
    return path.length > 0 && isCallExpression(node.parent) && node.parent.expression === node;
  };

  const writesOnly = (use: Node): "value" | "contents" | undefined => {
    let node = use;
    while ((isPropertyAccessExpression(node.parent) || isElementAccessExpression(node.parent)) && node.parent.expression === node) node = node.parent;
    const { parent } = node;
    if (!isExpressionStatement(parent.parent)) return undefined;
    if (isCallExpression(parent) && isPropertyAccessExpression(node) && node !== use) return adds.has(node.name.text) ? "contents" : undefined;
    if (isBinaryExpression(parent) && parent.left === node && isAssignmentOperator(parent.operatorToken.kind)) return "value";
    return isPostfixUnaryExpression(parent) || (isPrefixUnaryExpression(parent) && [SyntaxKind.PlusPlusToken, SyntaxKind.MinusMinusToken].includes(parent.operator)) ? "value" : undefined;
  };

  const known = new Map<string, readonly Reading[]>();
  const topOf = (use: Node): Node => {
    let node = use;
    while (node.parent !== undefined && node.parent !== tree) node = node.parent;
    return node;
  };
  const readingsAt = (use: Node): readonly Reading[] => {
      if (isExportSpecifier(use.parent)) return [{ path: [] }];
      const written = writesOnly(use);
      if (written !== undefined) return pathsOf(use).map((path) => ({ path: written === "value" ? path : path.slice(0, -1), writes: written }));
      const when = whenOf(use);
      return pathsOf(use).flatMap((path): Reading[] => (when === undefined ? [{ path }] : when.at.map((at) => ({ path, at, ...(when.isHanded ? { isHanded: true } : {}), ...(when.isCopied ? { copied: isMethodOf(use, path) ? path.slice(0, -1) : path } : {}), ...(when.isDone ? { isDone: true } : {}) }))));
  };
  const readingsOf = (local: string): readonly Reading[] => (uses.get(local) ?? []).flatMap(readingsAt);
  let changes: readonly LoadChange[] | undefined;
  return {
    changes: () => (changes ??= loadChanges(tree, { fileAt: (statement) => files.get(statement) ?? "", keyOf: (name) => locals.get(name)?.key || undefined, bodyOf: (name) => locals.get(name)?.body })),
    reads: (key) => (uses.get(keys.get(key) ?? "") ?? []).flatMap((use) => {
      const top = topOf(use);
      return isBare(top as Statement) ? [] : readingsAt(use).map((one) => ({ ...one, file: files.get(top) ?? "" }));
    }),
    declares: (key) => keys.has(key),
    readings(key) {
      const local = keys.get(key);
      if (local === undefined) return [];
      const found = known.get(key) ?? readingsOf(local);
      known.set(key, found);
      return found;
    },
  };
}
