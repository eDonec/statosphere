import { readsBuiltContext } from "./shared.ts";
import ss1210 from "../diagnostics/ss1210.ts";
import ss1410 from "../diagnostics/ss1410.ts";
import {
  type ComponentFunction,
  componentFunctions,
  declaredNames,
  findJsxAttribute,
  importedAs,
  isComponentFunction,
  isHostTag,
  isIdentifier,
  type JsxTagged,
  rootTagOf,
  jsxOpenings,
  jsxTagName,
  runeOf,
  type SourceFile,
  walk,
} from "../ts/nodes.ts";
import { type ComponentFact, givingOf, isLeaf, livenessOf, shareable, splitFollowed, usedAsShared } from "./facts.ts";
import { liveComponents, refuse, reportAt, type Work } from "./index.ts";
import { givenTo } from "./live-props.ts";
import { isHostElement } from "./tags.ts";

function holdsState(tree: SourceFile): boolean {
  let found = false;
  walk(tree, (node) => {
    const rune = runeOf(node);
    if (rune === "$state" || rune === "$resource") found = true;
    return found ? false : undefined;
  });
  return found;
}

export function readsFacts(tree: SourceFile, follows: boolean): boolean {
  const components = jsxOpenings(tree).filter((opening) => !isHostTag(opening));
  if (components.some((opening) => findJsxAttribute(opening, "load") !== undefined)) return true;
  const imported = shareable(tree);
  let reads = false;
  walk(tree, (node) => {
    if (!reads && isComponentFunction(node, { pageModule: true })) reads = usedAsShared(node, imported).size > 0;
    return reads ? false : undefined;
  });
  if (reads) return true;
  if (components.length === 0) return false;
  if (holdsState(tree) || follows || /\$(store|context)\b/.test(tree.text)) return true;
  const givesOf = givingOf(tree);
  const tags = new Set(components.map(jsxTagName));
  const local = componentFunctions(tree);
  return [...local].some(([name, fn]) => {
    const isLive = livenessOf(fn, local) !== "static";
    return (isLive && rootTagOf(fn) !== undefined) || ((tags.has(name) || isLive) && givesOf(fn).from.length > 0);
  });
}

export function mayGive(work: Work, fn: ComponentFunction): boolean {
  const { gives, from } = givingOf(work.input.tree)(fn);
  return gives || from.some(({ specifier, name }) => work.input.facts?.get(specifier)?.get(name)?.kind === "giving");
}

export function factOf(work: Work, opening: JsxTagged): ComponentFact | undefined {
  const { tree, facts } = work.input;
  const { tagName } = opening;
  if (!isIdentifier(tagName)) return undefined;
  const declared = declaredNames(tree).filter((name) => name.text === tagName.text);
  if (declared.length !== 1) return undefined;
  const imported = importedAs(tree, tagName.text);
  if (imported !== undefined) {
    const fact = facts?.get(imported.specifier)?.get(imported.name);
    return fact?.kind === "component" ? fact : undefined;
  }
  const component = work.components.find(({ fn }) => fn === declared[0]?.parent || fn.parent === declared[0]?.parent);
  if (component === undefined) return undefined;
  return { kind: "component", liveness: component.live ? "live" : "static", ...splitFollowed(givenTo(work, component.fn)), file: work.input.file, name: component.name, leaf: isLeaf(component.fn) && !mayGive(work, component.fn), shared: component.channels.length > 0, built: readsBuiltContext(work, component.fn), wraps: rootTagOf(component.fn) !== undefined, late: component.late };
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
    if (use !== undefined) refuse(work, use, "The `use` attribute on a component");
    if (load === undefined) continue;
    const liveness = factOf(work, opening)?.liveness;
    if (liveness === undefined) refuse(work, load, `The \`load\` attribute on \`<${tag}>\`, a tag whose component the compiler cannot find,`);
    if (liveness === "unknown") {
      refuse(work, load, `The \`load\` attribute on \`<${tag}>\`, whose only client code may be on a tag held in a variable,`);
    }
    if (liveness === "static") reportAt(work, ss1210, load, tag, "component");
  }
}
