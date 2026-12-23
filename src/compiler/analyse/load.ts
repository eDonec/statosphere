import ss1210 from "../diagnostics/ss1210.ts";
import ss1410 from "../diagnostics/ss1410.ts";
import {
  declaredNames,
  findJsxAttribute,
  importedAs,
  isHostTag,
  isIdentifier,
  isMapCallback,
  isSourceFile,
  type JsxTagged,
  jsxOpenings,
  jsxTagName,
  type Node,
  runeOf,
  type SourceFile,
  walk,
} from "../ts/nodes.ts";
import type { Liveness } from "./facts.ts";
import { liveComponents, refuse, reportAt, type Work } from "./index.ts";
import { isHostElement } from "./tags.ts";

function inMapCallback(node: Node): boolean {
  for (let current = node.parent; current !== undefined && !isSourceFile(current); current = current.parent) if (isMapCallback(current)) return true;
  return false;
}

function holdsState(tree: SourceFile): boolean {
  let found = false;
  walk(tree, (node) => {
    const rune = runeOf(node);
    if (rune === "$state" || rune === "$resource") found = true;
    return found ? false : undefined;
  });
  return found;
}

export function readsFacts(tree: SourceFile): boolean {
  const components = jsxOpenings(tree).filter((opening) => !isHostTag(opening));
  return components.some((opening) => findJsxAttribute(opening, "load") !== undefined) || (components.some(inMapCallback) && holdsState(tree));
}

export function livenessOf(work: Work, opening: JsxTagged): Liveness | undefined {
  const { tree, facts } = work.input;
  const { tagName } = opening;
  if (!isIdentifier(tagName)) return undefined;
  const declared = declaredNames(tree).filter((name) => name.text === tagName.text);
  if (declared.length !== 1) return undefined;
  const imported = importedAs(tree, tagName.text);
  if (imported !== undefined) return facts?.get(imported.specifier)?.get(imported.name);
  const component = work.components.find(({ fn }) => fn === declared[0]?.parent || fn.parent === declared[0]?.parent);
  if (component === undefined) return undefined;
  return component.live ? "live" : "static";
}

export function checkLoad(work: Work): void {
  for (const opening of jsxOpenings(work.input.tree)) {
    const load = findJsxAttribute(opening, "load");
    const use = findJsxAttribute(opening, "use");
    const tag = jsxTagName(opening);
    if (isHostElement(work.tags, opening)) {
      if (load !== undefined && use === undefined) reportAt(work, ss1210, load, tag, "element");
      const root = liveComponents(work).find(({ root }) => root.start === opening.getStart());
      if (use !== undefined && root !== undefined) reportAt(work, ss1410, use, root.name);
      continue;
    }
    if (use !== undefined) refuse(work, use, "The `use` attribute on a component", "none");
    if (load === undefined) continue;
    const liveness = livenessOf(work, opening);
    if (liveness === undefined) refuse(work, load, `The \`load\` attribute on \`<${tag}>\`, a tag whose component the compiler cannot find,`, "none");
    if (liveness === "unknown") {
      refuse(work, load, `The \`load\` attribute on \`<${tag}>\`, whose only client code may be on a tag held in a variable,`, "none");
    }
    if (liveness === "static") reportAt(work, ss1210, load, tag, "component");
  }
}
