import {
  isTypeReferenceNode,
  isParenthesizedTypeNode,
  isTypeOperatorNode,
  isArrayTypeNode,
  isUnionTypeNode,
  isIntersectionTypeNode,
  isTypeLiteralNode,
  isInterfaceDeclaration,
  isTypeAliasDeclaration,
  isAssignmentOperator,
  isElementAccessExpression,
  isSpreadAssignment,
  type ObjectLiteralElementLike,
  type ArrowFunction,
  type CallExpression,
  type FunctionDeclaration,
  type FunctionExpression,
  getCombinedModifierFlags,
  isArrowFunction,
  isCallExpression,
  isExportAssignment,
  isFunctionDeclaration as isFunctionStatement,
  isFunctionExpression,
  isIdentifier,
  isJsxAttribute as isTsJsxAttribute,
  isJsxSpreadAttribute,
  type BindingElement,
  isBinaryExpression,
  isBlock,
  isConditionalExpression,
  type ParameterDeclaration,
  isJsxElement,
  isJsxFragment,
  isJsxNamespacedName,
  isJsxOpeningElement,
  isJsxSelfClosingElement,
  isParenthesizedExpression,
  isPropertyAccessExpression,
  isPropertySignatureDeclaration,
  isVariableDeclaration,
  type JsxAttribute,
  type JsxElement,
  type JsxFragment,
  type JsxOpeningElement,
  type JsxSelfClosingElement,
  ModifierFlags,
  type Node,
} from "typescript/ast";
import {
  type Identifier,
  isArrayLiteralExpression,
  isAsExpression,
  isBindingElement,
  isBreakStatement,
  isClassDeclaration,
  isClassLikeDeclaration,
  isContinueStatement,
  isDecorator,
  isFunctionLikeDeclaration,
  isNewExpression,
  isTaggedTemplateExpression,
  isEnumDeclaration,
  isModuleDeclaration,
  isExportDeclaration,
  isExportSpecifier,
  isExpressionWithTypeArguments,
  isHeritageClause,
  isImportClause,
  isImportDeclaration,
  isImportSpecifier,
  isImportTypeNode,
  isLiteralTypeNode,
  type ImportSpecifier,
  isJsxExpression,
  isJsxText,
  isLabeledStatement,
  isMethodDeclaration,
  isNamedExports,
  isNamedImports,
  isNamespaceImport,
  isNonNullExpression,
  isNoSubstitutionTemplateLiteral,
  isNumericLiteral,
  isObjectLiteralExpression,
  isParameterDeclaration,
  isPrefixUnaryExpression,
  isPropertyAssignment,
  isReturnStatement,
  isShorthandPropertyAssignment,
  isSatisfiesExpression,
  isStringLiteral,
  isTypeAssertion,
  isTypeNode,
  isVariableStatement,
  type JsxChild,
  type NodeArray,
  type SourceFile,
  type Statement,
  type VariableStatement,
  isArrayBindingPattern,
  isObjectBindingPattern,
  isVariableDeclarationList,
  NodeFlags,
  SyntaxKind,
  type VariableDeclaration,
} from "typescript/ast";

export type {
  ArrowFunction,
  BindingElement,
  CallExpression,
  CaseBlock,
  CaseOrDefaultClause,
  Expression,
  Identifier,
  ImportSpecifier,
  ObjectLiteralExpression,
  PropertyAccessExpression,
  ReturnStatement,
  Statement,
  VariableDeclaration,
  FunctionExpression,
  InterfaceDeclaration,
  JsxAttribute,
  JsxChild,
  JsxElement,
  JsxExpression,
  JsxFragment,
  JsxSelfClosingElement,
  JsxSpreadAttribute,
  Node,
  ObjectBindingPattern,
  ParameterDeclaration,
  SourceFile,
  SwitchStatement,
  TypeNode,
} from "typescript/ast";
export {
  isTaggedTemplateExpression,
  isClassDeclaration,
  isParameterDeclaration,
  isMethodDeclaration,
  isNoSubstitutionTemplateLiteral,
  isTemplateExpression,
  NodeFlags,
  isAssignmentOperator,
  isClassLikeDeclaration,
  isFunctionLikeDeclaration,
  isTypeOfExpression,
  isConditionalExpression,
  isDeleteExpression,
  isExportAssignment,
  isExportDeclaration,
  isForInStatement,
  isForOfStatement,
  isSourceFile,
  isSpreadAssignment,
  isSpreadElement,
  isArrayBindingPattern,
  isArrayLiteralExpression,
  isArrowFunction,
  isAwaitExpression,
  isBinaryExpression,
  isBindingElement,
  isBlock,
  isBreakStatement,
  isCallExpression,
  isCaseBlock,
  isCaseClause,
  isCatchClause,
  isContinueStatement,
  isDefaultClause,
  isElementAccessExpression,
  isEmptyStatement,
  isExpressionStatement,
  isForStatement,
  isIfStatement,
  isStatement,
  isEnumDeclaration,
  isExportSpecifier,
  isLabeledStatement,
  isNewExpression,
  isNonNullExpression,
  isPropertyDeclaration,
  isTryStatement,
  isVoidExpression,
  isFunctionExpression,
  isObjectBindingPattern,
  isObjectLiteralExpression,
  isParenthesizedExpression,
  isSatisfiesExpression,
  isPostfixUnaryExpression,
  isTemplateSpan,
  isNumericLiteral,
  isNamespaceImport,
  isPrefixUnaryExpression,
  isPropertyAccessExpression,
  isPropertyAssignment,
  isReturnStatement,
  isShorthandPropertyAssignment,
  isVariableDeclaration,
  isVariableDeclarationList,
  isVariableStatement,
  isIdentifier,
  isImportDeclaration,
  isInterfaceDeclaration,
  isIntersectionTypeNode,
  isTypeLiteralNode,
  isLiteralTypeNode,
  isParenthesizedTypeNode,
  isPropertySignatureDeclaration,
  isSetAccessorDeclaration,
  isTemplateLiteralTypeNode,
  isTypeAliasDeclaration,
  isTypeReferenceNode,
  isUnionTypeNode,
  SyntaxKind,
  isJsxElement,
  isJsxExpression,
  isJsxFragment,
  isJsxOpeningElement,
  isJsxSelfClosingElement,
  isJsxSpreadAttribute,
  isNamedImports,
  isStringLiteral,
} from "typescript/ast";

export const runes = [
  "$state",
  "$derived",
  "$effect",
  "$client",
  "$ref",
  "$id",
  "$dev",
  "$resource",
  "$context",
  "$use",
  "$store",
] as const;

export type Rune = (typeof runes)[number];

export type ComponentFunction = FunctionDeclaration | ArrowFunction | FunctionExpression;

const runeNames: ReadonlySet<string> = new Set(runes);

let hidden: ReadonlySet<Node> = new Set();

// Runs a stage that must not see some nodes: no walk enters them.
export function hiding<T>(nodes: ReadonlySet<Node>, run: () => T): T {
  const before = hidden;
  hidden = nodes;
  try {
    return run();
  } finally {
    hidden = before;
  }
}

const edits = new WeakMap<SourceFile, number>();

export const edited = (node: Node): void => {
  const tree = node.getSourceFile();
  edits.set(tree, (edits.get(tree) ?? 0) + 1);
};

// Keeps what is found below a node, until the tree is edited or other nodes are hidden from the walk.
export function keeping<From extends Node, T>(find: (root: From) => T): (root: From) => T {
  const kept = new WeakMap<From, { nodes: ReadonlySet<Node>; size: number; edit: number | undefined; found: T }>();
  return (root) => {
    const known = kept.get(root);
    const edit = edits.get(root.getSourceFile());
    if (known?.nodes === hidden && known.size === hidden.size && known.edit === edit) return known.found;
    const found = find(root);
    kept.set(root, { nodes: hidden, size: hidden.size, edit, found });
    return found;
  };
}

function read(node: Node): Node {
  if (Object.hasOwn(node, "kind")) return node;
  const { kind } = node;
  Object.defineProperty(node, "kind", { value: kind, configurable: true });
  if (kind === SyntaxKind.Identifier) Object.defineProperty(node, "text", { value: (node as Identifier).text, configurable: true });
  return node;
}

// A signature of an overloaded function has no body, and is a type like any other.
export const isSignature = (node: Node): boolean => isFunctionStatement(node) && node.body === undefined;

const at = Symbol("at");
type Placed = Node & { [at]?: number };

interface Flat {
  edit: number | undefined;
  nodes: readonly Node[];
  ends: readonly number[];
}

const flats = new WeakMap<SourceFile, Flat>();

function flatten(root: Node, edit: number | undefined): Flat {
  const nodes: Placed[] = [];
  const ends: number[] = [];
  const add = (node: Placed): undefined => {
    if (isSignature(read(node))) return undefined;
    const index = nodes.push(node) - 1;
    node[at] = index;
    node.forEachChild(add);
    ends[index] = nodes.length;
    return undefined;
  };
  add(root);
  return { edit, nodes, ends };
}

function flatOf(root: Placed): Flat {
  const tree = root.getSourceFile();
  const edit = edits.get(tree);
  let flat = flats.get(tree);
  if (flat === undefined || flat.edit !== edit) {
    flat = flatten(tree, edit);
    flats.set(tree, flat);
  }
  const index = root[at];
  return index !== undefined && flat.nodes[index] === root ? flat : flatten(root, edit);
}

export function walk(root: Node, visit: (node: Node) => boolean | undefined): void {
  if (isSignature(root)) return;
  const { nodes, ends } = flatOf(root);
  const start = (root as Placed)[at] ?? 0;
  const end = ends[start] ?? 0;
  for (let index = start; index < end; ) {
    const node = nodes[index] as Node;
    index = (hidden.size > 0 && hidden.has(node)) || visit(node) === false ? (ends[index] as number) : index + 1;
  }
}

const endsWithSemicolon: ReadonlySet<SyntaxKind> = new Set([
  SyntaxKind.VariableStatement,
  SyntaxKind.ExpressionStatement,
  SyntaxKind.ReturnStatement,
  SyntaxKind.ThrowStatement,
  SyntaxKind.BreakStatement,
  SyntaxKind.ContinueStatement,
  SyntaxKind.DebuggerStatement,
  SyntaxKind.ImportDeclaration,
  SyntaxKind.ExportDeclaration,
  SyntaxKind.ExportAssignment,
  SyntaxKind.TypeAliasDeclaration,
]);

function lastStatementOf(statement: Node): Node {
  const { elseStatement, thenStatement, statement: body } = statement as { elseStatement?: Node; thenStatement?: Node; statement?: Node };
  const inner = elseStatement ?? thenStatement ?? (statement.kind === SyntaxKind.DoStatement ? undefined : body);
  return inner === undefined ? statement : lastStatementOf(inner);
}

// The statements that only a line break separates from the next one.
export function openStatements(root: Node): Node[] {
  const { text } = root.getSourceFile();
  const found: Node[] = [];
  walk(root, (node) => {
    const { statements = [] } = node as { statements?: readonly Node[] };
    for (const statement of statements.slice(0, -1).map(lastStatementOf)) if (endsWithSemicolon.has(statement.kind) && text[statement.end - 1] !== ";") found.push(statement);
    return undefined;
  });
  return found;
}

export function isWrapper(node: Node): boolean {
  return (
    isParenthesizedExpression(node) ||
    isNonNullExpression(node) ||
    isAsExpression(node) ||
    isSatisfiesExpression(node) ||
    isTypeAssertion(node)
  );
}

export function unwrapAll(node: Node): Node {
  let inner = node;
  while (isWrapper(inner)) inner = (inner as unknown as { expression: Node }).expression;
  return inner;
}

// The outermost of the parentheses, `!`, `as` and `satisfies` around a node, which change nothing when the page runs.
export function wrapped(node: Node): Node {
  let outer = node;
  while (isWrapper(outer.parent)) outer = outer.parent;
  return outer;
}

// `$use(Name)` as a `const` may hold it: whole, or followed by names of fields, of which `field` is the first.
export function usedOf(value: Node | undefined): { call: CallExpression; field: string | undefined } | undefined {
  let field: string | undefined;
  let node = value === undefined ? undefined : unwrapAll(value);
  while (node !== undefined && isPropertyAccessExpression(node)) {
    field = node.name.text;
    node = unwrapAll(node.expression);
  }
  return node !== undefined && isCallExpression(node) && runeOf(node) === "$use" ? { call: node, field } : undefined;
}

// What holds a call of `$use` and the fields read from it.
export function holderOf(call: Node): Node {
  let outer = wrapped(call);
  while (isPropertyAccessExpression(outer.parent) && outer.parent.expression === outer) outer = wrapped(outer.parent);
  return outer.parent;
}

export function entryOf(entry: Node): { name: Node; value: Node } | undefined {
  if (isPropertyAssignment(entry)) return { name: entry.name, value: entry.initializer };
  return isShorthandPropertyAssignment(entry) ? { name: entry.name, value: entry.name } : undefined;
}

export function unwrap(node: Node): Node {
  let inner = node;
  while (isParenthesizedExpression(inner)) inner = inner.expression;
  return inner;
}

// Whether a function that is not an arrow uses the `this` it is called with, in an arrow inside it too.
export function readsThis(fn: Node): boolean {
  if (isArrowFunction(fn)) return false;
  let found = false;
  walk(fn, (node) => {
    if (found || (node !== fn && !isArrowFunction(node) && (isFunctionLikeDeclaration(node) || isClassLikeDeclaration(node)))) return false;
    if (node.kind === SyntaxKind.ThisKeyword) found = true;
    return undefined;
  });
  return found;
}

export function isJsxElementLike(node: Node): node is JsxElement | JsxSelfClosingElement | JsxFragment {
  return isJsxElement(node) || isJsxSelfClosingElement(node) || isJsxFragment(node);
}

export function isJsxAttribute(node: Node): node is JsxAttribute {
  return isTsJsxAttribute(node);
}

export function givesComponents(tree: SourceFile): boolean {
  let found = false;
  walk(tree, (node) => {
    if (found || isComponentFunction(node, { pageModule: true })) return false;
    if ((isJsxOpeningElement(node) || isJsxSelfClosingElement(node)) && !isHostTag(node)) found = true;
    return undefined;
  });
  return found;
}

export const jsxOpenings = keeping((tree: Node): readonly JsxTagged[] => {
  const found: JsxTagged[] = [];
  walk(tree, (node) => {
    if (isJsxOpeningElement(node) || isJsxSelfClosingElement(node)) found.push(node);
    return undefined;
  });
  return found;
});

export function runeOf(node: Node): Rune | undefined {
  if (!isCallExpression(node)) return undefined;
  const callee = isPropertyAccessExpression(node.expression) ? node.expression.expression : node.expression;
  return isIdentifier(callee) && runeNames.has(callee.text) ? (callee.text as Rune) : undefined;
}

// Whether a node makes its component live: a rune with client code, or an event handler on a tag `onHost` accepts.
export function isLiveSyntax(node: Node, onHost: (opening: JsxTagged) => boolean, imported?: ReadonlySet<string>): boolean {
  const rune = runeOf(node);
  if (rune === "$state" || rune === "$effect" || rune === "$client" || rune === "$resource") return true;
  if (!isTsJsxAttribute(node) || !isHandlerName(jsxAttributeName(node))) return false;
  return onHost(node.parent.parent as JsxTagged) ? handlerAt(attributeValue(node)) === undefined : handlerIn(node, imported).written;
}

export const isHandlerName = (name: string): boolean => /^on/i.test(name);

export const isHandlerProp = (name: string): boolean => /^on[A-Z]/.test(name);

export function attributeValue({ initializer }: JsxAttribute): Node | undefined {
  return initializer !== undefined && isJsxExpression(initializer) ? initializer.expression : initializer;
}

const isFunctionValue = (node: Node | undefined): boolean => node !== undefined && (isArrowFunction(unwrapAll(node)) || isFunctionExpression(unwrapAll(node)));

// What declares each name in a list of parameters or in a block, the first where there are two.
const declaredBy = keeping((scope: Node): ReadonlyMap<string, Node> => {
  const found = new Map<string, Node>();
  const add = (name: string | undefined, holder: Node): void => {
    if (name !== undefined && !found.has(name)) found.set(name, holder);
  };
  const addAll = (holders: Iterable<ParameterDeclaration | VariableDeclaration>): void => {
    for (const holder of holders) for (const { text } of declaredNames(holder.name)) add(text, holder);
  };
  if (isFunctionLikeDeclaration(scope)) addAll(scope.parameters);
  if (isBlock(scope)) for (const statement of scope.statements) {
    if (isFunctionDeclaration(statement)) add(statement.name?.text, statement);
    else if (isVariableStatement(statement)) addAll(statement.declarationList.declarations);
  }
  return found;
});

export function declarationAround(id: Identifier): Node | undefined {
  for (let current: Node = id; current.parent !== undefined; current = current.parent) {
    const { parent } = current;
    if (!isFunctionLikeDeclaration(parent) && !isBlock(parent)) continue;
    const found = declaredBy(parent).get(id.text);
    if (found !== undefined && !(found === current && isParameterDeclaration(found))) return found;
  }
  return undefined;
}

function propsParameter(id: Identifier): ParameterDeclaration | undefined {
  const found = declarationAround(id);
  return found !== undefined && isParameterDeclaration(found) && isComponentFunction(found.parent, { pageModule: true }) && found.parent.parameters[0] === found ? found : undefined;
}

export const keyOfElement = ({ propertyName, name }: BindingElement): string | undefined => {
  const key = propertyName ?? name;
  return key !== undefined && (isIdentifier(key) || isStringLiteral(key)) ? key.text : undefined;
};

// Under which name a spread hands a prop on. What a given element has of its own travels as `title/render`, which no attribute can be called, where `render` is the prop that holds the element.
export interface Renaming {
  from?: string;
  to?: string;
  // Leaves out what belongs to a given element.
  plain?: true;
}

export const ownName = (name: string, prop: string): string => `${name}/${prop}`;

export const isOwnName = (name: string): boolean => name.includes("/");

export const partsOf = (name: string): readonly [string, ...string[]] => name.split("/") as [string, ...string[]];

export function depthOf(name: string): number {
  let depth = 1;
  for (let at = name.indexOf("/"); at !== -1; at = name.indexOf("/", at + 1)) depth += 1;
  return depth;
}

export function renamed(name: string, by: Renaming | undefined): string | undefined {
  if (by === undefined) return name;
  if (by.plain === true) return isOwnName(name) ? undefined : name;
  const end = by.from === undefined ? "" : `/${by.from}`;
  if (!name.endsWith(end)) return undefined;
  const base = name.slice(0, name.length - end.length);
  return by.to === undefined ? base : ownName(base, by.to);
}

export const sourceName = (name: string, { from, to, plain }: Renaming = {}): string | undefined => (plain === true ? renamed(name, { plain }) : renamed(name, { ...(to !== undefined && { from: to }), ...(from !== undefined && { to: from }) }));

export interface PropsBase {
  name: string;
  except: readonly string[];
  of: Node;
  rename?: Renaming;
}

export interface SlotUse {
  label: string;
  // The value of `of`.
  value: Node;
  // The prop that gives it the element, and the object that holds the attributes of that element.
  prop: string | undefined;
  base: string | undefined;
  // The element for where the prop is not given.
  spare?: Node | undefined;
}

// Nodes that no source file holds, which have no type of their own.
export const madeNodes = new WeakSet<Node>();

export const slotUses = new WeakMap<Node, SlotUse>();
// The attributes of each element that stands for a prop that is not given, by the component and the prop.
export const spares = new WeakMap<Node, Map<string, readonly Node[][]>>();
// The same attributes by the spread that brings what the element has.
export const spareAt = new WeakMap<Node, readonly Node[]>();
export const groups = new WeakMap<Node, PropsBase>();
// The new names of what an object holds that is spread on a given element.
export const renamings = new WeakMap<Node, Renaming>();
// The tag that stands for a given element, with that element where the attributes stay with it.
export const elementTags = new WeakMap<Node, { whole: Node; attributes: readonly Node[]; given?: true }>();

const isPlainPlace = ({ parent }: Node): boolean => {
  const opening = isJsxSpreadAttribute(parent) ? (parent.parent.parent as JsxTagged) : undefined;
  return opening !== undefined && (slotUses.has(opening) || isHostTag(opening));
};

// The object a name stands for that holds props: all of them, or with a rest element all but `except`.
export function propsBase(given: Node): PropsBase | undefined {
  const known = groups.get(given);
  if (known !== undefined) return known;
  const found = baseOf(given);
  return found !== undefined && isPlainPlace(given) ? { ...found, rename: { plain: true } } : found;
}

function baseOf(given: Node): PropsBase | undefined {
  const node = unwrapAll(given);
  if (!isIdentifier(node)) return undefined;
  const parameter = propsParameter(node);
  if (parameter === undefined) return undefined;
  if (isIdentifier(parameter.name)) return { name: node.text, except: [], of: parameter.parent };
  if (!isObjectBindingPattern(parameter.name)) return undefined;
  const rest = parameter.name.elements.find(({ dotDotDotToken }) => dotDotDotToken !== undefined);
  if (rest?.name === undefined || !isIdentifier(rest.name) || rest.name.text !== node.text) return undefined;
  return { name: node.text, except: parameter.name.elements.flatMap((element) => (element === rest ? [] : (keyOfElement(element) ?? []))), of: parameter.parent };
}

// The object that holds what a component is given beside this prop.
export function restOf(prop: Node): { name: string; of: Node } | undefined {
  if (isPropertyAccessExpression(prop)) return baseOf(prop.expression);
  const parameter = isIdentifier(prop) ? propsParameter(prop) : undefined;
  if (parameter === undefined || !isObjectBindingPattern(parameter.name)) return undefined;
  const rest = parameter.name.elements.find(({ dotDotDotToken }) => dotDotDotToken !== undefined);
  return rest?.name !== undefined && isIdentifier(rest.name) ? { name: rest.name.text, of: parameter.parent } : undefined;
}

export function propAt(given: Node | undefined): string | undefined {
  if (given === undefined) return undefined;
  const node = unwrapAll(given);
  if (isPropertyAccessExpression(node)) {
    const base = propsBase(node.expression);
    return base === undefined || base.except.includes(node.name.text) ? undefined : node.name.text;
  }
  const pattern = isIdentifier(node) ? propsParameter(node)?.name : undefined;
  if (pattern === undefined || !isIdentifier(node) || !isObjectBindingPattern(pattern)) return undefined;
  const element = pattern.elements.find(({ name, dotDotDotToken }) => dotDotDotToken === undefined && name !== undefined && isIdentifier(name) && name.text === node.text);
  return element === undefined ? undefined : keyOfElement(element);
}

// The prop of `open === undefined`, where the name is one side of the test.
export function absenceTest(id: Identifier): string | undefined {
  let node: Node = isPropertyAccessExpression(id.parent) && id.parent.expression === id && propAt(id.parent) !== undefined ? id.parent : id;
  const prop = propAt(node);
  if (prop === undefined) return undefined;
  while (isWrapper(node.parent)) node = node.parent;
  const { parent } = node;
  if (!isBinaryExpression(parent) || ![SyntaxKind.EqualsEqualsEqualsToken, SyntaxKind.ExclamationEqualsEqualsToken].includes(parent.operatorToken.kind)) return undefined;
  const other = unwrapAll(parent.left === node ? parent.right : parent.left);
  return isIdentifier(other) && other.text === "undefined" ? prop : undefined;
}

// The prop a value stands for alone and with no default, so that it is absent where a use gives none.
export function optionalPropAt(given: Node | undefined): string | undefined {
  const prop = propAt(given);
  if (prop === undefined || given === undefined) return undefined;
  const node = unwrapAll(given);
  const pattern = isIdentifier(node) ? propsParameter(node)?.name : undefined;
  const element = pattern !== undefined && isObjectBindingPattern(pattern) ? pattern.elements.find((entry) => keyOfElement(entry) === prop) : undefined;
  return element?.initializer === undefined ? prop : undefined;
}

// The prop of `children(value)`, or of a call of any other that is no handler.
export function calledProp(node: Node | undefined): string | undefined {
  if (node === undefined || !isCallExpression(node)) return undefined;
  const prop = propAt(node.expression);
  return prop === undefined || isHandlerProp(prop) ? undefined : prop;
}

export function handlerAt(given: Node | undefined): string | undefined {
  const prop = propAt(given);
  return prop !== undefined && isHandlerProp(prop) ? prop : undefined;
}

const isNoFunction = (node: Node, value: Node | undefined): boolean =>
  (isBinaryExpression(node) && !isAssignmentOperator(node.operatorToken.kind)) || isPrefixUnaryExpression(node) || isStringLiteral(node) || isNumericLiteral(node) || node.kind === SyntaxKind.TrueKeyword || (value !== undefined && ["$state", "$derived"].includes(runeOf(unwrap(value)) ?? ""));

export function exportedFunctions(tree: SourceFile): ReadonlySet<string> {
  return new Set([...ownExports(tree)].flatMap(([name, target]) => {
    const value = typeof target === "string" ? constantsOf(tree).get(target) : target;
    const found = value === undefined ? undefined : declaredAs(value);
    return declaresFunction(found, new Set()) ? [name] : [];
  }));
}

export const isFunctionDeclaration = (node: Node): node is FunctionDeclaration => isFunctionStatement(node) && !isSignature(node);


// The handlers an `on*` attribute of a component may give: functions written in the component or the module, imports that `imported` names as functions, and props of its own. `unknown` holds the other names of the module. Beside a value, what a prop holds is told by what the parents pass.
export function handlerIn(attribute: JsxAttribute, imported: ReadonlySet<string> | undefined): HandlerSource {
  return isHandlerProp(jsxAttributeName(attribute)) ? functionIn(attributeValue(attribute), imported, handlerAt) : { written: false, props: [], functions: [], unknown: [], isValue: false, rest: [] };
}

const constantsOf = keeping((tree: SourceFile): ReadonlyMap<string, Node> => {
  const functions = tree.statements.flatMap((statement): [string, Node][] => (isFunctionDeclaration(statement) && statement.name !== undefined ? [[statement.name.text, statement]] : []));
  return new Map([...functions, ...moduleConstants(tree).flatMap(({ name, declaration, value }): [string, Node][] => ((declaration.parent.flags & NodeFlags.Const) !== 0 ? [[name, unfrozen(value)]] : []))]);
});

function unfrozen(value: Node): Node {
  const node = unwrapAll(value);
  const [object, ...more] = isCallExpression(node) && /^Object\s*\.\s*freeze$/.test(node.expression.getText()) ? node.arguments : [];
  return object === undefined || more.length > 0 ? node : unwrapAll(object);
}

// The two sides of a value that a condition chooses, or that has a fallback.
export function sidesOf(value: Node): readonly Node[] {
  const node = unwrapAll(value);
  if (isConditionalExpression(node)) return [node.whenTrue, node.whenFalse];
  return isBinaryExpression(node) && [SyntaxKind.BarBarToken, SyntaxKind.QuestionQuestionToken].includes(node.operatorToken.kind) ? [node.left, node.right] : [];
}

const isUndefined = (node: Node): boolean => isIdentifier(node) && node.text === "undefined";

// Whether what is declared is a function on each side, of the module or an import that `imported` names as one.
function declaresFunction(found: ReturnType<typeof declaredAs>, imported?: ReadonlySet<string>): boolean {
  if (found === undefined) return false;
  if ("path" in found) return imported?.has(found.path) === true;
  if (isFunctionLikeDeclaration(found.node)) return true;
  const sides = sidesOf(found.node).map(unwrapAll).filter((side) => !isUndefined(side));
  const isOne = (side: Node): boolean => declaresFunction(declaredAs(side), imported);
  return imported === undefined ? sides.some(isOne) : sides.length > 0 && sides.every(isOne);
}

// The imports that a value of the module may be, on either side of a condition.
function importsOn(value: Node): string[] {
  return sidesOf(value).flatMap((side) => {
    const found = declaredAs(side);
    return found === undefined ? [] : "path" in found ? [found.path] : importsOn(found.node);
  });
}

export interface NamedFunction {
  base: string;
  keys: readonly string[];
}

// The members of module objects that a name may stand for, each from the name that it starts at.
export function membersNamed(given: Node, seen: ReadonlySet<Node> = new Set()): NamedFunction[] {
  const node = unwrapAll(given);
  const keys: string[] = [];
  let base = node;
  while (isPropertyAccessExpression(base)) {
    keys.unshift(base.name.text);
    base = unwrapAll(base.expression);
  }
  if (seen.has(node)) return [];
  const further = (next: Node): NamedFunction[] => membersNamed(next, new Set([...seen, node]));
  if (!isIdentifier(base)) return sidesOf(node).flatMap(further);
  if (declarationAround(base) !== undefined) return [];
  const value = constantsOf(node.getSourceFile()).get(base.text);
  if (value !== undefined && (isIdentifier(value) || isPropertyAccessExpression(value) || sidesOf(value).length > 0)) return further(value).map((found) => ({ base: found.base, keys: [...found.keys, ...keys] }));
  return keys.length === 0 ? [] : [{ base: base.text, keys }];
}

// Whether a value is an object of the module, or one written in place, that has a function by a name.
export function holdsFunctions(value: Node): boolean {
  const found = declaredAs(value);
  if (found === undefined || !("node" in found) || !isObjectLiteralExpression(found.node)) return false;
  return found.node.properties.map(keyIn).some((key) => {
    const member = key === undefined ? undefined : memberIn(found.node, key);
    if (member === undefined) return false;
    const { written, unknown } = functionIn(member, undefined);
    return written || unknown.length > 0;
  });
}

// The object literals of a module that hold a function which another module or a component names, with those inside them.
export function objectsNamed(tree: SourceFile, bases: ReadonlySet<string>): ReadonlySet<Node> {
  const found = new Set<Node>();
  const visit = (object: Node, depth: number): boolean => {
    if (!isObjectLiteralExpression(object) || depth > 4) return false;
    let holds = found.has(object);
    for (const key of object.properties.map(keyIn)) {
      const member = key === undefined ? undefined : memberIn(object, key);
      const value = member === undefined ? undefined : declaredAs(member);
      if (value !== undefined && ("path" in value || isFunctionLikeDeclaration(value.node) || visit(value.node, depth + 1))) holds = true;
    }
    if (holds) found.add(object);
    return holds;
  };
  for (const target of [...ownExports(tree).values(), ...bases]) {
    const object = typeof target === "string" ? constantsOf(tree).get(aliasedName(tree, target) ?? target) : unfrozen(target);
    if (object !== undefined) visit(object, 0);
  }
  return found;
}

export const keyIn = (entry: ObjectLiteralElementLike): string | undefined => (!isSpreadAssignment(entry) && entry.name !== undefined && (isIdentifier(entry.name) || isStringLiteral(entry.name)) ? entry.name.text : undefined);

function memberIn(object: Node, name: string): Node | undefined {
  if (!isObjectLiteralExpression(object)) return undefined;
  const entry = object.properties.findLast((one) => [undefined, name].includes(keyIn(one)));
  if (entry === undefined || keyIn(entry) === undefined) return undefined;
  return isPropertyAssignment(entry) ? entry.initializer : isMethodDeclaration(entry) ? entry : isShorthandPropertyAssignment(entry) ? entry.name : undefined;
}

// What a name, or a member of what it names, is declared as: the node, or the path of an import such as `library.formats.upper`.
export function declaredAs(given: Node, seen: ReadonlySet<Node> = new Set()): { node: Node } | { path: string } | undefined {
  const node = unwrapAll(given);
  if (seen.has(node)) return undefined;
  const further = (next: Node): ReturnType<typeof declaredAs> => declaredAs(next, new Set([...seen, node]));
  if (isPropertyAccessExpression(node)) {
    const object = further(node.expression);
    if (object === undefined) return undefined;
    if ("path" in object) return { path: `${object.path}.${node.name.text}` };
    const member = memberIn(object.node, node.name.text);
    return member === undefined ? undefined : further(member);
  }
  if (!isIdentifier(node)) return { node: unfrozen(node) };
  const declaration = declarationAround(node);
  if (declaration === undefined) {
    const tree = node.getSourceFile();
    const constant = constantsOf(tree).get(node.text);
    if (constant !== undefined) return isIdentifier(constant) || isPropertyAccessExpression(constant) ? further(constant) : { node: constant };
    return importsAt(tree, [`${node.text}.*`]).length > 0 ? { path: node.text } : undefined;
  }
  if (isFunctionDeclaration(declaration)) return { node: declaration };
  // The browser has no copy of another constant that a component makes.
  return isVariableDeclaration(declaration) && isFunctionValue(declaration.initializer) ? { node: unwrapAll(declaration.initializer as Node) } : undefined;
}

// The imports that these paths start at, each with the rest of its path in the name.
export function importsAt(tree: SourceFile, paths: readonly string[]): NamedImport[] {
  if (paths.length === 0) return [];
  const [named, spaces] = [valueImports(tree), namespaceImports(tree)];
  return paths.flatMap((path): NamedImport[] => {
    const [head = "", ...rest] = path.split(".");
    const found = named.find(({ local }) => local === head);
    if (found !== undefined) return [{ local: path, specifier: found.specifier, name: [found.name, ...rest].join(".") }];
    const space = rest.length === 0 ? undefined : spaces.find(({ local }) => local === head);
    return space === undefined ? [] : [{ local: path, specifier: space.specifier, name: rest.join(".") }];
  });
}

// The functions in the exported objects of a module by their paths, and the imports that others of their members are.
export function exportedMembers(tree: SourceFile): ReadonlyMap<string, { paths: readonly string[]; imports: readonly NamedImport[] }> {
  const found = new Map<string, { paths: readonly string[]; imports: readonly NamedImport[] }>();
  for (const [name, target] of ownExports(tree)) {
    const local = typeof target === "string" ? aliasedName(tree, target) : undefined;
    const object = typeof target === "string" ? constantsOf(tree).get(local ?? target) : unfrozen(target);
    if (object === undefined || !isObjectLiteralExpression(object)) continue;
    const functions: string[] = [];
    const imports: NamedImport[] = [];
    const visit = (literal: Node, path: string, depth: number): void => {
      if (!isObjectLiteralExpression(literal) || depth > 4) return;
      for (const key of literal.properties.map(keyIn)) {
        const member = key === undefined ? undefined : memberIn(literal, key);
        const value = member === undefined ? undefined : declaredAs(member);
        if (value === undefined) continue;
        if ("path" in value) imports.push(...importsAt(tree, [value.path]).map((entry) => ({ ...entry, local: `${path}${key}` })));
        else if (isFunctionLikeDeclaration(value.node)) functions.push(`${path}${key}`);
        else visit(value.node, `${path}${key}.`, depth + 1);
      }
    };
    visit(object, "", 0);
    if (functions.length + imports.length > 0) found.set(name, { paths: functions, imports });
  }
  return found;
}

// Whether JSON may not hold the value, as far as its form tells.
export function mayBeUntold(value: Node): boolean {
  if (isFunctionValue(value) || isJsxElementLike(unwrapAll(value))) return false;
  let found = false;
  walk(value, (node) => {
    found ||= mayBeFunction(node) || isNewExpression(node) || node.kind === SyntaxKind.RegularExpressionLiteral;
    return found ? false : undefined;
  });
  return found;
}

// Whether a part of a value that is not known for a function could be one, as far as its form tells.
export const mayBeFunction = (node: Node): boolean => (isIdentifier(node) ? node.text !== "undefined" : isPropertyAccessExpression(node) || isElementAccessExpression(node) || isCallExpression(node));

const isTypeName = (node: Node, name: string): boolean => isTypeReferenceNode(node) && isIdentifier(node.typeName) && node.typeName.text === name && (node.typeArguments?.length ?? 0) === 0;

// The props whose type is a type parameter of the component, or an array of one: each use says what they hold.
export function genericProps(fn: ComponentFunction): readonly string[] {
  const type = fn.parameters[0]?.type;
  if (type === undefined || fn.typeParameters === undefined) return [];
  const isGeneric = (given: Node, names: readonly string[]): boolean => {
    let node = given;
    while (isParenthesizedTypeNode(node) || isTypeOperatorNode(node)) node = node.type;
    if (isArrayTypeNode(node)) return isGeneric(node.elementType, names) && !isUnionTypeNode(node.elementType);
    if (isUnionTypeNode(node)) return node.types.some((part) => isGeneric(part, names)) && node.types.every((part) => isGeneric(part, names) || part.kind === SyntaxKind.UndefinedKeyword || part.getText() === "null");
    return names.some((name) => isTypeName(node, name));
  };
  const inside = (node: Node, names: readonly string[]): readonly string[] => {
    if (isIntersectionTypeNode(node)) return node.types.flatMap((part) => inside(part, names));
    if (isTypeLiteralNode(node) || isInterfaceDeclaration(node)) {
      return node.members.flatMap((member) => (isPropertySignatureDeclaration(member) && member.type !== undefined && (isIdentifier(member.name) || isStringLiteral(member.name)) && isGeneric(member.type, names) ? [member.name.text] : []));
    }
    if (!isTypeReferenceNode(node) || !isIdentifier(node.typeName)) return [];
    const { text } = node.typeName;
    const declared = fn.getSourceFile().statements.find((statement) => (isInterfaceDeclaration(statement) || isTypeAliasDeclaration(statement)) && statement.name.text === text);
    if (declared === undefined || !(isInterfaceDeclaration(declared) || isTypeAliasDeclaration(declared))) return [];
    const given = (declared.typeParameters ?? []).flatMap(({ name }, index) => {
      const argument = node.typeArguments?.[index];
      return argument !== undefined && names.some((own) => isTypeName(argument, own)) ? [name.text] : [];
    });
    return given.length === 0 ? [] : inside(isTypeAliasDeclaration(declared) ? declared.type : declared, given);
  };
  return inside(type, fn.typeParameters.map(({ name }) => name.text));
}

export interface HandlerSource {
  written: boolean;
  props: readonly string[];
  functions: readonly Node[];
  // The paths of imports that may be functions.
  unknown: readonly string[];
  isValue: boolean;
  // The parts of the value that are none of these.
  rest: readonly Node[];
}

// What a value that may be a function is made of, whatever the name it is given under.
export function functionIn(value: Node | undefined, imported: ReadonlySet<string> | undefined, propOf: (node: Node) => string | undefined = propAt): HandlerSource {
  const unknown: string[] = [];
  const props: string[] = [];
  const functions: Node[] = [];
  const rest: Node[] = [];
  let isValue = false;
  const visit = (given: Node): void => {
    const node = unwrapAll(given);
    if (isConditionalExpression(node)) [node.whenTrue, node.whenFalse].forEach(visit);
    else if (isBinaryExpression(node) && [SyntaxKind.AmpersandAmpersandToken, SyntaxKind.CommaToken].includes(node.operatorToken.kind)) visit(node.right);
    else if (isBinaryExpression(node) && [SyntaxKind.BarBarToken, SyntaxKind.QuestionQuestionToken].includes(node.operatorToken.kind)) [node.left, node.right].forEach(visit);
    else if (isFunctionValue(node)) functions.push(node);
    else {
      const owner = isPropertyAccessExpression(node) && node.name.text === "refresh" ? node.expression : node;
      const declaration = isIdentifier(owner) ? declarationAround(owner) : undefined;
      const value = declaration !== undefined && isVariableDeclaration(declaration) ? declaration.initializer : undefined;
      const found = declaredAs(node);
      const path = found !== undefined && "path" in found ? found.path : undefined;
      const isFunction = declaresFunction(found, imported);
      const isRefresh = owner !== node && value !== undefined && runeOf(unwrap(value)) === "$resource";
      const prop = propOf(node);
      if (isFunction || isRefresh) functions.push(node);
      else if (path !== undefined) unknown.push(path);
      else if (found !== undefined && "node" in found) unknown.push(...importsOn(found.node));
      if (prop !== undefined) props.push(prop);
      isValue ||= isNoFunction(node, value);
      if (!isFunction && !isRefresh && prop === undefined && !isNoFunction(node, value)) rest.push(node);
    }
  };
  if (value !== undefined) visit(value);
  return { written: functions.length > 0, props, functions, unknown, isValue, rest };
}

// Whether a value is a prop of a function written in the component, which is a component of its own.
function isOfPlaced(value: Node, fn: ComponentFunction): boolean {
  let base = unwrapAll(value);
  while (isPropertyAccessExpression(base)) base = unwrapAll(base.expression);
  let owner: Node | undefined = isIdentifier(base) ? declarationAround(base) : undefined;
  while (owner !== undefined && owner !== fn && !isPlacedFunction(owner)) owner = owner.parent as Node | undefined;
  return owner !== undefined && owner !== fn;
}

// The `on*` props that the client code of a component calls, or that are the handler of a host element, with how each is read. The value of a provider is client code where `isLive` says so of its context.
export function handlerProps(fn: ComponentFunction, isLive: (context: string) => boolean = () => false): ReadonlyMap<string, string> {
  const found = new Map<string, string>();
  if (fn.parameters[0] === undefined) return found;
  const roots = new Set<Node>();
  const ownHandlerAt = (node: Node | undefined): string | undefined => (node !== undefined && isOfPlaced(node, fn) ? undefined : handlerAt(node));
  walk(fn, (node) => {
    if (isTsJsxAttribute(node) && isHandlerName(jsxAttributeName(node))) {
      const value = attributeValue(node);
      const prop = isHostTag(node.parent.parent as JsxTagged) ? ownHandlerAt(value) : undefined;
      if (value !== undefined && prop !== undefined) found.set(prop, unwrapAll(value).getText());
      else if (value !== undefined) roots.add(value);
    }
    const context = isTsJsxAttribute(node) && jsxAttributeName(node) === "value" ? providedContext(node.parent.parent as JsxTagged) : undefined;
    if (context !== undefined && isLive(context.getText())) {
      const value = attributeValue(node as JsxAttribute);
      if (value !== undefined) roots.add(value);
      const literal = value === undefined ? undefined : unwrap(value);
      for (const entry of literal !== undefined && isObjectLiteralExpression(literal) ? literal.properties : []) {
        const field = entryOf(entry)?.value;
        const prop = field === undefined ? undefined : ownHandlerAt(field);
        if (field !== undefined && prop !== undefined) found.set(prop, unwrapAll(field).getText());
      }
    }
    if (["$effect", "$client", "$resource"].includes(runeOf(node) ?? "")) roots.add(node);
    return undefined;
  });
  for (const root of roots) {
    for (const id of identifiersIn(root)) {
      const declaration = declarationAround(id);
      if (declaration === undefined) continue;
      if (isFunctionDeclaration(declaration) || (isVariableDeclaration(declaration) && isFunctionValue(declaration.initializer))) roots.add(declaration);
      const read = isPropertyAccessExpression(id.parent) && id.parent.expression === id ? id.parent : id;
      const prop = isCallExpression(read.parent) && read.parent.expression === read ? ownHandlerAt(read) : undefined;
      if (prop !== undefined) found.set(prop, read.getText());
    }
  }
  return new Map([...found].sort(([one], [other]) => (one < other ? -1 : 1)));
}

export function isRuneCall(node: Node): node is CallExpression {
  return runeOf(node) !== undefined;
}

export function isComponentFunction(node: Node, options?: { pageModule?: boolean }): node is ComponentFunction {
  if (!isFunctionDeclaration(node) && !isArrowFunction(node) && !isFunctionExpression(node)) return false;
  const named = hasComponentName(node);
  const pageDefault = options?.pageModule === true && isDefaultExport(node);
  return (named || pageDefault) && containsJsx(node);
}

export const isNamedAsComponent = (node: ComponentFunction): boolean => hasComponentName(node) || isDefaultExport(node);

function hasComponentName(node: ComponentFunction): boolean {
  return isPlacedFunction(node) || /^[A-Z]/.test(functionNameOf(node) ?? "");
}

// One that is called or passed on where it is written has a caller that knows nothing of components.
function isHandedBack(fn: FunctionExpression): boolean {
  let node: Node = fn;
  while (isWrapper(node.parent)) node = node.parent;
  return isReturnStatement(node.parent) || (isArrowFunction(node.parent) && node.parent.body === node);
}

const placed = new WeakMap<SourceFile, ReadonlyMap<Node, string>>();
const named = new WeakMap<SourceFile, ReadonlyMap<Node, string>>();

// Where a function that makes JSX is written: the attribute, the property or the name that holds it.
function holderNameOf(fn: ComponentFunction): string | undefined {
  if (isFunctionDeclaration(fn)) return fn.name?.text;
  let node: Node = fn;
  for (let { parent } = node; isWrapper(parent) || (isConditionalExpression(parent) && parent.condition !== node) || isBinaryExpression(parent); parent = node.parent) node = parent;
  const { parent } = node;
  if (isVariableDeclaration(parent) || isBindingElement(parent) || isPropertyAssignment(parent)) return parent.name !== undefined && (isIdentifier(parent.name) || isStringLiteral(parent.name)) ? parent.name.text : undefined;
  if (!isJsxExpression(parent)) return undefined;
  if (isJsxElement(parent.parent)) return isHostTag(parent.parent.openingElement) ? undefined : "children";
  if (!isTsJsxAttribute(parent.parent) || isHostTag(parent.parent.parent.parent as JsxTagged)) return undefined;
  const name = jsxAttributeName(parent.parent);
  return isHandlerName(name) ? undefined : name;
}

// The functions of a module that are no component by their name and make JSX from one object, each with the name it has as one. A tag of a component may be given it.
export function placedFunctions(tree: SourceFile): ReadonlyMap<Node, string> {
  const known = placed.get(tree);
  if (known !== undefined) return known;
  const found = new Map<Node, string>();
  const taken = new Set<string>();
  const isTag = (name: string): boolean => jsxOpenings(tree).some((opening) => jsxTagName(opening) === name);
  hiding(new Set(), () => walk(tree, (node) => {
    if (!(isFunctionDeclaration(node) || isArrowFunction(node) || isFunctionExpression(node)) || node.parameters.length > 1) return undefined;
    const holder = holderNameOf(node);
    if (holder === undefined || isDefaultExport(node) || !containsJsx(node)) return undefined;
    let outer: Node | undefined = node.parent;
    while (outer !== undefined && !((isFunctionDeclaration(outer) || isArrowFunction(outer) || isFunctionExpression(outer)) && isNamedAsComponent(outer))) outer = outer.parent;
    if (hasComponentName(node) && (outer === undefined || isTag(holder))) return undefined;
    const isTop = node.parent === tree || (isVariableDeclaration(node.parent) && node.parent.parent.parent.parent === tree);
    const base = isTop ? holder : `${outer === undefined ? "Module" : (functionNameOf(outer as ComponentFunction) ?? "Page")}$${holder.replaceAll(/[^\w$]/g, "_")}`;
    let name = base;
    for (let count = 2; taken.has(name); count += 1) name = `${base}$${count}`;
    taken.add(name);
    found.set(node, name);
    return undefined;
  }));
  placed.set(tree, found);
  return found;
}

// Makes components of the functions with these names, for every stage that reads the tree.
export function nameFunctions(tree: SourceFile, names: readonly string[]): void {
  if (names.length === 0) named.delete(tree);
  else named.set(tree, new Map([...placedFunctions(tree)].filter(([, name]) => names.includes(name))));
}

export const isPlacedFunction = (fn: Node): boolean => named.get(fn.getSourceFile())?.has(fn) === true;

export function functionNameOf(fn: ComponentFunction): string | undefined {
  const given = named.get(fn.getSourceFile())?.get(fn);
  if (given !== undefined) return given;
  const name = isFunctionDeclaration(fn) ? fn.name : isVariableDeclaration(fn.parent) ? fn.parent.name : isFunctionExpression(fn) && isHandedBack(fn) ? fn.name : undefined;
  return name !== undefined && isIdentifier(name) ? name.text : undefined;
}

export function exportNameOf(fn: ComponentFunction): string | undefined {
  if (isDefaultExport(fn)) return "default";
  const declaration = isFunctionDeclaration(fn) ? fn : isVariableDeclaration(fn.parent) ? fn.parent : undefined;
  const name = functionNameOf(fn);
  return declaration === undefined || name === undefined ? undefined : exportNameOfDeclaration(declaration, name);
}

export function exportNameOfDeclaration(declaration: FunctionDeclaration | VariableDeclaration, name: string): string | undefined {
  if ((getCombinedModifierFlags(declaration) & ModifierFlags.Export) !== 0) return name;
  const statement = isVariableDeclaration(declaration) ? declaration.parent.parent : declaration;
  const tree = declaration.getSourceFile();
  if (statement.parent !== tree) return undefined;
  for (const exported of tree.statements) {
    if (isExportAssignment(exported) && !exported.isExportEquals) {
      if (isIdentifier(exported.expression) && exported.expression.text === name) return "default";
    } else if (isExportDeclaration(exported) && !exported.isTypeOnly && exported.moduleSpecifier === undefined) {
      const clause = exported.exportClause;
      if (clause === undefined || !isNamedExports(clause)) continue;
      for (const specifier of clause.elements) {
        if (!specifier.isTypeOnly && (specifier.propertyName ?? specifier.name).text === name) return specifier.name.text;
      }
    }
  }
  return undefined;
}

export function isCalledAtOnce(node: Node): boolean {
  const { parent } = node;
  return isParenthesizedExpression(parent) ? isCalledAtOnce(parent) : isCallExpression(parent) && parent.expression === node;
}

function isDefaultExport(node: ComponentFunction): boolean {
  if (isFunctionDeclaration(node)) {
    const flags = getCombinedModifierFlags(node);
    return (flags & ModifierFlags.Export) !== 0 && (flags & ModifierFlags.Default) !== 0;
  }
  let parent = node.parent;
  while (isParenthesizedExpression(parent)) parent = parent.parent;
  return isExportAssignment(parent) && !parent.isExportEquals;
}

const containsJsx = keeping((fn: ComponentFunction): boolean => {
  const body = fn.body;
  if (body === undefined) return false;
  let found = false;
  walk(body, (node) => {
    if (found) return false;
    if (isJsxElementLike(node)) found = true;
    return undefined;
  });
  return found;
});

export type JsxTagged = JsxOpeningElement | JsxSelfClosingElement;

export function jsxTagName(opening: JsxTagged): string {
  return slotUses.get(opening)?.label ?? opening.tagName.getText();
}

// Whether a value reads what the condition of a side around it tests, so that it may have none while that side is hidden.
export function waitsForSide(value: Node): boolean {
  const read = new Set(identifiersIn(value).map(({ text }) => text));
  for (let node: Node = value; node.parent !== undefined && !isComponentFunction(node, { pageModule: true }); node = node.parent) {
    const { parent } = node;
    const test = isConditionalExpression(parent) && parent.condition !== node ? parent.condition : isBinaryExpression(parent) && parent.right === node && parent.operatorToken.kind === SyntaxKind.AmpersandAmpersandToken ? parent.left : undefined;
    if (test !== undefined && identifiersIn(test).some(({ text }) => read.has(text))) return true;
  }
  return false;
}

export function providedContext(opening: JsxTagged): Node | undefined {
  const { tagName } = opening;
  return isPropertyAccessExpression(tagName) && tagName.name.text === "Provider" ? tagName.expression : undefined;
}

// Whether a name read here has to be written `name: …` when something else stands for it. A field of a provider is copied without its name.
export function isShorthandRead(id: Node): boolean {
  const entry = id.parent;
  if (!isShorthandPropertyAssignment(entry)) return false;
  let value: Node = entry.parent;
  while (isParenthesizedExpression(value.parent)) value = value.parent;
  const attribute = isJsxExpression(value.parent) ? value.parent.parent : undefined;
  return attribute === undefined || !isJsxAttribute(attribute) || jsxAttributeName(attribute) !== "value" || providedContext(attribute.parent.parent as JsxTagged) === undefined;
}

// The host element that is all a provider holds, or the providers directly inside it.
export function providedElement(opening: JsxTagged): JsxElement | JsxSelfClosingElement | undefined {
  const { parent } = opening;
  const [only, second] = isJsxElement(parent) && parent.openingElement === opening ? significant(parent.children) : [];
  const node = second === undefined ? only?.node : undefined;
  if (node === undefined || !(isJsxElement(node) || isJsxSelfClosingElement(node))) return undefined;
  const inner = isJsxElement(node) ? node.openingElement : node;
  return providedContext(inner) !== undefined ? providedElement(inner) : isHostTag(inner) ? node : undefined;
}

// The names of the props that the text of a use gives, with `children` where something stands between the tags.
export function givenNames(opening: JsxTagged): string[] {
  const { parent } = opening;
  const names = opening.attributes.properties.filter(isTsJsxAttribute).map(jsxAttributeName);
  return isJsxElement(parent) && parent.openingElement === opening && significant(parent.children).length > 0 ? [...names, "children"] : names;
}

export function isLiveContextCall(call: CallExpression): boolean {
  return isPropertyAccessExpression(call.expression) && call.expression.name.text === "live";
}

// The openings that `showCalls` made of a call, whose tag is a value however it is written.
export const calledTags = new WeakSet<Node>();

export function isHostTag(opening: JsxTagged): boolean {
  const tag = opening.tagName;
  if (calledTags.has(opening) || slotUses.has(opening)) return false;
  if (isJsxNamespacedName(tag)) return true;
  return isIdentifier(tag) && (/^[a-z]/.test(tag.text) || tag.text.includes("-"));
}

export function jsxAttributeName(attribute: JsxAttribute): string {
  return attribute.name.getText();
}

export function findJsxAttribute(opening: JsxTagged, name: string): JsxAttribute | undefined {
  for (const property of opening.attributes.properties) {
    if (isTsJsxAttribute(property) && jsxAttributeName(property) === name) return property;
  }
  return undefined;
}

export function runtimeImports(tree: SourceFile): readonly string[] {
  const specifiers: string[] = [];
  for (const statement of tree.statements) {
    if (isImportDeclaration(statement)) {
      if (statement.importClause?.phaseModifier === SyntaxKind.TypeKeyword) continue;
      if (isStringLiteral(statement.moduleSpecifier)) specifiers.push(statement.moduleSpecifier.text);
    } else if (isExportDeclaration(statement) && !statement.isTypeOnly && statement.moduleSpecifier !== undefined) {
      if (isStringLiteral(statement.moduleSpecifier)) specifiers.push(statement.moduleSpecifier.text);
    }
  }
  return specifiers;
}

export function allImports(tree: SourceFile): readonly string[] {
  const specifiers = new Set<string>();
  walk(tree, (node) => {
    if (isImportDeclaration(node) || isExportDeclaration(node)) {
      if (node.moduleSpecifier !== undefined && isStringLiteral(node.moduleSpecifier)) specifiers.add(node.moduleSpecifier.text);
    } else if (isImportTypeNode(node) && isLiteralTypeNode(node.argument) && isStringLiteral(node.argument.literal)) {
      specifiers.add(node.argument.literal.text);
    }
    return undefined;
  });
  return [...specifiers];
}

export function importSpecifiers(tree: SourceFile): Node[] {
  const found: Node[] = [];
  walk(tree, (node) => {
    const specifier = isImportDeclaration(node) || isExportDeclaration(node) ? node.moduleSpecifier : isCallExpression(node) && node.expression.kind === SyntaxKind.ImportKeyword ? node.arguments[0] : undefined;
    if (specifier !== undefined && isStringLiteral(specifier)) found.push(specifier);
    return undefined;
  });
  return found;
}

export function importSpecifierAt(tree: SourceFile, start: number): string | undefined {
  const statement = tree.statements.find((s) => s.getStart() === start);
  return statement !== undefined && isImportDeclaration(statement) && isStringLiteral(statement.moduleSpecifier)
    ? statement.moduleSpecifier.text
    : undefined;
}

export const isClassExpression = (node: Node): boolean => node.kind === SyntaxKind.ClassExpression;

export const isAmbient = (statement: VariableStatement): boolean => statement.modifiers?.some(({ kind }) => kind === SyntaxKind.DeclareKeyword) === true;

export function holdsComponent(tree: SourceFile): boolean {
  let found = false;
  walk(tree, (node) => {
    if (found) return false;
    if (isComponentFunction(node)) found = true;
    return undefined;
  });
  return found;
}

export interface ModuleExports {
  declarations: Statement[];
  lists: { statement: Statement; specifiers: { local: string; node: Node }[] }[];
}

function exportedValue(statement: Statement): boolean {
  if (isExportAssignment(statement)) return !statement.isExportEquals;
  if (!isVariableStatement(statement) && !isFunctionDeclaration(statement) && !isClassDeclaration(statement)) return false;
  const kinds = (statement.modifiers ?? []).map((modifier) => modifier.kind);
  return kinds.includes(SyntaxKind.ExportKeyword) && !kinds.includes(SyntaxKind.DeclareKeyword);
}

export const isCalling = (node: Node): boolean => isCallExpression(node) || isNewExpression(node) || isTaggedTemplateExpression(node);

export function callsAtLoad(statement: Node): boolean {
  let found = false;
  walk(statement, (node) => {
    if (found || isFunctionLikeDeclaration(node)) return false;
    if (isCalling(node) || isDecorator(node)) found = true;
    return undefined;
  });
  return found;
}

export function moduleExports(tree: SourceFile): ModuleExports {
  const found: ModuleExports = { declarations: [], lists: [] };
  for (const statement of tree.statements) {
    if (exportedValue(statement)) found.declarations.push(statement);
    if (!isExportDeclaration(statement) || statement.isTypeOnly || statement.moduleSpecifier !== undefined) continue;
    const clause = statement.exportClause;
    const named = clause !== undefined && isNamedExports(clause) ? clause.elements.filter((s) => !s.isTypeOnly) : undefined;
    if (named !== undefined && named.length > 0) {
      found.lists.push({ statement, specifiers: named.map((s) => ({ local: (s.propertyName ?? s.name).text, node: s })) });
    }
  }
  return found;
}

export const isAssignable = (statement: Statement): boolean => isVariableStatement(statement) && (statement.declarationList.flags & NodeFlags.Const) === 0;

export function topLevelNames(statement: Statement): string[] {
  if (isVariableStatement(statement)) return statement.declarationList.declarations.flatMap((d) => declaredNames(d.name)).map((id) => id.text);
  if ((isFunctionDeclaration(statement) || isClassDeclaration(statement)) && statement.name !== undefined) return [statement.name.text];
  if (isImportDeclaration(statement) && statement.importClause !== undefined) return declaredNames(statement.importClause).map((id) => id.text);
  return [];
}

// The names that an exported declaration is imported by, and its own.
export function exportsOf(statement: Statement): { name: string; local: string }[] {
  const names = topLevelNames(statement);
  const { modifiers } = statement as Statement & { modifiers?: readonly Node[] };
  return isExportAssignment(statement) || modifiers?.some(({ kind }) => kind === SyntaxKind.DefaultKeyword) === true ? [{ name: "default", local: names[0] ?? "" }] : names.map((name) => ({ name, local: name }));
}

// What declares one name of a statement that may declare several, such as `size` of `import list, { size } from "./list.ts"`.
export function declarationIn(statement: Statement, name: string): Node | undefined {
  const imported = isImportDeclaration(statement) ? statement.importClause : undefined;
  const names = isVariableStatement(statement) ? statement.declarationList.declarations.flatMap((declaration) => declaredNames(declaration.name)) : imported === undefined ? [] : declaredNames(imported);
  const found = names.find(({ text }) => text === name);
  return found === undefined || found === imported?.name ? found : found.parent;
}

// The exports whose declaration is code that runs, and that the client variant never has.
export function ranExports(tree: SourceFile): { name: string; node: Statement }[] {
  const found = tree.statements.filter((statement) => isEnumDeclaration(statement) || (isModuleDeclaration(statement) && isIdentifier(statement.name)));
  return found.flatMap((node) => {
    const { name, modifiers } = node as unknown as Statement & { name: Identifier; modifiers?: readonly Node[] };
    const kinds = (modifiers ?? []).map(({ kind }) => kind);
    if (kinds.includes(SyntaxKind.DeclareKeyword)) return [];
    const listed = moduleExportLists(tree).filter(({ local }) => local === name.text).map(({ exported }) => ({ name: exported, node }));
    return kinds.includes(SyntaxKind.ExportKeyword) ? [{ name: name.text, node }, ...listed] : listed;
  });
}

export function moduleExportLists(tree: SourceFile): { local: string; exported: string }[] {
  return moduleExports(tree).lists.flatMap(({ specifiers }) => specifiers.flatMap(({ local, node }) => (isExportSpecifier(node) ? [{ local, exported: node.name.text }] : [])));
}

export interface ExportEdges {
  own: ReadonlySet<string>;
  names: readonly { specifier: string; imported: string; exported: string }[];
  stars: readonly string[];
}

export function ownExports(tree: SourceFile): Map<string, string | Node> {
  const found = new Map<string, string | Node>();
  const { declarations, lists } = moduleExports(tree);
  for (const statement of declarations) {
    const isDefault = (statement as { modifiers?: readonly Node[] }).modifiers?.some(({ kind }) => kind === SyntaxKind.DefaultKeyword);
    const names = topLevelNames(statement);
    if (isDefault === true) found.set("default", names[0] ?? statement);
    else for (const name of names) found.set(name, name);
  }
  for (const { specifiers } of lists) {
    for (const { local, node } of specifiers) if (isExportSpecifier(node)) found.set(node.name.text, local);
  }
  for (const statement of tree.statements) {
    if (!isExportAssignment(statement) || statement.isExportEquals) continue;
    found.set("default", isIdentifier(statement.expression) ? statement.expression.text : statement.expression);
  }
  return found;
}

// One of the things a component may return.
export interface RootLeaf {
  // What is returned, or the statement where a `return` has no value.
  node: Node;
  // Undefined where it is no element, component or provider.
  element: JsxElement | JsxSelfClosingElement | undefined;
  // The whole of an `a && b`, which is returned as it is where `a` counts as false.
  guard: boolean;
}

function leavesIn(given: Node): RootLeaf[] {
  const node = unwrap(given);
  if (isJsxElement(node) || isJsxSelfClosingElement(node)) return [{ node, element: node, guard: false }];
  const sides = isConditionalExpression(node)
    ? [...leavesIn(node.whenTrue), ...leavesIn(node.whenFalse)]
    : isBinaryExpression(node) && node.operatorToken.kind === SyntaxKind.AmpersandAmpersandToken
      ? [{ node, element: undefined, guard: true }, ...leavesIn(node.right)]
      : [];
  return sides.some(({ element }) => element !== undefined) ? sides : [{ node, element: undefined, guard: false }];
}

export function rootLeaves(fn: ComponentFunction): RootLeaf[] {
  const { body } = fn;
  if (body === undefined) return [];
  if (!isBlock(body)) return leavesIn(body);
  const found: RootLeaf[] = [];
  walk(body, (node) => {
    if (isFunctionLikeDeclaration(node) || isClassLikeDeclaration(node)) return false;
    if (isReturnStatement(node)) found.push(...leavesIn(node.expression ?? node));
    return undefined;
  });
  return found;
}

export const openingOf = (element: JsxElement | JsxSelfClosingElement): JsxTagged => (isJsxElement(element) ? element.openingElement : element);

// The tags of the components and providers that another component may return as the whole of its result.
export function rootTagsOf(fn: ComponentFunction): JsxTagged[] {
  return rootLeaves(fn).flatMap(({ element }) => (element === undefined || isHostTag(openingOf(element)) ? [] : [openingOf(element)]));
}

const declaredComponents = keeping((tree: SourceFile): ReadonlyMap<string, ComponentFunction> => {
  const local = new Map<string, ComponentFunction>();
  for (const statement of tree.statements) {
    const candidates = isVariableStatement(statement) ? statement.declarationList.declarations.map((d) => d.initializer) : [statement];
    for (const candidate of candidates) {
      if (candidate !== undefined && isComponentFunction(candidate)) local.set(functionNameOf(candidate) ?? "", candidate);
    }
  }
  return local;
});

// The functions that give a root are found later than the tree is read, so they are not among what is kept.
export function componentFunctions(tree: SourceFile): ReadonlyMap<string, ComponentFunction> {
  const placed = named.get(tree);
  return placed === undefined ? declaredComponents(tree) : new Map([...declaredComponents(tree), ...[...placed].map(([fn, name]) => [name, fn as ComponentFunction] as const)]);
}

export function exportedComponents(tree: SourceFile): Map<string, ComponentFunction> {
  const local = componentFunctions(tree);
  const found = new Map<string, ComponentFunction>();
  for (const [name, target] of ownExports(tree)) {
    const fn = typeof target === "string" ? local.get(target) : undefined;
    if (fn !== undefined) found.set(name, fn);
  }
  return found;
}

// `export * as name from "…"`: what it holds is not followed.
export function namespaceExports(tree: SourceFile): { name: string; node: Statement }[] {
  return tree.statements.flatMap((statement) => {
    const clause = isExportDeclaration(statement) && !statement.isTypeOnly ? statement.exportClause : undefined;
    return clause === undefined || isNamedExports(clause) ? [] : [{ name: clause.name.text, node: statement }];
  });
}

export function holdsDynamicImport(root: Node): boolean {
  let found = false;
  walk(root, (node) => {
    if (isCallExpression(node) && node.expression.kind === SyntaxKind.ImportKeyword) found = true;
    return found ? false : undefined;
  });
  return found;
}

export function exportEdges(tree: SourceFile): ExportEdges {
  const names: { specifier: string; imported: string; exported: string }[] = [];
  const stars: string[] = [];
  for (const statement of tree.statements) {
    if (!isExportDeclaration(statement) || statement.isTypeOnly || statement.moduleSpecifier === undefined) continue;
    if (!isStringLiteral(statement.moduleSpecifier)) continue;
    const specifier = statement.moduleSpecifier.text;
    const clause = statement.exportClause;
    if (clause === undefined) stars.push(specifier);
    else if (isNamedExports(clause)) {
      for (const { isTypeOnly, propertyName, name } of clause.elements) {
        if (!isTypeOnly) names.push({ specifier, imported: (propertyName ?? name).text, exported: name.text });
      }
    }
  }
  const own = new Set(namespaceExports(tree).map(({ name }) => name));
  const imports = valueImports(tree);
  for (const [exported, target] of ownExports(tree)) {
    const from = typeof target === "string" ? imports.find(({ local }) => local === aliasedName(tree, target)) : undefined;
    if (from === undefined) own.add(exported);
    else names.push({ specifier: from.specifier, imported: from.name, exported });
  }
  return { own, names, stars };
}

const importsByName = keeping((tree: SourceFile): ReadonlyMap<string, { specifier: string; name: string }> => {
  const found = new Map<string, { specifier: string; name: string }>();
  const add = (local: string, specifier: string, name: string): void => {
    if (!found.has(local)) found.set(local, { specifier, name });
  };
  for (const statement of tree.statements) {
    if (!isImportDeclaration(statement) || !isStringLiteral(statement.moduleSpecifier)) continue;
    const specifier = statement.moduleSpecifier.text;
    const { name, namedBindings } = statement.importClause ?? {};
    if (name !== undefined) add(name.text, specifier, "default");
    if (namedBindings !== undefined && isNamedImports(namedBindings)) for (const element of namedBindings.elements) add(element.name.text, specifier, importedName(element));
  }
  return found;
});

export const importedAs = (tree: SourceFile, local: string): { specifier: string; name: string } | undefined => importsByName(tree).get(local);

// Where a module names what it imports from there.
export function importedAt(tree: SourceFile, specifier: string, name: string): Node | undefined {
  for (const statement of tree.statements) {
    if (!isImportDeclaration(statement) || !isStringLiteral(statement.moduleSpecifier) || statement.moduleSpecifier.text !== specifier) continue;
    const { name: whole, namedBindings } = statement.importClause ?? {};
    if (name === "default" && whole !== undefined) return whole;
    const found = namedBindings !== undefined && isNamedImports(namedBindings) ? namedBindings.elements.find((element) => importedName(element) === name) : undefined;
    if (found !== undefined) return found;
  }
  return undefined;
}

export function importStatementOf(tree: SourceFile, specifier: string): Statement | undefined {
  return tree.statements.find(
    (statement) =>
      (isImportDeclaration(statement) || isExportDeclaration(statement)) &&
      statement.moduleSpecifier !== undefined &&
      isStringLiteral(statement.moduleSpecifier) &&
      statement.moduleSpecifier.text === specifier,
  );
}

export interface NamedImport {
  local: string;
  specifier: string;
  name: string;
}

export const valueImports = keeping((tree: SourceFile): readonly NamedImport[] => {
  const found: NamedImport[] = [];
  for (const statement of tree.statements) {
    if (!isImportDeclaration(statement) || !isStringLiteral(statement.moduleSpecifier) || statement.importClause === undefined) continue;
    const specifier = statement.moduleSpecifier.text;
    if (specifier === "statosphere" || statement.importClause.phaseModifier === SyntaxKind.TypeKeyword) continue;
    const { name, namedBindings } = statement.importClause;
    if (name !== undefined) found.push({ local: name.text, specifier, name: "default" });
    if (namedBindings === undefined || !isNamedImports(namedBindings)) continue;
    for (const element of namedBindings.elements) if (!element.isTypeOnly) found.push({ local: element.name.text, specifier, name: importedName(element) });
  }
  return found;
});

interface ModuleConstant {
  name: string;
  declaration: VariableDeclaration;
  value: Node;
}

export const moduleConstants = keeping((tree: SourceFile): readonly ModuleConstant[] =>
  tree.statements.filter(isVariableStatement).flatMap((statement) =>
    statement.declarationList.declarations.flatMap((declaration) =>
      isIdentifier(declaration.name) && declaration.initializer !== undefined ? [{ name: declaration.name.text, declaration, value: unwrapAll(declaration.initializer) }] : [],
    ),
  ),
);

const constantValues = keeping((tree: SourceFile): ReadonlyMap<string, Node> =>
  new Map(moduleConstants(tree).filter(({ declaration }) => (declaration.parent.flags & NodeFlags.Const) !== 0).map(({ name, value }) => [name, value])),
);

export function aliasedName(tree: SourceFile, name: string): string {
  const seen = new Set<string>();
  for (let found = name; ; ) {
    const value = constantValues(tree).get(found);
    if (value === undefined || !isIdentifier(value) || seen.has(found)) return found;
    seen.add(found);
    found = value.text;
  }
}

export const namespaceImports = keeping((tree: SourceFile): readonly { local: string; specifier: string }[] =>
  tree.statements.flatMap((statement) => {
    if (!isImportDeclaration(statement) || !isStringLiteral(statement.moduleSpecifier)) return [];
    const bindings = statement.importClause?.namedBindings;
    return bindings !== undefined && isNamespaceImport(bindings) ? [{ local: bindings.name.text, specifier: statement.moduleSpecifier.text }] : [];
  }),
);

export function statosphereImports(tree: SourceFile): ImportSpecifier[] {
  const found: ImportSpecifier[] = [];
  for (const statement of tree.statements) {
    if (!isImportDeclaration(statement) || !isStringLiteral(statement.moduleSpecifier)) continue;
    if (statement.moduleSpecifier.text !== "statosphere") continue;
    const bindings = statement.importClause?.namedBindings;
    if (bindings !== undefined && isNamedImports(bindings)) found.push(...bindings.elements.filter((element) => !element.isTypeOnly));
  }
  return found;
}

export function importsTestHelpers(tree: SourceFile): boolean {
  return tree.statements.some((statement) => isImportDeclaration(statement) && isStringLiteral(statement.moduleSpecifier) && statement.moduleSpecifier.text === "statosphere/test");
}

export function importedName(specifier: ImportSpecifier): string {
  return (specifier.propertyName ?? specifier.name).getText();
}

export function headImportNames(tree: SourceFile): ReadonlySet<string> {
  return new Set(statosphereImports(tree).filter((element) => importedName(element) === "Head").map((element) => element.name.text));
}

export function stateInitialiser(
  declaration: VariableDeclaration,
): { rune: "$state" | "$derived"; argument: Node | undefined } | undefined {
  const call = declaration.initializer;
  if (call === undefined || !isCallExpression(call) || !isIdentifier(call.expression)) return undefined;
  const rune = call.expression.text;
  if (rune !== "$state" && rune !== "$derived") return undefined;
  return { rune, argument: call.arguments[0] };
}

export function isLiteralInitialiser(node: Node): boolean {
  if (isNumericLiteral(node) || isStringLiteral(node) || isNoSubstitutionTemplateLiteral(node)) return true;
  if (
    node.kind === SyntaxKind.TrueKeyword ||
    node.kind === SyntaxKind.FalseKeyword ||
    node.kind === SyntaxKind.NullKeyword
  ) {
    return true;
  }
  if (isPrefixUnaryExpression(node)) {
    return node.operator === SyntaxKind.MinusToken && isNumericLiteral(node.operand);
  }
  if (isArrayLiteralExpression(node)) return node.elements.every(isLiteralInitialiser);
  if (isObjectLiteralExpression(node)) {
    return node.properties.every(
      (property) =>
        isPropertyAssignment(property) &&
        (isIdentifier(property.name) || isStringLiteral(property.name) || isNumericLiteral(property.name)) &&
        isLiteralInitialiser(property.initializer),
    );
  }
  return false;
}

export function mapCallbackOf(call: CallExpression): ArrowFunction | FunctionExpression | undefined {
  const callee = call.expression;
  if (!isPropertyAccessExpression(callee) || callee.name.text !== "map") return undefined;
  const callback = call.arguments[0];
  return callback !== undefined && (isArrowFunction(callback) || isFunctionExpression(callback)) ? callback : undefined;
}

export function isMapCallback(node: Node): node is ArrowFunction | FunctionExpression {
  return isCallExpression(node.parent) && mapCallbackOf(node.parent) === node;
}

function isNameOnly(id: Identifier): boolean {
  const parent = id.parent;
  if (isPropertyAccessExpression(parent) || isPropertyAssignment(parent) || isMethodDeclaration(parent)) {
    return parent.name === id;
  }
  if (
    isVariableDeclaration(parent) ||
    isParameterDeclaration(parent) ||
    isFunctionDeclaration(parent) ||
    isFunctionExpression(parent) ||
    isClassDeclaration(parent)
  ) {
    return parent.name === id;
  }
  if (isBindingElement(parent)) return parent.name === id || parent.propertyName === id;
  return (
    isLabeledStatement(parent) ||
    isBreakStatement(parent) ||
    isContinueStatement(parent) ||
    isTsJsxAttribute(parent) ||
    isImportSpecifier(parent) ||
    isImportClause(parent) ||
    isNamespaceImport(parent) ||
    isExportSpecifier(parent)
  );
}

function classExtendsExpression(node: Node): Node | undefined {
  const clause = node.parent;
  if (!isExpressionWithTypeArguments(node) || !isHeritageClause(clause)) return undefined;
  return clause.token === SyntaxKind.ExtendsKeyword && isClassLikeDeclaration(clause.parent) ? node.expression : undefined;
}

const allIdentifiers = keeping((root: Node) => identifiersBeside(root, undefined));

export const identifiersIn = (root: Node, isLeft?: (node: Node) => boolean): readonly Identifier[] => (isLeft === undefined ? allIdentifiers(root) : identifiersBeside(root, isLeft));

function identifiersBeside(root: Node, isLeft: ((node: Node) => boolean) | undefined): Identifier[] {
  const found: Identifier[] = [];
  walk(root, (node) => {
    if (isLeft?.(node) === true) return false;
    const base = classExtendsExpression(node);
    if (base !== undefined) found.push(...identifiersIn(base, isLeft));
    if (isTypeNode(node)) return false;
    if (isIdentifier(node) && !isNameOnly(node)) found.push(node);
    return undefined;
  });
  return found;
}

function isDeclaredName(id: Identifier): boolean {
  const parent = id.parent;
  if (
    isVariableDeclaration(parent) ||
    isParameterDeclaration(parent) ||
    isBindingElement(parent) ||
    isFunctionDeclaration(parent) ||
    isFunctionExpression(parent) ||
    isClassDeclaration(parent) ||
    isImportSpecifier(parent) ||
    isImportClause(parent) ||
    isNamespaceImport(parent)
  ) {
    return parent.name === id;
  }
  return false;
}

export const declaredNames = keeping((root: Node): readonly Identifier[] => {
  const found: Identifier[] = [];
  walk(root, (node) => {
    const base = classExtendsExpression(node);
    if (base !== undefined) found.push(...declaredNames(base));
    if (isTypeNode(node)) return false;
    if (isIdentifier(node) && isDeclaredName(node)) found.push(node);
    return undefined;
  });
  return found;
});

export function namesReadInHead(fn: ComponentFunction): ReadonlySet<string> {
  const names = new Set<string>();
  walk(fn, (node) => {
    if (node === fn.body) return false;
    if (isIdentifier(node) && !isDeclaredName(node) && !isPropertySignatureDeclaration(node.parent)) names.add(node.text);
    return undefined;
  });
  return names;
}

export function scopeOf(id: Identifier): Node {
  let declaration: Node = id.parent;
  while (isBindingElement(declaration) || isObjectBindingPattern(declaration) || isArrayBindingPattern(declaration)) declaration = declaration.parent;
  const { parent } = declaration;
  if (isParameterDeclaration(declaration) || isFunctionDeclaration(declaration) || isClassDeclaration(declaration)) return parent;
  if (!isVariableDeclaration(declaration)) return declaration;
  if (!isVariableDeclarationList(parent)) return parent;
  return isVariableStatement(parent.parent) ? parent.parent.parent : parent.parent;
}

const declaredByName = keeping((root: Node): ReadonlyMap<string, readonly Identifier[]> => {
  const found = new Map<string, Identifier[]>();
  for (const id of declaredNames(root)) {
    const named = found.get(id.text);
    if (named === undefined) found.set(id.text, [id]);
    else named.push(id);
  }
  return found;
});

export const declaredUnder = (root: Node, name: string): readonly Identifier[] => declaredByName(root).get(name) ?? [];

export function scopesOf(fn: Node, name: string): Node[] {
  return declaredUnder(fn, name).map(scopeOf);
}

export interface Child {
  node: JsxChild;
  text?: string;
}

const lineBreak = /[\n\r\u2028\u2029]/;
const blank = /[ \t\v\f\u00a0\u1680\u2000-\u200b\u202f\u205f\u3000\ufeff]/;

function cleanText(raw: string): string {
  const lines: string[] = [];
  let first = 0;
  let last = -1;
  for (let i = 0; i < raw.length; i += 1) {
    const c = raw[i] as string;
    if (lineBreak.test(c)) {
      if (first !== -1 && last !== -1) lines.push(raw.slice(first, last + 1));
      first = -1;
    } else if (!blank.test(c)) {
      last = i;
      if (first === -1) first = i;
    }
  }
  if (first !== -1) lines.push(raw.slice(first));
  return lines.join(" ");
}

export function significant(children: NodeArray<JsxChild>): Child[] {
  const kept: Child[] = [];
  for (const node of children) {
    if (isJsxText(node)) {
      const text = cleanText(node.text);
      if (text !== "") kept.push({ node, text });
    } else if (!isJsxExpression(node) || node.expression !== undefined) {
      kept.push({ node });
    }
  }
  return kept;
}
