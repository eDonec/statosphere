import type { ComponentModel, Projection, ProjectionBlock } from "../analyse/model.ts";
import type { Splice } from "../splice.ts";
import { copyCode, indent, lookupName } from "./attach.ts";

export function islandText(component: ComponentModel): string {
  const found = component.nested ? '[...$root.querySelectorAll("[data-d]")].at(-1)' : '$root.querySelector("[data-d]")';
  if (component.island === "always") return `${found}.textContent`;
  return component.island === "auto" ? `$root.dataset.p ?? ${found}.textContent` : "$root.dataset.p";
}

export function orderNames(component: ComponentModel): string[] {
  return component.projections.map(({ element }) => `$o${element}`);
}

export function writeRowMaps(out: Splice, component: ComponentModel, source: string): void {
  for (const { element, source: items } of component.projections) {
    out.insert(`${indent}const $row${element} = new Map($o${element}.map(($i, $n) => [`);
    copyCode(out, component, source, items);
    out.insert(`[$i], ${lookupName(element)}[$n]]));\n`);
  }
}

// The first child that is a row on show is the next place to fill, so what stands around the rows never moves.
export function writeProjection(out: Splice, component: ComponentModel, source: string, block: ProjectionBlock, mask: string, outer: string): void {
  const { element, list } = component.projections[block.projection] as Projection;
  const [rows, shown, at] = [lookupName(element), `$in${element}`, `$at${element}`];
  const guarded = block.mask !== undefined;
  const depth = guarded ? outer + indent : outer;
  if (guarded) out.insert(`${outer}if (${mask} & ${block.mask}) {\n`);
  out.insert(`${depth}const ${shown} = new Set(`);
  copyCode(out, component, source, list);
  out.insert(`.map(($i) => $row${element}.get($i)));\n`);
  out.insert(`${depth}let ${at} = ${rows}[0]?.parentNode.firstElementChild;\n`);
  out.insert(`${depth}${rows}.forEach(($el) => ($el.hidden = !${shown}.has($el)));\n`);
  out.insert(`${depth}${shown}.forEach(($el) => {\n`);
  out.insert(`${depth}${indent}while (!${shown}.has(${at})) ${at} = ${at}.nextElementSibling;\n`);
  out.insert(`${depth}${indent}if ($el === ${at}) ${at} = ${at}.nextElementSibling;\n`);
  out.insert(`${depth}${indent}else ${at}.before($el);\n${depth}});\n`);
  if (guarded) out.insert(`${outer}}\n`);
}
