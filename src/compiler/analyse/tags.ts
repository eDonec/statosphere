import ss1013, { type TagProblem } from "../diagnostics/ss1013.ts";
import { isMediaUrl, isUrlAttribute, newlineEaters, rawTextElements, valueElements, voidElements } from "../html-tables.ts";
import {
  headImportNames,
  identifiersIn,
  isBindingElement,
  isCallExpression,
  isComponentFunction,
  isElementAccessExpression,
  isHostTag,
  isIdentifier,
  isJsxAttribute,
  isJsxElement,
  isJsxExpression,
  isJsxFragment,
  isJsxOpeningElement,
  isJsxSelfClosingElement,
  isJsxSpreadAttribute,
  isPropertyAccessExpression,
  isPropertyAssignment,
  type JsxTagged,
  jsxAttributeName,
  jsxOpenings,
  jsxTagName,
  type Node,
  runeOf,
  significant,
  slotUses,
  unwrapAll,
  walk,
} from "../ts/nodes.ts";
import { isLiveNode } from "./first.ts";
import type { TagKind, Type } from "../ts/queries.ts";
import { contains, liveComponents, reportAt, retryOnce, typesOf, type Work } from "./index.ts";
import { isFailedTag } from "./failed.ts";
import { isInnerName } from "./forms.ts";
import type { TagUse } from "./model.ts";

const elementName = /^[a-z][a-z0-9:._-]*$/;
const layoutElements: ReadonlySet<string> = new Set(["html", "head", "body", "meta"]);
const headEntries: ReadonlySet<string> = new Set(["title", "meta", "link"]);

export function hostNames(tags: readonly TagUse[], opening: JsxTagged): readonly string[] | undefined {
  if (isHostTag(opening)) return [jsxTagName(opening)];
  const at = opening.getStart();
  return tags.find((tag) => tag.opening === at)?.names;
}

export function isHostElement(tags: readonly TagUse[], opening: JsxTagged): boolean {
  return hostNames(tags, opening) !== undefined;
}

function reportTag(work: Work, opening: JsxTagged, problem: TagProblem): void {
  const start = opening.tagName.getStart();
  if (work.diagnostics.some((d) => d.code === ss1013.code && d.start === start)) return;
  reportAt(work, ss1013, opening.tagName, jsxTagName(opening), problem.kind === "names" && slotUses.has(opening) ? { ...problem, slot: true } : problem);
}

// The answer of `rule` for every name a host element can have, or undefined once SS1013 is reported.
export function oneAnswer<T>(work: Work, opening: JsxTagged, rule: (tag: string) => T, subject: string): T | undefined {
  const names = hostNames(work.tags, opening) ?? [];
  const first = names[0];
  if (first === undefined) return undefined;
  const answer = rule(first);
  const second = names.find((name) => rule(name) !== answer);
  if (second === undefined) return answer;
  reportTag(work, opening, { kind: "names", first, second, subject });
  return undefined;
}

function variableTags(work: Work): JsxTagged[] {
  return jsxOpenings(work.input.tree).filter((opening) => !isHostTag(opening));
}

function mayBeLive({ input: { tree, followed, places }, shared }: Work): boolean {
  let found = (followed?.size ?? 0) > 0 || (places?.size ?? 0) > 0 || [...shared.values()].some((fact) => fact.kind === "store" || fact.live);
  walk(tree, (node) => {
    if (found) return false;
    if (isLiveNode(node, () => true)) found = true;
    return undefined;
  });
  return found;
}

// The browser has the element and what it is given, and not the behaviour, so which one it is has to be of the build.
export const givenToBehaviour = (value: Node): Node | undefined => {
  const call = unwrapAll(value);
  const [given, ...more] = isCallExpression(call) && isPropertyAccessExpression(call.expression) && call.expression.name.text === "with" && isIdentifier(call.expression.expression) ? call.arguments : [];
  return more.length === 0 ? given : undefined;
};

export function nodesTypesStepMayAsk(work: Work): Node[] {
  const { tree, pageModule } = work.input;
  const found: Node[] = [...identifiersIn(tree)];
  walk(tree, (node) => {
    if (isPropertyAccessExpression(node)) found.push(node, node.expression);
    else if (isElementAccessExpression(node)) found.push(node, node.expression, node.argumentExpression);
    else if (isBindingElement(node) && node.name !== undefined) found.push(node.name);
    else if (isJsxExpression(node) && node.expression !== undefined) found.push(node.expression, givenToBehaviour(node.expression) ?? node.expression);
    else if (isJsxSpreadAttribute(node)) found.push(node.expression);
    else if (isPropertyAssignment(node)) found.push(node.initializer);
    else if (runeOf(node) === "$state" && isCallExpression(node) && node.arguments[0] !== undefined) found.push(node.arguments[0]);
    else if (isComponentFunction(node, { pageModule }) && node.parameters[0] !== undefined) found.push(node.parameters[0]);
    return undefined;
  });
  return found;
}

export function insideHead(work: Work, opening: JsxTagged): boolean {
  let parent: Node = isJsxSelfClosingElement(opening) ? opening.parent : opening.parent.parent;
  while (isJsxFragment(parent)) parent = parent.parent;
  if (!isJsxElement(parent) || isHostElement(work.tags, parent.openingElement)) return false;
  return headImportNames(work.input.tree).has(jsxTagName(parent.openingElement));
}

export function checkMembers(work: Work, opening: JsxTagged): void {
  oneAnswer(work, opening, (tag) => voidElements.has(tag), "children and the closing tag");
  if (isJsxOpeningElement(opening) && isJsxElement(opening.parent) && significant(opening.parent.children).length > 0) {
    oneAnswer(work, opening, (tag) => (rawTextElements.has(tag) ? tag : ""), "the text inside them");
    if (significant(opening.parent.children)[0]?.text === undefined) oneAnswer(work, opening, (tag) => newlineEaters.has(tag), "a newline at the start of their content");
  }
  for (const attribute of opening.attributes.properties) {
    if (!isJsxAttribute(attribute)) continue;
    const name = jsxAttributeName(attribute).toLowerCase();
    const kind = (tag: string): string => {
      if (!isUrlAttribute(name, tag)) return "";
      return isMediaUrl(name, tag) ? "media" : "url";
    };
    oneAnswer(work, opening, kind, `the \`${name}\` attribute`);
    if (name === "value") oneAnswer(work, opening, (tag) => (valueElements.has(tag) ? tag : ""), "the `value` attribute");
  }
  if (opening.attributes.properties.some(isJsxSpreadAttribute)) {
    oneAnswer(work, opening, (tag) => (valueElements.has(tag) || rawTextElements.has(tag) || newlineEaters.has(tag) || tag === "object" ? tag : isMediaUrl("src", tag) ? "media" : ""), "the attributes a spread can hold");
  }
  if (work.input.rootLayout === true) {
    oneAnswer(work, opening, (tag) => (layoutElements.has(tag) ? tag : ""), "the root layout");
  }
  if (insideHead(work, opening)) {
    oneAnswer(work, opening, (tag) => (headEntries.has(tag) ? tag : ""), "an entry of `<Head>`");
  }
}

function nameTags(work: Work, openings: readonly JsxTagged[], types: ReadonlyMap<Node, Type>): void {
  const { queries, session } = work.input;
  const asked = openings.map((opening) => types.get(opening.tagName) as Type);
  const kinds = queries.tags(asked);
  work.tags = openings.map((opening, index) => {
    const type = asked[index] as Type;
    const kind = kinds[index] as TagKind;
    const at = opening.getStart();
    const use = { opening: at, tag: jsxTagName(opening), ...(isInnerName(opening) && { inner: true as const }) };
    if (slotUses.has(opening) || kind === "component" || kind === "either") return { ...use, names: undefined };
    if (typeof kind !== "string" && kind.every((name) => elementName.test(name))) return { ...use, names: kind };
    if (!isFailedTag(work, opening)) reportTag(work, opening, { kind: "type", type: session.typeToString(type) });
    work.failed.tags.add(at);
    return { ...use, names: undefined };
  });
}

export function findTags(work: Work): void {
  const openings = variableTags(work);
  if (openings.length === 0) return;
  retryOnce(work, () => nameTags(work, openings, typesOf(work, openings.map((opening) => opening.tagName), () => (mayBeLive(work) ? nodesTypesStepMayAsk(work) : []))));
  for (const opening of openings) if (isHostElement(work.tags, opening)) checkMembers(work, opening);
}

export function checkLiveTags(work: Work): void {
  const live = liveComponents(work);
  for (const opening of variableTags(work)) {
    if (!isHostElement(work.tags, opening) || !live.some((component) => contains(component.fn, opening))) continue;
    oneAnswer(work, opening, (tag) => tag === "svg" || tag === "math", "the elements inside them");
  }
}
