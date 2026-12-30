import { conditionsOf, sideOf } from "../analyse/branches.ts";
import { isWithin } from "../analyse/index.ts";
import { isPassed } from "../analyse/ids.ts";
import { borrowsTemplate, listsIn } from "../analyse/rows.ts";
import type { Binding, ClientList, ComponentModel, Conditional, ConditionalBlock, ConditionalTest, FlushBlock, Given, Handler, Projection, ProjectionBlock, Range, RowParameter, RowPart } from "../analyse/model.ts";
import { innerCaptures } from "../html-tables.ts";
import { createSplice, type Splice, writeIndex } from "../splice.ts";
import { anyMarker, copyCode, indent, lookupName, markerSelector, templateSelector, writeClientFunctions, writeDerived } from "./attach.ts";
import { writeGivenTo, writeRowListener } from "./events.ts";
import { bindingStatement, guardsText, mediaFlag, rowUrlLines, textFunction } from "./bindings.ts";
import { copiesIn, writeShows } from "./branches.ts";
import { boundName, meetsOf, writeRowMeets, writeRowWake } from "./controls.ts";
import { hasStarted, partsOf, pulls, receivesInPlace } from "./shared.ts";
import { needsFlush, writeHanded, writePush, writeStatement, writeValue } from "./flush.ts";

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
  const { element, list, source: items, optional, each } = component.projections[block.projection] as Projection;
  const [rows, shown, at] = [each === "many" ? `$r${element}` : lookupName(element), `$in${element}`, `$at${element}`];
  const guarded = block.mask !== undefined;
  const several = each === "many";
  const own = guarded ? outer + indent : outer;
  const depth = several ? own + indent : own;
  if (guarded) out.insert(`${outer}if (${mask} & ${block.mask}) {\n`);
  if (several) {
    out.insert(`${own}new Set([...${lookupName(element)}].map(($el) => $el.parentNode)).forEach(($p) => {\n`);
    out.insert(`${depth}const ${rows} = [...${lookupName(element)}].filter(($el) => $el.parentNode === $p);\n`);
  }
  out.insert(`${depth}const ${shown} = new Set(`);
  copyCode(out, component, source, list);
  out.insert(`${optional ? "?" : ""}.map(($i) => ${rows}[$o${element}[`);
  copyCode(out, component, source, items);
  out.insert(".indexOf($i)]]));\n");
  out.insert(`${depth}let ${at} = ${rows}[0]?.parentNode.firstChild;\n`);
  out.insert(`${depth}${rows}.forEach(($el) => ($el.hidden = !${shown}.has($el)));\n`);
  out.insert(`${depth}${shown}.forEach(($el) => {\n`);
  out.insert(`${depth}${indent}while (!${shown}.has(${at})) ${at} = ${at}.nextSibling;\n`);
  out.insert(`${depth}${indent}if ($el !== ${at}) ${at}.before($el);\n`);
  out.insert(`${depth}${indent}${shown}.delete($el);\n${depth}});\n`);
  if (several) out.insert(`${own}});\n`);
  if (guarded) out.insert(`${outer}}\n`);
}

function readParameters(list: ClientList, handler: Handler): readonly boolean[] {
  const { source } = handler;
  return list.parameters.map(({ reads }) => source.kind === "inline" && reads.some((read) => isWithin(source.fn, read)));
}

export function listOfHandler(component: ComponentModel, handler: Handler): ClientList | undefined {
  const list = handler.delegated ? component.lists.find(({ marker }) => marker === handler.list) : undefined;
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
  return component.handlers.some((handler) => listOfHandler(component, handler)?.marker === list.marker);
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

const reads = (list: ClientList, range: Range): boolean[] => list.parameters.map((parameter) => parameter.reads.some((read) => isWithin(range, read)));

function writeKey(out: Splice, component: ComponentModel, source: string, list: ClientList, depth: string): void {
  if (list.choice !== undefined) {
    writeShapeKey(out, component, source, list, list.choice, depth);
    return;
  }
  out.insert(`${depth}const $k${list.marker} = `);
  if (list.literalKey !== undefined) {
    out.insert(`() => ${JSON.stringify(list.literalKey)};\n`);
    return;
  }
  const simple = /^[\w$.]+$/.test(source.slice(list.key.start, list.key.end));
  writeKeyParameters(out, list, reads(list, list.key));
  if (!simple) out.insert("(");
  copyCode(out, component, source, list.key);
  out.insert(simple ? ";\n" : ");\n");
}

function writeKeyParameters(out: Splice, list: ClientList, read: readonly boolean[]): void {
  out.insert("(");
  list.parameters.slice(0, read.lastIndexOf(true) + 1).forEach(({ pattern }, at) => {
    if (at > 0) out.insert(", ");
    if (read[at]) out.copy(pattern.start, pattern.end);
    else out.insert("$x");
  });
  out.insert(") => ");
}

// The key of a row names its element too, and the element comes first in the template, where a new row is copied from.
function writeShapeKey(out: Splice, component: ComponentModel, source: string, list: ClientList, choice: ConditionalTest, depth: string): void {
  const { marker } = list;
  const forms = [list, ...list.shapes];
  const read = [...forms.map(({ key }) => key), ...conditionsOf(choice)].map((range) => reads(list, range));
  const inner = depth + indent;
  const all = copiesOf(component, list);
  const sides = (template: string): string => `[...${template}.content.children]`;
  out.insert(`${depth}const $c${marker} = ${all === undefined ? sides(`$t${marker}`) : `Array.from(${all}, ($t) => [$t, ${sides("$t")}])`};\n${depth}const $k${marker} = `);
  writeKeyParameters(out, list, list.parameters.map((_, at) => read.some((found) => found[at] === true)));
  out.insert(`{\n${inner}const $n = `);
  const copy = (range: Range): void => copyCode(out, component, source, range);
  writeIndex(out, choice, copy);
  out.insert(`;\n${inner}${all === undefined ? `$t${marker}.content.prepend($c${marker}[$n])` : `$c${marker}.forEach(([$t, $s]) => $t.content.prepend($s[$n]))`};\n${inner}return \`\${$n}:\${`);
  const texts = forms.map(({ key, literalKey }) => (literalKey === undefined ? source.slice(key.start, key.end) : JSON.stringify(literalKey)));
  const same = texts.every((text) => text === texts[0]);
  forms.forEach((form, at) => {
    if (same && at > 0) return;
    if (!same && at < forms.length - 1) out.insert(`$n === ${at} ? `);
    out.insert("(");
    if (form.literalKey === undefined) copy(form.key);
    else out.insert(JSON.stringify(form.literalKey));
    out.insert(!same && at < forms.length - 1 ? ") : " : ")");
  });
  out.insert(`}\`;\n${depth}};\n`);
}

// Takes what would be written to a place that the row does not have.
const stray = 'Object.assign(document.createElement("p"), { innerHTML: "<template><b></b></template>" }).firstChild';

const findIn = (component: ComponentModel, from: string, selector: string): string => (component.deep ? `$deep(${from}, ${selector}, () => 1)[0]` : `${from}.querySelector(${selector})`);

export function writeRowState(out: Splice, component: ComponentModel, list: ClientList, base: string, depth: string): void {
  const gated = isGated(component, list);
  const inParts = list.elements.some(({ path }) => path !== undefined);
  const wanted = new Set([...list.bindings, ...(inParts ? [] : [...givenIn(component, list), ...attachedIn(component, list)])].map(({ element }) => element));
  const sides = new Set(list.conditionals.flatMap((conditional) => conditional.sides.map(({ marker }) => marker)));
  const plain = [...wanted].filter((marker) => marker !== list.root && !sides.has(marker));
  const outside = plain.filter((marker) => sideOf(list, marker) === undefined);
  const shared = !inParts && outside.length >= 3 && !outside.some((marker) => isPassed(component, marker));
  if (shared) out.insert(`${depth}const $q = ($n) => ${findIn(component, base, anyMarker(component))};\n`);
  const outdone = new Set([...list.elements, ...list.conditionals.flatMap((conditional) => (conditional.outdone === true ? conditional.sides.map(({ marker }) => ({ marker, outdone: true })) : []))].filter((one) => one.outdone === true).map(({ marker }) => marker));
  const orStray = (marker: number): string => (outdone.has(marker) ? ` ?? ${stray}` : "");
  const from = (marker: number): string => {
    const side = sideOf(list, marker);
    return side === undefined ? base : lookupName(side);
  };
  if (!inParts) {
    for (const marker of [...plain, ...sides].sort((one, other) => one - other)) {
      if (sides.has(marker)) {
        const outer = list.conditionals.find((conditional) => conditional.sides.some((side) => side.marker === marker))?.scope;
        out.insert(`${depth}const $t${marker} = ${findIn(component, outer === undefined ? base : lookupName(outer), templateSelector(component, marker))}${orStray(marker)};\n`);
        out.insert(`${depth}const $e${marker} = $t${marker}.content.firstChild || $t${marker}.previousSibling;\n`);
      } else out.insert(`${depth}const ${lookupName(marker)} = ${shared && from(marker) === base ? `$q(${marker})` : findIn(component, from(marker), markerSelector(component, marker))}${orStray(marker)};\n`);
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

const isIn = (list: ClientList) => (found: { element: number; list: number | undefined }): boolean => found.list === list.marker && list.elements.some(({ marker }) => marker === found.element);

const givenIn = (component: ComponentModel, list: ClientList): Given[] => component.gives.filter(isIn(list));

const attachedIn = (component: ComponentModel, list: ClientList): Handler[] => component.handlers.filter((handler) => !handler.delegated && isIn(list)(handler));

// The templates of a list that is there as often as the build wrote it, or undefined for one found by its place.
function copiesOf(component: ComponentModel, { marker, scope, each }: ClientList): string | undefined {
  if (copiesIn(component, scope) !== undefined) return `$l${marker}`;
  return each === "many" ? `$t${marker}` : undefined;
}

// The parameters that a function made with the row reads later, so the row keeps them in variables.
function keptParameters(component: ComponentModel, list: ClientList): RowParameter[] {
  const later = [
    ...givenIn(component, list).map(({ value }) => value),
    ...attachedIn(component, list).flatMap(({ source }) => (source.kind === "inline" ? [source.fn] : [])),
    ...list.lists.map(({ site }) => site),
  ];
  return list.parameters.filter(({ reads }) => reads.some((read) => later.some((range) => isWithin(range, read))));
}

// What a row of a list that keeps its parameters holds beside its bindings: handlers and lists of its own.
function writeKept(out: Splice, component: ComponentModel, source: string, list: ClientList, depth: string): void {
  if (!list.keeps) return;
  const names = keptParameters(component, list).flatMap((parameter) => parameter.names);
  if (names.length > 0) out.insert(`${depth}let ${names.join(", ")};\n`);
  const nameOf = (marker: number): string => (marker === list.root ? "$row" : lookupName(marker));
  for (const element of new Set(givenIn(component, list).map((given) => given.element))) {
    writeGivenTo(out, component, source, component.gives.filter((given) => given.element === element), nameOf(element), depth, true);
  }
  const attached = attachedIn(component, list);
  for (const [local, parts] of hearing(list)) {
    const parents = parts.filter(({ marker }) => marker !== list.root).map(({ marker }) => `${lookupName(marker)}.parentNode`);
    if (attached.length > 0 && parents.length > 0) out.insert(`${depth}new Set([${parents.join(", ")}]).forEach(${local});\n`);
  }
  for (const handler of attached) writeRowListener(out, component, source, handler, nameOf(handler.element), depth);
  for (const inner of list.lists) {
    out.insert(`${depth}const $t${inner.marker} = ${findIn(component, inner.scope === undefined ? "$row" : lookupName(inner.scope), templateSelector(component, inner.marker))}${inner.outdone === true ? ` ?? ${stray}` : ""};\n`);
    if (borrowsTemplate(component, list, inner)) out.insert(`${depth}$t${inner.marker}.content.firstChild || $t${inner.marker}.content.append(${findIn(component, `$t${list.marker}.content`, templateSelector(component, inner.marker))}.content.cloneNode(true));\n`);
    writeListFunction(out, component, source, inner, true, depth);
  }
}

function hearing(list: ClientList): Map<string, RowPart[]> {
  const found = new Map<string, RowPart[]>();
  for (const part of list.parts) if (part.hears) found.set(hearName(part), [...(found.get(hearName(part)) ?? []), part]);
  return found;
}

function firstValue(list: ClientList, { element, target }: Binding, base: string): string {
  return target.kind === "class" && isHtml(list, element) ? `${element === list.root ? base : lookupName(element)}.className` : base;
}

const isHtml = (list: ClientList, element: number): boolean => list.elements.find(({ marker }) => marker === element)?.html ?? true;

// The visitor changes these in the element, so the last value written says nothing about them.
const visitorSets = new Set(["property value", "property checked", "boolean open"]);
const keepsValue = ({ target }: Binding): boolean => target.kind !== "part" && target.kind !== "pass" && !("name" in target && visitorSets.has(`${target.kind} ${target.name.toLowerCase()}`));

const follows = (list: ClientList, mask: number): boolean => (mask & ~list.given) !== 0;

const isMasked = (blocks: readonly FlushBlock[], at: number): boolean =>
  blocks.some((block) => ("list" in block ? block.list === at && block.mask !== undefined : "sides" in block && block.sides.some((side) => isMasked(side, at))));

const isGated = (component: ComponentModel, list: ClientList): boolean =>
  follows(list, list.mask) && !hasStarted(list) && isMasked(component.flush.blocks, component.lists.findIndex(({ marker }) => marker === list.marker));

function writeParameters(out: Splice, list: ClientList, gated: boolean, kept: ReadonlySet<number>): void {
  const names = list.parameters.map(({ pattern }, at) => () => (kept.has(at) ? out.insert(`$${at + 1}`) : out.copy(pattern.start, pattern.end)));
  if (gated) names.push(...["$x", "$n"].slice(names.length).map((name) => () => out.insert(name)), () => out.insert("$now"));
  names.forEach((write, at) => {
    if (at > 0) out.insert(", ");
    write();
  });
}

function writeFill(out: Splice, component: ComponentModel, source: string, list: ClientList, depth: string): void {
  const { marker, shapes } = list;
  if (shapes.length === 0) {
    writeShapeFill(out, component, source, list, `$fill${marker}`, depth);
    return;
  }
  const forms = [list, ...shapes];
  for (const [at, form] of forms.entries()) writeShapeFill(out, component, source, form, `$fill${marker}_${at}`, depth);
  out.insert(`${depth}const $fill${marker} = ($row, $key) => [${forms.map((_, at) => `$fill${marker}_${at}`).join(", ")}][parseInt($key)]($row, $key);\n`);
}

const hasIds = ({ ids, idless }: ClientList): boolean => ids && idless !== true;

function writeShapeFill(out: Splice, component: ComponentModel, source: string, list: ClientList, name: string, outer: string): void {
  const depth = outer + indent;
  const { marker } = list;
  const [main = list] = component.lists.filter((other) => other.marker === marker);
  const reads = holdsItems(component, main) || findsItem(component, list);
  out.insert(`${outer}const ${name} = ($row${reads ? ", $key" : ""}) => {\n`);
  if (hasIds(list)) out.insert(`${depth}$row.dataset.k ?? $fresh($row, ++$n${marker});\n`);
  if (reads) out.insert(`${depth}$row.setAttribute("data-k", $key);\n`);
  if (list.ends) out.insert(`${depth}$w${marker}.add($row);\n`);
  const gated = isGated(component, main);
  writeRowState(out, component, list, "$row", depth);
  writeRowMeets(out, component, source, list, "$row", depth);
  writeKept(out, component, source, list, depth);
  for (const element of component.controls.wakes) if (list.elements.some(({ marker }) => marker === element)) writeRowWake(out, component, element, element === list.root ? "$row" : lookupName(element), depth);
  const kept = new Set(list.keeps ? keptParameters(component, list).map((parameter) => list.parameters.indexOf(parameter)) : []);
  out.insert(`${depth}return (`);
  writeParameters(out, list, gated, kept);
  out.insert(") => {\n");
  const inner = depth + indent;
  for (const at of kept) {
    const { pattern } = list.parameters[at] as RowParameter;
    const isPattern = "{[".includes(source[pattern.start] as string);
    out.insert(isPattern ? `${inner}(` : inner);
    out.copy(pattern.start, pattern.end);
    out.insert(` = $${at + 1}${isPattern ? ")" : ""};\n`);
  }
  writeRowBlocks({ out, component, source, list, base: "$row", gated }, list.fill, inner);
  out.insert(`${depth}};\n${outer}};\n`);
}

export function writePartFill(out: Splice, component: ComponentModel, source: string, list: ClientList): void {
  const two = indent.repeat(2);
  out.insert(`export const $${component.name} = ($row, $props) => {\n`);
  writeRowState(out, component, list, "$row", indent);
  out.insert(`${indent}const $next = (`);
  writeParameters(out, list, false, new Set());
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
    else if ("list" in block) {
      const inner = fill.list.lists[block.list] as ClientList;
      writeGated(fill, inner.mask, depth, (own) => writeClientList(fill.out, fill.component, fill.source, inner, undefined, "", own));
    }
  }
}

function sameMask(list: ClientList, indices: readonly number[]): { mask: number; bindings: number[] }[] {
  const groups: { mask: number; bindings: number[] }[] = [];
  for (const index of indices) {
    const { element, target } = list.bindings[index] as Binding;
    const props = list.bindings.filter((other) => other.element === element);
    const isGroup = target.kind === "part" || target.kind === "pass";
    if (isGroup && props[0] !== list.bindings[index]) continue;
    const mask = isGroup ? props.reduce((all, prop) => all | prop.mask, 0) : (list.bindings[index] as Binding).mask;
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
  const writeProp = (prop: Binding): void => {
    if (prop.target.kind === "part" && prop.target.text !== undefined) out.insert(prop.target.text);
    else writeHanded(out, component, source, prop);
  };
  const inner = followed.length > 0 ? depth + indent : depth;
  if (followed.length > 0) {
    out.insert(`${depth}if ($now < 0`);
    for (const prop of followed) {
      out.insert(` | ${kept(prop)} !== (${kept(prop)} = `);
      writeProp(prop);
      out.insert(")");
    }
    out.insert(") {\n");
  }
  out.insert(`${inner}const ${given} = { ${part.literals.map(({ name, text }) => `${keyOf(name)}: ${text}, `).join("")}`);
  props.forEach((prop, at) => {
    const { target } = prop;
    if (target.kind !== "part" || target.prop === undefined) return;
    out.insert(`${at === 0 ? "" : ", "}${keyOf(target.prop)}: `);
    if (followed.includes(prop)) out.insert(kept(prop));
    else writeProp(prop);
  });
  const started = part.started ? `, $kept${list.marker}, $row${part.consumes ? `, ${component.channels.some(({ kind }) => kind === "provider") ? "{ parentElement: $root }" : "$root"}` : ""}` : "";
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
  if (target.kind === "pass") {
    writePush(out, component, source, list.bindings.filter((other) => other.element === marker), el, depth);
    return;
  }
  const html = isHtml(list, marker);
  if (!keepsValue(binding)) {
    if (meetsOf(component, list).some((meeting) => meeting.binding === binding)) {
      const bound = boundName(list, binding);
      out.insert(`${depth}${bound} = `);
      writeValue(out, component, source, binding);
      const statement = bindingStatement(target, shape, html, el, bound);
      out.insert(`;\n${depth}if (!${el}.$held) ${statement}${statement.endsWith("}") ? "" : ";"}\n`);
      return;
    }
    writeStatement(out, component, source, binding, el, depth, html);
    return;
  }
  const value = `$v${index}`;
  if (target.kind === "style" && target.form === "ordered") {
    out.insert(`${depth}${value} = $style(${el}, `);
    writeValue(out, component, source, binding);
    out.insert(`, ${value});\n`);
    return;
  }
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

export function writeTextFunction(out: Splice, component: ComponentModel): void {
  if ((needsFlush(component) || component.dev) && sharesText(component)) out.insert(`${indent}${textFunction}\n`);
}

const importsText = (component: ComponentModel): boolean => needsFlush(component) && listsIn(component).some(fillsText);

const isText = ({ target }: Binding): boolean => target.kind === "text";

const sharesText = (component: ComponentModel): boolean => !importsText(component) && component.bindings.filter(isText).length > 1;

export const takesNodes = (component: ComponentModel): boolean =>
  receivesInPlace(component) && !sharesText(component) && component.bindings.some((binding) => binding.element === -1 && isText(binding) && !guardsText(binding));

// The statement of a text where a function or the parameters of the receiver make it shorter.
export function sharedText(component: ComponentModel, binding: Binding, el: string, value: string): string | undefined {
  if (!isText(binding)) return undefined;
  if (importsText(component) || sharesText(component)) return `$text(${el}, ${value})`;
  return binding.element === -1 && takesNodes(component) ? `($more ? ${el} : $node).textContent = ${value}` : undefined;
}

export const fillsText = ({ bindings }: ClientList): boolean => bindings.some(({ target }) => target.kind === "text");

function writeAt(out: Splice, component: ComponentModel, source: string, list: ClientList, one: string): void {
  const two = one + indent;
  out.insert(`${one}const $at${list.marker} = ($el) => {\n${two}const $key = $el.closest("[data-k]").dataset.k;\n${two}let $it;\n${two}`);
  const wraps = list.optional && !sharesSource(component, source, list);
  if (wraps) out.insert("(");
  writeSource(out, component, source, list);
  if (wraps) out.insert(")");
  out.insert(`.some(($x, $n) => \`\${$k${list.marker}($x, $n)}\` === $key && ($it = [$x, $n]));\n${two}return $it;\n${one}};\n`);
}

const hasUrl = ({ target }: Binding): boolean => target.kind === "url";

function sharesUrl(component: ComponentModel): boolean {
  return listsIn(component).some(({ bindings }) => bindings.filter(hasUrl).length > 1);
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
  for (const list of component.lists) writeListFunction(out, component, source, list, flush, indent);
}

function writeListFunction(out: Splice, component: ComponentModel, source: string, list: ClientList, flush: boolean, depth: string): void {
  const finds = findsItem(component, list);
  const { marker } = list;
  if (sharesSource(component, source, list)) {
    out.insert(`${depth}const $s${marker} = () => `);
    copySource(out, component, source, list);
    out.insert(";\n");
  }
  if (flush || finds) writeKey(out, component, source, list, depth);
  if (flush && hasStarted(list)) out.insert(`${depth}let $kept${marker} = [];\n`);
  if (flush) {
    const forms = [list, ...list.shapes];
    if (forms.some(hasIds)) out.insert(`${depth}let $n${marker} = 0;\n`);
    if (forms.some(({ ends }) => ends)) out.insert(`${depth}const $w${marker} = new Set();\n`);
    writeFill(out, component, source, list, depth);
    if (holdsItems(component, list)) out.insert(`${depth}let $items${marker};\n`);
    const all = copiesOf(component, list);
    out.insert(`${depth}const $list${marker} = ${all === undefined ? "" : `new Map(Array.from(${all}, ($t) => [$t, `}$reconcile(${all === undefined ? `$t${marker}` : "$t"}, `);
    if (holdsItems(component, list)) out.insert(`() => $items${marker}`);
    else if (sharesSource(component, source, list)) out.insert(`$s${marker}`);
    else {
      out.insert("() => ");
      copySource(out, component, source, list);
    }
    out.insert(`, $k${marker}, $fill${marker}${list.still ? ", 1" : ""})${all === undefined ? "" : "]))"};\n`);
    const heard = forms.flatMap((form) => [...hearing(form)].filter(([, parts]) => attachedIn(component, form).length === 0 || parts.some((part) => part.marker === form.root)).map(([local]) => local));
    for (const local of new Set(heard)) out.insert(all === undefined ? `${depth}${local}($t${marker}.parentNode);\n` : `${depth}${all}.forEach(($t) => ${local}($t.parentNode));\n`);
  }
  if (finds) writeAt(out, component, source, list, depth);
}

// What a row whose item is the same still has to look at, and whether the source changed. Nothing is said of a list that looks at every row in every pass.
function passArguments(component: ComponentModel, list: ClientList, mask: string): string {
  const { given, mask: all, parameters } = list;
  const bindings = [list, ...list.shapes].flatMap((form) => form.bindings);
  const parts = partsOf(list);
  const every = list.again || hasStarted(list) || (parameters[1]?.reads.length ?? 0) > 0 || parts.some(({ controls }) => controls) || bindings.some((binding) => binding.target.kind !== "part" && binding.target.kind !== "pass" && !keepsValue(binding));
  const gated = isGated(component, list);
  if (every) return gated ? `${mask} & ${given} ? -1 : ${mask}, ${mask} & ${given}` : "";
  if (gated) return `${mask} & ${all & ~given}, ${mask} & ${given}`;
  return follows(list, all) ? "" : "0";
}

export function writeClientList(out: Splice, component: ComponentModel, source: string, list: ClientList, blockMask: number | undefined, mask: string, outer: string): void {
  const { marker } = list;
  const test = blockMask === undefined ? "" : `if (${mask} & ${blockMask}) `;
  const started = hasStarted(list);
  const ends = [list, ...list.shapes].some((form) => form.ends);
  const given = component.lists.includes(list) ? passArguments(component, list, mask) : "";
  const each = `$list${marker}.get($t)(${given})`;
  const several = list.each === "many" ? `$t${marker}.forEach(($t) => ${each});\n` : `${each.replace("$t", `$t${marker}`)};\n`;
  const run = copiesOf(component, list) === undefined ? `$list${marker}(${given});\n` : several;
  if (!holdsItems(component, list) && !ends) {
    out.insert(`${outer}${test}${run}`);
    return;
  }
  const depth = outer + indent;
  out.insert(`${outer}${test}{\n`);
  if (holdsItems(component, list)) {
    out.insert(`${depth}$items${marker} = `);
    writeSource(out, component, source, list);
    out.insert(";\n");
  }
  if (component.dev) out.insert(`${depth}$keys(${JSON.stringify(component.id)}, ${listsIn(component).indexOf(list)}, $items${marker}.map($k${marker}));\n`);
  if (started) {
    out.insert(`${depth}const $ids = new Set($items${marker}.map(($x, $n) => \`\${$k${marker}($x, $n)}\`));\n`);
    out.insert(`${depth}$kept${marker} = $kept${marker}.filter(($r) => $ids.has($r[0].dataset.k) || $safe($r));\n`);
    const moved = `(${pulls(component) ? "$pull()" : "$dirty"} & ${blockMask})`;
    out.insert(`${depth}if (!${moved}) {\n${depth}${indent}${run}`);
    out.insert(`${depth}${indent}$kept${marker} = $kept${marker}.filter(($r) => $r[0].parentNode || $safe($r));\n`);
    out.insert(`${depth}${indent}$kept${marker}.every(($r) => $safe($r, 1) && !${moved});\n${depth}}\n`);
  } else out.insert(`${depth}${run}`);
  if (ends) out.insert(`${depth}$w${marker}.forEach(($r) => $r.parentNode || ($w${marker}.delete($r), $drop($r)));\n`);
  out.insert(`${outer}}\n`);
}
