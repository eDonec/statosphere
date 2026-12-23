import { relative, resolve, sep } from "node:path";
import {
  componentFunctions,
  isBlock,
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
import type { ComponentFact } from "./facts.ts";
import { type ComponentWork, type HostElement, rangeOf, refuse, refuseAt, type Work } from "./index.ts";
import { type ClientListForm, rowBindings } from "./lists.ts";
import type { Names } from "./captures.ts";
import type { RowPart } from "./model.ts";
import { holdsJsx } from "./classify.ts";
import { isHtml } from "./markers.ts";

const openingOf = (element: HostElement): JsxTagged => (isJsxElement(element) ? element.openingElement : element);

export const isFilled = (node: Node | undefined): node is Node => node !== undefined && !isLiteralInitialiser(unwrap(node));

// The parents the HTML parser adds when they are missing, which would move the elements the browser fills.
const parents: ReadonlyMap<string, readonly string[]> = new Map([
  ["tr", ["tbody", "thead", "tfoot"]],
  ["td", ["tr"]],
  ["th", ["tr"]],
  ["col", ["colgroup"]],
]);

// The element of a static component that a client-list row uses. The browser fills it in place, so its structure has to be fixed.
export function partElement(tree: SourceFile, file: string, name: string): HostElement {
  const fn = componentFunctions(tree).get(name === "default" ? "" : name);
  const no = (node: Node, what: string): never => refuseAt(tree, file, node, `${what} in the component \`${name}\`, which a client-list row uses,`, "none");
  if (fn === undefined) return no(tree, "A declaration the compiler cannot follow");
  if (fn.modifiers?.some(({ kind }) => kind === SyntaxKind.AsyncKeyword) === true) no(fn, "`async`");
  const { body } = fn;
  const [first, second] = body !== undefined && isBlock(body) ? body.statements : [];
  if (first !== undefined && !isReturnStatement(first)) no(first, "A statement before the `return`");
  if (second !== undefined) no(second, "A second statement");
  const returned = body !== undefined && isBlock(body) ? (first !== undefined && isReturnStatement(first) ? first.expression : undefined) : body;
  const root = returned === undefined ? undefined : unwrapAll(returned);
  if (root === undefined || !(isJsxElement(root) || isJsxSelfClosingElement(root)) || !isHostTag(openingOf(root))) return no(root ?? fn, "A result other than one host element");
  const [parameter] = fn.parameters;
  if (parameter !== undefined && isObjectBindingPattern(parameter.name)) {
    const computed = parameter.name.elements.find(({ initializer }) => isFilled(initializer));
    if (computed !== undefined) no(computed, "A default that is not a literal");
  }
  walk(fn, (node) => {
    if (runeOf(node) !== undefined) no(node, `A call of \`${runeOf(node)}\``);
    return undefined;
  });
  walk(root, (node) => {
    if (isJsxFragment(node)) no(node, "A fragment");
    if ((isJsxElement(node) || isJsxSelfClosingElement(node)) && !isHostTag(openingOf(node))) no(node, "A component or a tag held in a variable");
    if ((isJsxElement(node) || isJsxSelfClosingElement(node)) && isJsxElement(node.parent) && node !== root) {
      const wanted = parents.get(jsxTagName(openingOf(node)));
      const list = wanted?.map((tag, index) => `${index === 0 ? "" : index === wanted.length - 1 ? " or " : ", "}a \`<${tag}>\``).join("");
      if (wanted?.includes(jsxTagName(node.parent.openingElement)) === false) no(node, `A \`<${jsxTagName(openingOf(node))}>\` that is not in ${list}`);
    }
    if (!isJsxExpression(node) || !isFilled(node.expression)) return undefined;
    if (holdsJsx(node.expression)) no(node, "JSX in an expression");
    if (isJsxElement(node.parent) && significant(node.parent.children).length > 1) no(node, "A text beside other children, rather than one template literal,");
    return false;
  });
  return root;
}

// Where an element stands under the root, as property reads.
export function pathTo(element: Node, root: Node): string {
  if (element === root) return "";
  const { parent } = element;
  if (!isJsxElement(parent)) throw new Error("An element of a row part does not stand in another one.");
  const index = parent.children.filter(isJsxElementLike).indexOf(element as HostElement);
  return `${pathTo(parent, root)}.children[${index}]`;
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
  const found = new Set([...syntax.bindingFor.values()].map(({ element }) => element).filter((element) => element !== root));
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
}

const buildOnly: ReadonlySet<string> = new Set(["key", "ref", "use", "load"]);

// A static component in a row, and the attributes the browser evaluates for it.
export function readPart(work: Work, opening: JsxTagged, fact: ComponentFact): { part: RowPart; filled: JsxAttribute[] } {
  const { input } = work;
  const tag = jsxTagName(opening);
  const no = (node: Node, what: string): never => refuse(work, node, `${what} \`<${tag}>\` in a client-list row`, "none");
  if (isJsxElement(opening.parent) && opening.parent.openingElement === opening && significant(opening.parent.children).length > 0) no(opening.parent, "Children of");
  const filled: JsxAttribute[] = [];
  const literals: { name: string; text: string }[] = [];
  for (const attribute of opening.attributes.properties) {
    if (isJsxSpreadAttribute(attribute)) return no(attribute, "A spread on");
    if (!isJsxAttribute(attribute)) continue;
    const name = jsxAttributeName(attribute);
    if (buildOnly.has(name)) no(attribute, `A \`${name}\` attribute on`);
    const value = attribute.initializer;
    if (value !== undefined && !isJsxExpression(value) && isJsxElementLike(value)) no(value, "JSX in an attribute of");
    if (value !== undefined && isJsxExpression(value) && isFilled(value.expression)) {
      if (holdsJsx(value.expression)) no(value, "JSX in an attribute of");
      filled.push(attribute);
    } else literals.push({ name, text: literalText(attribute) });
  }
  const path = resolve(input.root, fact.file);
  const file = relative(input.root, path).split(sep).join("/");
  partElement(path === resolve(input.root, input.file) ? input.tree : input.session.tree(path), file, fact.name);
  return { part: { marker: -1, tag, file, name: fact.name, literals }, filled };
}

export function literalText({ initializer }: JsxAttribute): string {
  if (initializer === undefined) return "true";
  if (isJsxExpression(initializer)) return initializer.expression?.getText() ?? "undefined";
  return JSON.stringify(decodeReferences((initializer as { text: string } & Node).text));
}
