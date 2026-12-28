import { sideOf } from "../analyse/branches.ts";
import { isWithin } from "../analyse/index.ts";
import type { Binding, ClientList, ComponentModel, Conditional, ConditionalBlock, FlushBlock, Handler, ListBlock, Projection, ProjectionBlock, Range, RowPart } from "../analyse/model.ts";
import { innerCaptures } from "../html-tables.ts";
import { createSplice, type Splice, writeIndex } from "../splice.ts";
import { anyMarker, copyCode, indent, lookupName, markerSelector, templateSelector, writeClientFunctions, writeDerived } from "./attach.ts";
import { bindingStatement, mediaFlag, rowUrlLines } from "./bindings.ts";
import { writeShows } from "./branches.ts";
import { hasStarted, pulls } from "./shared.ts";
import { needsFlush, writeStatement, writeValue } from "./flush.ts";

export function islandText(component: ComponentModel): string {
  const attribute = component.inner ? `($link === $root ? $root.dataset.p : $root.getAttribute("${innerCaptures(component.id)}"))` : "$root.dataset.p";
  const found = component.hosts ? '[...$root.querySelectorAll("[data-d]")].at(-1)' : '$root.querySelector("[data-d]")';
  if (component.island === "always") return `${found}.textContent`;
  return component.island === "auto" ? `${attribute} ?? ${found}.textContent` : attribute;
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

const holdsItems = (component: ComponentModel, list: ClientList): boolean => component.dev || hasStarted(list);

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

export function writeRowState(out: Splice, component: ComponentModel, list: ClientList, base: string, depth: string): void {
  const gated = isGated(component, list);
  const inParts = list.elements.some(({ path }) => path !== undefined);
  const wanted = new Set(list.bindings.map(({ element }) => element));
  const sides = new Set(list.conditionals.flatMap((conditional) => conditional.sides.map(({ marker }) => marker)));
  const plain = [...wanted].filter((marker) => marker !== list.root && !sides.has(marker));
  const outside = plain.filter((marker) => sideOf(list, marker) === undefined);
  const shared = !inParts && outside.length >= 3;
  if (shared) out.insert(`${depth}const $q = ($n) => ${base}.querySelector(${anyMarker(component)});\n`);
  const from = (marker: number): string => {
    const side = sideOf(list, marker);
    return side === undefined ? base : lookupName(side);
  };
  if (!inParts) {
    for (const marker of [...plain, ...sides].sort((one, other) => one - other)) {
      if (sides.has(marker)) {
        const outer = list.conditionals.find((conditional) => conditional.sides.some((side) => side.marker === marker))?.scope;
        out.insert(`${depth}const $t${marker} = ${outer === undefined ? base : lookupName(outer)}.querySelector(${templateSelector(component, marker)});\n`);
        out.insert(`${depth}const $e${marker} = $t${marker}.content.firstChild || $t${marker}.previousSibling;\n`);
      } else out.insert(`${depth}const ${lookupName(marker)} = ${shared && from(marker) === base ? `$q(${marker})` : `${from(marker)}.querySelector(${markerSelector(component, marker)})`};\n`);
    }
  } else {
    const written: { marker: number; path: string }[] = [];
    const heard = new Set(component.handlers.map(({ element }) => element));
    for (const { marker, path = "" } of list.elements) {
      if (!wanted.has(marker) && !heard.has(marker)) continue;
      const near = written.findLast((other) => path.startsWith(`${other.path}.`));
      out.insert(`${depth}const ${lookupName(marker)} = ${near === undefined ? base : lookupName(near.marker)}${path.slice(near?.path.length ?? 0)};\n`);
      written.push({ marker, path });
    }
  }
  for (const { sides: [first, ...others] } of list.conditionals) {
    const marker = (first as { marker: number }).marker;
    if (others.length === 0) out.insert(`${depth}let $on${marker} = !$t${marker}.content.firstChild;\n`);
    else {
      out.insert(`${depth}const $s${marker} = [${[marker, ...others.map((side) => side.marker)].map((side) => `[$e${side}, $t${side}]`).join(", ")}];\n`);
      out.insert(`${depth}let $i${marker} = $s${marker}.findIndex(([, $t]) => !$t.content.firstChild);\n`);
    }
  }
  const kept = [
    ...list.bindings.flatMap((binding, index) => (keepsValue(binding) || (binding.target.kind === "part" && gated && follows(list, binding.mask)) ? [`$v${index} = ${firstValue(list, binding, base)}`] : [])),
    ...list.parts.map(({ marker }) => `$f${marker}`),
  ];
  if (kept.length > 0) out.insert(`${depth}let ${kept.join(", ")};\n`);
}

function firstValue(list: ClientList, { element, target }: Binding, base: string): string {
  return target.kind === "class" && isHtml(list, element) ? `${element === list.root ? base : lookupName(element)}.className` : base;
}

const isHtml = (list: ClientList, element: number): boolean => list.elements.find(({ marker }) => marker === element)?.html ?? true;

// The visitor changes these in the element, so the last value written says nothing about them.
const visitorSets = new Set(["property value", "property checked", "boolean open"]);
const keepsValue = ({ target }: Binding): boolean => target.kind !== "part" && !("name" in target && visitorSets.has(`${target.kind} ${target.name.toLowerCase()}`));

const follows = (list: ClientList, mask: number): boolean => (mask & ~list.given) !== 0;

const isMasked = (blocks: readonly FlushBlock[], at: number): boolean =>
  blocks.some((block) => ("list" in block ? block.list === at && block.mask !== undefined : "sides" in block && block.sides.some((side) => isMasked(side, at))));

const isGated = (component: ComponentModel, list: ClientList): boolean =>
  follows(list, list.mask) && !hasStarted(list) && isMasked(component.flush.blocks, component.lists.indexOf(list));

function writeParameters(out: Splice, list: ClientList, gated: boolean): void {
  const names = list.parameters.map(({ pattern }) => () => out.copy(pattern.start, pattern.end));
  if (gated) names.push(...["$x", "$n"].slice(names.length).map((name) => () => out.insert(name)), () => out.insert("$now"));
  names.forEach((write, at) => {
    if (at > 0) out.insert(", ");
    write();
  });
}

function writeFill(out: Splice, component: ComponentModel, source: string, list: ClientList): void {
  const two = indent.repeat(2);
  const reads = holdsItems(component, list) || findsItem(component, list);
  out.insert(`${indent}const $fill${list.marker} = ($row${reads ? ", $key" : ""}) => {\n${reads ? `${two}$row.setAttribute("data-k", $key);\n` : ""}`);
  writeRowState(out, component, list, "$row", two);
  out.insert(`${two}return (`);
  writeParameters(out, list, isGated(component, list));
  out.insert(") => {\n");
  writeRowValues(out, component, source, list, "$row", two + indent);
  out.insert(`${two}};\n${indent}};\n`);
}

export function writePartFill(out: Splice, component: ComponentModel, source: string, list: ClientList): void {
  const two = indent.repeat(2);
  out.insert(`export const $${component.name} = ($row, $props) => {\n`);
  writeRowState(out, component, list, "$row", indent);
  out.insert(`${indent}const $next = (`);
  writeParameters(out, list, false);
  out.insert(") => {\n");
  writeDerived(out, component, source);
  writeClientFunctions(out, component, source);
  writeRowValues(out, component, source, list, "$row", two);
  out.insert(`${indent}};\n${indent}$next($props);\n${indent}return $next;\n};\n`);
}

export function writeRowValues(out: Splice, component: ComponentModel, source: string, list: ClientList, base: string, depth: string): void {
  writeRowBlocks({ out, component, source, list, base, gated: isGated(component, list) }, list.fill, depth);
}

interface Fill {
  out: Splice;
  component: ComponentModel;
  source: string;
  list: ClientList;
  base: string;
  gated: boolean;
}

function writeGated({ out, list, gated }: Fill, mask: number, depth: string, write: (depth: string) => void): void {
  if (!gated) {
    write(depth);
    return;
  }
  out.insert(`${depth}if (${follows(list, mask) ? `$now & ${mask}` : "$now < 0"}) {\n`);
  write(depth + indent);
  out.insert(`${depth}}\n`);
}

function writeRowBlocks(fill: Fill, blocks: readonly FlushBlock[], depth: string): void {
  for (const block of blocks) {
    if ("bindings" in block) for (const group of sameMask(fill.list, block.bindings)) writeGated(fill, group.mask, depth, (inner) => {
      for (const index of group.bindings) writeRowBinding(fill, index, inner);
    });
    else if ("sides" in block) writeSides(fill, block, depth);
  }
}

function sameMask(list: ClientList, indices: readonly number[]): { mask: number; bindings: number[] }[] {
  const groups: { mask: number; bindings: number[] }[] = [];
  for (const index of indices) {
    const { element, target } = list.bindings[index] as Binding;
    const props = list.bindings.filter((other) => other.element === element);
    if (target.kind === "part" && props[0] !== list.bindings[index]) continue;
    const mask = target.kind === "part" ? props.reduce((all, prop) => all | prop.mask, 0) : (list.bindings[index] as Binding).mask;
    const last = groups.at(-1);
    if (last?.mask === mask) last.bindings.push(index);
    else groups.push({ mask, bindings: [index] });
  }
  return groups;
}

const keyOf = (name: string): string => (/^[A-Za-z_$][\w$]*$/.test(name) ? name : JSON.stringify(name));

function writePart({ out, component, source, list, gated }: Fill, binding: Binding, element: string, depth: string): void {
  const props = list.bindings.filter((other) => other.element === binding.element);
  const part = list.parts.find(({ marker }) => marker === binding.element) as RowPart;
  const [given, next] = [`$a${part.marker}`, `$f${part.marker}`];
  const followed = gated ? props.filter(({ mask }) => follows(list, mask)) : [];
  const kept = (prop: Binding): string => `$v${list.bindings.indexOf(prop)}`;
  const inner = followed.length > 0 ? depth + indent : depth;
  if (followed.length > 0) {
    out.insert(`${depth}if ($now < 0`);
    for (const prop of followed) {
      out.insert(` | ${kept(prop)} !== (${kept(prop)} = `);
      copyCode(out, component, source, prop.expression);
      out.insert(")");
    }
    out.insert(") {\n");
  }
  out.insert(`${inner}const ${given} = { ${part.literals.map(({ name, text }) => `${keyOf(name)}: ${text}, `).join("")}`);
  props.forEach((prop, at) => {
    const { target, expression } = prop;
    if (target.kind !== "part" || target.prop === undefined) return;
    out.insert(`${at === 0 ? "" : ", "}${keyOf(target.prop)}: `);
    if (followed.includes(prop)) out.insert(kept(prop));
    else copyCode(out, component, source, expression);
  });
  const started = part.started ? `, $kept${list.marker}, $row${part.consumes ? ", $root" : ""}` : "";
  out.insert(` };\n${inner}${next} ? ${next}(${given}) : (${next} = ${part.local}(${element}, ${given}${started}));\n`);
  if (followed.length > 0) out.insert(`${depth}}\n`);
}

function writeRowBinding(fill: Fill, index: number, depth: string): void {
  const { out, component, source, list, base } = fill;
  const binding = list.bindings[index] as Binding;
  const { element: marker, target, shape } = binding;
  const el = marker === list.root ? base : lookupName(marker);
  if (target.kind === "part") {
    writePart(fill, binding, el, depth);
    return;
  }
  const html = isHtml(list, marker);
  if (!keepsValue(binding)) {
    writeStatement(out, component, source, binding, el, depth, html);
    return;
  }
  const value = `$v${index}`;
  out.insert(`${depth}if (${value} !== (${value} = `);
  writeValue(out, component, source, binding);
  if (target.kind !== "url") {
    const statement = target.kind === "text" ? `$text(${el}, ${value})` : bindingStatement(target, shape, html, el, value, true);
    out.insert(`)) ${statement}${statement.endsWith("}") ? "" : ";"}\n`);
    return;
  }
  const name = JSON.stringify(target.name);
  if (sharesUrl(component)) {
    out.insert(`)) $url(${el}, ${name}, ${value}, ${mediaFlag(target)});\n`);
    return;
  }
  const inner = depth + indent;
  out.insert(`)) {\n${inner}let $u = ${value};\n${rowUrlLines(el, name, "$u", mediaFlag(target)).map((line) => `${inner}${line}\n`).join("")}${depth}}\n`);
}

function writeSides(fill: Fill, block: ConditionalBlock, depth: string): void {
  const { out, list } = fill;
  const conditional = list.conditionals[block.conditional] as Conditional;
  const markers = conditional.sides.map(({ marker }) => marker);
  const single = markers.length === 1;
  writeGated(fill, conditional.mask, depth, (inner) => writeSwitch(fill, conditional, inner));
  markers.forEach((marker, index) => {
    const blocks = block.sides[index] ?? [];
    if (blocks.length === 0) return;
    out.insert(`${depth}if (${single ? `$on${marker}` : `$i${markers[0]} === ${index}`}) {\n`);
    writeRowBlocks(fill, blocks, depth + indent);
    out.insert(`${depth}}\n`);
  });
}

function writeSwitch(fill: Fill, conditional: Conditional, depth: string): void {
  const { out, component, source } = fill;
  const copy = (range: Range): void => copyCode(out, component, source, range);
  const first = conditional.sides[0]?.marker;
  const single = conditional.sides.length === 1;
  const widens = fill.gated && follows(fill.list, conditional.mask);
  if (single) {
    out.insert(`${depth}if (`);
    writeShows(out, copy, conditional.test);
    out.insert(` !== $on${first}) (${widens ? "$now = -1, " : ""}$on${first} = !$on${first}) ? $t${first}.before($e${first}) : $t${first}.content.append($e${first});\n`);
  } else {
    out.insert(`${depth}const $n${first} = `);
    writeIndex(out, conditional.test, copy);
    const [one, last] = [depth + indent, `$s${first}[$i${first}`];
    out.insert(`;\n${depth}if ($n${first} !== $i${first}) {\n${one}${last}]?.[1].content.append(${last}][0]);\n`);
    out.insert(`${one}${last} = $n${first}]?.[1].before(${last}][0]);\n${widens ? `${one}$now = -1;\n` : ""}${depth}}\n`);
  }
}

export const hearName = ({ local }: RowPart): string => `$on_${local.replace(/^\$+/, "")}`;

export const fillsText = ({ bindings }: ClientList): boolean => bindings.some(({ target }) => target.kind === "text");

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
    if (flush) {
      writeFill(out, component, source, list);
      const { marker } = list;
      if (holdsItems(component, list)) out.insert(`${indent}let $items${marker};\n`);
      out.insert(`${indent}const $list${marker} = $reconcile($t${marker}, `);
      if (holdsItems(component, list)) out.insert(`() => $items${marker}`);
      else if (sharesSource(component, source, list)) out.insert(`$s${marker}`);
      else {
        out.insert("() => ");
        copySource(out, component, source, list);
      }
      out.insert(`, $k${marker}, $fill${marker}${list.still ? ", 1" : ""});\n`);
      for (const local of new Set(list.parts.filter(({ hears }) => hears).map(hearName))) out.insert(`${indent}${local}($t${marker}.parentNode);\n`);
    }
    if (finds) writeAt(out, component, source, list);
  }
}

// What a row whose item is the same still has to look at, and whether the source changed. Nothing is said of a list that looks at every row in every pass.
function passArguments(component: ComponentModel, list: ClientList, mask: string): string {
  const { bindings, given, mask: all, parameters, parts } = list;
  const every = list.again || hasStarted(list) || (parameters[1]?.reads.length ?? 0) > 0 || parts.some(({ controls }) => controls) || bindings.some((binding) => binding.target.kind !== "part" && !keepsValue(binding));
  const gated = isGated(component, list);
  if (every) return gated ? `${mask} & ${given} ? -1 : ${mask}, ${mask} & ${given}` : "";
  if (gated) return `${mask} & ${all & ~given}, ${mask} & ${given}`;
  return follows(list, all) ? "" : "0";
}

export function writeClientList(out: Splice, component: ComponentModel, source: string, block: ListBlock, mask: string, outer: string): void {
  const list = component.lists[block.list] as ClientList;
  const { marker } = list;
  const test = block.mask === undefined ? "" : `if (${mask} & ${block.mask}) `;
  const started = hasStarted(list);
  const run = `$list${marker}(${passArguments(component, list, mask)});\n`;
  if (!holdsItems(component, list)) {
    out.insert(`${outer}${test}${run}`);
    return;
  }
  const depth = outer + indent;
  out.insert(`${outer}${test}{\n${depth}$items${marker} = `);
  writeSource(out, component, source, list);
  out.insert(";\n");
  if (component.dev) out.insert(`${depth}$keys(${JSON.stringify(component.id)}, ${block.list}, $items${marker}.map($k${marker}));\n`);
  if (started) {
    out.insert(`${depth}const $ids = new Set($items${marker}.map(($x, $n) => \`\${$k${marker}($x, $n)}\`));\n`);
    out.insert(`${depth}$kept${marker} = $kept${marker}.filter(($r) => $ids.has($r[0].dataset.k) || $safe($r));\n`);
    const moved = `(${pulls(component) ? "$pull()" : "$dirty"} & ${block.mask})`;
    out.insert(`${depth}if (!${moved}) {\n${depth}${indent}${run}`);
    out.insert(`${depth}${indent}$kept${marker} = $kept${marker}.filter(($r) => $r[0].parentNode || $safe($r));\n`);
    out.insert(`${depth}${indent}$kept${marker}.every(($r) => $safe($r, 1) && !${moved});\n${depth}}\n`);
  } else out.insert(`${depth}${run}`);
  out.insert(`${outer}}\n`);
}
