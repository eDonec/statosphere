import { relative, resolve, sep } from "node:path";
import {
  attributeValue,
  type ComponentFunction,
  componentFunctions,
  elementTags,
  findJsxAttribute,
  hiding,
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
  type SlotUse,
  slotUses,
  SyntaxKind,
  type SourceFile,
  unwrap,
  unwrapAll,
  walk,
} from "../ts/nodes.ts";
import { decodeReferences } from "../html-tables.ts";
import { isFunctionLike } from "./components.ts";
import type { ComponentFact } from "./facts.ts";
import { contains, type ComponentWork, type HostElement, rangeOf, refuse, type Work } from "./index.ts";
import { type ClientListForm, plainList, rowBindings, whyBuildOnly } from "./lists.ts";
import type { Names } from "./captures.ts";
import { isRendered } from "./controls.ts";
import type { RowPart } from "./model.ts";
import { holdsJsx } from "./classify.ts";
import { isHtml } from "./markers.ts";
import { takesUnnamed } from "./rows.ts";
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

// The module of the list and the one of the component both ask, so a form that hides a part of the component must not change the answer.
export const wholeRow = (fn: ComponentFunction): HostElement | undefined => hiding(new Set(), () => rowRoot(fn));

export function partElement(tree: SourceFile, name: string): HostElement {
  const fn = componentFunctions(tree).get(name === "default" ? "" : name);
  const found = fn === undefined ? undefined : wholeRow(fn);
  if (found === undefined) throw new Error(`\`${name}\` cannot be written into the row of a client list.`);
  return found;
}

function isFillable(node: Node, root: Node): boolean {
  const rune = runeOf(node);
  if (rune !== undefined && !rowRunes.has(rune)) return false;
  if (isJsxAttribute(node)) return !["ref", "use"].includes(jsxAttributeName(node));
  if (isJsxSpreadAttribute(node) || isJsxFragment(node)) return false;
  if (isJsxElement(node) || isJsxSelfClosingElement(node)) {
    const outer = isJsxElement(node.parent) && node !== root ? jsxTagName(node.parent.openingElement) : undefined;
    return isHostTag(openingOf(node)) && (outer === undefined || parents.get(jsxTagName(openingOf(node)))?.includes(outer) !== false);
  }
  if (!isJsxExpression(node) || !isFilled(node.expression)) return true;
  return !holdsJsx(node.expression) && !(isJsxElement(node.parent) && significant(node.parent.children).length > 1);
}

// The element of a component that a row can hold inlined, whose elements the row fills one by one.
export function rowRoot(fn: ComponentFunction): HostElement | undefined {
  if (fn.modifiers?.some(({ kind }) => kind === SyntaxKind.AsyncKeyword) === true) return undefined;
  const { body } = fn;
  const statements = body !== undefined && isBlock(body) ? [...body.statements] : [];
  const last = statements.pop();
  if (!statements.every(isRowStatement)) return undefined;
  const returned = body !== undefined && isBlock(body) ? (last !== undefined && isReturnStatement(last) ? last.expression : undefined) : body;
  const root = returned === undefined ? undefined : unwrapAll(returned);
  if (root === undefined || !(isJsxElement(root) || isJsxSelfClosingElement(root)) || !isHostTag(openingOf(root))) return undefined;
  const [parameter] = fn.parameters;
  if (parameter !== undefined && isObjectBindingPattern(parameter.name) && parameter.name.elements.some(({ initializer }) => isFilled(initializer))) return undefined;
  let fits = true;
  walk(fn, (node) => {
    fits &&= isFillable(node, root);
    return fits ? undefined : false;
  });
  return fits ? root : undefined;
}

interface Slotted {
  element: HostElement;
  isGiven: boolean;
}

// The element that a `<Slot>` writes for this use: the one it is given, or the one behind `??`. Of another value, the attribute that gives it.
function slottedElement(slot: SlotUse, use: JsxTagged): Slotted | JsxAttribute | undefined {
  const given = slot.prop === undefined ? undefined : findJsxAttribute(use, slot.prop);
  const value = given !== undefined ? attributeValue(given) : slot.prop === undefined ? slot.value : slot.spare;
  const shown = value === undefined ? undefined : unwrapAll(value);
  const element = shown === undefined ? undefined : (elementTags.get(shown)?.whole ?? shown);
  return element !== undefined && (isJsxElement(element) || isJsxSelfClosingElement(element)) && isHostTag(openingOf(element)) ? { element, isGiven: given !== undefined } : given;
}

interface Written {
  element: HostElement;
  file: string;
  fn: ComponentFunction;
  slotted?: Slotted;
}

export function elementOfComponent(work: Work, fact: ComponentFact | undefined, use: JsxTagged): Written | { given: JsxAttribute } | undefined {
  if (fact === undefined) return undefined;
  const { file, fn } = declarationOf(work, fact);
  const result = fn === undefined ? undefined : onlyResult(fn);
  const root = result === undefined ? undefined : unwrapAll(result);
  if (fn === undefined || root === undefined || !(isJsxElement(root) || isJsxSelfClosingElement(root))) return undefined;
  const slot = slotUses.get(openingOf(root));
  if (slot === undefined) return isHostTag(openingOf(root)) ? { element: root, file, fn } : undefined;
  const slotted = slottedElement(slot, use);
  if (slotted === undefined) return undefined;
  return "element" in slotted ? { element: root, file, fn, slotted } : { given: slotted };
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
  const row = partElement(work.input.tree, component.name);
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
      parameters: parameter === undefined ? [] : [{ pattern: rangeOf(parameter.name), names: [], reads: [] }],
      mask: 0,
      scope: undefined,
      elements: [],
      bindings: [],
      conditionals: [],
      fill: [],
      parts: [],
      ...plainList,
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

export const onlyRow = (tag: string): [why: string, fix: string] => [
  "Only the row itself has a key, which names it in the list.",
  `Remove it, or make \`<${tag}>\` the row: \`items.map((item) => <${tag} key={item.id} … />)\`.`,
];

// Whether a row holds the component whole for what it is itself. `inner` is a row in the row of another list.
export function isWholeFact(work: Work, fact: ComponentFact, inner: boolean): boolean {
  const { fn } = declarationOf(work, fact);
  return fn === undefined || fact.built || wholeRow(fn) === undefined || takesUnnamed(fn) || (inner && (fact.shared || keepsInstance(fn)));
}

export function readPart(work: Work, opening: JsxTagged, fact: ComponentFact, isRow: boolean): { part: RowPart; filled: JsxAttribute[] } {
  const tag = jsxTagName(opening);
  const no = (node: Node, what: string, why: string, fix: string): never => refuse(work, node, `${what} \`<${tag}>\` in a client-list row`, why, fix);
  const { file, fn } = declarationOf(work, fact);
  const live = fact.liveness === "live";
  const consumes = fn !== undefined && calls(fn, new Set(["$use"]));
  const started = fact.shared || (live && fn !== undefined && calls(fn, starting));
  const controls = fn !== undefined && holdsAttribute(fn, /^(?:value|checked|open)$/i);
  const hears = live && !started && fn !== undefined && holdsAttribute(fn, /^on/i);
  const around = work.components.find((component) => contains(component.fn, opening));
  const filled: JsxAttribute[] = [];
  const literals: { name: string; text: string }[] = [];
  for (const attribute of opening.attributes.properties) {
    if (!isJsxAttribute(attribute)) continue;
    const name = jsxAttributeName(attribute);
    if (isRow && name === "key") continue;
    if (buildOnly.has(name)) no(attribute, `A \`${name}\` attribute on`, ...(name === "key" ? onlyRow(tag) : whyBuildOnly(name)));
    const value = attribute.initializer;
    if (value !== undefined && isJsxExpression(value) && isFilled(value.expression)) {
      filled.push(attribute);
    } else literals.push({ name, text: literalText(attribute) });
  }
  return { part: { marker: -1, tag, file, name: fact.name, literals, local: `${live ? "$$" : "$"}${tag}`, instance: started || (fn !== undefined && keepsInstance(fn)), started, consumes, controls, hears, met: fact.met && (around === undefined || isRendered(work, around, opening)) }, filled };
}

export function literalText({ initializer }: JsxAttribute): string {
  if (initializer === undefined) return "true";
  if (isJsxExpression(initializer)) return initializer.expression?.getText() ?? "undefined";
  return JSON.stringify(decodeReferences((initializer as { text: string } & Node).text));
}
