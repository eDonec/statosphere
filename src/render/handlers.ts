import ss2025 from "../compiler/diagnostics/ss2025.ts";
import { RenderProblem } from "./context.ts";
import { Refusal } from "./refusal.ts";

export const $given = (): never => {
  throw new Refusal("The build called a handler that a component is given. A function under a name such as `onPick` runs in the browser only: call it in a handler, or give one that the build needs a name that does not start with `on`.");
};

export function refuseFunction(prop: string, file: string, start: number, component?: string): never {
  throw new RenderProblem({ file, start, end: start, code: ss2025.code, severity: ss2025.severity, message: ss2025.message(prop, component), fix: ss2025.fix(prop, component) });
}

const declared = new WeakMap<object, object>();

const waiting = new Map<string, object[]>();

const note = (object: object): unknown => declared.set(object, Object.create(null, Object.getOwnPropertyDescriptors(object)) as object);

// Notes what the members of an object are where it is declared, which is what the browser has.
export function $keep<Value extends object>(object: Value, file?: string): Value {
  note(object);
  if (file !== undefined) waiting.set(file, [...(waiting.get(file) ?? []), object]);
  return object;
}

// The end of a module that the browser runs whole, with what it sets.
export function $kept(file: string): void {
  waiting.get(file)?.forEach(note);
  waiting.delete(file);
}

export function isDeclared(value: unknown, [base, ...keys]: readonly [unknown, ...string[]]): boolean {
  let at = base;
  for (const key of keys) at = ((declared.get(at as object) ?? at) as Record<string, unknown> | undefined)?.[key];
  return at === value;
}

const sent = new WeakSet<object>();
const kept = new WeakSet<object>();

// Notes a function that the client code of the component gives as well.
export function $gives<Value>(value: Value, isKept = false): Value {
  if (typeof value === "function") (isKept ? kept : sent).add(value);
  return value;
}

export function $takes(given: Readonly<Record<string, unknown>>, file: string, start: number, component?: string, rests = true, isMarked = true): void {
  for (const [prop, value] of Object.entries(given)) if (typeof value === "function" && value !== $given && !(rests ? sent.has(value) || kept.has(value) : isMarked && sent.has(value))) refuseFunction(prop, file, start, component);
}
