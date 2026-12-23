import { sideOf } from "../analyse/branches.ts";
import { isWithin } from "../analyse/index.ts";
import type { Binding, ClientList, ComponentModel, Conditional, ConditionalBlock, FlushBlock, Handler, ListBlock, Projection, ProjectionBlock, Range, RowPart } from "../analyse/model.ts";
import { createSplice, type Splice, writeIndex } from "../splice.ts";
import { anyMarker, copyCode, indent, lookupName, markerSelector, templateSelector } from "./attach.ts";
import { bindingStatement, mediaFlag, rowUrlLines } from "./bindings.ts";
import { writeShows } from "./branches.ts";
import { hasStarted, pulls } from "./shared.ts";
import { needsFlush, writeStatement, writeValue } from "./flush.ts";

const elementSlot = "\u0000";

export function islandText(component: ComponentModel): string {
  const found = component.hosts ? '[...$root.querySelectorAll("[data-d]")].at(-1)' : '$root.querySelector("[data-d]")';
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

function findsItem(component: ComponentModel, list: ClientList): boolean {
  return component.handlers.some((handler) => listOfHandler(component, handler) === list);
}

function sharesSource(component: ComponentModel, source: string, list: ClientList): boolean {
  if (!needsFlush(component) || !findsItem(component, list)) return false;
  const copy = createSplice(source);
  copyCode(copy, component, source, list.source);
  return !/^[\w$.]+(?:\(\))?$/.test(copy.finish().text);
}

function copySource(out: Splice, component: ComponentModel, source: string, list: ClientList): void {
  if (list.optional) out.insert("(");
  copyCode(out, component, source, list.source);
  if (list.optional) out.insert(") ?? []");
}

function writeSource(out: Splice, component: ComponentModel, source: string, list: ClientList): void {
  if (sharesSource(component, source, list)) out.insert(`$s${list.marker}()`);
  else copySource(out, component, source, list);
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

export function writeFill(out: Splice, component: ComponentModel, source: string, list: ClientList, name = `${indent}const $fill${list.marker}`, outer = indent, before?: () => void): void {
  const outside = new Set(list.bindings.filter(({ element }) => element !== list.root && sideOf(list, element) === undefined).map(({ element }) => element));
  const shared = outside.size >= 3 && list.elements.every(({ path }) => path === undefined);
  out.insert(`${name} = ($row`);
  for (const { pattern } of list.parameters) {
    out.insert(", ");
    out.copy(pattern.start, pattern.end);
  }
  out.insert(") => {\n");
  if (shared) out.insert(`${outer}${indent}const $q = ($n) => $row.querySelector(${anyMarker(component)});\n`);
  before?.();
  writeRowBlocks({ out, component, source, list, shared, declared: new Set() }, list.fill, "$row", outer + indent);
  out.insert(`${outer}};\n`);
}

export function writeInstanceFill(out: Splice, component: ComponentModel, source: string, list: ClientList, depth: string): void {
  writeRowBlocks({ out, component, source, list, shared: false, declared: new Set(), looked: true }, list.fill, "$root", depth);
}

interface Fill {
  out: Splice;
  component: ComponentModel;
  source: string;
  list: ClientList;
  shared: boolean;
  declared: Set<number>;
  looked?: boolean;
}

function writeRowBlocks(fill: Fill, blocks: readonly FlushBlock[], base: string, depth: string): void {
  for (const block of blocks) {
    if ("bindings" in block) for (const index of block.bindings) writeRowBinding(fill, index, base, depth);
    else if ("sides" in block) writeSides(fill, block, base, depth);
  }
}

const keyOf = (name: string): string => (/^[A-Za-z_$][\w$]*$/.test(name) ? name : JSON.stringify(name));

function writePart({ out, component, source, list }: Fill, binding: Binding, element: string, depth: string): void {
  const props = list.bindings.filter((other) => other.element === binding.element);
  if (props[0] !== binding) return;
  const part = list.parts.find(({ marker }) => marker === binding.element) as RowPart;
  out.insert(`${depth}${part.local}(${element}, { ${part.literals.map(({ name, text }) => `${keyOf(name)}: ${text}, `).join("")}`);
  props.forEach(({ target, expression }, at) => {
    if (target.kind !== "part" || target.prop === undefined) return;
    out.insert(`${at === 0 ? "" : ", "}${keyOf(target.prop)}: `);
    copyCode(out, component, source, expression);
  });
  out.insert(` }${part.started ? `, $kept${list.marker}, $row${part.consumes ? ", $root" : ""}` : ""});\n`);
}

function writeRowBinding(fill: Fill, index: number, base: string, depth: string): void {
  const { out, component, source, list, shared, declared, looked } = fill;
  const binding = list.bindings[index] as Binding;
  const { element: marker, target } = binding;
  const isBase = marker === list.root || base === lookupName(marker);
  const path = list.elements.find((element) => element.marker === marker)?.path;
  const found = path !== undefined ? `$row${path}` : shared && base === "$row" ? `$q(${marker})` : `${base}.querySelector(${markerSelector(component, marker)})`;
  if (target.kind === "part") {
    writePart(fill, binding, isBase ? base : found, depth);
    return;
  }
  const html = list.elements.find((element) => element.marker === marker)?.html ?? true;
  const helper = target.kind === "url" && sharesUrl(component);
  const once = looked !== true && (target.kind === "url" ? helper : usesElementOnce(binding, html)) && list.bindings.filter(({ element }) => element === marker).length === 1;
  const el = isBase ? base : once ? found : lookupName(marker);
  if (!isBase && !once && looked !== true && !declared.has(marker)) {
    declared.add(marker);
    out.insert(`${depth}const ${el} = ${found};\n`);
  }
  if (target.kind !== "url") {
    writeStatement(out, component, source, binding, el, depth, html);
    return;
  }
  const name = JSON.stringify(target.name);
  out.insert(helper ? `${depth}$url(${el}, ${name}, ` : `${depth}let $u${index} = `);
  writeValue(out, component, source, binding);
  out.insert(helper ? `, ${mediaFlag(target)});\n` : `;\n${rowUrlLines(el, name, `$u${index}`, mediaFlag(target)).map((line) => `${depth}${line}\n`).join("")}`);
}

function writeSides(fill: Fill, block: ConditionalBlock, base: string, depth: string): void {
  const { out, component, source, list } = fill;
  const conditional = list.conditionals[block.conditional] as Conditional;
  const copy = (range: Range): void => copyCode(out, component, source, range);
  const markers = conditional.sides.map(({ marker }) => marker);
  const [first] = markers;
  for (const marker of markers) {
    out.insert(`${depth}const $t${marker} = ${base}.querySelector(${templateSelector(component, marker)});\n`);
    out.insert(`${depth}const $c${marker} = $t${marker}.content.firstChild;\n${depth}const $e${marker} = $c${marker} || $t${marker}.previousSibling;\n`);
  }
  if (markers.length === 1) {
    out.insert(`${depth}const $on${first} = `);
    writeShows(out, copy, conditional.test);
    out.insert(`;\n${depth}if ($on${first} === !!$c${first}) $on${first} ? $t${first}.before($e${first}) : $t${first}.content.append($e${first});\n`);
  } else {
    out.insert(`${depth}const $n${first} = `);
    writeIndex(out, conditional.test, copy);
    out.insert(";\n");
    markers.forEach((marker, index) => {
      out.insert(`${depth}if ($n${first} !== ${index} && !$c${marker}) $t${marker}.content.append($e${marker});\n`);
    });
  }
  markers.forEach((marker, index) => {
    const blocks = block.sides[index] ?? [];
    const enters = markers.length > 1 ? `$c${marker}` : undefined;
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

function usesElementOnce({ target, shape }: Binding, html: boolean): boolean {
  return bindingStatement(target, shape, html, elementSlot, "").split(elementSlot).length === 2;
}

function writeAt(out: Splice, component: ComponentModel, source: string, list: ClientList): void {
  const [one, two] = [indent, indent.repeat(2)];
  out.insert(`${one}const $at${list.marker} = ($el) => {\n${two}const $key = $el.closest("[data-k]").dataset.k;\n${two}let $it;\n${two}`);
  const wraps = list.optional && !sharesSource(component, source, list);
  if (wraps) out.insert("(");
  writeSource(out, component, source, list);
  if (wraps) out.insert(")");
  out.insert(`.some(($x, $n) => \`\${$k${list.marker}($x, $n)}\` === $key && ($it = [$x, $n]));\n${two}return $it;\n${one}};\n`);
}

const hasUrl = ({ target }: Binding): boolean => target.kind === "url";

function sharesUrl({ lists }: ComponentModel): boolean {
  return lists.some(({ bindings }) => bindings.filter(hasUrl).length > 1);
}

export function writeUrlFunction(out: Splice, component: ComponentModel, outer: string): void {
  if (!sharesUrl(component)) return;
  const lines = rowUrlLines("$el", "$name", "$u", "$media").map((line) => `${outer}${indent}${line}\n`);
  out.insert(`${outer}const $url = ($el, $name, $u, $media) => {\n${lines.join("")}${outer}};\n`);
}

export function writeListFunctions(out: Splice, component: ComponentModel, source: string): void {
  const flush = needsFlush(component);
  if (flush) writeUrlFunction(out, component, indent);
  if (flush && component.lists.some(hasStarted)) {
    out.insert(`${indent}const $safe = ($r, $on) => {\n${indent}${indent}try {\n${indent.repeat(3)}return $r[1]($on);\n${indent}${indent}} catch ($x) {\n`);
    out.insert(`${indent.repeat(3)}reportError($x);\n${indent.repeat(3)}return $on || $safe($r);\n${indent}${indent}}\n${indent}};\n`);
  }
  for (const list of component.lists) {
    const finds = findsItem(component, list);
    if (sharesSource(component, source, list)) {
      out.insert(`${indent}const $s${list.marker} = () => `);
      copySource(out, component, source, list);
      out.insert(";\n");
    }
    if (flush || finds) writeKey(out, component, source, list);
    if (flush && hasStarted(list)) out.insert(`${indent}let $kept${list.marker} = [];\n`);
    if (flush) writeFill(out, component, source, list);
    if (finds) writeAt(out, component, source, list);
  }
}

export function writeClientList(out: Splice, component: ComponentModel, source: string, block: ListBlock, mask: string, outer: string): void {
  const list = component.lists[block.list] as ClientList;
  const { marker } = list;
  const test = block.mask === undefined ? "" : `if (${mask} & ${block.mask}) `;
  const started = hasStarted(list);
  if (!component.dev && !started) {
    out.insert(`${outer}${test}$reconcile($t${marker}, `);
    writeSource(out, component, source, list);
    out.insert(`, $k${marker}, $fill${marker});\n`);
    return;
  }
  const depth = outer + indent;
  out.insert(`${outer}${test}{\n${depth}const $items = `);
  writeSource(out, component, source, list);
  out.insert(";\n");
  if (component.dev) out.insert(`${depth}$keys(${JSON.stringify(component.id)}, ${block.list}, $items.map($k${marker}));\n`);
  if (started) {
    out.insert(`${depth}const $ids = new Set($items.map(($x, $n) => \`\${$k${marker}($x, $n)}\`));\n`);
    out.insert(`${depth}$kept${marker} = $kept${marker}.filter(($r) => $ids.has($r[0].dataset.k) || $safe($r));\n`);
    const moved = `(${pulls(component) ? "$pull()" : "$dirty"} & ${block.mask})`;
    out.insert(`${depth}if (!${moved}) {\n${depth}${indent}$reconcile($t${marker}, $items, $k${marker}, $fill${marker});\n`);
    out.insert(`${depth}${indent}$kept${marker} = $kept${marker}.filter(($r) => $r[0].parentNode || $safe($r));\n`);
    out.insert(`${depth}${indent}$kept${marker}.every(($r) => $safe($r, 1) && !${moved});\n${depth}}\n`);
  } else out.insert(`${depth}$reconcile($t${marker}, $items, $k${marker}, $fill${marker});\n`);
  out.insert(`${outer}}\n`);
}
