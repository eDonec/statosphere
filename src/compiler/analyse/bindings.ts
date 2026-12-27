import { literalText } from "./parts.ts";
import ss1012 from "../diagnostics/ss1012.ts";
import ss1030 from "../diagnostics/ss1030.ts";
import { ariaProperties, booleanAttributes, compilerAttributes, isMediaUrl, isUrlAttribute, reflectedProperties } from "../html-tables.ts";
import type { Type } from "../ts/queries.ts";
import {
  type Expression,
  headImportNames,
  identifiersIn,
  entryOf,
  isArrayLiteralExpression,
  isBinaryExpression,
  isConditionalExpression,
  isIdentifier,
  isJsxAttribute,
  isJsxElement,
  isJsxExpression,
  isLiteralInitialiser,
  isObjectLiteralExpression,
  isSourceFile,
  isStringLiteral,
  type JsxAttribute,
  type JsxExpression,
  type JsxTagged,
  jsxAttributeName,
  jsxTagName,
  type Node,
  type ObjectLiteralExpression,
  SyntaxKind,
  significant,
  unwrap,
  walk,
} from "../ts/nodes.ts";
import { checkBranchPosition } from "./branches.ts";
import type { Names } from "./captures.ts";
import { callsMask, maskOf } from "./classify.ts";
import { inputType, isControl } from "./controls.ts";
import { placeInFlush } from "./flush.ts";
import { type BindingSyntax, type ComponentWork, type HostElement, liveComponents, rangeOf, refuse, reportAt, type Work } from "./index.ts";
import { checkListPosition, checkRowControl, isRowText } from "./lists.ts";
import { isHtml } from "./markers.ts";
import type { Binding, BindingTarget, ClassEntry, Shape } from "./model.ts";
import { isState } from "./live-props.ts";
import { stateOf } from "./resource.ts";
import { holdBindings } from "./spreads.ts";
import { hostNames, isHostElement, oneAnswer } from "./tags.ts";

const reserved: ReadonlySet<string> = new Set(compilerAttributes);
const scriptUrls: ReadonlySet<string> = new Set(["src", "href", "xlink:href"]);
const unwrappable: ReadonlySet<string> = new Set(["option", "textarea", "title"]);

export function checkReserved(work: Work): void {
  walk(work.input.tree, (node) => {
    if (!isJsxAttribute(node) || !isHostElement(work.tags, node.parent.parent as JsxTagged)) return undefined;
    const name = jsxAttributeName(node);
    if (!reserved.has(name.toLowerCase())) return undefined;
    reportAt(work, ss1012, node.name, name);
    return undefined;
  });
}

function refuseClass(work: Work, node: Node): never {
  return refuse(work, node, "A `class` binding that is not a string or an array or object literal of class names");
}

function refuseStyle(work: Work, node: Node): never {
  return refuse(work, node, "A `style` binding that is not a string or an object literal of plain entries");
}

function isClassArrayEntry(entry: Node): boolean {
  const inner = unwrap(entry);
  if (isStringLiteral(inner)) return true;
  if (isBinaryExpression(inner)) {
    return inner.operatorToken.kind === SyntaxKind.AmpersandAmpersandToken && isStringLiteral(unwrap(inner.right));
  }
  return isConditionalExpression(inner) && isStringLiteral(unwrap(inner.whenTrue)) && isStringLiteral(unwrap(inner.whenFalse));
}

function keyedValue(entry: Node): { key: string; value: Node } | undefined {
  const found = entryOf(entry);
  if (found === undefined || !(isIdentifier(found.name) || isStringLiteral(found.name))) return undefined;
  return { key: found.name.text, value: found.value };
}

function classEntries(work: Work, value: Node): ClassEntry[] | undefined {
  if (isArrayLiteralExpression(value)) {
    return value.elements.map((entry) => {
      if (!isClassArrayEntry(entry)) refuseClass(work, entry);
      return { name: undefined, value: rangeOf(entry) };
    });
  }
  if (!isObjectLiteralExpression(value)) return undefined;
  return value.properties.map((entry) => {
    const { key, value: given } = keyedValue(entry) ?? refuseClass(work, entry);
    return { name: key, value: rangeOf(given) };
  });
}

function add(component: ComponentWork, nodes: Node[], found: BindingSyntax, target: BindingTarget, value: Node, mask: number): void {
  const binding: Binding = { element: -1, target, expression: rangeOf(value), shape: "general", mask };
  (found.inRow?.model.bindings ?? component.bindings).push(binding);
  component.syntax.bindingFor.set(binding, { ...found, value });
  nodes.push(value);
}

function addPass(component: ComponentWork, nodes: Node[], found: BindingSyntax, attribute: JsxAttribute, value: Node): void {
  const attributes = found.pass?.attributes ?? [];
  const given = attributes.flatMap((entry, slot) => (entry === undefined || isState(entry) ? [] : [{ entry, slot }]));
  const isExpression = (entry: JsxAttribute): boolean => entry.initializer !== undefined && isJsxExpression(entry.initializer);
  const isFirst = given.find(({ entry }) => isExpression(entry))?.entry === attribute;
  for (const { entry, slot } of given) {
    if (entry === attribute) add(component, nodes, found, { kind: "pass", slot, text: undefined }, value, found.reads);
    else if (isFirst && !isExpression(entry)) {
      component.bindings.push({ element: -1, target: { kind: "pass", slot, text: literalText(entry) }, expression: rangeOf(entry), shape: "general", mask: found.reads });
      component.syntax.bindingFor.set(component.bindings.at(-1) as Binding, { ...found, value: entry });
    }
  }
}

function styleEntries(work: Work, component: ComponentWork, names: Names, nodes: Node[], found: BindingSyntax, value: ObjectLiteralExpression): void {
  for (const entry of value.properties) {
    const { key: property, value: initialiser } = keyedValue(entry) ?? refuseStyle(work, entry);
    const read = maskOf(component, names, initialiser);
    const mask = read.reads | callsMask(read.calls, "reads");
    if (found.inRow === undefined ? mask !== 0 : !isLiteralInitialiser(unwrap(initialiser))) add(component, nodes, found, { kind: "style", form: "literal", property }, initialiser, mask);
  }
}

function checkScript(work: Work, expression: JsxExpression): void {
  const { parent } = expression;
  const inText = isJsxElement(parent);
  if (!inText && !(isJsxAttribute(parent) && scriptUrls.has(jsxAttributeName(parent).toLowerCase()))) return;
  const opening = inText ? parent.openingElement : (parent.parent.parent as JsxTagged);
  if (hostNames(work.tags, opening)?.includes("script") === true) refuse(work, inText ? expression : parent, "A binding on a `<script>` element");
}

function insideHead(work: Work, expression: Node, heads: ReadonlySet<string>): boolean {
  for (let current = expression.parent; current !== undefined && !isSourceFile(current); current = current.parent) {
    if (isJsxElement(current) && !isHostElement(work.tags, current.openingElement) && heads.has(jsxTagName(current.openingElement))) return true;
  }
  return false;
}

function reportHead(work: Work, names: Names, expression: JsxExpression): void {
  const read = identifiersIn(expression).find((id) => names.get(id)?.own !== undefined) ?? expression;
  const name = isIdentifier(read) ? read.text : "";
  reportAt(work, ss1030, expression, name);
}

export function findBindings(work: Work, names: Names): readonly Node[] {
  const nodes: Node[] = [];
  const heads = headImportNames(work.input.tree);
  for (const component of liveComponents(work)) {
    const { syntax } = component;
    for (const found of syntax.bindings) {
      const { expression } = found;
      if (heads.size > 0 && insideHead(work, expression, heads)) {
        reportHead(work, names, expression);
        continue;
      }
      if (found.branch !== undefined) {
        checkBranchPosition(work, component, expression);
        continue;
      }
      if (found.list !== undefined || found.clientList !== undefined) {
        checkListPosition(work, component, expression, found.list === undefined ? "A client list" : "A projection");
        continue;
      }
      if (found.key === true) continue;
      if (found.bare === true) {
        add(component, nodes, found, { kind: "part", prop: undefined }, expression, 0);
        continue;
      }
      checkScript(work, expression);
      const value = expression.expression as Expression;
      const parent = expression.parent;
      if (found.pass !== undefined) {
        addPass(component, nodes, found, parent as JsxAttribute, value);
        continue;
      }
      if (found.part !== undefined) {
        add(component, nodes, found, { kind: "part", prop: jsxAttributeName(parent as JsxAttribute) }, value, found.reads);
        continue;
      }
      if (isJsxAttribute(parent)) {
        const opening = parent.parent.parent as JsxTagged;
        const name = jsxAttributeName(parent);
        const lower = name.toLowerCase();
        if (name === "use" || name === "load") refuse(work, parent, `State read in the \`${name}\` attribute, which only the build evaluates,`);
        const tags = hostNames(work.tags, opening) ?? [];
        const control = oneAnswer(work, opening, (name) => isControl(name, lower), `\`${lower}\` bound to state`);
        if (control === undefined) continue;
        if (control) {
          if (found.inRow !== undefined && work.input.part === undefined) checkRowControl(work, names, parent, value);
          const bound = stateOf(names, unwrap(value));
          if (bound?.local !== undefined && bound.origin === undefined) refuse(work, parent, `\`${lower}\` bound to a member of a resource alone`);
          if (lower === "value" && inputType(opening) === "file") refuse(work, parent, "`value` bound to state on a file input, which a page may not set,");
          add(component, nodes, { ...found, control }, { kind: "property", name: lower }, value, found.reads);
          continue;
        }
        if (lower === "srcdoc") refuse(work, parent, found.inRow === undefined ? "An `srcdoc` attribute bound to state" : "An `srcdoc` attribute filled in a client-list row");
        const inner = unwrap(value);
        if (tags.some((name) => isUrlAttribute(lower, name))) {
          add(component, nodes, found, { kind: "url", name: lower, media: tags.every((name) => isMediaUrl(lower, name)) }, value, found.reads);
        } else if (lower === "class") {
          const entries = classEntries(work, inner);
          const target: BindingTarget = entries === undefined ? { kind: "class", form: "string" } : { kind: "class", form: "literal", entries };
          add(component, nodes, found, target, value, found.reads);
        } else if (lower === "style" && isObjectLiteralExpression(inner)) {
          styleEntries(work, component, names, nodes, found, inner);
        } else if (lower === "style") {
          add(component, nodes, found, { kind: "style", form: "string" }, value, found.reads);
        } else {
          add(component, nodes, found, { kind: "attribute", name }, value, found.reads);
        }
        continue;
      }
      if (!isJsxElement(parent)) {
        refuse(work, expression, "A text binding that is not a child of a host element or of a component");
      }
      const host = isHostElement(work.tags, parent.openingElement);
      if (!host || significant(parent.children).length !== 1) {
        const tag = jsxTagName(parent.openingElement);
        const bare = host && oneAnswer(work, parent.openingElement, (name) => unwrappable.has(name), found.inRow === undefined ? "text bound to state beside other children" : "text filled beside other children");
        if (bare === undefined) continue;
        if (bare || !isHtml(work, expression, component.syntax.rootElement as HostElement)) {
          refuse(work, expression, `A text binding that needs a \`<span>\` wrapper in \`<${tag}>\``);
        }
        found.element = expression;
      }
      add(component, nodes, found, { kind: "text" }, value, found.reads);
    }
    nodes.push(...holdBindings(work, component));
    component.bindings.sort((a, b) => a.expression.start - b.expression.start);
    for (const { bindings } of component.lists) bindings.sort((a, b) => placeInFlush(component, a) - placeInFlush(component, b));
  }
  return nodes;
}

function attributeTarget(name: string, tags: readonly string[], html: boolean, shape: Shape): BindingTarget {
  const lower = name.toLowerCase();
  const reflected = reflectedProperties.get(lower);
  if (reflected !== undefined && html && shape === reflected.shape && tags.every((tag) => reflected.elements?.has(tag) ?? true)) {
    return { kind: "property", name: reflected.property };
  }
  const aria = ariaProperties.get(lower);
  if (aria !== undefined) return { kind: "aria", property: aria };
  if (booleanAttributes.has(lower)) return { kind: "boolean", name };
  return { kind: "attribute", name };
}

export function setShapes(work: Work, types: ReadonlyMap<Node, Type>): void {
  for (const component of liveComponents(work)) {
    const root = component.syntax.rootElement as HostElement;
    for (const [binding, found] of component.syntax.bindingFor) {
      const node = found.value ?? (found.expression.expression as Node);
      const { held } = binding;
      const given = types.get(node);
      const type = held === undefined || binding.target.kind === "pass" || given === undefined ? given : work.input.queries.member(given, held.prop);
      binding.shape = type === undefined ? "general" : work.input.queries.shape(type);
      const { target, shape } = binding;
      if (target.kind === "text" && found.inRow !== undefined && !isRowText(work, node, type)) continue;
      if (target.kind === "text" && shape !== "string" && shape !== "number") {
        refuse(work, node, "A text binding whose type is not `string` or `number`");
      }
      if (target.kind === "class" && target.form === "string" && shape !== "string") refuseClass(work, node);
      if (target.kind === "style" && target.form === "string" && shape !== "string") refuseStyle(work, node);
      if (target.kind === "attribute") {
        const { parent } = found.expression;
        const opening = (held === undefined ? parent.parent.parent : parent.parent) as JsxTagged;
        if (held !== undefined && /^(class|style)$/i.test(held.prop) && (type === undefined || !work.input.queries.plain(type))) refuse(work, node, `A spread that holds the live prop \`${held.prop}\`, whose type is not a string,`);
        binding.target = attributeTarget(target.name, hostNames(work.tags, opening) ?? [], isHtml(work, found.element, root), shape);
      }
    }
  }
}
