import { dataVForm, iterationCaptures } from "../analyse/captures.ts";
import { isPassed, markerOf } from "../analyse/ids.ts";
import type { Capture, Channel, ChannelField, ComponentModel, MarkedElement, Picked, Range } from "../analyse/model.ts";
import { isHandlerName } from "../ts/nodes.ts";
import type { Splice } from "../splice.ts";
import { literal, type Piece } from "./jsx.ts";

function copyChain(out: Splice, source: string, range: Range, optional: boolean, absent = false): void {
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
  if ((links > 0 || absent) && !optional) out.insert(" ?? null");
}

export const idName = (start: number): string => `$id_${start}`;

function writeCapture(out: Splice, helpers: Set<string>, source: string, { expression, pick, built, optional, id, written, open, text, called, absent }: Capture): void {
  if (optional) openMaybe(out, helpers);
  if (pick !== undefined) {
    helpers.add("$pick");
    out.insert("$pick(");
  }
  if (called === true) {
    out.insert("typeof ");
    out.copy(expression.start, expression.end);
    out.insert(' === "function" ? undefined : ');
  }
  if (written !== undefined) {
    out.insert("(");
    out.copy(expression.start, expression.end);
    out.insert(written === "yes" ? ") ? 1 : 0" : ") ? 0 : 1");
  } else if (id === true) out.insert(idName(expression.start));
  else if (text !== undefined) out.insert(text, expression.start);
  else if (built) out.copy(expression.start, expression.end);
  else copyChain(out, source, expression, optional, absent);
  if (pick !== undefined) out.insert(`, ${JSON.stringify(pick.fields)}${pick.each ? ", true" : ""})`);
  if (optional) closeMaybe(out, open);
}

function openMaybe(out: Splice, helpers: Set<string>): void {
  helpers.add("$maybe");
  out.insert("$maybe(");
}

const closeMaybe = (out: Splice, open: Capture["open"]): void => out.insert(open === undefined ? ")" : `, ${JSON.stringify(open.prop)}${open.place === undefined ? "" : `, ${JSON.stringify(open.place)}`})`);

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
  const marks = name === "data-r" && (lends(component) || isSpare(component)) ? parts.map((part) => cut(out, helpers, part)) : parts;
  return unmarked === undefined ? marks : marks.map((part) => unless(out, unmarked, part));
}

function cut(out: Splice, helpers: Set<string>, part: Piece): Piece {
  return () => {
    helpers.add("$marks");
    out.insert("$marks($ctx, ");
    if (typeof part === "string") out.insert(literal(part));
    else part();
    out.insert(")");
  };
}

export function ownTest(component: ComponentModel): string {
  if (component.passive) return `${stillTest(component)} ? ${isPlainRow(component) ? "$own" : "undefined"} : `;
  if (component.holding && !component.inRows) return "$own === undefined ? undefined : ";
  return component.inRows ? '$own === "" ? "" : ' : "";
}

export const isOwned = ({ receives, takes }: ComponentModel): boolean => receives.length + takes.length > 0;

export const followedContexts = ({ channels }: ComponentModel): Channel[] => channels.filter(({ kind, followed }) => kind === "context" && followed !== undefined);

// Whether nothing that this instance follows can change: the parameter `$still` holds it where contexts are part of the answer.
const isPlainRow = (component: ComponentModel): boolean => component.inRows && followedContexts(component).length === 0;

export const stillTest = (component: ComponentModel): string => (followedContexts(component).length > 0 ? "$still" : component.inRows ? "!$own" : "$own === undefined");

// Whether all that it takes are functions to write with. They are called again where a context changes, and nothing else of the parent reaches it.
const mayKeep = (component: ComponentModel): boolean => component.takes.length > 0 && !component.inRows && component.takes.every(({ prop }) => !isHandlerName(prop)) && [component.receives, component.gives, component.handlers].every(({ length }) => length === 0);

export function stillParameter(forms: readonly ComponentModel[]): string {
  const found = forms.filter(({ passive }) => passive);
  const tests = new Set(found.flatMap(followedContexts).map(({ name, context }) => `$rests($ctx, ${context ?? name})`));
  if (tests.size === 0) return "";
  const owned = found.filter(isOwned);
  return `, $still = ${[...(owned.length === 0 ? [] : [owned.every(mayKeep) ? "$unheld($ctx, $own) !== undefined" : "$own === undefined"]), ...tests].join(" && ")}`;
}

// Whether each context that this component reads has the values of its fields.
export function fedParameter(forms: readonly ComponentModel[]): string {
  const tests = new Set(forms.filter(({ unfed }) => unfed).flatMap(({ channels }) => channels.filter(({ kind }) => kind === "context")).map(({ name, context }) => `$fills($ctx, ${context ?? name})`));
  return tests.size === 0 ? "" : `, $fed = ${[...tests].join(" && ")}`;
}

// What a caller may give a component after its props and the context, in the order `$k` passes it on.
const given = { $load: "$load?: string", $own: "$own?: string", $got: "$got = true" } as const;
const givenNames = Object.keys(given) as (keyof typeof given)[];

// A caller gives any of them, whatever the component asks for, so a parameter of the component's own stands behind them all.
export function parametersOf(forms: readonly ComponentModel[], own: string): string {
  const last = own !== "" || forms.some(({ late }) => late) ? "$got" : forms.some((component) => isOwned(component) || component.inRows || component.passive) ? "$own" : "$load";
  return `$ctx: RenderContext, ${givenNames.slice(0, givenNames.indexOf(last) + 1).map((name) => given[name]).join(", ")}${own}`;
}

export function writeArguments(out: Splice, values: Readonly<Partial<Record<keyof typeof given, () => void>>>): void {
  const last = givenNames.findLastIndex((name) => values[name] !== undefined);
  for (const name of givenNames.slice(0, last + 1)) {
    out.insert(", ");
    const write = values[name];
    if (write === undefined) out.insert("undefined");
    else write();
  }
}

function unmarkedTest(component: ComponentModel): string | undefined {
  if (component.passive) return stillTest(component);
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
  const unmarked = unmarkedTest(component);
  return unmarked === "$still" ? "!$still" : (unmarked?.replace(/^!|===/, (test) => (test === "!" ? "!!" : "!==")) ?? "true");
}

const firstsOf = (channels: readonly Channel[]): number => channels.flatMap(({ first, fields }) => (first === true ? fields : [])).reduce((all, { mask }) => all | mask, 0);

// A component whose script only holds functions for others: nothing of its own changes, and it hears no event.
function lends({ holding, island, inRows, passive, takes, states, channels, gives, handlers, effects, refs, resources, clients }: ComponentModel): boolean {
  // Every reader of a live context has a script, which looks for the provider.
  if (channels.some(({ kind, followed }) => kind === "provider" && followed === undefined)) return false;
  const firsts = firstsOf(channels);
  if (firsts !== 0 && !holding) return false;
  const own = [states.filter(({ origin, bit }) => origin !== "live" && (firsts & (1 << bit)) === 0), handlers, effects, refs, resources, clients];
  return !inRows && (island === "never" || island === "auto") && own.every(({ length }) => length === 0) && ((channels.length > 0 && !passive) || [...takes, ...gives].some(({ prop }) => !isHandlerName(prop))) && channels.every(({ kind }) => kind === "provider");
}

// Whether it has nothing to say on the element of the component that returns it, unless that one gives it something.
const isSpare = ({ inner, passive, channels, captures }: ComponentModel): boolean => inner && passive && channels.length === 0 && captures.every(({ scope }) => scope !== "instance");

export function rootPart(out: Splice, helpers: Set<string>, component: ComponentModel, source: string): readonly Piece[] {
  const ids = component.channels.filter(({ kind }) => kind === "provider").map(({ id }) => id);
  const unmarked = unmarkedTest(component);
  const scopes = ` data-x="${ids.join(" ")}"`;
  const isLent = lends(component);
  const root = (): void => {
    if (isLent) {
      helpers.add("$lend");
      out.insert(`$lend($ctx, ${literal(component.id)}, $load, ${isOwned(component) ? "$own" : "undefined"}, ${component.gives.length > 0}, ${component.island === "auto" ? "($data)" : "()"} => `);
    }
    writeRoot(out, helpers, component, source, "$c");
    const waits = isLent && firstsOf(component.channels) !== 0;
    out.insert(!isLent ? ")" : `)${component.island === "auto" ? ", $data" : waits ? ", undefined" : ""}${waits ? ", $got" : ""})`);
  };
  const place = (): void => {
    helpers.add("$late");
    out.insert(`$late($ctx, ${literal(component.id)}, $load, $own)`);
  };
  return [
    unmarked === undefined ? root : unless(out, unmarked, root, component.passive && component.mayHold && !component.rootless ? place : undefined),
    ids.length === 0 ? "" : unmarked === undefined ? scopes : unless(out, unmarked, scopes),
    ...(component.receives.length + component.takes.length === 0 ? [] : [() => out.insert(component.passive && unmarked === "$still" && mayKeep(component) ? '($still ? $unheld($ctx, $own) : $own) ?? ""' : '$own ?? ""')]),
  ];
}

// The attributes of a component that returns another one: `$k` writes them on the element of that one.
export function writeOuter(out: Splice, helpers: Set<string>, component: ComponentModel, source: string, passes: boolean): void {
  helpers.add("$q");
  if (component.passive) out.insert(`${stillTest(component)} ? undefined : `);
  if (component.link) {
    helpers.add("$inner");
    out.insert("!$inner($ctx) ? undefined : ");
  }
  if (passes) {
    helpers.add("$passes");
    out.insert("$passes(");
  }
  const ids = component.channels.filter(({ kind }) => kind === "provider").map(({ id }) => id);
  writeRoot(out, helpers, component, source, "$q");
  const owned = component.receives.length + component.takes.length > 0;
  const isLent = lends(component);
  const last = component.island === "late" ? "$data" : isLent || component.link ? "undefined" : undefined;
  if (ids.length > 0 || owned || last !== undefined) out.insert(`, ${literal(ids.join(" "))}`);
  if (owned || last !== undefined) out.insert(owned ? ", $own" : ', ""');
  if (last !== undefined) out.insert(`, ${last}`);
  if (isLent) out.insert(`, ${firstsOf(component.channels) !== 0 ? "$got ? " : ""}${component.gives.length > 0}${firstsOf(component.channels) !== 0 ? " : undefined" : ""}`);
  if (component.link) out.insert(', "link"');
  if ((isLent || component.link) && isPassed(component, -1)) out.insert(", true");
  out.insert(passes ? "))" : ")");
}

// The fields a reader needs where the provider around it follows nothing and so has no script.
function writeResting(out: Splice, helpers: Set<string>, { name, context, fields, picked, takes, absent }: Channel): void {
  helpers.add("$rests");
  const valueAt = ({ range }: Picked): string => `$get($ctx, ${context}, $file, ${range.start}, ${range.end}, "")`;
  const entryFor = (field: ChannelField): string => {
    const taken = picked?.filter((one) => one.field === field.name) ?? [];
    const local = taken.find((one) => one.local !== undefined)?.local;
    const [call] = taken;
    if (local === undefined && call !== undefined) helpers.add("$get");
    const read = picked === undefined ? `${name}?.${field.name}` : (local ?? (call === undefined ? field.name : `${valueAt(call)}?.${field.name}`));
    if (field.called === undefined) return read === field.name ? read : `${field.name}: ${read}`;
    helpers.add("$plain");
    return `${field.name}: $plain($ctx, ${read}, $file, ${field.called.start}, ${literal(context)}, ${literal(field.name)}, ${literal(field.called.place)})`;
  };
  const whole = picked?.find(({ local }) => local === undefined);
  const missing = absent ? `(${picked === undefined ? name : whole === undefined ? "0" : valueAt(whole)}) == null ? 0 : ` : "";
  out.insert(`$rests($ctx, ${context}${takes === true ? ", true" : ""}) ? ${missing}{ ${fields.map(entryFor).join(", ")} } : null`);
}

export const maxSent = 28;
// Not the first bit, which `true` has.
export const sentBit = (slot: number): number => 2 << slot;

function writeRoot(out: Splice, helpers: Set<string>, component: ComponentModel, source: string, helper: "$c" | "$q"): void {
  const captures = component.captures.filter((capture) => capture.scope === "instance").sort((a, b) => a.slot - b.slot);
  out.insert(`${helper}($ctx, ${literal(component.id)}, $file, [`);
  captures.forEach((capture, index) => {
    if (index > 0) out.insert(", ");
    const channel = component.channels.find((found) => found.capture === capture.slot);
    if (channel !== undefined) {
      writeResting(out, helpers, channel);
      return;
    }
    const state = component.states.find((s) => s.capture === capture.slot);
    const held = state && component.bindings.flatMap(({ held, mix }) => [...(held?.local === state.local ? [held] : []), ...(mix !== undefined && mix.own === state.local ? [mix] : [])])[0];
    if (state === undefined) {
      writeCapture(out, helpers, source, capture);
      return;
    }
    if (held?.text.startsWith("$mine(") === true) helpers.add("$mine");
    const isHeld = held !== undefined && source.slice(capture.expression.start, capture.expression.end) !== held.text;
    const absent = capture.absent === true && !capture.optional ? " ?? null" : "";
    const sent = component.late ? component.receives.findIndex((received) => received.state === state) : -1;
    const text = component.receives.find((received) => received.state === state)?.text;
    const read = isHeld ? held.text : state.name;
    if (text !== undefined) helpers.add("$words");
    const value = text === undefined ? read : `$words(${read}, ${text === "style"})`;
    const waits = !isHeld && component.starts.includes(state);
    if (waits) out.insert("$got ? ");
    else if (!isHeld && sent >= 0 && sent <= maxSent) out.insert(`$got & ${sentBit(sent)} ? ${capture.optional ? "[]" : "null"} : `);
    if (capture.optional) openMaybe(out, helpers);
    if (isHeld) out.insert(capture.optional ? value : `${value} ?? null`);
    else out.insert(waits && !capture.optional ? `[${value}${absent}]` : `${value}${absent}`, capture.expression.start);
    if (capture.optional) closeMaybe(out, capture.open);
    if (waits) out.insert(" : null");
  });
  out.insert(`], [${captures.map((capture) => capture.offset).join(", ")}], $load${component.island === "never" || component.island === "late" ? "" : ", $data"}`);
  if (helper === "$c" && isSpare(component)) out.insert(`${component.island === "never" || component.island === "late" ? ", undefined" : ""}, true`);
}
