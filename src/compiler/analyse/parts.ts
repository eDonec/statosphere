import { relative, resolve, sep } from "node:path";
import ss1311 from "../diagnostics/ss1311.ts";
import {
  type ComponentFunction,
  componentFunctions,
  isArrowFunction,
  isBlock,
  isFunctionDeclaration,
  isExpressionStatement,
  isFunctionExpression,
  isHostTag,
  isJsxAttribute,
  isJsxElement,
  isJsxElementLike,
  isJsxExpression,
  isJsxFragment,
  isJsxSelfClosingElement,
  isJsxSpreadAttribute,
  isLiteralInitialiser,
  isObjectBindingPattern,
  isReturnStatement,
  isVariableStatement,
  type JsxAttribute,
  jsxAttributeName,
  type JsxTagged,
  jsxTagName,
  type Node,
  runeOf,
  significant,
  SyntaxKind,
  type SourceFile,
  unwrap,
  unwrapAll,
  walk,
} from "../ts/nodes.ts";
import { decodeReferences } from "../html-tables.ts";
import { isFunctionLike } from "./components.ts";
import type { ComponentFact } from "./facts.ts";
import { type ComponentWork, type HostElement, rangeOf, refuse, refuseAt, reportAt, type Work } from "./index.ts";
import { type ClientListForm, rowBindings } from "./lists.ts";
import type { Names } from "./captures.ts";
import type { RowPart } from "./model.ts";
import { holdsJsx } from "./classify.ts";
import { isHtml } from "./markers.ts";
import { usesShared } from "./shared.ts";

const openingOf = (element: HostElement): JsxTagged => (isJsxElement(element) ? element.openingElement : element);

export const isFilled = (node: Node | undefined): node is Node => node !== undefined && !isLiteralInitialiser(unwrap(node));

// The parents the HTML parser adds when they are missing, which would move the elements the browser fills.
const parents: ReadonlyMap<string, readonly string[]> = new Map([
  ["tr", ["tbody", "thead", "tfoot"]],
  ["td", ["tr"]],
  ["th", ["tr"]],
  ["col", ["colgroup"]],
]);

interface Problem {
  node: Node;
  what: string;
}

const rowRunes: ReadonlySet<string | undefined> = new Set(["$state", "$derived", "$effect", "$resource", "$use"]);

const starting: ReadonlySet<string | undefined> = new Set(["$effect", "$resource", "$use"]);

function isRowStatement(statement: Node): boolean {
  if (isFunctionDeclaration(statement)) return true;
  if (isExpressionStatement(statement)) return runeOf(unwrap(statement.expression)) === "$effect";
  if (!isVariableStatement(statement)) return false;
  return statement.declarationList.declarations.every(({ initializer }) => {
    if (initializer === undefined) return false;
    const value = unwrap(initializer);
    return rowRunes.has(runeOf(value)) || isArrowFunction(value) || isFunctionExpression(value);
  });
}

function holds(fn: ComponentFunction, matches: (node: Node) => boolean): boolean {
  let found = false;
  walk(fn, (node) => {
    found ||= matches(node);
    return found ? false : undefined;
  });
  return found;
}

const calls = (fn: ComponentFunction, runes: ReadonlySet<string | undefined>): boolean => holds(fn, (node) => runes.has(runeOf(node)));

export const isStarted = (work: Work, fn: ComponentFunction): boolean => calls(fn, starting) || usesShared(work, fn);

export function keepsInstance(fn: ComponentFunction): boolean {
  return calls(fn, starting) || calls(fn, new Set(["$state"])) || holdsAttribute(fn, /^on/i);
}

const holdsAttribute = (fn: ComponentFunction, name: RegExp): boolean => holds(fn, (node) => isJsxAttribute(node) && name.test(jsxAttributeName(node)));

export function partElement(tree: SourceFile, file: string, name: string): HostElement {
  const fn = componentFunctions(tree).get(name === "default" ? "" : name);
  const found = fn === undefined ? { node: tree, what: "A declaration the compiler cannot follow" } : rowRoot(fn);
  if (!("what" in found)) return found;
  return refuseAt(tree, file, found.node, `${found.what} in the component \`${name}\`, which a client-list row uses,`);
}

export function rowRoot(fn: ComponentFunction): HostElement | Problem {
  let problem: Problem | undefined;
  const no = (node: Node, what: string): Problem => {
    problem ??= { node, what };
    return problem;
  };
  if (fn.modifiers?.some(({ kind }) => kind === SyntaxKind.AsyncKeyword) === true) return no(fn, "`async`");
  const { body } = fn;
  const statements = body !== undefined && isBlock(body) ? [...body.statements] : [];
  const last = statements.pop();
  const other = statements.find((statement) => !isRowStatement(statement));
  if (other !== undefined) return no(other, "A statement before the `return` that is not a `$state`, a `$derived`, an `$effect`, a `$resource`, a `$use` or a function");
  const returned = body !== undefined && isBlock(body) ? (last !== undefined && isReturnStatement(last) ? last.expression : undefined) : body;
  const root = returned === undefined ? undefined : unwrapAll(returned);
  if (root === undefined || !(isJsxElement(root) || isJsxSelfClosingElement(root)) || !isHostTag(openingOf(root))) return no(root ?? fn, "A result other than one host element");
  const [parameter] = fn.parameters;
  if (parameter !== undefined && isObjectBindingPattern(parameter.name)) {
    const computed = parameter.name.elements.find(({ initializer }) => isFilled(initializer));
    if (computed !== undefined) return no(computed, "A default that is not a literal");
  }
  walk(fn, (node) => {
    const rune = runeOf(node);
    if (rune !== undefined && !rowRunes.has(rune)) no(node, `A call of \`${rune}\``);
    return undefined;
  });
  walk(root, (node) => {
    if (isJsxAttribute(node) && ["ref", "use"].includes(jsxAttributeName(node))) no(node, `A \`${jsxAttributeName(node)}\` attribute`);
    if (isJsxSpreadAttribute(node)) no(node, "A spread attribute");
    if (isJsxFragment(node)) no(node, "A fragment");
    if ((isJsxElement(node) || isJsxSelfClosingElement(node)) && !isHostTag(openingOf(node))) no(node, "A component or a tag held in a variable");
    if ((isJsxElement(node) || isJsxSelfClosingElement(node)) && isJsxElement(node.parent) && node !== root) {
      const wanted = parents.get(jsxTagName(openingOf(node)));
      const list = wanted?.map((tag, index) => `${index === 0 ? "" : index === wanted.length - 1 ? " or " : ", "}a \`<${tag}>\``).join("");
      if (wanted?.includes(jsxTagName(node.parent.openingElement)) === false) no(node, `A \`<${jsxTagName(openingOf(node))}>\` that is not in ${list}`);
    }
    if (!isJsxExpression(node) || !isFilled(node.expression)) return undefined;
    if (holdsJsx(node.expression)) no(node, "JSX in an expression, where a `hidden` attribute can show and hide an element,");
    if (isJsxElement(node.parent) && significant(node.parent.children).length > 1) no(node, "A text beside other children, rather than one template literal,");
    return false;
  });
  return problem ?? root;
}

export function elementOfComponent(work: Work, fact: ComponentFact | undefined): { element: HostElement; tree: SourceFile; file: string } | undefined {
  if (fact === undefined) return undefined;
  const { tree, file, fn } = declarationOf(work, fact);
  const result = fn === undefined ? undefined : onlyResult(fn);
  const root = result === undefined ? undefined : unwrapAll(result);
  return root !== undefined && (isJsxElement(root) || isJsxSelfClosingElement(root)) && isHostTag(openingOf(root)) ? { element: root, tree, file } : undefined;
}

function onlyResult({ body }: ComponentFunction): Node | undefined {
  if (body === undefined || !isBlock(body)) return body;
  let returns = 0;
  walk(body, (node) => {
    if (isFunctionLike(node)) return false;
    if (isReturnStatement(node)) returns += 1;
    return undefined;
  });
  const last = body.statements.at(-1);
  return returns === 1 && last !== undefined && isReturnStatement(last) ? last.expression : undefined;
}

function declarationOf({ input }: Work, fact: ComponentFact): { tree: SourceFile; file: string; fn: ComponentFunction | undefined } {
  const path = resolve(input.root, fact.file);
  const tree = path === resolve(input.root, input.file) ? input.tree : input.session.tree(path);
  return { tree, file: relative(input.root, path).split(sep).join("/"), fn: componentFunctions(tree).get(fact.name === "default" ? "" : fact.name) };
}

export function pathTo(element: Node, root: Node): string {
  if (element === root) return "";
  const { parent } = element;
  if (!isJsxElement(parent)) throw new Error("An element of a row part does not stand in another one.");
  const index = parent.children.filter(isJsxElementLike).indexOf(element as HostElement);
  return `${pathTo(parent, root)}.firstElementChild${".nextElementSibling".repeat(index)}`;
}

export function partForm(work: Work, component: ComponentWork, names: Names): void {
  const { tree, file } = work.input;
  const row = partElement(tree, file, component.name);
  for (const info of names.values()) if (info.class === "instance") info.class = "row";
  const parameter = component.fn.parameters[0];
  const form: ClientListForm = {
    site: undefined,
    row,
    model: {
      still: true,
      again: false,
      given: 0,
      marker: -1,
      site: rangeOf(row),
      source: rangeOf(row),
      optional: false,
      key: rangeOf(row),
      literalKey: undefined,
      row: rangeOf(row),
      root: -1,
      parameters: parameter === undefined ? [] : [{ pattern: rangeOf(parameter.name), reads: [] }],
      mask: 0,
      scope: undefined,
      elements: [],
      bindings: [],
      conditionals: [],
      fill: [],
      parts: [],
    },
  };
  const bindings = rowBindings(work, component, names, form);
  if (bindings === "reported") return;
  component.lists.push(form.model);
  component.syntax.bindings.push(...bindings);
}

export function numberPart(work: Work, component: ComponentWork): void {
  const { syntax } = component;
  const [list] = component.lists;
  const root = syntax.rootElement as HostElement;
  if (list === undefined) return;
  const found = new Set([...syntax.bindingFor.values(), ...syntax.handlerFor.values()].map(({ element }) => element).filter((element) => element !== root));
  [...found].sort((a, b) => a.getStart() - b.getStart()).forEach((element, marker) => {
    syntax.marked.set(element, marker);
    list.elements.push({
      marker,
      opening: rangeOf(openingOf(element as HostElement)),
      count: "one",
      index: undefined,
      indexReads: [],
      wrapper: false,
      html: isHtml(work, element, root),
      scope: undefined,
      each: "one",
      path: pathTo(element, root),
    });
  });
  for (const [binding, { element }] of syntax.bindingFor) binding.element = syntax.marked.get(element) ?? -1;
  const starts = component.effects.length + component.resources.length + component.channels.length > 0;
  for (const [handler, { element }] of syntax.handlerFor) {
    handler.element = syntax.marked.get(element) ?? -1;
    handler.delegated = !starts && handler.fired === undefined && !syntax.direct.has(handler);
    if (handler.fired !== undefined) handler.fired = ["isConnected", ...handler.fired];
  }
  component.elements = list.elements;
  list.mask = list.bindings.reduce((all, { mask }) => all | mask, 0);
}

const buildOnly: ReadonlySet<string> = new Set(["key", "ref", "use", "load"]);

export function readPart(work: Work, opening: JsxTagged, fact: ComponentFact, isRow: boolean): { part: RowPart; filled: JsxAttribute[] } | "reported" {
  const tag = jsxTagName(opening);
  const no = (node: Node, what: string): never => refuse(work, node, `${what} \`<${tag}>\` in a client-list row`);
  if (isJsxElement(opening.parent) && opening.parent.openingElement === opening && significant(opening.parent.children).length > 0) no(opening.parent, "Children of");
  const { tree, file, fn } = declarationOf(work, fact);
  const live = fact.liveness === "live";
  if (fn !== undefined && calls(fn, new Set(["$client"]))) {
    reportAt(work, ss1311, opening.tagName, tag);
    return "reported";
  }
  if (fact.built) no(opening.tagName, "A build-time context read by");
  const consumes = fn !== undefined && calls(fn, new Set(["$use"]));
  const started = fact.shared || (live && fn !== undefined && calls(fn, starting));
  const controls = fn !== undefined && holdsAttribute(fn, /^(?:value|checked|open)$/i);
  const hears = live && !started && fn !== undefined && holdsAttribute(fn, /^on/i);
  const filled: JsxAttribute[] = [];
  const literals: { name: string; text: string }[] = [];
  for (const attribute of opening.attributes.properties) {
    if (isJsxSpreadAttribute(attribute)) return no(attribute, "A spread on");
    if (!isJsxAttribute(attribute)) continue;
    const name = jsxAttributeName(attribute);
    if (isRow && name === "key") continue;
    if (buildOnly.has(name)) no(attribute, `A \`${name}\` attribute on`);
    const value = attribute.initializer;
    if (value !== undefined && !isJsxExpression(value) && isJsxElementLike(value)) no(value, "JSX in an attribute of");
    if (value !== undefined && isJsxExpression(value) && isFilled(value.expression)) {
      if (holdsJsx(value.expression)) no(value, "JSX in an attribute of");
      filled.push(attribute);
    } else literals.push({ name, text: literalText(attribute) });
  }
  partElement(tree, file, fact.name);
  return { part: { marker: -1, tag, file, name: fact.name, literals, local: `${live ? "$$" : "$"}${tag}`, instance: started || (fn !== undefined && keepsInstance(fn)), started, consumes, controls, hears }, filled };
}

export function literalText({ initializer }: JsxAttribute): string {
  if (initializer === undefined) return "true";
  if (isJsxExpression(initializer)) return initializer.expression?.getText() ?? "undefined";
  return JSON.stringify(decodeReferences((initializer as { text: string } & Node).text));
}
