import { type Contents, contentsOf, isHeld, type Own } from "./changed.ts";

export interface Reading {
  path: readonly string[];
  at?: string;
  isHanded?: boolean;
  // The value that is copied, where only its items are kept.
  copied?: readonly string[];
  // Where only a text, a number or the like is kept.
  isDone?: boolean;
  writes?: "value" | "contents";
}

const most = 1000;
const between = "\0";
const isStart = (one: string, path: string): boolean => path === one || path.startsWith(`${one}${between}`);

const isOrdinary = (value: object): boolean => typeof value !== "function" && !(value instanceof Map || value instanceof Set || value instanceof Date || value instanceof URL || value instanceof URLSearchParams || ArrayBuffer.isView(value));

const isWhole = (value: unknown): boolean => typeof value === "function" && /\bthis\b|\bsuper\b|\[native code\]/.test(Function.prototype.toString.call(value));

function holds(value: object, key: string, one: unknown): boolean {
  const property = Object.getOwnPropertyDescriptor(value, key);
  return property !== undefined && "value" in property && Object.is(property.value, one);
}

const membersOf = (value: object, then: readonly unknown[]): readonly unknown[] => (!Array.isArray(value) ? then : then.includes("length") ? [] : ["length", then.length, ...then.flatMap((one, at) => [String(at), one])]);

type Look = (one: unknown, path: string) => boolean;

function walkMembers(old: Contents, isNow: boolean, enters: Look): void {
  const [start] = old.get(undefined) ?? [];
  const open = new Set<object>();
  let count = 0;
  const look = (value: unknown, path: string): void => {
    if (!isHeld(value) || open.has(value) || !isOrdinary(value)) return;
    const then = membersOf(value, old.get(value) ?? []);
    open.add(value);
    for (let at = 0; at < then.length && count < most; at += 2) {
      const [key, one] = [then[at], then[at + 1]];
      if (typeof key !== "string") continue;
      const here = path === "" ? key : `${path}${between}${key}`;
      count += 1;
      if ((!isNow || holds(value, key, one)) && !isWhole(one) && enters(one, here)) look(one, here);
    }
    open.delete(value);
  };
  look(start, "");
}

export function sameIn(old: Contents, own: Own): readonly string[] | undefined {
  const now = contentsOf(own);
  if (!Object.is(old.get(undefined)?.[0], now.get(undefined)?.[0])) return undefined;
  const isSame = (value: unknown, seen: Set<object>): boolean => {
    if (!isHeld(value) || seen.has(value)) return true;
    seen.add(value);
    const [then, held] = [old.get(value), now.get(value)];
    if (then === undefined || held === undefined) return then === held;
    return then.length === held.length && then.every((one, at) => Object.is(one, held[at]) && isSame(one, seen));
  };
  const same: string[] = [];
  walkMembers(old, true, (one, path) => {
    if (!isSame(one, new Set())) return true;
    same.push(path);
    return false;
  });
  return same;
}

const contents = `${between}()`;

export function plainIn(old: Contents): readonly string[] {
  const plain: string[] = [];
  const add = (one: unknown, path: string): void => {
    if (!isHeld(one)) plain.push(path);
    else if (Array.isArray(one) || one instanceof Map || one instanceof Set) plain.push(`${path}${contents}`);
  };
  add(old.get(undefined)?.[0], "");
  walkMembers(old, false, (one, path) => {
    add(one, path);
    return true;
  });
  return plain;
}

const flat = `${between}*`;
const given = `${between}?`;
const held = `${between}#`;

// What the members were: a list or an object that holds no other one, an object whose members are all known, and what is no plain value.
export function shapeIn(old: Contents): readonly string[] {
  const found: string[] = [];
  let count = 0;
  const add = (one: unknown, path: string): void => {
    count += 1;
    if (!isHeld(one)) return;
    found.push(`${path}${held}`);
    if (typeof one !== "function" && old.get(one)?.every((item) => !isHeld(item)) === true) found.push(`${path}${flat}`);
    if (isOrdinary(one) && !Array.isArray(one)) found.push(`${path}${given}`);
  };
  add(old.get(undefined)?.[0], "");
  walkMembers(old, false, (one, path) => {
    add(one, path);
    return true;
  });
  return count < most ? found : found.filter((one) => !one.endsWith(given));
}

// Whether what was read before a change is finished, and does not follow it.
export function isFinished({ path, copied, isDone }: Reading, plain: readonly string[], shape: readonly string[]): boolean {
  const text = path.join(between);
  if (isDone === true || plain.includes(text) || (copied !== undefined && shape.includes(`${copied.join(between)}${flat}`))) return true;
  return path.length > 0 && shape.includes(`${path.slice(0, -1).join(between)}${given}`) && !shape.includes(`${text}${held}`);
}

export function isPlain(own: Pick<Own, "read">): boolean {
  const all = contentsOf(own);
  return [...all].every(([value, held]) => value === undefined || (typeof value !== "function" && (Array.isArray(value) || value instanceof Date || value instanceof Map || value instanceof Set || Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null) && held.every((one) => typeof one !== "function")));
}

export interface Change {
  same?: readonly string[] | undefined;
  after: number;
}

export const whole: readonly Reading[] = [{ path: [] }];

export function isRead(readings: readonly Reading[], { same, after }: Change, times: ReadonlyMap<string, number>, plain: readonly string[]): boolean {
  return readings.some(({ path, at, isHanded, writes }) => {
    const text = path.join(between);
    if (writes !== undefined && plain.includes(writes === "value" ? text : `${text}${contents}`)) return false;
    if (same?.some((one) => isStart(one, text)) === true) return false;
    const then = at === undefined || (isHanded === true && !plain.includes(text)) ? undefined : times.get(at);
    return then === undefined || after <= then;
  });
}

export function partLeft(name: string, readings: readonly Reading[], same: readonly string[] | undefined, plain: readonly string[]): string | undefined {
  if (!readings.some(({ path, writes }) => writes === undefined && !plain.includes(path.join(between)))) return undefined;
  const left = same?.map((one) => one.split(between)).find((path) => path.at(-1) !== "length" && path.every((part) => /^[A-Za-z_$][\w$]*$/.test(part)));
  return left === undefined ? undefined : [name, ...left].join(".");
}
