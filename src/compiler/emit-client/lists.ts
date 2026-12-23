import { sideOf } from "../analyse/branches.ts";
import type { Binding, ClientList, ComponentModel, Conditional, ConditionalBlock, FlushBlock, Handler, ListBlock, Projection, ProjectionBlock, Range } from "../analyse/model.ts";
import { type Splice, writeIndex } from "../splice.ts";
import { anyMarker, copyCode, indent, lookupName, markerSelector, templateSelector } from "./attach.ts";
import { rowUrlStatements } from "./bindings.ts";
import { writeShows } from "./branches.ts";
import { needsFlush, writeStatement, writeValue } from "./flush.ts";

export function islandText(component: ComponentModel): string {
  const found = component.nested ? '[...$root.querySelectorAll("[data-d]")].at(-1)' : '$root.querySelector("[data-d]")';
  if (component.island === "always") return `${found}.textContent`;
  return component.island === "auto" ? `$root.dataset.p ?? ${found}.textContent` : "$root.dataset.p";
}

export function orderNames(component: ComponentModel): string[] {
  return component.projections.map(({ element }) => `$o${element}`);
}

export function writeProjection(out: Splice, component: ComponentModel, source: string, block: ProjectionBlock, mask: string, outer: string): void {
  const { element, list, source: items, optional } = component.projections[block.projection] as Projection;
  const [rows, shown, at] = [lookupName(element), `$in${element}`, `$at${element}`];
  const guarded = block.mask !== undefined;
  const depth = guarded ? outer + indent : outer;
  if (guarded) out.insert(`${outer}if (${mask} & ${block.mask}) {\n`);
  out.insert(`${depth}const ${shown} = new Set(`);
  copyCode(out, component, source, list);
  out.insert(`${optional ? "?" : ""}.map(($i) => ${rows}[$o${element}[`);
  copyCode(out, component, source, items);
  out.insert(".indexOf($i)]]));\n");
  out.insert(`${depth}let ${at} = ${rows}[0]?.parentNode.firstElementChild;\n`);
  out.insert(`${depth}${rows}.forEach(($el) => ($el.hidden = !${shown}.has($el)));\n`);
  out.insert(`${depth}${shown}.forEach(($el) => {\n`);
  out.insert(`${depth}${indent}while (!${shown}.has(${at})) ${at} = ${at}.nextElementSibling;\n`);
  out.insert(`${depth}${indent}if ($el !== ${at}) ${at}.before($el);\n`);
  out.insert(`${depth}${indent}${shown}.delete($el);\n${depth}});\n`);
  if (guarded) out.insert(`${outer}}\n`);
}

const isWithin = (outer: Range, inner: Range): boolean => outer.start <= inner.start && inner.end <= outer.end;

function readParameters(list: ClientList, handler: Handler): readonly boolean[] {
  const { source } = handler;
  return list.parameters.map(({ reads }) => source.kind === "inline" && reads.some((read) => isWithin(source.fn, read)));
}

export function listOfHandler(component: ComponentModel, handler: Handler): ClientList | undefined {
  const list = component.lists.find(({ marker }) => marker === handler.list);
  return list !== undefined && readParameters(list, handler).includes(true) ? list : undefined;
}

export function writeItem(out: Splice, source: string, list: ClientList, handler: Handler, depth: string): boolean {
  const read = readParameters(list, handler);
  const last = read.lastIndexOf(true);
  out.insert(`${depth}let [`);
  read.slice(0, last + 1).forEach((isRead, at) => {
    const { pattern } = list.parameters[at] as ClientList["parameters"][number];
    if (at > 0) out.insert(", ");
    if (isRead) out.copy(pattern.start, pattern.end);
  });
  out.insert("] = $it;\n");
  return list.parameters.some(({ pattern }, at) => read[at] === true && "{[".includes(source[pattern.start] as string));
}

function writeSource(out: Splice, component: ComponentModel, source: string, list: ClientList): void {
  if (list.optional) out.insert("(");
  copyCode(out, component, source, list.source);
  if (list.optional) out.insert(") ?? []");
}

function writeKey(out: Splice, component: ComponentModel, source: string, list: ClientList): void {
  out.insert(`${indent}const $k${list.marker} = `);
  if (list.literalKey !== undefined) {
    out.insert(`() => ${JSON.stringify(list.literalKey)};\n`);
    return;
  }
  const simple = /^[\w$.]+$/.test(source.slice(list.key.start, list.key.end));
  const read = list.parameters.map(({ reads }) => reads.some((range) => isWithin(list.key, range)));
  const patterns = list.parameters.slice(0, read.lastIndexOf(true) + 1);
  out.insert("(");
  patterns.forEach(({ pattern }, at) => {
    if (at > 0) out.insert(", ");
    if (read[at]) out.copy(pattern.start, pattern.end);
    else out.insert("$x");
  });
  out.insert(") => ");
  if (!simple) out.insert("(");
  copyCode(out, component, source, list.key);
  out.insert(simple ? ";\n" : ");\n");
}

function writeFill(out: Splice, component: ComponentModel, source: string, list: ClientList): void {
  const outside = new Set(list.bindings.filter(({ element }) => element !== list.root && sideOf(list, element) === undefined).map(({ element }) => element));
  const shared = outside.size >= 3;
  out.insert(`${indent}const $fill${list.marker} = `);
  out.insert("($row");
  for (const { pattern } of list.parameters) {
    out.insert(", ");
    out.copy(pattern.start, pattern.end);
  }
  out.insert(") => {\n");
  if (shared) out.insert(`${indent.repeat(2)}const $q = ($n) => $row.querySelector(${anyMarker(component)});\n`);
  writeRowBlocks({ out, component, source, list, shared, named: new Set() }, list.fill, "$row", indent.repeat(2));
  out.insert(`${indent}};\n`);
}

interface Fill {
  out: Splice;
  component: ComponentModel;
  source: string;
  list: ClientList;
  shared: boolean;
  // The elements that have a local already.
  named: Set<number>;
}

function writeRowBlocks(fill: Fill, blocks: readonly FlushBlock[], base: string, depth: string): void {
  for (const block of blocks) {
    if ("bindings" in block) for (const index of block.bindings) writeRowBinding(fill, index, base, depth);
    else if ("sides" in block) writeSides(fill, block, base, depth);
  }
}

function writeRowBinding({ out, component, source, list, shared, named }: Fill, index: number, base: string, depth: string): void {
  const binding = list.bindings[index] as Binding;
  const { element: marker, target } = binding;
  const isBase = marker === list.root || base === lookupName(marker);
  const found = shared && base === "$row" ? `$q(${marker})` : `${base}.querySelector(${markerSelector(component, marker)})`;
  const once = target.kind !== "url" && usesElementOnce(binding) && list.bindings.filter(({ element }) => element === marker).length === 1;
  const el = isBase ? base : once ? found : lookupName(marker);
  if (!isBase && !once && !named.has(marker)) {
    named.add(marker);
    out.insert(`${depth}const ${el} = ${found};\n`);
  }
  if (target.kind === "url") writeUrl(out, component, source, binding, el, index, depth);
  else writeStatement(out, component, source, binding, el, depth, list.elements.find((element) => element.marker === marker)?.html ?? true);
}

// The row tells where a side is: in its template, or right before it.
function writeSides(fill: Fill, block: ConditionalBlock, base: string, depth: string): void {
  const { out, component, source, list } = fill;
  const conditional = list.conditionals[block.conditional] as Conditional;
  const copy = (range: Range): void => copyCode(out, component, source, range);
  const markers = conditional.sides.map(({ marker }) => marker);
  const [first] = markers;
  for (const marker of markers) {
    out.insert(`${depth}const $t${marker} = ${base}.querySelector(${templateSelector(component, marker)});\n`);
    out.insert(`${depth}const $e${marker} = $t${marker}.content.firstChild || $t${marker}.previousSibling;\n`);
  }
  if (markers.length === 1) {
    out.insert(`${depth}const $on${first} = `);
    writeShows(out, copy, conditional.test);
    out.insert(`;\n${depth}if ($on${first} === !!$t${first}.content.firstChild) $on${first} ? $t${first}.before($e${first}) : $t${first}.content.append($e${first});\n`);
  } else {
    out.insert(`${depth}const $n${first} = `);
    writeIndex(out, conditional.test, copy);
    out.insert(";\n");
    markers.forEach((marker, index) => {
      out.insert(`${depth}if ($n${first} !== ${index} && !$t${marker}.content.firstChild) $t${marker}.content.append($e${marker});\n`);
    });
  }
  markers.forEach((marker, index) => {
    const blocks = block.sides[index] ?? [];
    const enters = markers.length > 1 ? `$t${marker}.content.firstChild` : undefined;
    const test = enters === undefined ? `$on${marker}` : `$n${first} === ${index}`;
    if (blocks.length === 0) {
      if (enters !== undefined) out.insert(`${depth}if (${test} && ${enters}) $t${marker}.before($e${marker});\n`);
      return;
    }
    out.insert(`${depth}if (${test}) {\n`);
    if (enters !== undefined) out.insert(`${depth}${indent}if (${enters}) $t${marker}.before($e${marker});\n`);
    writeRowBlocks(fill, blocks, `$e${marker}`, depth + indent);
    out.insert(`${depth}}\n`);
  });
}

function usesElementOnce({ target, shape }: Binding): boolean {
  if (target.kind === "property") return target.name !== "value" || shape !== "number";
  if (target.kind === "style") return target.form === "string" || shape === "string" || shape === "number";
  return target.kind !== "attribute" || shape !== "general";
}

function writeUrl(out: Splice, component: ComponentModel, source: string, binding: Binding, el: string, at: number, depth: string): void {
  if (binding.target.kind !== "url") return;
  out.insert(`${depth}const $u${at} = `);
  writeValue(out, component, source, binding);
  out.insert(";\n");
  for (const statement of rowUrlStatements(binding.target, el, at)) out.insert(`${depth}${statement};\n`);
}

function writeAt(out: Splice, component: ComponentModel, source: string, list: ClientList): void {
  const [one, two] = [indent, indent.repeat(2)];
  out.insert(`${one}const $at${list.marker} = ($el) => {\n${two}const $key = $el.closest("[data-k]").dataset.k;\n${two}const $items = `);
  writeSource(out, component, source, list);
  out.insert(`;\n${two}const $i = $items.findIndex(($x, $n) => String($k${list.marker}($x, $n)) === $key);\n`);
  out.insert(`${two}return $i < 0 ? undefined : [$items[$i], $i];\n${one}};\n`);
}

export function writeListFunctions(out: Splice, component: ComponentModel, source: string): void {
  const flush = needsFlush(component);
  for (const list of component.lists) {
    const finds = component.handlers.some((handler) => listOfHandler(component, handler) === list);
    if (flush || finds) writeKey(out, component, source, list);
    if (flush) writeFill(out, component, source, list);
    if (finds) writeAt(out, component, source, list);
  }
}

export function writeClientList(out: Splice, component: ComponentModel, source: string, block: ListBlock, mask: string, outer: string): void {
  const list = component.lists[block.list] as ClientList;
  const { marker } = list;
  const test = block.mask === undefined ? "" : `if (${mask} & ${block.mask}) `;
  if (!component.dev) {
    out.insert(`${outer}${test}$reconcile($t${marker}, `);
    writeSource(out, component, source, list);
    out.insert(`, $k${marker}, $fill${marker});\n`);
    return;
  }
  const depth = outer + indent;
  out.insert(`${outer}${test}{\n${depth}const $items = `);
  writeSource(out, component, source, list);
  out.insert(`;\n${depth}$keys(${JSON.stringify(component.id)}, ${block.list}, $items.map($k${marker}));\n`);
  out.insert(`${depth}$reconcile($t${marker}, $items, $k${marker}, $fill${marker});\n${outer}}\n`);
}
