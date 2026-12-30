import ss2020 from "../compiler/diagnostics/ss2020.ts";
import { RenderProblem } from "./context.ts";
import { Refusal } from "./refusal.ts";

export const $given = (): never => {
  throw new Refusal("The build called a handler that a component is given. A function under a name such as `onPick` runs in the browser only: call it in a handler, or give one that the build needs a name that does not start with `on`.");
};

export function refuseFunction(prop: string, file: string, start: number, component?: string): never {
  const args = ["a function", "", undefined, undefined, undefined, undefined, undefined, undefined, { prop, component }] as const;
  throw new RenderProblem({ file, start, end: start, code: ss2020.code, severity: ss2020.severity, message: ss2020.message(...args), fix: ss2020.fix(...args) });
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

// Notes a function that the client code of the component gives as well.
export function $gives<Value>(value: Value): Value {
  if (typeof value === "function") sent.add(value);
  return value;
}

export function $takes(given: Readonly<Record<string, unknown>>, file: string, start: number, component?: string): void {
  for (const [prop, value] of Object.entries(given)) if (typeof value === "function" && value !== $given && !sent.has(value)) refuseFunction(prop, file, start, component);
}
