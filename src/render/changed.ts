import { isPlain, plainIn, sameIn, shapeIn } from "./readings.ts";

export interface Statement {
  file: string;
  start: number;
  end: number;
  // The names that it declares, whose value a function on the way may have changed.
  declares: readonly string[];
  // Whether the browser runs the statement too where it loads the module.
  isWhole: boolean;
  // Whether it asks for `window` or `document`, and so is for one side on purpose.
  isMeant: boolean;
  isUnsure: boolean;
  after: number;
  same?: readonly string[] | undefined;
  // Whether a timer or a promise that it started made the change.
  isLater?: boolean;
}

// A name at the top of a module that has another value, or other contents, than when it was declared.
export interface Moved {
  file: string;
  name: string;
  start: number;
  end: number;
  // Whether it changed after every module had loaded.
  isLate: boolean;
  same?: readonly string[] | undefined;
  sameSince?: readonly string[] | undefined;
  plain: readonly string[];
  shape: readonly string[];
  digest: string;
}

export type Contents = ReadonlyMap<object | undefined, readonly unknown[]>;

export interface Own {
  read: () => unknown;
  value: unknown;
  start: number;
  end: number;
  isCache: boolean;
}

const owned = new Map<string, Map<string, Own>>();
const noted = new Map<object, { file: string; held: readonly unknown[] }>();
// What had moved when all had loaded, with what it held by then.
let early = new Map<Own, Contents>();
let wanted: ReadonlySet<string> = new Set();
const told = new Set<unknown>();
let watched: Map<string, { last: Contents | undefined; statements: Statement[]; since: Look }> | undefined;
let timed: ReadonlySet<string> = new Set();
const times = new Map<string, number>();
let later: { ran(owner: Owner): void } | undefined;

type Owner = Pick<Statement, "file" | "start" | "end" | "declares" | "isWhole" | "isMeant">;

let go = 0;
let isGoing = false;
let looks = 0;

export interface Look {
  go: number;
  count: number;
}

export function lookedAt(waited = false): Look {
  if (waited || !isGoing) {
    isGoing = true;
    go += 1;
    queueMicrotask(() => {
      isGoing = false;
    });
  }
  return { go, count: looks };
}

export const nextLook = (waited: boolean): Look => {
  looks += 1;
  return lookedAt(waited);
};

export const whenOf = (since: Look, now: Look): Pick<Statement, "isUnsure" | "after"> => (since.go === now.go ? { isUnsure: false, after: now.count } : { isUnsure: true, after: since.count });

export const keyOf = ({ file, name }: Pick<Moved, "file" | "name">): string => `${file}#${name}`;

export const isHeld = (value: unknown): value is object => value !== null && (typeof value === "object" || typeof value === "function");

// A module that is still loading has names with no value yet.
export const current = ({ read }: Pick<Own, "read">): unknown => {
  try {
    return read();
  } catch {
    return undefined;
  }
};

// The classes of the site, with the fields that they fill for themselves as they are read.
const classes = new WeakMap<object, readonly string[]>();

export const $class = (made: object, kept: readonly string[]): void => void classes.set(made, kept);

const isOpen = (value: object): boolean => [Array, Map, Set, Date, URL, URLSearchParams, Function].some((one) => value instanceof one) || ArrayBuffer.isView(value);

// What an object holds itself. A getter is not called. What a class of Node or of a package keeps is its own affair.
function heldIn(value: object): readonly unknown[] {
  if (value === globalThis) return [];
  const prototype = Object.getPrototypeOf(value) as object | null;
  const made = prototype === null || prototype === Object.prototype ? undefined : (Object.getOwnPropertyDescriptor(prototype, "constructor")?.value as object | undefined);
  const kept = made === undefined ? undefined : classes.get(made);
  if (made !== undefined && kept === undefined && !isOpen(value)) return [];
  if (Array.isArray(value) && Object.keys(value).length === value.length) return value.slice();
  if (ArrayBuffer.isView(value) && !(value instanceof DataView)) return [...(value as unknown as Iterable<unknown>)];
  const found: unknown[] = [];
  if (value instanceof Date) found.push(value.getTime());
  else if (value instanceof URLSearchParams || value instanceof URL) found.push(String(value));
  else if (value instanceof Map) for (const [key, one] of value) found.push(key, one);
  else if (value instanceof Set) for (const one of value) found.push(one);
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key === "string" && kept?.includes(key)) continue;
    const property = Object.getOwnPropertyDescriptor(value, key);
    found.push(key, property !== undefined && "value" in property ? property.value : property?.get);
  }
  return found;
}

function walk(start: unknown, visit: (value: object) => readonly unknown[] | undefined): void {
  const open: unknown[] = [start];
  while (open.length > 0) {
    const value = open.pop();
    if (isHeld(value)) for (const one of visit(value) ?? []) if (isHeld(one)) open.push(one);
  }
}

export function contentsOf(own: Pick<Own, "read">): Contents {
  const value = current(own);
  const found = new Map<object | undefined, readonly unknown[]>([[undefined, [value]]]);
  walk(value, (one) => {
    if (found.has(one)) return undefined;
    const held = heldIn(one);
    found.set(one, held);
    return held;
  });
  return found;
}

const isSame = (one: readonly unknown[], other: readonly unknown[]): boolean => one.length === other.length && one.every((value, at) => Object.is(value, other[at]));
export const isAlike = (old: Contents, own: Own): boolean => [...old].every(([from, held]) => isSame(held, from === undefined ? [current(own)] : heldIn(from)));

// Whether a cache holds what it held and more, as the browser would fill it.
export function isGrown(own: Own, old: readonly unknown[] | undefined): boolean {
  if (!Object.is(current(own), own.value)) return own.value === undefined || own.value === null;
  if (old === undefined || Array.isArray(own.value)) return old === undefined;
  const now = heldIn(own.value as object);
  return old.every((value, at) => Object.is(value, now[at]));
}

// The names of a module as the browser has them: `isFirst` where it runs again after an edit.
export function $own(file: string, values: Readonly<Record<string, readonly [read: () => unknown, start: number, end: number]>>, isFirst: boolean, caches: readonly string[] = []): void {
  if (!wanted.has(file)) {
    owned.delete(file);
    return;
  }
  const own = (isFirst ? undefined : owned.get(file)) ?? new Map<string, Own>();
  if (isFirst && owned.has(file)) for (const [value, from] of noted) if (from.file === file) noted.delete(value);
  owned.set(file, own);
  for (const [name, [read, start, end]] of Object.entries(values)) {
    const value = current({ read });
    own.set(name, { read, value, start, end, isCache: caches.includes(name) });
    const key = keyOf({ file, name });
    const seen = watched?.get(key);
    if (seen !== undefined) seen.since = lookedAt();
    if (timed.has(key) && isPlain({ read })) times.set(key, looks);
    try {
      walk(value, (one) => {
        if (noted.has(one)) return undefined;
        const held = heldIn(one);
        noted.set(one, { file, held });
        return held;
      });
    } catch {
      own.delete(name);
    }
  }
}

const ownOf = (key: string): Own | undefined => {
  const at = key.lastIndexOf("#");
  return owned.get(key.slice(0, at))?.get(key.slice(at + 1));
};

const isOther = (own: Own | undefined, last: Contents | undefined): boolean => own !== undefined && !isAlike(last ?? notedAt(own.value), own);

function notedAt(start: unknown): Contents {
  const found = new Map<object | undefined, readonly unknown[]>([[undefined, [start]]]);
  walk(start, (value) => {
    const held = noted.get(value)?.held;
    if (held === undefined || found.has(value)) return undefined;
    found.set(value, held);
    return held;
  });
  return found;
}

// After a statement that may change a value, where a second run looks for the one that did.
export function $ran(file: string, start: number, end: number, declares: readonly string[], isWhole: boolean, isMeant = false, waited = false): void {
  if (watched === undefined) return;
  const now = nextLook(waited);
  const owner = { file, start, end, declares, isWhole, isMeant };
  look(now, (since) => ({ ...owner, ...whenOf(since, now) }));
  later?.ran(owner);
}

function look(now: Look, by: (since: Look) => Omit<Statement, "same">): void {
  for (const [key, one] of watched ?? []) {
    const own = ownOf(key);
    if (own === undefined) continue;
    const last = one.last ?? notedAt(own.value);
    if (!isAlike(last, own)) one.statements.push({ ...by(one.since), same: sameIn(last, own) });
    one.last = contentsOf(own);
    one.since = now;
  }
}

const unknown: Owner = { file: "", start: 0, end: 0, declares: [], isWhole: false, isMeant: false };

export function ranLater(owner: Owner | undefined): void {
  if (watched === undefined || ![...watched].some(([key, { last }]) => isOther(ownOf(key), last))) return;
  looks += 1;
  go += 1;
  look({ go, count: looks }, () => ({ ...(owner ?? unknown), isLater: true, isUnsure: false, after: looks }));
}

export function note(files: readonly string[]): void {
  wanted = new Set(files);
}

// An object whose member is refused where it is given needs no second message.
export const tell = (value: unknown): void => void told.add(value);

type Found = Omit<Moved, "digest" | "shape">;

function movedNow(): Map<Own, Found> {
  const changed = new Set<object>();
  for (const [value, { held }] of noted) if (!isSame(held, heldIn(value))) changed.add(value);
  const found = new Map<Own, Found>();
  for (const [file, names] of owned) {
    for (const [name, own] of names) {
      if (Object.is(current(own), own.value) && !leadsTo(own.value, changed)) continue;
      found.set(own, { file, name, start: own.start, end: own.end, isLate: false, plain: [] });
    }
  }
  return found;
}

function leadsTo(start: unknown, among: ReadonlySet<unknown>): boolean {
  const seen = new Set<object>();
  let isFound = false;
  if (among.size > 0) {
    walk(start, (value) => {
      isFound ||= among.has(value);
      if (isFound || seen.has(value)) return undefined;
      seen.add(value);
      return noted.get(value)?.held;
    });
  }
  return isFound;
}

// The values that the modules changed as they loaded, by their keys.
export function loaded(): string[] {
  const found = movedNow();
  early = new Map([...found.keys()].map((own) => [own, contentsOf(own)]));
  return [...found].flatMap(([own, one]) => (wanted.has(one.file) && !(own.isCache && isGrown(own, isHeld(own.value) ? noted.get(own.value)?.held : undefined)) ? [keyOf(one)] : []));
}

// Tells later whether a value of a module that has run already is another one since.
export function keptNow(): () => boolean {
  const kept = [...owned].flatMap(([file, names]) => [...names].flatMap(([name, own]) => (own.isCache ? [] : [{ file, name, own, before: contentsOf(own) }])));
  return () => kept.some(({ file, name, own, before }) => owned.get(file)?.get(name) === own && !isAlike(before, own));
}

export function moved(digestOf: (contents: Contents) => string): readonly Moved[] {
  return [...movedNow()].flatMap(([own, one]) => {
    const then = early.get(own);
    const isLate = then === undefined || !isAlike(then, own);
    if ((own.isCache && (then === undefined || isGrown(own, isHeld(own.value) ? noted.get(own.value)?.held : undefined))) || leadsTo(own.value, told)) return [];
    const declared = notedAt(own.value);
    const same = sameIn(declared, own);
    return [{ ...one, isLate, same, sameSince: then === undefined ? same : sameIn(then, own), plain: plainIn(declared), shape: shapeIn(declared), digest: digestOf(contentsOf(own)) }];
  });
}

export function watch(keys: readonly string[], declarations: readonly string[], follower?: { ran(owner: Owner): void }): void {
  later = follower;
  watched = new Map(keys.map((key) => [key, { last: undefined, statements: [], since: lookedAt() }]));
  timed = new Set(declarations);
}

export interface Traced {
  changes: readonly (readonly [key: string, statements: readonly Statement[]])[];
  times: readonly (readonly [key: string, count: number])[];
  // The modules that ran, and what each value was at the end.
  ran: readonly string[];
  digests: readonly (readonly [key: string, digest: string])[];
}

export const seen = (digestOf: (contents: Contents) => string): Traced => ({ ran: [...owned.keys()], digests: [...(watched ?? [])].flatMap(([key]) => { const own = ownOf(key); return own === undefined ? [] : [[key, digestOf(contentsOf(own))] as const]; }), changes: [...(watched ?? [])].map(([key, { statements }]) => [key, statements]), times: [...times] });
