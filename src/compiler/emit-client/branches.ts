import { conditionalOf, conditionsOf, initialSide, sideIndex, sideOf } from "../analyse/branches.ts";
import type { ClientList, ComponentModel, Conditional, ConditionalBlock, ConditionalTest, FlushBlock, MarkedElement, Range } from "../analyse/model.ts";
import { type Splice, writeIndex } from "../splice.ts";
import { copyCode, elementOf, indent, lookupName, lookupOf, readsConstant, readsLoop, searchedNode, selectorText, shareLoop, templateSelector, writeLoopConstants, writeLoopData, writeLoopLocals } from "./attach.ts";
import { isCheckable, writeBlocks, writeCheck } from "./flush.ts";

export interface Lookups {
  out: Splice;
  component: ComponentModel;
  source: string;
  used: ReadonlySet<number>;
  // Elements inside the copies of a branch that code outside the copies needs.
  listed: ReadonlySet<number>;
  // Whether three or more elements are found by the one short function.
  shares: boolean;
}

// The nearest conditional around an element that has zero or several copies.
export const copiesAround = (component: ComponentModel, marker: number): Conditional | undefined => copiesIn(component, sideOf(component, marker));

export function copiesIn(component: ComponentModel, scope: number | undefined): Conditional | undefined {
  for (let side = scope; side !== undefined; ) {
    const conditional = conditionalOf(component, side);
    if (conditional?.each === "many") return conditional;
    side = conditional?.scope;
  }
  return undefined;
}

export function listName(component: ComponentModel, marker: number): string {
  return copiesAround(component, marker) === undefined ? lookupName(marker) : `$l${marker}`;
}

export function search(component: ComponentModel, scope: number | undefined, selector: string, many: boolean): string {
  const base = scope === undefined ? searchedNode(component) : lookupName(scope);
  if (component.deep) return `$deep(${base}, ${selector}, $own)${many ? "" : "[0]"}`;
  if (!component.nested || (scope !== undefined && !component.mixed)) return `${base}.${many ? "querySelectorAll" : "querySelector"}(${selector})`;
  return `[...${base}.querySelectorAll(${selector})].${many ? "filter" : "find"}($own)`;
}

const firstMarker = (conditional: Conditional): number => conditional.sides[0]?.marker ?? -1;

// The code that shares one reading of the loop values of a branch's first side, when its conditions and that side need the same one.
// A branch in a row reads them once for each copy, another one in the flush, around the side when its block has no mask of its own.
export function sharedLoop(component: ComponentModel, marker: number, inFlush: boolean): Range[] | undefined {
  const conditional = component.conditionals.find((c) => firstMarker(c) === marker);
  if (conditional === undefined) return undefined;
  if (conditional.each === "one") {
    const block = blockOf(component.flush.blocks, component.conditionals.indexOf(conditional));
    if (!inFlush || block === undefined || isMasked(block)) return undefined;
  }
  const conditions = conditionsOf(conditional.test);
  const bindings = component.bindings.filter(({ element }) => element === marker).map(({ expression }) => expression);
  return shareLoop(component, marker, conditions, bindings) ? [...conditions, ...bindings] : undefined;
}

export function sideTest(component: ComponentModel, side: number): string {
  const conditional = conditionalOf(component, side) as Conditional;
  return conditional.sides.length === 1 ? `$on${side}` : `$i${firstMarker(conditional)} === ${sideIndex(conditional, side)}`;
}

type Start = "in" | "out" | "either";

function startOf(component: ComponentModel, conditional: Conditional, index: number): Start {
  const initial = initialSide(component, conditional);
  if (initial === undefined) return "either";
  return initial === index ? "in" : "out";
}

const foundNames: Readonly<Record<Start, string>> = { in: "$e", out: "$t", either: "$f" };

function branchSelector(component: ComponentModel, marker: number, start: Start): string {
  const element = selectorText(component, marker);
  const template = element.replace("data-r", "data-t");
  return JSON.stringify({ in: element, out: template, either: `${element},${template}` }[start]);
}

function writeSide(look: Lookups, conditional: Conditional, marker: number, start: Start, depth: string): void {
  const { out, component } = look;
  const [element, template, on, found] = [`$e${marker}`, `$t${marker}`, `$on${marker}`, `${foundNames[start]}${marker}`];
  if (component.dev && elementOf(component, marker)?.count === "one") out.insert(`${depth}$find(${JSON.stringify(component.id)}, [[${marker}, ${found}]]);\n`);
  const single = conditional.sides.length === 1;
  if (start === "either") {
    out.insert(`${depth}${single ? "let" : "const"} ${on} = !${found}.dataset.t;\n`);
    out.insert(`${depth}const ${element} = ${on} ? ${found} : ${found}.content.firstElementChild;\n`);
    out.insert(`${depth}const ${template} = ${on} ? document.createElement("template") : ${found};\n`);
  } else {
    if (start === "out") out.insert(`${depth}const ${element} = ${found}.content.firstElementChild;\n`);
    else out.insert(`${depth}const ${template} = document.createElement("template");\n`);
    if (single) out.insert(`${depth}let ${on} = ${start === "in"};\n`);
  }
  if (look.listed.has(marker)) out.insert(`${depth}$l${marker}.push(${element});\n`);
}

function writeSides(look: Lookups, conditional: Conditional, depth: string, declare: (marker: number, start: Start, index: number) => void): void {
  const { out, component } = look;
  const first = firstMarker(conditional);
  conditional.sides.forEach(({ marker }, index) => {
    const start = startOf(component, conditional, index);
    declare(marker, start, index);
    writeSide(look, conditional, marker, start, depth);
  });
  if (conditional.sides.length > 1) {
    out.insert(`${depth}const $s${first} = [${conditional.sides.map(({ marker }) => `[$e${marker}, $t${marker}]`).join(", ")}];\n`);
    const found = conditional.sides.map(({ marker }, index) => `$on${marker} ? ${index} : `).join("");
    out.insert(`${depth}let $i${first} = ${initialSide(component, conditional) ?? `${found}-1`};\n`);
  }
  for (const { marker } of conditional.sides) writeLookupsIn(look, marker, depth);
}

function blockOf(blocks: readonly FlushBlock[], index: number): ConditionalBlock | undefined {
  for (const block of blocks) {
    if (!("sides" in block)) continue;
    if (block.conditional === index) return block;
    const inner = block.sides.map((side) => blockOf(side, index)).find((found) => found !== undefined);
    if (inner !== undefined) return inner;
  }
  return undefined;
}

function writeCopies(look: Lookups, conditional: Conditional, depth: string): void {
  const { out, component, source } = look;
  const inner = depth + indent;
  const several = conditional.sides.length > 1;
  const names = conditional.sides.map(({ marker }, index) => {
    const start = startOf(component, conditional, index);
    const found = search(component, conditional.scope, branchSelector(component, marker, start), true);
    const list = found.startsWith("[") ? found : `[...${found}]`;
    if (index > 0) out.insert(`${depth}const $q${marker} = ${list};\n`);
    return { name: `${foundNames[start]}${marker}`, list };
  });
  const [first] = names;
  out.insert(`${depth}const $k${firstMarker(conditional)} = ${first?.list}.map((${first?.name}${several ? ", $at" : ""}) => {\n`);
  writeSides(look, conditional, inner, (marker, _start, index) => {
    if (index > 0) out.insert(`${inner}const ${names[index]?.name} = $q${marker}[$at];\n`);
  });
  const marker = firstMarker(conditional);
  const shared = sharedLoop(component, marker, false) ?? [];
  writeLoopData(out, component, source, marker, `$e${marker}`, shared, inner);
  const checked = component.dev ? component.bindings.filter((binding) => copiesAround(component, binding.element) === conditional && isCheckable(component, binding)) : [];
  // The function returned below has these constants too, under the same names.
  const isBlock = checked.length > 0 && readsConstant(component, shared);
  const deep = isBlock ? inner + indent : inner;
  if (isBlock) out.insert(`${inner}{\n`);
  if (isBlock) writeLoopConstants(out, component, source, marker, shared, deep);
  for (const binding of checked) writeCheck(out, component, source, binding, deep);
  if (isBlock) out.insert(`${inner}}\n`);
  const block = blockOf(component.flush.blocks, component.conditionals.indexOf(conditional));
  if (block !== undefined) {
    const masked = isMasked(block);
    out.insert(`${inner}return (${masked ? "$mask" : ""}) => {\n`);
    writeLoopConstants(out, component, source, marker, shared, inner + indent);
    writeConditional(out, component, source, masked ? block : { ...block, mask: undefined }, "$mask", inner + indent);
    out.insert(`${inner}};\n`);
  }
  out.insert(`${depth}});\n`);
}

export function writeLookupsIn(look: Lookups, scope: number | undefined, depth: string): void {
  const { out, component, used, listed } = look;
  const elements = component.elements.filter((e) => e.scope === scope && used.has(e.marker) && conditionalOf(component, e.marker) === undefined);
  const conditionals = component.conditionals.filter((c) => c.scope === scope && c.sides.some(({ marker }) => used.has(marker)));
  const lists = component.lists.filter((list) => list.scope === scope && used.has(list.marker));
  const items: (MarkedElement | Conditional | ClientList)[] = [...elements, ...conditionals, ...lists];
  const order = (item: MarkedElement | Conditional | ClientList): number => ("marker" in item ? item.marker : firstMarker(item));
  for (const item of items.sort((a, b) => order(a) - order(b))) {
    if ("source" in item) {
      const several = item.each === "many";
      out.insert(`${depth}const $t${item.marker} = ${search(component, scope, templateSelector(component, item.marker), several)};\n`);
      if (listed.has(item.marker)) out.insert(`${depth}$l${item.marker}.push(${several ? "..." : ""}$t${item.marker});\n`);
    } else if ("marker" in item) {
      const name = lookupName(item.marker);
      const many = item.each === "many";
      out.insert(`${depth}const ${name} = ${lookupOf(component, item, look.shares)};\n`);
      if (listed.has(item.marker)) out.insert(`${depth}$l${item.marker}.push(${many ? "..." : ""}${name});\n`);
    } else if (item.each === "many") {
      writeCopies(look, item, depth);
    } else {
      writeSides(look, item, depth, (marker, start) => {
        out.insert(`${depth}const ${foundNames[start]}${marker} = ${search(component, scope, branchSelector(component, marker, start), false)};\n`);
      });
    }
  }
}

function isMasked(block: ConditionalBlock): boolean {
  return block.sides.some((side) => side.some((inner) => inner.mask !== undefined));
}

type CopyRange = (range: Range) => void;

export function writeShows(out: Splice, copy: CopyRange, found: number | ConditionalTest): void {
  if (typeof found === "number") {
    out.insert(String(found === 0));
    return;
  }
  const direct = found.yes === 0 && found.no === -1;
  if (direct || (found.yes === -1 && found.no === 0)) {
    out.insert(direct ? "!!(" : "!(");
    copy(found.condition);
    out.insert(")");
    return;
  }
  out.insert("((");
  copy(found.condition);
  out.insert(") ? ");
  writeShows(out, copy, found.yes);
  out.insert(" : ");
  writeShows(out, copy, found.no);
  out.insert(")");
}

// The old side leaves before the new one enters, so two sides never share a radio group.
function writeMove(out: Splice, component: ComponentModel, source: string, conditional: Conditional, depth: string, fresh: string): void {
  const first = firstMarker(conditional);
  const copy = (range: Range): void => copyCode(out, component, source, range);
  if (conditional.sides.length === 1) {
    out.insert(`${depth}if (`);
    writeShows(out, copy, conditional.test);
    const away = `$e${first}.replaceWith($t${first})`;
    const move = `($on${first} = !$on${first}) ? $t${first}.replaceWith($e${first}) : ${component.holds ? `(${away}, $t${first}.content.append($e${first}))` : away};`;
    out.insert(fresh === "" ? ` !== $on${first}) ${move}\n` : ` !== $on${first}) {\n${depth}${indent}${fresh}\n${depth}${indent}${move}\n${depth}}\n`);
    return;
  }
  const [next, now, sides, inner] = [`$n${first}`, `$i${first}`, `$s${first}`, depth + indent];
  out.insert(`${depth}const ${next} = `);
  writeIndex(out, conditional.test, copy);
  out.insert(`;\n${depth}if (${next} !== ${now}) {\n`);
  if (fresh !== "") out.insert(`${inner}${fresh}\n`);
  out.insert(`${inner}${sides}[${now}]?.[0].replaceWith(${sides}[${now}][1]);\n${component.holds ? `${inner}${sides}[${now}]?.[1].content.append(${sides}[${now}][0]);\n` : ""}${inner}${now} = ${next};\n`);
  out.insert(`${inner}${sides}[${now}]?.[1].replaceWith(${sides}[${now}][0]);\n${depth}}\n`);
}

function writeConditional(out: Splice, component: ComponentModel, source: string, block: ConditionalBlock, mask: string, depth: string): void {
  const conditional = component.conditionals[block.conditional] as Conditional;
  const first = firstMarker(conditional);
  const conditions = conditionsOf(conditional.test);
  const shared = sharedLoop(component, first, true);
  const local = shared === undefined ? conditions : conditional.each === "many" ? [] : shared;
  const masked = isMasked(block);
  const own = masked ? `$m${first}` : mask;
  const guard = block.mask === undefined ? undefined : `if (${mask} & ${block.mask}) {\n`;
  const braces = guard ?? (readsLoop(component, first, local) ? "{\n" : undefined);
  const moves = braces === undefined ? depth : depth + indent;
  const contents = masked || (guard === undefined && (shared === undefined || braces === undefined)) ? depth : moves;
  if (masked) out.insert(`${depth}let ${own} = ${mask};\n`);
  if (braces !== undefined) out.insert(`${depth}${braces}`);
  writeLoopLocals(out, component, source, first, `$e${first}`, local, moves);
  writeMove(out, component, source, conditional, moves, masked ? `${own} = -1;` : "");
  if (braces !== undefined && contents === depth) out.insert(`${depth}}\n`);
  block.sides.forEach((blocks, index) => {
    if (blocks.length === 0) return;
    out.insert(`${contents}if (${sideTest(component, conditional.sides[index]?.marker ?? -1)}) {\n`);
    writeBlocks(out, component, source, blocks, own, contents + indent);
    out.insert(`${contents}}\n`);
  });
  if (contents !== depth) out.insert(`${depth}}\n`);
}

export function writeConditionalBlock(out: Splice, component: ComponentModel, source: string, block: ConditionalBlock, mask: string, depth: string): void {
  const conditional = component.conditionals[block.conditional] as Conditional;
  if (conditional.each === "one") {
    writeConditional(out, component, source, block, mask, depth);
    return;
  }
  const masked = isMasked(block);
  const guard = masked || block.mask === undefined ? "" : `if (${mask} & ${block.mask}) `;
  out.insert(`${depth}${guard}$k${firstMarker(conditional)}.forEach(($run) => $run(${masked ? mask : ""}));\n`);
}
