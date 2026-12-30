import ss2020 from "../compiler/diagnostics/ss2020.ts";
import type { Diagnostic } from "../compiler/diagnostics/index.ts";

type Values = () => Readonly<Record<string, unknown>>;
type Contents = ReadonlyMap<unknown, readonly unknown[]>;

interface Statement {
  file: string;
  start: number;
  end: number;
  line: number;
  text: string;
  // A declaration whose value a function changes on the way, which a cache may be.
  isDeclaration: boolean;
  // Whether the browser runs the statement too where it loads the module.
  isWhole: boolean;
}

interface Before {
  values: Values;
  contents: ReadonlyMap<string, Contents>;
}

const before = new Map<string, Before>();
const own = new Map<string, Suspect[]>();
const reads = new Map<string, Values>();
const changedBy = new Map<object, Statement[]>();
// What a module was found to read, for all pages, until another module loads.
const known = new Map<string, readonly Suspect[]>();

// A name at the top of a module that functions of it read.
class Cell {
  readonly read: () => unknown;
  constructor(read: () => unknown) {
    this.read = () => {
      // A module that is still loading has names with no value yet.
      try {
        return read();
      } catch {
        return undefined;
      }
    };
  }
}
const cells = new WeakMap<object, readonly Cell[]>();

const isHeld = (value: unknown): value is object => value !== null && (typeof value === "object" || typeof value === "function");

// What an object holds itself. A getter is not called.
function heldIn(value: object): readonly unknown[] {
  if (value instanceof Cell) return [value.read()];
  const found: unknown[] = [...(cells.get(value) ?? [])];
  if (value instanceof Date) found.push(value.getTime());
  else if (value instanceof URLSearchParams || value instanceof URL) found.push(String(value));
  else if (value instanceof Map) for (const [key, one] of value) found.push(key, one);
  else if (value instanceof Set) for (const one of value) found.push(one);
  for (const key of Reflect.ownKeys(value)) {
    const property = Object.getOwnPropertyDescriptor(value, key);
    found.push(key, property !== undefined && "value" in property ? property.value : property?.get);
  }
  return found;
}

// Each object that a value leads to with what it holds, and the value itself under `undefined`.
function contentsOf(start: unknown): Contents {
  const found = new Map<unknown, readonly unknown[]>([[undefined, [start]]]);
  const open: unknown[] = [start];
  while (open.length > 0) {
    const value = open.pop();
    if (!isHeld(value) || found.has(value)) continue;
    const held = heldIn(value);
    found.set(value, held);
    for (const one of held) if (isHeld(one)) open.push(one);
  }
  return found;
}

const isSame = (one: readonly unknown[], other: readonly unknown[]): boolean => one.length === other.length && one.every((value, at) => Object.is(value, other[at]));

const isFilled = (old: readonly unknown[], now: readonly unknown[], from: unknown): boolean => (from === undefined ? old[0] === undefined : !Array.isArray(from) && old.every((value, at) => Object.is(value, now[at])));

function foundAt({ file, start, end, line, text, isDeclaration }: Statement, name: string): Diagnostic {
  const args = ["", "", undefined, undefined, undefined, undefined, undefined, { name, text, line, isDeclaration }] as const;
  return { file, start, end, code: ss2020.code, severity: isDeclaration ? "warning" : ss2020.severity, message: ss2020.message(...args), fix: ss2020.fix(...args) };
}

// Before a statement that only the build runs: the values of the module that the browser may have too.
export function $before(file: string, values: Values, isFirst: boolean): void {
  known.clear();
  if (isFirst) {
    own.delete(file);
    for (const [value, found] of changedBy) changedBy.set(value, found.filter((one) => one.file !== file));
  }
  before.set(file, { values, contents: new Map(Object.entries(values()).map(([name, value]) => [name, contentsOf(value)])) });
}

// `held` are the names that client code of the module itself reads, and `caches` those that it reads only in functions which fill them.
export function $after(file: string, start: number, end: number, line: number, text: string, isDeclaration: boolean, isWhole: boolean, held: readonly string[], caches: readonly string[]): void {
  known.clear();
  const { values, contents } = before.get(file) as Before;
  const statement = { file, start, end, line, text, isDeclaration, isWhole };
  for (const [name, value] of Object.entries(values())) {
    const changed = [...(contents.get(name) as Contents)].filter(([from, old]) => !isSame(old, from === undefined ? [value] : heldIn(from as object)));
    if (changed.length === 0) continue;
    if (isDeclaration && caches.includes(name) && changed.every(([from, old]) => isFilled(old, from === undefined ? [value] : heldIn(from as object), from))) continue;
    if (held.includes(name)) own.set(file, [...(own.get(file) ?? []), { found: foundAt(statement, name), from: changed.map(([from]) => from) }]);
    for (const [from] of changed) if (from !== undefined) changedBy.set(from as object, [...(changedBy.get(from as object) ?? []), statement]);
  }
  before.delete(file);
}

// What the functions in each exported value read of their module: a caller has them, and the build cannot see it in the text.
export function $holds(values: Readonly<Record<string, () => unknown>>, held: readonly (readonly [value: unknown, names: readonly string[]])[]): void {
  known.clear();
  const made = new Map(Object.entries(values).map(([name, read]) => [name, new Cell(read)]));
  for (const [value, names] of held) if (isHeld(value)) cells.set(value, names.map((name) => made.get(name) as Cell));
}

// What client code of a module reads from others.
export function $reads(file: string, values: Values): void {
  known.clear();
  reads.set(file, values);
}

export interface Suspect {
  found: Diagnostic;
  // The objects that changed.
  from?: readonly unknown[];
  // The module whose statement it is, where the browser runs it if a script of the page loads that module.
  unless?: string;
}

export function changesFor(file: string): readonly Suspect[] {
  const found = known.get(file) ?? findChanges(file);
  known.set(file, found);
  return found;
}

function findChanges(file: string): readonly Suspect[] {
  const found: Suspect[] = [...(own.get(file) ?? [])];
  const values = changedBy.size === 0 ? undefined : reads.get(file);
  if (values === undefined) return found;
  for (const [name, value] of Object.entries(values())) {
    for (const from of contentsOf(value).keys()) {
      for (const one of (isHeld(from) && changedBy.get(from)) || []) if (one.file !== file || (!one.isWhole && !found.some((other) => other.found.start === one.start))) found.push({ found: foundAt(one, name), from: [from], ...(one.isWhole && { unless: one.file }) });
    }
  }
  return found;
}
