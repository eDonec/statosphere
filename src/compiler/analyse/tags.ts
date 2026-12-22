import ss1013, { type TagProblem } from "../diagnostics/ss1013.ts";
import { isUrlAttribute, mediaElements, rawTextElements, voidElements } from "../html-tables.ts";
import {
  headImportNames,
  identifiersIn,
  isCallExpression,
  isComponentFunction,
  isHostTag,
  isJsxAttribute,
  isJsxElement,
  isJsxExpression,
  isJsxFragment,
  isJsxOpeningElement,
  isJsxSelfClosingElement,
  isPropertyAccessExpression,
  isPropertyAssignment,
  type JsxTagged,
  jsxAttributeName,
  jsxTagName,
  type Node,
  runeOf,
  significant,
  walk,
} from "../ts/nodes.ts";
import type { TagKind, Type } from "../ts/queries.ts";
import { contains, hasErrors, liveComponents, reportAt, type Work } from "./index.ts";
import type { TagUse } from "./model.ts";

const elementName = /^[a-z][A-Za-z0-9:._-]*$/;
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
  const found: JsxTagged[] = [];
  walk(work.input.tree, (node) => {
    if ((isJsxOpeningElement(node) || isJsxSelfClosingElement(node)) && !isHostTag(node)) found.push(node);
    return undefined;
  });
  return found;
}

function mayBeLive(tree: Node): boolean {
  let found = false;
  walk(tree, (node) => {
    if (found) return false;
    const rune = runeOf(node);
    if (rune === "$state" || rune === "$effect" || rune === "$client" || (isJsxAttribute(node) && /^on/i.test(jsxAttributeName(node)))) found = true;
    return undefined;
  });
  return found;
}

function nodesTypesStepMayAsk(work: Work): Node[] {
  const { tree, pageModule } = work.input;
  const found: Node[] = [...identifiersIn(tree)];
  walk(tree, (node) => {
    if (isPropertyAccessExpression(node)) found.push(node);
    else if (isJsxExpression(node) && node.expression !== undefined) found.push(node.expression);
    else if (isPropertyAssignment(node)) found.push(node.initializer);
    else if (runeOf(node) === "$state" && isCallExpression(node) && node.arguments[0] !== undefined) found.push(node.arguments[0]);
    else if (isComponentFunction(node, { pageModule }) && node.parameters[0] !== undefined) found.push(node.parameters[0]);
    return undefined;
  });
  return found;
}

function insideHead(work: Work, opening: JsxTagged): boolean {
  let parent: Node = isJsxSelfClosingElement(opening) ? opening.parent : opening.parent.parent;
  while (isJsxFragment(parent)) parent = parent.parent;
  if (!isJsxElement(parent) || isHostElement(work.tags, parent.openingElement)) return false;
  return headImportNames(work.input.tree).has(jsxTagName(parent.openingElement));
}

function checkMembers(work: Work, opening: JsxTagged): void {
  oneAnswer(work, opening, (tag) => voidElements.has(tag), "children and the closing tag");
  if (isJsxOpeningElement(opening) && isJsxElement(opening.parent) && significant(opening.parent.children).length > 0) {
    oneAnswer(work, opening, (tag) => (rawTextElements.has(tag) ? tag : ""), "the text inside them");
  }
  for (const attribute of opening.attributes.properties) {
    if (!isJsxAttribute(attribute)) continue;
    const name = jsxAttributeName(attribute).toLowerCase();
    const kind = (tag: string): string => {
      if (!isUrlAttribute(name, tag)) return "";
      return name === "src" && mediaElements.has(tag) ? "media" : "url";
    };
    oneAnswer(work, opening, kind, `the \`${name}\` attribute`);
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
    reportTag(work, opening, { kind: "type", type: session.typeToString(type) });
    return { opening: at, names: undefined };
  });
}

export function findTags(work: Work): void {
  const { tree, session } = work.input;
  const openings = variableTags(work);
  if (openings.length === 0) return;
  const later = mayBeLive(tree) ? nodesTypesStepMayAsk(work) : [];
  const nodes = [...new Set<Node>([...openings.map((opening) => opening.tagName), ...later])];
  for (let attempt = 0; ; attempt += 1) {
    const generation = session.generation();
    try {
      const answers = session.types(nodes);
      const types = new Map(nodes.map((node, index) => [node, answers[index] as Type]));
      work.fetched = { generation: session.generation(), types };
      nameTags(work, openings, types);
      break;
    } catch (error) {
      if (attempt > 0 || session.generation() === generation) throw error;
      work.diagnostics.length = 0;
    }
  }
  if (hasErrors(work)) return;
  for (const opening of openings) if (isHostElement(work.tags, opening)) checkMembers(work, opening);
}

export function checkLiveTags(work: Work): void {
  const live = liveComponents(work);
  for (const opening of variableTags(work)) {
    if (!isHostElement(work.tags, opening) || !live.some((component) => contains(component.fn, opening))) continue;
    oneAnswer(work, opening, (tag) => tag === "svg" || tag === "math", "the elements inside them");
  }
}
