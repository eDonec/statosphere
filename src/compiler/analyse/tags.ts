import ss1013, { type TagProblem } from "../diagnostics/ss1013.ts";
import { isMediaUrl, isUrlAttribute, newlineEaters, rawTextElements, valueElements, voidElements } from "../html-tables.ts";
import {
  headImportNames,
  identifiersIn,
  isBinaryExpression,
  isBindingElement,
  isCallExpression,
  isComponentFunction,
  isElementAccessExpression,
  isHostTag,
  isJsxAttribute,
  isJsxElement,
  isJsxExpression,
  isJsxFragment,
  isJsxOpeningElement,
  isJsxSelfClosingElement,
  isJsxSpreadAttribute,
  isLiveSyntax,
  isPropertyAccessExpression,
  isPropertyAssignment,
  type JsxTagged,
  jsxAttributeName,
  jsxOpenings,
  jsxTagName,
  type Node,
  runeOf,
  significant,
  walk,
  SyntaxKind,
} from "../ts/nodes.ts";
import type { TagKind, Type } from "../ts/queries.ts";
import { contains, liveComponents, reportAt, retryOnce, type Work } from "./index.ts";
import { isFailedTag } from "./failed.ts";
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
  reportAt(work, ss1013, opening.tagName, jsxTagName(opening), problem);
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
    if (isLiveSyntax(node, () => true)) found = true;
    return undefined;
  });
  return found;
}

export function nodesTypesStepMayAsk(work: Work): Node[] {
  const { tree, pageModule } = work.input;
  const found: Node[] = [...identifiersIn(tree)];
  walk(tree, (node) => {
    if (isPropertyAccessExpression(node)) found.push(node, node.expression);
    else if (isElementAccessExpression(node)) found.push(node, node.expression, node.argumentExpression);
    else if (isBindingElement(node) && node.name !== undefined) found.push(node.name);
    else if (isJsxExpression(node) && node.expression !== undefined) found.push(node.expression);
    else if (isPropertyAssignment(node)) found.push(node.initializer);
    else if (isBinaryExpression(node) && node.operatorToken.kind === SyntaxKind.AmpersandAmpersandToken) found.push(node.left);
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

function checkMembers(work: Work, opening: JsxTagged): void {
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
    if (kind === "component") return { opening: at, names: undefined };
    if (kind !== "other" && kind.every((name) => elementName.test(name))) return { opening: at, names: kind };
    if (!isFailedTag(work, opening)) reportTag(work, opening, { kind: "type", type: session.typeToString(type) });
    work.failed.tags.add(at);
    return { opening: at, names: undefined };
  });
}

export function findTags(work: Work): void {
  const { session } = work.input;
  const openings = variableTags(work);
  if (openings.length === 0) return;
  const later = mayBeLive(work) ? nodesTypesStepMayAsk(work) : [];
  const nodes = [...new Set<Node>([...openings.map((opening) => opening.tagName), ...later])];
  retryOnce(work, () => {
    const answers = session.types(nodes);
    const types = new Map(nodes.map((node, index) => [node, answers[index] as Type]));
    work.fetched = { generation: session.generation(), types };
    nameTags(work, openings, types);
  });
  for (const opening of openings) if (isHostElement(work.tags, opening)) checkMembers(work, opening);
}

export function checkLiveTags(work: Work): void {
  const live = liveComponents(work);
  for (const opening of variableTags(work)) {
    if (!isHostElement(work.tags, opening) || !live.some((component) => contains(component.fn, opening))) continue;
    oneAnswer(work, opening, (tag) => tag === "svg" || tag === "math", "the elements inside them");
  }
}
