import {
  attributeValue,
  type ComponentFunction,
  findJsxAttribute,
  importedAs,
  isBinaryExpression,
  isCallExpression,
  isConditionalExpression,
  isHandlerProp,
  isHostTag,
  isIdentifier,
  isJsxAttribute,
  isJsxElement,
  isJsxExpression,
  isArrowFunction,
  isAssignmentOperator,
  isCalling,
  isFunctionExpression,
  isJsxElementLike,
  isPrefixUnaryExpression,
  isVariableDeclaration,
  declarationAround,
  propAt,
  elementTags,
  groups,
  propsBase,
  type Renaming,
  renamings,
  runeOf,
  slotUses,
  sourceName,
  walk,
  isJsxFragment,
  isJsxSelfClosingElement,
  isObjectBindingPattern,
  isPropertyAccessExpression,
  isReturnStatement,
  type JsxElement,
  type JsxFragment,
  jsxAttributeName,
  type JsxTagged,
  type JsxSelfClosingElement,
  jsxTagName,
  mapCallbackOf,
  type Node,
  openingOf,
  providedContext,
  rootLeaves,
  significant,
  type SourceFile,
  SyntaxKind,
  unwrapAll,
} from "../ts/nodes.ts";
import { contrary, defaultOf, holdsFor, isHeldTag, type PropTest, type Tests, testOf, testsAt, trueWhen, literalText } from "./forms.ts";
import type { Origin, Target } from "./passes.ts";

// What stands in the page where a component writes its result, as far as the text says.
export type Shape =
  | { kind: "none" }
  | { kind: "either"; of: readonly Shape[] }
  // The build comes to it only where the props pass the tests. With `guard`, what is written where they do not is nothing.
  | { kind: "when"; tests: readonly PropTest[]; sure: boolean; guard: boolean; shape: Shape }
  | { kind: "children" }
  // One element, or a value that the text does not show and that the build takes for one. Its component marks it where it takes a handler or one of these values follows state.
  | { kind: "one"; marked: boolean; reads: readonly Origin[] }
  // `nested` is one that a provider or another component holds, so the component around it is not the one that returns it.
  | { kind: "component"; target: Target; at: number; nested: boolean; holds: Shape; given: Given };

// A prop of the component that writes the use, with the code that reads it.
type Handed = Pick<PropTest, "prop" | "spare" | "fallback" | "local"> & { read: string };

// What a use says of its props in its text. `rest` is a spread of the props of the component around it, and `open` one of anything else.
export interface Given {
  props: ReadonlyMap<string, string | Handed | undefined>;
  rest: { read: string; except: readonly string[]; rename: Renaming | undefined } | undefined;
  open: readonly Spread[] | undefined;
}

// An object that a use spreads, with its code where the build can ask it a second time.
interface Spread {
  code: string | undefined;
  rename?: Renaming | undefined;
  // The value of `of` on `<Slot>`, with what the element after `??` has of its own.
  slot?: { value: string; own: ReadonlyMap<string, string | undefined>; isOpen: boolean };
}

// Nothing, a text or several things, at least at times.
const none: Shape = { kind: "none" };

const givenValue = (value: Node | undefined): string | Handed | undefined => {
  if (value === undefined) return "true";
  const node = unwrapAll(value);
  if (elementTags.has(node)) return "{}";
  const prop = propAt(node);
  return prop === undefined ? (literalText(node) ?? local(codeOf(node))) : { prop, read: node.getText(), ...defaultOf(node) };
};

const local = (read: string | undefined): Handed | undefined => (read === undefined ? undefined : { prop: `=${read}`, read: `(${read})`, spare: false, local: true });

const changes: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.AwaitExpression, SyntaxKind.YieldExpression, SyntaxKind.DeleteExpression, SyntaxKind.PostfixUnaryExpression, SyntaxKind.ClassExpression]);
const steps: ReadonlySet<SyntaxKind> = new Set([SyntaxKind.PlusPlusToken, SyntaxKind.MinusMinusToken]);

// The code of a value for the build to ask it a second time, where that does nothing else. Markup and functions, which count as true, are `{}` in it.
function codeOf(value: Node): string | undefined {
  const start = value.getStart();
  let text = value.getText();
  let isPlain = !isJsxAttribute(value.parent);
  const cut: Node[] = [];
  walk(value, (node) => {
    const tag = elementTags.get(node);
    if (tag !== undefined) {
      cut.push(tag.whole);
      return false;
    }
    if (isJsxElementLike(node) || isArrowFunction(node) || isFunctionExpression(node)) {
      cut.push(node);
      return false;
    }
    const declaration = isIdentifier(node) ? declarationAround(node) : undefined;
    const rune = declaration !== undefined && isVariableDeclaration(declaration) && declaration.initializer !== undefined ? runeOf(unwrapAll(declaration.initializer)) : undefined;
    if (isCalling(node) || changes.has(node.kind) || (isPrefixUnaryExpression(node) && steps.has(node.operator)) || (isBinaryExpression(node) && isAssignmentOperator(node.operatorToken.kind)) || (rune !== undefined && rune !== "$state" && rune !== "$derived")) isPlain = false;
    return isPlain;
  });
  for (const node of cut.reverse()) text = `${text.slice(0, node.getStart() - start)}{}${text.slice(node.end - start)}`;
  return isPlain ? text : undefined;
}

function spreadOf(use: JsxElement | JsxSelfClosingElement, expression: Node): Spread {
  const group = groups.get(expression);
  const rename = group?.rename ?? renamings.get(expression);
  const slot = slotUses.get(openingOf(use));
  if (slot?.value !== expression) return { code: group?.rename?.from === undefined ? codeOf(expression) : group.name, rename };
  const value = unwrapAll(expression);
  const left = isBinaryExpression(value) ? value.left : value;
  const attributes = [value, ...(isBinaryExpression(value) ? [unwrapAll(value.right)] : [])].flatMap((side) => elementTags.get(side)?.attributes ?? []);
  const own = new Map(attributes.filter(isJsxAttribute).map((one) => {
    const given = attributeValue(one);
    return [jsxAttributeName(one), given === undefined ? "true" : (literalText(unwrapAll(given)) ?? codeOf(given))];
  }));
  return { code: group?.name, rename, slot: { value: elementTags.has(value) ? "undefined" : left.getText(), own, isOpen: own.size < attributes.length } };
}

// The code for what a prop is after these spreads, where `before` is what stands before them.
function readOf(prop: string, spreads: readonly Spread[], before?: string): string | undefined {
  const key = JSON.stringify(prop);
  const parts = before === undefined ? [] : [`${key}: ${before}`];
  for (const { code, rename, slot } of spreads) {
    const name = sourceName(prop, rename);
    if (slot !== undefined) {
      // Both sides of these are joined, so neither is the value.
      if (slot.isOpen || prop === "class" || prop === "style" || (slot.own.has(prop) && slot.own.get(prop) === undefined)) return undefined;
      const given = code === undefined || name === undefined ? "" : `${code}[${JSON.stringify(name)}] ?? `;
      const own = `${given}(${slot.value} ?? { props: { ${slot.own.has(prop) ? `${key}: ${slot.own.get(prop)}` : ""} } }).props?.[${key}]`;
      parts.push(`...((own) => (own == null ? {} : { ${key}: own }))(${own})`);
      continue;
    }
    if (name === undefined) continue;
    if (code === undefined) return undefined;
    parts.push(name === prop ? `...(${code})` : `...(${JSON.stringify(name)} in ((${code}) ?? {}) ? { ${key}: (${code})[${JSON.stringify(name)}] } : {})`);
  }
  return parts.length === 0 ? "undefined" : `({ ${parts.join(", ")} })[${key}]`;
}

export const givenIn = (node: JsxElement | JsxSelfClosingElement): Given => {
  const { properties } = openingOf(node).attributes;
  const props = new Map<string, string | Handed | undefined>();
  let rest: Given["rest"];
  let isOpen = false;
  const spreads: Spread[] = [];
  for (const entry of properties) {
    if (isJsxAttribute(entry)) {
      props.set(jsxAttributeName(entry), givenValue(attributeValue(entry)));
      continue;
    }
    const spread = spreadOf(node, entry.expression);
    const base = propsBase(unwrapAll(entry.expression));
    if (base === undefined || rest !== undefined || spread.slot !== undefined) isOpen = true;
    else rest = { read: base.name, except: base.except, rename: spread.rename };
    spreads.push(spread);
    for (const [name, before] of props) {
      if (base?.except.includes(name) === true || (spread.rename !== undefined && sourceName(name, spread.rename) === undefined)) continue;
      const read = typeof before === "object" ? before.read : before;
      props.set(name, read === undefined ? undefined : local(readOf(name, [spread], read)));
    }
  }
  const [only, second] = isJsxElement(node) ? significant(node.children) : [];
  if (only !== undefined) props.set("children", second === undefined && isJsxExpression(only.node) ? givenValue(only.node.expression) : "{}");
  return { props, rest, open: isOpen ? spreads : undefined };
};

const valueIn = ({ props, rest, open }: Given, prop: string): string | Handed | undefined => {
  if (props.has(prop)) return props.get(prop);
  if (open !== undefined) return local(readOf(prop, open));
  const name = rest === undefined || rest.except.includes(prop) ? undefined : sourceName(prop, rest.rename);
  return rest === undefined || name === undefined ? "undefined" : { prop: name, read: `${rest.read}[${JSON.stringify(name)}]`, spare: false };
};

// What a use says of a prop, as `literalText` writes it, or undefined where its text does not.
export type Known = (prop: string) => string | undefined;

export const knownIn = (given: Given, outer: Known): Known => (prop) => {
  const found = valueIn(given, prop);
  if (typeof found !== "object") return found;
  const value = outer(found.prop);
  return value === "undefined" && found.spare ? found.fallback : value;
};

export function meets(test: PropTest, known: Known): boolean | undefined {
  const value = known(test.prop);
  const settled = value === "undefined" && test.spare ? test.fallback : value;
  return settled === undefined ? undefined : holdsFor(test, settled);
}

// A result of a component that is something other than one element, with what its props have to be for the build to choose it. Without `sure`, something else decides too.
export type Results = readonly Tests[];

// The test that the component around a use can make of its own props, whether the text settles it, or what leaves it open: what the use gives, or a default of the other component.
export function testIn(test: PropTest, given: Given): PropTest | boolean | "use" | "default" {
  const found = valueIn(given, test.prop);
  if (found === undefined) return "use";
  if (typeof found === "string") return meets(test, () => found) ?? "default";
  if (test.spare && test.fallback === undefined) return "default";
  const fallback = found.spare ? found.fallback : test.fallback;
  const read = test.spare ? `(${found.read} === undefined ? ${test.fallback} : ${found.read})` : found.read;
  return { prop: found.prop, is: test.is, ...(test.value !== undefined && { value: test.value }), spare: found.spare || test.spare, ...(fallback !== undefined && { fallback }), read, ...(found.local === true && { local: true }) };
}

const written: Readonly<Record<PropTest["is"], (read: string, value: string) => string>> = {
  yes: (read) => read,
  no: (read) => `!${read}`,
  same: (read, value) => `${read} === ${value}`,
  other: (read, value) => `${read} !== ${value}`,
  none: (read) => `${read} == null`,
  some: (read) => `${read} != null`,
};

export const testText = ({ is, read = "", value = "" }: PropTest): string => written[is](read, value);

// Whether two tests of one use can both hold, as far as the values they name tell.
export const isPossible = (tests: readonly PropTest[]): boolean => {
  const same = tests.filter(({ is }) => is === "same");
  return tests.every((test) => same.every((one) => one.prop !== test.prop || holdsFor(test, one.value ?? "")) && !tests.some((one) => one.prop === test.prop && one.is === contrary(test).is && one.value === test.value));
};

const useOf = (opening: JsxTagged): JsxElement | JsxSelfClosingElement => (isJsxElement(opening.parent) && opening.parent.openingElement === opening ? opening.parent : (opening as JsxSelfClosingElement));

// A prop that leads to a result, and whether the use gives what does or leaves it out.
interface Chosen {
  prop: string;
  isGiven: boolean;
}

// The first of them that this use comes to for certain. What the text does not settle, the build finds in the finished page.
export const severalAt = (several: Results, opening: JsxTagged): readonly Chosen[] | undefined => {
  const known = knownIn(givenIn(useOf(opening)), () => undefined);
  const found = several.find(({ tests, sure }) => sure && tests.every((test) => meets(test, known) === true))?.tests;
  return found?.map(({ prop, is, spare }) => ({ prop, isGiven: ["yes", "some", "same"].includes(is) ? !spare || known(prop) !== "undefined" : spare && known(prop) !== "undefined" }));
};

// What this use gives to come to such a result, for an error.
export function chosenIn(chosen: readonly Chosen[]): string {
  const names = (wanted: boolean): string[] => [...new Set(chosen.flatMap(({ prop, isGiven }) => (isGiven === wanted ? [`\`${prop}\``] : [])))];
  const given = names(true);
  const missed = names(false).filter((name) => !given.includes(name));
  if (given.length + missed.length === 0) return "";
  return `, which is ${[...(given.length === 0 ? [] : [`given ${given.join(" and ")}`]), ...(missed.length === 0 ? [] : [`without ${missed.join(" and ")}`])].join(", ")} here`;
}

export function shapesOf(tree: SourceFile, fn: ComponentFunction, of: (node: Node) => Origin[]): Shape[] {
  const pattern = fn.parameters[0]?.name;
  const elements = pattern !== undefined && isObjectBindingPattern(pattern) ? pattern.elements : [];
  const named = elements.find((element) => (element.propertyName ?? element.name)?.getText() === "children");
  const rest = elements.find(({ dotDotDotToken }) => dotDotDotToken !== undefined);
  const holdsRest = (node: Node, name: Node | undefined): boolean => isIdentifier(node) && name !== undefined && isIdentifier(name) && node.text === name.text;
  const holdsChildren = (node: Node): boolean => holdsRest(node, pattern) || (named === undefined && holdsRest(node, rest?.name));
  const isChildren = (node: Node): boolean => holdsRest(node, named?.name) || (isPropertyAccessExpression(node) && node.name.text === "children" && holdsChildren(node.expression));

  const inside = (parent: JsxElement | JsxFragment): Shape => {
    const [only, second] = significant(parent.children);
    return only === undefined || second !== undefined || only.text !== undefined ? none : shape(only.node, true);
  };
  const element = (node: JsxElement | JsxSelfClosingElement): Shape => {
    const attributes = openingOf(node).attributes.properties;
    const children = isJsxElement(node) ? significant(node.children).map((child) => child.node).filter(isJsxExpression) : [];
    const marked = attributes.some((entry) => isJsxAttribute(entry) && (isHandlerProp(jsxAttributeName(entry)) || jsxAttributeName(entry) === "ref"));
    return { kind: "one", marked, reads: [...attributes, ...children].flatMap(of) };
  };
  const held = (node: JsxElement | JsxSelfClosingElement): Shape => {
    const opening = openingOf(node);
    if (isJsxElement(node) && significant(node.children).length > 0) return inside(node);
    const given = findJsxAttribute(opening, "children");
    const value = given === undefined ? undefined : attributeValue(given);
    if (value !== undefined) return shape(value, true);
    return opening.attributes.properties.some((entry) => !isJsxAttribute(entry) && holdsChildren(unwrapAll(entry.expression))) ? { kind: "children" } : none;
  };
  const when = ({ tests, sure }: Tests, found: Shape): Shape => (tests.length === 0 && sure ? found : { kind: "when", tests, sure, guard: false, shape: found });
  const shape = (given: Node, nested: boolean): Shape => {
    const node = unwrapAll(isJsxExpression(given) && given.expression !== undefined ? given.expression : given);
    if (isChildren(node)) return { kind: "children" };
    if (isJsxFragment(node)) return inside(node);
    const sideOf = (test: Node, holds: boolean, side: Node): Shape => {
      const tests: PropTest[] = [];
      const sure = trueWhen(test, holds, tests);
      return when({ tests, sure }, shape(side, true));
    };
    if (isConditionalExpression(node)) return { kind: "either", of: [sideOf(node.condition, true, node.whenTrue), sideOf(node.condition, false, node.whenFalse), { kind: "one", marked: false, reads: of(node.condition) }] };
    if (isBinaryExpression(node) && (node.operatorToken.kind === SyntaxKind.QuestionQuestionToken || node.operatorToken.kind === SyntaxKind.BarBarToken)) {
      if (propAt(node.left) === undefined) return { kind: "either", of: [shape(node.left, true), shape(node.right, true)] };
      const [left, right] = node.operatorToken.kind === SyntaxKind.BarBarToken ? (["yes", "no"] as const) : (["some", "none"] as const);
      const side = (is: PropTest["is"], given: Node): Shape => {
        const test = testOf(node.left, { is });
        return when({ tests: test === undefined ? [] : [test], sure: test !== undefined }, shape(given, true));
      };
      return { kind: "either", of: [side(left, node.left), side(right, node.right)] };
    }
    if (!isJsxElement(node) && !isJsxSelfClosingElement(node)) return isIdentifier(node) && node.text === "undefined" ? none : isIdentifier(node) || isPropertyAccessExpression(node) || (isCallExpression(node) && mapCallbackOf(node) === undefined) ? { kind: "one", marked: false, reads: of(node) } : none;
    const opening = openingOf(node);
    if (providedContext(opening) !== undefined) return isJsxElement(node) ? inside(node) : none;
    if (isHostTag(opening)) return element(node);
    const tag = jsxTagName(opening);
    const target: Target | undefined = isHeldTag(tree, opening) ? { held: tag } : isIdentifier(opening.tagName) ? (importedAs(tree, tag) ?? { local: tag }) : undefined;
    return target === undefined ? none : { kind: "component", target, at: opening.getStart(), nested, holds: held(node), given: givenIn(node) };
  };
  return rootLeaves(fn).map(({ node, guard }) => {
    const tests = testsAt(fn, guard && isBinaryExpression(node) ? node.right : node);
    const found = guard && isBinaryExpression(node) ? shape(node.right, false) : isReturnStatement(node) ? none : shape(node, false);
    return guard ? { kind: "when", ...tests, guard, shape: found } : when(tests, found);
  });
}
