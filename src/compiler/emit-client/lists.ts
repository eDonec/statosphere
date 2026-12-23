import type { Binding, ClientList, ComponentModel, Handler, ListBlock, Projection, ProjectionBlock, Range } from "../analyse/model.ts";
import type { Splice } from "../splice.ts";
import { anyMarker, copyCode, indent, lookupName, markerSelector } from "./attach.ts";
import { rowUrlStatements } from "./bindings.ts";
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

// The list whose item or index a handler reads.
export function listOfHandler(component: ComponentModel, handler: Handler): ClientList | undefined {
  const list = component.lists.find(({ marker }) => marker === handler.list);
  return list !== undefined && readParameters(list, handler).includes(true) ? list : undefined;
}

// Declares what the handler reads of its row, and tells whether the pattern may declare more names than that.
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

function writeParameters(out: Splice, list: ClientList, before: readonly string[] = []): void {
  out.insert(`(${before.join(", ")}`);
  list.parameters.forEach(({ pattern }, at) => {
    if (at > 0 || before.length > 0) out.insert(", ");
    out.copy(pattern.start, pattern.end);
  });
  out.insert(") => ");
}

function writeSource(out: Splice, component: ComponentModel, source: string, list: ClientList): void {
  if (list.optional) out.insert("(");
  copyCode(out, component, source, list.source);
  if (list.optional) out.insert(") ?? []");
}

function writeKey(out: Splice, component: ComponentModel, source: string, list: ClientList): void {
  const simple = /^[\w$.]+$/.test(source.slice(list.key.start, list.key.end));
  out.insert(`${indent}const $k${list.marker} = `);
  writeParameters(out, list);
  if (!simple) out.insert("(");
  copyCode(out, component, source, list.key);
  out.insert(simple ? ";\n" : ");\n");
}

function groupsOf(bindings: readonly Binding[]): Binding[][] {
  const found = new Map<number, Binding[]>();
  for (const binding of bindings) found.set(binding.element, [...(found.get(binding.element) ?? []), binding]);
  return [...found.values()];
}

function writeFill(out: Splice, component: ComponentModel, source: string, list: ClientList): void {
  const [one, two] = [indent, indent.repeat(2)];
  const groups = groupsOf(list.bindings);
  const shared = groups.filter(([first]) => first?.element !== list.root).length >= 3;
  out.insert(`${one}const $fill${list.marker} = `);
  writeParameters(out, list, ["$row"]);
  out.insert("{\n");
  if (shared) out.insert(`${two}const $q = ($n) => $row.querySelector(${anyMarker(component)});\n`);
  for (const group of groups) {
    const marker = group[0]?.element as number;
    const found = shared ? `$q(${marker})` : `$row.querySelector(${markerSelector(component, marker)})`;
    const [only] = group;
    const html = list.elements.find((element) => element.marker === marker)?.html ?? true;
    const once = group.length === 1 && only !== undefined && only.target.kind !== "url" && usesElementOnce(only);
    const el = marker === list.root ? "$row" : once ? found : lookupName(marker);
    if (el === lookupName(marker)) out.insert(`${two}const ${el} = ${found};\n`);
    for (const binding of group) {
      if (binding.target.kind === "url") writeUrl(out, component, source, binding, el, list.bindings.indexOf(binding), two);
      else writeStatement(out, component, source, binding, el, two, html);
    }
  }
  out.insert(`${one}};\n`);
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

// The key, the fill and the item of each list, as functions of the instance.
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
