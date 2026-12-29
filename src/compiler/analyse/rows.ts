import { type ComponentFunction, handlerIn, isBinaryExpression, isConditionalExpression, isHostTag, isJsxAttribute, isJsxElement, isJsxFragment, isJsxSelfClosingElement, isJsxSpreadAttribute, isMapCallback, isObjectBindingPattern, attributeValue, type JsxTagged, type Node, runeOf, significant, walk } from "../ts/nodes.ts";
import type { ClientList, ComponentModel } from "./model.ts";

const isJsx = (node: Node): boolean => isJsxElement(node) || isJsxSelfClosingElement(node) || isJsxFragment(node);

function holds(root: Node, matches: (node: Node) => boolean): boolean {
  let found = false;
  walk(root, (node) => {
    found ||= matches(node);
    return found ? false : undefined;
  });
  return found;
}

const starting: ReadonlySet<string | undefined> = new Set(["$effect", "$resource", "$use"]);

// A component that starts work and takes a rest of its props has no list of names that the row could pass it by.
export function takesUnnamed(fn: ComponentFunction): boolean {
  const pattern = fn.parameters[0]?.name;
  return pattern !== undefined && isObjectBindingPattern(pattern) && pattern.elements.some(({ dotDotDotToken }) => dotDotDotToken !== undefined) && holds(fn, (node) => starting.has(runeOf(node)));
}

function isPlainlyGiven(opening: JsxTagged): boolean {
  const { parent } = opening;
  if (isJsxElement(parent) && parent.openingElement === opening && significant(parent.children).length > 0) return false;
  return opening.attributes.properties.every((attribute) => {
    if (isJsxSpreadAttribute(attribute) || !isJsxAttribute(attribute)) return false;
    const value = attributeValue(attribute);
    const { written, props, unknown } = handlerIn(attribute, undefined);
    return !written && props.length === 0 && unknown.length === 0 && (value === undefined || !holds(value, isJsx));
  });
}

// Whether what a row gives a component, or where it stands there, needs the component that has its own script. SPEC 11.2 has the rule.
export function isWholeUse(opening: JsxTagged): boolean {
  if (!isPlainlyGiven(opening)) return true;
  const element: Node = isJsxElement(opening.parent) && opening.parent.openingElement === opening ? opening.parent : opening;
  let inElement = false;
  let isSide = false;
  let node: Node = element;
  for (; node.parent !== undefined && !isMapCallback(node); node = node.parent) {
    const { parent } = node;
    const outer = isJsxElement(parent) ? parent.openingElement : isJsxSelfClosingElement(parent) ? parent : undefined;
    if (outer !== undefined && !isHostTag(outer)) return true;
    inElement ||= outer !== undefined;
    isSide ||= !inElement && (isConditionalExpression(parent) || isBinaryExpression(parent));
  }
  return isSide && inElement;
}

interface Lists<T> {
  lists: readonly T[];
}

// Every list of a component: those in rows of others, and each of the elements that a row of one can be.
export function listsIn<T extends Lists<T> & { shapes: readonly T[] }>({ lists }: Lists<T>): T[] {
  return lists.flatMap((list) => [list, ...list.shapes]).flatMap((list) => [list, ...listsIn(list)]);
}

// Whether the rows of a list need a first pass when the script starts, which writes what each of them holds.
export const hasInstances = (list: ClientList): boolean => list.keeps || [list, ...list.shapes].some(({ parts }) => parts.some(({ instance }) => instance));

// A component with a script of its own in a row of the build, which can start before the row is filled: the row gives it no function.
export const wokenAlone = ({ gives, controls }: Pick<ComponentModel, "gives" | "controls">, marker: number): boolean => controls.shown.includes(marker) && !gives.some(({ element }) => element === marker);

// The lists whose rows hold a control that a visitor may have changed before the script, and that need the row to be filled for it.
export function metLists<List extends ClientList>({ lists, gives, controls }: { lists: readonly List[] } & Pick<ComponentModel, "gives" | "controls">): List[] {
  const met = new Set(controls.meets.map(({ binding }) => binding));
  return lists.filter((list) => listsIn({ lists: [list as ClientList] }).some(({ elements, bindings, parts }) => elements.some(({ marker }) => controls.shown.includes(marker) && !wokenAlone({ gives, controls }, marker)) || parts.some((part) => part.met) || bindings.some((binding) => met.has(binding))));
}

// Whether a row that the build wrote can take the template of a list in it from the template of the row.
export function borrowsTemplate({ lists }: Pick<ComponentModel, "lists">, outer: ClientList, inner: ClientList): boolean {
  const isTop = lists.some(({ marker }) => marker === outer.marker);
  return inner.scope === undefined && [inner, ...listsIn(inner), ...inner.shapes].every(({ ids }) => !ids) && (!isTop || (outer.each === "one" && outer.scope === undefined));
}
