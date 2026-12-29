import { sideOf } from "../analyse/branches.ts";
import type { Binding, ClientList, ComponentModel, ControlRead, Meeting } from "../analyse/model.ts";
import { listsIn, metLists } from "../analyse/rows.ts";
import { sendsOf } from "../analyse/shared.ts";
import { writesUnarrived } from "../analyse/unarrived.ts";
import type { Splice } from "../splice.ts";
import { elementOf, indent, keptProps, linkOf, lookupName, readsLoop, writeLoopLocals } from "./attach.ts";
import { copiesAround, listName, sideTest } from "./branches.ts";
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

export function meetingImports(components: readonly ComponentModel[], isRow = false): string {
  const meetRow = isRow ? components.some(({ controls }) => controls.meets.length > 0) : components.some(({ controls, lists }) => listsIn({ lists }).some(({ bindings }) => controls.meets.some(({ binding }) => bindings.includes(binding))));
  return [
    helperImport("early", { meet: meetRow || components.some((component) => ownMeets(component).length > 0) }),
    helperImport("early-rows", { meetRow }),
    helperImport("early-radio", { chosen: components.some(({ controls }) => controls.meets.some(({ radio }) => radio)) }),
  ].join("");
}

export function wakingHelpers(components: readonly ComponentModel[]): Readonly<Record<string, boolean>> {
  return {
    ready: components.some((component) => waitsForGiver(component) && (meetsControls(component) || component.controls.wakes.length > 0)),
    wake: components.some(({ controls }) => controls.wakes.length > 0),
  };
}

export const meetsControls = (component: ComponentModel): boolean => ownMeets(component).length > 0 || (waitsForGiver(component) && metRows(component) !== 0);

const metMask = (component: ComponentModel): number => ownMeets(component).reduce((all, { binding }) => all | binding.mask, waitsForGiver(component) ? metRows(component) : 0);

// What an instance that waits for its giver writes only then, since the control may hold what a visitor did.
export const heldBack = (component: ComponentModel): number => (waitsForGiver(component) ? metMask(component) : 0);

// A state bit is left out: it may write a prop with no value yet beside the control. A component that starts with all its bits set gets back those that were held.
const startMask = (component: ComponentModel): number => {
  if (!waitsForGiver(component)) return 0;
  const kept = keptProps(component);
  return metRows(component) | (component.late && !writesUnarrived(component, kept) ? heldBack(component) & kept : 0);
};

const isReceiving = ({ receives }: ComponentModel): boolean => receives.some(({ state }) => state !== undefined);

const runsOf = (component: ComponentModel, { handlers }: Meeting, flush: boolean): string =>
  handlers.map((handler) => `[${JSON.stringify(handler.event)}, ${metName(component, handler, flush)}]`).join(", ");

// Before the live props are received, so that a value that waits is not written over what the visitor did.
export function writeMeets(out: Splice, component: ComponentModel, source: string): void {
  const meets = ownMeets(component);
  for (const handler of new Set(meets.flatMap(({ handlers }) => handlers))) writeMet(out, component, source, handler, needsFlush(component), indent);
  if (meetsControls(component) && isReceiving(component)) out.insert(`${indent}let $on;\n`);
}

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
  const radio = ownMeets(component).some((meeting) => meeting.radio);
  out.insert(`${depth.slice(indent.length)}]${later === undefined ? "" : `, false, ${later}`}${radio ? ", $chosen" : ""})`);
}

export function writeRowMeets(out: Splice, component: ComponentModel, source: string, list: ClientList, row: string, depth: string): void {
  const meets = meetsOf(component, list);
  if (meets.length === 0) return;
  const flush = needsFlush(component);
  for (const handler of new Set(meets.flatMap(({ handlers }) => handlers))) writeMet(out, component, source, handler, flush, depth);
  out.insert(`${depth}let ${meets.map(({ binding }) => boundName(list, binding)).join(", ")};\n`);
  const items = meets.map((meeting) => `[${meeting.binding.element === list.root || meeting.binding.element === -1 ? row : lookupName(meeting.binding.element)}, ${boundName(list, meeting.binding)}, ${runsOf(component, meeting, flush)}]`);
  out.insert(`${depth}let $met = 1;\n${depth}if (${row}.isConnected) $meetRow($meet, () => [${items.join(", ")}], ($v) => ($met = $v)${meets.some(({ radio }) => radio) ? ", $chosen" : ""});\n`);
}

export const boundName = ({ bindings }: ClientList, binding: Binding): string => `$b${bindings.indexOf(binding)}`;

export function writeWakes(out: Splice, component: ComponentModel): void {
  const inRows = new Set(listsIn(component).flatMap(({ elements }) => elements.map(({ marker }) => marker)));
  const markers = component.controls.wakes.filter((marker) => !inRows.has(marker));
  if (markers.length === 0) return;
  const calls = markers.map((marker) => (marker === -1 ? "$wake($core);" : elementOf(component, marker)?.count === "many" ? `${listName(component, marker)}.forEach(($el) => $wake($el));` : `$wake(${listName(component, marker)});`));
  const body = (depth: string): string => calls.map((call) => `${depth}${call}\n`).join("");
  if (!waitsForGiver(component)) {
    out.insert(body(indent));
    return;
  }
  const depth = indent.repeat(2);
  out.insert(`${indent}const $pass = () => {\n${depth}if ($ready(${linkOf(component)}, $pass)) {\n${body(depth + indent)}${depth}}\n${indent}};\n${indent}$pass();\n`);
}

function writeMeetSync(out: Splice, component: ComponentModel, source: string, depth: string): void {
  if (pulls(component)) out.insert(`${depth}$pull();\n`);
  for (const derived of component.derived) if (derived.shared.length > 0 || derived.kept) out.insert(`${depth}$c_${derived.names[0]} = 0;\n`);
  const written = component.controls.written | startMask(component);
  const waits = waitsForGiver(component);
  const inner = waits ? depth + indent : depth;
  if (waits) out.insert(`${depth}if ($ready(${linkOf(component)}, ${component.controls.wakes.length > 0 ? "() => ($sync(), $pass())" : "$sync"})) {\n`);
  const met = ownMeets(component);
  const mayWait = met.some(({ waits }) => waits);
  if (met.length > 0) {
    out.insert(`${inner}${mayWait ? "if (" : ""}`);
    writeMeetings(out, component, source, inner + indent, mayWait ? `() => $flush($dirty |= ${written})` : undefined);
    out.insert(mayWait ? `) $dirty &= ${~written};\n${inner}else ` : `;\n${inner}`);
  } else out.insert(inner);
  out.insert(`$dirty |= ${written};\n`);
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
  out.insert(`${indent}};\n${meets && isReceiving(component) ? `${indent}$on = 1;\n` : ""}${indent}$sync();\n`);
  out.insert(`${indent}addEventListener("pageshow", $sync${component.removable ? ", { signal: $stop.signal }" : ""});\n`);
}
