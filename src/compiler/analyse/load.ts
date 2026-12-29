import { chosenIn, severalAt } from "./shapes.ts";
import { readsBuiltContext } from "./shared.ts";
import ss1210 from "../diagnostics/ss1210.ts";
import {
  genericProps,
  type ComponentFunction,
  componentFunctions,
  declaredUnder,
  findJsxAttribute,
  importedAs,
  isComponentFunction,
  isHostTag,
  isIdentifier,
  isJsxSpreadAttribute,
  type JsxTagged,
  rootTagsOf,
  jsxOpenings,
  jsxTagName,
  runeOf,
  type SourceFile,
  walk,
  slotUses,
} from "../ts/nodes.ts";
import { type ComponentFact, givingOf, isLeaf, picksOf, livenessOf, shareable, splitFollowed, usedAsShared } from "./facts.ts";
import { placeOf } from "./components.ts";
import { isFailedTag } from "./failed.ts";
import { contains, reportAt, reportForm, type Work } from "./index.ts";
import { givenByAny } from "./live-props.ts";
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
    return (isLive && rootTagsOf(fn).length > 0) || ((tags.has(name) || isLive) && givesOf(fn).from.length > 0);
  });
}

export function mayGive(work: Work, fn: ComponentFunction): boolean {
  const { gives, from } = givingOf(work.input.tree)(fn);
  return gives || from.some(({ specifier, name }) => work.input.facts?.get(specifier)?.get(name)?.kind === "giving");
}

export function factOf(work: Work, opening: JsxTagged): ComponentFact | undefined {
  const { tree, facts } = work.input;
  const { tagName } = opening;
  const picked = work.components.find(({ facts: held, fn }) => held.size > 0 && contains(fn, opening))?.facts.get(jsxTagName(opening));
  if (picked !== undefined) return picked;
  if (!isIdentifier(tagName)) return undefined;
  const declared = declaredUnder(tree, tagName.text);
  if (declared.length !== 1) return undefined;
  const imported = importedAs(tree, tagName.text);
  if (imported !== undefined) {
    const fact = facts?.get(imported.specifier)?.get(imported.name);
    return fact?.kind === "component" ? fact : undefined;
  }
  const component = work.components.find(({ fn }) => fn === declared[0]?.parent || fn.parent === declared[0]?.parent);
  if (component === undefined) return undefined;
  const forms = component.live ? component.forms : 1;
  return { ...(forms > 1 && { forms }), ...picksOf(component.fn), ...(component.syntax.makes.length > 0 && { makes: component.syntax.makes }), kind: "component", liveness: component.live ? "live" : "static", ...splitFollowed(givenByAny(work, component.fn)), file: work.input.file, name: component.name, calls: [...(component.place?.calls ?? [])].sort(), generics: genericProps(component.fn), leaf: isLeaf(component.fn) && !mayGive(work, component.fn), shared: component.channels.length > 0, built: readsBuiltContext(work, component.fn), late: component.late, several: placeOf(work, component.fn)?.several ?? (component.rootless ? [{ tests: [], sure: true }] : []), ends: component.place?.ends === true, ids: component.place?.ids === true, heard: component.place?.heard?.values ?? [], met: component.place?.heard?.met === true, again: placeOf(work, component.fn)?.again === true, asked: placeOf(work, component.fn)?.asked ?? [], always: placeOf(work, component.fn)?.always ?? [], runs: placeOf(work, component.fn)?.runs ?? [] };
}

export function checkLoad(work: Work): void {
  for (const opening of jsxOpenings(work.input.tree)) {
    const load = findJsxAttribute(opening, "load");
    const use = findJsxAttribute(opening, "use");
    const tag = jsxTagName(opening);
    if (isHostElement(work.tags, opening)) {
      if (load !== undefined && use === undefined && !opening.attributes.properties.some(isJsxSpreadAttribute)) reportAt(work, ss1210, load, tag, "element");
      continue;
    }
    if (isFailedTag(work, opening)) continue;
    if (use !== undefined && !slotUses.has(opening)) {
      reportForm(work, use, "The `use` attribute on a component", "A behaviour runs on one element, and a component may write any.", `Write it on an element around the component: \`<div ${use.getText()}><${tag} … /></div>\`, or on the element inside \`${tag}\`.`);
    }
    if (load === undefined) continue;
    const fact = factOf(work, opening);
    const several = fact?.liveness === "live" ? severalAt(fact.several, opening) : undefined;
    if (several !== undefined) {
      const chosen = chosenIn(several);
      reportForm(
        work,
        load,
        `The \`load\` attribute on \`<${tag}>\`${chosen === "" ? ", which has no element of its own" : `${chosen} and has no element of its own then`},`,
        "It returns a provider or several elements there, and nothing of those can come into view or be touched. The components inside it read what it provides, so it starts with the page.",
        `Remove \`load\`, or write it on a component inside \`<${tag}>\` that uses no live context.`,
      );
      continue;
    }
    const liveness = fact?.liveness;
    if (liveness === undefined) {
      reportForm(
        work,
        load,
        `The \`load\` attribute on \`<${tag}>\`, a tag whose component the compiler cannot find,`,
        "`load` says when the script of a live component starts, so the compiler has to know the component. It follows a name to a function in this module or an imported one, and no further.",
        `Use the component by the name it is declared with, imported with \`import { Name } from "./name";\`, and not through an object, a \`const\` or a package. If \`<${tag}>\` has no script of its own, remove \`load\`.`,
      );
    }
    if (liveness === "unknown") {
      reportForm(
        work,
        load,
        `The \`load\` attribute on \`<${tag}>\`, whose only client code may be on a tag held in a variable,`,
        "Whether that tag is an element depends on a type, which is not known from another module.",
        `Write an element by its own name in \`${tag}\`, such as \`<button onClick={…}>\`, or remove \`load\`.`,
      );
    }
    if (liveness === "static") reportAt(work, ss1210, load, tag, "component");
  }
}
