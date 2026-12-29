import { dataVForm, iterationCaptures } from "../analyse/captures.ts";
import { markerOf } from "../analyse/ids.ts";
import type { Capture, ComponentModel, MarkedElement, Range } from "../analyse/model.ts";
import type { Splice } from "../splice.ts";
import { literal, type Piece } from "./jsx.ts";

function copyChain(out: Splice, source: string, range: Range): void {
  const text = source.slice(range.start, range.end);
  let cursor = 0;
  let links = 0;
  for (const dot of text.matchAll(/\??\./g)) {
    out.copy(range.start + cursor, range.start + dot.index);
    out.insert("?.");
    cursor = dot.index + dot[0].length;
    links += 1;
  }
  out.copy(range.start + cursor, range.end);
  if (links > 0) out.insert(" ?? null");
}

function writeCapture(out: Splice, helpers: Set<string>, source: string, { expression, pick, built }: Capture): void {
  if (pick !== undefined) {
    helpers.add("$pick");
    out.insert("$pick(");
  }
  if (built) out.copy(expression.start, expression.end);
  else copyChain(out, source, expression);
  if (pick !== undefined) out.insert(`, ${JSON.stringify(pick.fields)}${pick.each ? ", true" : ""})`);
}

export function markerParts(
  out: Splice,
  helpers: Set<string>,
  component: ComponentModel,
  element: MarkedElement,
  source: string,
  name: "data-r" | "data-o" = "data-r",
): readonly Piece[] {
  const parts: Piece[] = [` ${name}="${markerOf(component, element.marker)}"`];
  const index = element.index;
  if (index !== undefined) {
    parts.push(() => {
      helpers.add("$a");
      out.insert(`$a("data-i", ${index})`);
    });
  }
  const captures = iterationCaptures(component, element.marker);
  if (captures.length > 0) {
    parts.push(() => {
      helpers.add("$v");
      out.insert(`$v($ctx, ${literal(dataVForm(captures.map((c) => c.shape)))}, $file, [`);
      captures.forEach((capture, at) => {
        if (at > 0) out.insert(", ");
        writeCapture(out, helpers, source, capture);
      });
      out.insert(`], [${captures.map((capture) => capture.offset).join(", ")}])`);
    });
  }
  const unmarked = name === "data-o" ? undefined : unmarkedTest(component);
  return unmarked === undefined ? parts : parts.map((part) => unless(out, unmarked, part));
}

export function ownTest(component: ComponentModel): string {
  if (component.passive && component.inRows) return "!$own ? $own : ";
  if (component.passive) return "$own === undefined ? undefined : ";
  return component.inRows ? '$own === "" ? "" : ' : "";
}

export function unmarkedTest(component: ComponentModel): string | undefined {
  if (component.passive && component.inRows) return "!$own";
  if (component.passive) return "$own === undefined";
  return component.inRows ? '$own === ""' : undefined;
}

function unless(out: Splice, test: string, part: Piece, otherwise?: () => void): Piece {
  return () => {
    out.insert(`${test} ? `);
    if (otherwise === undefined) out.insert('""');
    else otherwise();
    out.insert(" : ");
    if (typeof part === "string") out.insert(literal(part));
    else part();
  };
}

// A component that is only given handlers or live props is no root where it is given none.
export function rootTest(component: ComponentModel): string {
  return unmarkedTest(component)?.replace(/^!|===/, (test) => (test === "!" ? "!!" : "!==")) ?? "true";
}

export function rootPart(out: Splice, helpers: Set<string>, component: ComponentModel, source: string): readonly Piece[] {
  const ids = component.channels.filter(({ kind }) => kind === "provider").map(({ id }) => id);
  const unmarked = unmarkedTest(component);
  const root = (): void => {
    writeRoot(out, helpers, component, source, "$c");
    out.insert(")");
  };
  const place = (): void => {
    helpers.add("$late");
    out.insert(`$late($ctx, ${literal(component.id)}, $load, $own)`);
  };
  return [
    unmarked === undefined ? root : unless(out, unmarked, root, component.passive && component.mayHold ? place : undefined),
    ids.length === 0 ? "" : ` data-x="${ids.join(" ")}"`,
    ...(component.receives.length + component.takes.length === 0 ? [] : [() => out.insert('$own ?? ""')]),
  ];
}

// The attributes of a component that returns another one: `$k` writes them on the element of that one.
export function writeOuter(out: Splice, helpers: Set<string>, component: ComponentModel, source: string): void {
  helpers.add("$q");
  const ids = component.channels.filter(({ kind }) => kind === "provider").map(({ id }) => id);
  writeRoot(out, helpers, component, source, "$q");
  const owned = component.receives.length + component.takes.length > 0;
  if (ids.length > 0 || owned) out.insert(`, ${literal(ids.join(" "))}`);
  if (owned) out.insert(", $own");
  if (component.island === "late") out.insert(`${ids.length > 0 || owned ? "" : ', ""'}${owned ? "" : ', ""'}, $data`);
  out.insert(")");
}

export const maxSent = 28;
// Not the first bit, which `true` has.
export const sentBit = (slot: number): number => 2 << slot;

function writeRoot(out: Splice, helpers: Set<string>, component: ComponentModel, source: string, helper: "$c" | "$q"): void {
  const captures = component.captures.filter((capture) => capture.scope === "instance").sort((a, b) => a.slot - b.slot);
  out.insert(`${helper}($ctx, ${literal(component.id)}, $file, [`);
  captures.forEach((capture, index) => {
    if (index > 0) out.insert(", ");
    const state = component.states.find((s) => s.capture === capture.slot);
    const held = state && component.bindings.find((binding) => binding.held?.local === state.local)?.held;
    const absent = capture.absent === true ? " ?? null" : "";
    if (held !== undefined && source.slice(capture.expression.start, capture.expression.end) !== held.text) out.insert(`${held.text} ?? null`);
    else if (state !== undefined && component.starts.includes(state)) out.insert(`$got ? [${state.name}${absent}] : null`, capture.expression.start);
    else if (state !== undefined) {
      const sent = component.late ? component.receives.findIndex((received) => received.state === state) : -1;
      out.insert(`${sent < 0 || sent > maxSent ? "" : `$got & ${sentBit(sent)} ? null : `}${state.name}${absent}`, capture.expression.start);
    }
    else writeCapture(out, helpers, source, capture);
  });
  out.insert(`], [${captures.map((capture) => capture.offset).join(", ")}], $load${component.island === "never" || component.island === "late" ? "" : ", $data"}`);
}
