import { guideCommand } from "../compiler/diagnostics/print.ts";
import ss2080 from "../compiler/diagnostics/ss2080.ts";
import { RenderProblem, templateOf } from "./context.ts";
import { add, Html, type Part, write } from "./html.ts";
import { Refusal } from "./refusal.ts";

class HiddenPartError extends Error {}

// What failed in a form of a component that no list gets a new row of, so that the blank row of a list may fail there.
const rowless = new WeakSet<object>();

export const isRowless = (error: unknown): boolean => typeof error === "object" && error !== null && rowless.has(error);

export function hiddenError(error: unknown, place: string, what: string, isRow = false): unknown {
  if (error instanceof HiddenPartError || error instanceof RenderProblem) return error;
  const reason = (error instanceof Error ? error.message : String(error)).replace(/\.$/, "");
  const args = [what, reason, isRow] as const;
  const found = new HiddenPartError(error instanceof Refusal ? `${place}: ${ss2080.message(...args)}` : `${ss2080.code}  ${place}\n${ss2080.message(...args)} ${ss2080.fix(...args)} See \`${guideCommand(ss2080.code)}\`.`, { cause: error });
  const frames = error instanceof Error ? /\n {4}at [\s\S]*$/.exec(error.stack ?? "")?.[0] : undefined;
  if (isRowless(error)) rowless.add(found);
  if (frames !== undefined) found.stack = `Error: ${found.message}${frames}`;
  return found;
}

export function guarded(make: () => Part, fail: (error: unknown) => string): Part {
  const attempt = <T extends Part>(run: () => T): T | string => {
    try {
      return run();
    } catch (error) {
      return fail(error);
    }
  };
  const part = attempt(make);
  if (typeof part === "string") return part;
  return (ctx, out) => {
    const text = attempt(() => write(part, ctx));
    add(typeof text === "string" ? text : text.catch(fail), ctx, out);
  };
}

const said = (value: unknown): string => {
  try {
    return `${typeof value} ${typeof value === "object" ? JSON.stringify(value) : String(value)}`;
  } catch {
    return typeof value;
  }
};

export function $rowless<T>(make: () => T, place: string, given: () => readonly unknown[]): T | Html {
  const fail = (error: unknown): never => {
    if (typeof error === "object" && error !== null) rowless.add(error);
    throw error;
  };
  let made: T;
  try {
    made = make();
  } catch (error) {
    return fail(error);
  }
  if (!(made instanceof Html)) return made;
  const part = guarded(() => made.html, fail);
  return new Html((ctx, out) => {
    const seen = templateOf(ctx)?.seen;
    seen?.set(place, [...(seen.get(place) ?? []), said(given())]);
    add(part, ctx, out);
  });
}
