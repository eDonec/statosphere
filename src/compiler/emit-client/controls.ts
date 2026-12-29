import { sideOf } from "../analyse/branches.ts";
import type { Binding, ClientList, ComponentModel, ControlRead, Meeting } from "../analyse/model.ts";
import { listsIn, metLists, wokenAlone } from "../analyse/rows.ts";
import { sendsOf } from "../analyse/shared.ts";
import { writesUnarrived } from "../analyse/unarrived.ts";
import type { Splice } from "../splice.ts";
import { elementOf, indent, keptProps, linkOf, lookupName, markerSelector, readsLoop, writeLoopLocals } from "./attach.ts";
import { copiesAround, listName, search, sideTest } from "./branches.ts";
import { metName, writeMet } from "./events.ts";
import { hasDirty, needsFlush, writeValue } from "./flush.ts";
import { pulls } from "./shared.ts";
import { helperImport } from "./stores.ts";

export function hasControls(component: ComponentModel): boolean {
  const { reads, written } = component.controls;
  return reads.length > 0 || written !== 0 || meetsControls(component);
}

export const metRows = (component: ComponentModel): number => {
  const lists = metLists(component);
  return lists.length === 0 ? 0 : component.first || lists.reduce((all, { mask }) => all | mask, 0);
};

export const controlRead = ({ state, element, property, number }: ControlRead): string => `${state} = ${number ? "+" : ""}${lookupName(element)}.${property}`;

const waitsForGiver = ({ receives, takes }: ComponentModel): boolean => receives.length + takes.length > 0;

const ownMeets = ({ controls, lists }: ComponentModel): Meeting[] => {
  const inRows = new Set(listsIn({ lists }).flatMap(({ bindings }) => bindings));
  return controls.meets.filter(({ binding }) => !inRows.has(binding));
};

export const meetsOf = ({ controls }: ComponentModel, { bindings }: ClientList): Meeting[] => controls.meets.filter(({ binding }) => bindings.includes(binding));

const importsMeet = (component: ComponentModel): boolean => (meetsControls(component) || component.controls.wakes.length > 0) && (component.heard.brings || (!waitsForGiver(component) && meetsControls(component)));

const takesMeet = (component: ComponentModel): boolean => waitsForGiver(component) && (meetsControls(component) || component.controls.wakes.length > 0) && !importsMeet(component);

const wakesRows = (component: ComponentModel): boolean => waitsForGiver(component) && listsIn(component).some(({ elements }) => elements.some(({ marker }) => component.controls.wakes.includes(marker)));

// Every component of a module gets the same function.
export function meetingImports(components: readonly ComponentModel[]): string {
  const meetRows = helperImport("early-rows", { meetRows: components.some((component) => metLists(component).length > 0) });
  const importing = components.filter(importsMeet);
  if (!importing.some(({ heard }) => heard.hard)) return helperImport("early", { meet: importing.length > 0 }) + meetRows;
  return `import { meet as $plain } from "stato:helper/early";\n${helperImport("early-hard", { judge: true })}${meetRows}const $meet = ($meetings, $later) => $plain($meetings, $later, $judge);\n`;
}

export function wakingHelpers(components: readonly ComponentModel[]): Readonly<Record<string, boolean>> {
  return {
    ready: components.some((component) => waitsForGiver(component) && (meetsControls(component) || component.controls.wakes.length > 0)),
    wake: components.some(({ controls }) => controls.wakes.length > 0),
  };
}

export const meetsControls = (component: ComponentModel): boolean => ownMeets(component).length > 0 || metLists(component).length > 0;

const metMask = (component: ComponentModel): number => ownMeets(component).reduce((all, { binding }) => all | binding.mask, metRows(component));

// What an instance that waits for its giver writes only then, since the control may hold what a visitor did.
export const heldBack = (component: ComponentModel): number => (waitsForGiver(component) ? metMask(component) : 0);

// A state bit is left out: it may write a prop with no value yet beside the control. A component that starts with all its bits set gets back those that were held.
const startMask = (component: ComponentModel): number => {
  if (!waitsForGiver(component)) return 0;
  const kept = keptProps(component);
  return component.late && !writesUnarrived(component, kept) ? heldBack(component) & kept : 0;
};

const isReceiving = ({ receives }: ComponentModel): boolean => receives.some(({ state }) => state !== undefined);

const runsOf = (component: ComponentModel, { handlers }: Meeting, flush: boolean): string =>
  handlers.map((handler) => `[${JSON.stringify(handler.event)}, ${metName(component, handler, flush)}]`).join(", ");

// Before the live props are received, so that a value that waits is not written over what the visitor did.
export function writeMeets(out: Splice, component: ComponentModel, source: string): void {
  const meets = ownMeets(component);
  for (const handler of new Set(meets.flatMap(({ handlers }) => handlers))) writeMet(out, component, source, handler, needsFlush(component), indent);
  const locals = [...(takesMeet(component) ? ["$meet"] : []), ...(wakesRows(component) ? ["$rest = []"] : []), ...(meetsControls(component) && isReceiving(component) ? ["$on", ...(metRows(component) === 0 ? [] : ["$late = 0"])] : [])];
  if (locals.length > 0) out.insert(`${indent}let ${locals.join(", ")};\n`);
}

// A value that comes before the giver has started writes no control yet.
export function writeHold(out: Splice, component: ComponentModel, depth: string): void {
  if (!meetsControls(component)) return;
  const held = heldBack(component);
  out.insert(metRows(component) === 0 ? `${depth}$on || ($dirty &= ${~held});\n` : `${depth}$on || ($late |= $dirty & ${held}, $dirty &= ${~held});\n`);
}

const readyTest = (component: ComponentModel, run: string): string => `${takesMeet(component) ? "$meet = " : ""}$ready(${linkOf(component)}, ${run})`;

function writeMeetings(out: Splice, component: ComponentModel, source: string, depth: string, later: string | undefined): void {
  out.insert("$meet(() => [\n");
  for (const meeting of ownMeets(component)) {
    const { binding } = meeting;
    const side = sideOf(component, binding.element);
    const loops = readsLoop(component, binding.element, [binding.expression]);
    const name = binding.element === -1 ? "$root" : listName(component, binding.element);
    const many = elementOf(component, binding.element)?.count === "many";
    out.insert(depth);
    if (!many && !loops && side === undefined) {
      out.insert(`[${name}, `);
      writeValue(out, component, source, binding);
      out.insert(`, ${runsOf(component, meeting, needsFlush(component))}],\n`);
      continue;
    }
    const tested = side !== undefined && copiesAround(component, binding.element) === undefined;
    out.insert(`...Array.from(${tested ? `${sideTest(component, side)} ? ` : ""}${many ? name : `[${name}]`}${tested ? " : []" : ""}, ($el) => {\n`);
    writeLoopLocals(out, component, source, binding.element, "$el", [binding.expression], depth + indent);
    out.insert(`${depth}${indent}return [$el, `);
    writeValue(out, component, source, binding);
    out.insert(`, ${runsOf(component, meeting, needsFlush(component))}];\n${depth}}),\n`);
  }
  out.insert(`${depth.slice(indent.length)}]${later === undefined ? "" : `, ${later}`})`);
}

export function writeRowMeets(out: Splice, component: ComponentModel, source: string, list: ClientList, row: string, depth: string): void {
  const meets = meetsOf(component, list);
  if (meets.length === 0) return;
  const flush = needsFlush(component);
  const handlers = [...new Set(meets.flatMap((meeting) => meeting.handlers))];
  for (const handler of handlers) if (!handler.delegated) writeMet(out, component, source, handler, flush, depth);
  out.insert(`${depth}let ${meets.map(({ binding }) => boundName(list, binding)).join(", ")};\n${depth}if (${row}.isConnected) {\n`);
  for (const handler of handlers) if (handler.delegated) writeMet(out, component, source, handler, flush, depth + indent);
  for (const meeting of meets) {
    const el = meeting.binding.element === list.root || meeting.binding.element === -1 ? row : lookupName(meeting.binding.element);
    out.insert(`${depth}${indent}${el}.$bound = () => [${el}, ${boundName(list, meeting.binding)}, ${runsOf(component, meeting, flush)}];\n`);
  }
  out.insert(`${depth}}\n`);
}

export function writeRowWake(out: Splice, component: ComponentModel, marker: number, el: string, depth: string): void {
  const wake = `${wokenAlone(component, marker) ? `${el}.$early || ` : ""}$wake(${el}${importsMeet(component) || takesMeet(component) ? ", $meet" : ""});\n`;
  out.insert(`${depth}${wakesRows(component) ? `if ($rest) $rest.push(${el});\n${depth}else ` : ""}${wake}`);
}

export const boundName = ({ bindings }: ClientList, binding: Binding): string => `$b${bindings.indexOf(binding)}`;

export function writeWakes(out: Splice, component: ComponentModel): void {
  const inRows = new Set(listsIn(component).flatMap(({ elements }) => elements.map(({ marker }) => marker)));
  const markers = component.controls.wakes.filter((marker) => !inRows.has(marker));
  const alone = component.controls.shown.filter((marker) => inRows.has(marker) && wokenAlone(component, marker));
  const rows = wakesRows(component);
  if (markers.length + alone.length === 0 && !rows) return;
  const given = importsMeet(component) || takesMeet(component) ? ", $meet" : "";
  const calls = markers.map((marker) => (marker === -1 ? `$wake($core${given});` : elementOf(component, marker)?.count === "many" ? `${listName(component, marker)}.forEach(($el) => $wake($el${given}));` : `$wake(${listName(component, marker)}${given});`));
  calls.push(...alone.map((marker) => `${search(component, undefined, markerSelector(component, marker), true)}.forEach(($el) => $wake($el${given}));`));
  if (rows) calls.push(`$rest?.forEach(($el) => $wake($el${given}));`, "$rest = 0;");
  const body = (depth: string): string => calls.map((call) => `${depth}${call}\n`).join("");
  if (!waitsForGiver(component)) {
    out.insert(body(indent));
    return;
  }
  const depth = indent.repeat(2);
  out.insert(`${indent}const $pass = () => {\n${depth}if (${readyTest(component, "$pass")}) {\n${body(depth + indent)}${depth}}\n${indent}};\n${indent}$pass();\n`);
}

function writeMeetSync(out: Splice, component: ComponentModel, source: string, depth: string): void {
  if (pulls(component)) out.insert(`${depth}$pull();\n`);
  for (const derived of component.derived) if (derived.shared.length > 0 || derived.kept) out.insert(`${depth}$c_${derived.names[0]} = 0;\n`);
  const written = component.controls.written | startMask(component);
  const waits = waitsForGiver(component);
  const inner = waits ? depth + indent : depth;
  if (waits) out.insert(`${depth}if (${readyTest(component, component.controls.wakes.length > 0 ? "() => ($sync(), $pass())" : "$sync")}) {\n${isReceiving(component) ? `${inner}$on = 1;\n` : ""}`);
  const rows = metRows(component);
  if (metLists(component).length > 0) out.insert(`${inner}$meetRows($meet, $root, () => $flush($dirty |= ${rows}));\n`);
  const met = ownMeets(component);
  const mayWait = met.some(({ waits }) => waits);
  if (met.length > 0) {
    out.insert(`${inner}${mayWait ? "if (" : ""}`);
    writeMeetings(out, component, source, inner + indent, mayWait ? `() => $flush($dirty |= ${written})` : undefined);
    out.insert(mayWait ? `) $dirty &= ${~written};\n${inner}else ` : `;\n${inner}`);
  } else if (written !== 0) out.insert(inner);
  if (written !== 0) out.insert(`$dirty |= ${written};\n`);
  if (waits && rows !== 0 && isReceiving(component)) out.insert(`${inner}$dirty |= $late;\n${inner}$late = 0;\n`);
  if (waits) out.insert(`${depth}}\n`);
}

export function writeSync(out: Splice, component: ComponentModel, source: string): void {
  if (!hasControls(component)) return;
  const { reads, written } = component.controls;
  const depth = indent.repeat(2);
  const dirty = hasDirty(component);
  out.insert(`${indent}const $sync = () => {\n`);
  const meets = meetsControls(component);
  if (dirty && written !== 0 && !meets) out.insert(`${depth}$dirty |= ${written};\n`);
  for (const control of reads) {
    const { state, mask } = control;
    const read = controlRead(control);
    const sent = sendsOf(component, mask);
    const tell = sent === 0 ? "" : `$out |= ${sent}`;
    if (dirty) out.insert(`${depth}if (${state} !== (${read})) $dirty |= ${mask}${tell && `, ${tell}`};\n`);
    else out.insert(written === 0 ? `${depth}if (${state} !== (${read})) ${tell && `${tell}, `}$flush();\n` : `${depth}${tell ? `if (${state} !== (${read})) ${tell}` : read};\n`);
  }
  if (meets) writeMeetSync(out, component, source, depth);
  if (dirty || written !== 0) out.insert(`${depth}${written === 0 ? "if ($dirty) " : ""}$flush();\n`);
  out.insert(`${indent}};\n${indent}$sync();\n`);
  out.insert(`${indent}addEventListener("pageshow", $sync${component.removable ? ", { signal: $stop.signal }" : ""});\n`);
}
